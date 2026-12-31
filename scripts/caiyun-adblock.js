/**
 * caiyun-adblock.js — 彩云天气（ColorfulClouds）全场景去广告（横幅/弹窗/活动/底栏推广）与 SVIP 会员权益脚本
 * 覆盖域名：biz.cyapi.cn / starplucker.cyapi.cn / wrapper.cyapi.cn / api.caiyunapp.com / cdn-w.caiyunapp.com
 * 注意：绝不触碰 Apple WeatherKit 使用的实时气象预报接口（api.caiyunapp.com/v2.6/...），仅匹配 /v1/activity 等推广路径。
 */
(() => {
  "use strict";

  const url = (typeof $request !== "undefined" && $request)
    ? String($request.url || ($request.headers && ($request.headers[":path"] || $request.headers[":Path"])) || "")
    : "";
  const EXPIRES_2099 = 4070880000;

  function replyLocalJson(payloadObj) {
    $done({
      response: {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        },
        body: JSON.stringify(payloadObj),
      },
    });
  }

  // 请求阶段（0ms 本地秒回，省去外网 RTT 并彻底免疫 304 缓存）
  if (typeof $response === "undefined") {
    if (url.includes("/operation/homefeatures") || url.includes("/operation/banners") || url.includes("/operation/cards")) {
      replyLocalJson({ data: [] });
      return;
    }
    if (url.includes("/campaigns")) {
      replyLocalJson({ campaigns: [] });
      return;
    }
    if (url.includes("/notification/message_center")) {
      replyLocalJson({ messages: [] });
      return;
    }
    if (url.includes("/config/cypage")) {
      replyLocalJson({ popups: [], actions: [] });
      return;
    }
    $done({});
    return;
  }

  if (!$response || typeof $response.body !== "string" || !$response.body) {
    $done({});
    return;
  }

  try {
    let obj = JSON.parse($response.body);
    if (!obj || typeof obj !== "object") {
      $done({});
      return;
    }

    // 1. 运营横幅、功能推荐流、弹窗与消息中心（响应阶段双保险，含 >2KB 长 URL 置空结构兜底）
    if (url.includes("/operation/homefeatures") || url.includes("/operation/banners") || url.includes("/operation/cards")) {
      $done({ body: JSON.stringify({ data: [] }) });
      return;
    }
    if (url.includes("/campaigns") || (!url && Array.isArray(obj.campaigns))) {
      $done({ body: JSON.stringify({ campaigns: [] }) });
      return;
    }
    if (url.includes("/notification/message_center") || (!url && Array.isArray(obj.messages))) {
      $done({ body: JSON.stringify({ messages: [] }) });
      return;
    }
    if (url.includes("/config/cypage") || (!url && Array.isArray(obj.popups))) {
      $done({ body: JSON.stringify({ popups: [], actions: [] }) });
      return;
    }

    // 2. 首页与底栏活动横幅（wrapper.cyapi.cn / api.caiyunapp.com / cdn-w.caiyunapp.com 的 /v1/activity，含 >2KB URL 置空结构识别）
    if (url.includes("/v1/activity") || (!url && Array.isArray(obj.activities))) {
      if (
        /[?&]type_id=A03(?:&|$)/i.test(url) ||
        (!url && Array.isArray(obj.activities) && obj.activities.some((it) => it && typeof it === "object" && "feature" in it))
      ) {
        obj.interval = 2592000;
        if (url.includes("wrapper.cyapi.cn")) {
          obj.activities = [];
        } else if (Array.isArray(obj.activities)) {
          for (const item of obj.activities) {
            if (item && typeof item === "object" && "feature" in item) {
              item.feature = false;
            }
          }
        }
      } else {
        obj = { status: "ok", interval: 2592000, activities: [{ items: [] }] };
      }
      $done({ body: JSON.stringify(obj) });
      return;
    }

    // 3. 资讯流与原生功能入口过滤
    if (
      url.includes("/operation/feeds") ||
      (!url && Array.isArray(obj.data) && obj.data.some((e) => e && typeof e === "object" && "category_times_text" in e))
    ) {
      if (Array.isArray(obj.data)) {
        obj.data = obj.data.filter(
          (e) => e && typeof e.category_times_text === "string" && e.category_times_text.indexOf("人查看") !== -1
        );
      }
      $done({ body: JSON.stringify(obj) });
      return;
    }
    if (
      url.includes("/operation/features") ||
      (!url && Array.isArray(obj.data) && obj.data.some((e) => e && typeof e.url === "string" && e.url.indexOf("cy://") !== -1))
    ) {
      if (Array.isArray(obj.data)) {
        obj.data = obj.data.filter(
          (e) => e && typeof e.url === "string" && e.url.indexOf("cy://") !== -1 && !/vip|mall|shop|ad|game|loan/i.test(e.url)
        );
      }
      $done({ body: JSON.stringify(obj) });
      return;
    }

    // 4. 用户详情与 SVIP 会员免广告权益（biz.cyapi.cn，含 >2KB URL 置空结构识别）
    if (
      url.includes("/v2/user") ||
      (!url && obj.result && typeof obj.result === "object" && ("svip_expired_at" in obj.result || "vip_type" in obj.result || "wt" in obj.result))
    ) {
      if (obj.result && typeof obj.result === "object") {
        obj.result.is_vip = 1;
        obj.result.is_xy_vip = true;
        obj.result.svip_given = 730;
        obj.result.svip_expired_at = EXPIRES_2099;
        obj.result.vip_expired_at = EXPIRES_2099;
        obj.result.xy_svip_expire = EXPIRES_2099;
        obj.result.xy_vip_expire = EXPIRES_2099;
        obj.result.svip_take_effect = 1;
        obj.result.vip_take_effect = 1;
        obj.result.vip_type = "s";
        if (obj.result.wt && typeof obj.result.wt === "object") {
          obj.result.wt.svip_given = 730;
          obj.result.wt.svip_expired_at = EXPIRES_2099;
          obj.result.wt.vip_expired_at = EXPIRES_2099;
          if (obj.result.wt.vip && typeof obj.result.wt.vip === "object") {
            obj.result.wt.vip.expired_at = EXPIRES_2099;
            obj.result.wt.vip.enabled = true;
            obj.result.wt.vip.svip_expired_at = EXPIRES_2099;
          }
        }
      }
      $done({ body: JSON.stringify(obj) });
      return;
    }

    if (url.includes("user_detail") || (!url && obj.vip_info && typeof obj.vip_info === "object")) {
      if (obj.vip_info && typeof obj.vip_info === "object") {
        obj.vip_info.show_upcoming_renewal = false;
        for (const k of ["svip", "vip"]) {
          if (obj.vip_info[k] && typeof obj.vip_info[k] === "object") {
            obj.vip_info[k].expires_time = String(EXPIRES_2099);
            obj.vip_info[k].is_auto_renewal = true;
          }
        }
      }
      $done({ body: JSON.stringify(obj) });
      return;
    }

    if (url.includes("/v1/vip_info") || (!url && (obj.svip || obj.vip) && "show_upcoming_renewal" in obj)) {
      obj.show_upcoming_renewal = false;
      for (const k of ["svip", "vip"]) {
        if (obj[k] && typeof obj[k] === "object") {
          obj[k].expires_time = String(EXPIRES_2099);
          obj[k].is_auto_renewal = true;
        }
      }
      $done({ body: JSON.stringify(obj) });
      return;
    }
  } catch (_) {}

  $done({});
})();
