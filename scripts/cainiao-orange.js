/**
 * cainiao-orange.js — 菜鸟裹裹（appKey: 23050476）Orange 云控开屏、预加载与竞价 SDK 根源禁用脚本
 * 仅对菜鸟 appKey=23050476 生效，不影响淘宝/闲鱼/支付宝/航旅 mPaaS。
 * 核心机制：
 *   1. 响应阶段同时拦截 o.alicdn.com 与 dorangesource.alicdn.com 的 /im*.json 云控索引：
 *      - 取 entry.version 与全部 candidates[*].version 的最大版本号，向上递增确保高于本地缓存；
 *      - 移除 contentMd5 校验字段并写入虚拟配置精确 RFC 1321 文件 MD5 摘要，保持官方 HIGH_INIT 同步启动加载级别与真实命名空间 ID；
 *   2. 请求阶段拦截 o.alicdn.com 与 dorangesource.alicdn.com 的 /cncfg_*.json，本地秒回：
 *      - launch_splash：官方免广告白名单 UID + RTB_timeout=0 + 禁用穿山甲/优量汇/快手/第三方 RTB 竞价 + 展示间隔 999999999s；
 *      - ad_pit_mtop_opt_group / cainiao_ads / HomeBirdMarketing / accs：关闭广告合并预取与大促营销开关。
 */
