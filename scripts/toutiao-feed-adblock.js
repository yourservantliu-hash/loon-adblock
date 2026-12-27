// 今日头条首页信息流精准去广告脚本（防闪退加固版）
// 仅在真正过滤掉广告卡片时才回写 body，其余情况 $done({}) 零拷贝直通，彻底避免 Cronet 内存抖动
(function () {
  "use strict";
  var body = $response && $response.body;
  if (!body || typeof body !== "string") {
    $done({});
    return;
  }
  try {
    var obj = JSON.parse(body);
    if (!obj || !Array.isArray(obj.data)) {
      $done({});
      return;
    }
    var beforeLen = obj.data.length;
    obj.data = obj.data.filter(function (item) {
      if (!item || typeof item !== "object") return true;
      if (typeof item.content === "string" && item.content.length > 2) {
        try {
          var c = JSON.parse(item.content);
          if (
            c &&
            (c.label === "广告" ||
              (c.raw_ad_data && typeof c.raw_ad_data === "object") ||
              c.ad_id ||
              c.is_ad === true ||
              (c.ad_info && typeof c.ad_info === "object"))
          ) {
            return false;
          }
        } catch (_) {}
      }
      if (item.assembleCell && typeof item.assembleCell === "object") {
        var s = JSON.stringify(item.assembleCell);
        if (s.indexOf('"label":"广告"') >= 0 || s.indexOf('"is_ad":true') >= 0) {
          return false;
        }
      }
      return true;
    });
    if (obj.data.length !== beforeLen) {
      $done({ body: JSON.stringify(obj) });
      return;
    }
  } catch (_) {}
  $done({});
})();
