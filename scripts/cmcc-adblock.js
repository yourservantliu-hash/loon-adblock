(function () {
  "use strict";

  var AES_KEY = "RYV0hCV1lV25KYVJ";
  var AES_IV = "VjFSQ1ZtVkQxRTlQ";
  var BIZ_AES_KEY = "GS7VelkJl5IT1uwQ";
  var BIZ_AES_IV = "9791027341711819";
  var H5_AES_KEY = "UVic06tpXgMNiApm";
  var H5_AES_IV = "9791027341711819";
  var RECHARGE_AES_KEY = "043AOQGK6ykklyZA";

  var ARGUMENTS =
    typeof $argument === "object" && $argument !== null ? $argument : {};

  var ARGUMENT_DEFAULTS = {
    HomeBasicClean: true,
    SearchPageClean: true,
    HideTopFamily: false,
    HideTopAge: false,
    HideTopPhone: false,
    HideTopNearby: false,
    HideTopAI: false,
    HideTopEnterprise: false,
    BottomClean: true,
    CommunicationAdClean: true,
    MineClean: true,
    ServicePageClean: true,
    HideMyCheckIn: false,
    HideMyMarketing: false,
    HideMyServices: false,
    HideMyFamilyCube: false,
    HideMyDevicesCube: false,
    HideMyMiniProgram: false,
    HideMyDigitalHuman: false,
    HideMySelections: false,
    HideMyGroup: false,
    HideMyRingtone: false,
    HideMyCloudDrive: false,
    HideMyToolbox: false,
    HideMyLifeServices: false
  };

  function enabled(name) {
    var value = Object.prototype.hasOwnProperty.call(ARGUMENTS, name)
      ? ARGUMENTS[name]
      : ARGUMENT_DEFAULTS[name];
    return value === true || value === "true" || value === 1 || value === "1";
  }

  var SBOX = new Uint8Array([
    0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6b, 0x6f, 0xc5, 0x30, 0x01, 0x67, 0x2b, 0xfe, 0xd7, 0xab, 0x76,
    0xca, 0x82, 0xc9, 0x7d, 0xfa, 0x59, 0x47, 0xf0, 0xad, 0xd4, 0xa2, 0xaf, 0x9c, 0xa4, 0x72, 0xc0,
    0xb7, 0xfd, 0x93, 0x26, 0x36, 0x3f, 0xf7, 0xcc, 0x34, 0xa5, 0xe5, 0xf1, 0x71, 0xd8, 0x31, 0x15,
    0x04, 0xc7, 0x23, 0xc3, 0x18, 0x96, 0x05, 0x9a, 0x07, 0x12, 0x80, 0xe2, 0xeb, 0x27, 0xb2, 0x75,
    0x09, 0x83, 0x2c, 0x1a, 0x1b, 0x6e, 0x5a, 0xa0, 0x52, 0x3b, 0xd6, 0xb3, 0x29, 0xe3, 0x2f, 0x84,
    0x53, 0xd1, 0x00, 0xed, 0x20, 0xfc, 0xb1, 0x5b, 0x6a, 0xcb, 0xbe, 0x39, 0x4a, 0x4c, 0x58, 0xcf,
    0xd0, 0xef, 0xaa, 0xfb, 0x43, 0x4d, 0x33, 0x85, 0x45, 0xf9, 0x02, 0x7f, 0x50, 0x3c, 0x9f, 0xa8,
    0x51, 0xa3, 0x40, 0x8f, 0x92, 0x9d, 0x38, 0xf5, 0xbc, 0xb6, 0xda, 0x21, 0x10, 0xff, 0xf3, 0xd2,
    0xcd, 0x0c, 0x13, 0xec, 0x5f, 0x97, 0x44, 0x17, 0xc4, 0xa7, 0x7e, 0x3d, 0x64, 0x5d, 0x19, 0x73,
    0x60, 0x81, 0x4f, 0xdc, 0x22, 0x2a, 0x90, 0x88, 0x46, 0xee, 0xb8, 0x14, 0xde, 0x5e, 0x0b, 0xdb,
    0xe0, 0x32, 0x3a, 0x0a, 0x49, 0x06, 0x24, 0x5c, 0xc2, 0xd3, 0xac, 0x62, 0x91, 0x95, 0xe4, 0x79,
    0xe7, 0xc8, 0x37, 0x6d, 0x8d, 0xd5, 0x4e, 0xa9, 0x6c, 0x56, 0xf4, 0xea, 0x65, 0x7a, 0xae, 0x08,
    0xba, 0x78, 0x25, 0x2e, 0x1c, 0xa6, 0xb4, 0xc6, 0xe8, 0xdd, 0x74, 0x1f, 0x4b, 0xbd, 0x8b, 0x8a,
    0x70, 0x3e, 0xb5, 0x66, 0x48, 0x03, 0xf6, 0x0e, 0x61, 0x35, 0x57, 0xb9, 0x86, 0xc1, 0x1d, 0x9e,
    0xe1, 0xf8, 0x98, 0x11, 0x69, 0xd9, 0x8e, 0x94, 0x9b, 0x1e, 0x87, 0xe9, 0xce, 0x55, 0x28, 0xdf,
    0x8c, 0xa1, 0x89, 0x0d, 0xbf, 0xe6, 0x42, 0x68, 0x41, 0x99, 0x2d, 0x0f, 0xb0, 0x54, 0xbb, 0x16
  ]);

  var INV_SBOX = new Uint8Array(256);
  var TE0 = new Uint32Array(256), TE1 = new Uint32Array(256), TE2 = new Uint32Array(256), TE3 = new Uint32Array(256);
  var TD0 = new Uint32Array(256), TD1 = new Uint32Array(256), TD2 = new Uint32Array(256), TD3 = new Uint32Array(256);

  (function initAesTables() {
    function mul(a, b) {
      var res = 0;
      for (var bit = 0; bit < 8; bit++) {
        if (b & 1) res ^= a;
        var hi = a & 0x80;
        a = (a << 1) & 0xff;
        if (hi) a ^= 0x1b;
        b >>>= 1;
      }
      return res;
    }
    for (var i = 0; i < 256; i++) {
      var s = SBOX[i];
      INV_SBOX[s] = i;
      var s2 = mul(s, 2), s3 = s2 ^ s;
      var t = ((s2 << 24) | (s << 16) | (s << 8) | s3) >>> 0;
      TE0[i] = t;
      TE1[i] = ((t >>> 8) | (t << 24)) >>> 0;
      TE2[i] = ((t >>> 16) | (t << 16)) >>> 0;
      TE3[i] = ((t >>> 24) | (t << 8)) >>> 0;

      var is = i;
      var d = ((mul(is, 0x0e) << 24) | (mul(is, 0x09) << 16) | (mul(is, 0x0d) << 8) | mul(is, 0x0b)) >>> 0;
      TD0[s] = d;
      TD1[s] = ((d >>> 8) | (d << 24)) >>> 0;
      TD2[s] = ((d >>> 16) | (d << 16)) >>> 0;
      TD3[s] = ((d >>> 24) | (d << 8)) >>> 0;
    }
  })();

  function utf8Encode(text) {
    var len = text.length;
    var cap = len * 3 + 4;
    var out = new Uint8Array(cap);
    var pos = 0;
    for (var i = 0; i < len; i++) {
      var code = text.charCodeAt(i);
      if (code < 0x80) {
        out[pos++] = code;
      } else if (code < 0x800) {
        out[pos++] = 0xc0 | (code >> 6);
        out[pos++] = 0x80 | (code & 0x3f);
      } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < len) {
        var low = text.charCodeAt(i + 1);
        if (low >= 0xdc00 && low <= 0xdfff) {
          code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
          i++;
          out[pos++] = 0xf0 | (code >> 18);
          out[pos++] = 0x80 | ((code >> 12) & 0x3f);
          out[pos++] = 0x80 | ((code >> 6) & 0x3f);
          out[pos++] = 0x80 | (code & 0x3f);
        } else {
          out[pos++] = 0xe0 | (code >> 12);
          out[pos++] = 0x80 | ((code >> 6) & 0x3f);
          out[pos++] = 0x80 | (code & 0x3f);
        }
      } else {
        out[pos++] = 0xe0 | (code >> 12);
        out[pos++] = 0x80 | ((code >> 6) & 0x3f);
        out[pos++] = 0x80 | (code & 0x3f);
      }
    }
    return out.subarray(0, pos);
  }

  function utf8Decode(bytes) {
    var chunks = [];
    var codes = new Array(8192);
    var output = 0;
    var len = bytes.length;
    for (var i = 0; i < len;) {
      var first = bytes[i++];
      var code;
      if (first < 0x80) {
        code = first;
      } else if ((first & 0xe0) === 0xc0) {
        code = ((first & 0x1f) << 6) | (bytes[i++] & 0x3f);
      } else if ((first & 0xf0) === 0xe0) {
        code = ((first & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
      } else {
        code = ((first & 0x07) << 18) |
          ((bytes[i++] & 0x3f) << 12) |
          ((bytes[i++] & 0x3f) << 6) |
          (bytes[i++] & 0x3f);
      }
      if (code <= 0xffff) {
        codes[output++] = code;
      } else {
        code -= 0x10000;
        codes[output++] = 0xd800 | (code >> 10);
        codes[output++] = 0xdc00 | (code & 0x3ff);
      }
      if (output >= 8190) {
        chunks.push(String.fromCharCode.apply(null, codes.slice(0, output)));
        output = 0;
      }
    }
    if (output) chunks.push(String.fromCharCode.apply(null, codes.slice(0, output)));
    return chunks.join("");
  }

  var BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  var BASE64_DECODE = new Int16Array(128);
  (function () {
    for (var i = 0; i < 128; i++) BASE64_DECODE[i] = -1;
    for (i = 0; i < 64; i++) BASE64_DECODE[BASE64.charCodeAt(i)] = i;
  })();

  function base64Decode(text) {
    text = String(text).replace(/\s+/g, "");
    var length = text.length;
    if (!length || length % 4 !== 0) throw new Error("base64");
    var padding = text.charCodeAt(length - 1) === 61
      ? (text.charCodeAt(length - 2) === 61 ? 2 : 1)
      : 0;
    var bytes = new Uint8Array((length >>> 2) * 3 - padding);
    var output = 0;
    for (var i = 0; i < length; i += 4) {
      var c0 = BASE64_DECODE[text.charCodeAt(i)];
      var c1 = BASE64_DECODE[text.charCodeAt(i + 1)];
      var code2 = text.charCodeAt(i + 2);
      var code3 = text.charCodeAt(i + 3);
      var c2 = code2 === 61 ? 0 : BASE64_DECODE[code2];
      var c3 = code3 === 61 ? 0 : BASE64_DECODE[code3];
      if ((c0 | c1 | c2 | c3) < 0) throw new Error("base64");
      var value = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
      bytes[output++] = (value >>> 16) & 0xff;
      if (code2 !== 61) bytes[output++] = (value >>> 8) & 0xff;
      if (code3 !== 61) bytes[output++] = value & 0xff;
    }
    return bytes;
  }

  function base64Encode(bytes) {
    var chunks = [];
    var buf = [];
    var len = bytes.length;
    var full = len - (len % 3);
    for (var i = 0; i < full; i += 3) {
      var v = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      buf.push(
        BASE64.charAt((v >>> 18) & 0x3f),
        BASE64.charAt((v >>> 12) & 0x3f),
        BASE64.charAt((v >>> 6) & 0x3f),
        BASE64.charAt(v & 0x3f)
      );
      if (buf.length >= 8192) {
        chunks.push(buf.join(""));
        buf.length = 0;
      }
    }
    if (full < len) {
      var a = bytes[full];
      var b = full + 1 < len ? bytes[full + 1] : 0;
      var val = (a << 16) | (b << 8);
      buf.push(
        BASE64.charAt((val >>> 18) & 0x3f),
        BASE64.charAt((val >>> 12) & 0x3f),
        full + 1 < len ? BASE64.charAt((val >>> 6) & 0x3f) : "=",
        "="
      );
    }
    if (buf.length) chunks.push(buf.join(""));
    return chunks.join("");
  }

  var KEY_CACHE = {};
  var RCON = [0x01000000, 0x02000000, 0x04000000, 0x08000000, 0x10000000, 0x20000000, 0x40000000, 0x80000000, 0x1b000000, 0x36000000];

  function getExpandedKeys(keyBytes, cacheId) {
    if (cacheId && KEY_CACHE[cacheId]) return KEY_CACHE[cacheId];
    if (keyBytes.length !== 16) throw new Error("key");
    var ek = new Uint32Array(44);
    var dk = new Uint32Array(44);
    for (var i = 0; i < 4; i++) {
      ek[i] = ((keyBytes[i * 4] << 24) | (keyBytes[i * 4 + 1] << 16) | (keyBytes[i * 4 + 2] << 8) | keyBytes[i * 4 + 3]) >>> 0;
    }
    for (i = 4; i < 44; i++) {
      var t = ek[i - 1];
      if ((i & 3) === 0) {
        t = (((SBOX[(t >>> 16) & 0xff] << 24) | (SBOX[(t >>> 8) & 0xff] << 16) | (SBOX[t & 0xff] << 8) | SBOX[(t >>> 24) & 0xff]) ^ RCON[(i >>> 2) - 1]) >>> 0;
      }
      ek[i] = (ek[i - 4] ^ t) >>> 0;
    }
    for (i = 0; i < 4; i++) {
      dk[i] = ek[40 + i];
      dk[40 + i] = ek[i];
    }
    for (var r = 1; r < 10; r++) {
      for (var j = 0; j < 4; j++) {
        var w = ek[(10 - r) * 4 + j];
        dk[r * 4 + j] = (TD0[SBOX[(w >>> 24) & 0xff]] ^ TD1[SBOX[(w >>> 16) & 0xff]] ^ TD2[SBOX[(w >>> 8) & 0xff]] ^ TD3[SBOX[w & 0xff]]) >>> 0;
      }
    }
    var pair = { ek: ek, dk: dk };
    if (cacheId) KEY_CACHE[cacheId] = pair;
    return pair;
  }

  function aesCbcEncrypt(bytes, key, iv, cacheId) {
    var padding = 16 - (bytes.length % 16);
    var length = bytes.length + padding;
    var ek = getExpandedKeys(key, cacheId).ek;
    var output = new Uint8Array(length);
    var c0 = ((iv[0] << 24) | (iv[1] << 16) | (iv[2] << 8) | iv[3]) >>> 0;
    var c1 = ((iv[4] << 24) | (iv[5] << 16) | (iv[6] << 8) | iv[7]) >>> 0;
    var c2 = ((iv[8] << 24) | (iv[9] << 16) | (iv[10] << 8) | iv[11]) >>> 0;
    var c3 = ((iv[12] << 24) | (iv[13] << 16) | (iv[14] << 8) | iv[15]) >>> 0;

    for (var offset = 0; offset < length; offset += 16) {
      var b0, b1, b2, b3;
      if (offset + 16 <= bytes.length) {
        b0 = (bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
        b1 = (bytes[offset + 4] << 24) | (bytes[offset + 5] << 16) | (bytes[offset + 6] << 8) | bytes[offset + 7];
        b2 = (bytes[offset + 8] << 24) | (bytes[offset + 9] << 16) | (bytes[offset + 10] << 8) | bytes[offset + 11];
        b3 = (bytes[offset + 12] << 24) | (bytes[offset + 13] << 16) | (bytes[offset + 14] << 8) | bytes[offset + 15];
      } else {
        var blk = new Uint8Array(16);
        for (var k = 0; k < 16; k++) blk[k] = offset + k < bytes.length ? bytes[offset + k] : padding;
        b0 = (blk[0] << 24) | (blk[1] << 16) | (blk[2] << 8) | blk[3];
        b1 = (blk[4] << 24) | (blk[5] << 16) | (blk[6] << 8) | blk[7];
        b2 = (blk[8] << 24) | (blk[9] << 16) | (blk[10] << 8) | blk[11];
        b3 = (blk[12] << 24) | (blk[13] << 16) | (blk[14] << 8) | blk[15];
      }
      var s0 = (b0 ^ c0 ^ ek[0]) >>> 0;
      var s1 = (b1 ^ c1 ^ ek[1]) >>> 0;
      var s2 = (b2 ^ c2 ^ ek[2]) >>> 0;
      var s3 = (b3 ^ c3 ^ ek[3]) >>> 0;
      var rk = 4;
      for (var round = 1; round < 10; round++) {
        var t0 = (TE0[(s0 >>> 24) & 0xff] ^ TE1[(s1 >>> 16) & 0xff] ^ TE2[(s2 >>> 8) & 0xff] ^ TE3[s3 & 0xff] ^ ek[rk]) >>> 0;
        var t1 = (TE0[(s1 >>> 24) & 0xff] ^ TE1[(s2 >>> 16) & 0xff] ^ TE2[(s3 >>> 8) & 0xff] ^ TE3[s0 & 0xff] ^ ek[rk + 1]) >>> 0;
        var t2 = (TE0[(s2 >>> 24) & 0xff] ^ TE1[(s3 >>> 16) & 0xff] ^ TE2[(s0 >>> 8) & 0xff] ^ TE3[s1 & 0xff] ^ ek[rk + 2]) >>> 0;
        var t3 = (TE0[(s3 >>> 24) & 0xff] ^ TE1[(s0 >>> 16) & 0xff] ^ TE2[(s1 >>> 8) & 0xff] ^ TE3[s2 & 0xff] ^ ek[rk + 3]) >>> 0;
        s0 = t0; s1 = t1; s2 = t2; s3 = t3;
        rk += 4;
      }
      c0 = (((SBOX[(s0 >>> 24) & 0xff] << 24) | (SBOX[(s1 >>> 16) & 0xff] << 16) | (SBOX[(s2 >>> 8) & 0xff] << 8) | SBOX[s3 & 0xff]) ^ ek[40]) >>> 0;
      c1 = (((SBOX[(s1 >>> 24) & 0xff] << 24) | (SBOX[(s2 >>> 16) & 0xff] << 16) | (SBOX[(s3 >>> 8) & 0xff] << 8) | SBOX[s0 & 0xff]) ^ ek[41]) >>> 0;
      c2 = (((SBOX[(s2 >>> 24) & 0xff] << 24) | (SBOX[(s3 >>> 16) & 0xff] << 16) | (SBOX[(s0 >>> 8) & 0xff] << 8) | SBOX[s1 & 0xff]) ^ ek[42]) >>> 0;
      c3 = (((SBOX[(s3 >>> 24) & 0xff] << 24) | (SBOX[(s0 >>> 16) & 0xff] << 16) | (SBOX[(s1 >>> 8) & 0xff] << 8) | SBOX[s2 & 0xff]) ^ ek[43]) >>> 0;

      output[offset] = (c0 >>> 24) & 0xff; output[offset + 1] = (c0 >>> 16) & 0xff; output[offset + 2] = (c0 >>> 8) & 0xff; output[offset + 3] = c0 & 0xff;
      output[offset + 4] = (c1 >>> 24) & 0xff; output[offset + 5] = (c1 >>> 16) & 0xff; output[offset + 6] = (c1 >>> 8) & 0xff; output[offset + 7] = c1 & 0xff;
      output[offset + 8] = (c2 >>> 24) & 0xff; output[offset + 9] = (c2 >>> 16) & 0xff; output[offset + 10] = (c2 >>> 8) & 0xff; output[offset + 11] = c2 & 0xff;
      output[offset + 12] = (c3 >>> 24) & 0xff; output[offset + 13] = (c3 >>> 16) & 0xff; output[offset + 14] = (c3 >>> 8) & 0xff; output[offset + 15] = c3 & 0xff;
    }
    return output;
  }

  function aesCbcDecrypt(bytes, key, iv, cacheId) {
    var len = bytes.length;
    if (!len || (len & 15) !== 0) throw new Error("cipher");
    var dk = getExpandedKeys(key, cacheId).dk;
    var output = new Uint8Array(len);
    var p0 = ((iv[0] << 24) | (iv[1] << 16) | (iv[2] << 8) | iv[3]) >>> 0;
    var p1 = ((iv[4] << 24) | (iv[5] << 16) | (iv[6] << 8) | iv[7]) >>> 0;
    var p2 = ((iv[8] << 24) | (iv[9] << 16) | (iv[10] << 8) | iv[11]) >>> 0;
    var p3 = ((iv[12] << 24) | (iv[13] << 16) | (iv[14] << 8) | iv[15]) >>> 0;

    for (var offset = 0; offset < len; offset += 16) {
      var c0 = ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
      var c1 = ((bytes[offset + 4] << 24) | (bytes[offset + 5] << 16) | (bytes[offset + 6] << 8) | bytes[offset + 7]) >>> 0;
      var c2 = ((bytes[offset + 8] << 24) | (bytes[offset + 9] << 16) | (bytes[offset + 10] << 8) | bytes[offset + 11]) >>> 0;
      var c3 = ((bytes[offset + 12] << 24) | (bytes[offset + 13] << 16) | (bytes[offset + 14] << 8) | bytes[offset + 15]) >>> 0;

      var s0 = (c0 ^ dk[0]) >>> 0;
      var s1 = (c1 ^ dk[1]) >>> 0;
      var s2 = (c2 ^ dk[2]) >>> 0;
      var s3 = (c3 ^ dk[3]) >>> 0;
      var rk = 4;
      for (var round = 1; round < 10; round++) {
        var t0 = (TD0[(s0 >>> 24) & 0xff] ^ TD1[(s3 >>> 16) & 0xff] ^ TD2[(s2 >>> 8) & 0xff] ^ TD3[s1 & 0xff] ^ dk[rk]) >>> 0;
        var t1 = (TD0[(s1 >>> 24) & 0xff] ^ TD1[(s0 >>> 16) & 0xff] ^ TD2[(s3 >>> 8) & 0xff] ^ TD3[s2 & 0xff] ^ dk[rk + 1]) >>> 0;
        var t2 = (TD0[(s2 >>> 24) & 0xff] ^ TD1[(s1 >>> 16) & 0xff] ^ TD2[(s0 >>> 8) & 0xff] ^ TD3[s3 & 0xff] ^ dk[rk + 2]) >>> 0;
        var t3 = (TD0[(s3 >>> 24) & 0xff] ^ TD1[(s2 >>> 16) & 0xff] ^ TD2[(s1 >>> 8) & 0xff] ^ TD3[s0 & 0xff] ^ dk[rk + 3]) >>> 0;
        s0 = t0; s1 = t1; s2 = t2; s3 = t3;
        rk += 4;
      }
      var o0 = (((INV_SBOX[(s0 >>> 24) & 0xff] << 24) | (INV_SBOX[(s3 >>> 16) & 0xff] << 16) | (INV_SBOX[(s2 >>> 8) & 0xff] << 8) | INV_SBOX[s1 & 0xff]) ^ dk[40] ^ p0) >>> 0;
      var o1 = (((INV_SBOX[(s1 >>> 24) & 0xff] << 24) | (INV_SBOX[(s0 >>> 16) & 0xff] << 16) | (INV_SBOX[(s3 >>> 8) & 0xff] << 8) | INV_SBOX[s2 & 0xff]) ^ dk[41] ^ p1) >>> 0;
      var o2 = (((INV_SBOX[(s2 >>> 24) & 0xff] << 24) | (INV_SBOX[(s1 >>> 16) & 0xff] << 16) | (INV_SBOX[(s0 >>> 8) & 0xff] << 8) | INV_SBOX[s3 & 0xff]) ^ dk[42] ^ p2) >>> 0;
      var o3 = (((INV_SBOX[(s3 >>> 24) & 0xff] << 24) | (INV_SBOX[(s2 >>> 16) & 0xff] << 16) | (INV_SBOX[(s1 >>> 8) & 0xff] << 8) | INV_SBOX[s0 & 0xff]) ^ dk[43] ^ p3) >>> 0;

      output[offset] = (o0 >>> 24) & 0xff; output[offset + 1] = (o0 >>> 16) & 0xff; output[offset + 2] = (o0 >>> 8) & 0xff; output[offset + 3] = o0 & 0xff;
      output[offset + 4] = (o1 >>> 24) & 0xff; output[offset + 5] = (o1 >>> 16) & 0xff; output[offset + 6] = (o1 >>> 8) & 0xff; output[offset + 7] = o1 & 0xff;
      output[offset + 8] = (o2 >>> 24) & 0xff; output[offset + 9] = (o2 >>> 16) & 0xff; output[offset + 10] = (o2 >>> 8) & 0xff; output[offset + 11] = o2 & 0xff;
      output[offset + 12] = (o3 >>> 24) & 0xff; output[offset + 13] = (o3 >>> 16) & 0xff; output[offset + 14] = (o3 >>> 8) & 0xff; output[offset + 15] = o3 & 0xff;

      p0 = c0; p1 = c1; p2 = c2; p3 = c3;
    }
    var padding = output[len - 1];
    if (padding < 1 || padding > 16 || padding > len) throw new Error("padding");
    for (var p = len - padding; p < len; p++) {
      if (output[p] !== padding) throw new Error("padding");
    }
    return output.subarray(0, len - padding);
  }

  var MD5_SHIFTS = new Uint8Array([
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
  ]);
  var MD5_K = new Uint32Array([
    0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
    0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
    0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
    0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
    0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
    0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
    0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
    0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391
  ]);

  function md5(text) {
    var raw = utf8Encode(text);
    var rawLen = raw.length;
    var bitLength = rawLen * 8;
    var totalLen = (((rawLen + 8) >>> 6) + 1) << 6;
    var bytes = new Uint8Array(totalLen);
    bytes.set(raw, 0);
    bytes[rawLen] = 0x80;
    var low = bitLength >>> 0;
    var high = Math.floor(bitLength / 0x100000000) >>> 0;
    bytes[totalLen - 8] = low & 0xff;
    bytes[totalLen - 7] = (low >>> 8) & 0xff;
    bytes[totalLen - 6] = (low >>> 16) & 0xff;
    bytes[totalLen - 5] = (low >>> 24) & 0xff;
    bytes[totalLen - 4] = high & 0xff;
    bytes[totalLen - 3] = (high >>> 8) & 0xff;
    bytes[totalLen - 2] = (high >>> 16) & 0xff;
    bytes[totalLen - 1] = (high >>> 24) & 0xff;

    var a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    var words = new Uint32Array(16);

    for (var offset = 0; offset < totalLen; offset += 64) {
      for (var i = 0; i < 16; i++) {
        var at = offset + (i << 2);
        words[i] = (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0;
      }
      var a = a0, b = b0, c = c0, d = d0;
      for (i = 0; i < 64; i++) {
        var f, g;
        if (i < 16) {
          f = (b & c) | (~b & d);
          g = i;
        } else if (i < 32) {
          f = (d & b) | (~d & c);
          g = (5 * i + 1) & 15;
        } else if (i < 48) {
          f = b ^ c ^ d;
          g = (3 * i + 5) & 15;
        } else {
          f = c ^ (b | ~d);
          g = (7 * i) & 15;
        }
        var oldD = d;
        d = c;
        c = b;
        var sum = (a + f + MD5_K[i] + words[g]) >>> 0;
        var s = MD5_SHIFTS[i];
        b = (b + (((sum << s) | (sum >>> (32 - s))) >>> 0)) >>> 0;
        a = oldD;
      }
      a0 = (a0 + a) >>> 0;
      b0 = (b0 + b) >>> 0;
      c0 = (c0 + c) >>> 0;
      d0 = (d0 + d) >>> 0;
    }

    function hexLE(v) {
      var h = "";
      for (var k = 0; k < 4; k++) h += ("0" + ((v >>> (k * 8)) & 0xff).toString(16)).slice(-2);
      return h;
    }
    return hexLE(a0) + hexLE(b0) + hexLE(c0) + hexLE(d0);
  }

  function containsKeyword(val, kw, depth) {
    if (!val || depth > 5) return false;
    if (typeof val === "string") return val.indexOf(kw) >= 0;
    if (Array.isArray(val)) {
      for (var i = 0; i < val.length; i++) {
        if (containsKeyword(val[i], kw, depth + 1)) return true;
      }
      return false;
    }
    if (typeof val === "object") {
      for (var k in val) {
        if (Object.prototype.hasOwnProperty.call(val, k) && containsKeyword(val[k], kw, depth + 1)) return true;
      }
    }
    return false;
  }

  function getHeader(headers, wanted) {
    if (!headers) return undefined;
    wanted = wanted.toLowerCase();
    for (var name in headers) {
      if (Object.prototype.hasOwnProperty.call(headers, name) && name.toLowerCase() === wanted) return headers[name];
    }
    return undefined;
  }

  function setHeader(headers, wanted, value) {
    var lower = wanted.toLowerCase();
    for (var name in headers) {
      if (Object.prototype.hasOwnProperty.call(headers, name) && name.toLowerCase() === lower) {
        headers[name] = value;
        return;
      }
    }
    headers[wanted] = value;
  }

  function deleteHeader(headers, wanted) {
    var lower = wanted.toLowerCase();
    for (var name in headers) {
      if (Object.prototype.hasOwnProperty.call(headers, name) && name.toLowerCase() === lower) delete headers[name];
    }
  }

  function decryptJson(ciphertext, keyText, ivText) {
    return JSON.parse(
      utf8Decode(
        aesCbcDecrypt(
          base64Decode(ciphertext),
          utf8Encode(keyText),
          utf8Encode(ivText),
          keyText
        )
      )
    );
  }

  function encryptJson(payload, keyText, ivText) {
    return base64Encode(
      aesCbcEncrypt(
        utf8Encode(JSON.stringify(payload)),
        utf8Encode(keyText),
        utf8Encode(ivText),
        keyText
      )
    );
  }

  function signedResult(body) {
    var nonce = getHeader($request.headers, "x-nonce");
    var hasOrigToken = getHeader($response.headers, "r-token") !== undefined;
    if ((nonce === undefined || nonce === null || nonce === "") && hasOrigToken) {
      throw new Error("nonce");
    }

    var headers = {};
    var originalHeaders = $response.headers || {};
    for (var name in originalHeaders) {
      if (Object.prototype.hasOwnProperty.call(originalHeaders, name)) {
        headers[name] = originalHeaders[name];
      }
    }
    deleteHeader(headers, "content-encoding");
    deleteHeader(headers, "transfer-encoding");
    if (nonce !== undefined && nonce !== null && nonce !== "") {
      setHeader(headers, "r-token", md5(String(nonce) + "+" + body));
    }
    setHeader(headers, "content-length", String(utf8Encode(body).length));
    return { body: body, headers: headers };
  }

  function isWaterfallArea(area) {
    if (!area) return false;
    if (String(area.waterfall) === "1") return true;

    if (Array.isArray(area.additionInfo)) {
      for (var index = 0; index < area.additionInfo.length; index += 1) {
        var item = area.additionInfo[index];
        if (
          String(item && item.name).toLowerCase() === "waterfall" &&
          String(item && item.value) === "1"
        ) return true;
      }
    }

    return !!(
      area.additionInfoMap &&
      String(area.additionInfoMap.waterfall) === "1"
    );
  }

  function filterHomePage(payload) {
    var body = payload && payload.rspBody;
    if (!body || !Array.isArray(body.areaList)) return false;
    var homeClean = enabled("HomeBasicClean");
    var changed = false;

    if (homeClean) {
      var removedAreas = {
        "20260529002": true,
        "20260508002": true,
        "20241010002": true,
        "20250609002": true,
        "20250929002": true,
        "20241115002": true,
        "20241213006": true,
        "20241115004": true,
        "20241119002": true,
        "20250923002": true
      };
      var before = body.areaList.length;
      body.areaList = body.areaList.filter(function (area) {
        return (
          !removedAreas[String(area && area.areaId)] &&
          !isWaterfallArea(area)
        );
      });
      changed = body.areaList.length !== before;
      var pageNo = Number(body.lastPageNo);

      if (
        (pageNo === 1 || (body.areaList.length === 0 && pageNo > 1)) &&
        body.lastPage !== true
      ) {
        body.lastPage = true;
        changed = true;
      }
    }

    body.areaList.forEach(function (area) {
      var areaId = String(area && area.areaId);
      if (!Array.isArray(area.moduleList)) return;

      if (areaId === "20250829002") {
        if (homeClean) {
          var moduleCount = area.moduleList.length;
          area.moduleList = area.moduleList.filter(function (module) {
            return String(module && module.moduleId) !== "XBYYW01";
          });
          if (area.moduleList.length !== moduleCount) changed = true;
        }

        var topSwitchByTabId = {
          "1": "HideTopFamily",
          "2": "HideTopAge",
          "3": "HideTopPhone",
          "4": "HideTopNearby",
          "5": "HideTopAI",
          "6": "HideTopEnterprise"
        };
        area.moduleList.forEach(function (module) {
          if (String(module && module.moduleId) !== "XBTB01" || !Array.isArray(module.codeTableList)) return;
          var tabCount = module.codeTableList.length;
          module.codeTableList = module.codeTableList.filter(function (tab) {
            var switchName = topSwitchByTabId[String(tab && tab.tabId)];
            return !switchName || !enabled(switchName);
          });
          if (module.codeTableList.length !== tabCount) changed = true;
        });
      }

      if (homeClean && areaId === "20250829004") {
        area.moduleList.forEach(function (module) {
          if (String(module && module.moduleId) !== "XBAN01" || !Array.isArray(module.adverList)) return;
          var adCount = module.adverList.length;
          module.adverList = module.adverList.filter(function (adver) {
            return !containsKeyword(adver, "签到", 0);
          });
          if (module.adverList.length !== adCount) changed = true;
        });
      }

      if (homeClean && areaId === "20250829008") {
        area.moduleList.forEach(function (module) {
          if (String(module && module.moduleId) !== "XBZB01" || !Array.isArray(module.adverList)) return;
          module.adverList.forEach(function (adver) {
            if (
              String(adver && adver.cornerIsShow) !== "1" &&
              String(adver && adver.vCornerMarkShow) !== "1" &&
              !String(adver && adver.vCornerMark || "")
            ) return;
            adver.cornerIsShow = "0";
            adver.vCornerMarkShow = "0";
            adver.vCornerMark = "";
            changed = true;
          });
        });
      }
    });
    return changed;
  }

  function shouldHideTopTab(tab) {
    var channelId = String(tab && tab.channelId || "");
    if (channelId === "P00000063396") return enabled("HideTopFamily");
    if (channelId === "P00000063397") return enabled("HideTopAge");
    if (channelId === "P00000090722") return enabled("HideTopPhone");
    if (channelId === "P00000090723") return enabled("HideTopNearby");
    if (channelId === "P00000091556") return enabled("HideTopEnterprise");
    return false;
  }

  function cleanBottomNavItem(tab) {
    if (!tab || typeof tab !== "object") return false;
    var changed = false;
    if (String(tab.lingxiFlag) === "1") {
      tab.lingxiFlag = "0";
      changed = true;
    }
    // 清除底部「通信」等 Tab 右上角红色营销胶囊角标（如「领话费」）、气泡与红点推广
    var flagKeys = [
      "cornerIsShow", "vCornerMarkShow", "isShowCorner", "showCorner",
      "bubbleIsShow", "isShowBubble", "showBubble", "redDot", "isRedDot",
      "showRedDot", "marketFlag", "isMarket", "showTag", "tagIsShow",
      "superscriptShow", "isShowSuperscript", "adverFlag", "isAdvert"
    ];
    for (var fi = 0; fi < flagKeys.length; fi++) {
      var fk = flagKeys[fi];
      if (!Object.prototype.hasOwnProperty.call(tab, fk)) continue;
      var fv = tab[fk];
      if (fv === "1" || fv === 1 || fv === true || fv === "true") {
        tab[fk] = typeof fv === "number" ? 0 : typeof fv === "boolean" ? false : fv === "true" ? "false" : "0";
        changed = true;
      }
    }
    var textAndImgKeys = [
      "vCornerMark", "cornerMark", "cornerText", "cornerTitle", "cornerContent",
      "cornerImg", "cornerImgUrl", "cornerIcon", "cornerPic", "cornerUrl",
      "vCornerImg", "vCornerIcon", "bubbleText", "bubbleTitle", "bubbleImg",
      "bubbleIcon", "superscript", "superscriptText", "superscriptImg",
      "marketTag", "marketText", "marketImg", "tagText", "tagTitle", "tagImg",
      "adverTitle", "redDotText"
    ];
    for (var ti = 0; ti < textAndImgKeys.length; ti++) {
      var tk = textAndImgKeys[ti];
      if (Object.prototype.hasOwnProperty.call(tab, tk) && typeof tab[tk] === "string" && tab[tk] !== "") {
        tab[tk] = "";
        changed = true;
      }
    }
    return changed;
  }

  function disableBottomLingxi(config) {
    var list = Array.isArray(config) ? config : (config && config.navigationList);
    if (!Array.isArray(list)) return false;
    var changed = false;
    list.forEach(function (tab) {
      if (cleanBottomNavItem(tab)) changed = true;
    });
    return changed;
  }

  function filterNavigation(payload) {
    var body = payload && payload.rspBody;
    if (!body) return false;
    var changed = false;

    var topTabs = body.labelList && body.labelList.topTabList;
    if (Array.isArray(topTabs)) {
      var topCount = topTabs.length;
      body.labelList.topTabList = topTabs.filter(function (tab) {
        return !shouldHideTopTab(tab);
      });
      if (body.labelList.topTabList.length !== topCount) changed = true;
    }

    if (enabled("BottomClean")) {
      if (disableBottomLingxi(body.bnavigationService)) changed = true;
      if (disableBottomLingxi(body.navigationList)) changed = true;
      if (disableBottomLingxi(body.bottomNavigationList)) changed = true;
      if (Array.isArray(body.configProvinceList)) {
        body.configProvinceList.forEach(function (config) {
          if (disableBottomLingxi(config)) changed = true;
        });
      }
    }

    return changed;
  }

  function filterCommunicationPrompt(payload) {
    if (!enabled("CommunicationAdClean")) return false;
    if (!payload || payload.rspBody === null || payload.rspBody === undefined) return false;
    payload.rspBody = null;
    return true;
  }

  function filterSearchWords(payload) {
    if (!enabled("SearchPageClean")) return false;
    var body = payload && payload.rspBody;
    if (!body || !Array.isArray(body.searchWordList) || body.searchWordList.length === 0) return false;
    body.searchWordList = [];
    return true;
  }

  function filterSearchHomeData(url, payload) {
    if (!enabled("SearchPageClean") || !payload || typeof payload !== "object") return false;
    var changed = false;
    var isSearchIndex = /\/search\/homePage\/searchIndex\/?(?:\?|$)/.test(url);
    var fields = isSearchIndex
      ? ["searchDiscoveryData", "hotSearchData"]
      : ["guessLike1Data", "guessLike2Data"];

    fields.forEach(function (name) {
      if (Array.isArray(payload[name]) && payload[name].length > 0) {
        payload[name] = [];
        changed = true;
      }
    });
    return changed;
  }

  function filterMyPage(payload) {
    var body = payload && payload.rspBody;
    if (!body || !Array.isArray(body.areaList)) return false;
    var myBasicRemovedAreas = {
      "20260610006": true,
      "20250219002": true,
      "20230721040": true,
      "20230721034": true
    };
    var myPageAreaHideSwitches = {
      "20230721008": "HideMyCheckIn",
      "20230721012": "HideMyMarketing",
      "20230721018": "HideMyServices",
      "20240708002": "HideMyFamilyCube",
      "20251024002": "HideMyDevicesCube",
      "20231017002": "HideMyMiniProgram",
      "20230721020": "HideMyDigitalHuman",
      "20230721030": "HideMySelections",
      "20230721036": "HideMyGroup",
      "20251230002": "HideMyRingtone",
      "20240624002": "HideMyCloudDrive",
      "20230721044": "HideMyToolbox",
      "20230928004": "HideMyLifeServices"
    };
    var changed = false;

    if (enabled("MineClean")) {
      body.areaList.forEach(function (area) {
        if (
          String(area && area.areaId) !== "20230720006" ||
          !Array.isArray(area.moduleList)
        ) return;

        area.moduleList.forEach(function (module) {
          if (
            String(module && module.moduleId) !== "103" ||
            !Array.isArray(module.adverList)
          ) return;

          var beforeAdCount = module.adverList.length;
          module.adverList = module.adverList.filter(function (item) {
            return !(
              String(item && item.markId) === "1242610017" ||
              String(item && item.intoMetaVerse) === "数字空间" ||
              String(item && item.notMetaVerse) === "数字空间" ||
              String(item && item.vSubject5) === "数字空间"
            );
          });
          if (module.adverList.length !== beforeAdCount) changed = true;
        });
      });
    }

    var before = body.areaList.length;
    body.areaList = body.areaList.filter(function (area) {
      var areaId = String(area && area.areaId);
      if (enabled("MineClean") && myBasicRemovedAreas[areaId]) return false;
      var switchName = myPageAreaHideSwitches[areaId];
      return !switchName || !enabled(switchName);
    });
    if (body.areaList.length !== before) changed = true;
    return changed;
  }

  function filterServicePages(payload) {
    if (!enabled("ServicePageClean")) return false;
    var body = payload && payload.rspBody;
    if (!body || !Array.isArray(body.areaList)) return false;
    var isRemainingPage = String(body.pageCode) === "00028";

    var waterfallAreas = {
      "20260320004": true,
      "20260320008": true,
      "20260320012": true,
      "20260320016": true,
      "20260320020": true
    };
    var waterfallFloors = {
      "20260320006": true,
      "20260320010": true,
      "20260320014": true,
      "20260320018": true,
      "20260320022": true
    };
    var clearWaterfall = !!(
      body.waterfall &&
      waterfallFloors[String(body.waterfall.floorCode)]
    );
    if (!clearWaterfall) {
      for (var areaIndex = 0; areaIndex < body.areaList.length; areaIndex += 1) {
        var areaId = String(
          body.areaList[areaIndex] && body.areaList[areaIndex].areaId
        );
        if (waterfallAreas[areaId]) {
          clearWaterfall = true;
          break;
        }
      }
    }

    var removedAreas = {
      "20230515006": true,
      "20230609002": true,
      "20230515007": true,
      "20230621006": true,
      "20230621022": true,
      "20230621026": true,
      "20230621030": true,
      "20230515017": true,
      "20230515018": true,
      "20230719002": true,
      "20240513002": true,
      "20230719004": true,

      // 余量查询：中部横幅、右侧浮标、实时营销弹窗
      "20230515019": true,
      "20240125004": true,
      "20230515015": true,
      "20230721006": true,

      // 话费账单：右侧浮标、实时营销弹窗
      "20230515004": true,
      "20230721004": true,

      // 已订业务：中部横幅、底部推广、右侧浮标
      "20230621010": true,
      "20230621014": true,
      "20230705004": true,

      // 我的套餐：中部横幅、底部推广、右侧浮标
      "20230621026": true,
      "20230621030": true,
      "20230705008": true,

      // 余额查询：右侧浮标（中部、底部区域已在上方移除）
      "20230719008": true,

      "20260320004": true,
      "20260320008": true,
      "20260320012": true,
      "20260320016": true,
      "20260320020": true
    };
    var before = body.areaList.length;
    body.areaList = body.areaList.filter(function (area) {
      return !removedAreas[String(area && area.areaId)];
    });
    var changed = body.areaList.length !== before;

    if (
      clearWaterfall &&
      body.waterfall !== null &&
      body.waterfall !== undefined
    ) {
      body.waterfall = null;
      changed = true;
    }

    body.areaList.forEach(function (area) {
      if (!Array.isArray(area && area.moduleList)) return;
      var areaId = String(area.areaId);

      if (isRemainingPage && areaId === "20230612004") {
        var bottomCount = area.moduleList.length;
        area.moduleList = area.moduleList.filter(function (module) {
          return String(module && module.moduleId) !== "market-button-2-001";
        });
        if (area.moduleList.length !== bottomCount) changed = true;
      }

      if (isRemainingPage && areaId === "20230510013") {
        area.moduleList.forEach(function (module) {
          if (!Array.isArray(module && module.adverList)) return;
          var adCount = module.adverList.length;
          module.adverList = module.adverList.filter(function (adver) {
            return String(adver && adver.markId) !== "1392480007";
          });
          if (module.adverList.length !== adCount) changed = true;
        });
      }

      if (areaId === "20230515002") {
        area.moduleList.forEach(function (module) {
          if (!Array.isArray(module && module.adverList)) return;
          var adCount = module.adverList.length;
          module.adverList = module.adverList.filter(function (adver) {
            return (
              String(adver && adver.markId) !== "1066197397" &&
              String(adver && adver.vSubject2) !== "领取本月红包"
            );
          });
          if (module.adverList.length !== adCount) changed = true;
        });
      }

      if (areaId === "20230515008") {
        var moduleCount = area.moduleList.length;
        area.moduleList.forEach(function (module) {
          if (!Array.isArray(module && module.adverList)) return;
          var adCount = module.adverList.length;
          module.adverList = module.adverList.filter(function (adver) {
            return String(adver && adver.markId) !== "1535899052";
          });
          if (module.adverList.length !== adCount) changed = true;
        });
        area.moduleList = area.moduleList.filter(function (module) {
          return (
            String(module && module.moduleId) !== "market-banner-1-001" &&
            (!Array.isArray(module && module.adverList) || module.adverList.length > 0)
          );
        });
        if (area.moduleList.length !== moduleCount) changed = true;
      }
    });

    return changed;
  }

  function filterMessageRecommendations(payload) {
    var body = payload && payload.rspBody;
    if (!body || typeof body !== "object") return false;
    var changed = false;

    for (var category in body) {
      if (!Object.prototype.hasOwnProperty.call(body, category) || !Array.isArray(body[category])) continue;
      var before = body[category].length;
      body[category] = body[category].filter(function (message) {
        return String(message && message.messageId) !== "1541887004";
      });
      if (body[category].length !== before) changed = true;
    }

    return changed;
  }

  function filterCouponRecommendations(payload) {
    var body = payload && payload.rspBody;
    if (!body || !Array.isArray(body.adverList) || body.adverList.length === 0) return false;
    body.adverList = [];
    return true;
  }

  function filterRechargeCommonBoard(payload) {
    var body = payload && payload.rspBody;
    if (!body || !Array.isArray(body.commonBoardDbList)) return false;
    var before = body.commonBoardDbList.length;
    body.commonBoardDbList = body.commonBoardDbList.filter(function (item) {
      return String(item && item.advLocation) !== "1";
    });
    return body.commonBoardDbList.length !== before;
  }

  function filterRechargePage(url, payload) {
    if (/\/i\/v1\/cust\/aiMainQry\//.test(url)) {
      if (!payload || String(payload.showFlag) === "0") return false;
      payload.showFlag = "0";
      return true;
    }

    if (/\/i\/v1\/cust\/iopBatchQry\//.test(url)) {
      if (
        !payload ||
        !Array.isArray(payload.specialOfferZone) ||
        payload.specialOfferZone.length === 0
      ) return false;
      payload.specialOfferZone = [];
      return true;
    }

    return false;
  }

  function filterAggregationData(payload) {
    if (!enabled("HomeBasicClean")) return false;
    var body = payload && payload.rspBody;
    if (!body) return false;
    var changed = false;

    var extraAdverKeys = [
      "topPullSecond",
      "notSufficientFundsAdver",
      "suspensionAdver",
      "startAdver",
      "splashAdver",
      "welcomeAdver",
      "bootAdver",
      "openScreenAdver",
      "flashScreen",
      "dropsAdver",
      "floatAdver"
    ];
    for (var eaIdx = 0; eaIdx < extraAdverKeys.length; eaIdx += 1) {
      var eaKey = extraAdverKeys[eaIdx];
      if (Object.prototype.hasOwnProperty.call(body, eaKey)) {
        delete body[eaKey];
        changed = true;
      }
    }

    if (Array.isArray(body.popUpList)) {
      var popupCount = body.popUpList.length;
      body.popUpList = body.popUpList.filter(function (item) {
        return String(item && item.isAdvert) !== "1";
      });
      if (body.popUpList.length !== popupCount) changed = true;
    }

    var provinceConfig = body.provinceCodeChanage;
    if (provinceConfig && Array.isArray(provinceConfig.areaList)) {
      provinceConfig.areaList.forEach(function (area) {
        if (!Array.isArray(area.moduleList)) return;
        area.moduleList.forEach(function (module) {
          if (!Array.isArray(module.adverList)) return;
          var before = module.adverList.length;
          module.adverList = module.adverList.filter(function (adver) {
            return !containsKeyword(adver, "签到", 0);
          });
          if (module.adverList.length !== before) changed = true;
        });
      });
    }

    return changed;
  }

  function filterStartInit(payload) {
    var hasRspBody = payload && Object.prototype.hasOwnProperty.call(payload, "rspBody");
    var hasBody = !hasRspBody && payload && Object.prototype.hasOwnProperty.call(payload, "body");
    var hasData = !hasRspBody && !hasBody && payload && Object.prototype.hasOwnProperty.call(payload, "data");
    var body = hasRspBody ? payload.rspBody : hasBody ? payload.body : hasData ? payload.data : payload;
    if (!body || typeof body !== "object") return false;

    var changed = false;
    // 严格保护 init/startInit 下发的网关域名路由（client.app.coc.10086.cn）、加密等级（qen=14）、白名单与协议配置，防止降级至 clientaccess 导致登录/话费查询 404
    // 注意短词（ip/pen/qen/log/port/sign/api/cdn/net）必须遵守驼峰或下划线词边界，严禁误命中 isO[pen] / o[pen]Flag / sk[ip]Time / dia[log]Ad
    var hardRouteKeyRe = /(?:domain|dns|white|host|server|gateway|route|https|http2|quic|protocol|encrypt|secret|cert|ssl|tls|token|cookie|session|login|auth|baseUrl|serviceUrl|apiUrl|netConfig|sysConfig|appConfig)|(?:^|[_])(?:ip|pen|qen|port|sign|api|cdn)(?:$|[_A-Z0-9])|(?:Ip|Pen|Qen|Port|Sign|Api|Cdn)(?:$|[_A-Z0-9])/i;
    var protectedSysKeyRe = /(?:domain|dns|white|host|server|gateway|route|https|http2|quic|gray|protocol|encrypt|secret|cert|ssl|tls|token|cookie|session|login|auth|uid|sdk|permission|version|patch|hotfix|cache|apm|report|province|city|areaCode|baseUrl|serviceUrl|apiUrl|netConfig|sysConfig|appConfig)|(?:^|[_])(?:ip|pen|qen|log|port|sign|api|cdn)(?:$|[_A-Z0-9])|(?:Ip|Pen|Qen|Log|Port|Sign|Api|Cdn)(?:$|[_A-Z0-9])/;
    var explicitSplashKeyRe = /(?:adver|advert|advList|advInfo|startAdv|bootAdv|openAd|dialogAd|vipAd|tipAd|splash|openScreen|flashScreen|bootScreen|adScreen|screenAd|launchAd|welcome(?:Ad|Adv|Pic|Img|List|Info|Page|Screen)?|guide(?:Ad|Adv|Pic|Img|List|Page|Screen)|loadPage|loadingPage|firstScreen|popupAd|floatAd|suspensionAd|dropsAd)/i;
    var creativeAssetRe = /(?:^https?:\/\/res\.app\.coc\.10086\.cn\/|\.(?:png|jpe?g|webp|gif|bmp|avif|mp4|mov|m4v|webm|svga|lottie|pag)(?:[?#&]|$))/i;
    var splashCdnAssetRe = /^https?:\/\/res\.app\.coc\.10086\.cn\/.*\.(?:png|jpe?g|webp|gif|bmp|avif|mp4|mov|m4v|webm|svga|lottie|pag|zip)(?:[?#&]|$)/i;
    var endTimeKeyRe = /(?:end|expire|invalid|stop|finish|close|off)(?:Time|Date|Ts|At|_time|_date)?$/i;
    var startTimeKeyRe = /(?:start|begin|effect|publish|online)(?:Time|Date|Ts|At|_time|_date)?$/i;
    var creativeJumpKeyRe = /(?:jump|target|click|link|href|vUrl|adUrl|advUrl|advertUrl|openUrl|wapUrl|marketUrl|actUrl|scheme)/i;
    var creativeFlagKeyRe = /^(?:isShow|showFlag|isOpen|openFlag|enable|isEnable|adFlag|advFlag|advertFlag|isAdvert|splashFlag|bootFlag)$/i;
    var creativeTimerKeyRe = /^(?:showTime|stayTime|waitTime|displayTime|countDown|countdownTime|skipTime|adTime|advTime|welcomeTime|splashTime|bootTime|duration|adDuration|splashDuration|staySecond|showSec|seconds)$/i;

    function formatExpiredTime(val) {
      if (/^\d{4}-\d{2}-\d{2}/.test(val)) return val.length > 10 ? "2020-01-01 00:00:00" : "2020-01-01";
      if (/^\d{4}\/\d{2}\/\d{2}/.test(val)) return val.length > 10 ? "2020/01/01 00:00:00" : "2020/01/01";
      if (/^\d{14}$/.test(val)) return "20200101000000";
      if (/^\d{8}$/.test(val)) return "20200101";
      if (/^\d{13}$/.test(val)) return "1577808000000";
      if (/^\d{10}$/.test(val)) return "1577808000";
      return "0";
    }

    function formatFutureTime(val) {
      if (/^\d{4}-\d{2}-\d{2}/.test(val)) return val.length > 10 ? "2099-12-31 23:59:59" : "2099-12-31";
      if (/^\d{4}\/\d{2}\/\d{2}/.test(val)) return val.length > 10 ? "2099/12/31 23:59:59" : "2099/12/31";
      if (/^\d{14}$/.test(val)) return "20991231235959";
      if (/^\d{8}$/.test(val)) return "20991231";
      if (/^\d{13}$/.test(val)) return "4102415999000";
      if (/^\d{10}$/.test(val)) return "4102415999";
      return val;
    }

    function hasDirectCreativeAsset(obj) {
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
      for (var k in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
        var v = obj[k];
        if (typeof v === "string" && creativeAssetRe.test(v.trim())) return true;
      }
      return false;
    }

    function isCreativeAdItem(item) {
      if (!item || typeof item !== "object" || Array.isArray(item)) return false;
      if (String(item.isAdvert) === "1" || item.adverId !== undefined || item.advId !== undefined) return true;
      return hasDirectCreativeAsset(item);
    }

    function neuterCreativeObject(obj) {
      if (!obj || typeof obj !== "object") return;
      for (var k in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
        if (hardRouteKeyRe.test(k)) continue;
        if (protectedSysKeyRe.test(k) && !explicitSplashKeyRe.test(k)) continue;
        var v = obj[k];
        if (Array.isArray(v)) {
          if (v.length > 0) {
            obj[k] = [];
            changed = true;
          }
        } else if (v && typeof v === "object") {
          neuterCreativeObject(v);
        } else if (typeof v === "string") {
          if (endTimeKeyRe.test(k) && v !== "") {
            var exp = formatExpiredTime(v);
            if (exp !== v) { obj[k] = exp; changed = true; }
          } else if (startTimeKeyRe.test(k) && v !== "") {
            var fut = formatFutureTime(v);
            if (fut !== v) { obj[k] = fut; changed = true; }
          } else if (creativeFlagKeyRe.test(k) && (v === "1" || v === "true" || v === "Y")) {
            obj[k] = v === "true" ? "false" : v === "Y" ? "N" : "0";
            changed = true;
          } else if (creativeTimerKeyRe.test(k) && /^[1-9]\d*$/.test(v)) {
            obj[k] = "0";
            changed = true;
          } else if ((creativeAssetRe.test(v.trim()) || creativeJumpKeyRe.test(k)) && v !== "") {
            obj[k] = "";
            changed = true;
          }
        } else if (typeof v === "boolean" && creativeFlagKeyRe.test(k) && v === true) {
          obj[k] = false;
          changed = true;
        } else if (typeof v === "number") {
          if (endTimeKeyRe.test(k)) {
            var expN = v >= 1e11 ? 1577808000000 : v >= 1e9 ? 1577808000 : 0;
            if (v !== expN) { obj[k] = expN; changed = true; }
          } else if (startTimeKeyRe.test(k) && v > 0) {
            var futN = v >= 1e11 ? 4102415999000 : 4102415999;
            if (v !== futN) { obj[k] = futN; changed = true; }
          } else if ((creativeFlagKeyRe.test(k) || creativeTimerKeyRe.test(k)) && v > 0) {
            obj[k] = 0;
            changed = true;
          }
        }
      }
    }

    function walkInit(obj, depth) {
      if (!obj || typeof obj !== "object" || depth > 8) return;
      for (var k in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
        if (hardRouteKeyRe.test(k)) continue;
        var isExplicitSplash = explicitSplashKeyRe.test(k);
        if (protectedSysKeyRe.test(k) && !isExplicitSplash) continue;
        var v = obj[k];
        if (Array.isArray(v)) {
          if (isExplicitSplash) {
            if (v.length > 0) {
              obj[k] = [];
              changed = true;
            }
          } else if (v.length > 0) {
            var filtered = v.filter(function (item) {
              return !isCreativeAdItem(item);
            });
            if (filtered.length !== v.length) {
              obj[k] = filtered;
              changed = true;
            }
            for (var i = 0; i < obj[k].length; i++) {
              if (obj[k][i] && typeof obj[k][i] === "object") {
                walkInit(obj[k][i], depth + 1);
              }
            }
          }
        } else if (v && typeof v === "object") {
          if (isExplicitSplash) {
            neuterCreativeObject(v);
          } else {
            walkInit(v, depth + 1);
          }
        } else if (typeof v === "string" && v !== "") {
          var trimmed = v.trim();
          if (
            (trimmed.charAt(0) === "[" && trimmed.charAt(trimmed.length - 1) === "]") ||
            (trimmed.charAt(0) === "{" && trimmed.charAt(trimmed.length - 1) === "}")
          ) {
            if (creativeAssetRe.test(trimmed) || isExplicitSplash) {
              try {
                var parsed = JSON.parse(trimmed);
                var prevChanged = changed;
                changed = false;
                if (Array.isArray(parsed)) {
                  var pFiltered = isExplicitSplash ? [] : parsed.filter(function (it) { return !isCreativeAdItem(it); });
                  if (pFiltered.length !== parsed.length) {
                    obj[k] = JSON.stringify(pFiltered);
                    changed = true;
                  } else {
                    changed = prevChanged;
                  }
                } else if (parsed && typeof parsed === "object") {
                  if (isExplicitSplash) neuterCreativeObject(parsed);
                  else walkInit(parsed, depth + 1);
                  if (changed) {
                    obj[k] = JSON.stringify(parsed);
                  } else {
                    changed = prevChanged;
                  }
                }
                continue;
              } catch (e) {}
            }
          }
          if (splashCdnAssetRe.test(trimmed) || (isExplicitSplash && creativeAssetRe.test(trimmed))) {
            obj[k] = "";
            changed = true;
          } else if (isExplicitSplash && (v === "1" || v === "true")) {
            obj[k] = v === "true" ? "false" : "0";
            changed = true;
          }
        } else if (isExplicitSplash && typeof v === "boolean" && v === true) {
          obj[k] = false;
          changed = true;
        } else if (isExplicitSplash && typeof v === "number" && v > 0) {
          obj[k] = 0;
          changed = true;
        }
      }
    }

    if (Array.isArray(body)) {
      var topFiltered = body.filter(function (item) { return !isCreativeAdItem(item); });
      if (topFiltered.length !== body.length) {
        if (hasRspBody) payload.rspBody = topFiltered;
        else if (hasBody) payload.body = topFiltered;
        else if (hasData) payload.data = topFiltered;
        return true;
      }
      return false;
    }

    walkInit(body, 0);
    return changed;
  }

  try {
    var responseBody = $response.body;
    if (!responseBody) {
      $done({});
      return;
    }

    var url = String($request.url || ($request.headers && ($request.headers[":path"] || $request.headers[":Path"])) || "");
    if (/\/search\/homePage\/(?:searchIndex|mobilePreferenceInfo)\/?(?:\?|$)/.test(url)) {
      var searchEnvelope = JSON.parse(responseBody);
      if (!searchEnvelope || typeof searchEnvelope.data !== "string" || searchEnvelope.data === "") {
        $done({});
        return;
      }

      var searchPayload = decryptJson(
        searchEnvelope.data,
        H5_AES_KEY,
        H5_AES_IV
      );
      if (!filterSearchHomeData(url, searchPayload)) {
        $done({});
        return;
      }

      searchEnvelope.data = encryptJson(
        searchPayload,
        H5_AES_KEY,
        H5_AES_IV
      );
      var searchHeaders = {};
      var originalSearchHeaders = $response.headers || {};
      for (var searchHeaderName in originalSearchHeaders) {
        if (Object.prototype.hasOwnProperty.call(originalSearchHeaders, searchHeaderName)) {
          searchHeaders[searchHeaderName] = originalSearchHeaders[searchHeaderName];
        }
      }
      var searchOutBody = JSON.stringify(searchEnvelope);
      deleteHeader(searchHeaders, "content-encoding");
      deleteHeader(searchHeaders, "transfer-encoding");
      setHeader(searchHeaders, "content-length", String(utf8Encode(searchOutBody).length));
      $done({ body: searchOutBody, headers: searchHeaders });
      return;
    }

    if (/\/i\/v1\/cust\/(?:aiMainQry|iopBatchQry)\//.test(url)) {
      var rechargeEnvelope = JSON.parse(responseBody);
      var rechargeOutParam =
        rechargeEnvelope &&
        rechargeEnvelope.data &&
        rechargeEnvelope.data.outParam;
      if (typeof rechargeOutParam !== "string" || rechargeOutParam === "") {
        $done({});
        return;
      }

      var rechargeCiphertext = utf8Decode(
        base64Decode(rechargeOutParam.replace(/\s/g, ""))
      ).replace(/\s/g, "");
      var rechargePayload = decryptJson(
        rechargeCiphertext,
        RECHARGE_AES_KEY,
        RECHARGE_AES_KEY
      );
      if (!filterRechargePage(url, rechargePayload)) {
        $done({});
        return;
      }

      rechargeEnvelope.data.outParam = base64Encode(
        utf8Encode(
          encryptJson(
            rechargePayload,
            RECHARGE_AES_KEY,
            RECHARGE_AES_KEY
          )
        )
      );
      var rechargeHeaders = {};
      var origRechargeHeaders = $response.headers || {};
      for (var rhName in origRechargeHeaders) {
        if (Object.prototype.hasOwnProperty.call(origRechargeHeaders, rhName)) {
          rechargeHeaders[rhName] = origRechargeHeaders[rhName];
        }
      }
      var rechargeOutBody = JSON.stringify(rechargeEnvelope);
      deleteHeader(rechargeHeaders, "content-encoding");
      deleteHeader(rechargeHeaders, "transfer-encoding");
      setHeader(rechargeHeaders, "content-length", String(utf8Encode(rechargeOutBody).length));
      $done({ body: rechargeOutBody, headers: rechargeHeaders });
      return;
    }

    if (
      String(getHeader($response.headers, "x-pen")) === "1" &&
      (/\/(?:DH\/(?:message_query\/message\/query\/list|myCardVoucher\/getBannerList)|DA\/(?:commonBoard\/getCommonBoard|baseServiceFunction\/getAdverList))\/?(?:\?|$)/.test(url) || !url)
    ) {
      var messageEnvelope = JSON.parse(responseBody);
      if (!messageEnvelope || typeof messageEnvelope.body !== "string") {
        $done({});
        return;
      }

      var messagePayload = decryptJson(
        messageEnvelope.body,
        H5_AES_KEY,
        H5_AES_IV
      );
      var mRsp = messagePayload && messagePayload.rspBody;
      var h5Matched = true;
      var h5Changed = false;
      if (/\/DH\/myCardVoucher\/getBannerList\/?(?:\?|$)/.test(url) || (!url && mRsp && Array.isArray(mRsp.adverList))) {
        h5Changed = filterCouponRecommendations(messagePayload);
      } else if (/\/DA\/commonBoard\/getCommonBoard\/?(?:\?|$)/.test(url) || (!url && mRsp && Array.isArray(mRsp.commonBoardDbList))) {
        h5Changed = filterRechargeCommonBoard(messagePayload);
      } else if (/\/DA\/baseServiceFunction\/getAdverList\/?(?:\?|$)/.test(url) || (!url && mRsp && Array.isArray(mRsp.areaList))) {
        h5Changed = filterServicePages(messagePayload);
      } else if (
        /\/DH\/message_query\/message\/query\/list\/?(?:\?|$)/.test(url) ||
        (!url && mRsp && typeof mRsp === "object" && Object.keys(mRsp).some(function (ck) {
          return Array.isArray(mRsp[ck]) && mRsp[ck].some(function (m) { return m && m.messageId !== undefined; });
        }))
      ) {
        h5Changed = filterMessageRecommendations(messagePayload);
      } else {
        h5Matched = false;
      }
      if (h5Matched) {
        if (!h5Changed) {
          $done({});
          return;
        }
        messageEnvelope.body = encryptJson(
          messagePayload,
          H5_AES_KEY,
          H5_AES_IV
        );
        var messageBody = JSON.stringify(messageEnvelope);
        $done(signedResult(messageBody));
        return;
      }
    }

    var xPen = String(getHeader($response.headers, "x-pen") || "");
    if ((/\/DN\/init\/startInit\/?(?:\?|$)/.test(url) || (!url && /^\s*\{/.test(responseBody))) && xPen !== "14" && xPen !== "2") {
      var initObj = JSON.parse(responseBody);
      if (xPen === "1" && initObj && typeof initObj.body === "string") {
        var decInit = decryptJson(initObj.body, H5_AES_KEY, H5_AES_IV);
        if (!filterStartInit(decInit)) { $done({}); return; }
        initObj.body = encryptJson(decInit, H5_AES_KEY, H5_AES_IV);
        $done(signedResult(JSON.stringify(initObj)));
        return;
      }
      if (!filterStartInit(initObj)) { $done({}); return; }
      var initHeaders = {};
      var origInitHeaders = $response.headers || {};
      for (var ihName in origInitHeaders) {
        if (Object.prototype.hasOwnProperty.call(origInitHeaders, ihName)) {
          initHeaders[ihName] = origInitHeaders[ihName];
        }
      }
      var initOutBody = JSON.stringify(initObj);
      deleteHeader(initHeaders, "content-encoding");
      deleteHeader(initHeaders, "transfer-encoding");
      setHeader(initHeaders, "content-length", String(utf8Encode(initOutBody).length));
      $done({ body: initOutBody, headers: initHeaders });
      return;
    }
    if (xPen !== "14" && xPen !== "2") {
      $done({});
      return;
    }

    var activeAesKey = xPen === "2" ? BIZ_AES_KEY : AES_KEY;
    var activeAesIv = xPen === "2" ? BIZ_AES_IV : AES_IV;

    var declaredLength = parseInt(getHeader($response.headers, "content-length"), 10);
    if (
      !getHeader($response.headers, "content-encoding") &&
      declaredLength > 0 &&
      (declaredLength & 3) === 0 &&
      declaredLength < responseBody.length &&
      /^[\s\0]*$/.test(responseBody.slice(declaredLength))
    ) {
      responseBody = responseBody.slice(0, declaredLength);
    }

    var payload = decryptJson(responseBody, activeAesKey, activeAesIv);
    var changed = false;
    var rspBody = payload && payload.rspBody;

    if (/\/DN\/init\/startInit\/?(?:\?|$)/.test(url)) {
      changed = filterStartInit(payload);
    } else if (/\/DN\/homePage\/getTopAreaList\/?(?:\?|$)/.test(url)) {
      changed = filterHomePage(payload);
    } else if (/\/DN\/myPageNew\/getMyPageNew\/?(?:\?|$)/.test(url)) {
      changed = filterMyPage(payload);
    } else if (/\/DN\/multipleInterfaces\/aggregationData\/?(?:\?|$)/.test(url)) {
      changed = filterAggregationData(payload);
    } else if (/\/DN\/(?:init\/getNavigation|bottomNavigationService\/getNavigationInfo)\/?(?:\?|$)/.test(url)) {
      changed = filterNavigation(payload);
    } else if (/\/DN\/call\/cson\/nativeCallAct\/queryPrompt\/?(?:\?|$)/.test(url)) {
      changed = filterCommunicationPrompt(payload);
    } else if (/\/DN\/searchWord\/getSearchWordInfo\/?(?:\?|$)/.test(url)) {
      changed = filterSearchWords(payload);
    } else if (/\/DA\/baseServiceFunction\/getAdverList\/?(?:\?|$)/.test(url)) {
      changed = filterServicePages(payload);
    } else if (!url && rspBody && typeof rspBody === "object") {
      // >2KB 长 URL 置空兜底：基于解密后的 rspBody 特征精准路由（先判 aggregationData 与 servicePages，防 20230721004/006 服务页弹窗误入我的页）
      if (rspBody.provinceCodeChanage || Array.isArray(rspBody.popUpList) || "topPullSecond" in rspBody || "suspensionAdver" in rspBody) {
        changed = filterAggregationData(payload);
      } else if (rspBody.bnavigationService || rspBody.navigationList || rspBody.bottomNavigationList || rspBody.configProvinceList || rspBody.labelList) {
        changed = filterNavigation(payload);
      } else if (Array.isArray(rspBody.searchWordList)) {
        changed = filterSearchWords(payload);
      } else if (Array.isArray(rspBody.areaList)) {
        var hasSvcArea = rspBody.pageCode !== undefined || rspBody.waterfall !== undefined || rspBody.areaList.some(function (a) { return /^(?:202305|202306|20230719|20230705|2023072100[46]|20260320)/.test(String(a && a.areaId)); });
        var hasMyArea = !hasSvcArea && rspBody.areaList.some(function (a) { return /^2023072/.test(String(a && a.areaId)); });
        var hasHomeArea = rspBody.lastPageNo !== undefined || rspBody.lastPage !== undefined || rspBody.areaList.some(function (a) { return /^202[456]\d{7}$/.test(String(a && a.areaId)); });
        if (hasSvcArea) {
          changed = filterServicePages(payload);
        } else if (hasMyArea) {
          changed = filterMyPage(payload);
        } else if (hasHomeArea) {
          changed = filterHomePage(payload);
        } else {
          changed = filterStartInit(payload);
        }
      } else {
        changed = filterStartInit(payload);
      }
    }

    if (!changed) {
      $done({});
      return;
    }

    $done(signedResult(encryptJson(payload, activeAesKey, activeAesIv)));
  } catch (error) {
    $done({});
  }
})();
