#!/usr/bin/env python3
"""Automated invariant & cross-plugin shadowing verifier for the Tianshu-Yufeng 12+1 Modular Loon Plugin Suite."""
import glob, os, re, subprocess, sys

REPO_AD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO_CONF = os.path.join(os.path.dirname(REPO_AD), "loon-config-private")
REPO_GIST = os.path.join(os.path.dirname(REPO_AD), "gist-6f72719fb1ad6320ec68b871c04b1d16")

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

def rule_matches_tcp(rule_str, host):
    if rule_str.startswith("AND,"):
        idx = rule_str.rfind(",")
        cond, pol = rule_str[:idx], rule_str[idx+1:].strip()
        return pol if eval_loon_cond(cond, host, "TCP") else None
    parts = [p.strip() for p in rule_str.split(",")]
    if len(parts) < 3:
        return None
    op, val, pol = parts[0].upper(), parts[1].lower(), parts[2].upper()
    if op == "DOMAIN" and host == val: return pol
    if op == "DOMAIN-SUFFIX" and (host == val or host.endswith("." + val)): return pol
    if op == "DOMAIN-KEYWORD" and val in host: return pol
    return None

def rule_covers_quic(rule_str, host):
    if not rule_str.startswith("AND,") or not rule_str.endswith(",REJECT-NO-DROP"):
        return False
    cond = rule_str[:-len(",REJECT-NO-DROP")]
    return eval_loon_cond(cond, sample_host(host), "QUIC")

