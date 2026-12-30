/**
 * hema-adblock.js — 阿里系电商（盒马 / 淘宝 / 闲鱼）MTOP 协议级 0ms 空包与「盒马好礼」CRM 弹窗净化引擎
 * 1. 请求阶段（0ms 本地短路 + 完整 MTOP x-retcode: SUCCESS 响应头，杜绝裸 {} / response.body.mock 缺协议头触发 MTOPSDK 重试或兜底）：
 *    - 接管盒马 mtop.wdk.crm.platform.bhv.loadapprule（83KB CRM 开屏与首页弹窗规则源头）返回标准空规则集；
 *    - 接管盒马/淘宝/闲鱼独立广告与开屏推广 MTOP 接口，动态回填 api 与 v 字段并返回 x-retcode: SUCCESS；
 *    - 若超长 >2KB URL 导致 $request.url 置空且无法解析 api 名，自动放行至响应阶段由 obj.api 精准接管。
 * 2. 响应阶段（联合 $request.url + obj.api 路由，免疫 >2KB 长 URL 置空，并自动剥离 x-bin-length/Content-MD5 防 MTOPSDK 长度校验丢包）：
 *    - 兜底清洗 loadapprule；
 *    - 深度剥离 queryindexpage / querysinglepage / querychannelpage / querytabfeedstream / querymypage / butler.query / hippotown.tabbar.info
 *      中的 popLayer / floatLayer / popup / dialog / splash / adInfo 等弹窗与浮层容器，100% 保留门店选择、搜索、金刚区分类与购物车。
 */
(() => {
  "use strict";

  const url = (typeof $request !== "undefined" && $request && $request.url) ? String($request.url) : "";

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

    if (/loadapprule/i.test(apiName)) {
      replyMtop({
        rules: [],
        ruleList: [],
        adRules: [],
        splashRules: [],
        popRules: [],
        result: [],
      });
      return;
    }

    if (/upload(?:ruletrigger|adtrigger|mtoplog)/i.test(apiName)) {
      replyMtop({ result: true });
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

  const routeKey = `${url} ${String(obj.api || "")}`.toLowerCase();

  const OVERLAY_DELETE_KEYS = [
    "popLayer", "popLayers", "poplayer", "poplayers",
    "popup", "popups", "popupInfo", "popupList", "popupData", "popWindow", "popUpWindows",
    "floatLayer", "floatLayers", "floatBar", "floatInfo", "floatList", "floatingWindow",
    "dialog", "dialogs", "dialogInfo", "dialogList",
    "splash", "splashInfo", "splashList", "splashAd", "splashData",
    "adInfo", "adList", "ads", "adBanner", "bannerAd",
    "marketingPopup", "activityPopup", "giftPopup", "redPacketPopup", "newUserPopup",
    "crmRules", "appRules", "atmospherePopup",
  ];

  const AD_SCENE_RE =
    /(?:^|[_.\s-])(?:splash|poplayer|popup|pop_?window|float_?layer|float_?bar|float_?window|ad_?banner|crm_?pop(?:up)?|marketing_?pop(?:up)?|gift_?pop(?:up)?|red_?packet_?pop(?:up)?|new_?user_?pop(?:up)?|dialog_?ad)(?:$|[_.\s-])/i;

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
    return changed;
  }

  let modified = false;
  const PURE_AD_MTOP_RE =
    /^mtop\.(?:fliggy\.crm\.screen\.(?:allresource|predict)|alibaba\.advertisementservice\.getadv|alimama\.etao\.config\.query|alimusic\.common\.mobileservice\.startinit|etao\.noah\.query|film\.mtopadvertiseapi\.queryadvertise|o2o\.ad\.gateway\.get|trip\.activity\.querytmsresources|taobao\.(?:volvo\.secondfloor\.getconfig|wireless\.home\.newface\.awesome\.get|idle\.home\.welcome|idlecommerce\.splash\.ads|idle\.user\.strategy\.list|idle\.item\.recommend\.list|idle\.local\.near\.by\.corner\.info|idle\.item\.buy\.feeds|idlemtopsearch\.search\.shade|idle\.playboy\.recommend|idle\.item\.resell\.recommendorhotcate|idlehome\.idle\.coin\.nextfresh|idle\.group\.myself\.banner|idle\.circle\.myself\.banner)|wdk\.(?:crm\.platform\.ma\.recommend|mimir\.recommend\.after\.purchase\.activity|sg\.(?:queryinnerpage|querysinglescene)|melon\.collocation|fc\.recommend\.feedscommondservice))$/i;
  const UPLOAD_OK_MTOP_RE = /^mtop\.wdk\.crm\.platform\.bhv\.upload(?:ruletrigger|adtrigger|mtoplog)$/i;
  try {
    if (routeKey.includes("loadapprule")) {
      obj.data = {
        rules: [],
        ruleList: [],
        adRules: [],
        splashRules: [],
        popRules: [],
        result: [],
      };
      modified = true;
    } else if (UPLOAD_OK_MTOP_RE.test(String(obj.api || ""))) {
      obj.data = { result: true };
      modified = true;
    } else if (PURE_AD_MTOP_RE.test(String(obj.api || ""))) {
      obj.data = {};
      modified = true;
    } else if (obj.data && typeof obj.data === "object") {
      if (stripOverlaysOnContainer(obj.data)) modified = true;
      if (obj.data.ext && typeof obj.data.ext === "object" && stripOverlaysOnContainer(obj.data.ext)) {
        modified = true;
      }
      if (obj.data.globalData && typeof obj.data.globalData === "object" && stripOverlaysOnContainer(obj.data.globalData)) {
        modified = true;
      }
      if (Array.isArray(obj.data.scenes) && obj.data.scenes.length > 0) {
        const before = obj.data.scenes.length;
        obj.data.scenes = obj.data.scenes.filter((sc) => {
          if (!sc || typeof sc !== "object") return true;
          const sig = `${sc.bizCode || ""} ${sc.sceneCode || ""} ${sc.templateName || ""} ${sc.name || ""}`;
          return !AD_SCENE_RE.test(sig);
        });
        if (obj.data.scenes.length !== before) modified = true;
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
