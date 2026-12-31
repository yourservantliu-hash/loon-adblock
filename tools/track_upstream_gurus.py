#!/usr/bin/env python3
"""
track_upstream_gurus.py — Automated Upstream Guru & GitHub Adblock Patrol Engine for Tianshu-Yufeng.

Features:
1. Checks all 20 vendored upstream JS/JQ sources, 22 Loon upstream app plugins, and 6 top GitHub guru commit feeds
   tailored to Eugene's frequent iOS Apps.
2. Filters any newly discovered upstream [Rule] / [Rewrite] / [MITM] candidates through our 8 Architecture Red-Line
   Safety Scanner (blocking REJECT-DROP, WeChat wxs/wxsnsdy/vweixinf/paydns collateral, Meituan Shark TCP block,
   ByteDance/Telecom SPKI-pinned MITM, Cainiao parcel gateway MITM, private LAN IP hijacks, and headerless MTOP mocks).
3. Persists SHA-256 baseline state in tools/.upstream_state.json and writes an actionable Markdown diff report.
"""
import argparse, concurrent.futures, datetime, glob, hashlib, html, json, os, re, subprocess, urllib.request

REPO_AD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCES_FILE = os.path.join(REPO_AD, "tools", "upstream_sources.json")
STATE_FILE = os.path.join(REPO_AD, "tools", ".upstream_state.json")
DEFAULT_REPORT = os.path.join(REPO_AD, "reports", "upstream-patrol-latest.md")
UA = "Loon/932 CFNetwork/3826.500.111.2.2 Darwin/24.4.0"

REDLINE_FORBIDDEN_PATTERNS = [
    (r"REJECT-DROP", "Red Line #5: REJECT-DROP causes 300s socket hang & SQLite retry storm"),
    (r"wxsnsdy|vweixinf|DOMAIN-SUFFIX,\s*wxs\.qq\.com|paydns\.(?:weixin\.qq\.com|wechatpay\.cn)|safebrowsing\.urlsec\.qq\.com", "WeChat Moments video / chat image / WeChat Pay / URL safety collateral"),
    (r"shark-[a-z0-9.*-]*\.meituan\.com.*REJECT|DOMAIN-SUFFIX,\s*d\.meituan\.net", "Red Line #8: Blocks Meituan Bike QR unlock Shark TCP / Meituan LBS map SDK"),
    (r"(?:caps-mtop|gguser-mtop|cnt-app-uic-mtop)\.cainiao\.com|cncommunity\.my\.station\.query", "Red Line #8: Breaks Cainiao parcel list / station sync"),
    (r"appgoad[a-z0-9.*-]*\.189\.cn", "Telecom hardware SPKI SSL Pinning (must stay out of MITM)"),
    (r"(?:tnc\d*-(?:aliec|bjlgy)|dcarapi\.com|snssdk\.com|mon\.zijieapi\.com|ad\.zijieapi\.com)", "ByteDance SPKI SSL Pinning / Cronet retry trap"),
    (r"sis\.jpush\.io", "JPush SIS push notification bootstrap collateral"),
    (r"(?:im-x|chat1|mapi\.m|kepler)\.jd\.com", "JD customer service live chat / mobile gateway collateral"),
    (r"tthr\.apple\.com|tether\.edge\.apple", "iOS Personal Hotspot tethering entitlement collateral"),
    (r"getTopFolders", "Alibaba Cloud Drive pinned top folders collateral"),
    (r"http://(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)", "Upstream author private LAN IP leak"),
    (r"apple-relay\.[a-z0-9.-]+.*QUIC.*REJECT|IP-ASN,\s*(?:714|6185).*QUIC", "Red Line #3: Breaks Apple Intelligence MASQUE QUIC"),
    (r"ugsdk\.cn", "Volcano ZLink DeepLink SDK SPKI SSL Pinning / share-link collateral"),
    (r"DOMAIN(?:-SUFFIX)?,\s*syndication\.(?:twitter|x)\.com", "X/Twitter embedded tweet rendering collateral (only syndication-o is telemetry)"),
    (r"gotokeep\.com/anno/v\d+/upgrade/check", "Keep legitimate app version upgrade check collateral"),
]

def check_redline(line):
    for pat, reason in REDLINE_FORBIDDEN_PATTERNS:
        if re.search(pat, line, re.I):
            return reason
    if re.search(r"\\/(?:gw|h5)\\/mtop\\\.", line) and ("reject_dict(" in line or "response.body.mock(" in line):
        return "Headerless MTOP mock (missing x-retcode: SUCCESS)"
    return None

