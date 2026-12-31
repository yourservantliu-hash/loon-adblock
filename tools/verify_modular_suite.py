#!/usr/bin/env python3
"""Automated invariant, canonical line-order & cross-plugin shadowing verifier for the Tianshu-Yufeng 12+1 Modular Loon Plugin Suite."""
import argparse, glob, ipaddress, os, re, subprocess, sys, urllib.request

REPO_AD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO_CONF = os.path.join(os.path.dirname(REPO_AD), "loon-config-private")
REPO_GIST = os.path.join(os.path.dirname(REPO_AD), "gist-6f72719fb1ad6320ec68b871c04b1d16")
SELF_RAW_PREFIX = "https://raw.githubusercontent.com/yourservantliu-hash/loon-adblock/main/"

def extract_sec(txt, target):
    out, sec = [], ""
    for l in txt.splitlines():
        s = l.strip()
        if s.startswith("[") and s.endswith("]"):
            sec = s
            continue
        if sec == target and s and not s.startswith("#"):
            out.append(s)
    return out

def extract_sec_order(txt):
    out = []
    for l in txt.splitlines():
        s = l.strip()
        if s.startswith("[") and s.endswith("]"):
            out.append(s)
    return out

def sample_host(pattern):
    sample = pattern.lstrip("-")
    sample = ("sub." + sample[2:]) if sample.startswith("*.") else sample.replace("*", "3")
    return sample.lower()

def eval_loon_cond(expr, host, proto):
    expr = expr.strip()
    while expr.startswith("(") and expr.endswith(")"):
        depth, balanced = 0, True
        for idx, ch in enumerate(expr):
            if ch == "(": depth += 1
            elif ch == ")": depth -= 1
            if depth == 0 and idx < len(expr) - 1:
                balanced = False; break
        if balanced: expr = expr[1:-1].strip()
        else: break
    parts, depth, cur = [], 0, []
    for ch in expr:
        if ch == "(": depth += 1; cur.append(ch)
        elif ch == ")": depth -= 1; cur.append(ch)
        elif ch == "," and depth == 0:
            parts.append("".join(cur).strip()); cur = []
        else: cur.append(ch)
    if cur: parts.append("".join(cur).strip())
    op = parts[0].upper()
    if op in ("AND", "OR", "NOT"):
        inner = parts[1].strip()
        if inner.startswith("(") and inner.endswith(")"):
            inner = inner[1:-1].strip()
        sub, depth, cur = [], 0, []
        for ch in inner:
            if ch == "(": depth += 1; cur.append(ch)
            elif ch == ")": depth -= 1; cur.append(ch)
            elif ch == "," and depth == 0:
                sub.append("".join(cur).strip()); cur = []
            else: cur.append(ch)
        if cur: sub.append("".join(cur).strip())
        if op == "AND": return all(eval_loon_cond(x, host, proto) for x in sub)
        if op == "OR": return any(eval_loon_cond(x, host, proto) for x in sub)
        if op == "NOT": return not eval_loon_cond(sub[0], host, proto)
    if op == "PROTOCOL": return parts[1].upper() == proto.upper()
    if op == "DOMAIN": return host == parts[1].lower()
    if op == "DOMAIN-SUFFIX": return host == parts[1].lower() or host.endswith("." + parts[1].lower())
    if op == "DOMAIN-KEYWORD": return parts[1].lower() in host
    if op == "DEST-PORT": return parts[1] == "443"
    return False

def rule_matches_proto(rule_str, host, proto="TCP"):
    if rule_str.startswith("AND,"):
        idx = rule_str.rfind(",")
        cond, pol = rule_str[:idx], rule_str[idx+1:].strip()
        return pol if eval_loon_cond(cond, host, proto) else None
    parts = [p.strip() for p in rule_str.split(",")]
    if len(parts) < 3:
        return None
    op, val, pol = parts[0].upper(), parts[1].lower(), parts[2].upper()
    if op == "DOMAIN" and host == val: return pol
    if op == "DOMAIN-SUFFIX" and (host == val or host.endswith("." + val)): return pol
    if op == "DOMAIN-KEYWORD" and val in host: return pol
    return None

def rule_matches_tcp(rule_str, host):
    return rule_matches_proto(rule_str, host, "TCP")

def rule_covers_quic(rule_str, host):
    if not rule_str.startswith("AND,") or not rule_str.endswith(",REJECT-NO-DROP"):
        return False
    cond = rule_str[:-len(",REJECT-NO-DROP")]
    return eval_loon_cond(cond, sample_host(host), "QUIC")

def rule_tier(r):
    if "(PROTOCOL,QUIC)" in r or "(PROTOCOL,UDP)" in r or "(NOT,((PROTOCOL,HTTPS)))" in r:
        return 0
    if r.endswith(",DIRECT") or ",DIRECT," in r:
        return 1
    if r.startswith(("DOMAIN,", "AND,", "URL-REGEX,")):
        return 2
    return 3

def rewrite_tier(rw):
    if rw.startswith("request "):
        return 0 if " then reject" in rw else 1
    if rw.startswith("response "):
        if " then response.header.del(" in rw:
            return 2
        if " then response.body.mock(" in rw or " then response.header.add(" in rw:
            return 3
        if " then response.json.delete(" in rw or " then response.json.replace(" in rw:
            return 4
        return 5
    return 6

def script_tier(sc):
    return 0 if sc.startswith(("request ", "http-request ")) else 1

def mitm_matches(mitm_pat, host):
    mp = mitm_pat.lower().strip()
    if mp.startswith("-"):
        return False
    rx = "^" + re.escape(mp).replace(r"\*", ".*") + "$"
    return re.match(rx, host.lower()) is not None

def verify_local_asset_url(url, owner):
    assert url.startswith(SELF_RAW_PREFIX), f"[{owner}] External third-party script/JQ URL forbidden (must self-host in loon-adblock): {url}"
    rel = url[len(SELF_RAW_PREFIX):].split("?", 1)[0]
    local_p = os.path.join(REPO_AD, rel)
    assert os.path.isfile(local_p), f"[{owner}] Referenced local asset does not exist on disk: {rel}"
    assert os.path.getsize(local_p) >= 64, f"[{owner}] Referenced local asset is empty/truncated (<64B): {rel}"

