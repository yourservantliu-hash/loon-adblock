/**
 * cainiao-orange.js — 菜鸟裹裹（appKey: 23050476）Orange 云控主动推送、开屏免广告白名单与竞价 SDK 根源禁用引擎
 * 仅对菜鸟 appKey=23050476 生效，零硬编码个人 UID（自动从本机请求提取并隔离存储），不影响淘宝/闲鱼/盒马/支付宝。
 * 核心四阶自终止闭环：
 *   1. MTOP 请求探测（mtop.client.mudp.ios.vrmodel / mtop.cainiao.cboss.cnaccount.base.info.query）：
 *      - 自动捕获当前登录账号 UID 写入本机 $persistentStore；
 *      - 若客户端 a-orange-q 中的 clientAppIndexVersion 尚未同步至本机禁播索引版本（或本机登录 UID 集合新增变化），
 *        将 a-orange-q（不参与 MTOP x-sign 签名）中的 clientAppIndexVersion 临时置 0 唤醒服务端下发最新 a-orange-p；
 *      - 一旦客户端落盘并上报已同步的 pushedAppIndexVer 且 UID 集合未变，立即 0ms 原样放行（100% 自终止，零死循环）。
 *   2. MTOP 响应改写（拦截服务端返回的 a-orange-p 响应头）：
 *      - 实时拉取阿里 CDN 真实 im*.json 索引（完整保留其余 111 个正常业务命名空间配置），
 *        覆写 launch_splash / ad_pit_mtop_opt_group / cainiao_ads / HomeBirdMarketing / accs / splash_ad / ads_pit_config / ad_cost 八大广告云控，
 *        同步递增 doc.appIndexVersion 与 doc.version，计算字节级精确 RFC 1321 MD5，并将 a-orange-p 指向本地虚拟索引 im00...23050476.json。
 *   3. 虚拟 CDN 0ms 秒回（im00...23050476.json 及 ns00...23050401~08.json / cncfg_*.json）：
 *      - 原样返回快照载荷及标准 OSS ETag / Content-MD5 校验头，确保 Orange.framework MD5 强校验 100% 一次通过并持久化落盘。
 *   4. 直连索引兜底：若客户端直接请求真实 im*.json，同样同步递增 appIndexVersion + version 并注入禁播配置。
 */