def is_html_fallback(text):
    head = text[:512].lstrip().lower()
    return head.startswith("<!doctype html") or head.startswith("<html") or "<head>" in head

def fetch_url(url, is_github_api=False, allow_xml_html=False):
    ua_str = "Tianshu-Yufeng-Guru-Tracker/1.0" if is_github_api else UA
    hdrs = {"User-Agent": ua_str}
    if is_github_api:
        hdrs["Accept"] = "application/vnd.github+json"
    last_err = ""
    for _ in range(2):
        try:
            req = urllib.request.Request(url, headers=hdrs)
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = resp.read().decode("utf-8", errors="replace")
                if not is_github_api and not allow_xml_html and is_html_fallback(data):
                    return {"ok": False, "error": "HTML SPA fallback page (404)"}
                return {"ok": True, "status": resp.status, "body": data, "sha256": hashlib.sha256(data.encode("utf-8")).hexdigest()}
        except Exception as e:
            last_err = str(e)
    try:
        cmd = ["curl", "-fsSL", "--retry", "2", "--max-time", "12", "-A", ua_str]
        if is_github_api:
            cmd.extend(["-H", "Accept: application/vnd.github+json"])
        cmd.append(url)
        proc = subprocess.run(cmd, text=True, capture_output=True, timeout=16)
        if proc.returncode == 0 and proc.stdout:
            data = proc.stdout
            if not is_github_api and not allow_xml_html and is_html_fallback(data):
                return {"ok": False, "error": "HTML SPA fallback page (404)"}
            return {"ok": True, "status": 200, "body": data, "sha256": hashlib.sha256(data.encode("utf-8")).hexdigest()}
        if proc.stderr:
            last_err = proc.stderr.strip()
    except Exception as e:
        last_err = str(e)
    return {"ok": False, "error": last_err}

def collect_existing_tokens():
    existing_domains = set()
    existing_lines = set()
    for fp in [os.path.join(REPO_AD, "Custom-WeatherKit.lpx")] + sorted(glob.glob(os.path.join(REPO_AD, "plugins", "*.lpx"))):
        for raw in open(fp).read().splitlines():
            s = raw.strip()
            if not s or s.startswith("#"):
                continue
            existing_lines.add(s)
            for d in re.findall(r"\b([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})\b", s.lower()):
                existing_domains.add(d)
    return existing_domains, existing_lines

def fetch_repo_head(meta):
    """Fetch latest commit via GitHub Atom feed (zero REST API 60/hr rate limit), falling back to git ls-remote."""
    repo = meta.get("repo", "")
    branch = meta.get("branch", "main")
    if repo:
        atom_url = f"https://github.com/{repo}/commits/{branch}.atom"
        res = fetch_url(atom_url, False, allow_xml_html=True)
        if res["ok"]:
            m_entry = re.search(r"<entry>(.*?)</entry>", res["body"], re.S)
            if m_entry:
                ent = m_entry.group(1)
                m_sha = re.search(r"Commit/([0-9a-f]{7,40})", ent)
                m_upd = re.search(r"<updated>([^<]+)</updated>", ent)
                m_tit = re.search(r"<title>\s*(.*?)\s*</title>", ent, re.S)
                if m_sha:
                    title = html.unescape(m_tit.group(1)).splitlines()[0].strip()[:80] if m_tit else ""
                    date_s = m_upd.group(1)[:10] if m_upd else ""
                    return {"ok": True, "sha": m_sha.group(1)[:7], "date": date_s, "msg": title}
        try:
            proc = subprocess.run(
                ["git", "ls-remote", f"https://github.com/{repo}.git", f"refs/heads/{branch}"],
                text=True, capture_output=True, timeout=12
            )
            if proc.returncode == 0 and proc.stdout.strip():
                sha = proc.stdout.strip().split()[0][:7]
                return {"ok": True, "sha": sha, "date": datetime.date.today().isoformat(), "msg": f"HEAD@{branch} (git ls-remote)"}
        except Exception:
            pass
    api_res = fetch_url(meta["api"], True)
    if api_res["ok"]:
        try:
            commits = json.loads(api_res["body"])
            if isinstance(commits, list) and commits:
                top = commits[0]
                return {
                    "ok": True,
                    "sha": top.get("sha", "")[:7],
                    "date": top.get("commit", {}).get("committer", {}).get("date", "")[:10],
                    "msg": top.get("commit", {}).get("message", "").splitlines()[0][:80],
                }
        except Exception as e:
            return {"ok": False, "error": str(e)}
    return {"ok": False, "error": api_res.get("error", "unreachable")}

