// 菜鸟裹裹首页净化脚本：隐藏顶部 4 个图标（取包裹/寄包裹/同城闪送/积分商城）和下方 5 个营销图标（裹酱积分/万人团/欢乐赢红包等）
// 保留核心查包裹、运输中、近日签收列表不受影响
if (!$response || !$response.body) {
  $done({});
} else {
  try {
    const obj = JSON.parse($response.body);
    const list = obj?.data?.data?.data?.operationList;
    if (Array.isArray(list)) {
      obj.data.data.data.operationList = list.filter((item) => {
        if (!item) return true;
        if (item.type === "icons") return false;
        const s = JSON.stringify(item);
        if (
          s.includes("取包裹") ||
          s.includes("寄包裹") ||
          s.includes("同城闪送") ||
          s.includes("裹酱积分") ||
          s.includes("万人团") ||
          s.includes("欢乐赢红包")
        ) {
          return false;
        }
        return true;
      });
      $done({ body: JSON.stringify(obj) });
    } else {
      $done({});
    }
  } catch (e) {
    $done({});
  }
}