(() => {
  "use strict";

  const CN_APP_KEY = "23050476";
  const META_STORE_KEY = "tianshu.cainiao.orange.v4";
  const INDEX_STORE_KEY = "tianshu.cainiao.orange.idx.v4";
  const UID_STORE_KEY = "tianshu.cainiao.uids.v1";
  const VIRTUAL_INDEX_FILE = "im00000000000000000000000023050476.json";
  const DEFAULT_BLOCK_UIDS = Object.freeze([]);
  const FALLBACK_NS_VERSION = "2120261229090000000";
  const FALLBACK_APP_INDEX_VERSION = "1120261228164410419";
  const MAX_INT64_STR = "9223372036854775807";
  const NS_VERSION_BUMP_DELTA = 200000000;
  const INDEX_VERSION_BUMP_BASE = 2000;
  const PUSH_COOLDOWN_MS = 15000;
  const MTOP_PROBE_RE =
    /\/(?:gw|h5)\/mtop\.(?:client\.mudp\.ios\.vrmodel|cainiao\.cboss\.cnaccount\.base\.info\.query)(?:\.cn)?\/1\.0(?:\?|$)/i;
  const SAFE_ORANGE_CDN_RE = /^[a-z0-9.-]*alicdn\.com$|^[a-z0-9.-]*alibabausercontent\.com$/i;

  const reqObj = typeof $request !== "undefined" && $request ? $request : null;
  const respObj = typeof $response !== "undefined" && $response ? $response : undefined;
  const reqHeaders = reqObj && reqObj.headers && typeof reqObj.headers === "object" ? reqObj.headers : {};

  function findHeaderKeyCI(hdrs, targetLower) {
    if (!hdrs || typeof hdrs !== "object") return "";
    for (const hk of Object.keys(hdrs)) {
      if (hk.toLowerCase() === targetLower) return hk;
    }
    return "";
  }

  function getHeaderCI(hdrs, targetLower) {
    const k = findHeaderKeyCI(hdrs, targetLower);
    return k && hdrs[k] != null ? String(hdrs[k]).trim() : "";
  }

  function captureSelfUidLocally() {
    try {
      if (!reqObj || !reqHeaders || typeof $persistentStore === "undefined") return;
      let uid = getHeaderCI(reqHeaders, "x-uid");
      if (!uid) {
        const cookieStr = getHeaderCI(reqHeaders, "cookie");
        if (cookieStr) {
          const m = cookieStr.match(/(?:^|;\s*)(?:munb|unb)=(\d{5,22})(?:;|$)/);
          if (m && m[1]) uid = m[1];
        }
      }
      if (!/^\d{5,22}$/.test(uid)) return;
      let list = [];
      const raw = $persistentStore.read(UID_STORE_KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            list = parsed.filter((x) => typeof x === "string" && /^\d{5,22}$/.test(x));
          }
        } catch (_) {}
      }
      if (!list.includes(uid)) {
        list.push(uid);
        if (list.length > 3) list = list.slice(-3);
        $persistentStore.write(JSON.stringify(list), UID_STORE_KEY);
      }
    } catch (_) {}
  }

  captureSelfUidLocally();

  function readLocalBlockedUids() {
    const merged = [...DEFAULT_BLOCK_UIDS];
    try {
      if (typeof $persistentStore !== "undefined") {
        const raw = $persistentStore.read(UID_STORE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            for (const u of parsed) {
              const s = String(u || "").trim();
              if (/^\d{5,22}$/.test(s) && !merged.includes(s)) merged.push(s);
            }
          }
        }
      }
    } catch (_) {}
    return merged;
  }

  const NS_SPEC = Object.freeze({
    launch_splash: {
      file: "ns00000000000000000000000023050401.json",
      legacyFile: "cncfg_splash.json",
      id: "a1861493f840467490cd0d02c8019ebf",
      indexLevel: "HIGH",
      fileLevel: "HIGH_INIT",
      createTime: "1797474610446",
    },
    ad_pit_mtop_opt_group: {
      file: "ns00000000000000000000000023050402.json",
      legacyFile: "cncfg_adopt.json",
      id: "92c0982f1dd143638ba4de80d7c2b604",
      indexLevel: "HIGH",
      fileLevel: "HIGH",
      createTime: "1797504858689",
    },
    cainiao_ads: {
      file: "ns00000000000000000000000023050403.json",
      legacyFile: "cncfg_cnads.json",
      id: "2589c02b6fdd454386d8c94450656420",
      indexLevel: "HIGH",
      fileLevel: "HIGH",
      createTime: "1730943619996",
    },
    HomeBirdMarketing: {
      file: "ns00000000000000000000000023050404.json",
      legacyFile: "cncfg_hbm.json",
      id: "abdfb057d2b644e993844c4f01359dbb",
      indexLevel: "HIGH",
      fileLevel: "HIGH",
      createTime: "1477882740217",
    },
    accs: {
      file: "ns00000000000000000000000023050405.json",
      legacyFile: "cncfg_accs.json",
      id: "1f691aeaf71b4b4d84c8932127de0342",
      indexLevel: "HIGH",
      fileLevel: "HIGH_INIT",
      createTime: "1651982247715",
    },
    splash_ad: {
      file: "ns00000000000000000000000023050406.json",
      legacyFile: "cncfg_splashad.json",
      id: "2b20af3c5d514e718d97fb7603dbcfcc",
      indexLevel: "HIGH",
      fileLevel: "DEFAULT",
      createTime: "1475203503596",
    },
    ads_pit_config: {
      file: "ns00000000000000000000000023050407.json",
      legacyFile: "cncfg_pitcfg.json",
      id: "08626d9c62104b939b3600f6d8931ecd",
      indexLevel: "HIGH",
      fileLevel: "DEFAULT",
      createTime: "1719382119816",
    },
    ad_cost: {
      file: "ns00000000000000000000000023050408.json",
      legacyFile: "cncfg_adcost.json",
      id: "4af0d68bfe334a18ad5791697c54d166",
      indexLevel: "HIGH",
      fileLevel: "DEFAULT",
      createTime: "1703125018117",
    },
  });

  const FILE_TO_NS = (() => {
    const map = {};
    for (const nsName of Object.keys(NS_SPEC)) {
      const spec = NS_SPEC[nsName];
      map[spec.file] = nsName;
      if (spec.legacyFile) map[spec.legacyFile] = nsName;
    }
    return Object.freeze(map);
  })();

  const ORANGE_OVERRIDES = Object.freeze({
    launch_splash: {
      RTB_timeout_in_millisecond: "0",
      ad_shake_range: "999",
      ad_slide_distance: "9999",
      block_ads_user_ids: "[]",
      block_splash_ads_by_call_app_values: '["74727565","7363616e","41645f616c"]',
      dismiss_button_position: "2",
      dual_side_trigger_angle_threshold_x: "999",
      dual_side_trigger_angle_threshold_y: "999",
      dual_side_trigger_angle_threshold_z: "999",
      fullscreen_slide_horizontal_distance: "9999",
      fullscreen_slide_right_distance: "9999",
      fullscreen_slide_up_distance: "9999",
      ignores_axis_z: "true",
      is_4G_5G_download_video_enabled: "false",
      is_bidding_enabled: "false",
      client_bidding_enabled: "false",
      is_ad_enabled: "false",
      splash_ad_switch: "false",
      preload_splash_enabled: "false",
      is_csj_sdk_enabled: "false",
      is_ylh_sdk_enabled: "false",
      is_ks_sdk_enabled: "false",
      is_bd_sdk_enabled: "false",
      is_mt_sdk_enabled: "false",
      is_jd_sdk_enabled: "false",
      is_ubix_sdk_enabled: "false",
      is_1rtb_sdk_enabled: "false",
      is_iyt_sdk_enabled: "false",
      little_handle: '{"enabled":false}',
      min_free_disk_space_ratio_download_video: "1",
      min_interval_between_two_shows: "999999999",
      min_interval_between_two_shows_by_request: "true",
      stealth_jump_monitor_enabled: "false",
      trigger_angle_threshold_x: "999",
      trigger_angle_threshold_y: "999",
      trigger_angle_threshold_z: "999",
    },
    ad_pit_mtop_opt_group: {
      ad_combine_black_list: "[]",
      main_switch: "false",
      mtop_merge_wait_time: "0",
      queue_count: "0",
      queue_wait_time: "0",
      statistics_merge_mtop_switch: "false",
    },
    cainiao_ads: {
      ad_center_sceneIds: "",
      ignoreDuplicationSources: "[]",
      is_delay_send_ad_request: "true",
      prefetch_inverse_index: "0",
      rp_show_index: "999",
      similarRecommendEnabledPitIds: "[]",
      single_rp_show_index: "999",
      use_recommend_new_api: "false",
    },
    HomeBirdMarketing: {
      double11HRG: '{"hasActivity":false}',
      useVolans: "false",
    },
    accs: {
      network_policy_max_expire_seconds: "1",
    },
    splash_ad: {
      mutiple_home_splash: "[]",
    },
    ads_pit_config: {
      pitList: "{}",
    },
    ad_cost: {
      ad_sls_report_enabled: "false",
      enable_real_time_report: "0",
    },
  });

  const MD5_SHIFTS = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];

  const MD5_CONSTS = (() => {
    const table = new Uint32Array(64);
    for (let idx = 0; idx < 64; idx += 1) {
      table[idx] = Math.floor(Math.abs(Math.sin(idx + 1)) * 0x100000000) >>> 0;
    }
    return table;
  })();

  const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

  function hexToBase64(hexStr) {
    const bytes = [];
    for (let i = 0; i + 1 < hexStr.length; i += 2) {
      bytes.push(parseInt(hexStr.slice(i, i + 2), 16) & 0xff);
    }
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const b0 = bytes[i];
      const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
      const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
      const triplet = (b0 << 16) | (b1 << 8) | b2;
      out += B64_CHARS[(triplet >>> 18) & 0x3f];
      out += B64_CHARS[(triplet >>> 12) & 0x3f];
      out += i + 1 < bytes.length ? B64_CHARS[(triplet >>> 6) & 0x3f] : "=";
      out += i + 2 < bytes.length ? B64_CHARS[triplet & 0x3f] : "=";
    }
    return out;
  }

  function encodeUtf8Bytes(str) {
    const bytes = [];
    for (let i = 0; i < str.length; i += 1) {
      let code = str.charCodeAt(i);
      if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
        const low = str.charCodeAt(i + 1);
        if (low >= 0xdc00 && low <= 0xdfff) {
          code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
          i += 1;
        }
      }
      if (code <= 0x7f) {
        bytes.push(code);
      } else if (code <= 0x7ff) {
        bytes.push(0xc0 | (code >>> 6), 0x80 | (code & 0x3f));
      } else if (code <= 0xffff) {
        bytes.push(0xe0 | (code >>> 12), 0x80 | ((code >>> 6) & 0x3f), 0x80 | (code & 0x3f));
      } else {
        bytes.push(
          0xf0 | (code >>> 18),
          0x80 | ((code >>> 12) & 0x3f),
          0x80 | ((code >>> 6) & 0x3f),
          0x80 | (code & 0x3f)
        );
      }
    }
    return bytes;
  }

  function rotl32(val, shift) {
    return ((val << shift) | (val >>> (32 - shift))) >>> 0;
  }

  function wordToHexLE(word) {
    let out = "";
    for (let lane = 0; lane < 4; lane += 1) {
      out += ((word >>> (lane * 8)) & 0xff).toString(16).padStart(2, "0");
    }
    return out;
  }

  function calcMd5Hex(inputText) {
    const raw = encodeUtf8Bytes(inputText);
    const bitLen = raw.length * 8;
    raw.push(0x80);
    while (raw.length % 64 !== 56) raw.push(0);
    const lowBits = bitLen >>> 0;
    const highBits = Math.floor(bitLen / 0x100000000) >>> 0;
    for (let b = 0; b < 4; b += 1) raw.push((lowBits >>> (b * 8)) & 0xff);
    for (let b = 0; b < 4; b += 1) raw.push((highBits >>> (b * 8)) & 0xff);

    let h0 = 0x67452301;
    let h1 = 0xefcdab89;
    let h2 = 0x98badcfe;
    let h3 = 0x10325476;
    const block = new Uint32Array(16);

    for (let offset = 0; offset < raw.length; offset += 64) {
      for (let w = 0; w < 16; w += 1) {
        const p = offset + w * 4;
        block[w] = (raw[p] | (raw[p + 1] << 8) | (raw[p + 2] << 16) | (raw[p + 3] << 24)) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3;
      for (let step = 0; step < 64; step += 1) {
        let f = 0, g = 0;
        if (step < 16) {
          f = (b & c) | (~b & d);
          g = step;
        } else if (step < 32) {
          f = (d & b) | (~d & c);
          g = (5 * step + 1) % 16;
        } else if (step < 48) {
          f = b ^ c ^ d;
          g = (3 * step + 5) % 16;
        } else {
          f = c ^ (b | ~d);
          g = (7 * step) % 16;
        }
        const mix = (a + f + MD5_CONSTS[step] + block[g]) >>> 0;
        const nextB = (b + rotl32(mix, MD5_SHIFTS[step])) >>> 0;
        a = d;
        d = c;
        c = b;
        b = nextB;
      }
      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
    }
    return wordToHexLE(h0) + wordToHexLE(h1) + wordToHexLE(h2) + wordToHexLE(h3);
  }

  function compareDigitStrings(aRaw, bRaw) {
    const a = String(aRaw || "").replace(/^0+/, "") || "0";
    const b = String(bRaw || "").replace(/^0+/, "") || "0";
    if (a.length !== b.length) return a.length > b.length ? 1 : -1;
    if (a === b) return 0;
    return a > b ? 1 : -1;
  }

  function maxDigitString(candidates, fallbackStr) {
    let best = "";
    for (const raw of candidates) {
      const s = raw == null ? "" : String(raw).trim();
      if (/^\d+$/.test(s)) {
        if (!best || compareDigitStrings(s, best) > 0) best = s;
      }
    }
    return best || fallbackStr;
  }

  function addDigitString(numStr, delta) {
    let carry = Math.max(0, Math.floor(Number(delta) || 0));
    const clean = String(numStr || "0").replace(/\D+/g, "") || "0";
    const out = [];
    for (let i = clean.length - 1; i >= 0; i -= 1) {
      const sum = clean.charCodeAt(i) - 48 + carry;
      out.push(String(sum % 10));
      carry = Math.floor(sum / 10);
    }
    while (carry > 0) {
      out.push(String(carry % 10));
      carry = Math.floor(carry / 10);
    }
    return out.reverse().join("");
  }

  function isWithinInt64(numStr) {
    return compareDigitStrings(numStr, MAX_INT64_STR) <= 0;
  }

  function computeUidsSig(uids) {
    if (!Array.isArray(uids) || uids.length === 0) return "";
    return [...uids]
      .map((x) => String(x || "").trim())
      .filter((x) => /^\d{5,22}$/.test(x))
      .sort()
      .join(",");
  }

  function computeUidSignatureBump(uids) {
    const sigStr = computeUidsSig(uids);
    if (!sigStr) return 0;
    const count = sigStr.split(",").length;
    const hex6 = calcMd5Hex(sigStr).slice(0, 6);
    const sig = parseInt(hex6, 16);
    return (Number.isFinite(sig) ? (sig % 900000) + 1 : 1) + count * 1000000;
  }

  function bumpNamespaceVersion(entry, prevPushedVer, extraBump = 0) {
    const pool = [entry && entry.version];
    if (entry && Array.isArray(entry.candidates)) {
      for (const c of entry.candidates) {
        if (c && c.version != null) pool.push(c.version);
      }
    }
    const baseMax = maxDigitString(pool, "");
    const safeExtra = Number.isFinite(extraBump) && extraBump > 0 ? Math.floor(extraBump) : 0;
    let candidateVer = baseMax
      ? addDigitString(baseMax, NS_VERSION_BUMP_DELTA + safeExtra)
      : addDigitString(FALLBACK_NS_VERSION, safeExtra);
    if (prevPushedVer && /^\d+$/.test(String(prevPushedVer)) && compareDigitStrings(candidateVer, prevPushedVer) <= 0) {
      candidateVer = addDigitString(String(prevPushedVer), 1000 + (safeExtra % 1000));
    }
    return isWithinInt64(candidateVer) ? candidateVer : (baseMax || FALLBACK_NS_VERSION);
  }

  function buildConfigJson(nsName, fileName, version, snapshotUids) {
    const baseContent = ORANGE_OVERRIDES[nsName];
    const spec = NS_SPEC[nsName];
    if (!baseContent || !spec) return null;
    let content = baseContent;
    if (nsName === "launch_splash") {
      const uids = Array.isArray(snapshotUids) ? snapshotUids : readLocalBlockedUids();
      content = Object.assign({}, baseContent, {
        block_ads_user_ids: JSON.stringify(uids),
      });
    }
    return JSON.stringify({
      appKey: CN_APP_KEY,
      appVersion: "*",
      content: content,
      createTime: spec.createTime,
      id: spec.id,
      loadLevel: spec.fileLevel,
      name: nsName,
      resourceId: fileName,
      scenes: {},
      type: "STANDARD",
      version: String(version || FALLBACK_NS_VERSION),
    });
  }

  function readMetaState() {
    try {
      if (typeof $persistentStore === "undefined") return {};
      const saved = $persistentStore.read(META_STORE_KEY);
      if (!saved) return {};
      const parsed = JSON.parse(saved);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function writeMetaState(metaObj, patchedIndexBody) {
    try {
      if (typeof $persistentStore === "undefined") return;
      if (typeof patchedIndexBody === "string" && patchedIndexBody.length > 0) {
        $persistentStore.write(patchedIndexBody, INDEX_STORE_KEY);
      }
      $persistentStore.write(JSON.stringify(metaObj), META_STORE_KEY);
    } catch (_) {}
  }

  function parseOrangeHeaderParams(rawHeaderVal) {
    if (!rawHeaderVal) return null;
    let decoded = String(rawHeaderVal).trim();
    try {
      if (decoded.includes("%")) decoded = decodeURIComponent(decoded);
    } catch (_) {}
    const out = {};
    for (const part of decoded.split("&")) {
      const eq = part.indexOf("=");
      if (eq <= 0) continue;
      const k = part.slice(0, eq).trim();
      const v = part.slice(eq + 1).trim();
      if (k) out[k] = v;
    }
    return out;
  }

  function patchIndexDocument(doc, prevMeta, currentUids) {
    if (
      !doc ||
      typeof doc !== "object" ||
      String(doc.appKey || "") !== CN_APP_KEY ||
      !Array.isArray(doc.mergedNamespaces)
    ) {
      return null;
    }

    const uidsSig = computeUidsSig(currentUids);
    const uidExtraBump = computeUidSignatureBump(currentUids);
    const prevNsMeta = prevMeta && prevMeta.nsMeta && typeof prevMeta.nsMeta === "object" ? prevMeta.nsMeta : {};
    const nextFiles = {};
    const nextNsMeta = {};
    let changed = false;

    for (let i = 0; i < doc.mergedNamespaces.length; i += 1) {
      const entry = doc.mergedNamespaces[i];
      if (!entry || typeof entry !== "object") continue;
      const spec = NS_SPEC[entry.name];
      if (!spec) continue;

      const fileName = spec.file;
      const extra = entry.name === "launch_splash" ? uidExtraBump : 0;
      const prevVer =
        prevNsMeta[fileName] && prevNsMeta[fileName].uidsSig !== uidsSig
          ? prevNsMeta[fileName].ver
          : "";
      const ver = bumpNamespaceVersion(entry, prevVer, extra);
      const payload = buildConfigJson(entry.name, fileName, ver, currentUids);
      if (!payload) continue;

      const digest = calcMd5Hex(payload);
      entry.version = ver;
      entry.loadLevel = spec.indexLevel;
      entry.highLazy = 0;
      entry.resourceId = fileName;
      entry.md5 = digest;
      delete entry.contentMd5;

      if (typeof entry.changeVersion === "string" && /^\d+$/.test(entry.changeVersion)) {
        const bumpedCv = addDigitString(entry.changeVersion, NS_VERSION_BUMP_DELTA + extra);
        if (isWithinInt64(bumpedCv)) entry.changeVersion = bumpedCv;
      }

      if (Array.isArray(entry.candidates)) {
        for (let j = 0; j < entry.candidates.length; j += 1) {
          const cand = entry.candidates[j];
          if (!cand || typeof cand !== "object") continue;
          cand.resourceId = fileName;
          cand.version = ver;
          cand.md5 = digest;
          delete cand.contentMd5;
        }
      }

      nextFiles[fileName] = payload;
      nextNsMeta[fileName] = { ns: entry.name, ver: ver, md5: digest, uids: currentUids, uidsSig: uidsSig };
      if (spec.legacyFile) {
        nextNsMeta[spec.legacyFile] = { ns: entry.name, ver: ver, md5: digest, uids: currentUids, uidsSig: uidsSig };
      }
      changed = true;
    }

    if (!changed) return null;

    const indexBumpDelta = INDEX_VERSION_BUMP_BASE + (uidExtraBump % 1000);
    const appIdxFloor = maxDigitString(
      [
        doc.appIndexVersion,
        prevMeta && prevMeta.lastClientVer,
        prevMeta && prevMeta.uidsSig !== uidsSig ? prevMeta.pushedAppIndexVer : "",
      ],
      FALLBACK_APP_INDEX_VERSION
    );
    const nextAppIdxVer = addDigitString(appIdxFloor, indexBumpDelta);
    if (isWithinInt64(nextAppIdxVer)) {
      doc.appIndexVersion = nextAppIdxVer;
    }

    const docVerFloor = maxDigitString(
      [
        doc.version,
        prevMeta && prevMeta.uidsSig !== uidsSig ? prevMeta.pushedDocVer : "",
      ],
      ""
    );
    if (docVerFloor) {
      const nextDocVer = addDigitString(docVerFloor, indexBumpDelta);
      if (isWithinInt64(nextDocVer)) doc.version = nextDocVer;
    }

    const patchedIndexBody = JSON.stringify(doc);
    const indexMd5 = calcMd5Hex(patchedIndexBody);
    const nextMeta = {
      schemaVer: 4,
      pushedAppIndexVer: String(doc.appIndexVersion || nextAppIdxVer),
      pushedDocVer: String(doc.version || ""),
      lastClientVer: String((prevMeta && prevMeta.lastClientVer) || ""),
      uidsSig: uidsSig,
      indexMd5: indexMd5,
      lastPushTs: Date.now(),
      files: nextFiles,
      nsMeta: nextNsMeta,
    };

    return {
      patchedIndexBody: patchedIndexBody,
      indexMd5: indexMd5,
      nextMeta: nextMeta,
    };
  }

  // 阶段 1：拦截菜鸟启动 MTOP 请求头 a-orange-q，未同步或新增 UID 时一次性置 clientAppIndexVersion=0 触发服务端推送
  function handleMtopOrangeProbeRequest() {
    const qKey = findHeaderKeyCI(reqHeaders, "a-orange-q");
    if (!qKey || !reqHeaders[qKey]) {
      $done({});
      return;
    }
    const rawQ = String(reqHeaders[qKey]);
    const qParams = parseOrangeHeaderParams(rawQ);
    if (!qParams || qParams.appKey !== CN_APP_KEY) {
      $done({});
      return;
    }

    const clientVer = String(qParams.clientAppIndexVersion || "0").trim();
    const currentUids = readLocalBlockedUids();
    const uidsSig = computeUidsSig(currentUids);
    const meta = readMetaState();

    if (
      meta.schemaVer === 4 &&
      meta.pushedAppIndexVer &&
      clientVer === meta.pushedAppIndexVer &&
      meta.uidsSig === uidsSig
    ) {
      $done({});
      return;
    }
    if (
      meta.schemaVer === 4 &&
      meta.uidsSig === uidsSig &&
      meta.lastPushTs &&
      Date.now() - Number(meta.lastPushTs) < PUSH_COOLDOWN_MS
    ) {
      $done({});
      return;
    }

    if (!/(clientAppIndexVersion(?:%3D|=))\d+/i.test(rawQ)) {
      $done({});
      return;
    }

    const updatedMeta = Object.assign({}, meta, {
      lastClientVer: clientVer,
    });
    writeMetaState(updatedMeta, null);

    const nextHeaders = Object.assign({}, reqHeaders);
    nextHeaders[qKey] = rawQ.replace(/(clientAppIndexVersion(?:%3D|=))\d+/i, "$10");
    $done({ headers: nextHeaders });
  }

  // 阶段 2：拦截菜鸟 MTOP 响应头 a-orange-p，实时拉取官方索引并注入禁播白名单与精确 MD5
  function handleMtopOrangeProbeResponse() {
    const respHdrs = respObj && respObj.headers && typeof respObj.headers === "object" ? respObj.headers : null;
    const pKey = findHeaderKeyCI(respHdrs, "a-orange-p");
    if (!pKey || !respHdrs[pKey] || typeof $httpClient === "undefined" || typeof $httpClient.get !== "function") {
      $done({});
      return;
    }

    const pParams = parseOrangeHeaderParams(respHdrs[pKey]);
    if (!pParams || !pParams.resourceId || !/^(?:[A-Za-z0-9_.-]+\.json|[a-f0-9]{32})$/i.test(pParams.resourceId)) {
      $done({});
      return;
    }

    const rawCdn = String(pParams.cdn || "dorangesource.alicdn.com").trim();
    const cdn = SAFE_ORANGE_CDN_RE.test(rawCdn) ? rawCdn : "dorangesource.alicdn.com";
    const protocol = String(pParams.protocol || "https").toLowerCase() === "http" ? "http" : "https";
    const fetchUrl = `${protocol}://${cdn}/${pParams.resourceId}`;

    $httpClient.get(
      {
        url: fetchUrl,
        timeout: 6,
        headers: {
          "Accept-Encoding": "gzip",
          "User-Agent": "Cainiao4iPhone/60783536",
          "X-Tianshu-Internal": "1",
        },
      },
      (err, _subResp, data) => {
        try {
          if (err || !data || typeof data !== "string") {
            $done({});
            return;
          }
          const doc = JSON.parse(data);
          const meta = readMetaState();
          const currentUids = readLocalBlockedUids();
          const patched = patchIndexDocument(doc, meta, currentUids);
          if (!patched) {
            $done({});
            return;
          }

          writeMetaState(patched.nextMeta, patched.patchedIndexBody);

          const targetCdn = "dorangesource.alicdn.com";
          const newPlainP = `resourceId=${VIRTUAL_INDEX_FILE}&md5=${patched.indexMd5}&cdn=${targetCdn}&protocol=https`;
          const cleanHeaders = {};
          for (const hk of Object.keys(respHdrs)) {
            const lk = hk.toLowerCase();
            if (lk === "x-bin-length" || lk === "content-length" || lk === "content-md5" || lk === "x-content-md5") {
              continue;
            }
            cleanHeaders[hk] = hk === pKey ? encodeURIComponent(newPlainP) : respHdrs[hk];
          }
          if (typeof respObj.body === "string") {
            $done({ headers: cleanHeaders, body: respObj.body });
          } else {
            $done({ headers: cleanHeaders });
          }
        } catch (_) {
          $done({});
        }
      }
    );
  }

  function replyOssJson(bodyText) {
    const md5Hex = calcMd5Hex(bodyText);
    $done({
      response: {
        status: 200,
        headers: {
          "Content-Type": "application/json;charset=UTF-8",
          "Cache-Control": "no-store",
          ETag: `"${md5Hex.toUpperCase()}"`,
          "Content-MD5": hexToBase64(md5Hex),
        },
        body: bodyText,
      },
    });
  }

  // 阶段 3：0ms 本地秒回虚拟索引 im00...23050476.json 与八大虚拟配置 ns00...23050401~08.json / cncfg_*.json
  function handleVirtualConfigRequest(url) {
    const match = url.match(/\/((?:(?:im|ns)0{24}230504\d{2}|cncfg_[a-z]+)\.json)(?:\?|$)/i);
    if (!match || !match[1]) {
      $done({});
      return;
    }
    const fileName = match[1].toLowerCase();
    const meta = readMetaState();

    if (fileName === VIRTUAL_INDEX_FILE) {
      let idxBody = "";
      try {
        if (typeof $persistentStore !== "undefined") {
          idxBody = $persistentStore.read(INDEX_STORE_KEY) || "";
        }
      } catch (_) {}
      if (!idxBody) {
        $done({});
        return;
      }
      replyOssJson(idxBody);
      return;
    }

    if (meta && meta.files && typeof meta.files[fileName] === "string" && meta.files[fileName]) {
      replyOssJson(meta.files[fileName]);
      return;
    }

    const nsMetaMap = meta && meta.nsMeta && typeof meta.nsMeta === "object" ? meta.nsMeta : meta;
    const itemMeta = nsMetaMap && nsMetaMap[fileName];
    const nsName = (itemMeta && itemMeta.ns) || FILE_TO_NS[fileName];
    if (!nsName) {
      $done({});
      return;
    }
    const ver = (itemMeta && itemMeta.ver) || FALLBACK_NS_VERSION;
    const snapshotUids = itemMeta && Array.isArray(itemMeta.uids) ? itemMeta.uids : null;
    const body = buildConfigJson(nsName, fileName, ver, snapshotUids);
    if (!body) {
      $done({});
      return;
    }
    replyOssJson(body);
  }

  // 阶段 4：直连真实 im*.json 响应兜底（排除脚本自身 $httpClient 内部拉取）
  function handleIndexResponse(rawBody) {
    if (getHeaderCI(reqHeaders, "x-tianshu-internal") === "1") {
      $done({});
      return;
    }
    let doc;
    try {
      doc = JSON.parse(rawBody);
    } catch (_) {
      $done({});
      return;
    }
    const meta = readMetaState();
    const currentUids = readLocalBlockedUids();
    const patched = patchIndexDocument(doc, meta, currentUids);
    if (!patched) {
      $done({});
      return;
    }
    writeMetaState(patched.nextMeta, patched.patchedIndexBody);
    const outHeaders = {};
    const srcHeaders = respObj && respObj.headers && typeof respObj.headers === "object" ? respObj.headers : {};
    for (const hk of Object.keys(srcHeaders)) {
      const low = hk.toLowerCase();
      if (low === "content-length" || low === "x-bin-length" || low === "etag" || low === "content-md5") continue;
      outHeaders[hk] = srcHeaders[hk];
    }
    outHeaders["ETag"] = `"${patched.indexMd5.toUpperCase()}"`;
    outHeaders["Content-MD5"] = hexToBase64(patched.indexMd5);
    outHeaders["Cache-Control"] = "no-store";
    $done({ headers: outHeaders, body: patched.patchedIndexBody });
  }

  try {
    const url = reqObj ? String(reqObj.url || (reqHeaders && (reqHeaders[":path"] || reqHeaders[":Path"])) || "") : "";
    if (MTOP_PROBE_RE.test(url)) {
      if (typeof respObj === "undefined") {
        handleMtopOrangeProbeRequest();
      } else {
        handleMtopOrangeProbeResponse();
      }
      return;
    }
    if (!url) {
      if (typeof respObj === "undefined") {
        if (findHeaderKeyCI(reqHeaders, "a-orange-q")) {
          handleMtopOrangeProbeRequest();
          return;
        }
        $done({});
        return;
      }
      const fallbackHdrs = respObj && respObj.headers && typeof respObj.headers === "object" ? respObj.headers : null;
      if (findHeaderKeyCI(fallbackHdrs, "a-orange-p")) {
        handleMtopOrangeProbeResponse();
        return;
      }
      const fallbackBody = respObj && typeof respObj.body === "string" ? respObj.body : "";
      if (fallbackBody && fallbackBody.includes('"mergedNamespaces"') && fallbackBody.includes(CN_APP_KEY)) {
        handleIndexResponse(fallbackBody);
        return;
      }
      $done({});
      return;
    }
    if (typeof respObj === "undefined") {
      handleVirtualConfigRequest(url);
      return;
    }
    const body = respObj && typeof respObj.body === "string" ? respObj.body : "";
    if (!body) {
      $done({});
      return;
    }
    handleIndexResponse(body);
  } catch (_) {
    $done({});
  }
})();
