/**
 * AliYunDrive_remove_ads.js — 阿里云盘首页横幅与模块推广净化（自托管加固版）
 * 修复上游缺陷：补齐空包 return、JSON try-catch 容错及 >2KB URL 置空结构兜底。
 */
(() => {
  "use strict";
  try {
    if (typeof $response === "undefined" || !$response || typeof $response.body !== "string" || !$response.body) {
      $done({});
      return;
    }
    const url = (typeof $request !== "undefined" && $request && $request.url) ? String($request.url) : "";
    const obj = JSON.parse($response.body);
    if (!obj || typeof obj !== "object") {
      $done({});
      return;
    }
    let modified = false;
    const dropAnchors = new Set([
      "backup_list_under_mydevice_banner",
      "backup_top_banner",
      "home_bulletin_board",
      "home_top_banner",
      "resource_top_banner",
      "video_top_banner",
    ]);

    if (url.includes("/v1/users/onboard_list") || (!url && Array.isArray(obj.result) && obj.result.some((i) => i && "anchor" in i))) {
      if (Array.isArray(obj.result) && obj.result.length > 0) {
        const before = obj.result.length;
        obj.result = obj.result.filter((i) => !dropAnchors.has(i?.anchor));
        if (obj.result.length !== before) modified = true;
      }
    } else if (url.includes("/v2/users/home/news") || (!url && Array.isArray(obj.result) && obj.result.some((i) => i && "code" in i))) {
      if (Array.isArray(obj.result) && obj.result.length > 0) {
        const before = obj.result.length;
        obj.result = obj.result.filter((i) => !String(i?.code || "").includes("productUpdate"));
        if (obj.result.length !== before) modified = true;
      }
    } else if (
      url.includes("/v1/user/home/widgets") ||
      url.includes("/v2/users/home/widgets") ||
      (!url && ("banners" in obj || "introduceAlipan" in obj || "mainBackup" in obj || "minorBackup" in obj))
    ) {
      for (const k of ["banners", "introduceAlipan", "mainBackup", "minorBackup"]) {
        if (k in obj) {
          delete obj[k];
          modified = true;
        }
      }
    }

    $done(modified ? { body: JSON.stringify(obj) } : {});
  } catch (_) {
    $done({});
  }
})();
