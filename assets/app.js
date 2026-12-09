(function (global) {
  'use strict';

  var Chroma = global.ChromaGame || {};
  var CMath = Chroma.Math;
  var Palettes = Chroma.Palettes;
  var Bridge = Chroma.Bridge;
  var Poster = Chroma.Poster;

  var dom = {};
  var audioCtx = null;
  var muted = false;
  var tickRaf = 0;
  var lastTickAt = 0;
  var lastUrgentSec = -1;
  var peekTimeout = 0;
  var toastTimer = 0;

  var state = {
    screen: 'start', // start | play | reveal | result
    mode: 'daily', // daily | random | endless
    rounds: [],
    roundIndex: 0,
    records: [],
    endlessStage: 1,
    endlessCleared: 0,
    endlessLives: 3,
    endlessUsedMap: {},
    streak: 0,
    maxStreak: 0,
    hue: 20,
    sat: 50,
    val: 60,
    timeLimit: 18,
    timeLeft: 18,
    memoryTotal: 0,
    memoryLeft: 0,
    isVeiled: false,
    illusionCleared: false,
    lifelineUsed: false,
    lifelineUsedThisRound: false,
    draggingSv: false,
    draggingHue: false,
    currentReport: null,
    posterDataUrl: '',
    rankAvailable: false,
    rankBoard: 1,
    rankPeriod: 'day',
    rankRefreshCooldownAt: 0,
    rankRequestSeq: 0,
    savedStats: {
      examsDone: 0,
      bestExamScore: 0,
      dailyDate: '',
      dailyBest: 0,
      endlessBest: 0
    }
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function showToast(msg) {
    if (!dom.toast) return;
    dom.toast.textContent = msg;
    dom.toast.classList.add('is-visible');
    if (toastTimer) global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(function () {
      dom.toast.classList.remove('is-visible');
    }, 2400);
  }

  function ensureAudio() {
    if (muted) return null;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) {
      try {
        audioCtx = new AC();
      } catch (err) {
        return null;
      }
    }
    if (audioCtx && audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
      audioCtx.resume().catch(function () {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type, vol) {
    var c = ensureAudio();
    if (!c) return;
    var now = c.currentTime;
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol || 0.08, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (duration || 0.12));
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + (duration || 0.12) + 0.02);
  }

  function playRevealSound(tier, failedEndless) {
    if (failedEndless) {
      playTone(210, 0.24, 'sawtooth', 0.065);
      return;
    }
    if (tier === 'SSS' || tier === 'S') {
      playTone(587.33, 0.16, 'triangle', 0.1);
      global.setTimeout(function () { playTone(880, 0.26, 'triangle', 0.1); }, 80);
    } else if (tier === 'A' || tier === 'B') {
      playTone(440, 0.16, 'triangle', 0.08);
    } else {
      playTone(230, 0.2, 'sawtooth', 0.055);
    }
  }

  function currentRound() {
    return state.rounds[state.roundIndex];
  }

  function getCurrentGuessRgb() {
    return CMath.hsvToRgb(state.hue, state.sat, state.val);
  }

  function setScreen(next) {
    state.screen = next;
    dom.screenStart.classList.toggle('is-hidden', next !== 'start');
    dom.screenPlay.classList.toggle('is-hidden', next !== 'play' && next !== 'reveal');
    dom.screenResult.classList.toggle('is-hidden', next !== 'result');
    dom.controlsWrap.classList.toggle('is-hidden', next !== 'play');
    dom.revealWrap.classList.toggle('is-hidden', next !== 'reveal');
  }

  function shuffleStartFan() {
    var pool = Palettes.ALL_COLORS;
    var picks = [];
    var used = {};
    while (picks.length < 4) {
      var c = pool[Math.floor(Math.random() * pool.length)];
      if (!used[c.hex]) {
        used[c.hex] = true;
        picks.push(c);
      }
    }
    var chips = dom.swatchFan.querySelectorAll('.fan-chip');
    for (var i = 0; i < chips.length && i < picks.length; i += 1) {
      var fill = chips[i].querySelector('.chip-fill');
      var nameEl = chips[i].querySelector('.chip-name');
      var hexEl = chips[i].querySelector('.chip-hex');
      var rawParts = picks[i].name.split('·');
      var shortTitle = (rawParts.length > 1 ? rawParts[1] : rawParts[0]).trim().slice(0, 5);
      if (fill) fill.style.backgroundColor = picks[i].hex;
      if (nameEl) nameEl.textContent = shortTitle;
      if (hexEl) hexEl.textContent = picks[i].hex;
    }
  }

  function updateStartModeCopy() {
    var m = state.mode;
    dom.modeDaily.classList.toggle('is-selected', m === 'daily');
    dom.modeDaily.setAttribute('aria-checked', m === 'daily' ? 'true' : 'false');
    dom.modeRandom.classList.toggle('is-selected', m === 'random');
    dom.modeRandom.setAttribute('aria-checked', m === 'random' ? 'true' : 'false');
    dom.modeEndless.classList.toggle('is-selected', m === 'endless');
    dom.modeEndless.setAttribute('aria-checked', m === 'endless' ? 'true' : 'false');

    if (m === 'daily') {
      dom.modeHint.textContent = '今日题库 ' + CMath.getTodayLabel() + ' · 全网同卷可比精准度';
      dom.ruleK1.textContent = '5 关递进定级';
      dom.ruleV1.textContent = '错觉干扰 + 瞬时盲调';
      dom.ruleK2.textContent = '全局 1 次锦囊';
      dom.ruleV2.textContent = '去干扰或偷看，扣 2 分';
    } else if (m === 'random') {
      dom.modeHint.textContent = '从 50 色高颜值题库随机抽 5 关，每局不重样';
      dom.ruleK1.textContent = '5 关递进定级';
      dom.ruleV1.textContent = '口红、东方色与名画色';
      dom.ruleK2.textContent = '全局 1 次锦囊';
      dom.ruleV2.textContent = '去干扰或偷看，扣 2 分';
    } else {
      dom.modeHint.textContent = '3 颗心极限冲关 · 及格线一路抬升至 91%';
      dom.ruleK1.textContent = '难度无限升级';
      dom.ruleV1.textContent = '越往后限时越短+双干扰';
      dom.ruleK2.textContent = '连击回血机制';
      dom.ruleV2.textContent = '连续 3 次 ≥93% 回复 1 心';
    }

    updatePersonalRecordBanner();
  }

  function updatePersonalRecordBanner() {
    var today = CMath.getTodayLabel();
    var s = state.savedStats;
    var text = '';
    if (state.mode === 'daily' && s.dailyDate === today && s.dailyBest > 0) {
      text = '今日最高精准度 ' + s.dailyBest.toFixed(1) + '%';
    } else if (state.mode === 'endless' && s.endlessBest > 0) {
      text = '无尽最高纪录：连闯 ' + s.endlessBest + ' 关';
    } else if (s.bestExamScore > 0) {
      text = '历史最高定级 ' + s.bestExamScore.toFixed(1) + '% · 已测 ' + s.examsDone + ' 局';
    }
    dom.personalRecord.textContent = text;
    dom.personalRecord.classList.toggle('is-hidden', !text);
  }

  function renderSvCanvas() {
    var canvas = dom.svCanvas;
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    var w = Math.max(200, Math.round(rect.width || 320));
    var h = Math.max(120, Math.round(rect.height || 174));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    var ctx = canvas.getContext('2d');
    var hueRgb = CMath.hsvToRgb(state.hue, 100, 100);
    var hueHex = CMath.rgbToHex(hueRgb.r, hueRgb.g, hueRgb.b);

    ctx.fillStyle = hueHex;
    ctx.fillRect(0, 0, w, h);

    var whiteGrad = ctx.createLinearGradient(0, 0, w, 0);
    whiteGrad.addColorStop(0, '#FFFFFF');
    whiteGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(0, 0, w, h);

    var blackGrad = ctx.createLinearGradient(0, 0, 0, h);
    blackGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    blackGrad.addColorStop(1, '#000000');
    ctx.fillStyle = blackGrad;
    ctx.fillRect(0, 0, w, h);
  }

  function syncPickerVisuals() {
    var rgb = getCurrentGuessRgb();
    var hex = CMath.rgbToHex(rgb.r, rgb.g, rgb.b);
    var light = CMath.isLightColor(hex);
    var round = currentRound();

    dom.guessSwatch.style.backgroundColor = hex;
    dom.guessSwatch.classList.toggle('is-light', light);
    dom.guessSwatch.classList.toggle('is-dark', !light);

    if (round && round.spec.hideReadout && state.screen === 'play') {
      dom.guessHex.textContent = '盲测隐藏色值';
    } else {
      dom.guessHex.textContent = hex;
    }

    var leftPct = state.sat.toFixed(1) + '%';
    var topPct = (100 - state.val).toFixed(1) + '%';
    dom.svReticle.style.left = leftPct;
    dom.svReticle.style.top = topPct;
    dom.svLoupe.style.left = leftPct;
    dom.svLoupe.style.top = topPct;
    dom.svLoupe.style.backgroundColor = hex;

    dom.hueThumb.style.left = ((state.hue / 360) * 100).toFixed(2) + '%';
    dom.hueTrack.setAttribute('aria-valuenow', String(Math.round(state.hue)));
  }

  function updateProgressDots() {
    var isEndless = state.mode === 'endless';
    dom.progressDots.classList.toggle('is-hidden', isEndless);
    dom.targetTag.classList.toggle('is-hidden', !isEndless);

    if (isEndless) {
      var hearts = '';
      for (var h = 0; h < 3; h += 1) {
        hearts += h < state.endlessLives ? '♥' : '♡';
      }
      dom.livesText.textContent = hearts;
      dom.livesText.classList.remove('is-hidden');
    } else {
      dom.livesText.classList.add('is-hidden');
      var dots = dom.progressDots.querySelectorAll('.p-dot');
      for (var i = 0; i < dots.length; i += 1) {
        dots[i].className = 'p-dot';
        if (i < state.records.length) {
          var acc = state.records[i].eval.accuracy;
          dots[i].classList.add(acc >= 92 ? 'is-high' : acc >= 80 ? 'is-mid' : 'is-low');
        } else if (i === state.roundIndex) {
          dots[i].classList.add('is-current');
        }
      }
    }

    if (state.streak >= 2) {
      dom.streakText.textContent = '连中 ' + state.streak;
      dom.streakText.classList.remove('is-hidden');
    } else {
      dom.streakText.classList.add('is-hidden');
    }
  }

  function updateLifelineButton() {
    var round = currentRound();
    if (!round || state.screen !== 'play' || state.mode === 'endless') {
      dom.lifelineBtn.classList.add('is-hidden');
      return;
    }
    var spec = round.spec;
    var canShow = false;
    var label = '';
    if (spec.illusion && !state.illusionCleared) {
      canShow = true;
      label = state.lifelineUsed ? '锦囊已用完' : '锦囊：遮蔽干扰框（全局仅 1 次，扣 2 分）';
    } else if (spec.memorySec > 0 && state.isVeiled) {
      canShow = true;
      label = state.lifelineUsed ? '锦囊已用完' : '锦囊：偷看目标色 1.5 秒（全局仅 1 次，扣 2 分）';
    }
    dom.lifelineBtn.classList.toggle('is-hidden', !canShow);
    dom.lifelineBtn.textContent = label;
    dom.lifelineBtn.disabled = state.lifelineUsed || state.lifelineUsedThisRound;
  }

  function applyTargetSwatchStyle() {
    var round = currentRound();
    var color = round.color;
    var spec = round.spec;
    var light = CMath.isLightColor(color.hex);

    dom.targetSwatch.style.backgroundColor = color.hex;
    dom.targetSwatch.classList.toggle('is-light', light);
    dom.targetSwatch.classList.toggle('is-dark', !light);

    var showIllusion = spec.illusion && !state.illusionCleared && state.screen === 'play';
    dom.targetWell.classList.toggle('has-illusion', showIllusion);
    dom.targetWell.style.backgroundColor = showIllusion ? (color.trapHex || '#FF7A1A') : '#202024';

    dom.memoryVeil.classList.toggle('is-hidden', !state.isVeiled || state.screen !== 'play');
    var showMem = spec.memorySec > 0 && !state.isVeiled && state.screen === 'play';
    dom.memoryBadge.classList.toggle('is-hidden', !showMem);
    dom.memoryBarTrack.classList.toggle('is-hidden', !showMem);
    if (showMem) {
      dom.memoryBadge.textContent = Math.max(0, state.memoryLeft).toFixed(1) + 's';
      var memPct = state.memoryTotal > 0 ? Math.max(0, (state.memoryLeft / state.memoryTotal) * 100) : 0;
      dom.memoryBarFill.style.width = memPct.toFixed(1) + '%';
    }
  }

  function stopTimer() {
    if (tickRaf) {
      global.cancelAnimationFrame(tickRaf);
      tickRaf = 0;
    }
    if (peekTimeout) {
      global.clearTimeout(peekTimeout);
      peekTimeout = 0;
    }
  }

  function startRoundTimer() {
    stopTimer();
    lastTickAt = 0;
    lastUrgentSec = -1;

    function loop(now) {
      if (state.screen !== 'play') return;
      var dt = lastTickAt ? Math.min(0.05, (now - lastTickAt) / 1000) : 0.016;
      lastTickAt = now;

      state.timeLeft = Math.max(0, state.timeLeft - dt);
      dom.timerText.textContent = state.timeLeft.toFixed(1) + 's';

      var ratio = state.timeLimit > 0 ? Math.max(0, state.timeLeft / state.timeLimit) : 0;
      dom.timerBarFill.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';

      var urgent = state.timeLeft <= 5.0;
      dom.timerText.classList.toggle('is-urgent', urgent);
      dom.timerBarFill.classList.toggle('is-urgent', urgent);
      if (urgent) {
        var secInt = Math.ceil(state.timeLeft);
        if (secInt !== lastUrgentSec && secInt > 0) {
          lastUrgentSec = secInt;
          playTone(760, 0.045, 'sine', 0.045);
          Bridge.vibrate('light');
        }
      }

      var round = currentRound();
      if (round.spec.memorySec > 0 && !state.isVeiled && state.memoryLeft > 0) {
        state.memoryLeft = Math.max(0, state.memoryLeft - dt);
        dom.memoryBadge.textContent = state.memoryLeft.toFixed(1) + 's';
        var memPct = state.memoryTotal > 0 ? Math.max(0, (state.memoryLeft / state.memoryTotal) * 100) : 0;
        dom.memoryBarFill.style.width = memPct.toFixed(1) + '%';
        if (state.memoryLeft <= 0) {
          state.isVeiled = true;
          playTone(290, 0.09, 'triangle', 0.075);
          Bridge.vibrate('light');
          applyTargetSwatchStyle();
          updateLifelineButton();
        }
      }

      if (state.timeLeft <= 0) {
        submitRound(true);
        return;
      }

      tickRaf = global.requestAnimationFrame(loop);
    }

    tickRaf = global.requestAnimationFrame(loop);
  }

  function loadRound(index) {
    state.roundIndex = index;
    var round = currentRound();
    var spec = round.spec;
    var color = round.color;

    var targetRgb = CMath.hexToRgb(color.hex);
    var targetHsv = CMath.rgbToHsv(targetRgb.r, targetRgb.g, targetRgb.b);
    state.hue = (targetHsv.h + 115 + Math.floor(Math.random() * 90)) % 360;
    state.sat = 46;
    state.val = 58;
    state.timeLimit = spec.timeLimit;
    state.timeLeft = spec.timeLimit;
    state.memoryTotal = spec.memorySec;
    state.memoryLeft = spec.memorySec;
    state.isVeiled = false;
    state.illusionCleared = false;
    state.lifelineUsedThisRound = false;

    dom.roundCounter.textContent = state.mode === 'endless'
      ? '无尽第 ' + spec.index + ' 关'
      : '第 ' + spec.index + ' / ' + state.rounds.length + ' 关';
    dom.roundTitle.textContent = spec.title;
    dom.targetName.textContent = color.name;
    dom.targetTag.textContent = color.tag;
    dom.roundRule.textContent = spec.ruleText;
    dom.swatchStage.classList.remove('is-revealed');
    dom.timerBarFill.style.transform = 'scaleX(1)';
    dom.timerBarFill.classList.remove('is-urgent');
    dom.timerText.classList.remove('is-urgent');
    dom.svLoupe.classList.add('is-hidden');

    setScreen('play');
    updateProgressDots();
    applyTargetSwatchStyle();
    updateLifelineButton();

    global.setTimeout(function () {
      renderSvCanvas();
      syncPickerVisuals();
    }, 20);

    startRoundTimer();
  }

  function submitRound(timedOut) {
    if (state.screen !== 'play') return;
    stopTimer();
    dom.svLoupe.classList.add('is-hidden');

    var round = currentRound();
    var guessRgb = getCurrentGuessRgb();
    var guessHex = CMath.rgbToHex(guessRgb.r, guessRgb.g, guessRgb.b);
    var evalRes = CMath.evaluateColorMatch(round.color.hex, guessRgb);

    var isEndless = state.mode === 'endless';
    var passLine = isEndless ? round.spec.passThreshold : 0;
    var failedEndless = isEndless && evalRes.accuracy < passLine;
    var extraMsg = '';

    if (evalRes.accuracy >= 93) {
      state.streak += 1;
      if (state.streak > state.maxStreak) state.maxStreak = state.streak;
    } else {
      state.streak = 0;
    }

    if (isEndless) {
      if (failedEndless) {
        state.endlessLives -= 1;
        extraMsg = '未达 ' + passLine + '%，失去 1 颗心';
      } else {
        state.endlessCleared += 1;
        if (state.streak > 0 && state.streak % 3 === 0 && state.endlessLives < 3) {
          state.endlessLives += 1;
          extraMsg = '3 连中回满 1 颗心';
        } else if (state.streak >= 2) {
          extraMsg = '火热 ' + state.streak + ' 连中';
        } else {
          extraMsg = '过关（及格线 ' + passLine + '%）';
        }
      }
    } else if (state.streak >= 2) {
      extraMsg = '连中 ' + state.streak + ' 关';
    }

    state.records.push({
      spec: round.spec,
      color: round.color,
      guessHex: guessHex,
      timedOut: Boolean(timedOut),
      passed: !failedEndless,
      eval: evalRes
    });

    state.isVeiled = false;
    dom.swatchStage.classList.add('is-revealed');
    setScreen('reveal');
    updateProgressDots();
    applyTargetSwatchStyle();
    syncPickerVisuals();
    playRevealSound(evalRes.tier, failedEndless);
    Bridge.vibrate(failedEndless ? 'heavy' : 'medium');

    dom.revealTier.textContent = failedEndless
      ? '失手扣心（需 ≥' + passLine + '%）'
      : evalRes.tier + ' 级色感' + (timedOut ? '（超时交卷）' : '');
    dom.revealTier.className = 'reveal-tier' +
      (failedEndless || evalRes.tier === 'C' ? ' is-low' : evalRes.tier === 'A' || evalRes.tier === 'B' ? ' is-mid' : '');
    dom.revealDiag.textContent = evalRes.diagnosis;
    dom.revealAcc.textContent = evalRes.accuracy.toFixed(1) + '%';
    dom.revealDe.textContent = 'ΔE ' + evalRes.deltaE.toFixed(1);
    dom.revealNote.textContent = round.color.note;
    dom.revealTargetHex.textContent = round.color.hex;
    dom.revealGuessHex.textContent = guessHex;
    dom.revealExtra.textContent = extraMsg;

    if (isEndless) {
      dom.nextRoundBtn.textContent = state.endlessLives <= 0
        ? '查看极限战绩报告'
        : '继续冲击第 ' + (state.endlessStage + 1) + ' 关';
    } else {
      var isLast = state.roundIndex >= state.rounds.length - 1;
      dom.nextRoundBtn.textContent = isLast ? '查看眼睛身价报告' : '进入第 ' + (state.roundIndex + 2) + ' 关';
    }
  }

  function showFinalResult() {
    stopTimer();
    Bridge.setKeepScreenOn(false);

    var sum = 0;
    var best = 0;
    for (var i = 0; i < state.records.length; i += 1) {
      var acc = state.records[i].eval.accuracy;
      sum += acc;
      if (acc > best) best = acc;
    }
    var rawAvg = state.records.length ? sum / state.records.length : 0;
    var isEndless = state.mode === 'endless';
    var penalty = !isEndless && state.lifelineUsed ? 2.0 : 0;
    var finalScore = Math.max(0, Math.round((rawAvg - penalty) * 10) / 10);

    var valuation = isEndless
      ? Palettes.getEndlessValuation(state.endlessCleared, rawAvg)
      : Palettes.getValuation(finalScore);
    var biasText = Palettes.buildBiasProfile(state.records);
    var today = CMath.getTodayLabel();

    var modeLine = state.mode === 'daily'
      ? '今日同题 PK · ' + today
      : isEndless
        ? '极限无尽 · 连闯 ' + state.endlessCleared + ' 关'
        : '随机刷题模式';

    // Update persistent stats via XHS Storage
    state.savedStats.examsDone += 1;
    if (isEndless) {
      if (state.endlessCleared > state.savedStats.endlessBest) {
        state.savedStats.endlessBest = state.endlessCleared;
      }
    } else {
      if (finalScore > state.savedStats.bestExamScore) {
        state.savedStats.bestExamScore = finalScore;
      }
      if (state.mode === 'daily') {
        if (state.savedStats.dailyDate !== today || finalScore > state.savedStats.dailyBest) {
          state.savedStats.dailyDate = today;
          state.savedStats.dailyBest = finalScore;
        }
      }
    }
    Bridge.saveRecords(state.savedStats);

    var report = {
      mode: state.mode,
      modeLine: modeLine,
      price: valuation.price,
      rank: valuation.rank,
      summary: valuation.summary,
      finalScore: finalScore,
      cleared: state.endlessCleared,
      metric1Label: isEndless ? '成功闯关' : '综合精准度',
      metric1Val: isEndless ? state.endlessCleared + ' 关' : finalScore.toFixed(1) + '%',
      metric2Label: isEndless ? '平均精准度' : '最佳单关',
      metric2Val: isEndless ? rawAvg.toFixed(1) + '%' : best.toFixed(1) + '%',
      metric3Label: isEndless ? '最高连击' : (state.lifelineUsed ? '锦囊消耗' : '最高连击'),
      metric3Val: !isEndless && state.lifelineUsed ? '已用 -2%' : state.maxStreak + ' 连中',
      biasText: biasText,
      records: state.records.slice()
    };

    state.currentReport = report;
    state.posterDataUrl = Poster.renderAppraisalPoster(report);
    dom.posterImg.src = state.posterDataUrl;
    dom.modalShareBtn.classList.toggle('is-hidden', !Bridge.isXhsContainer());

    dom.resultModeLine.textContent = report.modeLine;
    dom.resultPrice.textContent = report.price;
    dom.resultRank.textContent = report.rank;
    dom.resultSummary.textContent = report.summary;
    dom.m1Label.textContent = report.metric1Label;
    dom.m1Val.textContent = report.metric1Val;
    dom.m2Label.textContent = report.metric2Label;
    dom.m2Val.textContent = report.metric2Val;
    dom.m3Label.textContent = report.metric3Label;
    dom.m3Val.textContent = report.metric3Val;
    dom.resultBias.textContent = report.biasText;

    var html = '';
    for (var j = 0; j < state.records.length; j += 1) {
      var rec = state.records[j];
      html +=
        '<div class="strip-row">' +
        '<div class="strip-pair" title="左目标色 / 右你的调色">' +
        '<span class="strip-half" style="background-color:' + rec.color.hex + ';"></span>' +
        '<span class="strip-half" style="background-color:' + rec.guessHex + ';"></span>' +
        '</div>' +
        '<div class="strip-info">' +
        '<div class="strip-name">' + rec.spec.index + '. ' + rec.color.name + '</div>' +
        '<div class="strip-sub">' + rec.spec.title + ' · ' + rec.eval.diagnosis + '</div>' +
        '</div>' +
        '<div class="strip-score tabular">' + rec.eval.accuracy.toFixed(1) + '%</div>' +
        '</div>';
    }
    dom.resultStrips.innerHTML = html;
    setScreen('result');

    // Submit score to XHS Leaderboard for Daily PK (board 1) or Endless (board 2)
    syncResultLeaderboard(report);
  }

  function formatBoardScore(board, score) {
    if (typeof score !== 'number' || !isFinite(score)) return '--';
    return board === 2 ? Math.round(score) + ' 关' : score.toFixed(1) + '%';
  }

  function formatMyRankStatus(myRank, board) {
    if (!myRank || !myRank.status) {
      return { pos: '尚未参与本榜', score: '--' };
    }
    if (myRank.status === 'EXACT') {
      return {
        pos: '第 ' + myRank.rank + ' 名',
        score: formatBoardScore(board, myRank.score)
      };
    }
    if (myRank.status === 'OVER_LIMIT') {
      return { pos: '500+（已上榜）', score: '--' };
    }
    if (myRank.status === 'NO_SCORE') {
      return { pos: '本期暂无成绩', score: '--' };
    }
    return { pos: '尚未参与本榜', score: '--' };
  }

  function hideLeaderboardEntries() {
    state.rankAvailable = false;
    dom.openRankHomeBtn.classList.add('is-hidden');
    dom.resultRankStrip.classList.add('is-hidden');
    dom.rankModal.classList.add('is-hidden');
  }

  async function syncResultLeaderboard(report) {
    var board = report.mode === 'daily' ? 1 : report.mode === 'endless' ? 2 : 0;
    if (!board || !state.rankAvailable) {
      dom.resultRankStrip.classList.add('is-hidden');
      return;
    }

    var score = board === 2 ? report.cleared : report.finalScore;
    var boardTitle = board === 2 ? '极限无尽榜' : '今日同题榜';
    dom.resultRankStrip.setAttribute('data-board', String(board));
    dom.resultRankText.textContent = boardTitle + ' · 正在同步名次…';
    dom.resultRankStrip.classList.remove('is-hidden');

    var submitRes = await Bridge.submitLeaderboardScore(board, score);
    if (!submitRes.ok) {
      if (submitRes.reason === 'unauthorized' || submitRes.reason === 'disabled' || submitRes.reason === 'unsupported') {
        hideLeaderboardEntries();
      } else {
        dom.resultRankText.textContent = boardTitle + ' · 点击查看全网排名';
      }
      return;
    }

    var boardRes = await Bridge.fetchLeaderboard(board, 'day', { force: false });
    if (!boardRes.ok) {
      if (boardRes.reason === 'unauthorized') {
        hideLeaderboardEntries();
      } else {
        dom.resultRankText.textContent = boardTitle + ' · 成绩已记录，点击查看榜单';
      }
      return;
    }

    var myFormatted = formatMyRankStatus(boardRes.myRank, board);
    dom.resultRankText.textContent =
      boardTitle + ' · ' + myFormatted.pos +
      (myFormatted.score !== '--' ? '（' + myFormatted.score + '）' : '');
  }

  function updateRankTabsUI() {
    dom.rankBoard1.classList.toggle('is-selected', state.rankBoard === 1);
    dom.rankBoard1.setAttribute('aria-selected', state.rankBoard === 1 ? 'true' : 'false');
    dom.rankBoard2.classList.toggle('is-selected', state.rankBoard === 2);
    dom.rankBoard2.setAttribute('aria-selected', state.rankBoard === 2 ? 'true' : 'false');

    var pBtns = dom.rankPeriodTabs.querySelectorAll('.period-btn');
    for (var i = 0; i < pBtns.length; i += 1) {
      var active = pBtns[i].getAttribute('data-period') === state.rankPeriod;
      pBtns[i].classList.toggle('is-selected', active);
      pBtns[i].setAttribute('aria-selected', active ? 'true' : 'false');
    }
  }

  function showRankState(message, showRetry) {
    dom.rankList.classList.add('is-hidden');
    dom.rankStateBox.classList.remove('is-hidden');
    dom.rankStateMsg.textContent = message;
    dom.rankRetryBtn.classList.toggle('is-hidden', !showRetry);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function loadLeaderboardView(force) {
    state.rankRequestSeq += 1;
    var reqId = state.rankRequestSeq;
    var board = state.rankBoard;
    var period = state.rankPeriod;

    updateRankTabsUI();
    showRankState('正在加载榜单…', false);

    var res = await Bridge.fetchLeaderboard(board, period, {
      force: Boolean(force),
      onRetry: function (step, total) {
        if (reqId !== state.rankRequestSeq) return;
        showRankState('榜单数据准备中，正在重试（' + step + '/' + total + '）…', false);
      }
    });

    if (reqId !== state.rankRequestSeq) return;

    if (!res.ok) {
      if (res.reason === 'unauthorized' || res.reason === 'disabled' || res.reason === 'unsupported') {
        hideLeaderboardEntries();
        showToast('当前环境暂未开通排行榜');
        return;
      }
      showRankState(res.message || '榜单加载失败，请重试', true);
      return;
    }

    dom.rankPreviewNote.classList.toggle('is-hidden', res.mode !== 'preview');

    var myFormatted = formatMyRankStatus(res.myRank, board);
    dom.rankMyPos.textContent = myFormatted.pos;
    dom.rankMyScore.textContent = myFormatted.score;

    if (!res.list || res.list.length === 0) {
      showRankState('本期暂无人上榜，去打一局拿下榜首！', false);
      return;
    }

    var html = '';
    for (var i = 0; i < res.list.length; i += 1) {
      var item = res.list[i];
      var rankNum = Number(item.rank) || (i + 1);
      var nick = item.nickname ? escapeHtml(item.nickname) : '神秘小红薯';
      var topCls = rankNum === 1 ? ' is-top1' : rankNum === 2 ? ' is-top2' : rankNum === 3 ? ' is-top3' : '';
      html +=
        '<li class="rank-row">' +
        '<span class="rank-num tabular' + topCls + '">' + rankNum + '</span>' +
        '<span class="rank-nick">' + nick + '</span>' +
        '<span class="rank-score tabular">' + formatBoardScore(board, item.score) + '</span>' +
        '</li>';
    }
    dom.rankStateBox.classList.add('is-hidden');
    dom.rankList.innerHTML = html;
    dom.rankList.classList.remove('is-hidden');
  }

  function openRankModal(board, period) {
    if (!state.rankAvailable) return;
    if (board === 1 || board === 2) state.rankBoard = board;
    if (period) state.rankPeriod = period;
    dom.rankModal.classList.remove('is-hidden');
    loadLeaderboardView(false);
  }

  function closeRankModal() {
    dom.rankModal.classList.add('is-hidden');
  }

  function startExam(mode) {
    ensureAudio();
    Bridge.setKeepScreenOn(true);
    Bridge.vibrate('light');

    state.mode = mode || state.mode;
    state.records = [];
    state.lifelineUsed = false;
    state.streak = 0;
    state.maxStreak = 0;

    if (state.mode === 'endless') {
      state.endlessStage = 1;
      state.endlessCleared = 0;
      state.endlessLives = 3;
      state.endlessUsedMap = {};
      state.rounds = [Palettes.buildEndlessRound(1, state.endlessUsedMap)];
      loadRound(0);
    } else {
      state.rounds = Palettes.buildExam(state.mode);
      loadRound(0);
    }
  }

  function updateSvFromPointer(clientX, clientY) {
    var rect = dom.svCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var x = CMath.clamp(clientX - rect.left, 0, rect.width);
    var y = CMath.clamp(clientY - rect.top, 0, rect.height);
    state.sat = (x / rect.width) * 100;
    state.val = 100 - (y / rect.height) * 100;
    syncPickerVisuals();
  }

  function updateHueFromPointer(clientX) {
    var rect = dom.hueTrack.getBoundingClientRect();
    if (!rect.width) return;
    var x = CMath.clamp(clientX - rect.left, 0, rect.width);
    state.hue = (x / rect.width) * 360;
    renderSvCanvas();
    syncPickerVisuals();
  }

  function openPosterModal() {
    if (!state.posterDataUrl) return;
    dom.posterModal.classList.remove('is-hidden');
  }

  function closePosterModal() {
    dom.posterModal.classList.add('is-hidden');
  }

  function bindEvents() {
    dom.swatchFan.addEventListener('click', function () {
      ensureAudio();
      playTone(540, 0.06, 'triangle', 0.05);
      Bridge.vibrate('light');
      shuffleStartFan();
    });

    dom.modeDaily.addEventListener('click', function () {
      state.mode = 'daily';
      updateStartModeCopy();
    });
    dom.modeRandom.addEventListener('click', function () {
      state.mode = 'random';
      updateStartModeCopy();
    });
    dom.modeEndless.addEventListener('click', function () {
      state.mode = 'endless';
      updateStartModeCopy();
    });

    dom.startBtn.addEventListener('click', function () {
      startExam(state.mode);
    });

    dom.muteBtn.addEventListener('click', function () {
      muted = !muted;
      dom.muteBtn.textContent = muted ? '静音' : '音效开';
      dom.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    });

    // 2D SV Canvas drag + floating magnifier loupe
    dom.svCanvas.addEventListener('pointerdown', function (e) {
      if (state.screen !== 'play') return;
      ensureAudio();
      state.draggingSv = true;
      dom.svLoupe.classList.remove('is-hidden');
      if (dom.svCanvas.setPointerCapture) {
        try { dom.svCanvas.setPointerCapture(e.pointerId); } catch (err) {}
      }
      updateSvFromPointer(e.clientX, e.clientY);
    });

    global.addEventListener('pointermove', function (e) {
      if (state.draggingSv) {
        updateSvFromPointer(e.clientX, e.clientY);
      } else if (state.draggingHue) {
        updateHueFromPointer(e.clientX);
      }
    });

    function endDrag() {
      state.draggingSv = false;
      state.draggingHue = false;
      dom.svLoupe.classList.add('is-hidden');
    }
    global.addEventListener('pointerup', endDrag);
    global.addEventListener('pointercancel', endDrag);

    dom.hueTrack.addEventListener('pointerdown', function (e) {
      if (state.screen !== 'play') return;
      ensureAudio();
      state.draggingHue = true;
      updateHueFromPointer(e.clientX);
    });

    dom.hueMinus.addEventListener('click', function () {
      if (state.screen !== 'play') return;
      state.hue = (state.hue - 2 + 360) % 360;
      renderSvCanvas();
      syncPickerVisuals();
      Bridge.vibrate('light');
    });

    dom.huePlus.addEventListener('click', function () {
      if (state.screen !== 'play') return;
      state.hue = (state.hue + 2) % 360;
      renderSvCanvas();
      syncPickerVisuals();
      Bridge.vibrate('light');
    });

    dom.lifelineBtn.addEventListener('click', function () {
      if (state.screen !== 'play' || state.lifelineUsed) return;
      var round = currentRound();
      if (!round) return;
      state.lifelineUsed = true;
      state.lifelineUsedThisRound = true;
      playTone(520, 0.1, 'triangle', 0.08);
      Bridge.vibrate('medium');

      if (round.spec.illusion && !state.illusionCleared) {
        state.illusionCleared = true;
        applyTargetSwatchStyle();
      } else if (round.spec.memorySec > 0 && state.isVeiled) {
        state.isVeiled = false;
        state.memoryTotal = 1.5;
        state.memoryLeft = 1.5;
        applyTargetSwatchStyle();
        peekTimeout = global.setTimeout(function () {
          if (state.screen === 'play') {
            state.isVeiled = true;
            applyTargetSwatchStyle();
          }
        }, 1500);
      }
      updateLifelineButton();
    });

    dom.submitBtn.addEventListener('click', function () {
      submitRound(false);
    });

    dom.nextRoundBtn.addEventListener('click', function () {
      if (state.mode === 'endless') {
        if (state.endlessLives <= 0) {
          showFinalResult();
        } else {
          state.endlessStage += 1;
          var nextEndless = Palettes.buildEndlessRound(state.endlessStage, state.endlessUsedMap);
          state.rounds.push(nextEndless);
          loadRound(state.rounds.length - 1);
        }
      } else if (state.roundIndex >= state.rounds.length - 1) {
        showFinalResult();
      } else {
        loadRound(state.roundIndex + 1);
      }
    });

    dom.previewPosterBtn.addEventListener('click', openPosterModal);
    dom.closePosterBtn.addEventListener('click', closePosterModal);

    dom.openRankHomeBtn.addEventListener('click', function () {
      var targetBoard = state.mode === 'endless' ? 2 : 1;
      openRankModal(targetBoard, 'day');
    });

    dom.resultRankStrip.addEventListener('click', function () {
      var b = Number(dom.resultRankStrip.getAttribute('data-board')) || 1;
      openRankModal(b, 'day');
    });

    dom.closeRankBtn.addEventListener('click', closeRankModal);

    dom.rankBoard1.addEventListener('click', function () {
      if (state.rankBoard === 1) return;
      state.rankBoard = 1;
      loadLeaderboardView(false);
    });

    dom.rankBoard2.addEventListener('click', function () {
      if (state.rankBoard === 2) return;
      state.rankBoard = 2;
      loadLeaderboardView(false);
    });

    dom.rankPeriodTabs.addEventListener('click', function (e) {
      var btn = e.target.closest('.period-btn');
      if (!btn) return;
      var nextP = btn.getAttribute('data-period');
      if (!nextP || nextP === state.rankPeriod) return;
      state.rankPeriod = nextP;
      loadLeaderboardView(false);
    });

    dom.rankRefreshBtn.addEventListener('click', function () {
      var now = Date.now();
      if (now < state.rankRefreshCooldownAt) {
        showToast('刚刷新过，稍等几秒再试');
        return;
      }
      state.rankRefreshCooldownAt = now + 5000;
      loadLeaderboardView(true);
    });

    dom.rankRetryBtn.addEventListener('click', function () {
      loadLeaderboardView(true);
    });

    dom.postNoteBtn.addEventListener('click', async function () {
      if (!state.posterDataUrl || !state.currentReport) return;
      var r = state.currentReport;
      var title = '我的眼睛估价' + r.price + '！测测你的色感';
      var content =
        '在《你的眼睛值几万》' + r.modeLine + '里拿到「' + r.rank + '」（' +
        r.metric1Label + ' ' + r.metric1Val + '）。\n色偏诊断：' + r.biasText +
        '\n不服来测，评论区晒出你的精准度！';
      var res = await Bridge.postNoteWithPoster(state.posterDataUrl, title, content);
      showToast(res.message);
      if (res.showPreview) openPosterModal();
    });

    dom.commentPkBtn.addEventListener('click', async function () {
      if (!state.posterDataUrl || !state.currentReport) return;
      var r = state.currentReport;
      var text = '我测出 ' + r.price + '（' + r.metric1Label + ' ' + r.metric1Val + '，' + r.rank + '），有人能超过我吗？';
      var snap = { mode: r.mode, price: r.price, score: r.finalScore, cleared: r.cleared };
      var res = await Bridge.postCommentPk(state.posterDataUrl, text, snap);
      showToast(res.message);
      if (res.showPreview) openPosterModal();
    });

    async function handleSavePoster() {
      if (!state.posterDataUrl) return;
      var res = await Bridge.savePoster(state.posterDataUrl);
      showToast(res.message);
      if (res.showPreview) openPosterModal();
    }

    dom.savePosterBtn.addEventListener('click', handleSavePoster);
    dom.modalSaveBtn.addEventListener('click', handleSavePoster);

    dom.modalShareBtn.addEventListener('click', async function () {
      if (!state.posterDataUrl) return;
      var res = await Bridge.sharePoster(state.posterDataUrl);
      showToast(res.message);
    });

    dom.retryBtn.addEventListener('click', function () {
      startExam(state.mode === 'daily' ? 'random' : state.mode);
    });

    dom.backHomeBtn.addEventListener('click', function () {
      stopTimer();
      Bridge.setKeepScreenOn(false);
      updateStartModeCopy();
      setScreen('start');
    });

    global.addEventListener('resize', function () {
      var h = global.innerHeight || document.documentElement.clientHeight;
      if (h > 0) {
        document.documentElement.style.setProperty('--app-height', h + 'px');
      }
      if (state.screen === 'play') {
        renderSvCanvas();
        syncPickerVisuals();
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopTimer();
      } else if (state.screen === 'play' && state.timeLeft > 0) {
        startRoundTimer();
      }
    });
  }

  async function boot() {
    var h = global.innerHeight || document.documentElement.clientHeight;
    if (h > 0) {
      document.documentElement.style.setProperty('--app-height', h + 'px');
    }

    dom.screenStart = byId('screen-start');
    dom.screenPlay = byId('screen-play');
    dom.screenResult = byId('screen-result');
    dom.openRankHomeBtn = byId('open-rank-home-btn');
    dom.swatchFan = byId('swatch-fan');
    dom.modeDaily = byId('mode-daily');
    dom.modeRandom = byId('mode-random');
    dom.modeEndless = byId('mode-endless');
    dom.modeHint = byId('mode-hint');
    dom.personalRecord = byId('personal-record');
    dom.ruleK1 = byId('rule-k-1');
    dom.ruleV1 = byId('rule-v-1');
    dom.ruleK2 = byId('rule-k-2');
    dom.ruleV2 = byId('rule-v-2');
    dom.startupStatus = byId('startup-status');
    dom.startBtn = byId('start-btn');

    dom.roundCounter = byId('round-counter');
    dom.roundTitle = byId('round-title');
    dom.streakText = byId('streak-text');
    dom.livesText = byId('lives-text');
    dom.timerText = byId('timer-text');
    dom.timerBarFill = byId('timer-bar-fill');
    dom.muteBtn = byId('mute-btn');
    dom.targetName = byId('target-name');
    dom.progressDots = byId('progress-dots');
    dom.targetTag = byId('target-tag');
    dom.roundRule = byId('round-rule');

    dom.swatchStage = byId('swatch-stage');
    dom.targetWell = byId('target-well');
    dom.targetSwatch = byId('target-swatch');
    dom.memoryBadge = byId('memory-badge');
    dom.memoryBarTrack = byId('memory-bar-track');
    dom.memoryBarFill = byId('memory-bar-fill');
    dom.memoryVeil = byId('memory-veil');
    dom.guessSwatch = byId('guess-swatch');
    dom.guessHex = byId('guess-hex');

    dom.controlsWrap = byId('controls-wrap');
    dom.svCanvas = byId('sv-canvas');
    dom.svReticle = byId('sv-reticle');
    dom.svLoupe = byId('sv-loupe');
    dom.hueTrack = byId('hue-track');
    dom.hueThumb = byId('hue-thumb');
    dom.hueMinus = byId('hue-minus');
    dom.huePlus = byId('hue-plus');
    dom.lifelineBtn = byId('lifeline-btn');
    dom.submitBtn = byId('submit-btn');

    dom.revealWrap = byId('reveal-wrap');
    dom.revealTier = byId('reveal-tier');
    dom.revealDiag = byId('reveal-diag');
    dom.revealAcc = byId('reveal-acc');
    dom.revealDe = byId('reveal-de');
    dom.revealNote = byId('reveal-note');
    dom.revealTargetHex = byId('reveal-target-hex');
    dom.revealGuessHex = byId('reveal-guess-hex');
    dom.revealExtra = byId('reveal-extra');
    dom.nextRoundBtn = byId('next-round-btn');

    dom.resultModeLine = byId('result-mode-line');
    dom.previewPosterBtn = byId('preview-poster-btn');
    dom.resultPrice = byId('result-price');
    dom.resultRank = byId('result-rank');
    dom.resultSummary = byId('result-summary');
    dom.m1Label = byId('m1-label');
    dom.m1Val = byId('m1-val');
    dom.m2Label = byId('m2-label');
    dom.m2Val = byId('m2-val');
    dom.m3Label = byId('m3-label');
    dom.m3Val = byId('m3-val');
    dom.resultBias = byId('result-bias');
    dom.resultRankStrip = byId('result-rank-strip');
    dom.resultRankText = byId('result-rank-text');
    dom.resultStrips = byId('result-strips');
    dom.postNoteBtn = byId('post-note-btn');
    dom.commentPkBtn = byId('comment-pk-btn');
    dom.savePosterBtn = byId('save-poster-btn');
    dom.retryBtn = byId('retry-btn');
    dom.backHomeBtn = byId('back-home-btn');

    dom.posterModal = byId('poster-modal');
    dom.closePosterBtn = byId('close-poster-btn');
    dom.posterImg = byId('poster-img');
    dom.modalSaveBtn = byId('modal-save-btn');
    dom.modalShareBtn = byId('modal-share-btn');
    dom.rankModal = byId('rank-modal');
    dom.rankRefreshBtn = byId('rank-refresh-btn');
    dom.closeRankBtn = byId('close-rank-btn');
    dom.rankPreviewNote = byId('rank-preview-note');
    dom.rankBoard1 = byId('rank-board-1');
    dom.rankBoard2 = byId('rank-board-2');
    dom.rankPeriodTabs = dom.rankModal.querySelector('.rank-period-tabs');
    dom.rankMyPos = byId('rank-my-pos');
    dom.rankMyScore = byId('rank-my-score');
    dom.rankStateBox = byId('rank-state-box');
    dom.rankStateMsg = byId('rank-state-msg');
    dom.rankRetryBtn = byId('rank-retry-btn');
    dom.rankList = byId('rank-list');
    dom.toast = byId('toast');

    if (dom.startupStatus) {
      dom.startupStatus.classList.add('is-hidden');
    }
    dom.startBtn.disabled = false;

    bindEvents();
    updateStartModeCopy();
    setScreen('start');

    await Bridge.applyWindowInsets();
    state.savedStats = await Bridge.loadRecords();
    updatePersonalRecordBanner();

    var rankAvail = await Bridge.getLeaderboardAvailability();
    state.rankAvailable = Boolean(rankAvail && rankAvail.available);
    dom.openRankHomeBtn.classList.toggle('is-hidden', !state.rankAvailable);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}(window));
