// 今日头条首页信息流精准去广告脚本
// 过滤 /api/news/feed/ 响应中带 label="广告"、非空 raw_ad_data 或 ad_id 的广告卡片
let body = $response.body;
if (body) {
  try {
    let obj = JSON.parse(body);
    if (Array.isArray(obj.data)) {
      obj.data = obj.data.filter((item) => {
        if (!item) return true;
        if (typeof item.content === "string") {
          try {
            const c = JSON.parse(item.content);
            if (
              c.label === "广告" ||
              (c.raw_ad_data && typeof c.raw_ad_data === "object") ||
              c.ad_id ||
              c.is_ad === true ||
              (c.ad_info && typeof c.ad_info === "object")
            ) {
              return false;
            }
          } catch (_) {}
        }
        if (item.assembleCell && typeof item.assembleCell === "object") {
          const s = JSON.stringify(item.assembleCell);
          if (s.includes('"label":"广告"') || s.includes('"is_ad":true')) {
            return false;
          }
        }
        return true;
      });
      body = JSON.stringify(obj);
    }
  } catch (_) {}
}
$done({ body });
