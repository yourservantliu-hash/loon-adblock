/**
 * hema-adblock.js — 阿里系电商（盒马 / 淘宝 / 闲鱼）MTOP 协议级 0ms 空包与「盒马年货节/盒马好礼」开屏及弹窗净化引擎
 * 1. 请求阶段（0ms 本地短路 + 完整 MTOP x-retcode: SUCCESS 响应头，杜绝裸 {} / response.body.mock 缺协议头触发 MTOPSDK 重试或兜底）：
 *    - 接管盒马 emas.publish.update.get、isuserincrowds、hippotown.tabbar.info / widget.fetch、mimir.recommend(非hgitems)、sg.querysinglescene 等纯推广接口；
 *    - 接管淘宝/闲鱼独立广告与开屏推广 MTOP 接口，动态回填 api 与 v 字段并返回 x-retcode: SUCCESS；
 *    - 注意：loadapprule 放行至响应阶段基于真实服务端 schema 原位清空规则数组，确保客户端校验通过并主动覆写清空本地磁盘缓存（消除 3 连发重试与旧缓存开屏复活）。
 * 2. 响应阶段（收拢全部 render.* 场景过滤与弹窗剥离，消除 Loon [Rewrite] response.json.jq 屏蔽同请求 [Script] http-response 的引擎冲突）：
 *    - 原位清空 loadapprule 全部规则数组与序列化 JSON 规则串，保留真实版本号与外层元数据以覆写本地持久化缓存；
 *    - 统一净化 queryindexpage / querysinglepage（冷启动 TBHomeViewController 开屏单页整页清空，门店漫步 216 保留正常模块）/ querychannelpage / querytabfeedstream / querymypage / trade.query.bag / butler.query / dynamic.page.update；
 *    - 联合 $request.url + obj.api 路由免疫 >2KB 长 URL 置空，并双保险剥离 x-bin-length/Content-MD5 防 MTOPSDK 长度校验丢包。
 */
