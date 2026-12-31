/*
 * 中国电信（189 / CTPocket 14.0+ / 天翼云盘）开屏广告与首页小挂件全量净化脚本
 *
 * 核心机制：
 * 1) 请求阶段（http-request，0ms 本地秒回，零外网连接）：
 *    - 注：电信原生 App 对 appgoad*.189.cn 启用了硬件级 SSL 证书钉扎（MITM 触发 11 次 H2 握手中断），已移出 MITM 交由连接层连同 appupdates.189.cn 直接拦截；
 *    - 覆盖掌厅欢迎页 zt-app.go189.cn/zt-app/welcome/、天翼云盘开屏 cloud.189.cn/include/splash/ 与
 *      api.cloud.189.cn/guns/getOpenscreenBanners，以及客服网关 appkefu*.189.cn 下的钱包推广、
 *      直播带货商品挂件、数字人浮窗等营销接口。
 *    - 返回电信标准 Result<D> 成功空包（HTTP 200 + headerInfos.code="0000" + responseData.resultCode="0000"），
 *      彻底解决直接 REJECT 断连导致的：
 *        a) appgoadsz -> appgoadhd 双集群 25 次并发重试风暴；
 *        b) 客户端判定网络异常从而回落展示本地缓存/兜底开屏广告与默认浮窗挂件。
 *    - 图片/动画/视频素材由插件 [Rewrite] 原生 reject_img(200) / reject_video(200) 返回 1x1 透明 GIF / 空白视频；
 *      若落入本脚本亦做兜底空响应保护。
 *
 * 2) 响应阶段（http-response，針對 appkefu*.189.cn 混合接口）：
 *    - 递归剔除客服区域网关下发的首页数字人浮窗、悬浮球、福袋挂件、直播带货、钱包推广及营销弹窗字段，
 *      同时完整保留用户主动点击「在线客服 / 10000 号」时的正常客服会话能力。
 */

