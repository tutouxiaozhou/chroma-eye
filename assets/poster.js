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

  function renderAppraisalPoster(report) {
    var w = 750;
    var h = 1180;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var c = canvas.getContext('2d');

    var fontSans = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

    // Crisp museum gallery archival paper backdrop (high contrast on XHS feed)
    c.fillStyle = '#F5F4F0';
    c.fillRect(0, 0, w, h);

    // Top archival color bar derived from the player's actual tested swatches
    var stripRecs = report.records.slice(0, 5);
    var segW = w / Math.max(1, stripRecs.length);
    for (var b = 0; b < stripRecs.length; b += 1) {
      c.fillStyle = stripRecs[b].color.hex;
      c.fillRect(Math.floor(b * segW), 0, Math.ceil(segW) + 1, 18);
    }

    var pad = 52;
    var innerW = w - pad * 2;
    var y = 74;

    // Top masthead
    c.fillStyle = '#141417';
    c.textAlign = 'left';
    c.font = '700 24px ' + fontSans;
    c.fillText('你的眼睛值几万 · 色感鉴定报告', pad, y);

    c.textAlign = 'right';
    c.fillStyle = '#6A6A74';
    c.font = '500 21px ' + fontSans;
    c.fillText(report.modeLine, w - pad, y);

    y += 28;
    c.strokeStyle = '#141417';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(pad, y);
    c.lineTo(w - pad, y);
    c.stroke();

    // Hero valuation price & rank
    y += 92;
    c.textAlign = 'left';
    c.fillStyle = '#141417';
    c.font = '800 84px ' + fontSans;
    c.fillText(report.price, pad, y);

    y += 46;
    c.fillStyle = '#B8332A';
    c.font = '700 30px ' + fontSans;
    c.fillText(report.rank, pad, y);

    y += 42;
    c.fillStyle = '#3B3B42';
    c.font = '500 24px ' + fontSans;
    var sumLines = wrapLines(c, report.summary, innerW);
    for (var sl = 0; sl < sumLines.length && sl < 2; sl += 1) {
      c.fillText(sumLines[sl], pad, y + sl * 34);
    }
    y += sumLines.length * 34 + 14;

    // 3-column crisp metric band
    c.strokeStyle = '#DCDAD2';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(pad, y);
    c.lineTo(w - pad, y);
    c.stroke();

    y += 38;
    var cols = [
      { k: report.metric1Label, v: report.metric1Val },
      { k: report.metric2Label, v: report.metric2Val },
      { k: report.metric3Label, v: report.metric3Val }
    ];
    var colW = innerW / 3;
    for (var ci = 0; ci < 3; ci += 1) {
      var cx = pad + ci * colW;
      c.textAlign = 'left';
      c.fillStyle = '#6E6E78';
      c.font = '500 20px ' + fontSans;
      c.fillText(cols[ci].k, cx, y);
      c.fillStyle = '#141417';
      c.font = '700 32px ' + fontSans;
      c.fillText(cols[ci].v, cx, y + 40);
    }

    y += 66;
    c.strokeStyle = '#DCDAD2';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(pad, y);
    c.lineTo(w - pad, y);
    c.stroke();

    // Color bias diagnosis
    y += 38;
    c.fillStyle = '#6E6E78';
    c.font = '500 20px ' + fontSans;
    c.fillText('色偏诊断', pad, y);
    y += 34;
    c.fillStyle = '#141417';
    c.font = '600 24px ' + fontSans;
    c.fillText(report.biasText, pad, y, innerW);

    y += 32;
    c.font = '500 20px ' + fontSans;
    var palettes = Chroma.Palettes;
    var skillLine = Object.keys(palettes.SKILLS).map(function (skill) {
      return palettes.SKILLS[skill] + ' ' + palettes.formatSkillScore(skill, report.skillScores[skill], report.records);
    }).join('  ·  ');
    c.fillText(skillLine, pad, y, innerW);

    // Side-by-side seamless swatch comparison table (up to 5 representative rounds)
    y += 42;
    c.fillStyle = '#6E6E78';
    c.font = '500 20px ' + fontSans;
    c.fillText('单关实测（左目标或异色 / 右作答）', pad, y);
    y += 22;

    var displayRecs = report.records.slice(-5);
    for (var ri = 0; ri < displayRecs.length; ri += 1) {
      var rec = displayRecs[ri];
      var rowY = y + ri * 76;

      // Seamless pair swatch
      c.save();
      drawRoundRect(c, pad, rowY + 6, 132, 54, 10);
      c.clip();
      c.fillStyle = rec.color.hex;
      c.fillRect(pad, rowY + 6, 66, 54);
      c.fillStyle = rec.guessHex || '#DCDAD2';
      c.fillRect(pad + 66, rowY + 6, 66, 54);
      c.restore();

      c.strokeStyle = 'rgba(20, 20, 23, 0.14)';
      c.lineWidth = 1;
      drawRoundRect(c, pad, rowY + 6, 132, 54, 10);
      c.stroke();

      // Label
      c.textAlign = 'left';
      c.fillStyle = '#141417';
      c.font = '600 24px ' + fontSans;
      c.fillText(rec.spec.index + '. ' + rec.color.name, pad + 152, rowY + 30);

      c.fillStyle = '#686872';
      c.font = '400 19px ' + fontSans;
      var detail = rec.options ? rec.eval.diagnosis : rec.spec.title + ' · ' + rec.eval.diagnosis;
      c.fillText(detail, pad + 152, rowY + 56, innerW - 245);

      // Right accuracy
      c.textAlign = 'right';
      c.fillStyle = rec.eval.accuracy >= 92 ? '#1E8A4C' : rec.eval.accuracy >= 80 ? '#141417' : '#B8332A';
      c.font = '700 28px ' + fontSans;
      var score = rec.options ? (rec.eval.accuracy === 100 ? '正确' : rec.timedOut ? '超时' : '选错') : rec.eval.accuracy.toFixed(1) + '%';
      c.fillText(score, w - pad, rowY + 42);
    }

    // Bottom PK callout band
    var footY = h - 102;
    c.strokeStyle = '#141417';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(pad, footY);
    c.lineTo(w - pad, footY);
    c.stroke();

    c.textAlign = 'left';
    c.fillStyle = '#141417';
    c.font = '700 23px ' + fontSans;
    var challenge = report.mode === 'endless' ? '你的眼睛值几万？比比谁通过的关更多' : '你的眼睛值几万？评论区晒图比精准度';
    c.fillText(challenge, pad, footY + 46);

    c.textAlign = 'right';
    c.fillStyle = '#6A6A74';
    c.font = '500 20px ' + fontSans;
    c.fillText('调色采用 CIE94 色差', w - pad, footY + 46);

    return canvas.toDataURL('image/png');
  }

  Chroma.Poster = {
    renderAppraisalPoster: renderAppraisalPoster
  };

  global.ChromaGame = Chroma;
}(window));
