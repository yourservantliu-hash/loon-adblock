// meituan-bike-clean.js — 美团单车（美团 App 骑车 MSC 小程序 / H5 订单页 / 微信小程序）全链路还车弹窗与横幅净化脚本
// 四层纵深净化覆盖：
//   1. bike-exp.meituan.net/appconfig/(h5/)?experimentConfigs_(wx|ios|h5).json：
//      - 强制开启官方「订单页禁用 DSP 外投广告」开关（mmp_rcf_order_disable_dsp_0520 / wx_disable_iOS_insertAD_0613 -> TEST_GROUP 100% 桶位）；
//      - 强制关闭小程序遮罩弹窗与卖卡挽留实验（cover_ad_mp_1217 / wx_interstitial_ad_0822 / mmp_rcf_preload_guangping_0616 /
//        mmp_rcf_gp_setdata_0711 / order_keep_dialog_* / *new_bike_promotion_0210 / flashsale_card_1222 等 -> CONTROL_GROUP 100% 桶位）；
//      - 100% 不触碰蓝牙、扫码、开关锁、定位、地图与安全请求实验，零副作用。
//   2. portal-portm.meituan.com/horn（bike_mp_config / mtbike_switch / mall_wxapp_init_config）与 MSC checkList：
//      - 关闭插屏/自动生效卡弹窗与卖卡挂件（closeCardAutoEffectDialog=true, closeWxRidingInsertAd=true, marketingKeepDialogTest=false），并引导 API 降级 HTTPS。
//   3. bike.meituan.com/mtbike/order(_new)?/ HTML 响应：
//      - 注入轻量级 CSS 与 XHR 短路补丁，隐藏还车弹窗/横幅/推荐流容器（.order-active-pop-wrap / .mbk-third-party-wrap / .order-resource / #mt-recommend），100% 保留地图轨迹、费用、保险与操作按钮。
//   4. bike.meituan.com/api/(ads-hermes/resourceList | v3/recommend/home | v3/recommend/settle | querySettlePage | bikemarketing/sale)：
//      - 精准剥离 spotId 34（还车中央弹窗：广平 GUANG_PING / 快手 KUAI_SHOU / 骑行福利券）、spotId 77（商业横幅）、spotId 87（目的地的人也喜欢 CAI_XI_FEED / GUANG_PING_FEED）及 adsMission 任务卡，严格保留地图禁停区/运营区安全公告。
(() => {
  "use strict";

  if (typeof $response === "undefined" || !$response || typeof $response.body !== "string" || !$response.body) {
    $done({});
    return;
  }

  const url = (typeof $request !== "undefined" && $request)
    ? String($request.url || ($request.headers && ($request.headers[":path"] || $request.headers[":Path"])) || "")
    : "";
  const headers = ($response && $response.headers && typeof $response.headers === "object") ? $response.headers : {};
  const contentType = String(headers["Content-Type"] || headers["content-type"] || "");
  const rawBody = $response.body;

  // 层级 A：H5 订单详情页 HTML 注入兜底（仅隐藏广告组件并短路 ads-hermes/resourceList 与 recommend/settle XHR）
  if (/\/mtbike\/order(?:_new)?\//i.test(url) && (/text\/html/i.test(contentType) || /<!DOCTYPE\s+html|<html[\s>]/i.test(rawBody))) {
    try {
      if (!rawBody.includes("loon-mbk-order-clean") && /<\/head>/i.test(rawBody)) {
        const patch =
          '<style id="loon-mbk-order-clean">.order-active-pop-wrap,.mbk-third-party-wrap,.order-resource,#mt-recommend,.active-red-packet{display:none!important}</style>' +
          '<script>(function(){try{var X=window.XMLHttpRequest;if(X&&!X.__loonMbk){X.__loonMbk=1;var o=X.prototype.open,s=X.prototype.send;X.prototype.open=function(m,u){this.__u=String(u||"");return o.apply(this,arguments)};X.prototype.send=function(){var u=this.__u||"";if(/\\/api\\/(?:ads-hermes\\/resourceList|v\\d+\\/recommend\\/settle)(?:[\\/?]|$)/i.test(u)){var me=this,b=\'{"code":0,"data":[],"message":"success"}\';try{Object.defineProperty(me,"readyState",{configurable:true,get:function(){return 4}});Object.defineProperty(me,"status",{configurable:true,get:function(){return 200}});Object.defineProperty(me,"responseText",{configurable:true,get:function(){return b}});Object.defineProperty(me,"response",{configurable:true,get:function(){return b}})}catch(_){}setTimeout(function(){try{if(typeof me.onreadystatechange==="function")me.onreadystatechange();if(typeof me.onload==="function")me.onload()}catch(_){}},0);return}return s.apply(this,arguments)}}}catch(_){}})();</script>';
        const nextHtml = rawBody.replace(/<\/head>/i, () => `${patch}</head>`);
        if (nextHtml !== rawBody) {
          const cleanHdrs = {};
          for (const hk of Object.keys(headers)) {
            if (hk.toLowerCase() !== "content-length") cleanHdrs[hk] = headers[hk];
          }
          $done({ headers: cleanHdrs, body: nextHtml });
          return;
        }
      }
    } catch (_) {}
    $done({});
    return;
  }

  let obj;
  try {
    obj = JSON.parse(rawBody);
  } catch (_) {
    $done({});
    return;
  }
  if (!obj || typeof obj !== "object") {
    $done({});
    return;
  }

  // 1,000 桶全 1 URL-Safe Base64 位图（125 字节 0xFF，覆盖 USER_GROUP / CUSTOM_ID_GROUP 全部 0..999 桶位，无需硬编码任何用户 UID）
  const ALL_1000_BUCKETS_B64 =
    "______________________________________________________________________________________________________________________________________________________________________8=";

  // 官方「禁用广告」正向开关：强制 100% 命中 TEST_GROUP (isTest="true")
  const FORCE_TEST_AD_DISABLE_TAGS = new Set([
    "mmp_rcf_order_disable_dsp_0520", // MMP 订单详情页禁用 DSP 外投广告（美团买药/粤菜横幅等）
    "wx_disable_iOS_insertAD_0613",   // 禁用 iOS 插屏广告
  ]);

  // 官方「弹窗/广平外投/卖卡挽留」实验：强制 100% 命中 CONTROL_GROUP (isTest="false", uiType="0")
  const FORCE_CONTROL_AD_POPUP_TAGS = new Set([
    "cover_ad_mp_1217",                   // 小程序还车遮罩弹窗广告
    "wx_interstitial_ad_0822",            // 小程序插屏广告
    "ios_launch_dsp_ad_switch_1120",      // iOS 启动 DSP 广告开关
    "mmp_rcf_preload_guangping_0616",     // 广平广告预加载
    "mmp_rcf_gp_setdata_0711",            // 广平广告 setData 渲染
    "mmp_rcf_card_sale_prefetch_0812",    // 卖卡预拉取
    "mmp_card_sale_newcoupon_dialog_0926",// 卖卡新券弹窗
    "order_keep_dialog_ui_0801",          // 单车订单页挽留卖卡弹窗
    "order_keep_dialog_ebike_0909",       // 电单车订单页挽留卖卡弹窗
    "new_bike_promotion_0210",            // 新车/电单车限时补贴推广弹窗
    "wx_new_bike_promotion_0210",
    "alipay_new_bike_promotion_0210",
    "harmony_new_bike_promotion_0210",
    "ride_first_retention_0530",          // 先骑后付挽留弹窗
    "flashsale_card_1222",                // H5 限时闪购卖卡弹窗
    "salecard_test_1012",                 // H5 卖卡测试弹窗
    "unlock_after_buy_card_0627",         // H5 购卡后弹窗
    "mb_pop_opt_0218",                    // 单车弹窗策略实验
    "mb_wx_pop_opt_0218",                 // 微信端弹窗策略实验
    "mb_temp_popup_standard_0522",        // 临时标准弹窗实验
    "mb_map_pendent_opt_1112",            // 地图营销挂件实验
    "mb_order_sign_cancel_keep_goods_1013",// 订单页挽留卖卡实验
    "wx_subscribe_card_0115",             // 订阅买卡推广实验
    "renew_open_0721",                    // H5 续费推广实验
    "renew_new_goods_0706",               // H5 续费新品推广实验
    "evaluate_swiper_autoplay_0525",      // 订单评价轮播自动播放实验
  ]);

  // 正常骑行安全与运营公告白名单（绝不误删禁停区/服务区/停车点/头盔锁提示）
  const SAFE_OPS_NOTICE_RE = /禁停|违停|停车点|停车区|还车区|运营区|服务区|头盔|故障|安全提示|扣费说明|调度费/;

  // 商业外投广告 + 美团骑车自营还车买券/立减金/租电动车补贴弹窗特征
  const AD_PROMO_RE = /美团买药|滋补券|骑行福利|立即领取|立减金|福利金|现金券|膨胀金|限时补贴|新人专享|租金低至|月租券|通勤月租|超值租|租电动车|特惠购卡|骑行卡|周卡|月卡|次卡|买券|打车券|限时领|专属|五折|折起|日本菜|粤菜|立即抢购|领券|红包|抽奖|特惠券|补贴券|神券|外卖券|美食|优惠券|优惠福利|点击查看|我知道了|满\d+可用|目的地的人也喜欢/;

  const AD_SLOT_KEY_RE = /^(?:ads?|adInfo|adList|adBanner|adPopup|adSlot|adSlots|adsMission|adsResource|adsHomeBannerS|adsHomeBannerAd|adsHomeBannerPremium|adsHomeBannerDaily|marketingSale|bannerAd|bannerAds|popupAd|popupAds|popWindow|popupWindow|popupInfo|popupList|modalAd|dialogAd|marketingPopup|marketingBanner|marketingSlot|marketingInfo|operationPopup|couponPopup|subsidyPopup|recommendAds|recommendModules|guessYouLike|destinationRecommend|dspAd|platinumAd|midasAd|cpmAd|cpcAd)$/i;

  const AD_SOURCE_SET = new Set([
    "TENG_XUN_WEI_XIN",
    "GUANG_PING",
    "GUANG_PING_FEED",
    "KUAI_SHOU",
    "CAI_XI_FEED",
  ]);

  // 订单详情页三大商业广告资源位：34=中央弹窗（popAdData），77=中部横幅（adSpotsList），87=底部推荐流（MTRecommendData）
  const ORDER_AD_SPOT_IDS = new Set([34, 77, 87]);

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

  // 层级 B：改写 bike-exp.meituan.net/appconfig/ 实验分桶配置
  function cleanAbtestExperiments(list) {
    if (!Array.isArray(list)) return false;
    let changed = false;

    for (const item of list) {
      if (!isPlainObject(item)) continue;
      const tag = String(item.factorTag || item.tag || "");
      if (!tag) continue;

      const forceTest = FORCE_TEST_AD_DISABLE_TAGS.has(tag);
      const forceControl = !forceTest && FORCE_CONTROL_AD_POPUP_TAGS.has(tag);
      if (!forceTest && !forceControl) continue;

      const targetType = forceTest ? "TEST_GROUP" : "CONTROL_GROUP";

      // 1) MSC / WX / iOS 实验格式：{ factorTag, abtestExp: { samplingRatio, isSampling, abtestGroups: [...] } }
      if (isPlainObject(item.abtestExp) && Array.isArray(item.abtestExp.abtestGroups)) {
        const exp = item.abtestExp;
        const groups = exp.abtestGroups;
        let winnerIdx = -1;
        for (let i = 0; i < groups.length; i++) {
          const g = groups[i];
          if (!isPlainObject(g) || g.groupType !== targetType) continue;
          if (forceTest && Array.isArray(g.abtestStrategies)) {
            const hasTrue = g.abtestStrategies.some((s) => isPlainObject(s) && s.key === "isTest" && String(s.weight) === "true");
            if (hasTrue) {
              winnerIdx = i;
              break;
            }
          }
          if (winnerIdx === -1) winnerIdx = i;
        }
        if (winnerIdx === -1) continue;

        if (exp.samplingRatio !== 100) {
          exp.samplingRatio = 100;
          changed = true;
        }
        if (exp.isSampling !== true) {
          exp.isSampling = true;
          changed = true;
        }

        for (let i = 0; i < groups.length; i++) {
          const g = groups[i];
          if (!isPlainObject(g)) continue;
          if (i === winnerIdx) {
            if (Array.isArray(g.partitionSerialNums) && g.partitionSerialNums.length > 0) {
              g.partitionSerialNums = [];
              changed = true;
            }
            if (g.partitionSerialNums64 !== ALL_1000_BUCKETS_B64) {
              g.partitionSerialNums64 = ALL_1000_BUCKETS_B64;
              changed = true;
            }
            if (g.useBase64Nums !== true) {
              g.useBase64Nums = true;
              changed = true;
            }
            if (g.dilutionRatio !== 1) {
              g.dilutionRatio = 1;
              changed = true;
            }
            if (Array.isArray(g.whiteList) && g.whiteList.length > 0) {
              g.whiteList = [];
              changed = true;
            }
          } else {
            if (Array.isArray(g.partitionSerialNums) && g.partitionSerialNums.length > 0) {
              g.partitionSerialNums = [];
              changed = true;
            }
            if (g.partitionSerialNums64 !== "") {
              g.partitionSerialNums64 = "";
              changed = true;
            }
            if (g.useBase64Nums !== false) {
              g.useBase64Nums = false;
              changed = true;
            }
            if (Array.isArray(g.whiteList) && g.whiteList.length > 0) {
              g.whiteList = [];
              changed = true;
            }
          }
        }
      }

      // 2) H5 实验格式：{ tag, bucketTotalNum, sampling, samplingRatio, groups: [{ groupType, ranges: [{ range: { rangesArray } }] }] }
      if (Array.isArray(item.groups)) {
        const groups = item.groups;
        const maxBucket = (typeof item.bucketTotalNum === "number" && item.bucketTotalNum > 0 ? item.bucketTotalNum : 1000) - 1;
        let winnerIdx = -1;
        for (let i = 0; i < groups.length; i++) {
          if (isPlainObject(groups[i]) && groups[i].groupType === targetType) {
            winnerIdx = i;
            break;
          }
        }
        if (winnerIdx === -1) continue;

        if (item.sampling !== true) {
          item.sampling = true;
          changed = true;
        }
        if (item.samplingRatio !== 100) {
          item.samplingRatio = 100;
          changed = true;
        }

        for (let i = 0; i < groups.length; i++) {
          const g = groups[i];
          if (!isPlainObject(g)) continue;
          if (Array.isArray(g.whiteList) && g.whiteList.length > 0) {
            g.whiteList = [];
            changed = true;
          }
          if (!Array.isArray(g.ranges)) continue;
          if (i === winnerIdx) {
            if (g.ranges.length === 0) {
              g.ranges.push({ key: "default", range: { rangesArray: [[0, maxBucket]] } });
              changed = true;
            } else {
              for (const r of g.ranges) {
                if (isPlainObject(r) && isPlainObject(r.range)) {
                  const cur = JSON.stringify(r.range.rangesArray);
                  const next = JSON.stringify([[0, maxBucket]]);
                  if (cur !== next) {
                    r.range.rangesArray = [[0, maxBucket]];
                    changed = true;
                  }
                }
              }
            }
          } else {
            for (const r of g.ranges) {
              if (isPlainObject(r) && isPlainObject(r.range) && Array.isArray(r.range.rangesArray) && r.range.rangesArray.length > 0) {
                r.range.rangesArray = [];
                changed = true;
              }
            }
          }
        }
      }
    }

    return changed;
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
    if (upper(item.strategyType) === "ADS_STRATEGY" || AD_SOURCE_SET.has(upper(item.source))) return false;
    if (item.adId != null || item.isAd === true || item.isAd === 1 || item.adMark != null) return false;
    const raw = ownSummaryText(item);
    return SAFE_OPS_NOTICE_RE.test(raw) && !AD_PROMO_RE.test(raw);
  }

  function isAdOrPromoItem(item, inSettleScene) {
    if (!isPlainObject(item)) return false;
    if (isOperationalNotice(item)) return false;

    if (item.spotId !== undefined && item.spotId !== null && ORDER_AD_SPOT_IDS.has(Number(item.spotId))) {
      return true;
    }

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
      AD_SOURCE_SET.has(source) ||
      strategy === "ADS_STRATEGY" ||
      /^adunit-/i.test(slotId) ||
      item.isAd === true ||
      item.isAd === 1 ||
      item.adFlag === true ||
      item.adFlag === 1 ||
      item.adId != null ||
      item.adMark != null ||
      item.adLabel != null ||
      item.feedback != null ||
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

    // 还车结算页（settle）中所有非运营安全提示的营销/弹窗/横幅叶子资源一律清空
    if (inSettleScene && (source === "MOBIKE" || source === "MEITUAN" || item.slotId != null || item.resourceId != null || item.popupType != null)) {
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
      // settle (/api/v3/recommend/settle 及 /v2) 核心广告、任务卡（adsMission）与「目的地的人也喜欢」模块彻底清空
      for (const k of [
        "adsMission",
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

  function disableBikeMscSharkAndDialogs(root) {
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
      // 关闭美团单车 Horn 云控插屏/买卡挽留弹窗与卖卡悬浮挂件
      for (const k of ["closeCardAutoEffectDialog", "closeWxRidingInsertAd", "closeOrderAd", "closeOrderPopup", "closeRidingInsertAd"]) {
        if (typeof node[k] === "boolean" && node[k] === false) {
          node[k] = true;
          hit = true;
        }
      }
      for (const k of ["marketingKeepDialogTest", "showOrderPendantImage", "enableOrderAd", "showOrderAd", "orderPopupEnable"]) {
        if (typeof node[k] === "boolean" && node[k] === true) {
          node[k] = false;
          hit = true;
        }
      }
      if (typeof node.card_sale_pendant === "string" && node.card_sale_pendant.length > 0) {
        node.card_sale_pendant = "";
        hit = true;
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
        "closeCardAutoEffectDialog" in node ||
        "closeWxRidingInsertAd" in node ||
        "targetPathPrefetch" in node ||
        "mmpRequestShark" in node ||
        "disAbleXXShark" in node;

      if (isBikeScope && patchCustomerObj(node)) hit = true;

      for (const k of Object.keys(node)) {
        const v = node[k];
        const childBike = isBikeScope || /bike|mobike|msc|prefetch/i.test(k);
        if (typeof v === "string" && childBike && (v.includes("Shark") || v.includes("shark") || v.includes("InsertAd") || v.includes("Dialog"))) {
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

    if (
      walkMsc(
        root,
        0,
        /from=(?:bike_mp_config|mtbike_switch)|mall_wxapp_init_config|bike-exp\.meituan\.net|mtbike\/order/i.test(url) ||
          (!url && isPlainObject(root) && ("customer" in root || "bike_mp_config" in root || "disAbleXXShark" in root))
      )
    ) {
      changed = true;
    }
    return changed;
  }

  function looksLikeAbtestArray(val) {
    return (
      Array.isArray(val) &&
      val.length > 0 &&
      val.some((it) => isPlainObject(it) && ("factorTag" in it || "abtestExp" in it || ("tag" in it && "groups" in it)))
    );
  }

  function looksLikeHornOrMscConfig(val) {
    if (!isPlainObject(val)) return false;
    if (
      "mscApps" in val ||
      "bike_mp_config" in val ||
      "customer" in val ||
      "disAbleXXShark" in val ||
      "targetPathPrefetch" in val ||
      "closeCardAutoEffectDialog" in val ||
      "closeWxRidingInsertAd" in val
    ) {
      return true;
    }
    return isPlainObject(val.data) && ("bike_mp_config" in val.data || "mscApps" in val.data);
  }

  function looksLikeHomeRecommend(val) {
    const d = isPlainObject(val) && isPlainObject(val.data) ? val.data : val;
    return (
      isPlainObject(d) &&
      ("adsHomeBannerS" in d ||
        "adsHomeBannerAd" in d ||
        "adsHomeBannerPremium" in d ||
        "adsHomeBannerDaily" in d ||
        "marketingSale" in d)
    );
  }

  function looksLikeSettleRecommend(val) {
    const d = isPlainObject(val) && isPlainObject(val.data) ? val.data : null;
    return Boolean(d && ("adsMission" in d || "destinationRecommend" in d || "guessYouLike" in d));
  }

  let modified = false;
  try {
    // 兼容超长 >2KB 查询串导致 Loon $request.url 为空串 "" 的场景（如 #1529689 portal-portm.meituan.com/horn?pageUrl=...）
    if (
      /bike-exp\.meituan\.net\/appconfig\/(?:h5\/)?experimentConfigs_(?:wx|ios|h5)\.json/i.test(url) ||
      looksLikeAbtestArray(obj)
    ) {
      modified = cleanAbtestExperiments(obj);
    } else if (
      /(?:portal-portm\.meituan\.com\/horn|(?:dd\.meituan\.com|ddplus(?:-backup)?\.meituan\.net)\/config\/msc\/)/i.test(url) ||
      (!url && looksLikeHornOrMscConfig(obj))
    ) {
      modified = disableBikeMscSharkAndDialogs(obj);
    } else if (/\/recommend\/home(?:[\/?]|$)/i.test(url) || (!url && looksLikeHomeRecommend(obj))) {
      modified = cleanHomeRecommend(obj);
    } else if (/\/recommend\/settle(?:[\/?]|$)/i.test(url) || (!url && looksLikeSettleRecommend(obj))) {
      modified = cleanSettleRecommend(obj);
    } else if (/querySett?l?ePage/i.test(url)) {
      modified = cleanSettleOrderPage(obj);
    } else if (/\/ads-hermes\//i.test(url)) {
      const inSettle = /settle|order|finish|end_?ride|lock/i.test(url);
      modified = cleanDeepNode(obj.data !== undefined ? obj.data : obj, 0, inSettle);
    } else if (/\/bikemarketing\/sale\/(?:recommend\/popup|retainRec)/i.test(url)) {
      if (isPlainObject(obj.data) && Object.keys(obj.data).length > 0) {
        obj.data = {};
        modified = true;
      } else if (Array.isArray(obj.data) && obj.data.length > 0) {
        obj.data = [];
        modified = true;
      }
    } else {
      modified = cleanDeepNode(obj.data !== undefined ? obj.data : obj, 0, false);
    }
    if (modified) {
      $done({ body: JSON.stringify(obj) });
      return;
    }
  } catch (_) {}

  $done({});
})();
