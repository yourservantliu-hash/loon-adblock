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
    "615", "616", "618", "629", "690", "727", "793", "894", "899", "954",
    "958", "1018", "1028", "1137", "1140", "1162", "1235", "1273", "1275",
    "1308", "1316", "1332", "1340", "1354", "1371", "1372", "1391", "1410",
    "1428", "1431", "1471", "1498", "1524", "1525", "1555", "1562", "1638",
    "1788", "1827", "1852", "1856", "1893", "1910", "1933", "1938", "2008",
    "2069", "2090", "2114", "2115", "2117", "2121", "2125", "2163", "2166",
    "2189", "2190", "2241", "2253", "2260", "2279", "2288", "2351", "2364",
    "2373", "2415", "2461", "2466", "2467", "2468", "2485", "2491", "2506",
    "2575", "2621", "2656", "2660", "2714", "2719", "2721", "2740", "2741",
    "2748", "2756", "2781", "2787", "2788", "2794", "2823", "2832", "2833",
  ]);

  // 严格白名单机制：nbnetflow.ads 体系中仅 1329（我的/设置页列表，materialId=39017）与 1287（设置页子项）为正常功能配置，
  // 其余所有坑位（除 553/555 开屏禁播指令与 1789/1802/2643 竞价关闭开关外）一律清空，彻底封死未知坑位（如 555 预加载开屏）写入磁盘缓存！
  const WHITELIST_FUNC_PITS = new Set(["1329", "1287"]);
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
        if (list.length > 10) list = list.slice(-10);
        $persistentStore.write(JSON.stringify(list), UID_STORE_KEY);
      }
    } catch (_) {}
  }

  captureSelfUidLocally();

  const url = (typeof $request !== "undefined" && $request && $request.url) ? String($request.url) : "";

  // 请求阶段（0ms 本地短路）：针对开屏竞价请求（553/555）、竞价总控开关（1789/1802/2643）及单坑位广告请求，直接在本地秒回
  if (typeof $response === "undefined") {
    const hdrs = (typeof $request !== "undefined" && $request && $request.headers && typeof $request.headers === "object")
      ? $request.headers
      : {};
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

    const apiMatch = url.match(/\/(?:gw|h5)\/(mtop\.[a-z0-9._]+)\//i);
    const apiName = apiMatch && apiMatch[1] ? apiMatch[1] : "mtop.cainiao.guoguo.nbnetflow.ads.show.cn";

    function replyMockResult(resultArr) {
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
            data: { result: resultArr },
            ret: ["SUCCESS::调用成功"],
            v: "1.0",
          }),
        },
      });
    }

    if (reqPit === "553" || reqPit === "555") {
      replyMockResult([
        {
          id: "69791",
          pitId: reqPit,
          materialContentMapper: {
            adxContentTag: "invalid_preloaded_ads",
            forbidSplashAdInfo: {
              reason: null,
              forbid: "true",
              class: "com.cainiao.adx.api.domain.response.ForbidSplashAdInfo",
            },
          },
        },
      ]);
      return;
    }

    // 关键修复：请求阶段必须原样下发客户端 RTB 竞价总控关闭指令（若返回空数组 result:[] 会导致客户端默认开启第三方美团/京东/灵聚 DSP 竞价缓存开屏）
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
      (m.bgImg && m.advRecGmtModifiedTime) ||
      FORBID_GROUP_IDS.has(String(m.group_id || "")) ||
      m.bizType === "popup" ||
      m.subBizType === "couponPopup" ||
      m.subBizType === "venueMultiPool" ||
      m.showType === "checkboxSelectAlert" ||
      (m.alertMode !== null && m.alertMode !== undefined && m.alertMode !== false && m.alertMode !== "") ||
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
    return [
      {
        id: "69791",
        pitId: String(pitKey || "553"),
        materialContentMapper: {
          adxContentTag: "invalid_preloaded_ads",
          forbidSplashAdInfo: {
            reason: null,
            forbid: "true",
            class: "com.cainiao.adx.api.domain.response.ForbidSplashAdInfo",
          },
        },
      },
    ];
  }

  function buildControlPitItem(pitKey) {
    if (pitKey === "553" || pitKey === "555") return buildForbidSplashArray(pitKey)[0];
    if (pitKey === "1789") return { pitId: "1789", materialContentMapper: { biddingSwitch: "false" } };
    if (pitKey === "1802") return { pitId: "1802", materialContentMapper: { isForbid: "true" } };
    if (pitKey === "2643") return { pitId: "2643", materialContentMapper: { clientBiddingEnabled: "false" } };
    return null;
  }

  function cleanNbSlotArray(slotKey, arr) {
    if (!Array.isArray(arr)) return [];
    const ctrl = buildControlPitItem(slotKey);
    if (ctrl) return [ctrl];
    // 严格白名单：仅放行设置页 / 我的页正常菜单项（1329 / 1287 / materialId=39017），其余所有 mshow / batch.show 预加载与营销槽位一律置空！
    const filtered = arr.filter((it) => {
      if (!it || typeof it !== "object") return false;
      const p = pitOf(it) || slotKey;
      const isFuncWhitelisted = WHITELIST_FUNC_PITS.has(p) || String(it.materialId || "") === "39017";
      if (!isFuncWhitelisted) return false;
      return !isAdMaterial(it);
    });
    for (const it of filtered) {
      if (it?.materialContentMapper?.show_tips_content) {
        it.materialContentMapper.show_tips_content = "";
      }
    }
    return filtered;
  }

  // 逐项处理混合坑位扁平数组（修复混合数组中 553 排第一误删 1329，或 1329 排第一漏发 553/1789 禁播与关竞价指令的边界缺陷）
  function cleanFlatResultArray(arr) {
    const out = [];
    const emittedControlPits = new Set();
    for (const it of arr) {
      if (!it || typeof it !== "object") continue;
      const p = pitOf(it);
      const ctrl = buildControlPitItem(p);
      if (ctrl) {
        if (!emittedControlPits.has(p)) {
          emittedControlPits.add(p);
          out.push(ctrl);
        }
        continue;
      }
      const isFuncWhitelisted = WHITELIST_FUNC_PITS.has(p) || String(it.materialId || "") === "39017";
      if (!isFuncWhitelisted || isAdMaterial(it)) continue;
      if (it?.materialContentMapper?.show_tips_content) {
        it.materialContentMapper.show_tips_content = "";
      }
      out.push(it);
    }
    try {
      const hdrs = (typeof $request !== "undefined" && $request && $request.headers) || {};
      for (const hk of Object.keys(hdrs)) {
        if (hk.toLowerCase() === "nbnetflow-pit" && hdrs[hk]) {
          for (const rawSeg of String(hdrs[hk]).split(",")) {
            const rp = rawSeg.trim().split("#")[0];
            const ctrl = buildControlPitItem(rp);
            if (ctrl && !emittedControlPits.has(rp)) {
              emittedControlPits.add(rp);
              out.push(ctrl);
            }
          }
          break;
        }
      }
    } catch (_) {}
    return out;
  }

  function handleNbnetflowAds() {
    const apiName = String(obj.api || "");
    if (apiName.startsWith("mtop.cainiao.guoguo.nbnetflow.ads.index") || url.includes("nbnetflow.ads.index")) {
      obj.data = { result: [] };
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

    let touched = false;
    for (const key of Object.keys(obj.data)) {
      const slot = key.split("#")[0];
      if (Array.isArray(obj.data[key])) {
        const cleaned = cleanNbSlotArray(slot, obj.data[key]);
        if (cleaned.length > 0 || buildControlPitItem(slot) !== null) {
          obj.data[key] = cleaned;
        } else {
          obj.data[key] = [];
        }
        touched = true;
      } else {
        delete obj.data[key];
        touched = true;
      }
    }
    return touched;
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

    // 2025/2026 数组协议结构（pageId=1100 mergeV2 等）
    if (Array.isArray(root)) {
      const dropTypes = new Set(["banner_area_2025", "new_user_award_2025"]);
      const dropKeys = new Set(["todo", "newcomer"]);
      const next = [];
      for (const sec of root) {
        if (sec && typeof sec === "object") {
          const secKey = String(sec.key || "");
          const cfgType = String(sec?.config?.type || "");
          if (dropKeys.has(secKey) || dropTypes.has(cfgType)) {
            changed = true;
            continue;
          }
          if ((secKey === "header" || cfgType === "search_2025") && Array.isArray(sec?.data?.search?.data?.data?.items)) {
            if (sec.data.search.data.data.items.length > 0) {
              sec.data.search.data.data.items = [];
              changed = true;
            }
          } else if ((secKey === "app" || cfgType === "icons_2025") && sec.data && typeof sec.data === "object") {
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
      // “我的”页面（含 header & order 或 page.fetch.cn 顶层营销字段）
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
      } else if (url.includes("page.fetch.cn")) {
        for (const k of ["banner", "activity", "vip", "asset"]) {
          if (k in root) {
            delete root[k];
            changed = true;
          }
        }
      }
    }
    return changed;
  }

  function handleLegacyEndpoints() {
    if (url.includes("mtop.cainiao.nbpresentation.pickup.empty.page.get")) {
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
      url.includes("mtop.cainiao.nbpresentation.protocol.homepage.get") ||
      url.includes("mtop.cainiao.nbpresentation.homepage.merge.get")
    ) {
      const list = obj?.data?.result?.dataList;
      if (!Array.isArray(list)) return false;
      const beforeLen = list.length;
      let innerTouched = false;
      obj.data.result.dataList = list.filter((it) => {
        const t = String(it?.type || "");
        if (t.includes("banner_area") || t.includes("promotion") || t === "big_banner_area_v870" || t === "todo_list_v860") {
          return false;
        }
        if (t.includes("kingkong") && Array.isArray(it?.bizData?.items)) {
          for (const k of it.bizData.items) {
            if (k && typeof k === "object" && (k.rightIcon != null || k.bubbleText != null)) {
              k.rightIcon = null;
              k.bubbleText = null;
              innerTouched = true;
            }
          }
        } else if (t.includes("icons_scroll") && it?.bizData && Array.isArray(it.bizData.items) && it.bizData.items.length > 0) {
          it.bizData.items = [];
          innerTouched = true;
        }
        return true;
      });
      return innerTouched || obj.data.result.dataList.length !== beforeLen;
    }
    if (url.includes("mtop.nbfriend.message.conversation.list")) {
      if (Array.isArray(obj?.data?.data)) {
        obj.data.data = obj.data.data.filter((i) => String(i?.conversationId || "").includes("logistic_message"));
        return true;
      }
      return false;
    }
    if (url.includes("mtop.cainiao.tdbuyer.cvr.user.strategy")) {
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
    if (url.includes("mtop.cainiao.lde.detail.ordercode.mailno.rescode.get")) {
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
    if (url.includes("nbnetflow.ads")) {
      modified = handleNbnetflowAds();
    } else if (url.includes("tdwxgateway.ads.show")) {
      modified = handleTdwxAds();
    } else if (url.includes("e2e.engine.page.fetch") || url.includes("bff.engine.home.main")) {
      modified = handleE2ePageFetch();
    } else {
      modified = handleLegacyEndpoints();
    }
    if (modified) {
      $done({ body: JSON.stringify(obj) });
      return;
    }
  } catch (_) {}

  $done({});
})();
