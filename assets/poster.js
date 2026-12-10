(function (global) {
  'use strict';

  var Chroma = global.ChromaGame || {};

  function wrapLines(ctx, text, maxWidth) {
    var lines = [];
    var current = '';
    for (var i = 0; i < text.length; i += 1) {
      var next = current + text[i];
      if (ctx.measureText(next).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = text[i];
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function hline(c, x1, x2, y, color, width, dash) {
    c.save();
    c.strokeStyle = color; c.lineWidth = width || 1;
    if (dash) c.setLineDash(dash);
    c.beginPath(); c.moveTo(x1, y); c.lineTo(x2, y); c.stroke();
    c.restore();
  }

  function renderAppraisalPoster(report) {
    var w = 750, h = 1240;
    var canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    var c = canvas.getContext('2d');
    var sans = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    var serif = '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", Georgia, serif';
    var mono = 'ui-monospace, Menlo, "Courier New", monospace';
    var INK = '#2A211C', MUTED = '#8A7E74', RULE = 'rgba(42,33,28,0.14)', SEAL = '#9E2A2B';
    var pad = 56, innerW = w - pad * 2;
    var recs = report.records || [];

    // 纸张底 + 细颗粒
    c.fillStyle = '#F6F1E8'; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(120,90,60,0.05)';
    for (var gy = 0; gy < h; gy += 4) for (var gx = (gy / 4) % 2 * 2; gx < w; gx += 4) c.fillRect(gx, gy, 1, 1);

    // 顶部五色条
    var bar = recs.slice(0, 5), segW = innerW / Math.max(1, bar.length);
    for (var b = 0; b < bar.length; b += 1) {
      c.fillStyle = bar[b].color.hex;
      c.fillRect(pad + Math.floor(b * segW), 36, Math.ceil(segW) + 1, 16);
    }

    // 刊头
    var y = 78;
    hline(c, pad, w - pad, y, RULE, 1.5);
    hline(c, pad, w - pad, y + 5, RULE, 1);
    var seed = String(report.dailySeed || '').replace(/\D/g, '').slice(-8) || String(Date.now()).slice(-8);
    var code = 'No. ' + seed + '-' + String(report.rank).split(' ')[0];
    c.textAlign = 'left'; c.fillStyle = INK; c.font = '900 34px ' + serif;
    c.fillText('你的眼睛值几万 · 色感鉴定报告', pad, y + 58, innerW - 190);
    c.textAlign = 'right'; c.fillStyle = MUTED; c.font = '500 17px ' + mono;
    c.fillText(code, w - pad, y + 42);
    c.font = '500 15px ' + sans;
    c.fillText(report.modeLine, w - pad, y + 66, 180);
    y += 88;
    hline(c, pad, w - pad, y, RULE, 1);
    hline(c, pad, w - pad, y + 5, RULE, 1.5);

    // 身价 + 评级 + 印章
    y += 108;
    c.textAlign = 'left'; c.fillStyle = INK; c.font = '900 96px ' + serif;
    c.fillText(report.price, pad, y, innerW - 190);
    y += 54;
    c.fillStyle = SEAL; c.font = '900 38px ' + serif;
    c.fillText(report.rank, pad, y, innerW - 190);
    y += 32;
    c.fillStyle = MUTED; c.font = '500 18px ' + sans;
    c.fillText('色感价值评估 / COLOR PERCEPTION VALUE', pad, y);

    var letter = String(report.rank).split(' ')[0];
    c.save();
    c.translate(w - pad - 82, y - 112); c.rotate(-0.12);
    c.globalAlpha = 0.9; c.strokeStyle = SEAL; c.fillStyle = SEAL;
    c.lineWidth = 6; drawRoundRect(c, -78, -78, 156, 156, 10); c.stroke();
    c.lineWidth = 2; drawRoundRect(c, -66, -66, 132, 132, 6); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '900 ' + (letter.length > 2 ? 52 : 84) + 'px ' + serif;
    c.fillText(letter, 0, 4, 120);
    c.restore();
    c.save();
    c.translate(w - pad + 6, y - 112); c.rotate(-Math.PI / 2);
    c.textAlign = 'center'; c.fillStyle = MUTED; c.font = '500 12px ' + sans;
    c.fillText('APPRAISAL VERIFIED', 0, 0);
    c.restore();

    y += 34;
    hline(c, pad, w - pad, y, RULE, 1.5);

    // 本命色卡 + 三项能力
    y += 46;
    c.textAlign = 'left'; c.fillStyle = INK; c.font = '700 24px ' + serif;
    c.fillText('今日最准 · 本命色', pad, y);
    var tuned = recs.filter(function (r) { return !r.options; });
    var best = (tuned.length ? tuned : recs).slice().sort(function (a, b2) { return b2.eval.accuracy - a.eval.accuracy; })[0];
    var cardY = y + 22, cardW = 300, cardH = 210;
    if (best) {
      c.save();
      c.shadowColor = 'rgba(80,50,30,0.18)'; c.shadowBlur = 20; c.shadowOffsetY = 8;
      c.fillStyle = '#FFFDF8'; drawRoundRect(c, pad, cardY, cardW, cardH, 10); c.fill();
      c.restore();
      c.save(); drawRoundRect(c, pad, cardY, cardW, cardH, 10); c.clip();
      c.fillStyle = best.color.hex; c.fillRect(pad, cardY, cardW, 130);
      c.restore();
      c.fillStyle = INK; c.font = '700 24px ' + serif;
      c.fillText(best.color.hex.toUpperCase() + ' · ' + best.eval.accuracy.toFixed(1) + '%', pad + 18, cardY + 166, cardW - 36);
      c.fillStyle = MUTED; c.font = '500 18px ' + sans;
      c.fillText(best.color.name, pad + 18, cardY + 194, cardW - 36);
    }
    var sx = pad + cardW + 40, sw = w - pad - sx;
    c.strokeStyle = RULE; c.lineWidth = 1;
    c.beginPath(); c.moveTo(sx - 20, cardY); c.lineTo(sx - 20, cardY + cardH); c.stroke();
    var palettes = Chroma.Palettes;
    var skills = Object.keys(palettes.SKILLS);
    for (var si = 0; si < skills.length; si += 1) {
      var sk = skills[si], sy = cardY + 30 + si * 70;
      var val = report.skillScores ? report.skillScores[sk] : null;
      c.textAlign = 'left'; c.fillStyle = INK; c.font = '700 24px ' + serif;
      c.fillText(palettes.SKILLS[sk], sx, sy);
      c.textAlign = 'right'; c.font = '700 22px ' + serif;
      c.fillText(palettes.formatSkillScore(sk, val, recs), w - pad, sy);
      c.fillStyle = '#E6DCCD'; drawRoundRect(c, sx, sy + 14, sw, 10, 5); c.fill();
      var pct = typeof val === 'number' ? Math.max(0, Math.min(100, val)) : 0;
      if (pct > 0) { c.fillStyle = SEAL; drawRoundRect(c, sx, sy + 14, Math.max(10, sw * pct / 100), 10, 5); c.fill(); }
    }

    // 色感比对报告
    y = cardY + cardH + 46;
    hline(c, pad, w - pad, y - 22, RULE, 1.5);
    c.textAlign = 'left'; c.fillStyle = INK; c.font = '700 24px ' + serif;
    c.fillText('色感比对报告', pad, y + 10);
    c.fillStyle = MUTED; c.font = '500 16px ' + sans;
    c.fillText('· 左目标色 | 右你的作答', pad + 156, y + 10);
    y += 30;
    var rows = recs.slice(-5), rowH = 74;
    for (var ri = 0; ri < rows.length; ri += 1) {
      var rec = rows[ri], ry = y + ri * rowH;
      var score = rec.options ? (rec.eval.accuracy === 100 ? '正确' : rec.timedOut ? '超时' : '选错') : rec.eval.accuracy.toFixed(1) + '%';
      c.textAlign = 'left'; c.fillStyle = INK; c.font = '700 22px ' + serif;
      c.fillText(rec.color.name, pad, ry + 36, 170);
      c.fillStyle = rec.options ? INK : rec.eval.accuracy >= 92 ? SEAL : INK;
      c.font = '700 20px ' + serif;
      c.fillText(score, pad, ry + 60);
      var bx = pad + 190, bw = innerW - 190;
      c.save(); drawRoundRect(c, bx, ry + 16, bw, 44, 8); c.clip();
      c.fillStyle = rec.color.hex; c.fillRect(bx, ry + 16, bw / 2, 44);
      c.fillStyle = rec.guessHex || '#E6DCCD'; c.fillRect(bx + bw / 2, ry + 16, bw / 2 + 1, 44);
      c.restore();
      if (ri < rows.length - 1) hline(c, pad, w - pad, ry + rowH, RULE, 1);
    }

    // 票根
    var footY = h - 150;
    c.fillStyle = '#EDE7DD';
    c.beginPath(); c.arc(0, footY, 16, 0, Math.PI * 2); c.arc(w, footY, 16, 0, Math.PI * 2); c.fill();
    hline(c, 24, w - 24, footY, 'rgba(42,33,28,0.35)', 2, [10, 8]);
    c.textAlign = 'left'; c.fillStyle = INK; c.font = '900 32px ' + serif;
    var lead = report.mode === 'endless' ? '比比谁闯得更远 · ' : '评论区晒图 PK · ';
    c.fillText(lead, pad, footY + 66);
    var lw = c.measureText(lead).width;
    c.fillStyle = SEAL; c.fillText('测测你的审美眼', pad + lw, footY + 66, innerW - 200 - lw);
    c.fillStyle = MUTED; c.font = '500 14px ' + sans;
    c.fillText('MUSEUM OF COLOR SENSATION · 调色采用 CIE94 色差', pad, footY + 100);
    // 条形码
    var bcx = w - pad - 170, rnd = 0;
    for (var k = 0; k < code.length * 4; k += 1) rnd += code.charCodeAt(k % code.length) * (k + 7);
    c.fillStyle = INK;
    var xx = bcx;
    for (var q = 0; xx < w - pad; q += 1) {
      var bwid = 1 + ((rnd >> (q % 13)) + q * 7) % 3;
      if (q % 2 === 0) c.fillRect(xx, footY + 34, bwid, 50);
      xx += bwid + 1;
    }
    c.textAlign = 'right'; c.font = '500 13px ' + mono;
    c.fillText(code.replace('No. ', 'COLOR-'), w - pad, footY + 104);

    return canvas.toDataURL('image/png');
  }

  Chroma.Poster = {
    renderAppraisalPoster: renderAppraisalPoster
  };

  global.ChromaGame = Chroma;
}(window));