def main():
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
    assert {os.path.abspath(p) for p in mods} == disk_mods, f"[Plugin] list mismatch vs disk files!"
    assert len(mods) == 13, f"Expected 13 plugins (WeatherKit + 12 modular adblock), got {len(mods)}: {[os.path.basename(m) for m in mods]}"

    all_rules, all_hosts, all_rw, all_sc = [], [], [], []
    per_plugin_rules, per_plugin_protected = [], []
    total_mitm = 0

    for mp in mods:
        b = os.path.basename(mp)
        txt = open(mp).read()
        non_comment = "\n".join(l for l in txt.splitlines() if not l.strip().startswith("#"))
        assert "REJECT-DROP" not in non_comment, f"REJECT-DROP forbidden in {b}"
        assert "48686860" not in non_comment, f"Hardcoded UID forbidden in {b}"
        assert "wxsnsdy" not in non_comment and "vweixinf" not in non_comment, f"WeChat Moments video false-positive domain forbidden in {b}"
        assert "DOMAIN-SUFFIX,wxs.qq.com" not in non_comment.replace(" ", ""), f"Broad wxs.qq.com block forbidden in {b}"

        icon_m = re.search(r"^#!icon\s*=\s*(.+)$", txt, re.M)
        assert icon_m and "mzstatic.com/" in icon_m.group(1), f"Missing official App Store mzstatic icon in {b}"
        name_m = re.search(r"^#!name\s*=\s*(.+)$", txt, re.M)
        assert name_m and "御风" not in name_m.group(1) and not re.match(r"^\d", name_m.group(1).strip()), f"Prefix/number forbidden in #!name of {b}: {name_m.group(1) if name_m else None}"

        args = {l.split("=")[0].strip() for l in extract_sec(txt, "[Argument]")}
        used = set(re.findall(r"\$\{(app_[a-z0-9_]+)\}", txt))
        assert used <= args, f"{b} uses undeclared args: {used - args}"

        hosts = extract_sec(txt, "[Host]")
        rules = extract_sec(txt, "[Rule]")
        rws = extract_sec(txt, "[Rewrite]")
        scs = extract_sec(txt, "[Script]")

        for rw in rws:
            if rw.startswith("response if ") and " then response.json." in rw:
                assert "${response.status} == 200" in rw, f"Missing status==200 in {b}: {rw}"
            if "response.json.jq(" in rw:
                assert ". as $orig" in rw and "catch $orig" in rw, f"Missing crash-proof JQ guard in {b}: {rw}"
                jq_m = re.search(r"response\.json\.jq\(`(.+)`\)\s*$", rw)
                assert jq_m, f"Malformed inline jq syntax in {b}: {rw}"
                jq_expr = jq_m.group(1)
                if os.path.exists("/usr/bin/jq"):
                    test_inputs = "{}\n{\"data\":null}\n{\"data\":[]}\n[]\n\"str\"\n"
                    proc = subprocess.run(["/usr/bin/jq", "-c", jq_expr], input=test_inputs, text=True, capture_output=True)
                    assert proc.returncode == 0, f"JQ runtime error in {b}: {proc.stderr}\nRule: {rw}"
            if re.search(r"\\/(?:gw|\(\?:gw\|h5\)|h5)\\/mtop\\\.", rw):
                assert "reject_dict(" not in rw and "response.body.mock(" not in rw, (
                    f"Headerless MTOP mock forbidden in [Rewrite] of {b} (lacks x-retcode: SUCCESS); use MTOP script responder: {rw}"
                )

        for sc in scs:
            if sc.startswith("response if ") and " then script(" in sc:
                assert "${response.status} == 200" in sc, f"Missing status==200 on response script in {b}: {sc}"
            if sc.startswith(("request if ", "response if ")) and " then script(" in sc:
                assert "timeout=" in sc, f"Missing explicit timeout= on script in {b}: {sc}"

        m = re.search(r"^hostname\s*=\s*(.+)$", txt, re.M)
        mitms = [h.strip() for h in m.group(1).split(",") if h.strip() and not h.strip().startswith("-")] if m else []
        for h in mitms:
            assert any(rule_covers_quic(r, h) for r in rules), f"[{b}] MITM host {h} lacks (PROTOCOL,QUIC),REJECT-NO-DROP!"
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

    for js_path in sorted(glob.glob(os.path.join(REPO_AD, "scripts", "*.js"))):
        jb = os.path.basename(js_path)
        jtxt = open(js_path).read()
        assert "48686860" not in jtxt, f"Hardcoded personal UID forbidden in scripts/{jb}"
        chk = subprocess.run(["node", "--check", js_path], text=True, capture_output=True)
        assert chk.returncode == 0, f"JS syntax error in scripts/{jb}: {chk.stderr}"

    if os.path.exists(os.path.join(REPO_CONF, "Tianshu-Yufeng-NoCA.conf")):
        conf_txt = open(os.path.join(REPO_CONF, "Tianshu-Yufeng-NoCA.conf")).read()
        assert "ca-p12 = MIIJgg" in conf_txt and "ca-passphrase = 1XR6T57K" in conf_txt, "Missing fixed MITM ca-p12 in Tianshu-Yufeng-NoCA.conf!"
        assert "REJECT-DROP" not in "\n".join(l for l in conf_txt.splitlines() if not l.strip().startswith("#")), "REJECT-DROP forbidden in Tianshu-Yufeng-NoCA.conf!"
        gist_conf = os.path.join(REPO_GIST, "Tianshu-Yufeng-NoCA.conf")
        if os.path.exists(gist_conf):
            assert open(gist_conf, "rb").read() == open(os.path.join(REPO_CONF, "Tianshu-Yufeng-NoCA.conf"), "rb").read(), (
                "Byte mismatch between loon-config-private/Tianshu-Yufeng-NoCA.conf and Secret Gist Tianshu-Yufeng-NoCA.conf!"
            )
        conf_rules = set(extract_sec(conf_txt, "[Rule]"))
        overlap = conf_rules & set(all_rules)
        assert not overlap, f"Cross-file overlap with Tianshu-Yufeng-NoCA.conf: {overlap}"

    print(f"ALL INVARIANTS PASSED: 13 plugins | {len(all_hosts)} hosts | {len(all_rules)} rules | {len(all_rw)} rewrites | {len(all_sc)} scripts | {total_mitm}/100% MITM<->QUIC symmetric | 0 cross-plugin shadowing!")

if __name__ == "__main__":
    main()