(function () {
  "use strict";
  try {
    const url = String(($request && ($request.url || ($request.headers && ($request.headers[":path"] || $request.headers[":Path"])))) || "");
    const isResponse = typeof $response !== "undefined";

    const TELECOM_EMPTY_OK = JSON.stringify({
      code: "0000",
      result: "0",
      resultCode: "0000",
      res_code: 0,
      msg: "成功",
      message: "成功",
      headerInfos: {
        code: "0000",
        reason: "成功"
      },
      responseData: {
        resultCode: "0000",
        resultDesc: "成功",
        attach: "",
        data: {}
      }
    });

    const TELECOM_SPLASH_EXPIRED_OK = JSON.stringify({
      code: "0000",
      result: "0",
      resultCode: "0000",
      res_code: 0,
      msg: "成功",
      message: "成功",
      headerInfos: {
        code: "0000",
        reason: "成功"
      },
      responseData: {
        resultCode: "0000",
        resultDesc: "成功",
        attach: "",
        data: {
          showTime: 0,
          duration: 0,
          intervalTime: 31536000,
          startTime: "2099-12-31 00:00:00",
          endTime: "2020-01-01 00:00:00",
          adList: [],
          advertList: [],
          splashList: []
        }
      }
    });

    const CLOUD189_BANNER_EMPTY = JSON.stringify({
      res_code: 0,
      res_message: "成功",
      code: "0000",
      result: 0,
      data: [],
      banners: []
    });

    function respondJson(bodyStr) {
      $done({
        response: {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store, no-cache, must-revalidate"
          },
          body: bodyStr
        }
      });
    }

    if (!isResponse) {
      if (/\/guns\/getOpenscreenBanners/i.test(url)) {
        return respondJson(CLOUD189_BANNER_EMPTY);
      }
      if (/(?:splash|startPage|welcome|openscreen)/i.test(url)) {
        return respondJson(TELECOM_SPLASH_EXPIRED_OK);
      }
      return respondJson(TELECOM_EMPTY_OK);
    }

  // ---------- http-response JSON 深度挂件净化 ----------
  const rawBody = $response && $response.body;
  if (!rawBody || typeof rawBody !== "string") {
    return $done({});
  }

  let obj;
  try {
    obj = JSON.parse(rawBody);
  } catch (_) {
    return $done({});
  }

  if (!obj || typeof obj !== "object") {
    return $done({});
  }

  const ARRAY_WIDGET_KEY_RE =
    /^(?:ad|ads|adv|adItems|adItemList|adInfoList|advert\w*|splash\w*|startPage\w*|welcomeAd\w*|float\w*|pendant\w*|suspension\w*|popup\w*|popWindow\w*|dialogAd\w*|bubble\w*|banner\w*|marketing\w*|myWallet\w*|waresList|wareList|liveList|liveInfoList|xbk\w*|directSeeding\w*|digitalHuman\w*|virtualPerson\w*|luckyBag\w*|activityList|ctmus\w*)$/i;

  const OBJECT_WIDGET_KEY_RE =
    /^(?:advert(?:Info|Data|Config)?|splash(?:Info|Data|Config)?|startPage(?:Info|Data)?|float(?:Window|Info|Ad|Data|Config|View)?|pendant(?:Info|Data|Config)?|suspension(?:Info|Data|Config)?|popup(?:Info|Data|Config)?|popWindow(?:Info|Data|Config)?|bubble(?:Info|Data|Config)?|myWallet(?:Info|Data)?|directSeeding(?:Info|Data)?|digitalHuman(?:Info|Data|Config)?|virtualPerson(?:Info|Data|Config)?|luckyBag(?:Info|Data|Config)?)$/i;

  const WIDGET_URL_OR_CODE_RE =
    /(?:xbk\.189\.cn|xbkvideo\.189\.cn|xbklive\.tv189\.com|wapmkt\.189\.cn|gzpic\.ctmus\.cn|appgoad[\w-]*\.189\.cn|\/query\/myWallet|\/query\/getWaresList|directSeeding|floatWindow|liveSuspension|digitalHuman|virtualPerson|luckyBag)/i;

  let modified = false;

  function isWidgetItem(item) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return false;
    const probeFields = [
      item.jumpUrl,
      item.linkUrl,
      item.url,
      item.targetUrl,
      item.actionUrl,
      item.h5Url,
      item.imgUrl,
      item.picUrl,
      item.videoUrl,
      item.code,
      item.moduleCode,
      item.floorCode,
      item.type,
      item.moduleType,
      item.showType,
      item.bizType
    ];
    for (let i = 0; i < probeFields.length; i++) {
      const v = probeFields[i];
      if (typeof v === "string" && WIDGET_URL_OR_CODE_RE.test(v)) {
        return true;
      }
    }
    return false;
  }

  function cleanNode(node, depth) {
    if (!node || typeof node !== "object" || depth > 6) return;

    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        if (isWidgetItem(node[i])) {
          node.splice(i, 1);
          modified = true;
        } else if (node[i] && typeof node[i] === "object") {
          cleanNode(node[i], depth + 1);
        }
      }
      return;
    }

    const keys = Object.keys(node);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const val = node[k];
      if (val == null) continue;

      if (Array.isArray(val)) {
        if (ARRAY_WIDGET_KEY_RE.test(k)) {
          if (val.length > 0) {
            node[k] = [];
            modified = true;
          }
        } else {
          cleanNode(val, depth + 1);
        }
      } else if (typeof val === "object") {
        if (OBJECT_WIDGET_KEY_RE.test(k)) {
          if (Object.keys(val).length > 0) {
            node[k] = {};
            modified = true;
          }
        } else {
          cleanNode(val, depth + 1);
        }
      }
    }
  }

  if (obj.responseData && typeof obj.responseData === "object") {
    cleanNode(obj.responseData, 0);
  } else {
    cleanNode(obj, 0);
  }

  if (!modified) {
    return $done({});
  }

  return $done({ body: JSON.stringify(obj) });
  } catch (_) {
    return $done({});
  }
})();
