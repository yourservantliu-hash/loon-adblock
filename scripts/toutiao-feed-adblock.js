// 今日头条推荐流/视频流/文章评论区全维度精准去广告脚本（硬广 + 抖音商城带货软广 + 评论区贴片广告通杀版）
// 1. 识别推荐流 label="广告"/"推广"、is_ad、ad_id、字符串或对象型 raw_ad_data/ad_data/ad_info
// 2. 识别所有「查看详情 / 立即购买 / 去抢购 / 领券购买」按钮卡片、「xxx人买过 / 已买」带货标签及字节广告/电商图床（-ad-sign.byteimg.com / ecombdimg.com / ecombdapi.com）
// 3. 识别文章评论区（/tab_comments/）顶层推广挂载与混排广告楼层，同时严格保护真实读者评论文本不被误伤
// 4. 未命中广告时 $done({}) 零拷贝直通，兼顾彻底净流与超低内存开销
(function () {
  "use strict";

  var body = $response && $response.body;
  if (!body || typeof body !== "string") {
    $done({});
    return;
  }

  var reqUrl = ($request && $request.url) || "";
  var isCommentApi = /\/tab_comments\//i.test(reqUrl);

  var FAST_HINT_RE = /广告|推广|查看详情|立即购买|去抢购|领券购买|立即抢购|人买过|人已买|人已抢|byteimg|ecombd|ec_goods|echybrid|raw_ad|ad_id|is_ad|ad_data|ad_info|ad_label/;
  var AD_CDN_OR_SCHEME_RE = /-ad-sign\.byteimg\.com|ecombdimg\.com|ecombdapi\.com|sslocal:\/\/ec_|aweme:\/\/echybrid|ec_goods_detail|"is_ecom"\s*:\s*(?:true|1)|"label"\s*:\s*"(?:广告|推广)"|"is_ad"\s*:\s*(?:true|1)|"ad_id"\s*:\s*(?:"[1-9]\d*"|[1-9]\d*)|"raw_ad_data"\s*:\s*(?:\{|"\{)/i;
  var CTA_BUTTON_RE = /"\s*:\s*"(?:查看详情|立即购买|去抢购|领券购买|立即抢购)"/;
  var BUY_COUNT_RE = /"\s*:\s*"(?:\d[\d.,万wW+]*\s*人(?:买过|已买|已抢|付款)(?:\s*广告)?)"/;
  var INCENTIVE_WIDGET_RE = /发文赚现金|IncentiveAnchor|sslocal:\/\/compact_send_thread/i;
  var PROTECTED_PROSE_KEYS = {
    data: 1,
    feed_data: 1,
    stick_comments: 1,
    title: 1,
    abstract: 1,
    content: 1,
    rich_content: 1,
    text: 1,
    description: 1,
    comment_list: 1,
    reply_list: 1,
    user_info: 1,
    media_info: 1
  };

  function stripIncentiveSubWidgets(node) {
    if (!node || typeof node !== "object") return false;
    var removed = false;
    for (var k in node) {
      if (!Object.prototype.hasOwnProperty.call(node, k)) continue;
      if (PROTECTED_PROSE_KEYS[k]) continue;
      var val = node[k];
      if (!val || typeof val !== "object") continue;
      var serialized = "";
      try {
        serialized = JSON.stringify(val);
      } catch (_) {}
      if (!serialized || !INCENTIVE_WIDGET_RE.test(serialized)) continue;
      if (Array.isArray(val)) {
        var nextArr = val.filter(function (el) {
          if (!el || typeof el !== "object") return true;
          try {
            return !INCENTIVE_WIDGET_RE.test(JSON.stringify(el));
          } catch (_) {
            return true;
          }
        });
        if (nextArr.length !== val.length) {
          node[k] = nextArr;
          removed = true;
        }
      } else {
        if (!stripIncentiveSubWidgets(val)) {
          delete node[k];
        }
        removed = true;
      }
    }
    return removed;
  }

  function hasNonEmptyAdPayload(val) {
    if (!val) return false;
    if (typeof val === "object") {
      if (Array.isArray(val)) return val.length > 0;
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

  function isAdJsonString(str, skipButtonTextMatch) {
    if (!str || typeof str !== "string" || !FAST_HINT_RE.test(str)) return false;
    if (AD_CDN_OR_SCHEME_RE.test(str)) return true;
    if (!skipButtonTextMatch) {
      if (CTA_BUTTON_RE.test(str)) return true;
      if (BUY_COUNT_RE.test(str)) return true;
    }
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
      hasNonEmptyAdPayload(c.ad) ||
      hasNonEmptyAdPayload(c.raw_ad_data) ||
      hasNonEmptyAdPayload(c.ad_data) ||
      hasNonEmptyAdPayload(c.ad_info) ||
      hasNonEmptyAdPayload(c.ad_button) ||
      hasNonEmptyAdPayload(c.comment_ad) ||
      hasNonEmptyAdPayload(c.ecom_card) ||
      hasNonEmptyAdPayload(c.goods_info) ||
      hasNonEmptyAdPayload(c.commodity)
    ) {
      return true;
    }
    if (typeof c.tag === "string" && /^ad(?:_|$)/i.test(c.tag)) return true;
    if (!c.user_info && !c.media_info && !c.source && typeof c.schema === "string" && /^sslocal:\/\/compact_send_thread/i.test(c.schema)) {
      return true;
    }
    return false;
  }

  function cleanItemIncentiveBar(item) {
    if (!item || typeof item !== "object") return false;
    var hit = false;
    if (typeof item.content === "string" && item.content.length > 2 && INCENTIVE_WIDGET_RE.test(item.content)) {
      try {
        var cObj = JSON.parse(item.content);
        if (stripIncentiveSubWidgets(cObj)) {
          item.content = JSON.stringify(cObj);
          hit = true;
        }
      } catch (_) {}
    }
    if (stripIncentiveSubWidgets(item)) hit = true;
    return hit;
  }

  function isAdCommentItem(item) {
    if (!item || typeof item !== "object") return false;
    if (isAdContentObj(item)) return true;
    if (item.comment && typeof item.comment === "object" && isAdContentObj(item.comment)) {
      return true;
    }
    // 评论区：剥离真实用户评论正文 text / reply_list 后检测是否存在广告/商城图床或带货协议，防止误删读者自己打了“查看详情”四字的正常评论
    var clone = {};
    for (var k in item) {
      if (!Object.prototype.hasOwnProperty.call(item, k)) continue;
      if (k === "comment" && item.comment && typeof item.comment === "object") {
        var cClone = {};
        for (var ck in item.comment) {
          if (ck !== "text" && ck !== "content" && ck !== "reply_list" && Object.prototype.hasOwnProperty.call(item.comment, ck)) {
            cClone[ck] = item.comment[ck];
          }
        }
        clone.comment = cClone;
      } else {
        clone[k] = item[k];
      }
    }
    var s = JSON.stringify(clone);
    if (isAdJsonString(s, false)) return true;
    if (s.indexOf('\\"') >= 0 && FAST_HINT_RE.test(s)) {
      var unescaped = s.replace(/\\"/g, '"');
      if (isAdJsonString(unescaped, false)) return true;
    }
    return false;
  }

  function isAdFeedItem(item) {
    if (!item || typeof item !== "object") return false;
    if (isCommentApi) return isAdCommentItem(item);
    if (isAdContentObj(item)) return true;

    if (typeof item.content === "string" && item.content.length > 2) {
      if (isAdJsonString(item.content, false)) return true;
      if (FAST_HINT_RE.test(item.content) || INCENTIVE_WIDGET_RE.test(item.content)) {
        try {
          if (isAdContentObj(JSON.parse(item.content))) return true;
        } catch (_) {}
      }
    }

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
      if (isAdJsonString(outerStr, false)) return true;
      if (outerStr.indexOf('\\"') >= 0 && FAST_HINT_RE.test(outerStr)) {
        var unescaped = outerStr.replace(/\\"/g, '"');
        if (isAdJsonString(unescaped, false)) return true;
      }
    }

    return false;
  }

  function stripTopLevelAdKeys(target) {
    if (!target || typeof target !== "object") return false;
    var adKeys = ["ad", "ad_data", "ad_info", "raw_ad_data", "comment_ad", "stick_ad", "top_ad", "bottom_ad", "banner", "banners", "ecom_card", "goods_info", "goods_list", "commodity", "ugc_bubble", "incentive_bar", "publisher_bar"];
    var hit = false;
    for (var i = 0; i < adKeys.length; i++) {
      var key = adKeys[i];
      if (Object.prototype.hasOwnProperty.call(target, key) && hasNonEmptyAdPayload(target[key])) {
        if (Array.isArray(target[key])) {
          target[key] = [];
        } else {
          delete target[key];
        }
        hit = true;
      }
    }
    return hit;
  }

  try {
    var hasBodyIncentive = INCENTIVE_WIDGET_RE.test(body);
    var obj = JSON.parse(body);
    if (!obj || typeof obj !== "object") {
      $done({});
      return;
    }

    var changed = false;

    if (stripTopLevelAdKeys(obj)) changed = true;
    if (obj.extra && typeof obj.extra === "object" && stripTopLevelAdKeys(obj.extra)) changed = true;
    if (hasBodyIncentive && stripIncentiveSubWidgets(obj)) changed = true;

    if (Array.isArray(obj.data)) {
      var beforeLen = obj.data.length;
      obj.data = obj.data.filter(function (item) {
        return !isAdFeedItem(item);
      });
      if (obj.data.length !== beforeLen) {
        changed = true;
        if (isCommentApi && typeof obj.total_number === "number" && obj.total_number >= beforeLen - obj.data.length) {
          // 保持评论列表长度自然过渡，不改真实总评论数
        }
      }
      if (hasBodyIncentive) {
        for (var di = 0; di < obj.data.length; di++) {
          if (cleanItemIncentiveBar(obj.data[di])) changed = true;
        }
      }
    }

    if (Array.isArray(obj.stick_comments)) {
      var beforeStick = obj.stick_comments.length;
      obj.stick_comments = obj.stick_comments.filter(function (item) {
        return !isAdCommentItem(item);
      });
      if (obj.stick_comments.length !== beforeStick) changed = true;
    }

    if (Array.isArray(obj.feed_data)) {
      var beforeFeed = obj.feed_data.length;
      obj.feed_data = obj.feed_data.filter(function (item) {
        return !isAdFeedItem(item);
      });
      if (obj.feed_data.length !== beforeFeed) changed = true;
      if (hasBodyIncentive) {
        for (var fi = 0; fi < obj.feed_data.length; fi++) {
          if (cleanItemIncentiveBar(obj.feed_data[fi])) changed = true;
        }
      }
    }

    if (changed) {
      $done({ body: JSON.stringify(obj) });
      return;
    }
  } catch (_) {}

  $done({});
})();
