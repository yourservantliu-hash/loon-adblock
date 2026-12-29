// meituan-bike-clean.js — 美团单车（美团 App 骑车频道 & 微信小程序）首页、还车结算页弹窗与横幅精准净化脚本
// 覆盖接口：
//   1. bike.meituan.com/api/v3/recommend/home/v3：清空骑车首页卖卡/横幅广告槽位，保留正常功能字段。
//   2. bike.meituan.com/api/v3/recommend/settle/v2：
//      - 清空还车「订单详情」页中央弹窗（如“新人专享 限时补贴 租金低至3.3元/天 通勤月租券”）、商业横幅（如“深圳粤菜 优惠福利”）及底部“目的地的人也喜欢 广告”推荐流。
//   3. bike.meituan.com/api/ads-hermes/resourceList（及 slot / popup）：
//      - 严格保留地图页正常骑行运营公告（禁停区、违停、停车点、服务区、头盔锁、扣费/调度费说明）；
//      - 彻底剥离第三方联盟广告（ADS_STRATEGY / 微信 adunit）及美团自营电单车月租券/买卡弹窗与空广告壳。
//   4. bike.meituan.com/api/ride/core/std/querySettlePage（兼容 querySettePage.do）：
//      - 100% 保留行程轨迹、费用、骑行保险、评价与“全部行程/去骑车”按钮，仅剥离内嵌弹窗/横幅广告字段。
(() => {
  "use strict";

  if (typeof $response === "undefined" || !$response || typeof $response.body !== "string" || !$response.body) {
    $done({});
    return;
  }

  const url = (typeof $request !== "undefined" && $request && $request.url) ? String($request.url) : "";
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

  // 正常骑行安全与运营公告白名单（绝不误删禁停区/服务区/停车点/头盔锁提示）
  const SAFE_OPS_NOTICE_RE = /禁停|违停|停车点|停车区|还车区|运营区|服务区|头盔|故障|安全提示|扣费说明|调度费/;

  // 商业外投广告 + 美团骑车自营还车买券/立减金/租电动车补贴弹窗特征
  const AD_PROMO_RE = /骑行福利|立即领取|立减金|福利金|现金券|膨胀金|限时补贴|新人专享|租金低至|月租券|通勤月租|超值租|租电动车|特惠购卡|骑行卡|周卡|月卡|次卡|买券|打车券|限时领|专属|五折|折起|立即抢购|领券|红包|抽奖|特惠券|补贴券|神券|外卖券|美食|优惠券|优惠福利|点击查看|目的地的人也喜欢/;

  const AD_SLOT_KEY_RE = /^(?:ads?|adInfo|adList|adBanner|adPopup|adSlot|adSlots|adsResource|adsHomeBannerS|adsHomeBannerAd|adsHomeBannerPremium|adsHomeBannerDaily|marketingSale|bannerAd|bannerAds|popupAd|popupAds|popWindow|popupWindow|popupInfo|popupList|modalAd|dialogAd|marketingPopup|marketingBanner|marketingSlot|marketingInfo|operationPopup|couponPopup|subsidyPopup|recommendAds|recommendModules|guessYouLike|destinationRecommend|dspAd|platinumAd|midasAd|cpmAd|cpcAd)$/i;

  const CHILD_ARRAY_KEYS = new Set([
    "infos",
    "slots",
    "items",
    "list",
    "children",
    "modules",
    "resourceList",
    "resources",
    "cards",
    "sections",
  ]);

  function isPlainObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }

  function upper(v) {
    return typeof v === "string" ? v.trim().toUpperCase() : "";
  }

  // 仅提取当前节点自身字段文本（排除子列表数组，避免父容器因混合了禁停区公告与子广告而被整块误判）
  function ownSummaryText(item) {
    const parts = [];
    for (const k of Object.keys(item)) {
      if (CHILD_ARRAY_KEYS.has(k)) continue;
      const v = item[k];
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
        parts.push(`${k}:${v}`);
      } else if (isPlainObject(v)) {
        parts.push(JSON.stringify(v));
      }
    }
    return parts.join(" | ");
  }

  function isOperationalNotice(item) {
    if (!isPlainObject(item)) return false;
    if (upper(item.strategyType) === "ADS_STRATEGY" || upper(item.source) === "TENG_XUN_WEI_XIN") return false;
    if (item.adId != null || item.isAd === true || item.isAd === 1 || item.adMark != null) return false;
    const raw = ownSummaryText(item);
    return SAFE_OPS_NOTICE_RE.test(raw) && !AD_PROMO_RE.test(raw);
  }

  function isAdOrPromoItem(item, inSettleScene) {
    if (!isPlainObject(item)) return false;
    if (isOperationalNotice(item)) return false;

    const hasChildArray =
      Array.isArray(item.infos) ||
      Array.isArray(item.slots) ||
      Array.isArray(item.items) ||
      Array.isArray(item.list) ||
      Array.isArray(item.resourceList) ||
      Array.isArray(item.modules);

    const source = upper(item.source);
    const strategy = upper(item.strategyType);
    const slotId = typeof item.slotId === "string" ? item.slotId.trim() : "";

    if (
      source === "TENG_XUN_WEI_XIN" ||
      strategy === "ADS_STRATEGY" ||
      /^adunit-/i.test(slotId) ||
      item.isAd === true ||
      item.isAd === 1 ||
      item.adFlag === true ||
      item.adFlag === 1 ||
      item.adId != null ||
      item.adMark != null ||
      item.adLabel != null ||
      item.dspInfo != null ||
      item.cpmInfo != null ||
      item.chargeInfo != null
    ) {
      return true;
    }

    const ownRaw = ownSummaryText(item);
    if (
      ownRaw.includes(":广告") ||
      ownRaw.includes('"广告"') ||
      ownRaw.includes("/bizad/") ||
      ownRaw.includes("/adunion/") ||
      ownRaw.includes("goodsawardpic") ||
      AD_PROMO_RE.test(ownRaw)
    ) {
      return true;
    }

    // 若是纯父级容器（携带 infos / resourceList 等子数组且自身无广告标记），交给递归逐项过滤子元素
    if (hasChildArray) {
      return false;
    }

    // 还车结算页（settle/v2）中所有非运营安全提示的营销/弹窗/横幅叶子资源一律清空
    if (inSettleScene && (source === "MOBIKE" || source === "MEITUAN" || item.slotId != null || item.resourceId != null)) {
      return true;
    }

    const typeStr = String(
      item.type || item.slotType || item.resourceType || item.showType || item.bizType || item.scene || item.position || ""
    ).toLowerCase();
    if (/popup|modal|dialog|alert|interstitial|splash|float|ad|banner|coupon|subsidy|settle|order_detail|recommend_poi/.test(typeStr)) {
      return true;
    }

    return false;
  }

  function hasNonEmptyInfos(value) {
    if (Array.isArray(value)) {
      return value.some((el) => hasNonEmptyInfos(el));
    }
    return value !== null && value !== undefined;
  }

  function cleanInfosArray(arr, inSettleScene) {
    const out = [];
    let changed = false;
    for (const item of arr) {
      if (isAdOrPromoItem(item, inSettleScene)) {
        changed = true;
        continue;
      }
      if (Array.isArray(item)) {
        const nested = cleanInfosArray(item, inSettleScene);
        if (nested.changed) changed = true;
        if (nested.value.length > 0) {
          out.push(nested.value);
        } else if (item.length > 0) {
          changed = true;
        }
        continue;
      }
      if (isPlainObject(item) && cleanDeepNode(item, 1, inSettleScene)) {
        changed = true;
      }
      out.push(item);
    }
    return { value: out, changed };
  }

  function cleanDeepNode(node, depth, inSettleScene) {
    if (depth > 7 || !node || typeof node !== "object") return false;
    let changed = false;

    if (Array.isArray(node)) {
      const res = cleanInfosArray(node, inSettleScene);
      if (res.changed) {
        node.length = 0;
        for (const k of res.value) node.push(k);
        changed = true;
      }
      return changed;
    }

    for (const key of Object.keys(node)) {
      const val = node[key];
      if (AD_SLOT_KEY_RE.test(key)) {
        if (Array.isArray(val) && val.length > 0) {
          node[key] = [];
          changed = true;
          continue;
        } else if (isPlainObject(val) && Object.keys(val).length > 0) {
          node[key] = null;
          changed = true;
          continue;
        }
      }

      if (key === "infos" && Array.isArray(val)) {
        const res = cleanInfosArray(val, inSettleScene);
        if (res.changed) {
          node[key] = res.value;
          changed = true;
        }
        continue;
      }

      if (Array.isArray(val)) {
        const res = cleanInfosArray(val, inSettleScene);
        if (res.changed) {
          node[key] = res.value;
          changed = true;
        }
        // 清理空广告资源壳（防止订单详情页留下空白占位框）
        if (Array.isArray(node[key])) {
          const pruned = node[key].filter((el) => {
            if (isPlainObject(el) && Array.isArray(el.infos)) {
              return hasNonEmptyInfos(el.infos);
            }
            return true;
          });
          if (pruned.length !== node[key].length) {
            node[key] = pruned;
            changed = true;
          }
        }
      } else if (isPlainObject(val)) {
        if (isAdOrPromoItem(val, inSettleScene) && !("code" in val && "data" in val)) {
          node[key] = null;
          changed = true;
        } else if (cleanDeepNode(val, depth + 1, inSettleScene)) {
          changed = true;
        }
      }
    }
    return changed;
  }

  function cleanHomeRecommend(root) {
    let changed = false;
    const data = isPlainObject(root.data) ? root.data : root;
    if (!isPlainObject(data)) return false;
    if (data.marketingSale !== null && data.marketingSale !== undefined) {
      data.marketingSale = null;
      changed = true;
    }
    for (const k of ["adsHomeBannerS", "adsHomeBannerAd", "adsHomeBannerPremium", "adsHomeBannerDaily"]) {
      if (Array.isArray(data[k]) && data[k].length > 0) {
        data[k] = [];
        changed = true;
      } else if (isPlainObject(data[k])) {
        data[k] = [];
        changed = true;
      }
    }
    if (cleanDeepNode(data, 0, false)) changed = true;
    return changed;
  }

  function cleanSettleRecommend(root) {
    let changed = false;
    const data = isPlainObject(root.data) ? root.data : null;
    if (data) {
      // settle/v2 核心广告与「目的地的人也喜欢」模块彻底清空
      for (const k of [
        "adsResource",
        "recommendList",
        "poiList",
        "feedList",
        "dealList",
        "guessYouLike",
        "destinationRecommend",
        "banners",
        "popups",
        "couponList",
      ]) {
        if (Array.isArray(data[k]) && data[k].length > 0) {
          data[k] = [];
          changed = true;
        } else if (isPlainObject(data[k])) {
          data[k] = null;
          changed = true;
        }
      }
      if (cleanDeepNode(data, 0, true)) changed = true;
    } else {
      changed = cleanDeepNode(root, 0, true);
    }
    return changed;
  }

  function cleanSettleOrderPage(root) {
    let changed = false;
    for (const t of [root, root.data, root.result]) {
      if (!isPlainObject(t)) continue;
      for (const k of Object.keys(t)) {
        if (AD_SLOT_KEY_RE.test(k)) {
          if (Array.isArray(t[k]) && t[k].length > 0) {
            t[k] = [];
            changed = true;
          } else if (t[k] != null) {
            t[k] = null;
            changed = true;
          }
        }
      }
    }
    return changed;
  }

  function disableBikeMscShark(root) {
    let changed = false;

    function patchCustomerObj(node) {
      if (!isPlainObject(node)) return false;
      let hit = false;
      for (const k of ["mmpRequestShark", "enableShark", "useShark", "requestShark", "sharkEnable"]) {
        if (typeof node[k] === "boolean" && node[k] === true) {
          node[k] = false;
          hit = true;
        } else if (node[k] === 1 || node[k] === "1" || node[k] === "true") {
          node[k] = typeof node[k] === "number" ? 0 : node[k] === "true" ? "false" : "0";
          hit = true;
        }
      }
      if (typeof node.disAbleXXShark === "number" && node.disAbleXXShark !== 1) {
        node.disAbleXXShark = 1;
        hit = true;
      }
      if (isPlainObject(node.customer) && patchCustomerObj(node.customer)) hit = true;
      if (isPlainObject(node.targetPathPrefetch)) {
        for (const pk of Object.keys(node.targetPathPrefetch)) {
          if (patchCustomerObj(node.targetPathPrefetch[pk])) hit = true;
        }
      }
      return hit;
    }

    function walkMsc(node, depth, insideBike) {
      if (depth > 8 || !node || typeof node !== "object") return false;
      let hit = false;
      if (Array.isArray(node)) {
        for (const el of node) {
          if (walkMsc(el, depth + 1, insideBike)) hit = true;
        }
        return hit;
      }
      const appIdStr = String(node.appId || node.mscAppId || node.packageName || node.appName || "");
      const isBikeScope =
        insideBike ||
        appIdStr === "7122f6e193de47c1" ||
        /bike|mobike|ride/i.test(appIdStr) ||
        "bike_mp_config" in node ||
        "targetPathPrefetch" in node ||
        "mmpRequestShark" in node ||
        "disAbleXXShark" in node;

      if (isBikeScope && patchCustomerObj(node)) hit = true;

      for (const k of Object.keys(node)) {
        const v = node[k];
        const childBike = isBikeScope || /bike|mobike|msc|prefetch/i.test(k);
        if (typeof v === "string" && childBike && (v.includes("Shark") || v.includes("shark"))) {
          try {
            const parsed = JSON.parse(v);
            if (parsed && typeof parsed === "object" && walkMsc(parsed, depth + 1, true)) {
              node[k] = JSON.stringify(parsed);
              hit = true;
            }
          } catch (_) {}
        } else if (v && typeof v === "object") {
          if (walkMsc(v, depth + 1, childBike)) hit = true;
        }
      }
      return hit;
    }

    if (walkMsc(root, 0, /from=bike_mp_config|mall_wxapp_init_config|bike-exp\.meituan\.net/i.test(url))) {
      changed = true;
    }
    return changed;
  }

  let modified = false;
  try {
    if (/(?:portal-portm\.meituan\.com\/horn|(?:dd\.meituan\.com|ddplus\.meituan\.net)\/config\/msc\/)/i.test(url)) {
      modified = disableBikeMscShark(obj);
    } else if (/\/recommend\/home\//i.test(url)) {
      modified = cleanHomeRecommend(obj);
    } else if (/\/recommend\/settle\//i.test(url)) {
      modified = cleanSettleRecommend(obj);
    } else if (/querySett?lePage/i.test(url)) {
      modified = cleanSettleOrderPage(obj);
    } else if (/\/ads-hermes\//i.test(url)) {
      const inSettle = /settle|order|finish|end_?ride|lock/i.test(url);
      modified = cleanDeepNode(obj.data !== undefined ? obj.data : obj, 0, inSettle);
    } else {
      modified = cleanDeepNode(obj.data !== undefined ? obj.data : obj, 0, true);
    }
    if (modified) {
      $done({ body: JSON.stringify(obj) });
      return;
    }
  } catch (_) {}

  $done({});
})();
