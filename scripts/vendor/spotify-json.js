(function () {
  try {
    const hdrs = (typeof $request !== "undefined" && $request && $request.headers) || {};
    let raw = typeof $request !== "undefined" && $request ? $request.url : "";
    if (!raw && typeof hdrs[":path"] === "string" && hdrs[":path"].startsWith("/")) {
      const host = hdrs[":authority"] || hdrs["Host"] || hdrs["host"] || "spclient.wg.spotify.com";
      raw = "https://" + host + hdrs[":path"];
    }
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