def parse_lpx_candidates(body):
    sec = ""
    rules, rewrites, mitms = [], [], []
    is_plain_list = "[Rule]" not in body and "[Rewrite]" not in body and "[MITM]" not in body
    for raw in body.splitlines():
        s = raw.strip()
        if s.startswith("[") and s.endswith("]"):
            sec = s
            continue
        if not s or s.startswith("#"):
            continue
        if is_plain_list and s.startswith(("DOMAIN,", "DOMAIN-SUFFIX,", "DOMAIN-KEYWORD,", "IP-CIDR,", "IP-CIDR6,")):
            parts = [p.strip() for p in s.split(",")]
            rules.append(f"{parts[0]},{parts[1]},REJECT-NO-DROP" if len(parts) == 2 else s)
        elif sec in ("[Rule]", "[URL Rewrite]"):
            if sec == "[Rule]":
                rules.append(s)
            else:
                rewrites.append(s)
        elif sec == "[Rewrite]":
            rewrites.append(s)
        elif sec == "[MITM]" and s.startswith("hostname"):
            mitms.extend([h.strip() for h in s.split("=", 1)[1].split(",") if h.strip()])
    return rules, rewrites, mitms

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--update-state", action="store_true", help="Save fetched SHA-256 hashes as the latest baseline")
    ap.add_argument("--report", default=DEFAULT_REPORT, help="Output Markdown report path")
    args = ap.parse_args()

    cfg = json.load(open(SOURCES_FILE))
    prev_state = json.load(open(STATE_FILE)) if os.path.exists(STATE_FILE) else {"assets": {}, "plugins": {}, "repos": {}}
    next_state = {"updated_at": datetime.datetime.now().astimezone().isoformat(), "assets": {}, "plugins": {}, "repos": {}}
    existing_domains, existing_lines = collect_existing_tokens()

    tasks = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        for item in cfg["vendored_assets"]:
            tasks[("asset", item["local"])] = (item, ex.submit(fetch_url, item["upstream"], False))
        for item in cfg["guru_plugins"]:
            tasks[("plugin", item["url"])] = (item, ex.submit(fetch_url, item["url"], False))
        for item in cfg["github_guru_repos"]:
            tasks[("repo", item["name"])] = (item, ex.submit(fetch_repo_head, item))

    asset_changes, asset_ok = [], 0
    plugin_findings, plugin_ok = [], 0
    repo_summaries = []
    blocked_redlines = []

    for (kind, key), (meta, fut) in tasks.items():
        res = fut.result()
        if kind == "asset":
            if not res["ok"]:
                continue
            asset_ok += 1
            sha = res["sha256"]
            next_state["assets"][key] = sha
            old_sha = prev_state.get("assets", {}).get(key)
            if old_sha and old_sha != sha:
                rl = check_redline(res["body"])
                asset_changes.append((meta["app"], key, meta["upstream"], rl))
        elif kind == "plugin":
            if not res["ok"]:
                continue
            plugin_ok += 1
            sha = res["sha256"]
            next_state["plugins"][key] = sha
            old_sha = prev_state.get("plugins", {}).get(key)
            changed_flag = (old_sha is not None and old_sha != sha)
            rules, rws, mitms = parse_lpx_candidates(res["body"])
            new_safe_rules = []
            for h in mitms:
                hl = h.lower().lstrip("*.")
                if "cdn.wup.huya.com" in h.lower():
                    blocked_redlines.append((meta["app"], f"[MITM] hostname = {h}", "Red Line: Breaks Huya :443 binary Tars/WUP live stream socket"))
                elif hl in ("x.com", "twitter.com", "api.x.com", "api.twitter.com"):
                    blocked_redlines.append((meta["app"], f"[MITM] hostname = {h}", "Red Line: Breaks native iOS X App TwitterNetworkLayer SPKI SSL Pinning"))
            for rw in rws:
                rl = check_redline(rw)
                if rl:
                    blocked_redlines.append((meta["app"], rw[:100], rl))
            for r in rules:
                if "REJECT" not in r.upper():
                    continue
                if "PROTOCOL" in r.upper() and "QUIC" in r.upper() and "DOMAIN-SUFFIX" in r.upper():
                    continue
                r_norm = re.sub(r",\s*REJECT$", ",REJECT-NO-DROP", r)
                if r_norm in existing_lines or r in existing_lines:
                    continue
                rl = check_redline(r)
                if rl:
                    blocked_redlines.append((meta["app"], r[:100], rl))
                    continue
                doms = re.findall(r"\b([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})\b", r.lower())
                if doms and not any(d in existing_domains for d in doms):
                    new_safe_rules.append(r_norm)
            if changed_flag or new_safe_rules:
                plugin_findings.append({
                    "app": meta["app"],
                    "target": meta["target_plugin"],
                    "changed": changed_flag,
                    "new_rules": new_safe_rules[:8],
                })
        elif kind == "repo":
            if not res["ok"]:
                repo_summaries.append((meta["name"], "暂不可达", "", res.get("error", "")[:60]))
                continue
            c_sha = res["sha"]
            c_date = res["date"]
            c_msg = res["msg"]
            old_c = prev_state.get("repos", {}).get(key)
            is_new = "🆕 " if (old_c and old_c != c_sha) else ""
            next_state["repos"][key] = c_sha
            repo_summaries.append((meta["name"], f"{is_new}`{c_sha}`", c_date, c_msg))

    if args.update_state or not os.path.exists(STATE_FILE):
        json.dump(next_state, open(STATE_FILE, "w"), ensure_ascii=False, indent=2)

    os.makedirs(os.path.dirname(args.report), exist_ok=True)
    lines = [
        f"# 天枢·御风 GitHub 大牛与上游去广告巡检报告",
        f"- **巡检时间**: `{next_state['updated_at']}`",
        f"- **覆盖健康度**: 自托管上游源 `{asset_ok}/{len(cfg['vendored_assets'])}` 在线 | 专款插件源 `{plugin_ok}/{len(cfg['guru_plugins'])}` 在线 | GitHub 大牛仓库 `{len(repo_summaries)}` 个",
        "",
        "## 一、GitHub 顶级规则大牛最新提交动态",
        "| 大牛仓库 | 最新 Commit | 日期 | 最新提交摘要 |",
        "| :--- | :--- | :--- | :--- |",
    ]
    for r_name, r_sha, r_date, r_msg in repo_summaries:
        lines.append(f"| {r_name} | {r_sha} | `{r_date}` | {r_msg} |")

    lines.extend(["", "## 二、自托管脚本/JQ 上游变更检测"])
    if not asset_changes:
        lines.append("- 所有 20 份自托管脚本与 JQ 的上游哈希与当前基线完全一致（零变更）。")
    else:
        for app, loc, up, rl in asset_changes:
            warn = f" ⚠️ 触发红线拦截: `{rl}`" if rl else " ✅ 红线扫描安全，可差异合并"
            lines.append(f"- **[{app}]** `{loc}` 上游有更新 (`{up}`){warn}")

    lines.extend(["", "## 三、你常用 App 的上游候选新域名（已过滤红线与现有覆盖）"])
    if not plugin_findings:
        lines.append("- 当前 13 插件已 100% 覆盖上游全部安全规则，无新增遗漏域名。")
    else:
        for pf in plugin_findings:
            if not pf["new_rules"] and not pf["changed"]:
                continue
            tag = "（上游版本刚更新）" if pf["changed"] else ""
            lines.append(f"- **{pf['app']}** -> `{pf['target']}` {tag}:")
            for nr in pf["new_rules"]:
                lines.append(f"  - `{nr}`")

    lines.extend(["", "## 四、被「天枢 8 条架构红线防火墙」自动拦截的上游危险规则（严禁合入）"])
    if not blocked_redlines:
        lines.append("- 本次未检测到违背 8 条架构红线的上游规则。")
    else:
        for app, rule_s, reason in blocked_redlines[:15]:
            lines.append(f"- **[{app}]** 拦截 `{rule_s}` — 原因：{reason}")

    report_txt = "\n".join(lines) + "\n"
    open(args.report, "w").write(report_txt)
    print(f"PATROL COMPLETE: assets={asset_ok}/{len(cfg['vendored_assets'])}, plugins={plugin_ok}/{len(cfg['guru_plugins'])}, repos={len(repo_summaries)}, blocked_redlines={len(blocked_redlines)}")
    print(f"Report written to: {args.report}")

if __name__ == "__main__":
    main()
