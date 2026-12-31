// jd-adblock.js — 京东 16.2+ 开屏广告、首页 XView/弹窗与全场景推广净化脚本（保留百宝箱图标、百亿补贴、我的钱包与商品评价）
// 兼容：
// 1. 阻断 JDCronet 私有二进制通道后回落的标准 HTTPS 接口（api.m / beta-api.m / squnit-api.m / api-ai / color.jddj）
// 2. URL 带 ?functionId=xxx 与 POST 请求体带 functionId=xxx / 裸 /client.action? 响应结构自适应识别
// 3. 请求阶段 0ms 本地秒空弹窗（queryPagePopWindow）、悬浮红包挂件（pendant / getWidget）、底栏动效气泡与搜索推广词
// 4. 响应阶段覆写 start 空开屏列表（images:[], showTimesDaily:0 清除本地开屏缓存）、关闭 basicConfig 的 JDCronet/JDXView/HTTPDNS 开关、清空 welcomeHome 弹窗浮层与 20MB+ 后台视频预载（futureFloorList / webViewFloorList）

function jdAdblock() {
  const url = ($request && ($request.url || ($request.headers && ($request.headers[":path"] || $request.headers[":Path"])))) || "";

  function getQueryParam(str, key) {
    if (!str || typeof str !== "string") return "";
    const re = new RegExp("(?:^|[?&])" + key + "=([^&#]+)");
    const m = str.match(re);
    if (!m) return "";
    try {
      return decodeURIComponent(m[1]);
    } catch (_) {
      return m[1];
    }
  }

  let fid = getQueryParam(url, "functionId");
  if (!fid && $request && typeof $request.body === "string" && $request.body.indexOf("functionId=") >= 0) {
    fid = getQueryParam($request.body, "functionId");
  }

  // 1. 请求阶段：弹窗、悬浮挂件、气泡角标、搜索框热词本地 0ms 秒空
  if (typeof $response === "undefined") {
    const LOCAL_MOCKS = [
      [
        /^(?:queryPagePopWindow|babelGetGuideTips|getWidgetV\d+|stationPullService|pendant|videoRedPacket|hourOrder_entrance_bubble|discoverCorner\w*|bottomNavigationCorner\w*)$/,
        '{"code":"0","subCode":"0","isShow":"0","msg":"success","result":{},"success":true}'
      ],
      [/^cornerCarousel$/, '{"code":"0","bizCode":"0","message":"success","data":{"cornerInfoList":[]}}'],
      [/^getBubbleInfo$/, '{"code":"0","result":[]}'],
      [/^searchBoxWord$/, '{"code":"0","data":[],"list":[]}'],
      [/^search_recommendRanking$/, '{"code":"0","result":[]}'],
      [/^cfc_traces$/, '{"result":"请求成功","resultCode":"1"}'],
      [/^obtainBffGrowingInfo$/, '{"code":0,"data":{"floorList":[]},"success":true,"message":"success"}']
    ];
    for (const [re, mockBody] of LOCAL_MOCKS) {
      if (re.test(fid)) {
        return $done({
          response: {
            status: 200,
            headers: { "Content-Type": "application/json; charset=utf-8" },
            body: mockBody
          }
        });
      }
    }
    return $done({});
  }

  // 2. 响应阶段
  const body = $response && typeof $response.body === "string" ? $response.body : "";
  if (body.length < 10) return $done({});

  // 商品详情页（wareBusiness，约 200KB）：绝不整包 JSON 解析以免影响商品评价与加购性能，仅原样剪除底部红包过期黄条 BottomTipBar
  if (fid === "wareBusiness" || (!fid && body.indexOf('"wareInfo"') >= 0 && body.indexOf('"BottomTipBar"') >= 0)) {
    const cut = cutKey(body, "BottomTipBar");
    return $done(cut === body ? {} : { body: cut });
  }

  // basicConfig（约 750KB）：分段精准修改 JDCronet / JDXView / JDHttpToolKit / JDMessage，省内存提速
  if (fid === "basicConfig" || (!fid && body.indexOf('"JDHttpToolKit"') >= 0 && body.indexOf('"JDMessage"') >= 0)) {
    const out = patchBasicConfig(body);
    return $done(out === body ? {} : { body: out });
  }

  // 商品推荐流：仅处理首页（9/9c）、特价（93）、购物车（6）与消息中心抽屉，商品页/订单页下方推荐直接放行
  if (/^uniformRecommend/.test(fid) && !/[?&]appid=MessageCenter(?:&|$)/i.test(url)) {
    const wanted =
      /^uniformRecommend(?:6|93|9[a-z]?)$/.test(fid) ||
      (fid === "uniformRecommend" &&
        (body.indexOf("recommend_message_tab") >= 0 ||
          (body.indexOf('"userFlagInfo"') >= 0 && body.indexOf('"isRetry"') >= 0)));
    if (!wanted) return $done({});
  }

  const NEED = {
    queryWechatDomainActivity_jsf: /bubbleTextContent/,
    hotSearchTerms: /"rankName"/
  };
  if (fid && NEED[fid] && !NEED[fid].test(body)) return $done({});

  const firstChar = body.charAt(0) === "{" ? "{" : body.trimStart().charAt(0);
  if (firstChar !== "{") return $done({});

  let obj;
  try {
    obj = JSON.parse(body);
  } catch (_) {
    return $done({});
  }
  if (!obj || typeof obj !== "object") return $done({});

  // 针对裸 /client.action?（或超长 >2KB URL 置空未携带 functionId 参数）做响应结构自适应识别
  if (!fid) {
    if (Array.isArray(obj.images) || "showTimesDaily" in obj) {
      fid = "start";
    } else if (Array.isArray(obj.floorList) && ("webViewFloorList" in obj || "multipleTabs" in obj || "futureFloorList" in obj)) {
      fid = "welcomeHome";
    } else if (obj.data && typeof obj.data === "object" && ("popAlertInfo" in obj.data || "newCustomerSignPopInfo" in obj.data)) {
      fid = "videoHb_newCustomerHbLayer";
    } else if (Array.isArray(obj.floatLayerList) && "floorList" in obj) {
      fid = "qryAppBabelFloors";
    } else if (
      Array.isArray(obj.floors) &&
      obj.floors.some(
        (f) => f && typeof f === "object" && /^(?:userinfo|orderId|walletId|bigSaleFloor|conciseBigSaleFloor|newBigSaleFloor|buyOften|plusFloor)$/i.test(String(f.mId || f.refId || ""))
      )
    ) {
      fid = "personinfoBusiness";
    } else if (obj.cartInfo && typeof obj.cartInfo === "object") {
      fid = "cart";
    } else if (obj.abtestResultMap && typeof obj.abtestResultMap === "object") {
      fid = "msgConfig";
    } else if (Array.isArray(obj.topTabList) && ("harmonyShowTabFeeds" in obj || "activityCard" in obj)) {
      fid = "queryMessagesV1326";
    }
  }

  const HANDLERS = {
    basicConfig,
    start,
    welcomeHome,
    personinfoBusiness: personinfo,
    myOrderInfo,
    deliverLayer,
    orderTrackBusiness: deliverLayer,
    getTabHomeInfo: tabHomeInfo,
    queryFloorDataForColor: floorDataForColor,
    qryAppBabelFloors: babelFloors,
    videoHb_newCustomerHbLayer: newCustomerHb,
    payFinish,
    getPayFinish: payFinish,
    queryMessagesV1326: queryMessages,
    accountButtonV714: accountButton,
    msgConfig,
    cart,
    hotSearchTerms,
    queryWechatDomainActivity_jsf: shareBubble,
    queryListAsyncInfo: orderListGuide
  };

  const handler =
    (fid && Object.prototype.hasOwnProperty.call(HANDLERS, fid) && HANDLERS[fid]) ||
    (/^uniformRecommend/.test(fid)
      ? recommend
      : /^queryMessages/.test(fid)
      ? queryMessages
      : /^(?:payFinish|getPayFinish)\w*$/.test(fid)
      ? payFinish
      : null);

  if (!handler) return $done({});

  let changed = false;
  try {
    changed = handler(obj) === true;
  } catch (_) {
    changed = false;
  }
  return $done(changed ? { body: JSON.stringify(obj) } : {});

  // ───────────────────────── 工具函数 ─────────────────────────
  function isAd(it) {
    if (!it || typeof it !== "object") return false;
    if (it.isAd === 1 || it.isAd === true || it.isAd === "1" || it.adFlag === 1 || it.adFlag === true || it.adFlag === "1") return true;
    if (it.ad_info || it.advertInfo || it.adInfo || it.adSource) return true;
    if (typeof it.clickUrl === "string" && /(?:jzt|img-x|c-nfa|cm|bdsp(?:-x)?|dsp-x)\.jd\.com|ad\.3\.cn/i.test(it.clickUrl)) return true;
    return /^(?:recommend_surveyPositive|recommend_surveyProfile|recommend_JDUR_interactive|recommend_ad_\w+)$/i.test(
      String(it.templateId || it.mId || it.refId || it.floorType || it.moduleId || "")
    );
  }

  function del(o, keys) {
    let hit = false;
    if (o && typeof o === "object") {
      for (const k of keys) {
        if (k in o) {
          delete o[k];
          hit = true;
        }
      }
    }
    return hit;
  }

  function filt(o, k, keep) {
    const a = o && o[k];
    if (!Array.isArray(a)) return false;
    const b = a.filter(keep);
    if (b.length === a.length) return false;
    o[k] = b;
    return true;
  }

  function cutKey(text, key) {
    const re = new RegExp('"' + key + '"\\s*:\\s*\\{', "g");
    let m = null;
    while ((m = re.exec(text)) !== null) {
      if (m.index === 0 || text.charCodeAt(m.index - 1) !== 92) break;
    }
    if (!m) return text;
    let i = m.index + m[0].length,
      depth = 1,
      inStr = false;
    for (; i < text.length && depth; i++) {
      const ch = text.charCodeAt(i);
      if (inStr) {
        if (ch === 92) i++;
        else if (ch === 34) inStr = false;
      } else if (ch === 34) inStr = true;
      else if (ch === 123) depth++;
      else if (ch === 125) depth--;
    }
    if (depth) return text;
    let a = m.index,
      b = i;
    let j = b;
    while (j < text.length && /\s/.test(text[j])) j++;
    if (text[j] === ",") b = j + 1;
    else {
      let k = a - 1;
      while (k >= 0 && /\s/.test(text[k])) k--;
      if (text[k] === ",") a = k;
      else if (!(text[k] === "{" && text[j] === "}")) return text;
    }
    return text.slice(0, a) + text.slice(b);
  }

  // ───────────────────────── basicConfig 降级与弹窗总控 ─────────────────────────
  function sectionRange(text, at) {
    const start = text.indexOf("{", at);
    if (start < 0) return null;
    let i = start + 1,
      depth = 1,
      inStr = false;
    for (; i < text.length && depth; i++) {
      const ch = text.charCodeAt(i);
      if (inStr) {
        if (ch === 92) i++;
        else if (ch === 34) inStr = false;
      } else if (ch === 34) inStr = true;
      else if (ch === 123) depth++;
      else if (ch === 125) depth--;
    }
    return depth ? null : [start, i];
  }

  function patchBasicConfig(text) {
    const KEYS = [
      "JDHttpToolKit",
      "JDFoundationConfig",
      "JDReact",
      "JDCart",
      "JDSearch",
      "JDUniformRecommend",
      "JDMyJd",
      "JDMessage",
      "JDXView",
      "JDCronet"
    ];
    const ds = text.indexOf('"data":{');
    if (ds < 0) return wholeBasicConfig(text);
    const dr = sectionRange(text, ds + 7);
    if (!dr) return wholeBasicConfig(text);
    const de = dr[1];
    const found = [];
    for (const k of KEYS) {
      const needle = '"' + k + '":{';
      const at = text.indexOf(needle, ds);
      if (at < 0 || at >= de) continue;
      const again = text.indexOf(needle, at + needle.length);
      if (again >= 0 && again < de) return wholeBasicConfig(text);
      const r = sectionRange(text, at + needle.length - 1);
      if (!r || r[1] > de) return wholeBasicConfig(text);
      let sub;
      try {
        sub = JSON.parse(text.slice(r[0], r[1]));
      } catch (_) {
        return wholeBasicConfig(text);
      }
      found.push({ k, r, sub, before: JSON.stringify(sub) });
    }
    if (!found.length) return text;
    for (let a = 1; a < found.length; a++) {
      for (let b = 0; b < a; b++) {
        if (found[a].r[0] < found[b].r[1] && found[b].r[0] < found[a].r[1]) {
          return wholeBasicConfig(text);
        }
      }
    }
    const d = {};
    for (const f of found) d[f.k] = f.sub;
    basicConfig({ data: d });
    found.sort((x, y) => y.r[0] - x.r[0]);
    let out = text,
      changed = false;
    for (const f of found) {
      const now = JSON.stringify(d[f.k]);
      if (now === f.before) continue;
      out = out.slice(0, f.r[0]) + now + out.slice(f.r[1]);
      changed = true;
    }
    return changed ? out : text;
  }

  function wholeBasicConfig(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      return text;
    }
    return parsed && typeof parsed === "object" && basicConfig(parsed) ? JSON.stringify(parsed) : text;
  }

  function basicConfig(o) {
    const d = o.data;
    if (!d || typeof d !== "object") return false;
    if (d.JDHttpToolKit && d.JDHttpToolKit.httpdns) {
      d.JDHttpToolKit.httpdns.httpdns = "0";
      d.JDHttpToolKit.httpdns.dnsvip = "";
    }
    if (d.JDHttpToolKit && d.JDHttpToolKit.dnsvipV6) {
      d.JDHttpToolKit.dnsvipV6.dnsvip_v6 = "";
    }
    const fc = d.JDFoundationConfig;
    if (fc && fc.NetworkConfig) {
      fc.NetworkConfig.encryptTransmission = "0";
      fc.NetworkConfig.encryptFailedThreshold = 1;
    }
    if (fc && fc.PhcEngineConfig) fc.PhcEngineConfig.phcEngineConfig = "0";
    if (d.JDReact && d.JDReact.JDReactDNS) d.JDReact.JDReactDNS.switch = "0";
    if (d.JDCart && d.JDCart.requestEncryption) d.JDCart.requestEncryption.isRequestBodyEncrypt = "0";
    const s = d.JDSearch;
    if (s && s.couponEncryptBodySwitcher) s.couponEncryptBodySwitcher.shouldOpenEncrypt = "0";
    if (s && s.searchRequest) s.searchRequest.isEncryptBody = "0";
    const cc = d.JDUniformRecommend && d.JDUniformRecommend.cacheCardCount;
    if (cc && cc.value && typeof cc.value === "object") cc.value["101"] = "0";
    if (d.JDMyJd && d.JDMyJd.recommendPreloadSwitchV15110) d.JDMyJd.recommendPreloadSwitchV15110.value = "0";
    const msg = d.JDMessage;
    if (msg && msg.socketmonitor) {
      msg.socketmonitor.isSocketEstablishedAhead = 0;
      msg.socketmonitor.isSocketReport = 0;
    }
    if (msg && msg.pushguide) {
      msg.pushguide.popUpTimes = "0";
      msg.pushguide.requestTimes = "0";
      msg.pushguide.pushDialogStyle4 = "0";
    }
    // 关闭京东 XView 启动弹窗与特价气泡引导
    if (d.JDXView) {
      if (d.JDXView.TejiaTabTip && d.JDXView.TejiaTabTip.config) d.JDXView.TejiaTabTip.config.disable = true;
      if (d.JDXView.xviewLaunchReqOptA2) d.JDXView.xviewLaunchReqOptA2.close = 1;
    }
    // 关闭 JDCronet 443 私有加密通道开关，令所有网关接口直接走标准 HTTPS
    if (d.JDCronet) del(d.JDCronet, ["enc_switch", "enc_businessTask"]);
    return true;
  }

  // ───────────────────────── 开屏广告覆写清缓存（清空列表 + 时长归零 + 2099 未生效时间戳 + 1 年拉取冷却） ─────────────────────────
  function start(o) {
    let ch = false;
    for (const k of ["images", "data", "ads", "adList", "splashList"]) {
      if (Array.isArray(o[k]) && o[k].length) {
        o[k] = [];
        ch = true;
      }
    }
    for (const k of ["showTimesDaily", "showTimes", "countdown", "time", "duration"]) {
      if (k in o && o[k] !== 0) {
        o[k] = 0;
        ch = true;
      }
    }
    if ("intervalTime" in o && o.intervalTime !== 31536000) {
      o.intervalTime = 31536000;
      ch = true;
    }
    if ("onlineTime" in o && o.onlineTime !== "2099-12-31 00:00:00") {
      o.onlineTime = "2099-12-31 00:00:00";
      ch = true;
    }
    if ("referralsTime" in o && o.referralsTime !== "2099-12-31 23:59:59") {
      o.referralsTime = "2099-12-31 23:59:59";
      ch = true;
    }
    return ch;
  }

  // ───────────────────────── 首页弹窗、浮层与预载视频净化（保留百宝箱图标与百亿补贴） ─────────────────────────
  function welcomeHome(o) {
    let ch = false;
    if (
      del(o, [
        "promotionTabs",
        "calender",
        "floatLayer",
        "topBgImgBig",
        "pullDownFloor",
        "skinConfig",
        "searchIcon",
        "popupFloor",
        "popWindow",
        "xviewList",
        "xviewFloorList",
        "homePopup",
        "popAlertInfo"
      ])
    ) {
      ch = true;
    }
    // 清空 XView2 H5 弹窗 / 下拉二楼容器
    if (Array.isArray(o.webViewFloorList) && o.webViewFloorList.length) {
      o.webViewFloorList = [];
      ch = true;
    }
    // 清空后台 20MB+ 整段营销视频预下载列表（防 storage.360buyimg.com 抢带宽与本地缓存广告视频）
    if (Array.isArray(o.futureFloorList) && o.futureFloorList.length) {
      o.futureFloorList = [];
      ch = true;
    }
    // 仅移除弹窗、悬浮球、通栏氛围广告图层，100% 保留 dynamicIcon/appcenter/kingkong（京东超市/买药等图标）与 hybrid（百亿补贴/秒杀）
    const DROP_FLOOR_TYPES = new Set([
      "bottomXview",
      "float",
      "floatLayer",
      "photoCeiling",
      "ruleFloat",
      "searchIcon",
      "topRotate",
      "tabBarAtmosphere",
      "xview",
      "popWindow",
      "popup"
    ]);
    if (filt(o, "floorList", (fl) => fl && !DROP_FLOOR_TYPES.has(String(fl.type || "")) && !isAd(fl))) {
      ch = true;
    }
    return ch;
  }

  // 频道活动页弹出浮层净化
  function babelFloors(o) {
    let ch = false;
    if (Array.isArray(o.floatLayerList) && o.floatLayerList.length) {
      o.floatLayerList = [];
      ch = true;
    }
    if ("haveFloatLayer" in o && o.haveFloatLayer) {
      o.haveFloatLayer = false;
      ch = true;
    }
    return ch;
  }

  // 新人红包 / 视频红包弹窗净化
  function newCustomerHb(o) {
    const d = o.data;
    if (!d || typeof d !== "object") return false;
    del(d, [
      "popAlertInfo",
      "popSignInfo",
      "flipDownInfo",
      "layerConfigInfo",
      "layerGoldCoinCapsuleInfo",
      "newCustomerSignPopInfo",
      "popTipInfo",
      "guideDto",
      "interactiveInfoParam"
    ]);
    d.isShow = 0;
    d.popHb = "0";
    d.floatType = 0;
    d.desktopWidgetFlag = false;
    return true;
  }

  // 首页/购物车/消息抽屉推荐流去广告
  function recommend(o) {
    if (/[?&]appid=MessageCenter(?:&|$)/i.test(url)) {
      for (const k of Object.keys(o)) delete o[k];
      Object.assign(o, { code: "0", hasNext: false, wareInfoList: [], floors: [], data: [], list: [] });
      return true;
    }
    if (fid === "uniformRecommend") {
      const isMsg =
        (o.tabTnInfo && JSON.stringify(o.tabTnInfo).includes("recommend_message_tab")) ||
        ("userFlagInfo" in o && "isRetry" in o && "title" in o);
      if (!isMsg) return false;
      o.wareInfoList = [];
      o.tabs = [];
      o.hasNext = false;
      delete o.interactiveTab;
      return true;
    }
    if (fid === "uniformRecommend6") {
      if (!Array.isArray(o.wareInfoList)) return false;
      o.wareInfoList = [];
      o.hasNext = false;
      if ("title" in o) o.title = "";
      if ("dmTitle" in o) o.dmTitle = "";
      return true;
    }
    const home = /^uniformRecommend9[a-z]?$/.test(fid),
      tejia = fid === "uniformRecommend93";
    if (!home && !tejia) return false;
    let ch = false;
    const list = o.wareInfoList;
    if (Array.isArray(list) && list.length) {
      const kept = list.filter((it) => {
        if (!it || isAd(it)) return false;
        if (it.isMonetized === true || it.isMonetized === "true" || it.isMonetized === "True") return false;
        if (String(it.itemType) === "66") return false;
        return true;
      });
      if (kept.length && kept.length !== list.length) {
        o.wareInfoList = kept;
        ch = true;
      }
      if (home) {
        for (const it of o.wareInfoList) {
          if (it && it.jumpUrlType === "rec_mini") {
            delete it.jumpUrlType;
            delete it.jumpDesUrl;
            delete it.isJumpApp;
            ch = true;
          }
        }
      }
    }
    return ch;
  }

  // 我的页净化（100% 保留我的钱包与底部客户服务工具栏，仅清除弹窗、大促横幅、PLUS黑卡推广与底部推荐流）
  function personinfo(o) {
    const DROP = new Set([
      "bigSaleFloor",
      "conciseBigSaleFloor",
      "conciseBigSaleTNFloor",
      "conciseBigSaleFloorTNLarge",
      "newBigSaleFloor",
      "newBigSaleFloorTN",
      "buyOften",
      "newAttentionCard",
      "newStyleAttentionCard",
      "wmAttentionTN",
      "elder_attention",
      "newsFloor",
      "noticeFloor",
      "plusFloor",
      "recommendfloor",
      "recommendFloor",
      "recommendFloorTN",
      "joyFloor",
      "gameFloor",
      "loanFloor"
    ]);
    const POP = [
      "commonPopup",
      "commonPopup_dynamic",
      "floatLayer",
      "equityTips",
      "equityWindows",
      "equityFloatLayer",
      "page_tips",
      "page_windows",
      "vpage_windows",
      "freqCardInfoList",
      "lottieFatigue",
      "lottieFatigueInfo",
      "sidebarXview",
      "dialogXview",
      "tipsXview",
      "newPlusBlackCard",
      "plusBlackCard",
      "studentCard",
      "titleBarIconBubble",
      "titleBarIconBubbleHeadGp",
      "serviceStripInfo"
    ];
    const TN = [
      "bigSaleFloor",
      "newBigSaleFloor",
      "conciseBigSaleFloor",
      "giftInfo",
      "lottieList",
      "lottieFatigue",
      "bannerList",
      "tipsInfo",
      "newsInfo",
      "concisePlusInfo"
    ];
    let ch = false;
    const clean = (floors) => {
      if (!Array.isArray(floors)) return floors;
      const out = [];
      for (const f of floors) {
        if (!f || typeof f !== "object") continue;
        if (DROP.has(String(f.mId || "")) || DROP.has(String(f.refId || ""))) {
          ch = true;
          continue;
        }
        const d = f.data;
        if (d && typeof d === "object") {
          if (del(d, POP)) ch = true;
          if (Array.isArray(d.commonTips) && d.commonTips.length) {
            d.commonTips = [];
            ch = true;
          }
          if (Array.isArray(d.commonWindows) && d.commonWindows.length) {
            d.commonWindows = [];
            ch = true;
          }
          if (d.commentRemindInfo && Array.isArray(d.commentRemindInfo.infos) && d.commentRemindInfo.infos.length) {
            d.commentRemindInfo.infos = [];
            ch = true;
          }
          const td = d.tnData;
          if (td && typeof td === "object") {
            if (td.commentRemindInfo && Array.isArray(td.commentRemindInfo.infos) && td.commentRemindInfo.infos.length) {
              td.commentRemindInfo.infos = [];
              ch = true;
            }
            if (del(td, TN)) ch = true;
          }
          const nav = d.topNavigationBar;
          if (nav && Array.isArray(nav.settingInfos)) {
            for (const s of nav.settingInfos) {
              if (s && s.redDot && s.redDot.bubbleText) {
                delete s.redDot;
                ch = true;
              }
            }
          }
        }
        out.push(f);
      }
      return out;
    };
    if (Array.isArray(o.floors)) o.floors = clean(o.floors);
    if (o.others && Array.isArray(o.others.floors)) o.others.floors = clean(o.others.floors);
    if (del(o, ["titleBarIconBubble", "titleBarIconBubbleHeadGp", "equityTips", "equityWindows", "equityFloatLayer"])) {
      ch = true;
    }
    return ch;
  }

  function payFinish(o) {
    const AD = new Set([
      "pay_finish_waimai_rec_floor",
      "pay_finish_plus_prize_floor",
      "pay_finish_three_gift_floor",
      "pay_finish_pull_weed_floor",
      "pay_finish_nine_box_floor",
      "pay_finish_compress_nineBox_floor",
      "pay_finish_channel_flow_floor",
      "pay_finish_share_growth_floor",
      "recommendfloor",
      "recommendFloor",
      "bannerFloor"
    ]);
    const keep = (f) => f && !AD.has(String(f.mId || f.refId || f.moduleId || f.floorId || "")) && !isAd(f);
    let ch = filt(o, "floors", keep);
    if (o.data && filt(o.data, "floors", keep)) ch = true;
    if (o.result && filt(o.result, "floors", keep)) ch = true;
    return ch;
  }

  function myOrderInfo(o) {
    const AD = new Set([
      "bannerFloor",
      "bpDynamicFloor",
      "plusFloor",
      "recommendfloor",
      "recommendFloor",
      "order_detail_plant_grass",
      "plantGrassFloor",
      "waimaiRecFloor"
    ]);
    return filt(o, "floors", (f) => f && !AD.has(String(f.mId || f.refId || "")));
  }

  function deliverLayer(o) {
    const AD = new Set(["banner", "jdDeliveryBanner", "recommendfloor", "recommendFloor", "order_detail_plant_grass", "plantGrassFloor"]);
    const a = del(o, ["bannerInfo"]);
    return filt(o, "floors", (f) => f && !AD.has(String(f.mId || f.refId || ""))) || a;
  }

  function queryMessages(o) {
    let ch = false;
    const isPromo = (x) =>
      x &&
      (/^(?:Promotion|Interact)$/.test(String(x.tabName)) ||
        String(x.accountType) === "2" ||
        String(x.accountType) === "12" ||
        x.tabId === "1_2" ||
        x.tabId === "1_12");
    if (Array.isArray(o.topTabList)) {
      for (const p of o.topTabList.filter(isPromo)) {
        if (p.bubblesCount || p.redPoint || p.oldBubblesCount || p.oldRedPoint) ch = true;
        p.bubblesCount = 0;
        p.oldBubblesCount = 0;
        p.redPoint = false;
        p.oldRedPoint = false;
        if ("msgTitle" in p) p.msgTitle = "";
      }
    }
    if (o.activityCard) {
      o.activityCard = null;
      ch = true;
    }
    if (o.harmonyShowTabFeeds === true) {
      o.harmonyShowTabFeeds = false;
      ch = true;
    }
    return ch;
  }

  function accountButton(o) {
    if (
      !Array.isArray(o.button) ||
      !o.button.some((b) => b && (/rights\.m\.jd\.com/.test(String(b.landPageUrl || "")) || b.name === "权益中心"))
    ) {
      return false;
    }
    o.button = null;
    return true;
  }

  function msgConfig(o) {
    const ab = o.abtestResultMap;
    let ch = false;
    if (ab && ab.feedStickyBottom && ab.feedStickyBottom.result && ab.feedStickyBottom.result.hitFeedStickyBottom === "1") {
      ab.feedStickyBottom.result.hitFeedStickyBottom = "0";
      ch = true;
    }
    if (ab && ab.feedHeightTest && ab.feedHeightTest.result && ab.feedHeightTest.result.feedHeight !== "0") {
      ab.feedHeightTest.result.feedHeight = "0";
      ch = true;
    }
    return ch;
  }

  function cart(o) {
    if (!o.cartInfo || typeof o.cartInfo !== "object") return false;
    let ch = del(o, ["emptyCartRecommendFloor"]);
    if (o.coupon && typeof o.coupon === "object" && o.coupon.couponId) {
      delete o.coupon;
      ch = true;
    }
    if (o.cartInfo.isShieldBottomRecommFlag === false) {
      o.cartInfo.isShieldBottomRecommFlag = true;
      ch = true;
    }
    return ch;
  }

  function hotSearchTerms(o) {
    if (!Array.isArray(o.data) || !o.data.length) return false;
    o.data = [];
    return true;
  }

  function shareBubble(o) {
    const d = o.data;
    if (!d || typeof d !== "object" || !d.bubbleTextContent) return false;
    d.bubbleTextContent = "";
    d.redDotStatus = 0;
    d.hitActivity = false;
    d.isHitActivity = false;
    return true;
  }

  function orderListGuide(o) {
    const d = o.data;
    if (!d || typeof d !== "object" || !d.guide || typeof d.guide !== "object" || !Object.keys(d.guide).length) {
      return false;
    }
    d.guide = {};
    return true;
  }

  function tabHomeInfo(o) {
    return o.result ? del(o.result, ["iconInfo", "roofTop"]) : false;
  }

  function floorDataForColor(o) {
    if (!o.CHANNEL_FLOOR_RES || !o.CHANNEL_FLOOR_RES.itemDataMap) return false;
    o.CHANNEL_FLOOR_RES.itemDataMap = {};
    return true;
  }
}

try {
  jdAdblock();
} catch (_) {
  $done({});
}