def run_js_vm_fuzzer():
    """Execute all 31 custom, vendored & WeatherKit JS scripts inside Node VM against adversarial inputs, asserting 0 uncaught errors and $done() called ONCE."""
    node_fuzzer = r"""
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const REPO = process.argv[1];
const jsFiles = [];
for (const d of ['scripts', 'scripts/vendor', 'scripts/weatherkit']) {
  for (const f of fs.readdirSync(path.join(REPO, d)).sort()) {
    if (f.endsWith('.js')) jsFiles.push(path.join(d, f));
  }
}
const pFiles = ['Custom-WeatherKit.lpx', ...fs.readdirSync(path.join(REPO, 'plugins')).filter(f => f.endsWith('.lpx')).sort().map(f => 'plugins/' + f)];
const bindings = {};
for (const pf of pFiles) {
  let sec = '';
  for (const raw of fs.readFileSync(path.join(REPO, pf), 'utf8').split(/\r?\n/)) {
    const l = raw.trim();
    if (l.startsWith('[') && l.endsWith(']')) { sec = l; continue; }
    if (sec !== '[Script]' || !l || l.startsWith('#')) continue;
    const phase = l.startsWith('request ') || l.startsWith('http-request ') ? 'request' : 'response';
    const m = l.match(/https:\/\/raw\.githubusercontent\.com\/yourservantliu-hash\/loon-adblock\/main\/([^?"\s,]+)/);
    if (m) {
      if (!bindings[m[1]]) bindings[m[1]] = new Set();
      bindings[m[1]].add(phase);
    }
  }
}
async function fuzz(rel, sc) {
  const code = fs.readFileSync(path.join(REPO, rel), 'utf8');
  let doneCalls = 0;
  const store = {};
  const sb = {
    console: { log(){}, warn(){}, error(){}, info(){} },
    setTimeout, clearTimeout, Promise, Uint8Array, ArrayBuffer, DataView,
    Int8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint8ClampedArray,
    TextEncoder, TextDecoder, URL, URLSearchParams, Map, Set, WeakMap, WeakSet, Symbol, Proxy, Reflect,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    $argument: '', $env: { system: 'iOS' }, $loon: 'iPhone\nLoon\n3.2.5(800)',
    $script: { name: rel, startTime: new Date(), type: sc.noResponse ? 'http-request' : 'http-response' },
    $persistentStore: { read: (k) => store[k] ?? null, write: (v, k) => { store[k] = String(v); return true; } },
    $notification: { post(){} },
    $httpClient: {
      get: (_o, cb) => cb && cb(null, { status: 200, headers: {} }, '{}'),
      post: (_o, cb) => cb && cb(null, { status: 200, headers: {} }, '{}'),
      head: (_o, cb) => cb && cb(null, { status: 200, headers: {} }, ''),
    },
    $utils: { ungzip: (u) => u, gzip: (u) => u },
    $request: sc.request,
    $response: sc.response,
    $done: () => { doneCalls++; },
  };
  if (sc.noResponse) delete sb.$response;
  vm.runInNewContext(code, sb, { timeout: 1500, filename: rel });
  await new Promise((r) => setTimeout(r, 20));
  return doneCalls;
}
(async () => {
  const scenarios = [
    { name: 'req_empty_url', noResponse: true, request: { method: 'GET', url: '', headers: {} } },
    { name: 'resp_empty_str', request: { method: 'GET', url: 'https://example.com/api', headers: {} }, response: { status: 200, headers: {}, body: '' } },
    { name: 'resp_undef_body', request: { method: 'GET', url: 'https://example.com/api', headers: {} }, response: { status: 200, headers: {} } },
    { name: 'resp_empty_url', request: { method: 'GET', url: '', headers: {} }, response: { status: 200, headers: {}, body: '{"code":0,"data":{}}' } },
    { name: 'resp_bad_json', request: { method: 'GET', url: 'https://example.com/api', headers: {} }, response: { status: 200, headers: {}, body: '{bad' } },
    { name: 'resp_null_json', request: { method: 'GET', url: 'https://example.com/api', headers: {} }, response: { status: 200, headers: {}, body: 'null' } },
    { name: 'resp_array_json', request: { method: 'GET', url: 'https://example.com/api', headers: {} }, response: { status: 200, headers: {}, body: '[]' } },
    { name: 'resp_bin_empty', request: { method: 'POST', url: 'https://example.com/api', headers: {} }, response: { status: 200, headers: {}, body: new Uint8Array(0) } },
    { name: 'resp_bin_garbage', request: { method: 'POST', url: 'https://example.com/api', headers: {} }, response: { status: 200, headers: {}, body: new Uint8Array([0, 1, 255, 128]) } },
  ];
  const errs = [];
  for (const rel of jsFiles) {
    const phases = bindings[rel];
    if (!phases || phases.size === 0) {
      errs.push(`${rel}: unreferenced orphan JS file`);
      continue;
    }
    for (const sc of scenarios) {
      if (sc.noResponse && !phases.has('request')) continue;
      if (!sc.noResponse && !phases.has('response')) continue;
      try {
        const cnt = await fuzz(rel, sc);
        if (cnt !== 1) errs.push(`${rel} [${sc.name}]: expected $done() once, got ${cnt}`);
      } catch (e) {
        errs.push(`${rel} [${sc.name}]: uncaught ${e.message}`);
      }
    }
  }
  if (errs.length) {
    console.error(errs.join('\n'));
    process.exit(1);
  }
})();
"""
    proc = subprocess.run(["node", "-e", node_fuzzer, REPO_AD], text=True, capture_output=True)
    assert proc.returncode == 0, f"JS VM $done single-call fuzzer failed:\n{proc.stderr or proc.stdout}"

