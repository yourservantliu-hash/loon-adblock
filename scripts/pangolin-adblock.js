/*
 * 穿山甲（Pangolin / CSJ / GroMore）与字节跳动联盟广告网关（ads*-normal*.zijieapi.com）0ms 本地标准“无广告”回包脚本
 *
 * 解决痛点：
 * 1) Chromium Cronet / TTNet 在 iOS 上不读取 kCFNetworkProxiesExceptionsList（skip-proxy），所有请求固定发送
 *    HTTP Proxy CONNECT 至 127.0.0.1:7222。若在 [Rule] 层直接 REJECT / REJECT-NO-DROP，Loon 会在未返回
 *    HTTP 200 Connection Established 前直接发送 0 字节 TCP RST，导致 Cronet 误判为本地 HTTP 代理通道故障
 *    （ERR_TUNNEL_CONNECTION_FAILED / ERR_EMPTY_RESPONSE），单次广告请求瞬间触发 12~14 次 205ms 双连接并发重试风暴，
 *    并唤醒 TTNet 弱网探测每 5 秒狂刷 www.bytedance.com。
 * 2) 接入 MITM + 请求阶段 0ms 本地回包后：
 *    - 对非证书钉扎客户端（今日头条、汽水音乐及所有嵌入穿山甲/GroMore SDK 的第三方 App）：
 *      直接返回穿山甲官方 BUErrorCodeNOAD (status_code: 20001, "无广告") 标准空创意报文，或 max_age=86400（24小时缓存）的
 *      空广告位配置报文，让广告 SDK 判定为“服务端正常无广告填充”而彻底死心，0 重试、0 报错、0 外网连接；
 *    - 对启用 Aweme SPKI 硬件级证书钉扎的客户端（如红果短剧）：
 *      CONNECT 隧道正常返回 200 Connection Established（Cronet 判定本地代理健康，12~14 次 205ms 代理重试风暴瞬间清零），
 *      随后在 TLS 握手阶段 0ms 触发不可重试证书错误（IsCertificateError）立即终止；
 *    - 配合 [Host] 层 127.0.0.1 兜底映射，即使未开启 MITM（如 NoCA 分享版）亦 100% 闭环拒绝连接，绝不漏放任何广告。
 */
(function () {
  "use strict";

  var NO_AD_BODY =
    '{"status_code":20001,"reason":0,"desc":"无广告","code":20001,"message":"no ad","cypher":0,"creatives":[],"ads":[],"data":{}}';

  var SETTINGS_EMPTY_BODY =
    '{"status_code":20000,"code":200,"cypher":0,"message":"success","max_age":86400,"etag":"0","ad_slot_conf_list":[],"app_log_url":"","data":{}}';

  var LOG_OK_BODY =
    '{"magic_tag":"ss_app_log","status_code":20000,"code":0,"err_no":0,"cypher":0,"message":"success","server_time":' +
    Math.floor(Date.now() / 1000) +
    ',"data":{}}';

  try {
    var hdrs = ($request && $request.headers) || {};
    var url = String(($request && $request.url) || hdrs[":path"] || hdrs[":Path"] || "");
    var hostHdr = "";
    for (var hk in hdrs) {
      if (Object.prototype.hasOwnProperty.call(hdrs, hk) && hk.toLowerCase() === "host") {
        hostHdr = String(hdrs[hk] || "");
        break;
      }
    }
    var probeTarget = url || hostHdr;
    var body = NO_AD_BODY;

    if (/\/(?:settings|get_config|mediation\/config|app_config)(?:\/|\?|$)/i.test(url)) {
      body = SETTINGS_EMPTY_BODY;
    } else if (
      /(?:ctobsnssdk\.com|miaozhen\.com|ctrmi\.cn|ctrmi\.com)(?::\d+)?(?:\/|$)|(?:^https?:\/\/|^)log-api\.|\/(?:stats|batch|log|applog|monitor|app_log|device_register|log_settings)(?:\/|\?|$)/i.test(
        probeTarget
      )
    ) {
      body = LOG_OK_BODY;
    }

    $done({
      response: {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store"
        },
        body: body
      }
    });
  } catch (_) {
    $done({
      response: {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8"
        },
        body: NO_AD_BODY
      }
    });
  }
})();
