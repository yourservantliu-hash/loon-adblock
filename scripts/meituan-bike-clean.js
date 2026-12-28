/**
 * meituan-bike-clean.js — 美团单车（骑行）还车订单详情页弹窗广告与横幅精准净化脚本
 * 作用：
 *   1. bike.meituan.com/api/ads-hermes/*（resourceList / slot / popup 等）：
 *      - 保留地图页正常骑行运营提示（禁停区公告、停车点、服务区、头盔/安全提示）；
 *      - 精准剥离还车结算页（订单详情）中央模态弹窗广告（如“送你8折打车券！骑行用户专属”）与底部商业横幅广告（如“深圳粤菜五折起”）。
 *   2. bike.meituan.com/api/ride/core/std/querySettePage.do 等结算详情接口：
 *      - 100% 保留订单金额、行程轨迹、保险保障、评价及底部“全部行程/去骑车”按钮，仅剔除内嵌广告弹窗/横幅槽位。
 */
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

  // 正常骑行运营公告白名单（绝不误删禁停区/服务区/停车点/头盔锁公告）
  const SAFE_OPS_NOTICE_RE = /禁停|违停|停车点|停车区|还车区|运营区|服务区|头盔|故障|安全提示|扣费说明|调度费/;
  // 商业广告与还车营销弹窗特征
  const AD_PROMO_RE = /打车券|限时领|专属|五折|折起|立即抢购|领券|红包|抽奖|特惠券|补贴券|神券|外卖券|美食|优惠券/;
  const AD_SLOT_KEY_RE = /^(?:ads?|adInfo|adList|adBanner|adPopup|adSlot|adSlots|bannerAd|bannerAds|popupAd|popupAds|popWindow|popupWindow|popupInfo|popupList|modalAd|dialogAd|marketingPopup|marketingBanner|marketingSlot|operationPopup|couponPopup|dspAd|platinumAd|midasAd|cpmAd|cpcAd)$/i;

  function isOperationalNotice(item) {
    if (!item || typeof item !== "object") return false;
    const raw = JSON.stringify(item);
    return SAFE_OPS_NOTICE_RE.test(raw) && !AD_PROMO_RE.test(raw) && !item.adId && !item.isAd && !item.adMark;
  }

  function isCommercialAdItem(item) {
    if (!item || typeof item !== "object") return false;
    if (isOperationalNotice(item)) return false;
    if (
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
    const typeStr = String(
      item.type || item.slotType || item.resourceType || item.showType || item.bizType || item.scene || item.position || ""
    ).toLowerCase();
    if (/popup|modal|dialog|alert|interstitial|splash|float|ad|banner|coupon_pop|settle_pop|order_detail/.test(typeStr)) {
      return true;
    }
    const raw = JSON.stringify(item);
    if (raw.includes('"广告"') || raw.includes("bizad") || raw.includes("adunion") || AD_PROMO_RE.test(raw)) {
      return true;
    }
    return false;
  }

  function cleanHermesNode(node, depth) {
    if (depth > 6 || !node || typeof node !== "object") return false;
    let changed = false;

    if (Array.isArray(node)) {
      const before = node.length;
      const kept = node.filter((el) => !isCommercialAdItem(el));
      if (kept.length !== before) {
        node.length = 0;
        for (const k of kept) node.push(k);
        changed = true;
      }
      for (const el of node) {
        if (cleanHermesNode(el, depth + 1)) changed = true;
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
        } else if (val && typeof val === "object" && Object.keys(val).length > 0) {
          node[key] = null;
          changed = true;
          continue;
        }
      }
      // 针对按广告位编码分组的 resourceMap / slotMap
      if (Array.isArray(val)) {
        const before = val.length;
        const kept = val.filter((el) => !isCommercialAdItem(el));
        if (kept.length !== before) {
          node[key] = kept;
          changed = true;
        }
        for (const el of node[key]) {
          if (cleanHermesNode(el, depth + 1)) changed = true;
        }
      } else if (val && typeof val === "object") {
        if (isCommercialAdItem(val) && !("code" in val && "data" in val)) {
          delete node[key];
          changed = true;
        } else if (cleanHermesNode(val, depth + 1)) {
          changed = true;
        }
      }
    }
    return changed;
  }

  function cleanSettlePage(root) {
    if (!root || typeof root !== "object") return false;
    let changed = false;
    const targets = [root, root.data, root.result];
    for (const t of targets) {
      if (!t || typeof t !== "object" || Array.isArray(t)) continue;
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

  let modified = false;
  if (/\/ads-hermes\//i.test(url)) {
    // 若 URL 参数明确属于订单结算/还车完成场景，清空非运营公告的所有资源位
    modified = cleanHermesNode(obj.data !== undefined ? obj.data : obj, 0);
  } else if (/querySettePage\.do/i.test(url)) {
    modified = cleanSettlePage(obj);
  } else {
    modified = cleanHermesNode(obj.data !== undefined ? obj.data : obj, 0);
  }

  if (modified) {
    $done({ body: JSON.stringify(obj) });
  } else {
    $done({});
  }
})();
