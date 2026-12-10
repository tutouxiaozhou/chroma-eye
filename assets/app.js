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
  var lastUrgentSec = -1;
  var toastTimer = 0;

  // PLACEHOLDER: tune these 2–4 second costs after timed playtesting.
  var HINT_COSTS = { lightness: 2, illusion: 3, peek: 4 };
  var MIN_TIME_AFTER_HINT = 2;
  var DAILY_RULES_VERSION = 2;
  var LENSES = {
    lightness: { title: '测光镜片', description: '下一段调色关可免费查看一次明暗方向。' },
    memory: { title: '残像镜片', description: '下一段的记忆关，目标色多展示 1.5 秒。' },
    shield: { title: '护心镜片', description: '下一段第一次失手时，抵消 1 次扣心。' },
    time: { title: '缓时镜片', description: '下一段每关多 2 秒操作时间。' },
    hue: { title: '校色镜片', description: '下一段调色关的起始色相更接近目标。' }
  };

  var state = {
    screen: 'start', // start | play | reveal | lens | result
    mode: 'daily', // daily | random | endless
    rounds: [],
    dailySeed: 0,
    practiceFocus: '',
    lens: '',
    lensOffer: [],
    roundIndex: 0,
    records: [],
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
    roundDeadline: 0,
    memoryDeadline: 0,
    isVeiled: false,
    isObserving: false,
    illusionCleared: false,
    hintsUsed: {},
    hintSeconds: 0,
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
      endlessBest: 0,
      practiceScores: {}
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
    var round = currentRound();
    var inRound = next === 'play' || next === 'reveal';
    var difference = inRound && round.options;
    dom.screenStart.classList.toggle('is-hidden', next !== 'start');
    dom.screenPlay.classList.toggle('is-hidden', !inRound && next !== 'lens');
    dom.screenResult.classList.toggle('is-hidden', next !== 'result');
    dom.controlsWrap.classList.toggle('is-hidden', next !== 'play' || Boolean(difference));
    dom.revealWrap.classList.toggle('is-hidden', next !== 'reveal');
    dom.swatchStage.classList.toggle('is-hidden', !inRound || Boolean(difference));
    dom.differenceBoard.classList.toggle('is-hidden', !difference);
    dom.roundBanner.classList.toggle('is-hidden', !inRound);
    dom.timerRail.classList.toggle('is-hidden', next !== 'play');
    dom.timerDisplay.classList.toggle('is-hidden', next !== 'play');
    dom.lensPanel.classList.toggle('is-hidden', next !== 'lens');
    if (next === 'play' || next === 'lens') dom.screenPlay.scrollTop = 0;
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

    dom.practiceOptions.classList.toggle('is-hidden', m !== 'random');
    if (m === 'daily') {
      dom.modeHint.textContent = CMath.getTodayLabel() + ' · 同题、同起始色、同限时，成绩参与每日榜。';
      dom.ruleK1.textContent = '5 关递进定级';
      dom.ruleV1.textContent = '4 关调色 · 1 关辨色';
      dom.ruleK2.textContent = '用时间换提示';
      dom.ruleV2.textContent = '每项消耗 2–4 秒（暂定）';
      dom.startBtn.textContent = '挑战今日配色';
    } else if (m === 'random') {
      var focus = getPracticeFocus();
      dom.modeHint.textContent = focus ? '本局重点练' + Palettes.SKILLS[focus] + '，每次开局抽新题。'
        : '先做一组混合练习，完成后按成绩推荐弱项。';
      dom.ruleK1.textContent = '5 关专项练习';
      dom.ruleV1.textContent = '可手选练习重点';
      dom.ruleK2.textContent = '用时间换提示';
      dom.ruleV2.textContent = '每项消耗 2–4 秒（暂定）';
      dom.startBtn.textContent = '开始随机练习';
    } else {
      dom.modeHint.textContent = '带 3 颗心冲关，失手换同档题。调色达 91% 或 93% 可获精准荣誉。';
      dom.ruleK1.textContent = '分段加难，封顶后比续航';
      dom.ruleV1.textContent = '每连续通过 3 关回复 1 心';
      dom.ruleK2.textContent = '镜片三选一';
      dom.ruleV2.textContent = '每通过 2 关解锁一次';
      dom.startBtn.textContent = '开始无尽冲关';
    }

    updatePersonalRecordBanner();
  }

  function weakestSkill(scores) {
    return Object.keys(Palettes.SKILLS).reduce(function (weakest, skill) {
      if (typeof scores[skill] !== 'number') return weakest;
      return !weakest || scores[skill] < scores[weakest] ? skill : weakest;
    }, '');
  }

  function getPracticeFocus() {
    var choice = dom.practiceFocus.value;
    return choice === 'auto' ? weakestSkill(state.savedStats.practiceScores) : choice;
  }

  function skillScores(records) {
    var scores = {};
    Object.keys(Palettes.SKILLS).forEach(function (skill) {
      var samples = records.filter(function (rec) { return Palettes.getSkill(rec.spec) === skill; });
      if (samples.length) {
        scores[skill] = samples.reduce(function (sum, rec) { return sum + rec.eval.accuracy; }, 0) / samples.length;
      }
    });
    return scores;
  }

  function updatePersonalRecordBanner() {
    var today = CMath.getTodayLabel();
    var s = state.savedStats;
    var text = '';
    if (state.mode === 'daily' && s.dailyRules === DAILY_RULES_VERSION && s.dailyDate === today && s.dailyBest > 0) {
      text = '今日最高精准度 ' + s.dailyBest.toFixed(1) + '%';
    } else if (state.mode === 'endless' && s.endlessBest > 0) {
      text = '无尽最高纪录 · 累计通过 ' + s.endlessBest + ' 关';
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
      dom.streakText.textContent = (isEndless ? '连过 ' : '连中 ') + state.streak;
      dom.streakText.classList.remove('is-hidden');
    } else {
      dom.streakText.classList.add('is-hidden');
    }
  }

  function hintCost(hint) {
    return hint === 'lightness' && state.lens === 'lightness' ? 0 : HINT_COSTS[hint];
  }

  function updateHints() {
    var spec = currentRound().spec;
    Object.keys(HINT_COSTS).forEach(function (hint) {
      var button = dom.hintButtons[hint];
      var used = state.hintsUsed[hint];
      var cost = hintCost(hint);
      var visible = hint === 'lightness' ||
        (hint === 'illusion' && spec.illusion) ||
        (hint === 'peek' && spec.memorySec > 0);
      button.classList.toggle('is-hidden', !visible);
      button.disabled = state.isObserving || Boolean(used) || (hint === 'peek' && !state.isVeiled) ||
        state.timeLeft < cost + MIN_TIME_AFTER_HINT;
      var label = used ? '已用' : cost ? '−' + cost + ' 秒' : '免费';
      if (button.lastElementChild.textContent !== label) button.lastElementChild.textContent = label;
    });
  }

  function useHint(hint) {
    if (state.screen !== 'play' || state.isObserving || currentRound().options) return;
    var now = global.performance.now();
    updateRoundClock(now);
    var button = dom.hintButtons[hint];
    if (state.screen !== 'play' || button.disabled || button.classList.contains('is-hidden')) return;

    var cost = hintCost(hint);
    state.hintsUsed[hint] = true;
    state.hintSeconds += cost;
    state.roundDeadline -= cost * 1000;
    var message;
    if (hint === 'illusion') {
      state.illusionCleared = true;
      message = '已去除干扰外框';
    } else if (hint === 'peek') {
      state.isVeiled = false;
      state.memoryTotal = 1.5;
      state.memoryLeft = 1.5;
      state.memoryDeadline = now + 1500;
      message = '目标色重新展示 1.5 秒';
    } else {
      var dL = CMath.evaluateColorMatch(currentRound().color.hex, getCurrentGuessRgb()).bias.dL;
      message = Math.abs(dL) < 1 ? '刚才的明暗接近目标'
        : dL > 0 ? '刚才偏亮，可以调暗一点' : '刚才偏暗，可以调亮一点';
    }

    dom.hintFeedback.textContent = message + (cost ? ' · 已用 ' + cost + ' 秒' : ' · 镜片生效');
    dom.hintFeedback.classList.remove('is-hidden');
    applyTargetSwatchStyle();
    updateRoundClock(now);
    playTone(520, 0.1, 'triangle', 0.08);
    Bridge.vibrate('medium');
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
    var showMem = spec.memorySec > 0 && !state.isVeiled && !state.isObserving && state.screen === 'play';
    dom.memoryBadge.classList.toggle('is-hidden', !showMem);
    dom.memoryBarTrack.classList.toggle('is-hidden', !showMem);
    if (showMem) {
      dom.memoryBadge.textContent = Math.max(0, state.memoryLeft).toFixed(1) + 's';
      var memPct = state.memoryTotal > 0 ? Math.max(0, (state.memoryLeft / state.memoryTotal) * 100) : 0;
      dom.memoryBarFill.style.width = memPct.toFixed(1) + '%';
    }
  }

  function stopTimer() {
    if (tickRaf) global.cancelAnimationFrame(tickRaf);
    tickRaf = 0;
  }

  function updateRoundPhase() {
    var spec = currentRound().spec;
    var splitMemory = state.mode === 'endless' && spec.memorySec > 0;
    dom.timerPhase.classList.toggle('is-hidden', !splitMemory);
    dom.timerPhase.textContent = state.isObserving ? '观察' : '调色';
    dom.timerDisplay.classList.toggle('is-observing', state.isObserving);
    dom.timerBarFill.classList.toggle('is-observing', state.isObserving);
    dom.controlsWrap.toggleAttribute('inert', state.isObserving);
    dom.submitBtn.disabled = state.isObserving;

    if (state.isObserving) {
      dom.roundRule.textContent = '先记住目标色，盖牌后有 ' + state.timeLimit + ' 秒调色。';
    } else {
      dom.roundRule.textContent = spec.ruleText;
    }
  }

  function updateRoundClock(now) {
    state.timeLeft = Math.max(0, (state.roundDeadline - now) / 1000);

    if (state.memoryDeadline && !state.isVeiled) {
      state.memoryLeft = Math.max(0, (state.memoryDeadline - now) / 1000);
      if (state.memoryLeft <= 0) {
        state.isVeiled = true;
        if (state.isObserving) {
          state.isObserving = false;
          updateRoundPhase();
        }
        applyTargetSwatchStyle();
        if (state.timeLeft > 0) {
          playTone(290, 0.09, 'triangle', 0.075);
          Bridge.vibrate('light');
        }
      } else if (!state.isObserving) {
        dom.memoryBadge.textContent = state.memoryLeft.toFixed(1) + 's';
        dom.memoryBarFill.style.width = (state.memoryLeft / state.memoryTotal * 100).toFixed(1) + '%';
      }
    }

    var remaining = state.isObserving ? state.memoryLeft : state.timeLeft;
    var limit = state.isObserving ? state.memoryTotal : state.timeLimit;
    dom.timerText.textContent = remaining.toFixed(1) + 's';
    dom.timerBarFill.style.transform = 'scaleX(' + (remaining / limit).toFixed(4) + ')';

    var urgent = !state.isObserving && state.timeLeft <= 5;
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

    if (state.timeLeft <= 0) submitRound(true);
    else if (!state.isObserving && !currentRound().options) updateHints();
  }

  function startRoundTimer() {
    stopTimer();
    lastUrgentSec = -1;
    var now = global.performance.now();
    state.memoryDeadline = state.memoryTotal ? now + state.memoryTotal * 1000 : 0;
    var operationStart = state.isObserving ? state.memoryDeadline : now;
    state.roundDeadline = operationStart + state.timeLimit * 1000;
    updateRoundClock(now);

    function loop(frameTime) {
      if (state.screen !== 'play') return;
      updateRoundClock(Math.max(now, frameTime));
      if (state.screen === 'play') tickRaf = global.requestAnimationFrame(loop);
    }

    tickRaf = global.requestAnimationFrame(loop);
  }

  function renderDifferenceBoard(round) {
    dom.differenceBoard.replaceChildren();
    round.options.forEach(function (hex, index) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'difference-card';
      card.setAttribute('data-choice', String(index));
      var fill = document.createElement('span');
      fill.className = 'difference-fill';
      fill.style.backgroundColor = hex;
      var label = document.createElement('span');
      label.textContent = '色卡 ' + (index + 1);
      card.append(fill, label);
      dom.differenceBoard.appendChild(card);
    });
  }

  function loadRound(index) {
    state.roundIndex = index;
    var round = currentRound();
    var spec = round.spec;
    var color = round.color;

    state.hue = round.initialHue || 0;
    if (state.lens === 'hue' && !round.options) {
      state.hue = (state.hue - 90 + 360) % 360;
    }
    state.sat = 46;
    state.val = 58;
    state.timeLimit = spec.timeLimit + (state.lens === 'time' ? 2 : 0);
    state.timeLeft = state.timeLimit;
    state.memoryTotal = spec.memorySec || 0;
    if (state.memoryTotal && state.lens === 'memory') state.memoryTotal += 1.5;
    state.memoryLeft = state.memoryTotal;
    state.isObserving = state.mode === 'endless' && state.memoryTotal > 0;
    state.isVeiled = false;
    state.illusionCleared = false;
    state.hintsUsed = {};
    state.draggingSv = false;
    state.draggingHue = false;
    dom.hintFeedback.textContent = '';
    dom.hintFeedback.classList.add('is-hidden');

    dom.roundCounter.textContent = state.mode === 'endless'
      ? '无尽第 ' + spec.index + ' 关'
      : '第 ' + spec.index + ' / ' + state.rounds.length + ' 关';
    dom.roundTitle.textContent = spec.title;
    dom.targetName.textContent = round.options ? '哪一块颜色不同？' : color.name;
    dom.targetTag.textContent = state.lens ? LENSES[state.lens].title : color.tag;
    updateRoundPhase();
    dom.swatchStage.classList.remove('is-revealed');
    dom.timerBarFill.style.transform = 'scaleX(1)';
    dom.timerBarFill.classList.remove('is-urgent');
    dom.timerText.classList.remove('is-urgent');
    dom.svLoupe.classList.add('is-hidden');

    setScreen('play');
    updateProgressDots();
    if (round.options) {
      renderDifferenceBoard(round);
    } else {
      updateHints();
      applyTargetSwatchStyle();
      renderSvCanvas();
      syncPickerVisuals();
    }

    startRoundTimer();
  }

  function endlessPrecisionTitle(accuracy) {
    if (accuracy >= 93) return '精准大师';
    if (accuracy >= 91) return '高精准';
    return '';
  }

  function submitRound(timedOut, choice) {
    if (state.screen !== 'play' || state.isObserving) return;
    timedOut = timedOut || global.performance.now() >= state.roundDeadline;
    if (timedOut) choice = undefined;
    stopTimer();
    state.draggingSv = false;
    state.draggingHue = false;
    dom.svLoupe.classList.add('is-hidden');

    var round = currentRound();
    var guessHex;
    var evalRes;
    if (round.options) {
      var correct = choice === round.answer;
      guessHex = round.options[choice] || null;
      evalRes = {
        accuracy: correct ? 100 : 0,
        tier: correct ? 'SSS' : 'C',
        diagnosis: (timedOut ? '超时未选' : correct ? '找对了' : '选错了') + ' · 不同的是色卡 ' + (round.answer + 1)
      };
    } else {
      var guessRgb = getCurrentGuessRgb();
      guessHex = CMath.rgbToHex(guessRgb.r, guessRgb.g, guessRgb.b);
      evalRes = CMath.evaluateColorMatch(round.color.hex, guessRgb);
    }

    var isEndless = state.mode === 'endless';
    var passLine = isEndless ? round.spec.passThreshold : 0;
    var failedEndless = isEndless && evalRes.accuracy < passLine;
    var extraMsg = '';
    var shielded = failedEndless && state.lens === 'shield';

    var continuesStreak = isEndless ? !failedEndless : evalRes.accuracy >= 93;
    if (continuesStreak) {
      state.streak += 1;
      if (state.streak > state.maxStreak) state.maxStreak = state.streak;
    } else {
      state.streak = 0;
    }

    if (isEndless) {
      if (failedEndless) {
        if (shielded) {
          state.lens = '';
          extraMsg = '护心镜片抵消了这次扣心';
          dom.targetTag.textContent = '护心镜片已用';
        } else {
          state.endlessLives -= 1;
          extraMsg = round.options ? '辨色失手，失去 1 颗心' : '未达 ' + passLine + '%，失去 1 颗心';
        }
      } else {
        state.endlessCleared += 1;
        if (state.streak > 0 && state.streak % 3 === 0 && state.endlessLives < 3) {
          state.endlessLives += 1;
          extraMsg = '连续通过 3 关，回复 1 心';
        } else if (state.streak >= 2) {
          extraMsg = '连续通过 ' + state.streak + ' 关';
        } else {
          extraMsg = round.options ? '辨色过关' : '过关（及格线 ' + passLine + '%）';
        }
      }
    } else if (state.streak >= 2) {
      extraMsg = '连中 ' + state.streak + ' 关';
    }

    state.records.push({
      spec: round.spec,
      color: round.color,
      guessHex: guessHex,
      options: round.options,
      timedOut: Boolean(timedOut),
      passed: !failedEndless,
      eval: evalRes
    });

    state.isVeiled = false;
    dom.swatchStage.classList.add('is-revealed');
    setScreen('reveal');
    updateProgressDots();
    if (round.options) {
      Array.prototype.forEach.call(dom.differenceBoard.children, function (card, i) {
        card.disabled = true;
        if (i === round.answer) {
          card.classList.add('is-answer');
          card.lastElementChild.textContent += ' · 正解';
        } else if (i === choice) {
          card.classList.add('is-wrong');
          card.lastElementChild.textContent += ' · 你的选择';
        }
      });
    } else {
      applyTargetSwatchStyle();
      syncPickerVisuals();
    }
    playRevealSound(evalRes.tier, failedEndless && !shielded);
    Bridge.vibrate(failedEndless && !shielded ? 'heavy' : 'medium');

    var passedTitle = isEndless ? endlessPrecisionTitle(evalRes.accuracy) || '已过关' : evalRes.tier + ' 级色感';
    dom.revealTier.textContent = round.options
      ? (timedOut ? '辨色超时' : correct ? '辨色正确' : '辨色失手')
      : failedEndless
        ? (shielded ? '失手 · 镜片护心' : '失手扣心（需 ≥' + passLine + '%）')
        : passedTitle + (timedOut ? '（超时交卷）' : '');
    dom.revealTier.className = 'reveal-tier' +
      (failedEndless || (!isEndless && evalRes.tier === 'C') ? ' is-low'
        : !isEndless && (evalRes.tier === 'A' || evalRes.tier === 'B') ? ' is-mid' : '');
    dom.revealDiag.textContent = evalRes.diagnosis;
    dom.revealAcc.textContent = round.options ? (correct ? '1 / 1' : '0 / 1') : evalRes.accuracy.toFixed(1) + '%';
    dom.revealDe.textContent = round.options ? '' : '色差 ' + evalRes.deltaE.toFixed(1);
    dom.revealNote.textContent = round.options ? '' : round.color.note;
    dom.revealTargetLabel.textContent = round.options ? '异色' : '目标';
    dom.revealTargetHex.textContent = round.color.hex;
    dom.revealGuessHex.textContent = guessHex || '未选';
    dom.revealExtra.textContent = extraMsg;

    if (isEndless) {
      if (state.endlessLives <= 0) {
        dom.nextRoundBtn.textContent = '查看极限战绩报告';
      } else if (failedEndless) {
        dom.nextRoundBtn.textContent = '换一道同档题';
      } else if (Palettes.isSegmentEnd(state.endlessCleared)) {
        dom.nextRoundBtn.textContent = '为下一段选镜片';
      } else {
        dom.nextRoundBtn.textContent = '继续冲击第 ' + (state.endlessCleared + 1) + ' 关';
      }
    } else {
      var isLast = state.roundIndex >= state.rounds.length - 1;
      dom.nextRoundBtn.textContent = isLast ? '查看眼睛身价报告' : '进入第 ' + (state.roundIndex + 2) + ' 关';
    }
  }

  function loadNextEndlessAttempt() {
    var stage = state.endlessCleared + 1;
    state.rounds.push(Palettes.buildEndlessRound(stage, state.endlessUsedMap, currentRound()));
    loadRound(state.rounds.length - 1);
  }

  function showLensChoice() {
    var candidates = ['lightness', 'shield', 'time', 'hue'];
    var cleared = state.endlessCleared;
    if (cleared >= 6) candidates.push('memory');
    for (var i = candidates.length - 1; i > 0; i -= 1) {
      var swap = Math.floor(Math.random() * (i + 1));
      var lens = candidates[i];
      candidates[i] = candidates[swap];
      candidates[swap] = lens;
    }
    state.lensOffer = candidates.slice(0, 3);
    dom.roundCounter.textContent = '累计通过 ' + cleared + ' 关';
    dom.roundTitle.textContent = '段间休息';
    var segmentStart = cleared - 1;
    var recent = state.records.filter(function (record) { return record.spec.index >= segmentStart; });
    var scores = skillScores(recent);
    var weakest = weakestSkill(scores);
    var skillLabel = Palettes.SKILLS[weakest];
    var skillScore = Palettes.formatSkillScore(weakest, scores[weakest], recent);
    var recap = Object.keys(scores).length > 1
      ? '上一段得分最低的是' + skillLabel + '（' + skillScore + '）。'
      : '上一段' + skillLabel + '得分 ' + skillScore + '。';
    dom.lensContext.textContent = '下一段为第 ' + (cleared + 1) + '–' + (cleared + 2) + ' 关。' + recap;
    dom.lensOptions.replaceChildren();
    state.lensOffer.forEach(function (id) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'lens-option';
      button.setAttribute('data-lens', id);
      var title = document.createElement('strong');
      title.textContent = LENSES[id].title;
      var description = document.createElement('span');
      description.textContent = LENSES[id].description;
      button.append(title, description);
      dom.lensOptions.appendChild(button);
    });
    setScreen('lens');
    dom.lensTitle.focus();
  }

  function showFinalResult() {
    stopTimer();
    Bridge.setKeepScreenOn(false);

    var isEndless = state.mode === 'endless';
    var scores = skillScores(state.records);
    var tuning = state.records.filter(function (rec) { return !rec.options; });
    var tuningAvg = tuning.reduce(function (sum, rec) { return sum + rec.eval.accuracy; }, 0) / tuning.length;
    var best = tuning.reduce(function (max, rec) { return Math.max(max, rec.eval.accuracy); }, 0);
    // A single right-or-wrong question contributes 10% of the five-round score.
    var finalScore = Math.round((isEndless ? tuningAvg : tuningAvg * 0.9 + scores.difference * 0.1) * 10) / 10;

    var valuation = isEndless
      ? Palettes.getEndlessValuation(state.endlessCleared)
      : Palettes.getValuation(finalScore);
    var precisionTitle = isEndless ? endlessPrecisionTitle(best) : '';
    var biasText = Palettes.buildBiasProfile(state.records);
    var today = CMath.getTodayLabel(state.dailySeed);

    var modeLine = state.mode === 'daily'
      ? '今日同题 PK · ' + today
      : isEndless
        ? '极限无尽 · 累计通过 ' + state.endlessCleared + ' 关'
        : '随机练习' + (state.practiceFocus ? ' · ' + Palettes.SKILLS[state.practiceFocus] : '');

    // Update persistent stats via XHS Storage
    state.savedStats.examsDone += 1;
    if (isEndless) {
      if (state.endlessCleared > state.savedStats.endlessBest) {
        state.savedStats.endlessBest = state.endlessCleared;
      }
    } else {
      state.savedStats.practiceScores = scores;
      if (state.mode === 'daily' && finalScore > state.savedStats.bestExamScore) {
        state.savedStats.bestExamScore = finalScore;
      }
      if (state.mode === 'daily') {
        if (state.savedStats.dailyDate !== today || state.savedStats.dailyRules !== DAILY_RULES_VERSION || finalScore > state.savedStats.dailyBest) {
          state.savedStats.dailyRules = DAILY_RULES_VERSION;
          state.savedStats.dailyDate = today;
          state.savedStats.dailyBest = finalScore;
        }
      }
    }
    Bridge.saveRecords(state.savedStats);

    var report = {
      mode: state.mode,
      modeLine: modeLine,
      dailySeed: state.dailySeed,
      skillScores: scores,
      price: valuation.price,
      rank: valuation.rank,
      summary: precisionTitle
        ? '本局最高调色精准度 ' + best.toFixed(1) + '%，获得「' + precisionTitle + '」。'
        : valuation.summary,
      finalScore: finalScore,
      cleared: isEndless ? state.endlessCleared : 0,
      metric1Label: isEndless ? '累计通过' : '综合精准度',
      metric1Val: isEndless ? state.endlessCleared + ' 关' : finalScore.toFixed(1) + '%',
      metric2Label: isEndless ? '平均调色精准度' : '最佳调色',
      metric2Val: isEndless ? tuningAvg.toFixed(1) + '%' : best.toFixed(1) + '%',
      metric3Label: state.hintSeconds ? '锦囊耗时' : isEndless ? '最长连过' : '最高连击',
      metric3Val: state.hintSeconds ? state.hintSeconds + ' 秒' :
        state.maxStreak + (isEndless ? ' 关' : ' 连中'),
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

    dom.scoreFormula.classList.toggle('is-hidden', isEndless);
    dom.resultSkills.replaceChildren();
    Object.keys(Palettes.SKILLS).forEach(function (skill) {
      var group = document.createElement('div');
      var label = document.createElement('dt');
      var value = document.createElement('dd');
      label.textContent = Palettes.SKILLS[skill];
      value.textContent = Palettes.formatSkillScore(skill, scores[skill], state.records);
      var pct = Math.max(0, Math.min(100, Number(scores[skill]) || 0));
      var bar = document.createElement('span');
      bar.className = 'skill-bar';
      bar.innerHTML = '<i style="width:' + pct + '%"></i>';
      group.append(label, value, bar);
      dom.resultSkills.appendChild(group);
    });
    var weak = weakestSkill(scores);
    dom.practiceWeakBtn.classList.toggle('is-hidden', !weak);
    dom.practiceWeakBtn.textContent = weak ? '练习' + Palettes.SKILLS[weak] : '';

    var html = '';
    for (var j = 0; j < state.records.length; j += 1) {
      var rec = state.records[j];
      var detail = rec.options ? rec.eval.diagnosis : rec.spec.title + ' · ' + rec.eval.diagnosis;
      if (isEndless && !rec.options) detail = (rec.passed ? '通过' : '失手') + ' · ' + detail;
      var score = rec.options ? (rec.eval.accuracy === 100 ? '正确' : rec.timedOut ? '超时' : '选错') : rec.eval.accuracy.toFixed(1) + '%';
      var pairTitle = rec.options ? '左异色 / 右所选' : '左目标色 / 右你的调色';
      html +=
        '<div class="strip-row">' +
        '<div class="strip-pair" title="' + pairTitle + '">' +
        '<span class="strip-half" style="background-color:' + rec.color.hex + ';"></span>' +
        '<span class="strip-half" style="background-color:' + (rec.guessHex || 'transparent') + ';"></span>' +
        '</div>' +
        '<div class="strip-info">' +
        '<div class="strip-name">' + rec.spec.index + '. ' + rec.color.name + '</div>' +
        '<div class="strip-sub">' + detail + '</div>' +
        '</div>' +
        '<div class="strip-score tabular">' + score + '</div>' +
        '</div>';
    }
    dom.resultStrips.innerHTML = html;
    var stamp = byId('result-stamp');
    if (stamp) stamp.textContent = String(report.rank).split(' ')[0];
    var cb = byId('result-colorbar');
    if (cb) cb.innerHTML = state.records.slice(0, 5).map(function (r) {
      return '<span style="background-color:' + r.color.hex + '"></span>';
    }).join('');
    setScreen('result');
    dom.screenResult.scrollTop = 0;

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

    if (report.mode === 'daily' && report.dailySeed !== CMath.getTodaySeed()) {
      dom.resultRankStrip.classList.add('is-hidden');
      showToast('本卷已跨日，成绩已保存');
      return;
    }

    var score = board === 2 ? report.cleared : report.finalScore;
    var boardTitle = board === 2 ? '极限无尽榜' : '今日同题榜';
    dom.resultRankStrip.setAttribute('data-board', String(board));
    dom.resultRankText.textContent = boardTitle + ' · 正在同步名次…';
    dom.resultRankStrip.classList.remove('is-hidden');

    var submitRes = await Bridge.submitLeaderboardScore(board, score, report.dailySeed);
    if (state.currentReport !== report || state.screen !== 'result') return;
    if (!submitRes.ok) {
      if (submitRes.reason === 'expired_daily') {
        dom.resultRankStrip.classList.add('is-hidden');
        showToast('本卷已跨日，成绩已保存');
      } else if (submitRes.reason === 'unauthorized' || submitRes.reason === 'disabled' || submitRes.reason === 'unsupported') {
        hideLeaderboardEntries();
      } else {
        dom.resultRankText.textContent = boardTitle + ' · 点击查看全网排名';
      }
      return;
    }

    var boardRes = await Bridge.fetchLeaderboard(board, 'day', { force: false });
    if (state.currentReport !== report || state.screen !== 'result') return;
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

    dom.rankPeriodTabs.classList.toggle('is-hidden', state.rankBoard === 1);
    dom.rankEndlessRule.classList.toggle('is-hidden', state.rankBoard !== 2);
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
    if (period || state.rankBoard === 1) state.rankPeriod = state.rankBoard === 1 ? 'day' : period;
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
    state.currentReport = null;
    state.dailySeed = state.mode === 'daily' ? CMath.getTodaySeed() : 0;
    state.practiceFocus = state.mode === 'random' ? getPracticeFocus() : '';
    state.hintSeconds = 0;
    state.lens = '';
    state.lensOffer = [];
    state.streak = 0;
    state.maxStreak = 0;

    if (state.mode === 'endless') {
      state.endlessCleared = 0;
      state.endlessLives = 3;
      state.endlessUsedMap = {};
      state.rounds = [Palettes.buildEndlessRound(1, state.endlessUsedMap)];
      loadRound(0);
    } else {
      state.rounds = Palettes.buildExam(
        state.mode, state.dailySeed, state.practiceFocus, state.savedStats.practiceScores.difference
      );
      loadRound(0);
    }
  }

  function updateSvFromPointer(clientX, clientY) {
    if (state.screen !== 'play' || state.isObserving || global.performance.now() >= state.roundDeadline) return;
    var rect = dom.svCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var x = CMath.clamp(clientX - rect.left, 0, rect.width);
    var y = CMath.clamp(clientY - rect.top, 0, rect.height);
    state.sat = (x / rect.width) * 100;
    state.val = 100 - (y / rect.height) * 100;
    syncPickerVisuals();
  }

  function updateHueFromPointer(clientX) {
    if (state.screen !== 'play' || state.isObserving || global.performance.now() >= state.roundDeadline) return;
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

    dom.practiceFocus.addEventListener('change', updateStartModeCopy);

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
      if (state.screen !== 'play' || state.isObserving) return;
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
      if (state.screen !== 'play' || state.isObserving) return;
      ensureAudio();
      state.draggingHue = true;
      updateHueFromPointer(e.clientX);
    });

    dom.hueMinus.addEventListener('click', function () {
      if (state.screen !== 'play' || state.isObserving || global.performance.now() >= state.roundDeadline) return;
      state.hue = (state.hue - 2 + 360) % 360;
      renderSvCanvas();
      syncPickerVisuals();
      Bridge.vibrate('light');
    });

    dom.huePlus.addEventListener('click', function () {
      if (state.screen !== 'play' || state.isObserving || global.performance.now() >= state.roundDeadline) return;
      state.hue = (state.hue + 2) % 360;
      renderSvCanvas();
      syncPickerVisuals();
      Bridge.vibrate('light');
    });

    dom.hintActions.addEventListener('click', function (e) {
      var button = e.target.closest('[data-hint]');
      if (button) useHint(button.getAttribute('data-hint'));
    });

    dom.differenceBoard.addEventListener('click', function (e) {
      var card = e.target.closest('[data-choice]');
      if (card && state.screen === 'play' && currentRound().options) {
        submitRound(false, Number(card.getAttribute('data-choice')));
      }
    });

    dom.lensOptions.addEventListener('click', function (e) {
      var button = e.target.closest('[data-lens]');
      if (!button || state.screen !== 'lens' || state.mode !== 'endless') return;
      var lens = button.getAttribute('data-lens');
      if (state.lensOffer.indexOf(lens) < 0) return;
      state.lens = lens;
      state.lensOffer = [];
      loadNextEndlessAttempt();
    });

    dom.submitBtn.addEventListener('click', function () {
      submitRound(false);
    });

    dom.nextRoundBtn.addEventListener('click', function () {
      if (state.screen !== 'reveal') return;
      if (state.mode === 'endless') {
        if (state.endlessLives <= 0) {
          showFinalResult();
        } else if (state.records[state.roundIndex].passed && Palettes.isSegmentEnd(state.endlessCleared)) {
          showLensChoice();
        } else {
          loadNextEndlessAttempt();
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
      state.rankPeriod = 'day';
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
        (r.mode === 'endless' ? '\n来试试你能累计通过多少关！' : '\n不服来测，评论区晒出你的精准度！');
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
      startExam(state.mode);
    });

    dom.practiceWeakBtn.addEventListener('click', function () {
      if (!state.currentReport) return;
      dom.practiceFocus.value = weakestSkill(state.currentReport.skillScores) || 'auto';
      startExam('random');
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
      if (state.screen === 'play' && !currentRound().options) {
        renderSvCanvas();
        syncPickerVisuals();
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && state.screen === 'play') updateRoundClock(global.performance.now());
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
    dom.practiceOptions = byId('practice-options');
    dom.practiceFocus = byId('practice-focus');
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
    dom.timerRail = byId('timer-bar-fill').parentElement;
    dom.roundBanner = byId('round-rule').parentElement;
    dom.timerDisplay = byId('timer-display');
    dom.timerPhase = byId('timer-phase');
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
    dom.hintActions = byId('hint-actions');
    dom.hintButtons = {
      lightness: byId('hint-lightness'),
      illusion: byId('hint-illusion'),
      peek: byId('hint-peek')
    };
    dom.hintFeedback = byId('hint-feedback');
    dom.differenceBoard = byId('difference-board');
    dom.lensPanel = byId('lens-panel');
    dom.lensTitle = byId('lens-title');
    dom.lensContext = byId('lens-context');
    dom.lensOptions = byId('lens-options');
    dom.submitBtn = byId('submit-btn');

    dom.revealWrap = byId('reveal-wrap');
    dom.revealTier = byId('reveal-tier');
    dom.revealDiag = byId('reveal-diag');
    dom.revealAcc = byId('reveal-acc');
    dom.revealDe = byId('reveal-de');
    dom.revealNote = byId('reveal-note');
    dom.revealTargetLabel = byId('reveal-target-label');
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
    dom.resultSkills = byId('result-skills');
    dom.scoreFormula = byId('score-formula');
    dom.practiceWeakBtn = byId('practice-weak-btn');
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
    dom.rankEndlessRule = byId('rank-endless-rule');
    dom.rankPeriodTabs = dom.rankModal.querySelector('.rank-period-tabs');
    dom.rankMyPos = byId('rank-my-pos');
    dom.rankMyScore = byId('rank-my-score');
    dom.rankStateBox = byId('rank-state-box');
    dom.rankStateMsg = byId('rank-state-msg');
    dom.rankRetryBtn = byId('rank-retry-btn');
    dom.rankList = byId('rank-list');
    dom.toast = byId('toast');

    bindEvents();
    updateStartModeCopy();
    setScreen('start');

    await Bridge.applyWindowInsets();
    state.savedStats = await Bridge.loadRecords();
    updateStartModeCopy();
    dom.startupStatus.classList.add('is-hidden');
    dom.startBtn.disabled = false;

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
