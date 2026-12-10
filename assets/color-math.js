(function (global) {
  'use strict';

  var Chroma = global.ChromaGame || {};

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function hexToRgb(hex) {
    var clean = String(hex || '').replace('#', '').trim();
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    var num = parseInt(clean, 16);
    if (isNaN(num)) return { r: 128, g: 128, b: 128 };
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255
    };
  }

  function rgbToHex(r, g, b) {
    function part(n) {
      var s = clamp(Math.round(n), 0, 255).toString(16).toUpperCase();
      return s.length === 1 ? '0' + s : s;
    }
    return '#' + part(r) + part(g) + part(b);
  }

  // h: 0..360, s: 0..100, v: 0..100
  function hsvToRgb(h, s, v) {
    var hh = ((h % 360) + 360) % 360;
    var ss = clamp(s, 0, 100) / 100;
    var vv = clamp(v, 0, 100) / 100;
    var c = vv * ss;
    var x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
    var m = vv - c;
    var r1 = 0;
    var g1 = 0;
    var b1 = 0;

    if (hh < 60) {
      r1 = c; g1 = x; b1 = 0;
    } else if (hh < 120) {
      r1 = x; g1 = c; b1 = 0;
    } else if (hh < 180) {
      r1 = 0; g1 = c; b1 = x;
    } else if (hh < 240) {
      r1 = 0; g1 = x; b1 = c;
    } else if (hh < 300) {
      r1 = x; g1 = 0; b1 = c;
    } else {
      r1 = c; g1 = 0; b1 = x;
    }

    return {
      r: Math.round((r1 + m) * 255),
      g: Math.round((g1 + m) * 255),
      b: Math.round((b1 + m) * 255)
    };
  }

  function rgbToHsv(r, g, b) {
    var rr = clamp(r, 0, 255) / 255;
    var gg = clamp(g, 0, 255) / 255;
    var bb = clamp(b, 0, 255) / 255;
    var max = Math.max(rr, gg, bb);
    var min = Math.min(rr, gg, bb);
    var d = max - min;
    var h = 0;
    if (d !== 0) {
      if (max === rr) {
        h = 60 * (((gg - bb) / d) % 6);
      } else if (max === gg) {
        h = 60 * ((bb - rr) / d + 2);
      } else {
        h = 60 * ((rr - gg) / d + 4);
      }
    }
    if (h < 0) h += 360;
    var s = max === 0 ? 0 : (d / max) * 100;
    var v = max * 100;
    return { h: h, s: s, v: v };
  }

  function rgbToLab(r, g, b) {
    function linearize(val) {
      var v = val / 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }
    var rl = linearize(r);
    var gl = linearize(g);
    var bl = linearize(b);

    // sRGB D65 to XYZ
    var x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
    var y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750) / 1.00000;
    var z = (rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041) / 1.08883;

    function f(t) {
      return t > 0.008856 ? Math.pow(t, 1 / 3) : (7.787 * t) + (16 / 116);
    }
    var fx = f(x);
    var fy = f(y);
    var fz = f(z);

    return {
      L: (116 * fy) - 16,
      a: 500 * (fx - fy),
      b: 200 * (fy - fz)
    };
  }

  // CIE94 perceptual delta E (graphic arts)
  function deltaE94(lab1, lab2) {
    var dL = lab1.L - lab2.L;
    var da = lab1.a - lab2.a;
    var db = lab1.b - lab2.b;
    var C1 = Math.sqrt(lab1.a * lab1.a + lab1.b * lab1.b);
    var C2 = Math.sqrt(lab2.a * lab2.a + lab2.b * lab2.b);
    var dC = C1 - C2;
    var dH2 = da * da + db * db - dC * dC;
    var dH = dH2 > 0 ? Math.sqrt(dH2) : 0;

    var sL = 1;
    var sC = 1 + 0.045 * C1;
    var sH = 1 + 0.015 * C1;

    var t1 = dL / sL;
    var t2 = dC / sC;
    var t3 = dH / sH;
    return Math.sqrt(t1 * t1 + t2 * t2 + t3 * t3);
  }

  function evaluateColorMatch(targetHex, guessRgb) {
    var targetRgb = hexToRgb(targetHex);
    var labT = rgbToLab(targetRgb.r, targetRgb.g, targetRgb.b);
    var labG = rgbToLab(guessRgb.r, guessRgb.g, guessRgb.b);
    var de = deltaE94(labT, labG);

    // Perceptual curve: dE <= 0.7 -> 100%, dE 3 -> ~95.5%, dE 8 -> ~87%, dE 20 -> ~65%, dE 55 -> ~10%
    var accuracy;
    if (de <= 0.7) {
      accuracy = 100;
    } else {
      accuracy = 100 * Math.exp(-Math.pow((de - 0.7) / 29, 1.18));
    }
    accuracy = Math.round(clamp(accuracy, 0, 100) * 10) / 10;

    var dL = labG.L - labT.L;
    var C1 = Math.sqrt(labT.a * labT.a + labT.b * labT.b);
    var C2 = Math.sqrt(labG.a * labG.a + labG.b * labG.b);
    var dC = C2 - C1;
    var da = labG.a - labT.a;
    var db = labG.b - labT.b;

    var hints = [];
    if (de <= 2.2) {
      hints.push('肉眼几乎零色差');
    } else {
      if (Math.abs(dL) >= 4.5) {
        hints.push(dL > 0 ? '偏亮了一点' : '偏暗了一点');
      }
      if (Math.abs(dC) >= 5.5) {
        hints.push(dC > 0 ? '饱和度下手偏重' : '调得偏灰了一点');
      }
      if (Math.abs(db) >= 5.5 || Math.abs(da) >= 5.5) {
        if (Math.abs(db) >= Math.abs(da)) {
          hints.push(db > 0 ? '整体偏暖黄' : '整体偏冷蓝');
        } else {
          hints.push(da > 0 ? '稍微偏红洋红' : '稍微偏青绿');
        }
      }
      if (hints.length === 0) {
        hints.push('色相只差毫厘');
      }
    }

    var tier = 'C';
    if (accuracy >= 96) tier = 'SSS';
    else if (accuracy >= 92) tier = 'S';
    else if (accuracy >= 84) tier = 'A';
    else if (accuracy >= 72) tier = 'B';

    return {
      accuracy: accuracy,
      deltaE: Math.round(de * 10) / 10,
      tier: tier,
      diagnosis: hints.slice(0, 2).join(' · '),
      bias: { dL: dL, dC: dC, warm: db }
    };
  }

  function isLightColor(hex) {
    var rgb = hexToRgb(hex);
    var yiq = (rgb.r * 299 + rgb.g * 587 + rgb.b * 114) / 1000;
    return yiq >= 152;
  }

  // Deterministic Mulberry32 PRNG for Daily Challenge mode
  function createSeededRng(seedNum) {
    var a = seedNum >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function getTodaySeed() {
    var shanghai = new Date(Date.now() + 8 * 60 * 60 * 1000);
    return shanghai.getUTCFullYear() * 10000 + (shanghai.getUTCMonth() + 1) * 100 + shanghai.getUTCDate();
  }

  function getTodayLabel(seed) {
    var date = String(seed || getTodaySeed());
    return date.slice(0, 4) + '.' + date.slice(4, 6) + '.' + date.slice(6);
  }

  Chroma.Math = {
    clamp: clamp,
    hexToRgb: hexToRgb,
    rgbToHex: rgbToHex,
    hsvToRgb: hsvToRgb,
    rgbToHsv: rgbToHsv,
    evaluateColorMatch: evaluateColorMatch,
    isLightColor: isLightColor,
    createSeededRng: createSeededRng,
    getTodaySeed: getTodaySeed,
    getTodayLabel: getTodayLabel
  };

  global.ChromaGame = Chroma;
}(window));
