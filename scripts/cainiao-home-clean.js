// 菜鸟裹裹首页净化脚本：仅清空下方 5 个营销图标的 items（保留上方蓝色底图与 4 个常用入口清晰显示，不触发客户端兜底）
if (!$response || !$response.body) {
  $done({});
} else {
  try {
    const obj = JSON.parse($response.body);
    const list = obj?.data?.data?.data?.operationList;
    if (Array.isArray(list)) {
      for (const item of list) {
        if (item?.type === "icons" && item?.bizData && Array.isArray(item.bizData.items)) {
          item.bizData.items = [];
        }
      }
      $done({ body: JSON.stringify(obj) });
    } else {
      $done({});
    }
  } catch (e) {
    $done({});
  }
}
