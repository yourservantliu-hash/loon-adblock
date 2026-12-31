/**
 * Taobao_remove_ads.js — 淘宝开屏图片/视频与 PopLayer 弹窗净化（自托管加固版）
 * 修复上游缺陷：1) 联合 $request.url + obj.api 路由免疫 >2KB 长 URL 置空；2) 消除 default 分支双次 $done()；3) 兼容 /gw/ 与 /h5/ 并剥离 x-bin-length。
 */
(() => {
  "use strict";
  if (typeof $response === "undefined" || !$response || typeof $response.body !== "string" || !$response.body) {
    $done({});
    return;
  }
  const url = (typeof $request !== "undefined" && $request)
    ? String($request.url || ($request.headers && ($request.headers[":path"] || $request.headers[":Path"])) || "")
    : "";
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
  let modified = false;

  try {
    if (routeKey.includes("mtop.taobao.cloudvideo.video.query")) {
      if (obj.data && typeof obj.data === "object") {
        if (obj.data.duration) { obj.data.duration = "0"; modified = true; }
        if (Array.isArray(obj.data.resources) && obj.data.resources.length > 0) { obj.data.resources = []; modified = true; }
        if (Array.isArray(obj.data.caches) && obj.data.caches.length > 0) { obj.data.caches = []; modified = true; }
        if (obj.data.respTimeInMs) { obj.data.respTimeInMs = "3818332800000"; modified = true; }
      }
    } else if (routeKey.includes("mtop.taobao.wireless.home.splash.awesome.get") || obj?.data?.containers?.splash_home_base) {
      const sections = obj?.data?.containers?.splash_home_base?.base?.sections;
      if (Array.isArray(sections)) {
        for (const sec of sections) {
          const splashList = sec?.bizData?.["taobao-splash"]?.data;
          if (Array.isArray(splashList) && splashList.length > 0) {
            for (const item of splashList) {
              if (!item || typeof item !== "object") continue;
              item.waitTime = "0";
              item.times = "0";
              item.hotStart = "false";
              item.haveVoice = "false";
              item.hideTBLogo = "false";
              item.enable4G = "false";
              item.coldStart = "false";
              item.startTime = "3818332800000";
              item.endTime = "3818419199000";
              item.gmtStart = "2090-12-31 00:00:00";
              item.gmtEnd = "2090-12-31 23:59:59";
              item.gmtStartMs = "3818332800000";
              item.gmtEndMs = "3818419199000";
              if (item.imgUrl) item.imgUrl = "";
              if (item.videoUrl) item.videoUrl = "";
              modified = true;
            }
          }
        }
      }
    } else if (/poplayer\.template\.alibaba\.com/i.test(url) || (!url && ("mainRes" in obj || ("res" in obj && "enable" in obj)))) {
      if (Array.isArray(obj?.res?.images) && obj.res.images.length > 0) { obj.res.images = []; modified = true; }
      if (Array.isArray(obj?.res?.videos) && obj.res.videos.length > 0) { obj.res.videos = []; modified = true; }
      if (obj.enable) { obj.enable = false; modified = true; }
      if (Array.isArray(obj?.mainRes?.images) && obj.mainRes.images.length > 0) { obj.mainRes.images = []; modified = true; }
    }

    if (modified) {
      const outBody = JSON.stringify(obj);
      const rawHdrs = $response.headers && typeof $response.headers === "object" ? $response.headers : null;
      if (rawHdrs) {
        const cleanHeaders = {};
        for (const hk of Object.keys(rawHdrs)) {
          const lk = hk.toLowerCase();
          if (lk === "x-bin-length" || lk === "content-length" || lk === "content-md5" || lk === "x-content-md5") continue;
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
