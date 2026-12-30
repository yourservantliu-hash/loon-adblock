(function () {
  try {
    const raw = typeof $request !== "undefined" && $request ? $request.url : "";
    if (typeof raw !== "string" || raw.length === 0) {
      $done({});
      return;
    }
    let url = raw;
    if (url.includes("com:443")) {
      url = url.replace(/com:443/, "com");
    }
    if (url.includes("platform=iphone")) {
      url = url.replace(/platform=iphone/, "platform=ipad");
    }
    if (url !== raw) {
      $done({ url });
    } else {
      $done({});
    }
  } catch (e) {
    $done({});
  }
})();