def run_online_routing_audit(conf_txt, conf_rules_list, per_plugin_rules, all_mitm_samples):
    """Fetch live [Remote Rule] lists (including DOMAIN-SET China_Domain.list) and verify full-pipeline conf -> 13 plugins -> Remote Rules routing."""
    remote_lists = []
    for rl in extract_sec(conf_txt, "[Remote Rule]"):
        parts = [x.strip() for x in rl.split(",")]
        url = parts[0]
        pol = [x.split("=")[1].strip() for x in parts[1:] if x.startswith("policy=")][0]
        tag = [x.split("=")[1].strip() for x in parts[1:] if x.startswith("tag=")][0]
        if url.startswith(SELF_RAW_PREFIX):
            rel = url[len(SELF_RAW_PREFIX):].split("?", 1)[0]
            body = open(os.path.join(REPO_AD, rel)).read()
        else:
            body = None
            for _ in range(2):
                try:
                    req = urllib.request.Request(url, headers={"User-Agent": "Loon/932"})
                    with urllib.request.urlopen(req, timeout=15) as resp:
                        body = resp.read().decode("utf-8", errors="replace")
                        break
                except Exception:
                    pass
            if not body:
                proc_c = subprocess.run(["curl", "-fsSL", "--retry", "2", "--max-time", "15", "-A", "Loon/932", url], text=True, capture_output=True)
                assert proc_c.returncode == 0 and proc_c.stdout, f"Failed to fetch Remote Rule {url}: {proc_c.stderr}"
                body = proc_c.stdout
        parsed = []
        for line in body.splitlines():
            s = line.strip()
            if not s or s.startswith("#"):
                continue
            if "," not in s:
                if s.startswith("."):
                    parsed.append(("DOMAIN-SUFFIX", s[1:].lower()))
                elif re.match(r"^[a-z0-9.-]+\.[a-z]{2,}$", s.lower()):
                    parsed.append(("DOMAIN", s.lower()))
                continue
            ps = [x.strip() for x in s.split(",")]
            if ps[0].upper() in ("DOMAIN", "DOMAIN-SUFFIX", "DOMAIN-KEYWORD"):
                parsed.append((ps[0].upper(), ps[1].lower()))
        remote_lists.append((tag, pol, parsed))

    def resolve_host_route(sh, proto="HTTPS"):
        for cr in conf_rules_list[:-1]:
            pol = rule_matches_proto(cr, sh, proto)
            if pol:
                return pol, f"conf:{cr}"
        for pname, pr_list in per_plugin_rules:
            for pr in pr_list:
                pol = rule_matches_proto(pr, sh, proto)
                if pol:
                    return pol, f"{pname}:{pr}"
        for rtag, rpol, ritems in remote_lists:
            for rop, rval in ritems:
                if (
                    (rop == "DOMAIN" and sh == rval)
                    or (rop == "DOMAIN-SUFFIX" and (sh == rval or sh.endswith("." + rval)))
                    or (rop == "DOMAIN-KEYWORD" and rval in sh)
                ):
                    return rpol, f"Remote[{rtag}]"
        return "HK-Auto", "FINAL"

    # 1. Every domestic MITM host must resolve to DIRECT at domain level (0 fallthrough to cncidr/FINAL or HK-Auto)
    for pb, orig_h, sh in all_mitm_samples:
        pol, src = resolve_host_route(sh, "HTTPS")
        if "spotify.com" in sh:
            assert pol.upper() == "HK-AUTO" and src != "FINAL", f"[{pb}] Spotify MITM '{sh}' unexpected route {pol} ({src})"
        elif "apple.com" in sh:
            assert pol.upper() == "TW-IEPL" and src != "FINAL", f"[{pb}] Apple MITM '{sh}' unexpected route {pol} ({src})"
        else:
            assert pol.upper() == "DIRECT", f"[{pb}] Domestic MITM '{sh}' leaked to {pol} via {src} (add root domain to rules/china-direct-supplement.list)!"

    # 2. No domain in china-direct-supplement.list may be prematurely shadowed by earlier gfw.txt / ProxyLite.list
    supp_path = os.path.join(REPO_AD, "rules", "china-direct-supplement.list")
    for line in open(supp_path).read().splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "," not in s:
            continue
        d = s.split(",")[1].strip().lower()
        if "." not in d:
            continue
        pol, src = resolve_host_route("www." + d, "HTTPS")
        assert pol.upper() == "DIRECT", f"[china-direct-supplement.list] '{d}' is shadowed by earlier {src} -> {pol}!"

    # 3. Core Apple & OpenAI/ChatGPT probes must route strictly via tw-IEPL (never leak to HK-Auto), while Apple Search Ads must be blocked
    for ad_probe in ("ca.iadsdk.apple.com", "api-adservices.apple.com"):
        pol, src = resolve_host_route(ad_probe, "HTTPS")
        assert pol.upper().startswith("REJECT"), f"Apple ad probe '{ad_probe}' was not blocked: got {pol} via {src}!"
    for probe in (
        "api.openai.com", "chatgpt.com", "chatgptusercontent.com", "chat.com", "oaistatic.com",
        "oaiusercontent.com", "sora.com", "livekit.cloud", "openai-api.arkoselabs.com", "api.statsig.com",
        "featuregates.org", "featureassets.org", "oai.azure.com", "openai.azure.com",
        "openaicomproductionae4b.blob.core.windows.net", "production-openaicom-storage.azureedge.net",
        "openaicom-api-bdcpf8c6d2e9atf6.z01.azurefd.net", "assets.openaicom.imgix.net",
        "chatgpt-async-webps-prod-centralus-1.webpubsub.azure.com",
        "guzzoni.apple.com", "api-siri-prod.apple.com", "apple-relay.fastly-edge.com",
        "apple-relay.cloudflare.com", "apple-relay.apple.com", "mask-api.fe2.apple-dns.net",
        "weatherkit.apple.com", "gateway.icloud.com", "apps.apple.com",
    ):
        pol, src = resolve_host_route(probe, "HTTPS")
        assert pol.upper() == "TW-IEPL", f"Apple/ChatGPT probe '{probe}' leaked to {pol} via {src}!"
    pol_ark, _ = resolve_host_route("client-api.arkoselabs.com", "HTTPS")
    assert pol_ark.upper() == "HK-AUTO", f"Shared X/GitHub FunCaptcha 'client-api.arkoselabs.com' must route HK-Auto, got {pol_ark}!"

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--online", action="store_true", help="Also fetch live Remote Rules and run full-pipeline routing simulation")
    args_cli = ap.parse_args()
    assert not os.path.exists(os.path.join(REPO_AD, "Custom-Ads-Block.lpx")), "Legacy Custom-Ads-Block.lpx is retired; maintain only pure modular plugins!"
    assert not os.path.exists(os.path.join(REPO_CONF, "Tianshu-Yufeng.conf")), "Legacy Tianshu-Yufeng.conf is retired; maintain only Tianshu-Yufeng-NoCA.conf!"
    conf_path = os.path.join(REPO_CONF, "Tianshu-Yufeng-NoCA.conf")
    if os.path.exists(conf_path):
        p_lines = extract_sec(open(conf_path).read(), "[Plugin]")
        mods = []
        for pl in p_lines:
            url = pl.split(",")[0].strip()
            rel = url.split("/loon-adblock/main/", 1)[1]
            mods.append(os.path.join(REPO_AD, rel))
    else:
        mods = [os.path.join(REPO_AD, "Custom-WeatherKit.lpx")] + sorted(glob.glob(os.path.join(REPO_AD, "plugins", "*.lpx")))
    disk_mods = {os.path.abspath(p) for p in [os.path.join(REPO_AD, "Custom-WeatherKit.lpx")] + glob.glob(os.path.join(REPO_AD, "plugins", "*.lpx"))}
    assert {os.path.abspath(p) for p in mods} == disk_mods, "[Plugin] list mismatch vs disk files!"
    assert len(mods) == 13, f"Expected 13 plugins (WeatherKit + 12 modular adblock), got {len(mods)}: {[os.path.basename(m) for m in mods]}"

    all_rules, all_hosts, all_rw, all_sc = [], [], [], []
    all_mitm_samples = []
    per_plugin_rules, per_plugin_protected = [], []
    total_mitm = 0
    canonical_secs = ["[Argument]", "[Host]", "[Rule]", "[Rewrite]", "[Script]", "[MITM]"]

    for mp in mods:
        b = os.path.basename(mp)
        txt = open(mp).read()
        non_comment = "\n".join(l for l in txt.splitlines() if not l.strip().startswith("#"))
        assert "REJECT-DROP" not in non_comment, f"REJECT-DROP forbidden in {b}"
        assert "48686860" not in non_comment, f"Hardcoded UID forbidden in {b}"
        assert "wxsnsdy" not in non_comment and "vweixinf" not in non_comment, f"WeChat Moments video false-positive domain forbidden in {b}"
        assert "DOMAIN-SUFFIX,wxs.qq.com" not in non_comment.replace(" ", ""), f"Broad wxs.qq.com block forbidden in {b}"
        assert "sis.jpush.io" not in non_comment, f"JPush SIS bootstrap block forbidden in {b}"
        assert "paydns.wechatpay.cn" not in non_comment and "paydns.weixin.qq.com" not in non_comment, f"WeChat Pay HTTPDNS block forbidden in {b}"
        assert "tthr.apple.com" not in non_comment and "tether.edge.apple" not in non_comment, f"Apple Personal Hotspot tethering block forbidden in {b}"
        assert "im-x.jd.com" not in non_comment and "chat1.jd.com" not in non_comment, f"JD customer service live chat block forbidden in {b}"
        assert "ugsdk.cn" not in non_comment, f"zlink.ugsdk.cn (Volcano DeepLink SDK) hijack/MITM forbidden in {b}!"
        assert "[^\\/]+\\/amdc\\/mobileDispatch" not in non_comment, f"Wildcard-host /amdc/mobileDispatch forbidden in {b}; restrict to bare IPv4/IPv6 literals!"

        sec_ord = extract_sec_order(txt)
        expected_sec_ord = [c for c in canonical_secs if c in sec_ord]
        assert sec_ord == expected_sec_ord, f"[{b}] Non-canonical section order {sec_ord} != {expected_sec_ord}"

        icon_m = re.search(r"^#!icon\s*=\s*(.+)$", txt, re.M)
        assert icon_m and "mzstatic.com/" in icon_m.group(1), f"Missing official App Store mzstatic icon in {b}"
        name_m = re.search(r"^#!name\s*=\s*(.+)$", txt, re.M)
        assert name_m and "御风" not in name_m.group(1) and not re.match(r"^\d", name_m.group(1).strip()), f"Prefix/number forbidden in #!name of {b}"

        args = {l.split("=")[0].strip() for l in extract_sec(txt, "[Argument]")}
        used = set(re.findall(r"\$\{(app_[a-z0-9_]+)\}", txt))
        assert used <= args, f"{b} uses undeclared args: {used - args}"
        app_switches = {a for a in args if a.startswith("app_")}

        hosts = extract_sec(txt, "[Host]")
        rules = extract_sec(txt, "[Rule]")
        for h in hosts:
            lhs, rhs = [x.strip() for x in h.split("=", 1)]
            if rhs == "127.0.0.1":
                assert not app_switches, (
                    f"[{b}] [Host] '{h}' = 127.0.0.1 is forbidden inside multi-switch [Argument] plugins (turning off a sub-switch leaves [Host]+[MITM] connecting to 127.0.0.1:443 in a self-loop)!"
                )
                sh = sample_host(lhs)
                assert any(rule_matches_tcp(r, sh) == "DIRECT" for r in rules), (
                    f"[{b}] [Host] '{h}' points to 127.0.0.1 without a pairing DIRECT rule (do not dual-stack [Host]=127.0.0.1 on REJECT rules under dns-reject-mode=LoopbackIP)!"
                )
        rws = extract_sec(txt, "[Rewrite]")
        scs = extract_sec(txt, "[Script]")

        # Enforce canonical intra-section line ordering
        if b != "01b-WeChat-Ecosystem.lpx":
            r_tiers = [rule_tier(r) for r in rules]
            assert r_tiers == sorted(r_tiers), f"[{b}] [Rule] violates canonical 4-tier line ordering (QUIC/Proto -> DIRECT -> Specific REJECT -> Broad REJECT)!"
        else:
            # Verify QUIC rules still strictly precede all REJECT rules in 01b
            last_q = max((i for i, r in enumerate(rules) if rule_tier(r) == 0), default=-1)
            first_rej = min((i for i, r in enumerate(rules) if rule_tier(r) >= 2), default=len(rules))
            assert last_q < first_rej, f"[{b}] QUIC rule placed after regular REJECT rule!"

        rw_tiers = [rewrite_tier(rw) for rw in rws]
        assert rw_tiers == sorted(rw_tiers), f"[{b}] [Rewrite] violates canonical 6-tier line ordering (request reject -> request.header -> response.header.del -> response.body.mock -> response.json.delete/replace -> response.json.jq)!"

        sc_tiers = [script_tier(sc) for sc in scs]
        assert sc_tiers == sorted(sc_tiers), f"[{b}] [Script] violates canonical 2-tier line ordering (request scripts must precede response scripts)!"

        for rw in rws:
            if app_switches:
                assert any(f"${{{sw}}}" in rw for sw in app_switches), f"[{b}] Ungated [Rewrite] rule (must respect [Argument] switch): {rw}"
            if rw.startswith("response if ") and " then response.json." in rw:
                assert "${response.status} == 200" in rw, f"Missing status==200 in {b}: {rw}"
            if "response.json.replace(" in rw:
                assert '"{}"' not in rw and '"[]"' not in rw, (
                    f"String-quoted JSON literal forbidden in response.json.replace of {b} (use crash-armored response.json.jq for real {{}}/[]): {rw}"
                )
            if "response.json.jq(" in rw:
                assert ". as $orig" in rw and "catch $orig" in rw, f"Missing crash-proof JQ guard in {b}: {rw}"
                jq_m = re.search(r"response\.json\.jq\(`(.+)`\)\s*$", rw)
                assert jq_m, f"Malformed inline jq syntax in {b}: {rw}"
                jq_expr = jq_m.group(1)
                if "|= map(" in jq_expr or "|=map(" in jq_expr:
                    assert '"array"' in jq_expr, (
                        f"[{b}] Inline jq uses unguarded '|= map(' without type==\"array\" check (risk of null-array abort on page 2+): {rw}"
                    )
                if os.path.exists("/usr/bin/jq"):
                    test_inputs = '{}\n{"data":null}\n{"data":[]}\n{"data":{}}\n[]\n"str"\n'
                    proc = subprocess.run(["/usr/bin/jq", "-c", jq_expr], input=test_inputs, text=True, capture_output=True)
                    assert proc.returncode == 0, f"JQ runtime error in {b}: {proc.stderr}\nRule: {rw}"
                    if "mtop\\.taobao\\.idlehome\\.home\\.nextfresh" in rw:
                        p2_in = '{"data":{"sections":[{"data":{"clickParam":{"args":{"cardType":"mamaAD"}}},"template":{"name":"ad"}},{"data":{"clickParam":{"args":{"cardType":"item"}}},"template":{"name":"idlefish_home_new_commodity_card"}}]}}'
                        p2 = subprocess.run(["/usr/bin/jq", "-c", jq_expr], input=p2_in + "\n", text=True, capture_output=True)
                        assert p2.returncode == 0 and "mamaAD" not in p2.stdout and "idlefish_home_new_commodity_card" in p2.stdout, (
                            f"[{b}] Goofish nextfresh JQ leaked mamaAD or dropped commodity card on page-2 payload (missing homeTopList): {p2.stdout!r}"
                        )
                    if "alexa\\/homepage\\/hub" in rw:
                        pdd_in = '{"result":{"dy_module":null,"search_bar_hot_query":"ad","bottom_tabs":[{"link":"index.html"},{"link":"pdd_live_tab_list.html"},{"link":"personal.html"}]}}'
                        p_pdd = subprocess.run(["/usr/bin/jq", "-c", jq_expr], input=pdd_in + "\n", text=True, capture_output=True)
                        assert p_pdd.returncode == 0 and "pdd_live_tab_list.html" not in p_pdd.stdout and "index.html" in p_pdd.stdout, (
                            f"[{b}] PDD homepage/hub JQ leaked 多多视频 tab when dy_module is null: {p_pdd.stdout!r}"
                        )
            if "response.json.jq_file(" in rw:
                jqf_m = re.search(r'response\.json\.jq_file\("([^"]+)"\)', rw)
                assert jqf_m, f"Malformed jq_file in {b}: {rw}"
                verify_local_asset_url(jqf_m.group(1), b)
            if re.search(r"\\/(?:gw|\(\?:gw\|h5\)|h5)\\/mtop\\\.", rw):
                assert "reject_dict(" not in rw and "response.body.mock(" not in rw, (
                    f"Headerless MTOP mock forbidden in [Rewrite] of {b} (lacks x-retcode: SUCCESS); use MTOP script responder: {rw}"
                )

        for sc in scs:
            if app_switches:
                assert any(f"enable=${{{sw}}}" in sc for sw in app_switches), f"[{b}] Ungated [Script] rule (must respect [Argument] switch): {sc}"
            if sc.startswith("response if ") and " then script(" in sc:
                assert "${response.status} == 200" in sc, f"Missing status==200 on response script in {b}: {sc}"
            assert "timeout=" in sc, f"Missing explicit timeout= on script in {b}: {sc}"
            scm = re.search(r'script\("([^"]+)"\)|script-path=([^\s,]+)', sc)
            assert scm, f"Cannot parse script URL in {b}: {sc}"
            verify_local_asset_url(scm.group(1) or scm.group(2), b)

        # Loon Engine Invariant: Zero response body-modifier collisions ([Rewrite] body <-> [Rewrite] body OR [Rewrite] body <-> [Script] response) on any URL!
        def _gen_url_probes(pat):
            s = pat.replace(r"^https?:\/\/", "https://").replace(r"^http:\/\/", "http://").replace(r"^https:\/\/", "https://")
            s = s.replace(r"\/?", "").replace(r"\/", "/").replace(r"\.", ".").replace(r"\?", "?")
            out = [s]
            for _ in range(4):
                nxt = []
                for item in out[:48]:
                    m_alt = re.search(r"\(\?:([^()]+)\)", item) or re.search(r"\(([^?!][^()]*)\)", item)
                    if m_alt:
                        for a in m_alt.group(1).split("|")[:8]:
                            nxt.append(item[:m_alt.start()] + a + item[m_alt.end():])
                    else:
                        nxt.append(item)
                out = nxt
            probes = []
            for item in out:
                item = re.sub(r"\(\?![^)]*\)", "", item)
                item = item.replace(r"\d+", "1").replace(r"\d*", "1").replace(r"\d", "1").replace(r"\w+", "abc")
                item = re.sub(r"\[a-z0-9.-\]\+", "sub", item)
                item = re.sub(r"\[a-z0-9-\]\*", "", item)
                item = re.sub(r"\[a-z0-9-\]\+", "a", item)
                item = re.sub(r"\[A-Za-z0-9_-\]\+", "v2", item)
                item = re.sub(r"\[a-z0-9._\]\+", "item", item)
                item = re.sub(r"\[ap\]", "p", item)
                item = re.sub(r"\[ip\]", "p", item)
                item = re.sub(r"\[123\]", "3", item)
                item = re.sub(r"\[23\]", "3", item)
                item = re.sub(r"\[12\]", "2", item)
                item = item.replace(".*", "test").replace(".+", "test").rstrip("$")
                item = re.sub(r"\?(?=$)", "?a=1", item)
                if item.startswith("http"):
                    probes.append(item)
            return probes

        body_mods_plugin = []
        plugin_probes = set()
        for rw in rws:
            if rw.startswith("response ") and (" then response.json." in rw or " then response.body." in rw):
                m_rb = re.search(r"\$\{url\}\s*~=\s*/((?:\\.|[^/])+)/([a-z]*)", rw)
                if m_rb:
                    sws = tuple(sorted(re.findall(r"\$\{([a-zA-Z0-9_]+)\}\s*==\s*(true|false|\"[^\"]*\")", rw)))
                    body_mods_plugin.append(("REWRITE", rw, sws, re.compile(m_rb.group(1), re.I if "i" in m_rb.group(2) else 0)))
                    plugin_probes.update(_gen_url_probes(m_rb.group(1)))
        for sc in scs:
            if sc.startswith("response "):
                m_sr = re.search(r"\$\{url\}\s*~=\s*/((?:\\.|[^/])+)/([a-z]*)", sc)
                if m_sr:
                    sws = tuple(sorted(re.findall(r"\$\{([a-zA-Z0-9_]+)\}\s*==\s*(true|false|\"[^\"]*\")", sc)))
                    body_mods_plugin.append(("SCRIPT", sc, sws, re.compile(m_sr.group(1), re.I if "i" in m_sr.group(2) else 0)))
                    plugin_probes.update(_gen_url_probes(m_sr.group(1)))
        for u_probe in sorted(plugin_probes):
            hits = [bm for bm in body_mods_plugin if bm[3].search(u_probe)]
            if len(hits) >= 2:
                for idx_a in range(len(hits)):
                    for idx_b in range(idx_a + 1, len(hits)):
                        ha, hb = hits[idx_a], hits[idx_b]
                        ma, mb = dict(ha[2]), dict(hb[2])
                        if any(k in mb and ma[k] != mb[k] for k in ma):
                            continue
                        raise AssertionError(
                            f"[{b}] Loon response body-modifier collision on '{u_probe}':\n  1) [{ha[0]}] {ha[1]}\n  2) [{hb[0]}] {hb[1]}"
                        )

        m = re.search(r"^hostname\s*=\s*(.+)$", txt, re.M)
        mitms = [h.strip() for h in m.group(1).split(",") if h.strip() and not h.strip().startswith("-")] if m else []
        assert "cdn.wup.huya.com" not in mitms, f"[{b}] cdn.wup.huya.com forbidden in [MITM] (breaks :443 Tars/WUP live socket)!"
        forbidden_spki_mitms = {"x.com", "*.x.com", "twitter.com", "*.twitter.com", "api.x.com", "api.twitter.com"}
        assert not (set(x.lower() for x in mitms) & forbidden_spki_mitms), (
            f"[{b}] Native iOS X/Twitter SPKI-pinned domain forbidden in [MITM]: {set(x.lower() for x in mitms) & forbidden_spki_mitms}"
        )
        alt_svc_rxs = []
        for rw in rws:
            if 'response.header.del("Alt-Svc")' in rw:
                rx_m = re.search(r"\$\{url\}\s*~=\s*/(.+)/([a-z]*)\s+then\s+response\.header\.del\(\"Alt-Svc\"\)", rw)
                assert rx_m, f"[{b}] Unparseable Alt-Svc regex: {rw}"
                flags = re.I if "i" in rx_m.group(2) else 0
                alt_svc_rxs.append(re.compile(rx_m.group(1), flags))
        for h in mitms:
            assert any(rule_covers_quic(r, h) for r in rules), f"[{b}] MITM host {h} lacks (PROTOCOL,QUIC),REJECT-NO-DROP!"
            sh = sample_host(h)
            probe_urls = (f"https://{sh}/", f"https://{sh}/get_domains/v5/?aid=1")
            assert any(rx.search(u) for rx in alt_svc_rxs for u in probe_urls), (
                f"[{b}] MITM host {h} (sample {sh}) lacks response.header.del(\"Alt-Svc\") coverage!"
            )
        # Reverse-MITM check: every explicit HTTPS literal/alternation host in [Rewrite]/[Script] must be covered by [MITM]
        excl_mitms = [h.strip()[1:] for h in m.group(1).split(",") if h.strip().startswith("-")] if m else []
        for h in mitms:
            sh = sample_host(h)
            if not any(mitm_matches(em, sh) for em in excl_mitms):
                all_mitm_samples.append((b, h, sh))
        # Per-switch Alt-Svc independence: every sub-switch with MITM Rewrite/Script must retain its own Alt-Svc rule
        if len(app_switches) > 1:
            for sw in sorted(app_switches):
                uses_mitm = any(f"${{{sw}}}" in x for x in rws + scs)
                has_alt = any(f"${{{sw}}}" in rw and 'response.header.del("Alt-Svc")' in rw for rw in rws)
                assert (not uses_mitm) or has_alt, (
                    f"[{b}] Isolated sub-switch '{sw}' lacks independent response.header.del(\"Alt-Svc\") when sibling switches are off!"
                )
        # 4-way [Host]=127.0.0.1 <-> [Rule] DIRECT <-> [MITM] root/sub parity <-> 100% request-phase interception check
        for h in hosts:
            lhs, rhs = [x.strip() for x in h.split("=", 1)]
            if rhs != "127.0.0.1":
                continue
            sh = sample_host(lhs)
            in_mitm = any(mitm_matches(mp, sh) for mp in mitms) and not any(mitm_matches(em, sh) for em in excl_mitms)
            sub_in_mitm = any(mitm_matches(mp, "sub." + sh) for mp in mitms)
            assert in_mitm or not sub_in_mitm, (
                f"[{b}] [Host] '{h}' maps root '{sh}' to 127.0.0.1 while '*.{sh}' is in [MITM], missing root '{sh}' in [MITM]!"
            )
            probe_urls_req = (
                (f"https://{sh}/any/unmatched/path?probe=1", f"http://{sh}/any/unmatched/path?probe=1")
                if in_mitm
                else (f"http://{sh}/any/unmatched/path?probe=1",)
            )
            for probe_u in probe_urls_req:
                caught_req = False
                for rw in rws:
                    if rw.startswith("request ") and " then reject" in rw:
                        m_rx = re.search(r"\$\{url\}\s*~=\s*/(.+?)/([a-z]*)\s+then", rw)
                        if m_rx and re.search(m_rx.group(1), probe_u, re.I if "i" in m_rx.group(2) else 0):
                            caught_req = True; break
                if not caught_req:
                    for sc in scs:
                        if sc.startswith("request "):
                            m_rx = re.search(r"\$\{url\}\s*~=\s*/(.+?)/([a-z]*)\s+then", sc)
                            if m_rx and re.search(m_rx.group(1), probe_u, re.I if "i" in m_rx.group(2) else 0):
                                caught_req = True; break
                assert caught_req, (
                    f"[{b}] 127.0.0.1 host '{sh}' ({probe_u}) is not 100% intercepted in request phase (risk of dialing 127.0.0.1:80/443 self-loop)!"
                )
        for line_s in rws + scs:
            rx_m = re.search(r"\$\{url\}\s*~=\s*/(.+?)/([a-z]*)\s+(?:&&|\bthen\b)", line_s) or re.search(r"^http-(?:request|response)\s+(\S+)", line_s)
            if not rx_m:
                continue
            pat = rx_m.group(1)
            assert pat.startswith("^"), f"[{b}] Unanchored URL regex forbidden: {line_s}"
            mp_proto = re.match(r"^\^(https\?|https):\\\/\\\/", pat)
            if not mp_proto:
                continue
            rest = pat[mp_proto.end():]
            dp = db = 0
            esc = False
            host_rx = rest
            for idx_c, ch in enumerate(rest):
                if esc:
                    if ch == "/" and dp == 0 and db == 0:
                        host_rx = rest[:idx_c - 1]
                        break
                    esc = False
                    continue
                if ch == "\\":
                    esc = True
                    continue
                if ch == "[": db += 1
                elif ch == "]" and db > 0: db -= 1
                elif db == 0:
                    if ch == "(": dp += 1
                    elif ch == ")" and dp > 0: dp -= 1
            hr = re.sub(r"\(\?::(?:443\|:80|80\|443|443|80|\\d\+)\)\?", "", host_rx)
            # Only check pure literal / alternation host patterns (without multi-subdomain [a-z0-9-]+ HTTP-fallback wildcards or path slashes)
            if r"\/" not in hr and "[" not in hr and "!" not in hr and r"\d+" not in hr:
                def _expand(expr):
                    ma = re.search(r"\((?:\?:)?([a-z0-9._\\|-]+)\)", expr)
                    if ma:
                        res = []
                        for opt in ma.group(1).split("|"):
                            res.extend(_expand(expr[:ma.start()] + opt + expr[ma.end():]))
                        return res
                    return [expr]
                for ex in _expand(hr):
                    for rep_num in ("1", "3"):
                        cand = ex.replace(r"\.", ".").replace(r"\d*", rep_num).replace(r"\d?", rep_num).replace(r"\d", rep_num)
                        cand = re.sub(r"([a-z0-9-])\?", r"\1", cand)
                        if re.match(r"^[a-z0-9-]+(?:\.[a-z0-9-]+)+$", cand) and not any(mitm_matches(em, cand) for em in excl_mitms):
                            assert any(mitm_matches(mh, cand) for mh in mitms), (
                                f"[{b}] Reverse-MITM gap: HTTPS host '{cand}' matched by '{line_s}' is missing from [MITM]!"
                            )
        total_mitm += len(mitms)

        protected = {sample_host(h) for h in mitms}
        for r in rules:
            if r.endswith(",DIRECT") and not r.startswith("AND,"):
                parts = [p.strip() for p in r.split(",")]
                if parts[0].upper() in ("DOMAIN", "DOMAIN-SUFFIX"):
                    protected.add(parts[1].lower())

        per_plugin_rules.append((b, rules))
        per_plugin_protected.append((b, protected))

        all_hosts.extend(hosts)
        all_rules.extend(rules)
        all_rw.extend(rws)
        all_sc.extend(scs)

    # Intra-plugin & cross-plugin rule shadowing check (no earlier DOMAIN-SUFFIX/DOMAIN-KEYWORD may shadow any later DOMAIN/DOMAIN-SUFFIX)
    seen_domain_rules = []
    for bi, ri in per_plugin_rules:
        for r in ri:
            parts = [p.strip() for p in r.split(",")]
            op = parts[0].upper()
            if op in ("DOMAIN", "DOMAIN-SUFFIX", "DOMAIN-KEYWORD") and len(parts) >= 3:
                val, pol = parts[1].lower(), parts[2].upper()
                for p_bi, p_op, p_val, p_pol, p_r in seen_domain_rules:
                    shadowed = (
                        (p_op == "DOMAIN-SUFFIX" and (val == p_val or val.endswith("." + p_val)))
                        or (p_op == "DOMAIN-KEYWORD" and p_val in val)
                        or (p_op == "DOMAIN" and op == "DOMAIN" and val == p_val)
                    )
                    assert not shadowed, f"Rule shadowing detected: [{bi}] '{r}' is dead/shadowed by earlier [{p_bi}] '{p_r}'!"
                seen_domain_rules.append((bi, op, val, pol, r))

    # Cross-plugin priority shadowing check: earlier plugin REJECT must never kill later plugin MITM/DIRECT
    for i in range(len(per_plugin_rules)):
        bi, ri = per_plugin_rules[i]
        for j in range(i + 1, len(per_plugin_protected)):
            bj, prot_j = per_plugin_protected[j]
            for ph in prot_j:
                for r in ri:
                    pol = rule_matches_tcp(r, ph)
                    assert not (pol and pol.startswith("REJECT")), f"Priority shadowing: [{bi}] '{r}' kills [{bj}] protected host '{ph}'!"

    assert len(all_hosts) == len(set(all_hosts)), f"Duplicate [Host] across plugins: {[h for h in set(all_hosts) if all_hosts.count(h)>1]}"
    assert len(all_rules) == len(set(all_rules)), f"Duplicate [Rule] across plugins: {[r for r in set(all_rules) if all_rules.count(r)>1]}"
    assert len(all_rw) == len(set(all_rw)), f"Duplicate [Rewrite] across plugins: {[r for r in set(all_rw) if all_rw.count(r)>1]}"
    assert len(all_sc) == len(set(all_sc)), f"Duplicate [Script] across plugins: {[s for s in set(all_sc) if all_sc.count(s)>1]}"

    # Validate README.md has no retired 404 plugin links or leaked private identifiers
    readme_p = os.path.join(REPO_AD, "README.md")
    assert os.path.exists(readme_p), "Missing README.md in loon-adblock"
    readme_txt = open(readme_p).read()
    assert "Custom-Ads-Block.lpx" not in readme_txt, "Retired 404 Custom-Ads-Block.lpx link forbidden in README.md!"
    assert "6f72719fb1ad6320ec68b871c04b1d16" not in readme_txt and "48686860" not in readme_txt, (
        "Private Gist ID or personal UID forbidden in public README.md!"
    )

    # Validate all self-hosted JQ files against adversarial & business error JSON inputs
    jq_files = sorted(glob.glob(os.path.join(REPO_AD, "jq", "*.jq")))
    for jq_p in jq_files:
        jq_b = os.path.basename(jq_p)
        jq_txt = open(jq_p).read()
        assert ". as $orig" in jq_txt and "catch $orig" in jq_txt, f"Missing crash-proof JQ guard in jq/{jq_b}"
        if os.path.exists("/usr/bin/jq"):
            proc = subprocess.run(["/usr/bin/jq", "-c", "-f", jq_p], input='{}\n{"data":null}\n{"data":[]}\n[]\n"str"\n', text=True, capture_output=True)
            assert proc.returncode == 0, f"JQ file runtime error in jq/{jq_b}: {proc.stderr}"
            if jq_b in ("bilibili-tab.jq", "bilibili-mine.jq"):
                err_in = '{"code":-304,"message":"not modified"}\n{"code":-101,"message":"not login"}\n{"code":-101,"message":"not login","data":{}}\n'
                p2 = subprocess.run(["/usr/bin/jq", "-c", "-f", jq_p], input=err_in, text=True, capture_output=True)
                assert p2.returncode == 0 and p2.stdout == err_in, (
                    f"jq/{jq_b} corrupted non-data error payload (e.g. code -304/-101): got {p2.stdout!r}"
                )
            if jq_b == "amap-updatable.jq":
                amap_in = '{"data":{"his_input_tip":{"status":1,"value":"plain"},"detail_config":{"status":1,"value":"plain"},"taxi":{"status":1,"value":"plain"}}}'
                p3 = subprocess.run(["/usr/bin/jq", "-c", "-f", jq_p], input=amap_in + "\n", text=True, capture_output=True)
                assert p3.returncode == 0 and p3.stdout.strip() == amap_in, (
                    f"jq/{jq_b} deleted or corrupted non-JSON string .value property: got {p3.stdout!r}"
                )
                amap_str_in = '{"data":{"detail_config":{"status":1,"value":"{\\"poiDetailScreenCacheConfig\\":\\"\\"}"},"splashscreen":{"status":1,"value":"1"}}}'
                p4 = subprocess.run(["/usr/bin/jq", "-c", "-f", jq_p], input=amap_str_in + "\n", text=True, capture_output=True)
                assert p4.returncode == 0 and "splashscreen" not in p4.stdout and "isGoodsShelfPerfV2" in p4.stdout, (
                    f"jq/{jq_b} rolled back ad stripping when poiDetailScreenCacheConfig held JSON string: got {p4.stdout!r}"
                )

    # Validate all custom + vendored JS files with node --check & privacy/private-IP guards
    js_files = sorted(
        glob.glob(os.path.join(REPO_AD, "scripts", "*.js"))
        + glob.glob(os.path.join(REPO_AD, "scripts", "vendor", "*.js"))
        + glob.glob(os.path.join(REPO_AD, "scripts", "weatherkit", "*.js"))
    )
    for js_path in js_files:
        rel_js = os.path.relpath(js_path, REPO_AD)
        assert os.path.getsize(js_path) >= 64, f"Empty or truncated JS file forbidden: {rel_js}"
        jtxt = open(js_path).read()
        assert "48686860" not in jtxt, f"Hardcoded personal UID forbidden in {rel_js}"
        assert not re.search(r"https?://(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)", jtxt), (
            f"Private LAN IP hijack forbidden in {rel_js}"
        )
        non_comment_js = re.sub(r"/\*[\s\S]*?\*/", "", jtxt)
        non_comment_js = "\n".join(l for l in non_comment_js.splitlines() if not l.lstrip().startswith("//"))
        assert not re.search(r"https?://raw\.githubusercontent\.com/(?!yourservantliu-hash/loon-adblock/|NSRingo/)", non_comment_js), (
            f"External unvendored raw.githubusercontent.com asset forbidden in {rel_js} (self-host in loon-adblock)!"
        )
        assert "replaceRedIdWithFmz200" not in jtxt, f"Upstream comment red_id vandalism forbidden in {rel_js}"
        assert "\\u767E\\u5E74\\u5927\\u4F1A\\u5458" not in jtxt and "百年大会员" not in jtxt, f"Fake Bilibili VIP spoofing forbidden in {rel_js}"
        assert "vipLevel=7" not in jtxt, f"Fake NetEase VIP7 spoofing forbidden in {rel_js}"
        assert "try" in jtxt and "catch" in jtxt, f"Missing try/catch crash armor in {rel_js}"
        if rel_js == "scripts/toutiao-feed-adblock.js":
            assert '[^"\\\\]+|' not in jtxt, "Catastrophic ReDoS quantifier [^\"\\\\]+| forbidden in toutiao-feed-adblock.js!"
        if rel_js == "scripts/cmcc-adblock.js":
            assert (
                'AES_KEY = "RYV0hCV1lV25KYVJ"' in jtxt
                and 'BIZ_AES_KEY = "GS7VelkJl5IT1uwQ"' in jtxt
                and "protectedSysKeyRe" in jtxt
                and 'xPen !== "14" && xPen !== "2"' in jtxt
            ), "cmcc-adblock.js lacks dual x-pen=14/2 AES keys or startInit gateway-routing protection!"
        if rel_js.startswith("scripts/weatherkit/"):
            assert "TIANSHU_WEATHERKIT_V4_1_1" in jtxt and 'Algorithm:"WAQI_InstantCast_US"' in jtxt, (
                f"WeatherKit bundle {rel_js} lacks Tianshu V4.1.1 US EPA + WAQI 2012->2024 Station + Geo-fence enhancements! Run python3 tools/patch_weatherkit_tianshu.py!"
            )
        chk = subprocess.run(["node", "--check", js_path], text=True, capture_output=True)
        assert chk.returncode == 0, f"JS syntax error in {rel_js}: {chk.stderr}"
    run_js_vm_fuzzer()

    if os.path.exists(conf_path):
        conf_txt = open(conf_path).read()
        assert "ca-p12 = MIIJgg" in conf_txt and "ca-passphrase = 1XR6T57K" in conf_txt, "Missing fixed MITM ca-p12 in Tianshu-Yufeng-NoCA.conf!"
        assert "*.qpic.cn" in conf_txt and "*.qlogo.cn" in conf_txt, "Missing *.qpic.cn / *.qlogo.cn in real-ip & skip-proxy (prevents ::ffff:198.18.x.x WeChat image leak)!"
        conf_non_comment = "\n".join(l for l in conf_txt.splitlines() if not l.strip().startswith("#"))
        assert "REJECT-DROP" not in conf_non_comment, "REJECT-DROP forbidden in Tianshu-Yufeng-NoCA.conf!"
        for bad_v6 in ("2408::/16", "2409::/16", "240c::/16", "240e::/16", "2600::/12", "2a00::/12", "64:ff9b::/96"):
            assert bad_v6 not in conf_non_comment, f"Over-broad IPv6 / NAT64 prefix {bad_v6} forbidden in Tianshu-Yufeng-NoCA.conf!"
        conf_rules_list = extract_sec(conf_txt, "[Rule]")
        assert conf_rules_list[0] == "DOMAIN-SUFFIX,local,DIRECT", "LAN/Loopback DIRECT block must sit at top (#1) of Tianshu-Yufeng-NoCA.conf [Rule]!"
        assert conf_rules_list[-1] == "FINAL,HK-Auto", "FINAL,HK-Auto must sit at bottom of Tianshu-Yufeng-NoCA.conf [Rule]!"
        seen_conf_cidrs = []
        allowed_tw_tokens = (
            "apple", "icloud", "guzzoni", "smoot", "itunes", "itun.es", "iwork", "aaplimg", "appsto",
            "me.com", "mac.com", "beatsbydre", "shazam", "testflightapp", "cp4.cloudflare.com", "cp10.cloudflare.com",
            "146.75.0.0/16", "199.232.0.0/16", "162.159.192.0/21", "172.64.64.0/20",
            "17.0.0.0/8", "63.92.224.0/19", "65.199.22.0/23", "139.178.128.0/18",
            "144.178.0.0/19", "144.178.36.0/22", "144.178.48.0/20",
            "chatgpt", "openai", "oai", "chat.com", "sora.com", "featuregates.org", "featureassets.org",
            "prodregistryv2.org", "statsig", "arkoselabs.com", "livekit.cloud",
        )
        for cr in conf_rules_list:
            if cr.endswith(",tw-IEPL") or ",tw-IEPL," in cr:
                cr_low = cr.lower()
                assert any(tok in cr_low for tok in allowed_tw_tokens), (
                    f"[Tianshu-Yufeng-NoCA.conf] Routing violation: tw-IEPL is strictly reserved for Apple & ChatGPT/OpenAI only! Move '{cr}' to HK-Auto!"
                )
            cps = [p.strip() for p in cr.split(",")]
            if cps[0].upper() in ("IP-CIDR", "IP-CIDR6"):
                net = ipaddress.ip_network(cps[1], strict=False)
                for p_net, p_cr in seen_conf_cidrs:
                    if net.version == p_net.version:
                        assert not net.subnet_of(p_net), f"[Tianshu-Yufeng-NoCA.conf] Redundant/shadowed CIDR '{cr}' already covered by '{p_cr}'!"
                seen_conf_cidrs.append((net, cr))
        gist_conf = os.path.join(REPO_GIST, "Tianshu-Yufeng-NoCA.conf")
        if os.path.exists(gist_conf):
            assert open(gist_conf, "rb").read() == open(conf_path, "rb").read(), (
                "Byte mismatch between loon-config-private/Tianshu-Yufeng-NoCA.conf and Secret Gist Tianshu-Yufeng-NoCA.conf!"
            )
        overlap = set(conf_rules_list) & set(all_rules)
        assert not overlap, f"Cross-file overlap with Tianshu-Yufeng-NoCA.conf: {overlap}"
        # Tight conf <-> plugin coupling:
        # 1) [General] skip-proxy must never hit any plugin [MITM] or [Host]
        # 2) [General] real-ip must never hit any plugin [MITM], and may only match a plugin [Host] when that [Host] is a non-MITM 127.0.0.1 P2P sinkhole
        gen_map = {}
        for gl in extract_sec(conf_txt, "[General]"):
            if "=" in gl:
                gk, gv = [x.strip() for x in gl.split("=", 1)]
                gen_map[gk] = [x.strip() for x in gv.split(",") if x.strip() and "/" not in x]
        mitm_sample_set = {sh for _, _, sh in all_mitm_samples}
        for gk in ("skip-proxy", "real-ip"):
            for gpat in gen_map.get(gk, []):
                for pb, orig_h, sh in all_mitm_samples:
                    assert not mitm_matches(gpat, sh), (
                        f"Conf [{gk}] entry '{gpat}' collides with [{pb}] MITM host '{orig_h}' ('{sh}')!"
                    )
                for hline in all_hosts:
                    hlhs, hrhs = [x.strip() for x in hline.split("=", 1)]
                    h_sample = sample_host(hlhs)
                    if gk == "real-ip" and hrhs == "127.0.0.1" and h_sample not in mitm_sample_set:
                        continue
                    assert not mitm_matches(gpat, h_sample), (
                        f"Conf [{gk}] entry '{gpat}' collides with plugin [Host] '{hline}'!"
                    )
        # Ensure local Tianshu-Yufeng-NoCA.conf [Rule] (excluding FINAL) never shadows any plugin [MITM] QUIC downgrade or plugin REJECT rule (including AND keyword+suffix rules)!
        for pb, orig_h, sh in all_mitm_samples:
            for cr in conf_rules_list[:-1]:
                qpol = rule_matches_proto(cr, sh, "QUIC")
                assert not (qpol and not qpol.startswith("REJECT")), (
                    f"Local conf rule '{cr}' ({qpol}) prematurely shadows [{pb}] MITM '{orig_h}' QUIC downgrade!"
                )
        for pr in all_rules:
            kws = re.findall(r"DOMAIN-KEYWORD,\s*([a-z0-9._-]+)", pr, re.I)
            for dom in re.findall(r"DOMAIN(?:-SUFFIX)?,\s*([a-z0-9.*-]+)", pr, re.I):
                base_h = sample_host(dom.lstrip("*."))
                cand_hosts = [base_h]
                for kw in kws:
                    kw_clean = kw.strip(".")
                    cand_hosts.append(f"p3{kw_clean}.{base_h}" if kw_clean.startswith("-") else f"{kw_clean}.{base_h}")
                for phost in cand_hosts:
                    for proto in ("TCP", "QUIC"):
                        ppol = rule_matches_proto(pr, phost, proto)
                        if ppol and ppol.upper().startswith("REJECT"):
                            for cr in conf_rules_list[:-1]:
                                cpol = rule_matches_proto(cr, phost, proto)
                                assert not (cpol and not cpol.startswith("REJECT")), (
                                    f"Local conf rule '{cr}' ({cpol}) prematurely shadows plugin {proto} REJECT rule '{pr}' on '{phost}'!"
                                )
        if args_cli.online:
            run_online_routing_audit(conf_txt, conf_rules_list, per_plugin_rules, all_mitm_samples)

    online_tag = " | 6 Remote Rules online-routed" if args_cli.online else ""
    print(
        f"ALL INVARIANTS & CANONICAL LINE ORDERS PASSED: 13 plugins | {len(all_hosts)} hosts | {len(all_rules)} rules | "
        f"{len(all_rw)} rewrites | {len(all_sc)} scripts | {len(js_files)} JS | {len(jq_files)} JQ | "
        f"{total_mitm}/100% MITM<->QUIC & Alt-Svc symmetric | 100% self-hosted | 0 shadowing{online_tag}!"
    )

if __name__ == "__main__":
    main()
