// 今日头条推荐流 / 沉浸式短视频流 / 详情页 / 评论区全维度精准净化脚本
// 1. 过滤推荐流与短视频流硬广（label="广告"/"推广"、is_ad/is_ads、ad_id、raw_ad_data/aweme_raw_ad/ad_info）
// 2. 过滤「查看详情 / 立即购买 / 去抢购 / 领券购买」商城带货软广卡片、「xxx人买过」标签及字节广告/电商图床
// 3. 全量清除沉浸式短视频与文章详情页全部 7 类悬浮胶囊锚点与底部激励横条：
//    ① 图标 + 发视频赢奖励 / 拍视频赢奖励  ② 标记一个地址 / POI 定位打卡  ③ 优惠团购 / 本地生活门店团购
//    ④ 音乐链接 / 汽水音乐 / 原声浮条（保留纯图文配乐音轨与视频原生混流音轨）  ⑤ 剪映 / 剪映同款模板
//    ⑥ 拍同款 · 跟拍同款视频  ⑦ 发文有奖 / 发文赚现金 · 去讨论
//    （支持多层嵌套 Stringified JSON content/raw_data/lynx_raw_data、\uXXXX 转义与 eyJ Base64 JSON，并完整保留 64 位大整数 ID 精度）
// 4. 过滤评论区（/tab_comments/）顶层挂载横条与混排推广楼层，严格保护真实读者评论正文、视频标题与播放/点赞/收藏交互
// 5. 未命中目标特征时 <0.05ms 零拷贝 $done({}) 原样直通
(function () {
  "use strict";

  var body = $response && $response.body;
  if (!body || typeof body !== "string" || !/^\s*[{\[]/.test(body)) {
    $done({});
    return;
  }

  var reqUrl = String(($request && ($request.url || ($request.headers && ($request.headers[":path"] || $request.headers[":Path"])))) || "");
  var isCommentApi = /\/(?:tab_comments|reply_list|2\/comment)\//i.test(reqUrl);

  // 顶层极速门禁：覆盖全部 7 类悬浮锚点/激励条（发视频赢奖励、标记一个地址、优惠团购、音乐链接、剪映、拍同款、发文有奖）、五星好评弹窗、广告带货、\uXXXX 转义与 eyJ Base64 JSON
  var FAST_BODY_GATE_RE = /广告|推广|查看详情|立即购买|去抢购|领券购买|立即抢购|人买过|人已买|人已抢|五星好评|我们非常重视您的意见|发视频|拍视频|赢奖励|赢现金|发文有奖|发文赚现金|创作有奖|发帖有奖|回答有奖|参与有奖|讨论有奖|有奖话题|有奖征集|瓜分现金|标记一个地址|标记地址|标记位置|添加位置|添加地址|添加地点|你在哪里|打卡地点|优惠团购|团购优惠|超值团购|限时团购|门店团购|团购套餐|团购券|代金券|汽水音乐|音乐同款|听完整版|完整版歌曲|剪映|剪同款|拍同款|跟拍同款|同款视频|同款模板|同款特效|同款道具|拍日常|一键成片|u53d1\\?u89c6\\?u9891|u8d62\\?u5956\\?u52b1|u53d1\\?u6587|u6709\\?u5956|u6807\\?u8bb0|u5730\\?u5740|u4f4d\\?u7f6e|u4f18\\?u60e0|u56e2\\?u8d2d|u526a\\?u6620|u97f3\\?u4e50|u6c7d\\?u6c34|u539f\\?u58f0|u62cd\\?u540c\\?u6b3e|u540c\\?u6b3e|u5e7f\\?u544a|u63a8\\?u5e7f|u8d2d\\?u4e70|u8be6\\?u60c5|u4e94\\?u661f\\?u597d\\?u8bc4|byteimg|ecombd|ec_goods|echybrid|raw_ad|aweme_raw_ad|ad_id|is_ad|ad_data|ad_info|ad_label|ecom_card|goods_info|commodity|market_feedback|praise_dialog|praise_guide|app_store_star|anchor|poi_info|poi_data|poi_struct|poi_tag|poi_bar|poi_card|poi_spu|poi_trade|location_info|location_tag|add_location|groupon|group_buy|life_service|local_life|life_poi|spu_info|jianying|videocut|capcut|lv_template|lv_info|lvtemplate|music|bgm|luna|qishui|song_info|shoot_same|follow_shoot|cut_same|ulike|mv_info|prop_info|sticker|incentive|publish_guide|shoot_guide|task_info|reward_bar|send_thread|send_post|ugc_bubble|publisher_bar|bottom_bar|comment_bar|discuss_bar|topic_bar|wenda_bar|activity_bar|guide_bar|lynx_bar|floating_bar|float_bar|luckycat|"eyJ/i;
  if (!FAST_BODY_GATE_RE.test(body)) {
    $done({});
    return;
  }

  var FAST_AD_HINT_RE = /广告|推广|查看详情|立即购买|去抢购|领券购买|立即抢购|人买过|人已买|人已抢|u5e7f\\?u544a|u63a8\\?u5e7f|u8d2d\\?u4e70|u8be6\\?u60c5|byteimg|ecombd|ec_goods|echybrid|raw_ad|aweme_raw_ad|ad_id|is_ad|ad_data|ad_info|ad_label/i;
  var AD_CDN_OR_SCHEME_RE = /-ad-sign\.byteimg\.com|ecombdimg\.com|ecombdapi\.com|sslocal:\/\/ec_|aweme:\/\/echybrid|ec_goods_detail|"is_ecom"\s*:\s*(?:true|1)|"label"\s*:\s*"(?:广告|推广)"|"is_ads?"\s*:\s*(?:true|1)|"ad_id"\s*:\s*(?:"[1-9]\d*"|[1-9]\d*)|"(?:raw_ad_data|aweme_raw_ad)"\s*:\s*(?:\{|"\{)/i;
  var CTA_BUTTON_RE = /"\s*:\s*"(?:查看详情|立即购买|去抢购|领券购买|立即抢购)"/;
  var BUY_COUNT_RE = /"\s*:\s*"(?:\d[\d.,万wW+]*\s*人(?:买过|已买|已抢|付款)(?:\s*广告)?)"/;

  // 子挂件精准匹配：发视频赢奖励 + 标记一个地址 + 优惠团购 + 音乐链接/汽水音乐 + 剪映 + 拍同款 + 发文有奖 + 五星好评评分弹窗（含 Unicode 转义与跳转协议）
  var WIDGET_CONTENT_RE = /五星好评|我们非常重视您的意见|market_feedback_dialog|发视频赢奖励|拍视频赢奖励|发视频瓜分|拍视频瓜分|发视频赚|拍视频赚|赢奖励|赢现金|创作奖励|投稿有奖|视频有奖|发文有奖|发文赚现金|创作有奖|发帖有奖|回答有奖|参与有奖|讨论有奖|晒图有奖|拍视频有奖|有奖话题|有奖征集|有奖讨论|瓜分现金|去拍视频|标记一个地址|标记地址|标记位置|添加位置|添加地址|添加地点|你在哪里|打卡地点|同城打卡|优惠团购|团购优惠|超值团购|限时团购|门店团购|团购套餐|团购券|到店团购|汽水音乐|音乐同款|听完整版|去听完整版|完整版歌曲|使用同款音乐|拍同款音乐|剪映|剪映同款|剪同款|去剪映|剪映模板|一键剪同款|用剪映|拍同款|跟拍同款|同款视频|同款模板|同款特效|同款道具|拍日常|一键成片|u4e94\\?u661f\\?u597d\\?u8bc4|u53d1\\?u89c6\\?u9891\\?u8d62\\?u5956\\?u52b1|u8d62\\?u5956\\?u52b1|u53d1\\?u6587\\?u6709\\?u5956|u53d1\\?u6587\\?u8d5a\\?u73b0\\?u91d1|u521b\\?u4f5c\\?u6709\\?u5956|u6709\\?u5956\\?u8bdd\\?u9898|u6807\\?u8bb0\\?u4e00\\?u4e2a\\?u5730\\?u5740|u6807\\?u8bb0\\?u5730\\?u5740|u6807\\?u8bb0\\?u4f4d\\?u7f6e|u6dfb\\?u52a0\\?u4f4d\\?u7f6e|u6dfb\\?u52a0\\?u5730\\?u5740|u4f18\\?u60e0\\?u56e2\\?u8d2d|u56e2\\?u8d2d\\?u4f18\\?u60e0|u6c7d\\?u6c34\\?u97f3\\?u4e50|u542c\\?u5b8c\\?u6574\\?u7248|u526a\\?u6620|u62cd\\?u540c\\?u6b3e|u8ddf\\?u62cd\\?u540c\\?u6b3e|u526a\\?u540c\\?u6b3e|IncentiveAnchor|IncentiveBar|IncentiveBanner|PostIncentive|SendPostAward|UgcIncentive|VideoIncentive|PoiAnchor|GrouponAnchor|LifeAnchor|MusicAnchor|LunaAnchor|JianyingAnchor|VideocutAnchor|post_incentive|video_incentive|publish_incentive|send_post_award|shoot_same|follow_shoot|cut_same|jianying|videocut|lv_template|lvtemplate|groupon_anchor|life_anchor|poi_anchor|music_anchor|luna_anchor|qishui_anchor|sslocal:\/\/(?:compact_)?send_(?:thread|post)|sslocal:\/\/(?:studio|aweme\/(?:create|studio|record)|shoot|record_video|cut_same|ulike|video_publish|ugc_publish|poi|location|groupon|life_service|local_life|poi_spu|music|luna|qishui|song|dsp|jianying|lv|videocut|mv|incentive|task)|aweme:\/\/(?:studio|create|shoot|record|poi|groupon|life_service|music|luna|dsp|jianying|lv|videocut|mv)|(?:jianying|videocut|lv|luna):\/\//i;

  var FAST_SUB_GATE_RE = /五星好评|重视您的意见|market_feedback|praise_dialog|praise_guide|app_store_star|发视频|拍视频|赢奖励|赢现金|发文|有奖|标记|地址|位置|打卡|优惠|团购|代金券|音乐|汽水|原声|完整版|剪映|同款|拍日常|一键成片|u4e94\\?u661f\\?u597d\\?u8bc4|u53d1\\?u89c6\\?u9891|u8d62\\?u5956\\?u52b1|u53d1\\?u6587|u6709\\?u5956|u6807\\?u8bb0|u5730\\?u5740|u4f4d\\?u7f6e|u4f18\\?u60e0|u56e2\\?u8d2d|u526a\\?u6620|u97f3\\?u4e50|u6c7d\\?u6c34|u539f\\?u58f0|u62cd\\?u540c|u540c\\?u6b3e|anchor|poi_info|poi_data|poi_struct|poi_tag|poi_bar|poi_card|poi_spu|poi_trade|location_info|location_tag|add_location|groupon|group_buy|life_service|local_life|life_poi|spu_info|jianying|videocut|capcut|lv_template|lv_info|lvtemplate|music|bgm|luna|qishui|song_info|shoot_same|follow_shoot|cut_same|ulike|mv_info|prop_info|sticker|incentive|publish_guide|shoot_guide|task_info|reward_bar|send_thread|send_post|send_post_award|ugc_bubble|publisher_bar|bottom_bar|comment_bar|discuss_bar|topic_bar|wenda_bar|activity_bar|guide_bar|lynx_bar|floating_bar|float_bar|ecom_card|goods_info|product_info|shop_info|yellow_cart|commerce_info|promotions|raw_ad|ad_info|ad_data|eyJ/i;

  // 明确归属广告 / 商城带货 / 7 类悬浮胶囊锚点与底部激励栏的专有字段，直接整键剥离
  var DIRECT_STRIP_KEYS = [
    "ad", "ad_data", "ad_info", "raw_ad_data", "aweme_raw_ad", "raw_ad_data_v2",
    "adCell", "adInfo", "adData", "rawAdData", "ecomCard", "goodsInfo", "goodsList",
    "comment_ad", "stick_ad", "top_ad", "bottom_ad", "banner", "banners",
    "ecom_card", "goods_info", "goods_list", "commodity",
    "product_info", "product_infos", "product_info_list", "products",
    "shop_info", "yellow_cart", "coupon_info", "ecommerce_info",
    "commerce_info", "commerce_data", "commerce_config_data", "commerce_sticker_info",
    "simple_promotions", "promotions", "promotion_info", "promotion_other_info",
    "download_bar_info", "ad_link_info",
    "diversion", "activityInfo",
    "ugc_bubble", "incentive_bar", "incentive_info", "incentive_banner", "incentive_data",
    "post_incentive", "post_incentive_info", "send_post_award", "ugc_incentive", "ugc_incentive_bar",
    "video_incentive", "video_incentive_info", "publish_incentive", "publish_incentive_info",
    "publish_guide", "video_publish_guide", "shoot_guide", "creation_guide",
    "task_anchor", "task_info", "reward_info", "reward_bar", "activity_anchor", "activity_tag",
    "activity_bar", "challenge_anchor", "topic_anchor", "topic_bar", "discuss_bar", "comment_bar",
    "bottom_bar", "guide_bar", "lynx_bar", "floating_bar", "float_bar", "left_bottom_bar", "video_bottom_bar",
    "award_bar", "award_info", "cash_bar", "redpack_bar", "luckycat_bar", "luckycat_info", "publisher_bar",
    "anchor_info", "anchors", "anchor_list", "anchor_infos", "anchor",
    "common_anchor", "common_anchors", "video_anchor", "video_anchor_info",
    "bottom_anchor", "lynx_anchor", "ugc_anchor", "anchor_bar",
    "extra_anchor", "business_anchor", "component_anchors", "feed_anchor",
    "poi_info", "poi_data", "poi_struct", "poi_anchor", "poi_tag", "poi_bar", "poi_card",
    "poi_biz", "simple_poi_info", "video_poi_info",
    "location_info", "location_anchor", "location_tag", "location_bar", "location_guide",
    "add_location_guide", "place_info", "check_in_info",
    "groupon", "groupon_info", "groupon_anchor", "groupon_card", "groupon_data",
    "group_buy", "group_buy_info", "group_buy_anchor",
    "life_anchor", "life_anchor_info", "life_service_info", "life_poi_info",
    "local_life_info", "life_spu_info", "spu_info", "poi_spu", "poi_trade_info",
    "trade_anchor", "coupon_anchor", "shop_anchor",
    "music_anchor", "music_anchor_info", "music_tag", "music_bar", "music_card",
    "music_banner", "music_guide", "music_link", "bgm_anchor", "bgm_tag", "bgm_bar",
    "song_anchor", "song_info", "luna_anchor", "luna_info", "luna_music", "luna_song",
    "luna_diversion", "qishui_anchor", "qishui_info", "original_sound_anchor",
    "matched_song", "chorus_info",
    "jianying", "jianying_info", "jianying_anchor", "jianying_template", "jianying_bar",
    "lv_info", "lv_anchor", "lv_template", "lv_template_info", "lvtemplate",
    "videocut", "videocut_info", "videocut_anchor", "capcut_info",
    "shoot_same", "shoot_same_info", "shoot_same_bar", "shoot_same_data",
    "follow_shoot", "follow_shoot_info", "follow_shoot_bar", "follow_shoot_entrance",
    "cut_same", "cut_same_info", "ulike_info", "ulike_anchor", "ulike_template",
    "mv_info", "mv_anchor", "prop_info", "pixel_plastic_info",
    "sticker_info", "sticker_infos", "sticker_detail", "interaction_stickers",
    "template_anchor", "template_info", "video_template", "creation_anchor", "shoot_entrance",
    "micro_app_info", "mini_app_info", "entertainment_product_info",
    "game_info", "game_tag_info", "open_platform_info",
    "market_feedback_dialog", "market_feedback_dialog_config", "tt_app_store_star_config",
    "praise_dialog", "praise_info", "praise_guide", "rating_dialog", "rating_guide",
    "score_guide", "evaluate_dialog"
  ];

  var DIRECT_FALSE_FLAG_KEYS = [
    "can_shoot_same", "show_shoot_same", "enable_shoot_same", "is_show_shoot_same",
    "has_shoot_same", "allow_shoot_same", "show_follow_shoot", "enable_follow_shoot",
    "show_poi", "enable_poi", "can_add_location", "show_location_guide",
    "show_music_anchor", "show_jianying", "can_cut_same", "show_cut_same",
    "show_groupon", "show_incentive"
  ];

  // 纯正文与用户展示文本字段：绝不修改、绝不因其文字提及“拍同款/发文有奖”而误删所属内容
  var PURE_PROSE_STRING_KEYS = {
    title: 1,
    abstract: 1,
    rich_content: 1,
    text: 1,
    reply_text: 1,
    content_unescape: 1,
    share_title: 1,
    share_desc: 1,
    name: 1,
    screen_name: 1,
    nickname: 1,
    verified_content: 1,
    signature: 1,
    risk_warning: 1,
    desc: 1,
    description: 1
  };

  // 核心作者 / 视频流地址 / 封面图 / 交互控制与计数子树（同时覆盖旧版 snake_case 与 v4 assembleCell.itemCell 驼峰结构）：
  // 整体跳过绝不误伤小视频封面/播放流、关注、点赞、评论、不感兴趣与分享（移除 music 保护以清除短视频悬浮「音乐链接」胶囊，视频原声直接混流在 play_addr/videoInfo MP4 流中）
  var PROTECTED_LEAF_SUBTREES = {
    user_info: 1,
    userInfo: 1,
    media_info: 1,
    mediaInfo: 1,
    user: 1,
    author: 1,
    author_info: 1,
    authorInfo: 1,
    share_info: 1,
    shareInfo: 1,
    video_play_info: 1,
    videoInfo: 1,
    play_addr: 1,
    playAddr: 1,
    playAddrList: 1,
    play_addr_h264: 1,
    play_addr_bytevc1: 1,
    play_addr_265: 1,
    download_addr: 1,
    downloadAddr: 1,
    cover: 1,
    origin_cover: 1,
    dynamic_cover: 1,
    imageList: 1,
    smartImageList: 1,
    videoOriginCover: 1,
    articleBase: 1,
    articleClassification: 1,
    cellCtrl: 1,
    containsElements: 1,
    forwardSchema: 1,
    richContentInfo: 1,
    graphicCustom: 1,
    videoCustom: 1,
    threadCustom: 1,
    itemCounter: 1,
    userInteraction: 1,
    actionCtrl: 1,
    filter_words: 1,
    filterWord: 1,
    repostData: 1,
    personalization: 1,
    statistics: 1,
    log_pb: 1,
    logPB: 1,
    danmaku_control: 1
  };

  // 业务外层容器对象名（含 v4 驼峰 itemCell / shortVideoCustom / videoAbility / mixedStreamData / tagInfo）：
  // 只向内递归清理子挂件（如 shortVideoCustom.diversion「拍同款」或 videoAbility.music），绝不把容器本身（含 smartImageList 封面与 videoInfo 播放流）整块删掉！
  var WRAPPER_CONTAINER_KEYS = {
    data: 1,
    extra: 1,
    h5_extra: 1,
    fe_extra: 1,
    client_extra: 1,
    common_extra: 1,
    feed_extra: 1,
    detail_extra: 1,
    comment_extra: 1,
    ab_fields: 1,
    content: 1,
    raw_data: 1,
    common_raw_data: 1,
    fe_data: 1,
    extra_data: 1,
    biz_data: 1,
    cell_data: 1,
    card_data: 1,
    template_data: 1,
    ugc_data: 1,
    item_cell: 1,
    itemCell: 1,
    assembleCell: 1,
    cell_info: 1,
    shortVideoCustom: 1,
    videoAbility: 1,
    mixedStreamData: 1,
    tagInfo: 1,
    relatedInfo: 1,
    search: 1,
    commentCustom: 1,
    optionalData: 1,
    eventReport: 1,
    locationInfo: 1,
    small_video: 1,
    ugc_video: 1,
    video: 1,
    video_info: 1,
    video_detail_info: 1,
    aweme: 1,
    aweme_info: 1,
    aweme_detail: 1,
    group: 1,
    group_info: 1,
    item: 1,
    item_info: 1,
    article: 1,
    article_info: 1,
    thread: 1,
    thread_info: 1,
    comment: 1,
    reply: 1,
    repost_params: 1,
    origin_group: 1,
    origin_item: 1
  };

  // 可能承载二次/三次序列化 JSON 字符串（或 eyJ Base64 JSON）的载体字段
  var JSON_STRING_CARRIER_KEYS = {
    content: 1,
    raw_data: 1,
    common_raw_data: 1,
    lynx_raw_data: 1,
    fe_data: 1,
    extra: 1,
    extra_data: 1,
    extra_info: 1,
    biz_data: 1,
    business_data: 1,
    component_data: 1,
    module_data: 1,
    card_data: 1,
    template_data: 1,
    cell_data: 1,
    video_extra: 1,
    client_extra: 1,
    h5_extra: 1,
    ugc_data: 1,
    lynx_data: 1,
    bar_data: 1,
    anchor_data: 1,
    anchor_extra: 1,
    poi_extra: 1,
    life_extra: 1,
    floating_data: 1,
    pendant_data: 1,
    sticker_data: 1,
    bottom_bar_data: 1
  };

  var WIDGET_ONLY_STRING_KEYS = {
    bar_data: 1,
    anchor_data: 1,
    bottom_bar_data: 1
  };

  var COMMENT_LIST_KEYS = {
    stick_comments: 1,
    comment_list: 1,
    reply_list: 1,
    comments: 1
  };

  var CONTENT_OR_COMMENT_LIST_KEYS = {
    data: 1,
    feed_data: 1,
    sub_data: 1,
    aweme_list: 1,
    item_list: 1,
    cards: 1,
    card_list: 1,
    cell_list: 1,
    cell_items: 1,
    item_cells: 1,
    video_list: 1,
    small_video_list: 1,
    ugc_video_list: 1,
    video_cards: 1,
    sub_items: 1,
    sub_item_list: 1,
    group_list: 1,
    article_list: 1,
    thread_list: 1,
    list: 1,
    items: 1,
    stick_comments: 1,
    comment_list: 1,
    reply_list: 1,
    comments: 1
  };

  // 64 位大整数无损 JSON 解析与回写（保护 group_id / item_id / aweme_id / comment_id 不因 Number 精度丢失导致评论/点赞失效）
  function parseJsonSafe(raw) {
    var prefix = "__TT_BI_";
    while (raw.indexOf(prefix) !== -1) prefix += "X";
    var exact = [];
    var prepared = raw.replace(/"(?:[^"\\]|\\[\s\S])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, function (t) {
      if (t.charAt(0) === '"' || !/^-?\d{16,}$/.test(t)) return t;
      if (Math.abs(Number(t)) <= 9007199254740991) return t;
      return '"' + prefix + (exact.push(t) - 1) + '__"';
    });
    return {
      value: JSON.parse(prepared),
      prefix: prefix,
      exact: exact
    };
  }

  function stringifyJsonSafe(parsed) {
    var out = JSON.stringify(parsed.value);
    if (parsed.exact && parsed.exact.length > 0) {
      var re = new RegExp('"' + parsed.prefix + '(\\d+)__"', "g");
      out = out.replace(re, function (_, idx) {
        return parsed.exact[Number(idx)];
      });
    }
    return out;
  }

  var B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

  function decodeBase64Utf8(b64) {
    var clean = b64.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
    var bytes = [];
    var buf = 0;
    var bits = 0;
    for (var i = 0; i < clean.length; i++) {
      var v = B64_CHARS.indexOf(clean.charAt(i));
      if (v < 0) return "";
      buf = (buf << 6) | v;
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        bytes.push((buf >> bits) & 0xff);
      }
    }
    var esc = [];
    for (var j = 0; j < bytes.length; j++) {
      var hex = bytes[j].toString(16);
      esc.push("%" + (hex.length < 2 ? "0" + hex : hex));
    }
    return decodeURIComponent(esc.join(""));
  }

  function encodeBase64Utf8(str, urlSafe, withPad) {
    var utf8 = encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, function (_, p1) {
      return String.fromCharCode(parseInt(p1, 16));
    });
    var out = [];
    for (var i = 0; i < utf8.length; i += 3) {
      var b0 = utf8.charCodeAt(i);
      var has1 = i + 1 < utf8.length;
      var has2 = i + 2 < utf8.length;
      var b1 = has1 ? utf8.charCodeAt(i + 1) : 0;
      var b2 = has2 ? utf8.charCodeAt(i + 2) : 0;
      var n = (b0 << 16) | (b1 << 8) | b2;
      out.push(B64_CHARS.charAt((n >> 18) & 63));
      out.push(B64_CHARS.charAt((n >> 12) & 63));
      out.push(has1 ? B64_CHARS.charAt((n >> 6) & 63) : (withPad ? "=" : ""));
      out.push(has2 ? B64_CHARS.charAt(n & 63) : (withPad ? "=" : ""));
    }
    var res = out.join("");
    return urlSafe ? res.replace(/\+/g, "-").replace(/\//g, "_") : res;
  }

  function hasNonEmptyAdPayload(val) {
    if (!val) return false;
    if (typeof val === "object") {
      if (Array.isArray(val)) return val.length > 0;
      for (var k in val) {
        if (Object.prototype.hasOwnProperty.call(val, k)) return true;
      }
      return false;
    }
    if (typeof val === "string") {
      var trimmed = val.trim();
      return trimmed.length > 2 && trimmed !== "{}" && trimmed !== "null" && trimmed !== "[]" && trimmed !== "0" && trimmed !== "false";
    }
    if (typeof val === "number") return val > 0;
    return val === true;
  }

  function isStructuralContainer(obj) {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
    // 明确归属悬浮胶囊锚点或底部营销条的组件对象绝不视为内容卡片容器
    if (
      obj.anchor_type != null ||
      obj.anchor_id != null ||
      obj.bar_type != null ||
      obj.component_type === "anchor" ||
      obj.component_type === "bottom_bar"
    ) {
      return false;
    }
    if (
      obj.assembleCell != null ||
      obj.itemCell != null ||
      obj.item_cell != null ||
      obj.video != null ||
      obj.videoInfo != null ||
      obj.video_play_info != null ||
      obj.video_detail_info != null ||
      obj.play_addr != null ||
      obj.playAddrList != null ||
      obj.articleBase != null ||
      obj.cellCtrl != null ||
      obj.shortVideoCustom != null ||
      obj.small_video != null ||
      obj.ugc_video != null ||
      obj.aweme_info != null ||
      obj.aweme_detail != null ||
      obj.video_id != null ||
      obj.aweme_id != null ||
      obj.episode_id != null ||
      obj.series_id != null ||
      obj.album_id != null ||
      obj.room_id != null ||
      obj.rich_content != null ||
      obj.richContentInfo != null ||
      obj.abstract != null ||
      obj.comment_list != null ||
      obj.reply_list != null ||
      obj.stick_comments != null ||
      obj.feed_data != null ||
      obj.aweme_list != null ||
      obj.item_list != null ||
      obj.small_video_list != null ||
      obj.video_list != null ||
      obj.comment_id != null ||
      obj.comment != null
    ) {
      return true;
    }
    // 保护推荐流「小视频 / 短剧」横向滑动列表中的轻量预览卡片（兼容 snake_case 与 v4 camelCase）：
    // 识别为结构化内容卡片后仅向内递归剥离其附带的剪映/同款/团购/定位子锚点，绝不将小视频卡片整张误删或清空 itemCell！
    var hasMediaOrCardMeta =
      obj.user_info != null ||
      obj.userInfo != null ||
      obj.media_info != null ||
      obj.mediaInfo != null ||
      obj.author != null ||
      obj.user != null ||
      obj.source != null ||
      obj.itemCounter != null ||
      obj.digg_count != null ||
      obj.comment_count != null ||
      obj.play_count != null ||
      obj.watch_count != null ||
      obj.read_count != null ||
      obj.share_count != null ||
      obj.video_duration != null ||
      obj.duration != null ||
      obj.behot_time != null ||
      obj.behotTime != null ||
      obj.publish_time != null ||
      obj.create_time != null ||
      obj.cell_type != null ||
      obj.has_video != null ||
      obj.containsElements != null ||
      obj.first_frame_image != null ||
      obj.animated_cover_image != null ||
      obj.cover_image != null ||
      obj.cover_url != null ||
      obj.large_image != null ||
      obj.large_image_list != null ||
      obj.thumb_image_list != null ||
      obj.middle_image != null ||
      obj.image_list != null ||
      obj.imageList != null ||
      obj.smartImageList != null ||
      obj.article_url != null ||
      obj.display_url != null ||
      obj.share_url != null;
    if (
      hasMediaOrCardMeta &&
      (obj.group_id != null || obj.groupID != null || obj.gidStr != null || obj.item_id != null || obj.thread_id != null || obj.id != null || obj.title != null)
    ) {
      return true;
    }
    return false;
  }

  function matchesWidgetTarget(val) {
    if (!val || typeof val !== "object") return false;
    var serialized = "";
    try {
      serialized = JSON.stringify(val);
    } catch (_) {
      return false;
    }
    if (!serialized) return false;
    if (WIDGET_CONTENT_RE.test(serialized)) return true;
    if (serialized.indexOf("eyJ") >= 0) {
      var b64Matches = serialized.match(/eyJ[A-Za-z0-9+/=_-]{16,}/g);
      if (b64Matches) {
        for (var i = 0; i < b64Matches.length; i++) {
          try {
            var dec = decodeBase64Utf8(b64Matches[i]);
            if (dec && WIDGET_CONTENT_RE.test(dec)) return true;
          } catch (_) {}
        }
      }
    }
    return false;
  }

  function cleanSubWidgetsDeep(node, depth, isCommentContext, inGraphicPost) {
    if (!node || typeof node !== "object" || depth > 8) return false;
    var removed = false;

    if (Array.isArray(node)) {
      for (var ai = 0; ai < node.length; ai++) {
        if (node[ai] && typeof node[ai] === "object") {
          if (cleanSubWidgetsDeep(node[ai], depth + 1, isCommentContext, inGraphicPost)) removed = true;
        }
      }
      return removed;
    }

    var curGraphic = Boolean(inGraphicPost || node.images || node.image_infos || node.image_post_info || node.graphicCustom);

    if (!isCommentContext) {
      for (var di = 0; di < DIRECT_STRIP_KEYS.length; di++) {
        var dk = DIRECT_STRIP_KEYS[di];
        if (Object.prototype.hasOwnProperty.call(node, dk)) {
          if (hasNonEmptyAdPayload(node[dk])) {
            delete node[dk];
            removed = true;
          } else if (node[dk] != null && typeof node[dk] === "object" && !Array.isArray(node[dk])) {
            delete node[dk];
            removed = true;
          }
        }
      }
      // 非图文轮播视频（无 images / image_infos / image_post_info / graphicCustom，含父层 itemCell 继承）剥离悬浮「音乐链接」载体字段（视频本身音频已内嵌在 play_addr / videoInfo MP4 流中）
      if (!curGraphic) {
        var musicKeys = ["music", "music_info", "bgm_info", "added_sound_music_info", "original_music_info"];
        for (var mi = 0; mi < musicKeys.length; mi++) {
          var mk = musicKeys[mi];
          if (Object.prototype.hasOwnProperty.call(node, mk) && node[mk] != null) {
            delete node[mk];
            removed = true;
          }
        }
      }
      for (var fi = 0; fi < DIRECT_FALSE_FLAG_KEYS.length; fi++) {
        var fk = DIRECT_FALSE_FLAG_KEYS[fi];
        if (Object.prototype.hasOwnProperty.call(node, fk)) {
          if (node[fk] === true) {
            node[fk] = false;
            removed = true;
          } else if (node[fk] === 1) {
            node[fk] = 0;
            removed = true;
          } else if (node[fk] === "1") {
            node[fk] = "0";
            removed = true;
          }
        }
      }
    }

    for (var k in node) {
      if (!Object.prototype.hasOwnProperty.call(node, k)) continue;
      if (PROTECTED_LEAF_SUBTREES[k]) continue;
      var val = node[k];
      if (val == null) continue;

      if (typeof val === "string") {
        if (PURE_PROSE_STRING_KEYS[k]) continue;
        if (!JSON_STRING_CARRIER_KEYS[k] || val.length <= 2) continue;
        var trimmed = val.trim();
        var firstCh = trimmed.charAt(0);
        if ((firstCh === "{" || firstCh === "[") && FAST_SUB_GATE_RE.test(trimmed)) {
          try {
            var p = parseJsonSafe(val);
            if (p.value && typeof p.value === "object") {
              if (!isCommentContext && WIDGET_ONLY_STRING_KEYS[k] && !isStructuralContainer(p.value) && matchesWidgetTarget(p.value)) {
                delete node[k];
                removed = true;
                continue;
              }
              if (cleanSubWidgetsDeep(p.value, depth + 1, isCommentContext, curGraphic)) {
                node[k] = stringifyJsonSafe(p);
                removed = true;
              }
            }
          } catch (_) {}
        } else if (val.length > 16 && val.slice(0, 3) === "eyJ" && /^[A-Za-z0-9+/=_-]+$/.test(val)) {
          try {
            var dec = decodeBase64Utf8(val);
            if (dec && (dec.charAt(0) === "{" || dec.charAt(0) === "[") && FAST_SUB_GATE_RE.test(dec)) {
              var pb = parseJsonSafe(dec);
              if (pb.value && typeof pb.value === "object") {
                if (!isCommentContext && WIDGET_ONLY_STRING_KEYS[k] && !isStructuralContainer(pb.value) && matchesWidgetTarget(pb.value)) {
                  delete node[k];
                  removed = true;
                  continue;
                }
                if (cleanSubWidgetsDeep(pb.value, depth + 1, isCommentContext, curGraphic)) {
                  var reStr = stringifyJsonSafe(pb);
                  var isUrlSafe = val.indexOf("-") >= 0 || val.indexOf("_") >= 0;
                  var hasPad = val.indexOf("=") >= 0;
                  node[k] = encodeBase64Utf8(reStr, isUrlSafe, hasPad);
                  removed = true;
                }
              }
            }
          } catch (_) {}
        }
        continue;
      }

      if (Array.isArray(val)) {
        if (val.length === 0) continue;
        if (CONTENT_OR_COMMENT_LIST_KEYS[k]) {
          var listIsComment = isCommentContext || COMMENT_LIST_KEYS[k] === 1 || (isCommentApi && k === "data");
          if (!listIsComment) {
            var beforeLen = val.length;
            val = val.filter(function (item) {
              return !(item && typeof item === "object" && isAdContentObj(item));
            });
            if (val.length !== beforeLen) {
              node[k] = val;
              removed = true;
            }
          }
          for (var ci = 0; ci < val.length; ci++) {
            if (val[ci] && typeof val[ci] === "object") {
              if (cleanSubWidgetsDeep(val[ci], depth + 1, listIsComment, curGraphic)) removed = true;
            }
          }
        } else {
          var nextArr = [];
          var arrChanged = false;
          for (var wi = 0; wi < val.length; wi++) {
            var el = val[wi];
            if (!el || typeof el !== "object") {
              nextArr.push(el);
              continue;
            }
            if (isStructuralContainer(el)) {
              if (cleanSubWidgetsDeep(el, depth + 1, isCommentContext, curGraphic)) removed = true;
              nextArr.push(el);
              continue;
            }
            if (!isCommentContext && matchesWidgetTarget(el)) {
              arrChanged = true;
              continue;
            }
            if (cleanSubWidgetsDeep(el, depth + 1, isCommentContext, curGraphic)) removed = true;
            nextArr.push(el);
          }
          if (arrChanged) {
            node[k] = nextArr;
            removed = true;
          }
        }
        continue;
      }

      if (typeof val === "object") {
        var isContainer = WRAPPER_CONTAINER_KEYS[k] === 1 || isStructuralContainer(val);
        if (isContainer) {
          var subIsComment = isCommentContext || k === "comment" || k === "reply";
          var childHit = cleanSubWidgetsDeep(val, depth + 1, subIsComment, curGraphic);
          if (childHit) {
            removed = true;
          } else if (depth === 0 && k === "data" && !isCommentApi && !isStructuralContainer(val) && matchesWidgetTarget(val)) {
            node[k] = {};
            removed = true;
          }
        } else {
          if (!isCommentContext && matchesWidgetTarget(val)) {
            delete node[k];
            removed = true;
          } else if (cleanSubWidgetsDeep(val, depth + 1, isCommentContext, curGraphic)) {
            removed = true;
          }
        }
      }
    }

    return removed;
  }

  function isAdJsonString(str, skipButtonTextMatch) {
    if (!str || typeof str !== "string" || !FAST_AD_HINT_RE.test(str)) return false;
    if (AD_CDN_OR_SCHEME_RE.test(str)) return true;
    if (!skipButtonTextMatch) {
      if (CTA_BUTTON_RE.test(str)) return true;
      if (BUY_COUNT_RE.test(str)) return true;
    }
    return false;
  }

  function isAdContentObj(c) {
    if (!c || typeof c !== "object") return false;
    if (
      c.label === "广告" ||
      c.label === "推广" ||
      c.label === "商业推广" ||
      c.is_ad === true ||
      c.is_ad === 1 ||
      c.isAD === true ||
      c.isAD === 1 ||
      c.is_ads === true ||
      c.is_ads === 1 ||
      c.is_gd_ad === true ||
      c.is_topview === true ||
      c.is_douplus_ad === true ||
      c.has_m3u8_ad === true ||
      c.has_mp4_ad === true ||
      Number(c.aweme_type) === 34 ||
      Boolean(c.ad_id) ||
      Boolean(c.adID) ||
      Boolean(c.ad_label) ||
      hasNonEmptyAdPayload(c.ad) ||
      hasNonEmptyAdPayload(c.adCell) ||
      hasNonEmptyAdPayload(c.raw_ad_data) ||
      hasNonEmptyAdPayload(c.rawAdData) ||
      hasNonEmptyAdPayload(c.aweme_raw_ad) ||
      hasNonEmptyAdPayload(c.raw_ad_data_v2) ||
      hasNonEmptyAdPayload(c.ad_data) ||
      hasNonEmptyAdPayload(c.adData) ||
      hasNonEmptyAdPayload(c.ad_info) ||
      hasNonEmptyAdPayload(c.adInfo) ||
      hasNonEmptyAdPayload(c.ad_button) ||
      hasNonEmptyAdPayload(c.comment_ad) ||
      hasNonEmptyAdPayload(c.ecom_card) ||
      hasNonEmptyAdPayload(c.ecomCard) ||
      hasNonEmptyAdPayload(c.goods_info) ||
      hasNonEmptyAdPayload(c.goodsInfo) ||
      hasNonEmptyAdPayload(c.commodity)
    ) {
      return true;
    }
    var ic = (c.itemCell && typeof c.itemCell === "object")
      ? c.itemCell
      : (c.assembleCell && c.assembleCell.itemCell && typeof c.assembleCell.itemCell === "object" ? c.assembleCell.itemCell : null);
    if (c.assembleCell && hasNonEmptyAdPayload(c.assembleCell.adCell)) return true;
    if (ic) {
      if (ic.articleClassification && (ic.articleClassification.isAD === true || ic.articleClassification.isAD === 1)) return true;
      if (ic.tagInfo && typeof ic.tagInfo.tag === "string" && /^ad(?:_|$)/i.test(ic.tagInfo.tag)) return true;
      if (hasNonEmptyAdPayload(ic.adInfo) || hasNonEmptyAdPayload(ic.adData) || hasNonEmptyAdPayload(ic.rawAdData) || hasNonEmptyAdPayload(ic.ecomCard) || hasNonEmptyAdPayload(ic.goodsInfo)) {
        return true;
      }
    }
    if (typeof c.tag === "string" && /^ad(?:_|$)/i.test(c.tag)) return true;
    if (
      !c.user_info &&
      !c.media_info &&
      !c.author &&
      !c.user &&
      !c.source &&
      !c.video &&
      typeof c.schema === "string" &&
      /^sslocal:\/\/(?:compact_)?send_(?:thread|post)/i.test(c.schema)
    ) {
      return true;
    }
    return false;
  }

  var COMMENT_PROSE_STRIP_KEYS = {
    text: 1,
    content: 1,
    rich_content: 1,
    content_unescape: 1,
    reply_text: 1,
    reply_list: 1,
    reply_to_comment: 1,
    share_info: 1,
    user_name: 1,
    screen_name: 1,
    nickname: 1,
    title: 1,
    abstract: 1,
    desc: 1,
    description: 1
  };

  function stripCommentProseDeep(val, depth) {
    if (!val || typeof val !== "object" || depth > 5) return val;
    if (Array.isArray(val)) {
      var arr = [];
      for (var i = 0; i < val.length; i++) {
        arr.push(stripCommentProseDeep(val[i], depth + 1));
      }
      return arr;
    }
    var out = {};
    for (var k in val) {
      if (!Object.prototype.hasOwnProperty.call(val, k)) continue;
      if (COMMENT_PROSE_STRIP_KEYS[k]) continue;
      out[k] = stripCommentProseDeep(val[k], depth + 1);
    }
    return out;
  }

  function isAdCommentItem(item) {
    if (!item || typeof item !== "object") return false;
    if (isAdContentObj(item)) return true;
    if (item.comment && typeof item.comment === "object" && isAdContentObj(item.comment)) {
      return true;
    }
    // 评论区：递归剥离全部读者评论正文/回复引用/昵称后，仅检测明确广告/商城图床或带货协议，禁用纯文本按钮匹配，杜绝误删真实读者评论
    var clone = stripCommentProseDeep(item, 0);
    var s = JSON.stringify(clone);
    if (isAdJsonString(s, true)) return true;
    if (s.indexOf('\\"') >= 0 && FAST_AD_HINT_RE.test(s)) {
      var unescaped = s.replace(/\\"/g, '"');
      if (isAdJsonString(unescaped, true)) return true;
    }
    return false;
  }

  function isMultiCardShelfObj(o) {
    if (!o || typeof o !== "object" || Array.isArray(o) || isAdContentObj(o)) return false;
    if (Number(o.cell_type) === 48 && Array.isArray(o.data) && o.data.length >= 1) return true;
    var shelfKeys = [
      "data", "small_video_list", "ugc_video_list", "video_list", "video_cards",
      "item_list", "aweme_list", "items", "sub_items", "sub_item_list",
      "cards", "card_list", "cell_list", "cell_items", "item_cells", "list"
    ];
    for (var i = 0; i < shelfKeys.length; i++) {
      var arr = o[shelfKeys[i]];
      if (Array.isArray(arr) && arr.length >= 2) return true;
    }
    return false;
  }

  function isAdFeedItem(item) {
    if (!item || typeof item !== "object") return false;
    if (isCommentApi) return isAdCommentItem(item);
    if (isAdContentObj(item)) return true;
    if (item.assembleCell && typeof item.assembleCell === "object") {
      if (isAdContentObj(item.assembleCell)) return true;
      return false;
    }
    if (item.aweme_info && typeof item.aweme_info === "object" && isAdContentObj(item.aweme_info)) return true;
    if (item.cell_room && typeof item.cell_room === "object" && isAdContentObj(item.cell_room)) return true;

    if (typeof item.content === "string" && item.content.length > 2) {
      var parsedContent = null;
      var isMultiShelf = false;
      if (FAST_AD_HINT_RE.test(item.content) || /compact_send_thread|send_post/i.test(item.content)) {
        try {
          parsedContent = JSON.parse(item.content);
        } catch (_) {}
      }
      if (parsedContent && typeof parsedContent === "object") {
        if (isAdContentObj(parsedContent)) return true;
        if (isMultiCardShelfObj(parsedContent)) {
          isMultiShelf = true;
        } else if (typeof parsedContent.raw_data === "string" && parsedContent.raw_data.length > 2) {
          try {
            var parsedRaw = JSON.parse(parsedContent.raw_data);
            if (isAdContentObj(parsedRaw)) return true;
            if (isMultiCardShelfObj(parsedRaw)) isMultiShelf = true;
          } catch (_) {}
          if (!isMultiShelf && isAdJsonString(parsedContent.raw_data, false)) return true;
        }
      }
      if (!isMultiShelf && isAdJsonString(item.content, false)) return true;
    }

    var shallow = {};
    var hasOuter = false;
    for (var k in item) {
      if (k !== "content" && Object.prototype.hasOwnProperty.call(item, k)) {
        shallow[k] = item[k];
        hasOuter = true;
      }
    }
    if (hasOuter) {
      var outerStr = JSON.stringify(shallow);
      if (isAdJsonString(outerStr, false)) return true;
      if (outerStr.indexOf('\\"') >= 0 && FAST_AD_HINT_RE.test(outerStr)) {
        var unescaped = outerStr.replace(/\\"/g, '"');
        if (isAdJsonString(unescaped, false)) return true;
      }
    }

    return false;
  }

  function filterFeedListInPlace(holder, key, useCommentFilter) {
    if (!holder || typeof holder !== "object" || !Array.isArray(holder[key]) || holder[key].length === 0) {
      return false;
    }
    var before = holder[key].length;
    holder[key] = holder[key].filter(function (item) {
      return useCommentFilter ? !isAdCommentItem(item) : !isAdFeedItem(item);
    });
    return holder[key].length !== before;
  }

  try {
    var parsedRoot = parseJsonSafe(body);
    var obj = parsedRoot.value;
    if (!obj || typeof obj !== "object") {
      $done({});
      return;
    }

    // 兼容超长 >2KB 查询串导致 Loon $request.url 为空串 "" 时的评论流识别，保护真实读者评论不被按信息流卡片过滤
    if (!isCommentApi && !Array.isArray(obj)) {
      var d0 = Array.isArray(obj.data) && obj.data.length > 0 ? obj.data[0] : null;
      var dd0 = obj.data && typeof obj.data === "object" && !Array.isArray(obj.data) && Array.isArray(obj.data.data) && obj.data.data.length > 0
        ? obj.data.data[0]
        : null;
      if (
        Array.isArray(obj.stick_comments) ||
        (d0 && typeof d0 === "object" && ((d0.comment && d0.comment.text !== undefined) || (d0.reply_id !== undefined && d0.text !== undefined))) ||
        (dd0 && typeof dd0 === "object" && (dd0.text !== undefined || (dd0.comment && dd0.comment.text !== undefined)))
      ) {
        isCommentApi = true;
      }
    }

    var changed = false;

    // 1. 过滤信息流 / 短视频流 / 评论流中的整条硬广与商城软广卡片
    var rootFeedKeys = ["data", "feed_data", "sub_data", "aweme_list", "item_list", "cards"];
    for (var ri = 0; ri < rootFeedKeys.length; ri++) {
      var rk = rootFeedKeys[ri];
      if (filterFeedListInPlace(obj, rk, isCommentApi && rk === "data")) {
        changed = true;
      }
    }
    if (filterFeedListInPlace(obj, "stick_comments", true)) {
      changed = true;
    }
    if (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)) {
      if (isCommentApi) {
        if (filterFeedListInPlace(obj.data, "data", true)) changed = true;
      } else {
        var nestedFeedKeys = ["data", "feed_data", "sub_data", "aweme_list", "item_list", "cards", "video_list"];
        for (var ni = 0; ni < nestedFeedKeys.length; ni++) {
          if (filterFeedListInPlace(obj.data, nestedFeedKeys[ni], false)) {
            changed = true;
          }
        }
      }
    }

    // 2. 深度递归剥离正常视频/文章/评论顶层挂载中的「发文有奖 · 去讨论」底部横条与「拍同款 · 跟拍同款视频」悬浮锚点栏
    if (cleanSubWidgetsDeep(obj, 0, false, false)) {
      changed = true;
    }

    if (changed) {
      var outStr = stringifyJsonSafe(parsedRoot);
      var rawHdrs = $response && $response.headers;
      if (rawHdrs && typeof rawHdrs === "object") {
        var touchHdrs = false;
        var nextHdrs = {};
        for (var hk in rawHdrs) {
          if (!Object.prototype.hasOwnProperty.call(rawHdrs, hk)) continue;
          var lk = hk.toLowerCase();
          if (lk === "content-length") {
            touchHdrs = true;
            continue;
          }
          if (lk === "x-stream-response-datalen") {
            var byteLen = typeof TextEncoder !== "undefined"
              ? new TextEncoder().encode(outStr).length
              : unescape(encodeURIComponent(outStr)).length;
            nextHdrs[hk] = String(byteLen);
            touchHdrs = true;
          } else {
            nextHdrs[hk] = rawHdrs[hk];
          }
        }
        if (touchHdrs) {
          $done({ headers: nextHdrs, body: outStr });
          return;
        }
      }
      $done({ body: outStr });
      return;
    }
  } catch (_) {}

  $done({});
})();
