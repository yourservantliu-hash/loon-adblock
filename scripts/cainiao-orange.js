/**
 * cainiao-orange.js — 菜鸟裹裹（appKey: 23050476）Orange 云控开屏与竞价 SDK 禁用脚本
 * 仅对菜鸟 appKey=23050476 生效，不影响淘宝/闲鱼/支付宝。
 * 作用：
 *   1. 响应阶段拦截 dorangesource.alicdn.com/im*.json 云控索引，将 launch_splash / HomeBirdMarketing / accs
 *      指向虚拟配置 cncfg_*.json 并写入精确 RFC 1321 MD5 摘要；
 *   2. 请求阶段拦截 dorangesource.alicdn.com/cncfg_*.json，本地秒回 RTB_timeout=0、禁用穿山甲(CSJ)与优量汇(YLH)开屏 SDK。
 */
(() => {
  "use strict";

  const CN_APP_KEY = "23050476";
  const META_STORE_KEY = "tianshu.cainiao.orange.v1";
  const FALLBACK_VERSION = "2120261228120000000";
  const FIXED_CREATE_TIME = "1711418746773";
  const MAX_INT64_STR = "9223372036854775807";
  const VERSION_BUMP_DELTA = 98000;

  const NS_TO_FILE = Object.freeze({
    launch_splash: "cncfg_splash.json",
    HomeBirdMarketing: "cncfg_hbm.json",
    accs: "cncfg_accs.json",
  });

  const FILE_TO_NS = Object.freeze({
    "cncfg_splash.json": "launch_splash",
    "cncfg_hbm.json": "HomeBirdMarketing",
    "cncfg_accs.json": "accs",
  });

  const ORANGE_OVERRIDES = Object.freeze({
    launch_splash: {
      RTB_timeout_in_millisecond: "0",
      ad_shake_range: "999",
      ad_slide_distance: "9999",
      block_ads_user_ids: "[]",
      block_splash_ads_by_call_app_values: "[]",
      dismiss_button_position: "2",
      dual_side_trigger_angle_threshold_x: "999",
      dual_side_trigger_angle_threshold_y: "999",
      dual_side_trigger_angle_threshold_z: "999",
      fullscreen_slide_horizontal_distance: "9999",
      fullscreen_slide_right_distance: "9999",
      fullscreen_slide_up_distance: "9999",
      ignores_axis_z: "true",
      is_4G_5G_download_video_enabled: "false",
      is_csj_sdk_enabled: "false",
      is_ylh_sdk_enabled: "false",
      little_handle: '{"enabled":false}',
      min_free_disk_space_ratio_download_video: "1",
      min_interval_between_two_shows: "999999999",
      min_interval_between_two_shows_by_request: "true",
      stealth_jump_monitor_enabled: "false",
      trigger_angle_threshold_x: "999",
      trigger_angle_threshold_y: "999",
      trigger_angle_threshold_z: "999",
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
    const trimmed = numStr.replace(/^0+/, "") || "0";
    if (trimmed.length !== MAX_INT64_STR.length) return trimmed.length < MAX_INT64_STR.length;
    return trimmed <= MAX_INT64_STR;
  }

  function resolveBumpedVersion(rawVersion) {
    const base = rawVersion === undefined || rawVersion === null ? "" : String(rawVersion).trim();
    if (!/^\d+$/.test(base)) return FALLBACK_VERSION;
    const bumped = addDigitString(base, VERSION_BUMP_DELTA);
    return isWithinInt64(bumped) ? bumped : base;
  }

  function buildConfigJson(nsName, fileName, version, loadLevel) {
    const content = ORANGE_OVERRIDES[nsName];
    if (!content) return null;
    return JSON.stringify({
      appKey: CN_APP_KEY,
      appVersion: "*",
      content: content,
      createTime: FIXED_CREATE_TIME,
      id: calcMd5Hex(nsName),
      loadLevel: loadLevel || "HIGH",
      name: nsName,
      resourceId: fileName,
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
    const level = (meta && meta.level) || "HIGH";
    const body = buildConfigJson(nsName, fileName, ver, level);
    if (!body) {
      $done({});
      return;
    }
    $done({
      response: {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        },
        body: body,
      },
    });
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
    let changed = false;

    for (let i = 0; i < doc.mergedNamespaces.length; i += 1) {
      const entry = doc.mergedNamespaces[i];
      if (!entry || typeof entry !== "object") continue;
      const fileName = NS_TO_FILE[entry.name];
      if (!fileName) continue;

      const ver = resolveBumpedVersion(entry.version);
      entry.version = ver;
      entry.loadLevel = "HIGH";
      entry.highLazy = 0;
      const payload = buildConfigJson(entry.name, fileName, ver, "HIGH");
      if (!payload) continue;

      const digest = calcMd5Hex(payload);
      entry.resourceId = fileName;
      entry.md5 = digest;
      meta[fileName] = { ns: entry.name, ver: ver, level: "HIGH" };

      if (Array.isArray(entry.candidates)) {
        for (let j = 0; j < entry.candidates.length; j += 1) {
          const cand = entry.candidates[j];
          if (!cand || typeof cand !== "object") continue;
          cand.resourceId = fileName;
          cand.version = ver;
          cand.md5 = digest;
        }
      }
      changed = true;
    }

    if (!changed) {
      $done({});
      return;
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
