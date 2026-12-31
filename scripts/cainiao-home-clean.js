/**
 * cainiao-home-clean.js — 菜鸟裹裹全场景去广告、开屏主动禁播（消除 3s 空白倒计时）与首页图标精简引擎
 * 统一接管所有 *-mtop.cainiao.com / cn-acs.m.cainiao.com / guide-acs.m.taobao.com 相关响应：
 *   1. nbnetflow.ads (mshow / show / batch.show)：
 *      - 对开屏坑位 553 主动注入官方 forbidSplashAdInfo.forbid="true"（而非返回空字典导致 3s 空白倒计时兜底）；
 *      - 对竞价控制坑位 1789 / 1802 / 2643 下发 biddingSwitch="false"、isForbid="true"、clientBiddingEnabled="false"；
 *      - 完整保留设置页（pitId 1329 / materialId 39017）与取件身份码，精准剥离弹窗、横幅与营销资源位。
 *   2. e2e.engine.page.fetch / bff.engine.home.main：
 *      - 保持用户定制首页布局：仅清空下方 5 个营销图标 items=[]（保留上方蓝底与 4 个核心入口，零兜底闪烁），剥离气泡与新人横幅；
 *      - 清空首页 modalList 弹窗、搜索框推广词，净化“我的”页面热门活动/横幅/会员气泡/绿色回收卡片。
 *   3. 寄件页、取件页、消息中心与订单详情页推广净化（完整融合替代旧版外部 cainiao.js，消除多规则冲突）。
 */
