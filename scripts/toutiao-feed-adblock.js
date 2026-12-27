// 今日头条推荐流/视频流全维度精准去广告脚本（硬广 + 抖音商城带货软广 + Lynx/AssembleCell 通杀版）
// 1. 识别 label="广告"/"推广"、is_ad、ad_id、字符串或对象型 raw_ad_data/ad_data/ad_info
// 2. 识别所有「查看详情 / 立即购买 / 去抢购 / 领券购买」按钮卡片、「xxx人买过 / 已买」带货标签及字节广告/电商图床（-ad-sign.byteimg.com / ecombdimg.com / ecombdapi.com）
// 3. 未命中广告时 $done({}) 零拷贝直通，兼顾彻底净流与超低内存开销
(function () {
  "use strict";

  var body = $response && $response.body;
  if (!body || typeof body !== "string") {
    $done({});
    return;
  }

  var FAST_HINT_RE = /广告|推广|查看详情|立即购买|去抢购|领券购买|立即抢购|人买过|人已买|人已抢|byteimg|ecombd|ec_goods|echybrid|raw_ad|ad_id|is_ad|ad_data|ad_info|ad_label/;
  var AD_CDN_OR_SCHEME_RE = /-ad-sign\.byteimg\.com|ecombdimg\.com|ecombdapi\.com|sslocal:\/\/ec_|aweme:\/\/echybrid|ec_goods_detail|"is_ecom"\s*:\s*(?:true|1)|"label"\s*:\s*"(?:广告|推广)"|"is_ad"\s*:\s*(?:true|1)|"ad_id"\s*:\s*(?:"[1-9]\d*"|[1-9]\d*)|"raw_ad_data"\s*:\s*(?:\{|"\{)/i;
  var CTA_BUTTON_RE = /"\s*:\s*"(?:查看详情|立即购买|去抢购|领券购买|立即抢购)"/;
  var BUY_COUNT_RE = /"\s*:\s*"(?:\d[\d.,万wW+]*\s*人(?:买过|已买|已抢|付款)(?:\s*广告)?)"/;

  function hasNonEmptyAdPayload(val) {
    if (!val) return false;
    if (typeof val === "object") {
      for (var k in val) {
        if (Object.prototype.hasOwnProperty.call(val, k)) return true;
      }
      return false;
    }
    if (typeof val === "string") {
      var trimmed = val.trim();
      return trimmed.length > 2 && trimmed !== "{}" && trimmed !== "null" && trimmed !== "[]";
    }
    return false;
  }

  function isAdJsonString(str) {
    if (!str || typeof str !== "string" || !FAST_HINT_RE.test(str)) return false;
    if (AD_CDN_OR_SCHEME_RE.test(str)) return true;
    if (CTA_BUTTON_RE.test(str)) return true;
    if (BUY_COUNT_RE.test(str)) return true;
    return false;
  }

  function isAdContentObj(c) {
    if (!c || typeof c !== "object") return false;
    if (
      c.label === "广告" ||
      c.label === "推广" ||
      c.is_ad === true ||
      c.is_ad === 1 ||
      c.has_m3u8_ad === true ||
      c.has_mp4_ad === true ||
      Boolean(c.ad_id) ||
      Boolean(c.ad_label) ||
      hasNonEmptyAdPayload(c.raw_ad_data) ||
      hasNonEmptyAdPayload(c.ad_data) ||
      hasNonEmptyAdPayload(c.ad_info) ||
      hasNonEmptyAdPayload(c.ad_button) ||
      hasNonEmptyAdPayload(c.ecom_card) ||
      hasNonEmptyAdPayload(c.goods_info) ||
      hasNonEmptyAdPayload(c.commodity)
    ) {
      return true;
    }
    if (typeof c.tag === "string" && /^ad(?:_|$)/i.test(c.tag)) return true;
    return false;
  }

  function isAdFeedItem(item) {
    if (!item || typeof item !== "object") return false;
    if (isAdContentObj(item)) return true;

    if (typeof item.content === "string" && item.content.length > 2) {
      if (isAdJsonString(item.content)) return true;
      if (FAST_HINT_RE.test(item.content)) {
        try {
          if (isAdContentObj(JSON.parse(item.content))) return true;
        } catch (_) {}
      }
    }

    // 检查外层 assembleCell / raw_data / cell_data / 其他新式卡片容器（剔除已经检查过的 item.content 避免重复序列化大字符串）
    var shallow = {};
    var hasOuter = false;
    for (var k in item) {
      if (k !== "content" && Object.prototype.hasOwnProperty.call(item, k)) {
        shallow[k] = item[k];
        hasOuter = true;
      }
    }
    if (hasOuter) {
      var outerStr = JSON.stringify(shallow);
      if (isAdJsonString(outerStr)) return true;
      // 若 outer 含有转义内嵌 JSON（如 raw_data 字符串），反转义引号后再做一次按钮与“人买过”匹配
      if (outerStr.indexOf('\\"') >= 0 && FAST_HINT_RE.test(outerStr)) {
        var unescaped = outerStr.replace(/\\"/g, '"');
        if (AD_CDN_OR_SCHEME_RE.test(unescaped) || CTA_BUTTON_RE.test(unescaped) || BUY_COUNT_RE.test(unescaped)) {
          return true;
        }
      }
    }

    return false;
  }

  try {
    var obj = JSON.parse(body);
    if (!obj || typeof obj !== "object") {
      $done({});
      return;
    }

    var changed = false;
    if (Array.isArray(obj.data)) {
      var beforeLen = obj.data.length;
      obj.data = obj.data.filter(function (item) {
        return !isAdFeedItem(item);
      });
      if (obj.data.length !== beforeLen) changed = true;
    }

    // 部分频道/视频流使用 sub_data 或 feed_data
    if (Array.isArray(obj.feed_data)) {
      var beforeFeed = obj.feed_data.length;
      obj.feed_data = obj.feed_data.filter(function (item) {
        return !isAdFeedItem(item);
      });
      if (obj.feed_data.length !== beforeFeed) changed = true;
    }

    if (changed) {
      $done({ body: JSON.stringify(obj) });
      return;
    }
  } catch (_) {}

  $done({});
})();