(() => {
  "use strict";

  const CN_APP_KEY = "23050476";
  const META_STORE_KEY = "tianshu.cainiao.orange.v3";
  const UID_STORE_KEY = "tianshu.cainiao.uids.v1";
  const DEFAULT_BLOCK_UIDS = Object.freeze([]);
  const FALLBACK_VERSION = "2120261229090000000";
  const MAX_INT64_STR = "9223372036854775807";
  const VERSION_BUMP_DELTA = 100000000;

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
      file: "cncfg_splash.json",
      id: "a1861493f840467490cd0d02c8019ebf",
      indexLevel: "HIGH",
      fileLevel: "HIGH_INIT",
      createTime: "1797474610446",
    },
    ad_pit_mtop_opt_group: {
      file: "cncfg_adopt.json",
      id: "92c0982f1dd143638ba4de80d7c2b604",
      indexLevel: "HIGH",
      fileLevel: "HIGH",
      createTime: "1797504858689",
    },
    cainiao_ads: {
      file: "cncfg_cnads.json",
      id: "2589c02b6fdd454386d8c94450656420",
      indexLevel: "HIGH",
      fileLevel: "HIGH",
      createTime: "1730943619996",
    },
    HomeBirdMarketing: {
      file: "cncfg_hbm.json",
      id: "abdfb057d2b644e993844c4f01359dbb",
      indexLevel: "HIGH",
      fileLevel: "HIGH",
      createTime: "1477882740217",
    },
    accs: {
      file: "cncfg_accs.json",
      id: "1f691aeaf71b4b4d84c8932127de0342",
      indexLevel: "HIGH",
      fileLevel: "HIGH_INIT",
      createTime: "1651982247715",
    },
  });

  const FILE_TO_NS = Object.freeze({
    "cncfg_splash.json": "launch_splash",
    "cncfg_adopt.json": "ad_pit_mtop_opt_group",
    "cncfg_cnads.json": "cainiao_ads",
    "cncfg_hbm.json": "HomeBirdMarketing",
    "cncfg_accs.json": "accs",
  });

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

  function addDigitString(numStr, delta) {
    let carry = delta;
    const out = [];
    for (let i = numStr.length - 1; i >= 0; i -= 1) {
      const sum = numStr.charCodeAt(i) - 48 + carry;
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

  function bumpMaxVersion(entry, extraBump = 0) {
    let maxVer = "";
    const pool = [entry.version];
    if (Array.isArray(entry.candidates)) {
      for (const c of entry.candidates) {
        if (c && c.version != null) pool.push(c.version);
      }
    }
    for (const raw of pool) {
      const s = raw === undefined || raw === null ? "" : String(raw).trim();
      if (/^\d+$/.test(s)) {
        if (!maxVer || compareDigitStrings(s, maxVer) > 0) {
          maxVer = s;
        }
      }
    }
    const safeExtra = Number.isFinite(extraBump) && extraBump > 0 ? Math.floor(extraBump) : 0;
    if (!maxVer) return addDigitString(FALLBACK_VERSION, safeExtra);
    const bumped = addDigitString(maxVer, VERSION_BUMP_DELTA + safeExtra);
    return isWithinInt64(bumped) ? bumped : maxVer;
  }

  function buildConfigJson(nsName, fileName, version, snapshotUids) {
    const baseContent = ORANGE_OVERRIDES[nsName];
    const spec = NS_SPEC[nsName];
    if (!baseContent || !spec) return null;
    let content = baseContent;
    if (nsName === "launch_splash") {
      const uids = Array.isArray(snapshotUids) && snapshotUids.length > 0 ? snapshotUids : readLocalBlockedUids();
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
      version: String(version || FALLBACK_VERSION),
    });
  }

  function readMetaMap() {
    try {
      const saved = $persistentStore.read(META_STORE_KEY);
      if (!saved) return {};
      const parsed = JSON.parse(saved);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function handleVirtualConfigRequest(url) {
    const match = url.match(/\/(cncfg_[a-z]+\.json)(?:\?|$)/i);
    if (!match || !match[1]) {
      $done({});
      return;
    }
    const fileName = match[1].toLowerCase();
    const meta = readMetaMap()[fileName];
    const nsName = (meta && meta.ns) || FILE_TO_NS[fileName];
    if (!nsName) {
      $done({});
      return;
    }
    const ver = (meta && meta.ver) || FALLBACK_VERSION;
    const snapshotUids = meta && Array.isArray(meta.uids) ? meta.uids : null;
    const body = buildConfigJson(nsName, fileName, ver, snapshotUids);
    if (!body) {
      $done({});
      return;
    }
    $done({
      response: {
        status: 200,
        headers: {
          "Content-Type": "application/json;charset=UTF-8",
          "Cache-Control": "no-store",
        },
        body: body,
      },
    });
  }

  function computeUidSignatureBump(uids) {
    if (!Array.isArray(uids) || uids.length === 0) return 0;
    const sorted = [...uids].map((x) => String(x || "").trim()).filter(Boolean).sort();
    if (sorted.length === 0) return 0;
    const hex6 = calcMd5Hex(sorted.join(",")).slice(0, 6);
    const sig = parseInt(hex6, 16);
    return (Number.isFinite(sig) ? (sig % 900000) + 1 : 1) + sorted.length * 1000000;
  }

  function handleIndexResponse(rawBody) {
    let doc;
    try {
      doc = JSON.parse(rawBody);
    } catch (_) {
      $done({});
      return;
    }
    if (
      !doc ||
      typeof doc !== "object" ||
      String(doc.appKey || "") !== CN_APP_KEY ||
      !Array.isArray(doc.mergedNamespaces)
    ) {
      $done({});
      return;
    }

    const meta = readMetaMap();
    const currentUids = readLocalBlockedUids();
    // 根据本机已提取 UID 集合计算确定性签名偏移：无论新增账号还是切换账号，只要 UID 集合变化，下一次拉索引版本号必变，同时严格维持 meta 快照与 entry.md5 一致防校验失败
    const uidExtraBump = computeUidSignatureBump(currentUids);
    let changed = false;

    for (let i = 0; i < doc.mergedNamespaces.length; i += 1) {
      const entry = doc.mergedNamespaces[i];
      if (!entry || typeof entry !== "object") continue;
      const spec = NS_SPEC[entry.name];
      if (!spec) continue;

      const fileName = spec.file;
      const extra = entry.name === "launch_splash" ? uidExtraBump : 0;
      const ver = bumpMaxVersion(entry, extra);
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
        const bumpedCv = addDigitString(entry.changeVersion, VERSION_BUMP_DELTA + extra);
        if (isWithinInt64(bumpedCv)) entry.changeVersion = bumpedCv;
      }

      meta[fileName] = { ns: entry.name, ver: ver, uids: currentUids };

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
      changed = true;
    }

    if (!changed) {
      $done({});
      return;
    }
    if (typeof doc.version === "string" && /^\d+$/.test(doc.version)) {
      const bumpedDocVer = addDigitString(doc.version, VERSION_BUMP_DELTA + uidExtraBump);
      if (isWithinInt64(bumpedDocVer)) doc.version = bumpedDocVer;
    }
    try {
      $persistentStore.write(JSON.stringify(meta), META_STORE_KEY);
    } catch (_) {}
    $done({ body: JSON.stringify(doc) });
  }

  try {
    const url = typeof $request !== "undefined" && $request && $request.url ? String($request.url) : "";
    if (!url) {
      $done({});
      return;
    }
    if (typeof $response === "undefined") {
      handleVirtualConfigRequest(url);
      return;
    }
    const body = $response && typeof $response.body === "string" ? $response.body : "";
    if (!body) {
      $done({});
      return;
    }
    handleIndexResponse(body);
  } catch (_) {
    $done({});
  }
})();