(() => {
  "use strict";

  const BLACKLIST_PITS = new Set([
    "10", "52", "177", "205", "328", "366", "369", "469", "481", "498",
    "600", "615", "616", "618", "629", "690", "727", "793", "894", "899", "954",
    "958", "1018", "1028", "1137", "1140", "1149", "1162", "1223", "1235", "1273", "1275",
    "1308", "1316", "1332", "1340", "1354", "1371", "1372", "1391", "1399", "1410",
    "1428", "1431", "1471", "1498", "1524", "1525", "1555", "1562", "1638",
    "1788", "1827", "1852", "1856", "1893", "1910", "1933", "1938", "2008",
    "2069", "2090", "2114", "2115", "2117", "2121", "2125", "2163", "2166",
    "2189", "2190", "2241", "2253", "2260", "2279", "2288", "2351", "2364",
    "2373", "2415", "2461", "2466", "2467", "2468", "2485", "2491", "2506",
    "2575", "2621", "2656", "2660", "2714", "2719", "2721", "2740", "2741",
    "2748", "2756", "2781", "2787", "2788", "2794", "2823", "2832", "2833",
  ]);

  // 已知核心功能菜单坑位（1329 我的/设置页列表 materialId=39017、1287 设置页子项、2834 功能提示）：100% 保护；
  // 已知广告黑名单坑位请求阶段 0ms 本地秒空；未知新增坑位放行至响应阶段，按广告物料特征识别过滤、非广告功能配置默认安全透传。
  const WHITELIST_FUNC_PITS = new Set(["1329", "1287", "2834"]);
  const UID_STORE_KEY = "tianshu.cainiao.uids.v1";

  function captureSelfUidLocally() {
    try {
      if (typeof $request === "undefined" || !$request || !$request.headers || typeof $persistentStore === "undefined") return;
      const hdrs = $request.headers;
      let uid = "";
      let cookieStr = "";
      for (const hk of Object.keys(hdrs)) {
        const lk = hk.toLowerCase();
        if (lk === "x-uid" && hdrs[hk]) {
          uid = String(hdrs[hk]).trim();
          break;
        }
        if (lk === "cookie" && hdrs[hk]) {
          cookieStr = String(hdrs[hk]);
        }
      }
      if (!uid && cookieStr) {
        const m = cookieStr.match(/(?:^|;\s*)(?:munb|unb)=(\d{5,22})(?:;|$)/);
        if (m && m[1]) uid = m[1];
      }
      if (!/^\d{5,22}$/.test(uid)) return;
      let list = [];
      const raw = $persistentStore.read(UID_STORE_KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) list = parsed.filter((x) => typeof x === "string" && /^\d{5,22}$/.test(x));
        } catch (_) {}
      }
      if (!list.includes(uid)) {
        list.push(uid);
        if (list.length > 3) list = list.slice(-3);
        $persistentStore.write(JSON.stringify(list), UID_STORE_KEY);
      }
    } catch (_) {}
  }

  captureSelfUidLocally();

  const reqHeaders =
    typeof $request !== "undefined" && $request && $request.headers && typeof $request.headers === "object"
      ? $request.headers
      : {};
  const url = (typeof $request !== "undefined" && $request)
    ? String($request.url || reqHeaders[":path"] || reqHeaders[":Path"] || "")
    : "";

  function getReqHeaderCI(targetLower) {
    for (const hk of Object.keys(reqHeaders)) {
      if (hk.toLowerCase() === targetLower && reqHeaders[hk] != null) {
        return String(reqHeaders[hk]).trim();
      }
    }
    return "";
  }

  function makeForbidSplashItem(pitKey) {
    return {
      id: "69791",
      pitId: String(pitKey || "553"),
      materialContentMapper: {
        forbidSplashAdInfo: {
          reason: null,
          forbid: "true",
          class: "com.cainiao.adx.api.domain.response.ForbidSplashAdInfo",
        },
      },
    };
  }

  function makeBiddingOffSlots() {
    return {
      "1789": [{ pitId: "1789", materialContentMapper: { biddingSwitch: "false" } }],
      "1802": [{ pitId: "1802", materialContentMapper: { isForbid: "true" } }],
      "2643": [{ pitId: "2643", materialContentMapper: { clientBiddingEnabled: "false" } }],
    };
  }

  function makeSplashAndBiddingControlMap() {
    return Object.assign(
      {
        "553": [makeForbidSplashItem("553")],
        "555": [makeForbidSplashItem("555")],
      },
      makeBiddingOffSlots()
    );
  }

  const DIRECT_MOCK_EMPTY_RE =
    /\/(?:gw|h5)\/(?:mtop\.com\.cainiao\.(?:cnactivitycenter|cncreditmarket|longquan\.place\.getpageresourcecontent)|mtop\.cnactivitycenter\.feedsactivity\.queryexpandprogress|mtop\.cainiao\.(?:guoguouser\.live\.activity\.trigger|nbmensa\.research\.researchservice\.(?:acquire|event|close)|nbopen\.miniapp\.recommend\.cpc|nbpresentation\.tabbar\.marketing\.get|app\.home\.tabbar\.marketing\.get|nbpushcenter\.package\.homepage\.pop|tdbuyer\.(?:user\.vip88\.guide\.material\.get|agent\.activity\.title\.config)|school\.homedelivery\.app\.home\.entry\.bubble))/i;

  // 请求阶段（0ms 本地短路 + 完整 MTOP x-retcode: SUCCESS 协议头 + 无 x-bin-length 长度冲突）：
  // 兼容 >2KB 超长 CAID URL 导致 Loon $request.url === "" 的场景（直接从 nbnetflow-scene / nbnetflow-pit 请求头识别 mshow / show）
  if (typeof $response === "undefined") {
    const hdrSceneRaw = getReqHeaderCI("nbnetflow-scene");
    let reqScene = hdrSceneRaw ? hdrSceneRaw.split("#")[0] : "";
    if (!reqScene && url.includes("data=")) {
      try {
        const ms = url.match(/[?&]data=([^&]+)/);
        if (ms && ms[1]) {
          const parsedData = JSON.parse(decodeURIComponent(ms[1]));
          if (parsedData && parsedData.scene != null) reqScene = String(parsedData.scene).trim();
        }
      } catch (_) {}
    }
    if (!reqScene && typeof $request !== "undefined" && $request && typeof $request.body === "string" && $request.body) {
      try {
        const mb = $request.body.match(/(?:^|&)data=([^&]+)/);
        const rawBodyJson = mb && mb[1] ? decodeURIComponent(mb[1].replace(/\+/g, "%20")) : $request.body.trim();
        if (rawBodyJson.startsWith("{")) {
          const parsedBody = JSON.parse(rawBodyJson);
          if (parsedBody && parsedBody.scene != null) reqScene = String(parsedBody.scene).trim();
        }
      } catch (_) {}
    }

    const isMshowReq =
      /\/(?:gw|h5)\/mtop\.cainiao\.guoguo\.nbnetflow\.ads\.mshow/i.test(url) ||
      (!url && Boolean(reqScene) && !getReqHeaderCI("nbnetflow-pit"));
    const apiMatch = url.match(/\/(?:gw|h5)\/(mtop\.[a-z0-9._]+)\//i);
    const apiName =
      apiMatch && apiMatch[1]
        ? apiMatch[1]
        : isMshowReq
          ? "mtop.cainiao.guoguo.nbnetflow.ads.mshow.cn"
          : "mtop.cainiao.guoguo.nbnetflow.ads.show.cn";

    function replyMtopData(dataObj) {
      $done({
        response: {
          status: 200,
          headers: {
            "Content-Type": "application/json;charset=UTF-8",
            "Cache-Control": "no-cache",
            "x-retcode": "SUCCESS",
          },
          body: JSON.stringify({
            api: apiName,
            data: dataObj,
            ret: ["SUCCESS::调用成功"],
            v: "1.0",
          }),
        },
      });
    }

    function replyMockResult(resultArr) {
      replyMtopData({ result: resultArr });
    }

    // 0. nbnetflow.ads.mshow（ORIGINAL 大众版 + CAMPUS 校园版全覆盖）：
    // - scene=50（开屏 S2S 竞价总入口）与 scene=52（ORIGINAL 大众版 guoguo_home 首页/启动聚合广告场景）：0ms 本地主动下发 553+555 纯净 ForbidSplashAdInfo(forbid="true")，同时下发 1789/1802/2643 关闭客户端五家 RTB 竞价 SDK！
    // - 其余纯数字广告场景（如 44 / 88888907 / 88888909 / 88888916 / 88888918）：0ms 本地秒回竞价关闭槽位；非数字功能场景（如 "my_home" 我的/设置页 1329/1287）原样放行至响应层精细保留！
    if (isMshowReq) {
      if (reqScene === "50" || reqScene === "52") {
        replyMtopData(makeSplashAndBiddingControlMap());
        return;
      }
      if (reqScene && /^\d+$/.test(reqScene) && !WHITELIST_FUNC_PITS.has(reqScene)) {
        replyMtopData(makeBiddingOffSlots());
        return;
      }
      $done({});
      return;
    }

    // 1. 独立广告索引、飞猪/穿山甲兜底、淘客 CPS 浮层、搜索热词推广、曝光回执与纯营销弹窗接口：0ms 返回带 x-retcode: SUCCESS 的标准 MTOP 空成功包
    if (/\/(?:gw|h5)\/mtop\.cainiao\.guoguo\.nbnetflow\.ads\.index(?:\.cn)?(?:\/|\?|$)/i.test(url)) {
      replyMockResult([]);
      return;
    }
    if (/\/(?:gw|h5)\/mtop\.cainiao\.adx\.flyad\.getad(?:\.cn)?(?:\/|\?|$)/i.test(url)) {
      replyMtopData({ result: { flyAdList: [] } });
      return;
    }
    if (/\/(?:gw|h5)\/mtop\.cainiao\.nbcps\.presentation\.fetch(?:\.cn)?(?:\/|\?|$)/i.test(url)) {
      replyMtopData({ component: { properties: { visible: "false" }, type: "nbcps" } });
      return;
    }
    if (/\/(?:gw|h5)\/mtop\.cainiao\.adkeyword\.get(?:\.cn)?(?:\/|\?|$)/i.test(url)) {
      replyMtopData({ result: { adHotKeywords: [] } });
      return;
    }
    if (
      /\/(?:gw|h5)\/mtop\.cainiao\.(?:guoguo\.(?:nbnetflow\.|tdwxgateway\.)?ads\.(?:expose\.m?reply|click\.reply|close\.reply)|global\.cngcf\.ads\.expose\.mreply)(?:\.cn)?(?:\/|\?|$)/i.test(
        url
      )
    ) {
      replyMtopData({ result: true });
      return;
    }
    if (DIRECT_MOCK_EMPTY_RE.test(url)) {
      replyMtopData({});
      return;
    }

    // 2. nbnetflow.ads.show（含 .login / .cn）：解析坑位 ID
    const hdrs = reqHeaders;
    let reqPit = "";
    let isMultiPit = false;

    function extractPitFromJson(rawJson) {
      if (!rawJson) return "";
      const parsed = typeof rawJson === "string" ? JSON.parse(rawJson) : rawJson;
      if (!parsed || typeof parsed !== "object") return "";
      if (parsed.pits != null || parsed.pitIds != null || parsed.pitList != null) {
        const multi = String(parsed.pits || parsed.pitIds || parsed.pitList || "").trim();
        if (multi.includes(",") || Array.isArray(parsed.pits) || Array.isArray(parsed.pitIds) || Array.isArray(parsed.pitList)) {
          isMultiPit = true;
          return "";
        }
      }
      for (const k of ["pit", "pitId"]) {
        if (parsed[k] != null) {
          const pStr = String(parsed[k]).trim();
          if (pStr.includes(",")) {
            isMultiPit = true;
            return "";
          }
          return pStr.split("#")[0];
        }
      }
      return "";
    }

    for (const hk of Object.keys(hdrs)) {
      if (hk.toLowerCase() === "nbnetflow-pit") {
        const rawHdr = String(hdrs[hk] || "").trim();
        if (rawHdr.includes(",")) {
          isMultiPit = true;
        } else {
          reqPit = rawHdr.split("#")[0];
        }
        break;
      }
    }
    if (!reqPit && !isMultiPit && url.includes("data=")) {
      try {
        const m = url.match(/[?&]data=([^&]+)/);
        if (m && m[1]) {
          reqPit = extractPitFromJson(decodeURIComponent(m[1]));
        }
      } catch (_) {}
    }
    if (!reqPit && !isMultiPit && typeof $request !== "undefined" && $request && typeof $request.body === "string" && $request.body) {
      try {
        const bodyStr = $request.body;
        const m = bodyStr.match(/(?:^|&)data=([^&]+)/);
        if (m && m[1]) {
          reqPit = extractPitFromJson(decodeURIComponent(m[1].replace(/\+/g, "%20")));
        } else if (bodyStr.trim().startsWith("{")) {
          reqPit = extractPitFromJson(bodyStr);
        }
      } catch (_) {}
    }

    if (isMultiPit) {
      $done({});
      return;
    }

    // 553（实时开屏请求携带 ~9.7KB 本地缓存元数据 POST 体）放行至响应阶段：既免去请求层缓冲 POST 体延迟，又让服务端返回真实独立 invalid_preloaded_ads 过期缓存淘汰项，再由响应阶段保留淘汰项并强制注入纯净 ForbidSplashAdInfo(forbid="true")！
    // 555（后台开屏预加载下载请求）在请求阶段 0ms 本地直接禁播短路，彻底阻断新开屏素材写入沙盒磁盘！
    if (reqPit === "553") {
      $done({});
      return;
    }
    if (reqPit === "555") {
      replyMockResult([makeForbidSplashItem("555")]);
      return;
    }

    // 请求阶段原样下发客户端 RTB 竞价总控关闭指令（带 x-retcode: SUCCESS 完整协议头，防止客户端启用穿山甲/优量汇/UBiX/1RTB 竞价缓存）
    if (reqPit === "1789") {
      replyMockResult([{ pitId: "1789", materialContentMapper: { biddingSwitch: "false" } }]);
      return;
    }
    if (reqPit === "1802") {
      replyMockResult([{ pitId: "1802", materialContentMapper: { isForbid: "true" } }]);
      return;
    }
    if (reqPit === "2643") {
      replyMockResult([{ pitId: "2643", materialContentMapper: { clientBiddingEnabled: "false" } }]);
      return;
    }

    // 请求阶段仅对已核实纯广告黑名单坑位做 0ms 本地置空，未知新增坑位放行至响应阶段智能鉴别（防新版新增功能坑位误伤）
    if (reqPit && BLACKLIST_PITS.has(reqPit) && !WHITELIST_FUNC_PITS.has(reqPit)) {
      replyMockResult([]);
      return;
    }

    $done({});
    return;
  }

  if (!$response || !$response.body) {
    $done({});
    return;
  }

  let obj;
  try {
    obj = JSON.parse($response.body);
  } catch (_) {
    $done({});
    return;
  }
  if (!obj || typeof obj !== "object") {
    $done({});
    return;
  }

  const apiFromBody = String(obj.api || "");
  const routeKey = `${url} ${apiFromBody}`.toLowerCase();
  const DIRECT_MOCK_EMPTY_API_RE =
    /(?:mtop\.com\.cainiao\.(?:cnactivitycenter|cncreditmarket|longquan\.place\.getpageresourcecontent)|mtop\.cnactivitycenter\.feedsactivity\.queryexpandprogress|mtop\.cainiao\.(?:guoguouser\.live\.activity\.trigger|nbmensa\.research\.researchservice\.(?:acquire|event|close)|nbopen\.miniapp\.recommend\.cpc|nbpresentation\.tabbar\.marketing\.get|app\.home\.tabbar\.marketing\.get|nbpushcenter\.package\.homepage\.pop|tdbuyer\.(?:user\.vip88\.guide\.material\.get|agent\.activity\.title\.config)|school\.homedelivery\.app\.home\.entry\.bubble))/i;

  const TDWX_BLACKLIST_PITS = new Set([
    "629", "690", "1140", "1235", "1471", "1852", "1856", "1933", "1938",
    "2008", "2069", "2241", "2288", "2364", "2461", "2656", "2660", "2740",
    "2741", "2748", "2787", "2788", "2794", "2823", "2832", "2833",
  ]);

  const FORBID_ITEM_Ids = new Set(["29338", "29339", "32103", "33927", "36649"]);
  const FORBID_GROUP_IDS = new Set(["common_header_banner", "entertainment", "interests", "kuaishou_banner"]);
  const GUOJIANG_PROMO_RE = /新人送裹酱|送裹酱|领取裹酱|领裹酱|裹酱待领取|\+\d+裹酱|今日过期/;
  const STATIC_GJJF_ICON = "https://gw.alicdn.com/imgextra/i4/O1CN01qBWzQQ1uGAruk8xYt_!!6000000006009-2-tps-136-136.png";

  function pitOf(item) {
    if (!item || typeof item !== "object") return "";
    if (item.pitId !== undefined && item.pitId !== null && String(item.pitId) !== "") {
      return String(item.pitId);
    }
    if (typeof item.adUtArgs === "string" && item.adUtArgs) {
      return item.adUtArgs.split("#")[0];
    }
    return "";
  }

  function isAdMaterial(item) {
    if (!item || typeof item !== "object") return false;
    if (FORBID_ITEM_Ids.has(String(item.id || ""))) return true;
    if (item.pitTypeName === "bannerDTO") return true;
    if (String(item.reportId || "").startsWith("guo_ld_banner")) return true;
    const m = item.materialContentMapper;
    if (!m || typeof m !== "object") return false;
    if (
      m.adItemDetail ||
      m.advInfo ||
      m.adInfo ||
      m.splashAdInfo ||
      m.forbidSplashAdInfo ||
      m.adxContentTag ||
      m.countdown != null ||
      m.skipText != null ||
      m.clickTrackingUrl ||
      m.exposureTrackingUrl ||
      m.impUrls ||
      m.clickUrls ||
      (m.bgImg && m.advRecGmtModifiedTime) ||
      FORBID_GROUP_IDS.has(String(m.group_id || "")) ||
      /(?:splash|banner|popup|modal|float|advert|bidding|rtb|cpc|cps|couponPopup|redPacket)/i.test(
        `${item.pitTypeName || ""} ${item.bizType || ""} ${m.bizType || ""} ${m.subBizType || ""}`
      ) ||
      m.bizType === "popup" ||
      m.subBizType === "couponPopup" ||
      m.subBizType === "venueMultiPool" ||
      m.showType === "checkboxSelectAlert" ||
      (m.alertMode != null && !/^(?:0|false|none|null|)$/i.test(String(m.alertMode).trim())) ||
      m.activityId === "feedsRedPacketActivity" ||
      String(m.bannerAdsLogo || "") !== "" ||
      String(m.dialogMainTitle || "") !== "" ||
      m.eventName === "guojiang"
    ) {
      return true;
    }
    if (m.showInfo && typeof m.showInfo === "object") {
      if (m.showInfo.rewardFloat != null || m.showInfo.rewardBottomFloatBar != null || m.showInfo.homeTopFloat != null) {
        return true;
      }
    }
    const textJoined = [m.title, m.subTitle, m.text, m.desc, m.tip, m.bubbleText, m.toast]
      .filter((v) => v != null)
      .map(String)
      .join(" ");
    return GUOJIANG_PROMO_RE.test(textJoined);
  }

  function buildForbidSplashArray(pitKey) {
    return [makeForbidSplashItem(pitKey)];
  }

  function buildControlPitItem(pitKey) {
    if (pitKey === "553" || pitKey === "555") return makeForbidSplashItem(pitKey);
    if (pitKey === "1789") return { pitId: "1789", materialContentMapper: { biddingSwitch: "false" } };
    if (pitKey === "1802") return { pitId: "1802", materialContentMapper: { isForbid: "true" } };
    if (pitKey === "2643") return { pitId: "2643", materialContentMapper: { clientBiddingEnabled: "false" } };
    return null;
  }

  function isInvalidPreloadedDirective(item) {
    return Boolean(
      item &&
      typeof item === "object" &&
      item.materialContentMapper &&
      item.materialContentMapper.adxContentTag === "invalid_preloaded_ads" &&
      !item.materialContentMapper.forbidSplashAdInfo
    );
  }

  function cleanNbSlotArray(slotKey, arr) {
    if (!Array.isArray(arr)) return [];
    const ctrl = buildControlPitItem(slotKey);
    if (ctrl) {
      if (slotKey === "553" || slotKey === "555") {
        const invalidDirectives = arr.filter(isInvalidPreloadedDirective);
        return [...invalidDirectives, ctrl];
      }
      return [ctrl];
    }
    const filtered = arr.filter((it) => {
      if (!it || typeof it !== "object") return false;
      const p = pitOf(it) || slotKey;
      if (WHITELIST_FUNC_PITS.has(p) || String(it.materialId || "") === "39017") {
        return true;
      }
      if (BLACKLIST_PITS.has(p) || TDWX_BLACKLIST_PITS.has(p)) return false;
      return !isAdMaterial(it);
    });
    for (const it of filtered) {
      if (it?.materialContentMapper?.show_tips_content) {
        it.materialContentMapper.show_tips_content = "";
      }
    }
    return filtered;
  }

  // 逐项处理混合坑位扁平数组（完整保留服务端真实独立的 invalid_preloaded_ads 缓存清理指令，并独立注入纯净无污染的 ForbidSplashAdInfo）
  function cleanFlatResultArray(arr) {
    const out = [];
    const emittedControlPits = new Set();
    for (const it of arr) {
      if (!it || typeof it !== "object") continue;
      if (isInvalidPreloadedDirective(it)) {
        out.push(it);
        continue;
      }
      const p = pitOf(it);
      const ctrl = buildControlPitItem(p);
      if (ctrl) {
        if (!emittedControlPits.has(p)) {
          emittedControlPits.add(p);
          out.push(ctrl);
        }
        continue;
      }
      if (WHITELIST_FUNC_PITS.has(p) || String(it.materialId || "") === "39017") {
        if (it?.materialContentMapper?.show_tips_content) {
          it.materialContentMapper.show_tips_content = "";
        }
        out.push(it);
        continue;
      }
      if (BLACKLIST_PITS.has(p) || TDWX_BLACKLIST_PITS.has(p)) {
        continue;
      }
      if (isAdMaterial(it)) continue;
      if (it?.materialContentMapper?.show_tips_content) {
        it.materialContentMapper.show_tips_content = "";
      }
      out.push(it);
    }
    try {
      const requestedPits = [];
      const rawPitHdr = getReqHeaderCI("nbnetflow-pit");
      if (rawPitHdr) {
        for (const rawSeg of rawPitHdr.split(",")) {
          const rp = rawSeg.trim().split("#")[0];
          if (rp) requestedPits.push(rp);
        }
      }
      const urlPitMatch = url.match(/(?:%22|")pit(?:Id)?(?:%22|")\s*(?:%3A|:)\s*(?:%22|")?(\d{2,5})/i);
      if (urlPitMatch && urlPitMatch[1] && !requestedPits.includes(urlPitMatch[1])) {
        requestedPits.push(urlPitMatch[1]);
      }
      for (const rp of requestedPits) {
        const ctrl = buildControlPitItem(rp);
        if (ctrl && !emittedControlPits.has(rp)) {
          emittedControlPits.add(rp);
          out.push(ctrl);
        }
      }
    } catch (_) {}
    return out;
  }

  function cleanSlotMap(targetMap) {
    let touched = false;
    for (const key of Object.keys(targetMap)) {
      const slot = key.split("#")[0];
      const val = targetMap[key];
      if (Array.isArray(val)) {
        const cleaned = cleanNbSlotArray(slot, val);
        targetMap[key] = cleaned.length > 0 || buildControlPitItem(slot) !== null ? cleaned : [];
        touched = true;
      } else if (val && typeof val === "object") {
        if (/^\d+$/.test(slot)) {
          const ctrl = buildControlPitItem(slot);
          if (ctrl) {
            targetMap[key] = ctrl;
          } else if (BLACKLIST_PITS.has(slot) || TDWX_BLACKLIST_PITS.has(slot) || isAdMaterial(val)) {
            delete targetMap[key];
          }
          touched = true;
        } else if (/^(?:result|data|pitMap|slotMap|adsMap|adMap|dataMap|sceneMap|model|items)$/i.test(key)) {
          if (cleanSlotMap(val)) touched = true;
        } else if (isAdMaterial(val)) {
          delete targetMap[key];
          touched = true;
        }
      } else if (typeof val === "string" && /^\d+$/.test(slot)) {
        const trimmed = val.trim();
        const ctrl = buildControlPitItem(slot);
        if (ctrl) {
          targetMap[key] = trimmed.startsWith("[") ? JSON.stringify([ctrl]) : trimmed.startsWith("{") ? JSON.stringify(ctrl) : [ctrl];
        } else if (trimmed.startsWith("[")) {
          try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) targetMap[key] = JSON.stringify(cleanNbSlotArray(slot, parsed));
          } catch (_) {}
        } else if (BLACKLIST_PITS.has(slot) || TDWX_BLACKLIST_PITS.has(slot)) {
          delete targetMap[key];
        }
        touched = true;
      } else if (/^\d+$/.test(slot) && (BLACKLIST_PITS.has(slot) || TDWX_BLACKLIST_PITS.has(slot))) {
        delete targetMap[key];
        touched = true;
      }
    }
    return touched;
  }

  function handleNbnetflowAds() {
    if (routeKey.includes("nbnetflow.ads.index")) {
      obj.data = { result: [] };
      return true;
    }
    const respScene = getReqHeaderCI("nbnetflow-scene").split("#")[0];
    if (respScene === "50" || respScene === "52" || /[?&]data=[^&]*%22scene%22%3A%22(?:50|52)%22/i.test(url)) {
      const nextMap = makeSplashAndBiddingControlMap();
      if (obj.data && typeof obj.data === "object" && Array.isArray(obj.data["553"])) {
        const invalidItems = obj.data["553"].filter(isInvalidPreloadedDirective);
        if (invalidItems.length > 0) nextMap["553"] = [...invalidItems, makeForbidSplashItem("553")];
      }
      obj.data = nextMap;
      return true;
    }
    if (!obj.data || typeof obj.data !== "object") return false;

    if (Array.isArray(obj.data.result)) {
      if (obj.data.result.length === 0) {
        const injected = cleanFlatResultArray([]);
        if (injected.length > 0) {
          obj.data.result = injected;
          return true;
        }
        return false;
      }
      obj.data.result = cleanFlatResultArray(obj.data.result);
      return true;
    }

    return cleanSlotMap(obj.data);
  }

  function handleTdwxAds() {
    if (!Array.isArray(obj?.data?.result) || obj.data.result.length === 0) return false;
    const next = [];
    let changed = false;
    for (const it of obj.data.result) {
      if (!it || typeof it !== "object") continue;
      const p = pitOf(it);
      if (p === "2834") {
        next.push(it);
        continue;
      }
      if (p === "1781") {
        if (it.materialContentMapper && typeof it.materialContentMapper === "object" && it.materialContentMapper.tagName) {
          it.materialContentMapper.tagName = "";
          changed = true;
        }
        next.push(it);
        continue;
      }
      if (TDWX_BLACKLIST_PITS.has(p) || isAdMaterial(it)) {
        changed = true;
        continue;
      }
      next.push(it);
    }
    if (changed || next.length !== obj.data.result.length) {
      obj.data.result = next;
      return true;
    }
    return false;
  }

  function cleanGjjfIcon(item) {
    if (!item || typeof item !== "object" || !item.materialContentMapper || typeof item.materialContentMapper !== "object") {
      return item;
    }
    const m = item.materialContentMapper;
    const k = String(m.key || "").toLowerCase();
    const t = String(m.title || "");
    if (k === "gjjf" || /^裹酱(积分)?$/.test(t)) {
      delete m.lottieUrl;
      delete m.apngUrl;
      delete m.dynamicIcon;
      delete m.gifUrl;
      if ("imageUrl" in m) m.imageUrl = STATIC_GJJF_ICON;
      if ("icon" in m) m.icon = STATIC_GJJF_ICON;
    }
    return item;
  }

  function handleE2ePageFetch() {
    const root = obj?.data?.data;
    if (!root) return false;
    let changed = false;

    // 2025/2026 数组协议结构（pageId=1100 mergeV2 / CAMPUS 校园版 pageId=1300/1400 等）
    if (Array.isArray(root)) {
      const dropTypeRe = /^(?:banner_area|new_user_award|ad_banner|home_banner|campus_banner|popup|modal|float_bar|marketing_banner)/i;
      const dropKeyRe = /^(?:todo|newcomer|banner|banners|popup|modal|modalList|float|ad|ads|activity_popup)$/i;
      const next = [];
      for (const sec of root) {
        if (sec && typeof sec === "object") {
          const secKey = String(sec.key || "");
          const cfgType = String(sec?.config?.type || "");
          if (dropKeyRe.test(secKey) || dropTypeRe.test(cfgType)) {
            changed = true;
            continue;
          }
          if ((secKey === "header" || cfgType.startsWith("search")) && Array.isArray(sec?.data?.search?.data?.data?.items)) {
            if (sec.data.search.data.data.items.length > 0) {
              sec.data.search.data.data.items = [];
              changed = true;
            }
          } else if ((secKey === "app" || cfgType.startsWith("icons")) && sec.data && typeof sec.data === "object") {
            if (Array.isArray(sec?.data?.bubble?.data?.data?.items) && sec.data.bubble.data.data.items.length > 0) {
              sec.data.bubble.data.data.items = [];
              changed = true;
            }
            // 清空下方 5 个营销图标入口，保留顶部蓝底 4 个核心金刚区入口
            if (Array.isArray(sec?.data?.icon?.data?.data?.items) && sec.data.icon.data.data.items.length > 0) {
              sec.data.icon.data.data.items = [];
              changed = true;
            } else if (Array.isArray(sec?.data?.icon?.data?.data?.items)) {
              sec.data.icon.data.data.items = sec.data.icon.data.data.items.map(cleanGjjfIcon);
            }
          }
        }
        next.push(sec);
      }
      obj.data.data = next;
      return changed;
    }

    // 对象协议结构（经典首页 operationList + 弹窗 modalList + 我的页）
    if (typeof root === "object") {
      if (Array.isArray(root?.modalList?.data?.data?.items) && root.modalList.data.data.items.length > 0) {
        root.modalList.data.data.items = [];
        changed = true;
      }
      if (root.data && typeof root.data === "object") {
        if (Array.isArray(root.data?.mainSearch?.bizData?.searchContents) && root.data.mainSearch.bizData.searchContents.length > 0) {
          root.data.mainSearch.bizData.searchContents = [];
          changed = true;
        }
        if (Array.isArray(root.data.operationList)) {
          const kept = [];
          for (const item of root.data.operationList) {
            if (!item || typeof item !== "object") {
              kept.push(item);
              continue;
            }
            if (item.type === "new_user_award" || item.type === "banner_area") {
              changed = true;
              continue;
            }
            // 用户偏好：仅清空下方 5 个营销图标的 items 数组，保留上方蓝底 4 个常用入口且不触发客户端兜底
            if (item.type === "icons" && item.bizData && Array.isArray(item.bizData.items)) {
              item.bizData.items = [];
              changed = true;
            } else if (item.type === "kingkong" && item.bizData && Array.isArray(item.bizData.items)) {
              for (const k of item.bizData.items) {
                if (k && typeof k === "object" && ("bubbleText" in k || "bubbleAdUtArgs" in k || "rightIcon" in k)) {
                  delete k.bubbleText;
                  delete k.bubbleAdUtArgs;
                  k.rightIcon = null;
                  changed = true;
                }
              }
            }
            kept.push(item);
          }
          root.data.operationList = kept;
        }
        for (const bk of ["banner", "banners", "bannerList", "adBanner", "homeBanner", "todo", "newcomer"]) {
          if (bk in root.data) {
            delete root.data[bk];
            changed = true;
          }
        }
      }
      // “我的”页面或 page.fetch（兼容无 .cn 后缀的 CAMPUS pageId=1300/1400 等）顶层营销字段
      if ("header" in root && "order" in root) {
        root.activity = { data: {} };
        root.banner = { data: { data: { items: [] } } };
        if (root?.wallet?.data?.data && typeof root.wallet.data.data === "object" && "green" in root.wallet.data.data) {
          delete root.wallet.data.data.green;
        }
        if (root?.vip?.data?.data && typeof root.vip.data.data === "object") {
          if (Array.isArray(root.vip.data.data.cardShowItems)) root.vip.data.data.cardShowItems = [];
          if (Array.isArray(root.vip.data.data.memberGrowthValueBubbles)) root.vip.data.data.memberGrowthValueBubbles = [];
        }
        changed = true;
      } else if (routeKey.includes("page.fetch") || routeKey.includes("bff.engine.home.main")) {
        for (const k of ["banner", "banners", "activity", "vip", "asset", "popup", "popups", "float", "floatBar", "newcomer", "ad", "ads", "marketing"]) {
          if (k in root) {
            delete root[k];
            changed = true;
          }
        }
      }
    }
    return changed;
  }

  function cleanHomepagePresentationList(list) {
    let touched = false;
    const beforeLen = list.length;
    const filtered = list.filter((it) => {
      if (!it || typeof it !== "object") return true;
      const t = String(it.type || it.bizType || it.key || it?.template?.name || "");
      if (
        /banner_area|big_banner|promotion|new_user_award|todo_list|popup|modal|float|marketing|ad_card|coupon_popup|vip_guide|red_packet/i.test(
          t
        )
      ) {
        return false;
      }
      if (t.includes("kingkong") && Array.isArray(it?.bizData?.items)) {
        for (const k of it.bizData.items) {
          if (k && typeof k === "object" && (k.rightIcon != null || k.bubbleText != null || k.bubbleAdUtArgs != null)) {
            k.rightIcon = null;
            k.bubbleText = null;
            delete k.bubbleAdUtArgs;
            touched = true;
          }
        }
      } else if (t.includes("icons_scroll") && it?.bizData && Array.isArray(it.bizData.items) && it.bizData.items.length > 0) {
        it.bizData.items = [];
        touched = true;
      }
      return true;
    });
    return { filtered, changed: touched || filtered.length !== beforeLen };
  }

  function cleanHomepageMergeObject(node, depth = 0) {
    if (!node || typeof node !== "object" || depth > 4) return false;
    let changed = false;
    const adKeyRe =
      /(?:^|[._])(?:ad|ads|adBanner|banner|banners|bannerArea|bannerList|popup|popups|popLayer|homepagePop|modal|modalList|dialog|float|floatBar|floatLayer|entryBubble|marketing|tabbarMarketing|promotion|activity|newcomer|newUser|redPacket|couponPopup|vip88|vipGuide|cpc|cps|recommendCpc)(?:$|[._])/i;
    const safeBizRe = /(?:package|parcel|mailno|waybill|station|pickup|logistic|express|identity|unfinished)/i;

    for (const k of Object.keys(node)) {
      if (safeBizRe.test(k)) continue;
      const val = node[k];
      if (adKeyRe.test(k)) {
        if (Array.isArray(val)) {
          if (val.length > 0) {
            node[k] = [];
            changed = true;
          }
        } else if (val != null && val !== false && !(typeof val === "object" && Object.keys(val).length === 0)) {
          delete node[k];
          changed = true;
        }
        continue;
      }
      if ((k === "dataList" || k === "operationList" || k === "items" || k === "cardList" || k === "moduleList") && Array.isArray(val)) {
        const res = cleanHomepagePresentationList(val);
        if (res.changed) {
          node[k] = res.filtered;
          changed = true;
        }
        continue;
      }
      if (val && typeof val === "object" && !Array.isArray(val)) {
        if (cleanHomepageMergeObject(val, depth + 1)) changed = true;
      }
    }
    return changed;
  }

  function handleLegacyEndpoints() {
    if (routeKey.includes("mtop.cainiao.adx.flyad.getad")) {
      obj.data = { result: { flyAdList: [] } };
      return true;
    }
    if (routeKey.includes("mtop.cainiao.nbcps.presentation.fetch")) {
      obj.data = { component: { properties: { visible: "false" }, type: "nbcps" } };
      return true;
    }
    if (routeKey.includes("mtop.cainiao.adkeyword.get")) {
      obj.data = { result: { adHotKeywords: [] } };
      return true;
    }
    if (DIRECT_MOCK_EMPTY_API_RE.test(routeKey)) {
      obj.data = {};
      return true;
    }
    if (routeKey.includes("mtop.cainiao.nbpresentation.pickup.empty.page.get")) {
      const ggContent = obj?.data?.result?.content;
      if (Array.isArray(ggContent?.middle)) {
        const drop = new Set([
          "guoguo_pickup_empty_page_relation_add",
          "guoguo_pickup_helper_feedback",
          "guoguo_pickup_helper_tip_view",
        ]);
        ggContent.middle = ggContent.middle.filter((i) => !drop.has(i?.template?.name));
        return true;
      }
      return false;
    }
    if (
      routeKey.includes("mtop.cainiao.nbpresentation.protocol.homepage.get") ||
      routeKey.includes("mtop.cainiao.nbpresentation.homepage.merge.get")
    ) {
      if (!obj.data || typeof obj.data !== "object") return false;
      return cleanHomepageMergeObject(obj.data, 0);
    }
    if (routeKey.includes("mtop.nbfriend.message.conversation.list")) {
      if (Array.isArray(obj?.data?.data)) {
        obj.data.data = obj.data.data.filter((i) => String(i?.conversationId || "").includes("logistic_message"));
        return true;
      }
      return false;
    }
    if (routeKey.includes("mtop.cainiao.tdbuyer.cvr.user.strategy")) {
      const comps = obj?.data?.components;
      if (!Array.isArray(comps)) return false;
      for (const c of comps) {
        if (!c || typeof c !== "object") continue;
        if (c.key === "topBanner" || c.key === "middleBanner" || c.key === "pit") {
          c.visible = "hidden";
          if (c.key === "pit" && c.config && typeof c.config === "object") {
            for (const ck of Object.keys(c.config)) {
              if (c.config[ck] && typeof c.config[ck] === "object") c.config[ck].visible = "hidden";
            }
          }
        } else if (c.key === "serviceItem" && c.config && typeof c.config === "object") {
          c.config.exaltedCornerTag = "hide";
        } else if (c.key === "estimateBar" && c.config && typeof c.config === "object") {
          delete c.config.strategy;
        } else if (c.key === "discount" && c.config && typeof c.config === "object") {
          c.config.newbieDiscount = false;
        }
      }
      return true;
    }
    if (routeKey.includes("mtop.cainiao.lde.detail.ordercode.mailno.rescode.get")) {
      const bodyArr = obj?.data?.uiProtocolData?.body;
      if (!Array.isArray(bodyArr)) return false;
      let hit = false;
      for (const b of bodyArr) {
        if (!Array.isArray(b?.group)) continue;
        for (const g of b.group) {
          if (g?.data?.labelText && typeof g.data.labelText === "object") {
            const s = JSON.stringify(g.data.labelText);
            if (s.includes("旧物回收") || s.includes("旧衣回收") || s.includes("cainiao-huishou")) {
              delete g.data.labelText;
              hit = true;
            }
          }
        }
      }
      return hit;
    }
    return false;
  }

  let modified = false;
  try {
    // 关键修复：菜鸟 8.11.1207 在 GET 查询串塞入 6 组 CAID 导致 URL 超过 2KB 时，Loon NSURL 桥接会使 $request.url 为空串 ""；
    // 统一联合使用 url + MTOP 响应体自带的 obj.api (routeKey) 分发，100% 杜绝 mshow(scene=50 开屏 S2S 竞价) 与 page.fetch 漏过！
    if (routeKey.includes("nbnetflow.ads")) {
      modified = handleNbnetflowAds();
    } else if (routeKey.includes("tdwxgateway.ads.show")) {
      modified = handleTdwxAds();
    } else if (routeKey.includes("e2e.engine.page.fetch") || routeKey.includes("bff.engine.home.main")) {
      modified = handleE2ePageFetch();
    } else {
      modified = handleLegacyEndpoints();
    }
    if (modified) {
      const outBody = JSON.stringify(obj);
      const rawRespHdrs = ($response && $response.headers && typeof $response.headers === "object") ? $response.headers : null;
      if (rawRespHdrs) {
        const cleanHeaders = {};
        for (const hk of Object.keys(rawRespHdrs)) {
          const lk = hk.toLowerCase();
          if (lk === "x-bin-length" || lk === "content-length" || lk === "content-md5" || lk === "x-content-md5") {
            continue;
          }
          cleanHeaders[hk] = rawRespHdrs[hk];
        }
        $done({ headers: cleanHeaders, body: outBody });
      } else {
        $done({ body: outBody });
      }
      return;
    }
  } catch (_) {}

  $done({});
})();
