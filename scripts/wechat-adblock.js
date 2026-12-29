/**
 * 微信生态（公众号文章内嵌广告 & getappmsgext 软广剥离）零留白净化脚本
 * - request 阶段拦截 /mp/getappmsgad：0ms 本地返回官方标准无广告结构（避免空 {} 残留灰框占位）
 * - response 阶段清洗 /mp/getappmsgext：100% 保留阅读量(read_num)、点赞/在看(like_num)、赞赏头像与精选留言，精准剥离内嵌广告与带货字段
 */
(function () {
  "use strict";

  const EMPTY_AD_JSON = JSON.stringify({
    base_resp: { ret: 0, err_msg: "ok" },
    advertisement_num: 0,
    advertisement_info: [],
    ad_slot_list: []
  });

  // 1. Request 阶段：/mp/getappmsgad 0ms 本地直回标准空广告包（零外发请求）
  if (typeof $response === "undefined") {
    $done({
      response: {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store"
        },
        body: EMPTY_AD_JSON
      }
    });
    return;
  }

  // 2. Response 阶段：/mp/getappmsgext 清洗夹带的广告数组与带货跳转，完整保留阅读量/点赞/在看/赞赏
  const rawBody = $response && $response.body;
  if (!rawBody || typeof rawBody !== "string") {
    $done({});
    return;
  }

  try {
    const obj = JSON.parse(rawBody);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
      $done({});
      return;
    }

    let modified = false;

    if (obj.advertisement_num && obj.advertisement_num !== 0) {
      obj.advertisement_num = 0;
      modified = true;
    } else if (!Object.prototype.hasOwnProperty.call(obj, "advertisement_num")) {
      obj.advertisement_num = 0;
      modified = true;
    }

    if (!Array.isArray(obj.advertisement_info) || obj.advertisement_info.length > 0) {
      obj.advertisement_info = [];
      modified = true;
    }

    const adKeys = [
      "appid",
      "ad_info",
      "ad_slot_list",
      "cps_info",
      "cps_ad_list",
      "cps_product_info",
      "product_card_info",
      "sponsor_ad_info",
      "weapp_ad_info",
      "weapp_ad_list",
      "brand_ad_info",
      "promotion_info"
    ];

    for (let i = 0; i < adKeys.length; i++) {
      const k = adKeys[i];
      if (Object.prototype.hasOwnProperty.call(obj, k)) {
        delete obj[k];
        modified = true;
      }
    }

    if (!modified) {
      $done({});
      return;
    }

    $done({ body: JSON.stringify(obj) });
  } catch (_) {
    $done({});
  }
})();
