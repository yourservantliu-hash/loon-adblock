(function () {
  if (typeof $response === "undefined") {
    $done({});
    return;
  }

  var req = typeof $request === "object" && $request ? $request : {};
  var res = typeof $response === "object" && $response ? $response : {};
  var body = res.body;

  if (!(body instanceof Uint8Array) || body.length === 0 || body.length > 524288) {
    $done({});
    return;
  }

  function getHeader(name) {
    var h = req.headers || {};
    var want = String(name).toLowerCase();
    if (Array.isArray(h)) {
      for (var i = 0; i < h.length; i++) {
        var f = h[i] && h[i].field;
        if (f && String(f).toLowerCase() === want) return String(h[i].value || "");
      }
      return "";
    }
    for (var k in h) {
      if (Object.prototype.hasOwnProperty.call(h, k) && String(k).toLowerCase() === want) {
        return String(h[k] || "");
      }
    }
    return "";
  }

  function rpidFromUrl(url) {
    var m = /[?&]rpid=([^&#]+)/i.exec(String(url || ""));
    if (!m) return "";
    try {
      return decodeURIComponent(m[1]);
    } catch (_) {
      return m[1];
    }
  }

  var urlStr = String(req.url || (req.headers && (req.headers[":path"] || req.headers[":Path"])) || "");
  var rpid = getHeader("rpid").trim() || rpidFromUrl(urlStr).trim();

  var nativeDecoder = null;
  if (typeof TextDecoder !== "undefined") {
    try {
      nativeDecoder = new TextDecoder("utf-8");
    } catch (_) {
      nativeDecoder = null;
    }
  }

  function decodeUtf8(bytes) {
    if (!bytes || !bytes.length) return "";
    if (nativeDecoder) {
      try {
        return nativeDecoder.decode(bytes);
      } catch (_) {}
    }
    var out = "";
    var i = 0;
    var len = bytes.length;
    while (i < len) {
      var c = bytes[i++];
      if (c < 0x80) {
        out += String.fromCharCode(c);
      } else if (c >= 0xc0 && c < 0xe0 && i < len) {
        out += String.fromCharCode(((c & 0x1f) << 6) | (bytes[i++] & 0x3f));
      } else if (c >= 0xe0 && c < 0xf0 && i + 1 < len) {
        var c2 = bytes[i++];
        var c3 = bytes[i++];
        out += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f));
      } else if (c >= 0xf0 && i + 2 < len) {
        var u =
          ((c & 0x07) << 18) |
          ((bytes[i++] & 0x3f) << 12) |
          ((bytes[i++] & 0x3f) << 6) |
          (bytes[i++] & 0x3f);
        u -= 0x10000;
        out += String.fromCharCode(0xd800 + (u >> 10), 0xdc00 + (u & 0x3ff));
      }
    }
    return out;
  }

  function asciiBytes(s) {
    var a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 0xff;
    return a;
  }

  function findBytes(hay, needle, fromIndex) {
    var max = hay.length - needle.length;
    var n0 = needle[0];
    for (var i = fromIndex || 0; i <= max; i++) {
      if (hay[i] !== n0) continue;
      var ok = true;
      for (var j = 1; j < needle.length; j++) {
        if (hay[i + j] !== needle[j]) {
          ok = false;
          break;
        }
      }
      if (ok) return i;
    }
    return -1;
  }

  var B_ADVERT_LOWER = asciiBytes("advert");
  var B_ADVERT_UPPER = asciiBytes("ADVERT");
  var B_ADBLACK = asciiBytes("adBlackList");

  // Layer 1: Binary-safe equal-length startup config rewrite (umestartup & device config blobs).
  // Preserves 100% of surrounding binary Protobuf varint framing without UTF-8 corruption.
  function patchStartupConfigBytes(src) {
    if (findBytes(src, B_ADVERT_LOWER, 0) === -1 && findBytes(src, B_ADBLACK, 0) === -1) {
      return { bytes: src, changed: false };
    }
    var working = src;
    var cloned = false;
    function ensureClone() {
      if (!cloned) {
        working = new Uint8Array(src.length);
        working.set(src);
        cloned = true;
      }
    }

    var patBlack0 = asciiBytes('"adBlackList":"0"');
    var repBlack1 = asciiBytes('"adBlackList":"1"');
    var idx = 0;
    while ((idx = findBytes(working, patBlack0, idx)) !== -1) {
      ensureClone();
      working.set(repBlack1, idx);
      idx += patBlack0.length;
    }

    var timeoutKeys = [
      asciiBytes('"advertImageTimeout":'),
      asciiBytes('"advertTotalTimeout":')
    ];
    for (var k = 0; k < timeoutKeys.length; k++) {
      var keyBytes = timeoutKeys[k];
      var pos = 0;
      while ((pos = findBytes(working, keyBytes, pos)) !== -1) {
        var valPos = pos + keyBytes.length;
        while (valPos < working.length && working[valPos] === 0x20) valPos++;
        if (valPos < working.length && working[valPos] === 0x22) {
          // Quoted string timeout, e.g. "2000" / "2500" -> "0000"
          var dStart = valPos + 1;
          var dEnd = dStart;
          while (dEnd < working.length && working[dEnd] >= 0x30 && working[dEnd] <= 0x39) {
            dEnd++;
          }
          if (dEnd > dStart && dEnd < working.length && working[dEnd] === 0x22) {
            for (var p = dStart; p < dEnd; p++) {
              if (working[p] !== 0x30) {
                ensureClone();
                working[p] = 0x30;
              }
            }
          }
        } else if (valPos < working.length && working[valPos] >= 0x30 && working[valPos] <= 0x39) {
          // Unquoted integer timeout, e.g. 2500 -> 0    (valid JSON number, exact byte length)
          var nEnd = valPos;
          while (nEnd < working.length && working[nEnd] >= 0x30 && working[nEnd] <= 0x39) {
            nEnd++;
          }
          if (nEnd > valPos && (nEnd >= working.length || working[nEnd] !== 0x2e)) {
            var needZero = working[valPos] !== 0x30 || nEnd > valPos + 1;
            if (needZero) {
              ensureClone();
              working[valPos] = 0x30;
              for (var q = valPos + 1; q < nEnd; q++) working[q] = 0x20;
            }
          }
        }
        pos = valPos;
      }
    }

    return { bytes: working, changed: cloned };
  }

  var budget = 60000;
  function readVarint(bytes, pos) {
    var value = 0;
    var shift = 0;
    while (pos < bytes.length && shift < 53) {
      var byte = bytes[pos++];
      value += (byte & 0x7f) * Math.pow(2, shift);
      if ((byte & 0x80) === 0) return [value, pos];
      shift += 7;
    }
    throw new Error("Bad varint");
  }

  function writeVarint(value) {
    var out = [];
    while (value > 127) {
      out.push((value & 0x7f) | 0x80);
      value = Math.floor(value / 128);
    }
    out.push(value);
    return new Uint8Array(out);
  }

  function parseFields(bytes) {
    var fields = [];
    var pos = 0;
    while (pos < bytes.length) {
      if (--budget < 0) throw new Error("Budget exceeded");
      var start = pos;
      var rv = readVarint(bytes, pos);
      var tag = rv[0];
      pos = rv[1];
      var fieldNo = Math.floor(tag / 8);
      var wireType = tag & 7;
      if (fieldNo < 1 || fieldNo > 536870911) throw new Error("Bad fieldNo");
      var value = 0;
      var payloadStart = -1;
      var payloadEnd = -1;
      if (wireType === 0) {
        var vv = readVarint(bytes, pos);
        value = vv[0];
        pos = vv[1];
      } else if (wireType === 1) {
        pos += 8;
      } else if (wireType === 2) {
        var lv = readVarint(bytes, pos);
        var len = lv[0];
        pos = lv[1];
        payloadStart = pos;
        pos += len;
        payloadEnd = pos;
      } else if (wireType === 5) {
        pos += 4;
      } else {
        throw new Error("Unsupported wireType " + wireType);
      }
      if (pos > bytes.length) throw new Error("Truncated field");
      fields.push({
        fieldNo: fieldNo,
        wireType: wireType,
        value: value,
        start: start,
        end: pos,
        payloadStart: payloadStart,
        payloadEnd: payloadEnd
      });
    }
    return fields;
  }

  function concat(parts) {
    var total = 0;
    for (var i = 0; i < parts.length; i++) total += parts[i].length;
    var out = new Uint8Array(total);
    var offset = 0;
    for (var j = 0; j < parts.length; j++) {
      out.set(parts[j], offset);
      offset += parts[j].length;
    }
    return out;
  }

  function wrapLengthField(fieldNo, payload) {
    return concat([writeVarint(fieldNo * 8 + 2), writeVarint(payload.length), payload]);
  }

  function payloadOf(bytes, field) {
    return bytes.subarray(field.payloadStart, field.payloadEnd);
  }

  // Splash, popup, activity, message & community ad RPCs:
  // Return valid HTTP 200 Protobuf envelope (pret=0) with empty field 7 page so Umetrip
  // overwrites and clears any previously cached splash/popup ad schedules on disk.
  var EMPTY_PAYLOAD_RPIDS = [
    "1000019",
    "1420002",
    "1370286",
    "1370126",
    "1430064",
    "1120002",
    "1130016"
  ];
  var TARGET_GROUPS = [111353, 111435, 111357, 111442, 10673];
  var TARGET_NAMES = /无行程机票直销卡片|发现目的地|本地服务标题|新人券包/;
  var MY_PAGE_GROUPS = [111402, 111403, 111404];
  var WATERFALL_ADS = /瀑布流_特价机票|瀑布流_租车卡片/;

  function emptyPage() {
    return concat([
      wrapLengthField(1, new Uint8Array(0)),
      new Uint8Array([0x10, 0x00]),
      new Uint8Array([0x20, 0x00])
    ]);
  }

  function emptyPayload(bytes) {
    var fields = parseFields(bytes);
    var kept = [];
    var page = emptyPage();
    var hit = false;
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i];
      if (f.fieldNo === 7 && f.wireType === 2) {
        kept.push(wrapLengthField(7, page));
        hit = true;
      } else {
        kept.push(bytes.subarray(f.start, f.end));
      }
    }
    return hit ? concat(kept) : null;
  }

  function isBookText(s) {
    return /云上书城|\\u4e91\\u4e0a\\u4e66\\u57ce|%E4%BA%91%E4%B8%8A%E4%B9%A6%E5%9F%8E/i.test(s);
  }

  function cleanSectionSubCards(sectionBytes) {
    var sText = decodeUtf8(sectionBytes).replace(/\\\//g, "/");
    if (sText.indexOf("/fs/advert/polite/") < 0) return null;
    if (sText.indexOf("/fs/advert/icon/") >= 0 || isBookText(sText)) return null;
    var fields = parseFields(sectionBytes);
    var parts = [];
    var num = 0;
    var drop = 0;
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i];
      if (f.fieldNo === 8 && f.wireType === 2) {
        num++;
        var cardPayload = payloadOf(sectionBytes, f);
        var cardText = decodeUtf8(cardPayload).replace(/\\\//g, "/");
        if (
          cardText.indexOf("/fs/advert/icon/") < 0 &&
          !isBookText(cardText) &&
          /\/fs\/advert\/polite\/\d/.test(cardText)
        ) {
          drop++;
          continue;
        }
      }
      parts.push(sectionBytes.subarray(f.start, f.end));
    }
    if (drop === 0) return null;
    if (num > 0 && drop === num) return "DROP_ALL";
    return concat(parts);
  }

  function parseSection(bytes) {
    var fields;
    try {
      fields = parseFields(bytes);
    } catch (_) {
      return null;
    }
    var groupId = -1;
    var hasCard = false;
    var advert = false;
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i];
      if (f.fieldNo === 2 && f.wireType === 0) groupId = f.value;
      if ((f.fieldNo === 8 || f.fieldNo === 32) && f.wireType === 2) hasCard = true;
      if (
        f.fieldNo === 37 &&
        f.wireType === 2 &&
        decodeUtf8(payloadOf(bytes, f)).trim() === "ADVERT"
      ) {
        advert = true;
      }
    }
    if (!hasCard) return null;
    return { groupId: groupId, advert: advert };
  }

  function sectionShouldRemove(bytes) {
    var info = parseSection(bytes);
    if (!info) return false;
    if (info.advert) return true;
    if (TARGET_GROUPS.indexOf(info.groupId) >= 0) return true;
    return TARGET_NAMES.test(decodeUtf8(bytes));
  }

  // Targeted blacklist (NO strict groupId whitelist, so live flight itinerary, boarding pass,
  // gate change & travel tool cards are 100% preserved while traveling).
  function cleanSectionList(bytes, stats) {
    var fields = parseFields(bytes);
    var kept = [];
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i];
      if (f.fieldNo === 5 && f.wireType === 2) {
        var sec = payloadOf(bytes, f);
        if (sectionShouldRemove(sec)) {
          stats.removed++;
          continue;
        }
        var cleanedSec = null;
        try {
          cleanedSec = cleanSectionSubCards(sec);
        } catch (_) {
          cleanedSec = null;
        }
        if (cleanedSec === "DROP_ALL") {
          stats.removed++;
          continue;
        }
        if (cleanedSec instanceof Uint8Array) {
          stats.removed++;
          kept.push(wrapLengthField(5, cleanedSec));
          continue;
        }
      }
      kept.push(bytes.subarray(f.start, f.end));
    }
    return concat(kept);
  }

  function cleanHomeOuter(p7, stats) {
    var fields = parseFields(p7);
    var kept = [];
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i];
      if (f.fieldNo === 1 && f.wireType === 2) {
        var p1 = payloadOf(p7, f);
        var p1Fields = parseFields(p1);
        var p1Kept = [];
        for (var j = 0; j < p1Fields.length; j++) {
          var pf = p1Fields[j];
          if (pf.fieldNo === 2 && pf.wireType === 2) {
            var list = cleanSectionList(payloadOf(p1, pf), stats);
            p1Kept.push(wrapLengthField(2, list));
          } else {
            p1Kept.push(p1.subarray(pf.start, pf.end));
          }
        }
        kept.push(wrapLengthField(1, concat(p1Kept)));
      } else {
        kept.push(p7.subarray(f.start, f.end));
      }
    }
    return concat(kept);
  }

  function deepClean(bytes, depth) {
    var fields = parseFields(bytes);
    var kept = [];
    var removed = 0;
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i];
      if (f.wireType !== 2) {
        kept.push(bytes.subarray(f.start, f.end));
        continue;
      }
      var payload = payloadOf(bytes, f);
      if (payload.length > 80 && sectionShouldRemove(payload)) {
        removed++;
        continue;
      }
      var sub = 0;
      var newPayload = payload;
      if (depth > 0 && payload.length > 80) {
        var head = payload[0];
        if (head !== 0x7b && head !== 0x5b && head !== 0x68 && head !== 0x20) {
          try {
            var r = deepClean(payload, depth - 1);
            if (r[1] > 0) {
              newPayload = r[0];
              sub = r[1];
            }
          } catch (_) {
            sub = 0;
          }
        }
      }
      if (sub > 0) {
        kept.push(wrapLengthField(f.fieldNo, newPayload));
        removed += sub;
      } else {
        kept.push(bytes.subarray(f.start, f.end));
      }
    }
    return [concat(kept), removed];
  }

  function cleanMyPageOuter(p7, stats) {
    var fields = parseFields(p7);
    var kept = [];
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i];
      if (f.fieldNo === 1 && f.wireType === 2) {
        var p1 = payloadOf(p7, f);
        var p1Fields = parseFields(p1);
        var p1Kept = [];
        for (var j = 0; j < p1Fields.length; j++) {
          var pf = p1Fields[j];
          if (pf.fieldNo === 11 && pf.wireType === 2) {
            var listBytes = payloadOf(p1, pf);
            var lFields = parseFields(listBytes);
            var lKept = [];
            for (var m = 0; m < lFields.length; m++) {
              var lf = lFields[m];
              if (lf.fieldNo === 5 && lf.wireType === 2) {
                var recText = decodeUtf8(payloadOf(listBytes, lf)).replace(/\\\//g, "/");
                var keepRec = true;
                if (
                  /"title"\s*:\s*"客服"/.test(recText) ||
                  recText.indexOf("我的证件") >= 0 ||
                  recText.indexOf("常客卡") >= 0 ||
                  recText.indexOf("我的行程") >= 0 ||
                  recText.indexOf("全部订单") >= 0
                ) {
                  keepRec = true;
                } else {
                  for (var g = 0; g < MY_PAGE_GROUPS.length; g++) {
                    var gid = MY_PAGE_GROUPS[g];
                    if (
                      recText.indexOf('"groupId":' + gid) >= 0 ||
                      recText.indexOf('"groupId": ' + gid) >= 0
                    ) {
                      keepRec = false;
                      break;
                    }
                  }
                  if (
                    keepRec &&
                    (recText.indexOf("会员卡片") >= 0 ||
                      (recText.indexOf("我的页") >= 0 && recText.indexOf("腰部") >= 0) ||
                      /"title"\s*:\s*"票券权益"/.test(recText) ||
                      /"hasOperationCard"\s*:\s*true/.test(recText) ||
                      /"trackName"\s*:\s*"(?:equity|advert)"/.test(recText) ||
                      /\/fs\/advert\/(?!icon\/)/.test(recText))
                  ) {
                    keepRec = false;
                  }
                }
                if (!keepRec) {
                  stats.removed++;
                  continue;
                }
              }
              lKept.push(listBytes.subarray(lf.start, lf.end));
            }
            p1Kept.push(wrapLengthField(11, concat(lKept)));
          } else {
            p1Kept.push(p1.subarray(pf.start, pf.end));
          }
        }
        kept.push(wrapLengthField(1, concat(p1Kept)));
      } else {
        kept.push(p7.subarray(f.start, f.end));
      }
    }
    return concat(kept);
  }

  function cleanMarketing1000017(p7) {
    var fields = parseFields(p7);
    var kept = [];
    var changed = false;
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i];
      if (!changed && f.fieldNo === 1 && f.wireType === 2) {
        var pl = payloadOf(p7, f);
        if (pl.length > 2 && pl[0] === 0x7b) {
          kept.push(wrapLengthField(1, new Uint8Array([0x7b, 0x7d])));
          changed = true;
          continue;
        }
      }
      kept.push(p7.subarray(f.start, f.end));
    }
    return changed ? concat(kept) : null;
  }

  function cleanWaterfall1000029(p7, stats) {
    function filterPath(bytes, path) {
      var fields = parseFields(bytes);
      var kept = [];
      for (var i = 0; i < fields.length; i++) {
        var f = fields[i];
        if (path.length === 0) {
          if (f.fieldNo === 8 && f.wireType === 2) {
            var itemBytes = payloadOf(bytes, f);
            var itemFields = parseFields(itemBytes);
            var drop = false;
            for (var j = 0; j < itemFields.length; j++) {
              if (itemFields[j].fieldNo === 3 && itemFields[j].wireType === 2) {
                var name = decodeUtf8(payloadOf(itemBytes, itemFields[j]));
                if (WATERFALL_ADS.test(name)) {
                  drop = true;
                  break;
                }
              }
            }
            if (drop) {
              stats.removed++;
              continue;
            }
          }
          kept.push(bytes.subarray(f.start, f.end));
        } else if (f.fieldNo === path[0] && f.wireType === 2) {
          kept.push(wrapLengthField(path[0], filterPath(payloadOf(bytes, f), path.slice(1))));
        } else {
          kept.push(bytes.subarray(f.start, f.end));
        }
      }
      return concat(kept);
    }
    return filterPath(p7, [1, 1, 5]);
  }

  function isRelevantForClean(bytes) {
    if (
      rpid === "1000002" ||
      rpid === "1100001" ||
      rpid === "1000017" ||
      rpid === "1000029"
    ) {
      return true;
    }
    // Fast C-level Uint8Array pre-check: if request carries an explicit non-home/non-feed rpid
    // and raw bytes contain neither "advert" nor "ADVERT", skip expensive pure-JS UTF-8 decoding
    if (rpid && findBytes(bytes, B_ADVERT_LOWER, 0) === -1 && findBytes(bytes, B_ADVERT_UPPER, 0) === -1) {
      return false;
    }
    var text = decodeUtf8(bytes).replace(/\\\//g, "/");
    if (text.indexOf("/fs/advert/polite/") >= 0) return true;
    if (text.indexOf("ADVERT") >= 0) return true;
    if (TARGET_NAMES.test(text)) return true;
    var allIds = TARGET_GROUPS.concat(MY_PAGE_GROUPS);
    for (var i = 0; i < allIds.length; i++) {
      if (text.indexOf(String(allIds[i])) >= 0) return true;
    }
    return false;
  }

  try {
    var patchedStartup = patchStartupConfigBytes(body);
    var currentBody = patchedStartup.bytes;
    var anyChanged = patchedStartup.changed;

    // umestartup device config has been zero-timeout patched; return immediately if matched on umestartup
    if (
      /\/\/umestartup\.umetrip\.com/i.test(urlStr) ||
      /^umestartup\.umetrip\.com(?::|$)/i.test((getHeader("host") || getHeader(":authority")).trim())
    ) {
      $done(anyChanged ? { body: currentBody } : {});
      return;
    }

    if (EMPTY_PAYLOAD_RPIDS.indexOf(rpid) >= 0) {
      try {
        var stripped = emptyPayload(currentBody);
        if (stripped) {
          $done({ body: stripped });
          return;
        }
      } catch (_) {}
      $done(anyChanged ? { body: currentBody } : {});
      return;
    }

    if (!isRelevantForClean(currentBody)) {
      $done(anyChanged ? { body: currentBody } : {});
      return;
    }

    var topFields = parseFields(currentBody);
    var topKept = [];
    var protoChanged = false;
    var stats = { removed: 0 };

    for (var i = 0; i < topFields.length; i++) {
      var tf = topFields[i];
      if (tf.fieldNo === 7 && tf.wireType === 2) {
        var p7 = payloadOf(currentBody, tf);
        var newP7 = null;
        if (rpid === "1000017") {
          newP7 = cleanMarketing1000017(p7);
          if (newP7) protoChanged = true;
        } else if (rpid === "1000029") {
          var wfP7 = cleanWaterfall1000029(p7, stats);
          if (stats.removed > 0) {
            newP7 = wfP7;
            protoChanged = true;
          }
        } else if (rpid === "1100001") {
          var myP7 = cleanMyPageOuter(p7, stats);
          if (stats.removed > 0) {
            newP7 = myP7;
            protoChanged = true;
          }
        } else {
          var homeP7 = cleanHomeOuter(p7, stats);
          if (stats.removed === 0) {
            var deepRes = deepClean(p7, 4);
            if (deepRes[1] > 0) {
              homeP7 = deepRes[0];
              stats.removed = deepRes[1];
            }
          }
          if (stats.removed > 0) {
            newP7 = homeP7;
            protoChanged = true;
          }
        }
        if (newP7) {
          topKept.push(wrapLengthField(7, newP7));
        } else {
          topKept.push(currentBody.subarray(tf.start, tf.end));
        }
      } else {
        topKept.push(currentBody.subarray(tf.start, tf.end));
      }
    }

    if (protoChanged) {
      $done({ body: concat(topKept) });
    } else if (anyChanged) {
      $done({ body: currentBody });
    } else {
      $done({});
    }
  } catch (_) {
    $done({});
  }
})();
