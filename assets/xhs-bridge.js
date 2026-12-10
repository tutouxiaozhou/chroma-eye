(function (global) {
  'use strict';

  var Chroma = global.ChromaGame || {};

  var STORAGE_KEY = 'chroma_eye_records_v1';
  var RANK_MIN_VERSION = 9510;
  var RANK_CACHE_TTL_MS = 45000;
  var cachedBuildVersion = null;
  var lastVibrateAt = 0;
  var rankDisabled = false;
  var rankCache = {};
  var previewBoards = {
    1: [
      { nickname: '潘通在逃色卡师', score: 97.4 },
      { nickname: '莫兰迪控本控', score: 95.8 },
      { nickname: '口红试色狂魔', score: 93.2 },
      { nickname: '熬夜修图选手', score: 89.6 },
      { nickname: '肉眼校色实习生', score: 84.1 }
    ],
    2: [
      { nickname: '无尽魔鬼终结者', score: 14 },
      { nickname: '人肉吸管工具', score: 11 },
      { nickname: '三原色战神', score: 8 },
      { nickname: '夜班美工', score: 6 },
      { nickname: '摸鱼调色人', score: 4 }
    ]
  };
  var previewMyScores = { 1: null, 2: null };
  var previewDailySeed = 0;

  function getMiniTool() {
    return global.xhs && global.xhs.miniTool ? global.xhs.miniTool : null;
  }

  function getClientVersion(buildVersion) {
    return Math.floor((Number(buildVersion) || 0) / 1000);
  }

  function isClientVersionAtLeast(buildVersion, minVersion) {
    return getClientVersion(buildVersion) >= minVersion;
  }

  function readBuildVersion(launchOptions) {
    var env = launchOptions && launchOptions.miniToolEnv;
    return Number(env && env.buildVersion) || 0;
  }

  async function getBuildVersion() {
    if (cachedBuildVersion !== null) return cachedBuildVersion;
    var syncVal = readBuildVersion(global.xhs && global.xhs.launchOptions);
    if (syncVal) {
      cachedBuildVersion = syncVal;
      return syncVal;
    }
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.getLaunchOptions !== 'function') {
      cachedBuildVersion = 0;
      return 0;
    }
    try {
      var opts = await miniTool.getLaunchOptions();
      cachedBuildVersion = readBuildVersion(opts);
      return cachedBuildVersion;
    } catch (err) {
      cachedBuildVersion = 0;
      return 0;
    }
  }

  async function applyWindowInsets() {
    var root = document.documentElement;
    var miniTool = getMiniTool();
    var buildVersion = await getBuildVersion();

    if (
      miniTool &&
      typeof miniTool.getWindowInfo === 'function' &&
      isClientVersionAtLeast(buildVersion, 9490)
    ) {
      try {
        var info = await miniTool.getWindowInfo();
        if (info && info.safeArea && typeof info.safeArea.top === 'number') {
          var topInset = info.safeArea.top;
          if (
            info.menuButtons &&
            info.menuButtons.capsule &&
            typeof info.menuButtons.capsule.bottom === 'number' &&
            info.menuButtons.capsule.bottom > topInset
          ) {
            topInset = info.menuButtons.capsule.bottom + 6;
          }
          root.style.setProperty('--xhs-top-inset', Math.round(topInset) + 'px');
        }
        if (info && typeof info.windowHeight === 'number' && info.windowHeight > 0) {
          root.style.setProperty('--app-height', Math.round(info.windowHeight) + 'px');
        }
      } catch (err) {
        // Fallback to CSS safe-area variables
      }
    }
  }

  async function vibrate(strength) {
    var now = Date.now();
    if (now - lastVibrateAt < 55) return;
    lastVibrateAt = now;

    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.vibrateShort !== 'function') return;
    var buildVersion = await getBuildVersion();
    if (!isClientVersionAtLeast(buildVersion, 9500)) return;

    var type = strength === 'heavy' || strength === 'medium' ? strength : 'light';
    try {
      await miniTool.vibrateShort({ type: type });
    } catch (err) {
      // Optional feedback
    }
  }

  async function setKeepScreenOn(enabled) {
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.setKeepScreenOn !== 'function') return;
    var buildVersion = await getBuildVersion();
    if (!isClientVersionAtLeast(buildVersion, 9550)) return;
    try {
      await miniTool.setKeepScreenOn({ keepScreenOn: Boolean(enabled) });
    } catch (err) {
      // Optional
    }
  }

  function normalizeRecords(raw) {
    var parsed;
    try {
      parsed = JSON.parse(raw) || {};
    } catch (err) {
      parsed = {};
    }
    var practiceScores = {};
    ['match', 'difference', 'memory'].forEach(function (skill) {
      var score = parsed.practiceScores && parsed.practiceScores[skill];
      if (typeof score === 'number' && score >= 0 && score <= 100) practiceScores[skill] = score;
    });
    return {
      examsDone: Number(parsed.examsDone) || 0,
      bestExamScore: Number(parsed.bestExamScore) || 0,
      dailyDate: String(parsed.dailyDate || ''),
      dailyBest: Number(parsed.dailyBest) || 0,
      dailyRules: Number(parsed.dailyRules) || 0,
      endlessBest: Number(parsed.endlessBest) || 0,
      practiceScores: practiceScores
    };
  }

  async function loadRecords() {
    var local = null;
    try {
      local = global.localStorage.getItem(STORAGE_KEY);
    } catch (err) {}

    var miniTool = getMiniTool();
    if (miniTool && typeof miniTool.getStorage === 'function' && isClientVersionAtLeast(await getBuildVersion(), 9460)) {
      try {
        var res = await miniTool.getStorage({ key: STORAGE_KEY });
        if (res && typeof res.data === 'string') return normalizeRecords(res.data);
      } catch (err) {}
    }
    return normalizeRecords(local);
  }

  async function saveRecords(rec) {
    var data = JSON.stringify(rec);
    var savedLocally = false;
    try {
      global.localStorage.setItem(STORAGE_KEY, data);
      savedLocally = true;
    } catch (err) {}

    var miniTool = getMiniTool();
    if (miniTool && typeof miniTool.setStorage === 'function' && isClientVersionAtLeast(await getBuildVersion(), 9460)) {
      try {
        var res = await miniTool.setStorage({ key: STORAGE_KEY, data: data });
        if (res && res.errMsg === 'setStorage:ok') return true;
      } catch (err) {}
    }
    return savedLocally;
  }

  async function writeTempImage(dataUrl) {
    var miniTool = getMiniTool();
    if (miniTool && typeof miniTool.writeTempFile === 'function') {
      try {
        var res = await miniTool.writeTempFile({ data: dataUrl });
        if (res && res.filePath) {
          return { path: res.filePath, isLocalHandle: true };
        }
      } catch (err) {
        // Fallback below
      }
    }
    return { path: dataUrl, isLocalHandle: false };
  }

  async function savePoster(dataUrl) {
    var miniTool = getMiniTool();
    if (!miniTool) {
      return {
        ok: false,
        showPreview: true,
        message: '预览模式已展开高清鉴定卡，可长按图片保存'
      };
    }
    var ref = await writeTempImage(dataUrl);
    if (typeof miniTool.saveMediaToPhotosAlbum === 'function') {
      try {
        await miniTool.saveMediaToPhotosAlbum({
          items: [{ type: 'image', filePath: ref.path }]
        });
        return { ok: true, showPreview: false, message: '鉴定海报已存进相册' };
      } catch (err) {
        // Try legacy method
      }
    }
    if (typeof miniTool.saveImageToPhotosAlbum === 'function') {
      try {
        await miniTool.saveImageToPhotosAlbum({ filePath: ref.path });
        return { ok: true, showPreview: false, message: '鉴定海报已存进相册' };
      } catch (err) {
        return {
          ok: false,
          showPreview: true,
          message: '未能直接存相册，已展开海报可长按保存'
        };
      }
    }
    return {
      ok: false,
      showPreview: true,
      message: '已展开高清鉴定卡，长按图片即可保存'
    };
  }

  async function postNoteWithPoster(dataUrl, title, content) {
    var miniTool = getMiniTool();
    if (!miniTool || typeof miniTool.postNote !== 'function') {
      return {
        ok: false,
        showPreview: true,
        message: '当前为本地预览，上传小红书后可一键带图发笔记'
      };
    }
    var ref = await writeTempImage(dataUrl);
    try {
      await miniTool.postNote({
        title: String(title || '测测你的眼睛值几万').slice(0, 20),
        content: String(content || '').slice(0, 1000),
        pageType: 'photo_publish',
        mediaInfo: {
          image_resources: [{ url: ref.path }]
        }
      });
      return { ok: true, showPreview: false, message: '已打开小红书笔记发布页' };
    } catch (err) {
      return {
        ok: false,
        showPreview: true,
        message: '未能拉起发布页，请先保存鉴定卡再发布'
      };
    }
  }

  async function postCommentPk(dataUrl, commentText, snapshotObj) {
    var miniTool = getMiniTool();
    var buildVersion = await getBuildVersion();
    if (
      !miniTool ||
      typeof miniTool.interactionOpenApi !== 'function' ||
      !isClientVersionAtLeast(buildVersion, 9490)
    ) {
      return {
        ok: false,
        showPreview: true,
        message: '在小红书内打开可一键带图去评论区 PK'
      };
    }
    var ref = await writeTempImage(dataUrl);
    var payload = {
      action: 'post_comment',
      content: String(commentText || '').slice(0, 300)
    };
    if (ref.isLocalHandle) {
      payload.media_bean = [{
        media_type: 'image',
        cover_image_url: ref.path
      }];
    }
    if (snapshotObj) {
      var snapStr = JSON.stringify(snapshotObj);
      if (snapStr.length <= 1800) {
        payload.miniToolSnapshotInfo = snapStr;
      }
    }
    try {
      await miniTool.interactionOpenApi({
        payload: payload,
        saveToAlbum: true
      });
      return { ok: true, showPreview: false, message: '已带战绩打开评论区' };
    } catch (err) {
      return {
        ok: false,
        showPreview: true,
        message: '未能拉起评论区，可先保存鉴定卡去评论晒图'
      };
    }
  }

  async function sharePoster(dataUrl) {
    var miniTool = getMiniTool();
    var buildVersion = await getBuildVersion();
    if (
      !miniTool ||
      typeof miniTool.share !== 'function' ||
      !isClientVersionAtLeast(buildVersion, 9530)
    ) {
      return { ok: false, message: '当前环境暂不支持私信分享' };
    }
    var ref = await writeTempImage(dataUrl);
    try {
      await miniTool.share({ type: 'image', image_resource: ref.path });
      return { ok: true, message: '已调起分享' };
    } catch (err) {
      return { ok: false, message: '未能调起分享面板' };
    }
  }

  function isXhsContainer() {
    return Boolean(getMiniTool());
  }

  function delayMs(ms) {
    return new Promise(function (resolve) {
      global.setTimeout(resolve, ms);
    });
  }

  async function getLeaderboardAvailability() {
    var miniTool = getMiniTool();
    if (!miniTool) {
      return { available: true, mode: 'preview' };
    }
    if (rankDisabled) {
      return { available: false, mode: 'disabled' };
    }
    var buildVersion = await getBuildVersion();
    var hasMethods =
      typeof miniTool.submitScore === 'function' &&
      typeof miniTool.getRankList === 'function' &&
      typeof miniTool.getMyRank === 'function';
    if (!hasMethods || !isClientVersionAtLeast(buildVersion, RANK_MIN_VERSION)) {
      return { available: false, mode: 'unsupported' };
    }
    return { available: true, mode: 'xhs' };
  }

  function handleRankErrorCode(err) {
    var code = err && typeof err.errCode === 'number' ? err.errCode : 0;
    if (code === 1005 || code === 10003) {
      rankDisabled = true;
    }
    return code;
  }

  function invalidateBoardCache(board) {
    var prefix = String(board) + ':';
    var keys = Object.keys(rankCache);
    for (var i = 0; i < keys.length; i += 1) {
      if (keys[i].indexOf(prefix) === 0) {
        delete rankCache[keys[i]];
      }
    }
  }

  function buildPreviewList(board) {
    var base = (previewBoards[board] || []).slice();
    var myScore = board === 1 && previewDailySeed !== Chroma.Math.getTodaySeed() ? null : previewMyScores[board];
    if (typeof myScore === 'number') {
      base.push({ nickname: '你（本次预览）', score: myScore, isSelf: true });
    }
    base.sort(function (a, b) {
      return b.score - a.score;
    });
    var list = [];
    var myRankObj = { status: 'NOT_PARTICIPATING', rank: null, score: null };
    for (var i = 0; i < base.length; i += 1) {
      var rankNum = i + 1;
      list.push({
        rank: rankNum,
        score: base[i].score,
        nickname: base[i].nickname
      });
      if (base[i].isSelf) {
        myRankObj = { status: 'EXACT', rank: rankNum, score: base[i].score };
      }
    }
    return { list: list, myRank: myRankObj };
  }

  async function submitLeaderboardScore(board, score, dailySeed) {
    var safeBoard = Math.max(1, Math.min(5, Math.round(Number(board) || 1)));
    var safeScore = Number(score);
    if (!isFinite(safeScore) || safeScore < -1000000 || safeScore > 1000000) {
      return { ok: false, reason: 'invalid_score' };
    }

    var avail = await getLeaderboardAvailability();
    if (!avail.available) {
      return { ok: false, reason: avail.mode };
    }

    if (safeBoard === 1 && dailySeed && dailySeed !== Chroma.Math.getTodaySeed()) {
      return { ok: false, reason: 'expired_daily' };
    }

    if (avail.mode === 'preview') {
      if (safeBoard === 1 && previewDailySeed !== Chroma.Math.getTodaySeed()) {
        previewDailySeed = Chroma.Math.getTodaySeed();
        previewMyScores[1] = null;
      }
      if (previewMyScores[safeBoard] === null || safeScore > previewMyScores[safeBoard]) {
        previewMyScores[safeBoard] = safeScore;
      }
      var prevData = buildPreviewList(safeBoard);
      return {
        ok: true,
        mode: 'preview',
        bestScore: previewMyScores[safeBoard],
        myRank: prevData.myRank
      };
    }

    var miniTool = getMiniTool();
    try {
      var res = await miniTool.submitScore({ board: safeBoard, score: safeScore });
      invalidateBoardCache(safeBoard);
      return {
        ok: true,
        mode: 'xhs',
        bestScore: res && typeof res.score === 'number' ? res.score : safeScore
      };
    } catch (err) {
      var code = handleRankErrorCode(err);
      if (code === 2008 || code === 2999) {
        await delayMs(600);
        if (safeBoard === 1 && dailySeed && dailySeed !== Chroma.Math.getTodaySeed()) {
          return { ok: false, reason: 'expired_daily' };
        }
        try {
          var retryRes = await miniTool.submitScore({ board: safeBoard, score: safeScore });
          invalidateBoardCache(safeBoard);
          return {
            ok: true,
            mode: 'xhs',
            bestScore: retryRes && typeof retryRes.score === 'number' ? retryRes.score : safeScore
          };
        } catch (retryErr) {
          return { ok: false, errCode: handleRankErrorCode(retryErr), reason: 'error' };
        }
      }
      return {
        ok: false,
        errCode: code,
        reason: code === 1005 || code === 10003 ? 'unauthorized' : 'error'
      };
    }
  }

  async function fetchLeaderboard(board, period, options) {
    var safeBoard = Math.max(1, Math.min(5, Math.round(Number(board) || 1)));
    var validPeriods = ['day', 'week', 'month', 'all'];
    var safePeriod = validPeriods.indexOf(period) !== -1 ? period : 'day';
    var force = Boolean(options && options.force);
    var onRetry = options && typeof options.onRetry === 'function' ? options.onRetry : null;

    var avail = await getLeaderboardAvailability();
    if (!avail.available) {
      return { ok: false, reason: avail.mode };
    }

    if (avail.mode === 'preview') {
      var prev = buildPreviewList(safeBoard);
      return {
        ok: true,
        mode: 'preview',
        board: safeBoard,
        period: safePeriod,
        list: prev.list,
        myRank: prev.myRank
      };
    }

    var cacheKey = safeBoard + ':' + safePeriod;
    var cached = rankCache[cacheKey];
    if (!force && cached && Date.now() - cached.at < RANK_CACHE_TTL_MS) {
      return {
        ok: true,
        mode: 'xhs',
        board: safeBoard,
        period: safePeriod,
        list: cached.list,
        myRank: cached.myRank,
        fromCache: true
      };
    }

    var miniTool = getMiniTool();
    var backoffSchedule = [500, 1000, 2000, 4000];
    var attempt = 0;

    while (attempt <= backoffSchedule.length) {
      try {
        var listRes = await miniTool.getRankList({ board: safeBoard, period: safePeriod });
        var myRes = await miniTool.getMyRank({ board: safeBoard, period: safePeriod });
        var listData = listRes && Array.isArray(listRes.data) ? listRes.data : [];
        var myRank = myRes && myRes.status
          ? { status: myRes.status, rank: myRes.rank, score: myRes.score }
          : { status: 'NOT_PARTICIPATING', rank: null, score: null };

        rankCache[cacheKey] = {
          at: Date.now(),
          list: listData,
          myRank: myRank
        };

        return {
          ok: true,
          mode: 'xhs',
          board: safeBoard,
          period: safePeriod,
          list: listData,
          myRank: myRank
        };
      } catch (err) {
        var code = handleRankErrorCode(err);
        if (code === 1005 || code === 10003) {
          return { ok: false, errCode: code, reason: 'unauthorized' };
        }
        if (code === 2002 && attempt < backoffSchedule.length) {
          if (onRetry) onRetry(attempt + 1, backoffSchedule.length);
          await delayMs(backoffSchedule[attempt]);
          attempt += 1;
          continue;
        }
        if ((code === 2008 || code === 2999) && attempt === 0) {
          await delayMs(700);
          attempt += 1;
          continue;
        }
        if (code === 2009) {
          return { ok: false, errCode: code, reason: 'rate_limit', message: '榜单刷新太快，请稍后再试' };
        }
        return {
          ok: false,
          errCode: code,
          reason: code === 2002 ? 'not_ready' : 'error',
          message: code === 2002 ? '榜单数据正在生成中，请稍后重试' : '榜单暂时加载失败，请重试'
        };
      }
    }

    return { ok: false, reason: 'not_ready', message: '榜单数据正在生成中，请稍后重试' };
  }

  Chroma.Bridge = {
    applyWindowInsets: applyWindowInsets,
    vibrate: vibrate,
    setKeepScreenOn: setKeepScreenOn,
    loadRecords: loadRecords,
    saveRecords: saveRecords,
    savePoster: savePoster,
    postNoteWithPoster: postNoteWithPoster,
    postCommentPk: postCommentPk,
    sharePoster: sharePoster,
    isXhsContainer: isXhsContainer,
    getLeaderboardAvailability: getLeaderboardAvailability,
    submitLeaderboardScore: submitLeaderboardScore,
    fetchLeaderboard: fetchLeaderboard
  };

  global.ChromaGame = Chroma;
}(window));
