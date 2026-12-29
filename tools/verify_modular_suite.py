#!/usr/bin/env python3
"""Automated invariant verifier for the Tianshu-Yufeng 12+1 Modular Loon Plugin Suite."""
import glob, os, re, sys

REPO_AD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO_CONF = os.path.join(os.path.dirname(REPO_AD), "loon-config-private")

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

def eval_loon_cond(expr, host, proto):
    expr = expr.strip()
    while expr.startswith("(") and expr.endswith(")"):
        # Check balanced outer parens
        depth, balanced = 0, True
        for idx, ch in enumerate(expr):
            if ch == "(": depth += 1
            elif ch == ")": depth -= 1
            if depth == 0 and idx < len(expr) - 1:
                balanced = False; break
        if balanced: expr = expr[1:-1].strip()
        else: break
    # Split top-level comma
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

def rule_covers_quic(rule_str, host):
    if not rule_str.startswith("AND,") or not rule_str.endswith(",REJECT-NO-DROP"):
        return False
    cond = rule_str[:-len(",REJECT-NO-DROP")]
    sample = host.lstrip("-")
    sample = ("sub." + sample[2:]) if sample.startswith("*.") else sample.replace("*", "3")
    return eval_loon_cond(cond, sample.lower(), "QUIC")

def main():
    mods = sorted(glob.glob(os.path.join(REPO_AD, "plugins", "*.lpx"))) + [os.path.join(REPO_AD, "Custom-WeatherKit.lpx")]
    assert len(mods) == 13, f"Expected 13 plugins, got {len(mods)}"

    all_rules, all_hosts, all_rw, all_sc = [], [], [], []
    total_mitm = 0

    for mp in mods:
        b = os.path.basename(mp)
        txt = open(mp).read()
        assert "REJECT-DROP" not in txt, f"REJECT-DROP forbidden in {b}"
        assert "48686860" not in txt, f"Hardcoded UID forbidden in {b}"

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

        all_hosts.extend(hosts)
        all_rules.extend(rules)
        all_rw.extend(rws)
        all_sc.extend(scs)

    assert len(all_hosts) == len(set(all_hosts)), "Duplicate [Host] across plugins!"
    assert len(all_rules) == len(set(all_rules)), f"Duplicate [Rule] across plugins: {[r for r in set(all_rules) if all_rules.count(r)>1]}"
    assert len(all_rw) == len(set(all_rw)), "Duplicate [Rewrite] across plugins!"
    assert len(all_sc) == len(set(all_sc)), "Duplicate [Script] across plugins!"

    if os.path.exists(os.path.join(REPO_CONF, "Tianshu-Yufeng.conf")):
        conf_rules = set(extract_sec(open(os.path.join(REPO_CONF, "Tianshu-Yufeng.conf")).read(), "[Rule]"))
        overlap = conf_rules & set(all_rules)
        assert not overlap, f"Cross-file overlap with Tianshu-Yufeng.conf: {overlap}"

    print(f"ALL INVARIANTS PASSED: 13 plugins | {len(all_hosts)} hosts | {len(all_rules)} rules | {len(all_rw)} rewrites | {len(all_sc)} scripts | {total_mitm}/100% MITM<->QUIC symmetric!")

if __name__ == "__main__":
    main()