(() => {
  "use strict";

  const reqHeaders = (typeof $request !== "undefined" && $request && $request.headers && typeof $request.headers === "object")
    ? $request.headers
    : {};
  const url = (typeof $request !== "undefined" && $request)
    ? String($request.url || reqHeaders[":path"] || reqHeaders[":Path"] || "")
    : "";

  function getReqHeader(wanted) {
    const low = wanted.toLowerCase();
    for (const k of Object.keys(reqHeaders)) {
      if (k.toLowerCase() === low) return String(reqHeaders[k] || "");
    }
    return "";
  }

  if (typeof $response === "undefined") {
    const apiMatch = url.match(/\/(?:gw|h5)\/(mtop\.[a-z0-9._]+)(?:\/|\?|$)/i);
    if (!apiMatch || !apiMatch[1]) {
      $done({});
      return;
    }
    const verMatch = url.match(/\/(?:gw|h5)\/mtop\.[a-z0-9._]+\/([0-9.]+)(?:\/|\?|$)/i);
    const apiName = apiMatch[1];
    const apiVer = verMatch && verMatch[1] ? verMatch[1] : "1.0";

    function replyMtop(dataObj) {
      $done({
        response: {
          status: 200,
          headers: {
            "Content-Type": "application/json;charset=UTF-8",
            "Cache-Control": "no-store",
            "x-retcode": "SUCCESS",
          },
          body: JSON.stringify({
            api: apiName,
            data: dataObj,
            ret: ["SUCCESS::调用成功"],
            v: apiVer,
          }),
        },
      });
    }

    if (/upload(?:ruletrigger|adtrigger|mtoplog)/i.test(apiName)) {
      replyMtop({ result: true });
      return;
    }

    if (/isuserincrowds/i.test(apiName)) {
      replyMtop({ result: false, inCrowd: false, crowdMap: {}, crowds: [] });
      return;
    }

    replyMtop({});
    return;
  }

  if (!$response || typeof $response.body !== "string" || !$response.body) {
    $done({});
    return;
  }

  let obj;
  try {
    obj = JSON.parse($response.body);
  } catch (_) {
    $done({});
    return;
  }
  if (!obj || typeof obj !== "object") {
    $done({});
    return;
  }

  const apiStr = String(obj.api || "").toLowerCase();
  const routeKey = `${url} ${apiStr}`.toLowerCase();
  const pageName = `${getReqHeader("x-page-name")} ${getReqHeader("x-page-url")}`;

  const OVERLAY_DELETE_KEYS = [
    "popLayer", "popLayers", "poplayer", "poplayers",
    "popup", "popups", "popupInfo", "popupList", "popupData", "popWindow", "popUpWindows",
    "floatLayer", "floatLayers", "floatBar", "floatInfo", "floatList", "floatingWindow",
    "dialog", "dialogs", "dialogInfo", "dialogList",
    "splash", "splashInfo", "splashList", "splashAd", "splashData", "openScreen", "bootSplash",
    "adInfo", "adList", "ads", "adBanner", "bannerAd",
    "marketingPopup", "activityPopup", "giftPopup", "redPacketPopup", "newUserPopup",
    "crmRules", "appRules", "atmospherePopup", "atmosphereInfo",
  ];

  const AD_SCENE_RE =
    /(?:^|[_.\s-])(?:splash|open_?screen|boot_?ad|poplayer|popup|pop_?window|float_?layer|float_?bar|float_?window|ad_?banner|crm_?pop(?:up)?|marketing_?pop(?:up)?|gift_?pop(?:up)?|red_?packet_?pop(?:up)?|new_?user_?pop(?:up)?|dialog_?ad)(?:$|[_.\s-])/i;

  function stripOverlaysOnContainer(target) {
    if (!target || typeof target !== "object" || Array.isArray(target)) return false;
    let changed = false;
    for (const k of OVERLAY_DELETE_KEYS) {
      if (Object.prototype.hasOwnProperty.call(target, k) && target[k] != null) {
        if (Array.isArray(target[k])) {
          if (target[k].length > 0) {
            target[k] = [];
            changed = true;
          }
        } else if (typeof target[k] === "object") {
          if (Object.keys(target[k]).length > 0) {
            delete target[k];
            changed = true;
          }
        } else if (target[k] !== false && target[k] !== "" && target[k] !== 0) {
          delete target[k];
          changed = true;
        }
      }
    }
    if (target.secondFloor && typeof target.secondFloor === "object" && Object.keys(target.secondFloor).length > 0) {
      target.secondFloor = {};
      changed = true;
    }
    return changed;
  }

  function cleanLoadAppRuleNode(node, depth) {
    if (!node || typeof node !== "object" || depth > 5) return false;
    let changed = false;
    if (Array.isArray(node)) {
      if (node.length > 0) {
        node.length = 0;
        changed = true;
      }
      return changed;
    }
    for (const k of Object.keys(node)) {
      if (/version|config|meta/i.test(k) && !/rule|splash|pop|ad|trigger|activity|campaign|banner|float/i.test(k)) {
        continue;
      }
      const v = node[k];
      if (Array.isArray(v)) {
        if (v.length > 0) {
          node[k] = [];
          changed = true;
        }
      } else if (typeof v === "string") {
        const trimmed = v.trim();
        if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
          try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed) && parsed.length > 0) {
              node[k] = "[]";
              changed = true;
            }
          } catch (_) {}
        } else if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
          try {
            const parsed = JSON.parse(trimmed);
            if (parsed && typeof parsed === "object" && cleanLoadAppRuleNode(parsed, depth + 1)) {
              node[k] = JSON.stringify(parsed);
              changed = true;
            }
          } catch (_) {}
        }
      } else if (v && typeof v === "object") {
        if (cleanLoadAppRuleNode(v, depth + 1)) {
          changed = true;
        }
      } else if (/^(?:clearCache|needClear|clearAll)$/i.test(k) && v === false) {
        node[k] = true;
        changed = true;
      }
    }
    return changed;
  }

  function filterAdScenes(scenes) {
    if (!Array.isArray(scenes) || scenes.length === 0) return { list: scenes, changed: false };
    const filtered = scenes.filter((sc) => {
      if (!sc || typeof sc !== "object") return true;
      const sig = `${sc.bizCode || ""} ${sc.sceneCode || ""} ${sc.templateName || ""} ${sc.name || ""} ${sc.spmc || ""}`;
      return !AD_SCENE_RE.test(sig);
    });
    return { list: filtered, changed: filtered.length !== scenes.length };
  }

  let modified = false;
  const PURE_AD_MTOP_RE =
    /^mtop\.(?:fliggy\.crm\.screen\.(?:allresource|predict)|alibaba\.(?:advertisementservice\.getadv|emas\.publish\.update\.get)|alimama\.etao\.config\.query|alimusic\.common\.mobileservice\.startinit|etao\.noah\.query|film\.mtopadvertiseapi\.queryadvertise|o2o\.ad\.gateway\.get|trip\.activity\.querytmsresources|taobao\.(?:volvo\.secondfloor\.getconfig|wireless\.home\.newface\.awesome\.get|idle\.home\.welcome|idlecommerce\.splash\.ads|idle\.user\.strategy\.list|idle\.item\.recommend\.list|idle\.local\.near\.by\.corner\.info|idle\.item\.buy\.feeds|idlemtopsearch\.search\.shade|idle\.playboy\.recommend|idle\.item\.resell\.recommendorhotcate|idlehome\.idle\.coin\.nextfresh|idle\.group\.myself\.banner|idle\.circle\.myself\.banner)|wdk\.(?:crm\.platform\.ma\.recommend|mimir\.recommend\.(?!hgitems)[a-z0-9._]+|sg\.(?:queryinnerpage|querysinglescene)|melon\.collocation|fc\.recommend\.feedscommondservice|hippotown\.(?:tabbar\.info|widget\.fetch)))$/i;
  const UPLOAD_OK_MTOP_RE = /^mtop\.wdk\.crm\.platform\.bhv\.upload(?:ruletrigger|adtrigger|mtoplog)$/i;
  const CROWD_MTOP_RE = /^mtop\.hemaos\.crm\.crowdcenter\.isuserincrowds$/i;

  try {
    if (routeKey.includes("loadapprule")) {
      if (obj.data && typeof obj.data === "object") {
        if (cleanLoadAppRuleNode(obj.data, 0)) {
          modified = true;
        }
      } else {
        obj.data = { rules: [], ruleList: [], splashRules: [], popRules: [] };
        modified = true;
      }
    } else if (UPLOAD_OK_MTOP_RE.test(apiStr)) {
      obj.data = { result: true };
      modified = true;
    } else if (CROWD_MTOP_RE.test(apiStr)) {
      obj.data = { result: false, inCrowd: false, crowdMap: {}, crowds: [] };
      modified = true;
    } else if (PURE_AD_MTOP_RE.test(apiStr)) {
      obj.data = {};
      modified = true;
    } else if (routeKey.includes("mtop.trade.query.bag") && obj.data && typeof obj.data === "object") {
      const CART_AD_KEYS = [
        "hemaActivityBanner_HemaActivityBanner",
        "cartShopCouponPopWindow_hm_fresh",
        "extendGeneralOpenPopWindow_hm_fresh",
        "generalOpenPopWindow_hm_fresh",
      ];
      if (obj.data.data && typeof obj.data.data === "object") {
        for (const ck of CART_AD_KEYS) {
          if (ck in obj.data.data) {
            delete obj.data.data[ck];
            modified = true;
          }
        }
      }
      const structure = obj.data.hierarchy && obj.data.hierarchy.structure;
      if (structure && typeof structure === "object") {
        for (const ck of CART_AD_KEYS) {
          if (ck in structure) {
            delete structure[ck];
            modified = true;
          }
        }
        for (const sk of Object.keys(structure)) {
          if (Array.isArray(structure[sk])) {
            const beforeLen = structure[sk].length;
            structure[sk] = structure[sk].filter((it) => !CART_AD_KEYS.includes(it));
            if (structure[sk].length !== beforeLen) modified = true;
          }
        }
      }
    } else if (obj.data && typeof obj.data === "object") {
      const d = obj.data;
      const pageType = d.pageType != null ? String(d.pageType) : "";

      if (stripOverlaysOnContainer(d)) modified = true;
      if (d.ext && typeof d.ext === "object" && stripOverlaysOnContainer(d.ext)) modified = true;
      if (d.globalData && typeof d.globalData === "object" && stripOverlaysOnContainer(d.globalData)) modified = true;
      if (d.model && typeof d.model === "object" && stripOverlaysOnContainer(d.model)) modified = true;

      if (routeKey.includes("queryindexpage")) {
        if (pageType === "1" && Array.isArray(d.scenes)) {
          const before = d.scenes.length;
          d.scenes = d.scenes.filter((sc) => sc && sc.bizCode === "three_row_circle");
          if (d.scenes.length !== before) modified = true;
        } else if (Array.isArray(d.scenes)) {
          const r = filterAdScenes(d.scenes);
          if (r.changed) { d.scenes = r.list; modified = true; }
        }
        if (d.model && Array.isArray(d.model.scenes) && d.model.scenes.length > 0) {
          const beforeM = d.model.scenes.length;
          d.model.scenes = d.model.scenes.filter((sc) => sc && (sc.spmc === "waterfall" || sc.spmc === "category"));
          if (d.model.scenes.length !== beforeM) modified = true;
        }
      } else if (routeKey.includes("querytabfeedstream")) {
        if (typeof d.pageName === "string" && d.pageName.includes("盒马商家")) {
          obj.data = {};
          modified = true;
        } else if (Array.isArray(d.scenes)) {
          const before = d.scenes.length;
          if (pageType === "5") {
            d.scenes = d.scenes.filter((sc) => sc && String(sc.sceneType || "") === "100028");
          } else {
            d.scenes = d.scenes.filter((sc) => sc && String(sc.sceneType || "") !== "100004");
            const r = filterAdScenes(d.scenes);
            d.scenes = r.list;
          }
          if (d.scenes.length !== before) modified = true;
        }
      } else if (routeKey.includes("querysinglepage")) {
        if (pageType === "216" && Array.isArray(d.scenes)) {
          const before = d.scenes.length;
          d.scenes = d.scenes.filter(
            (sc) => sc && (sc.bizCode === "shop_walk_top_picture" || sc.bizCode === "shop_walk_shop_util" || sc.bizCode === "shop_walk_bistro")
          );
          if (d.scenes.length !== before) modified = true;
        } else if (
          /Splash|Welcome/i.test(pageName) ||
          (/TBHomeViewController|FFHippoHomeViewController/i.test(pageName) &&
            (!Array.isArray(d.scenes) ||
              filterAdScenes(d.scenes).changed ||
              /年货|好礼|红包|领券|大促|开屏|浮层|弹窗|splash|poplayer|popup/i.test(JSON.stringify(d))))
        ) {
          // 冷启动或首页挂载请求开屏/大促全屏活动单页直接清空，普通非活动单页走下方 filterAdScenes 保留正常内容
          obj.data = {};
          modified = true;
        } else if (Array.isArray(d.scenes)) {
          const r = filterAdScenes(d.scenes);
          if (r.changed) { d.scenes = r.list; modified = true; }
        }
      } else if (routeKey.includes("querychannelpage")) {
        if (pageType === "216" && Array.isArray(d.scenes)) {
          const before = d.scenes.length;
          d.scenes = d.scenes.filter(
            (sc) => sc && (sc.bizCode === "shop_walk_top_picture" || sc.bizCode === "shop_walk_shop_util" || sc.bizCode === "shop_walk_bistro")
          );
          if (d.scenes.length !== before) modified = true;
        } else if (Array.isArray(d.scenes)) {
          const r = filterAdScenes(d.scenes);
          if (r.changed) { d.scenes = r.list; modified = true; }
        }
      } else if (routeKey.includes("querymypage")) {
        if (Array.isArray(d.scenes)) {
          const keepTypes = new Set(["400029", "400005", "400010", "400002", "400004", "400015"]);
          const keepTpl = new Set(["906", "907", "198", "286", "431", "185", "230", "978", "709", "432", "403", "350"]);
          const before = d.scenes.length;
          d.scenes = d.scenes.filter((sc) => {
            if (!sc || typeof sc !== "object") return false;
            const st = String(sc.sceneType || "");
            const tpl = String(sc.sceneTemplateId || "");
            return keepTypes.has(st) || keepTpl.has(tpl);
          });
          if (d.scenes.length !== before) modified = true;
        }
      } else if (Array.isArray(d.scenes)) {
        const r = filterAdScenes(d.scenes);
        if (r.changed) { d.scenes = r.list; modified = true; }
      }
    }

    if (modified) {
      const outBody = JSON.stringify(obj);
      const rawHdrs = $response && $response.headers && typeof $response.headers === "object" ? $response.headers : null;
      if (rawHdrs) {
        const cleanHeaders = {};
        for (const hk of Object.keys(rawHdrs)) {
          const lk = hk.toLowerCase();
          if (lk === "x-bin-length" || lk === "content-length" || lk === "content-md5" || lk === "x-content-md5") {
            continue;
          }
          cleanHeaders[hk] = rawHdrs[hk];
        }
        $done({ headers: cleanHeaders, body: outBody });
      } else {
        $done({ body: outBody });
      }
      return;
    }
  } catch (_) {}

  $done({});
})();
