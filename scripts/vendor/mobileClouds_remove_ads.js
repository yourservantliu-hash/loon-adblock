/**
 * mobileClouds_remove_ads.js — 中国移动云盘开屏与模块广告净化（自托管加固版）
 */
(() => {
  "use strict";
  try {
    if (typeof $response === "undefined" || !$response || typeof $response.body !== "string" || !$response.body) {
      $done({});
      return;
    }
    const url = (typeof $request !== "undefined" && $request)
      ? String($request.url || ($request.headers && ($request.headers[":path"] || $request.headers[":Path"])) || "")
      : "";
    const obj = JSON.parse($response.body);
    if (!obj || typeof obj !== "object") {
      $done({});
      return;
    }
    let modified = false;
    const dropPos = new Set([
      "APP-启动页",
      "APP-我的-底部卡片",
      "APP-我的-悬浮窗",
      "APP-我的-文字链",
      "APP-我的-活动推广专区",
      "APP-相册上传界面-banner",
      "APP-首页-云朵中心卡片",
    ]);

    if (url.includes("ad.mcloud.139.com/advertapi/adv-filter/") || (!url && Array.isArray(obj.body))) {
      if (Array.isArray(obj.body)) {
        const next = obj.body.filter((it) => !dropPos.has(it?.adposname));
        if (next.length !== obj.body.length) {
          obj.body = next;
          modified = true;
        }
      }
    } else if (url.includes("jzts.cmpassport.com/personalized/getPushContent") || (!url && Array.isArray(obj.data))) {
      if (Array.isArray(obj.data)) {
        for (const item of obj.data) {
          if (Array.isArray(item?.actsList)) {
            for (const i of item.actsList) {
              if (!i || typeof i !== "object") continue;
              if (i.putStartTime) { i.putStartTime = "2090-12-31 00:00:00.0"; modified = true; }
              if (i.putEndTime) { i.putEndTime = "2090-12-31 23:59:59.0"; modified = true; }
              if (i.adUrl) { i.adUrl = ""; modified = true; }
            }
          }
        }
      }
    }

    $done(modified ? { body: JSON.stringify(obj) } : {});
  } catch (_) {
    $done({});
  }
})();
