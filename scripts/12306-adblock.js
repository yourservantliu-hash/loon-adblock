/*
 * 铁路 12306 去广告（开屏秒跳无"跳过"按钮 + 首页/支付推广净化）
 * 1) ad.12306.cn/ad/ser/getAdList (http-request, requires-body=true):
 *    对 placementNo === "0007" 返回无效 filePath + skipTime: 1 的伪开屏数据，
 *    绕过 12306 无广告时仍强行展示蓝底“跳过”倒计时的机制。
 * 2) mobile.12306.cn/otsmobile/app/mgs/mgw.htm (http-request):
 *    按 operation-type 拦截活动横幅、热门资讯、商品信息流、支付商业推广等，
 *    返回标准 200 空 JSON 防止客户端网关 SDK 因异常断连而后台重试。
 */
try {
  const headers = ($request && $request.headers) || {};
  const url = String(($request && $request.url) || headers[":path"] || headers[":Path"] || "");
  let headopt = "";
  for (const hk of Object.keys(headers)) {
    if (hk.toLowerCase() === "operation-type") {
      headopt = String(headers[hk] || "");
      break;
    }
  }
  const reqBodyStr = ($request && typeof $request.body === "string" && $request.body) || "";

  if (url.includes("/ad/ser/getAdList") || (!url && reqBodyStr.includes("placementNo"))) {
    let body = '{"code":"00","message":"无广告返回"}';
    try {
      const obj = JSON.parse(reqBodyStr || "{}");
      if (obj.placementNo === "0007") {
        body = JSON.stringify({
          code: "00",
          materialsList: [
            {
              billMaterialsId: "255",
              filePath: "h",
              creativeType: 1
            }
          ],
          advertParam: {
            skipTime: 1
          }
        });
      } else if (obj.placementNo === "G0054") {
        body = '{"code":"00","materialsList":[]}';
      }
    } catch (e) {}

    $done({
      response: {
        status: 200,
        headers: {
          "Content-Type": "application/json;charset=UTF-8",
          "Cache-Control": "no-store"
        },
        body: body
      }
    });
  } else if (url.includes("/otsmobile/app/mgs/mgw.htm") || (!url && headopt)) {
    const blockList = [
      "com.cars.otsmobile.integration.activityBanner",
      "com.cars.otsmobile.memberInfo.getMemberQa",
      "com.cars.otsmobile.newHomePageBussData",
      "com.cars.otsmobile.paySuccBuss.bussEntryShow"
    ];
    if (blockList.includes(headopt)) {
      $done({
        response: {
          status: 200,
          headers: {
            "Content-Type": "application/json;charset=UTF-8",
            "Cache-Control": "no-store"
          },
          body: "{}"
        }
      });
    } else {
      $done({});
    }
  } else {
    $done({});
  }
} catch (_) {
  $done({});
}
