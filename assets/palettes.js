(function (global) {
  'use strict';

  var Chroma = global.ChromaGame || {};

  // 50 curated high-aesthetic colors across 4 difficulty tiers
  var POOL_LIPSTICK = [
    { name: '烂番茄烤栗红', tag: '美妆经典', hex: '#B8332A', trapHex: '#189E8E', note: '黄皮显白王牌，红调里藏着一点橘棕' },
    { name: '复古正宫红', tag: '美妆经典', hex: '#A71930', trapHex: '#2FA66D', note: '微冷蓝调正红，气场拉满' },
    { name: '烟熏干枯玫瑰', tag: '美妆经典', hex: '#A9696D', trapHex: '#259E88', note: '带灰调的温柔豆沙粉' },
    { name: '焦糖乌龙奶茶', tag: '美妆经典', hex: '#A66D52', trapHex: '#2D6BA8', note: '暖棕与肉桂的平衡裸色' },
    { name: '冰透西柚珊瑚', tag: '美妆经典', hex: '#E36B5B', trapHex: '#1C8A9E', note: '清透活力的蜜桃橘粉' },
    { name: '微醺热红酒', tag: '美妆经典', hex: '#6E2634', trapHex: '#9EB340', note: '浓郁浆果紫棕，秋冬必杀色' },
    { name: '赤茶橘棕', tag: '美妆经典', hex: '#B95439', trapHex: '#1E7F94', note: '阳光感十足的脏橘红棕' },
    { name: '白桃乌龙奶杏', tag: '美妆经典', hex: '#D49A89', trapHex: '#2B6E8C', note: '低饱和裸杏伪素颜色' },
    { name: '梅子浆果紫', tag: '美妆经典', hex: '#86304C', trapHex: '#7DA83C', note: '冷调浆果，显白又带距离感' },
    { name: '肉桂烤奶棕', tag: '美妆经典', hex: '#945B47', trapHex: '#2F889E', note: '美拉德秋冬氛围拿铁棕' },
    { name: '蜜桃冰茶粉', tag: '美妆经典', hex: '#DE8B82', trapHex: '#228F7A', note: '元气甜而不腻的嫩蜜桃调' },
    { name: '红梨琥珀釉', tag: '美妆经典', hex: '#9B322C', trapHex: '#3A9E90', note: '浓郁镜面感红棕浆果' }
  ];

  var POOL_ORIENTAL = [
    { name: '雨过天青釉', tag: '东方色谱', hex: '#89A8A8', trapHex: '#D96B27', note: '汝窑微蓝灰绿，极易调得太艳' },
    { name: '暮山雾紫', tag: '东方色谱', hex: '#867892', trapHex: '#B8B028', note: '傍晚远山的灰调淡紫' },
    { name: '松烟古墨绿', tag: '东方色谱', hex: '#43584D', trapHex: '#C94B5A', note: '深邃沉静的苍松青绿' },
    { name: '杏子暖灰', tag: '东方色谱', hex: '#C6A992', trapHex: '#2B4FA8', note: '温柔克制的陶土奶灰' },
    { name: '竹月浅靛', tag: '东方色谱', hex: '#66819E', trapHex: '#DE8A24', note: '月光照在竹影上的灰蓝' },
    { name: '藕荷淡粉', tag: '东方色谱', hex: '#C8A5AE', trapHex: '#2A9E74', note: '带紫气的清冷灰粉' },
    { name: '秋香橄榄黄', tag: '东方色谱', hex: '#9E9358', trapHex: '#5B3FA8', note: '带绿调的复古秋叶黄' },
    { name: '沧浪水青', tag: '东方色谱', hex: '#5D8C87', trapHex: '#D9543B', note: '湖水深处的青蓝灰' },
    { name: '赭石陶棕', tag: '东方色谱', hex: '#9C5C43', trapHex: '#247E96', note: '矿物颜料的温暖红褐' },
    { name: '月白寒青', tag: '东方色谱', hex: '#B9C7CE', trapHex: '#C4682E', note: '极浅冷灰蓝，最考验明度微调' },
    { name: '黛蓝远山', tag: '东方色谱', hex: '#4B5B73', trapHex: '#D9A436', note: '青黑泛蓝的山水墨韵' },
    { name: '茶白浅青', tag: '东方色谱', hex: '#BCC2B0', trapHex: '#9E336E', note: '若隐若现的清茶浅绿灰' },
    { name: '檀木旧褐', tag: '东方色谱', hex: '#7A5949', trapHex: '#2E8099', note: '温润低饱和的古木色泽' }
  ];

  var POOL_ILLUSION = [
    { name: '莫兰迪雾霾蓝', tag: '错觉考验', hex: '#7C93A6', trapHex: '#FF7A1A', note: '外围亮橙会骗你把它调得太冷' },
    { name: '奶油开心果', tag: '错觉考验', hex: '#A9B886', trapHex: '#A6238F', note: '外围浓紫会让你错估它的黄绿度' },
    { name: '冷调水泥粉', tag: '错觉考验', hex: '#B79799', trapHex: '#15B89A', note: '外围青绿会放大它的红粉错觉' },
    { name: '燕麦浅驼', tag: '错觉考验', hex: '#C4B39B', trapHex: '#2542A8', note: '深蓝背景会骗你调得偏亮偏黄' },
    { name: '灰调鼠尾草', tag: '错觉考验', hex: '#829485', trapHex: '#D93848', note: '正红边框会让你觉得它很绿' },
    { name: '雾感丁香紫', tag: '错觉考验', hex: '#9E8EAD', trapHex: '#C7C928', note: '亮黄绿边框会严重拉偏冷暖感' },
    { name: '焦糖海盐黄', tag: '错觉考验', hex: '#C89B54', trapHex: '#1D3366', note: '深靛蓝外框会让你低估它的灰度' },
    { name: '微醺烟灰蓝', tag: '错觉考验', hex: '#6B7A8F', trapHex: '#E0B42B', note: '明黄边框会让灰蓝看起来偏紫' },
    { name: '法式复古砖粉', tag: '错觉考验', hex: '#BE7A6A', trapHex: '#1C7C7D', note: '深青色外框会让你误判明度' },
    { name: '海盐薄荷灰', tag: '错觉考验', hex: '#8EB5AD', trapHex: '#D9435F', note: '玫红围框会让你误以为它非常艳' },
    { name: '伯爵灰奶咖', tag: '错觉考验', hex: '#9E8F82', trapHex: '#1E66C4', note: '高饱和电蓝外框极易诱发暖偏' },
    { name: '干枯薰衣草', tag: '错觉考验', hex: '#8D7E99', trapHex: '#7CB82F', note: '荧光青绿外框会放大紫色明度' }
  ];

  var POOL_MASTER = [
    { name: '维米尔 · 群青头巾', tag: '名画高定', hex: '#2E5894', trapHex: '#D9912B', note: '青金石磨出的清冽深蓝' },
    { name: '莫奈 · 睡莲晨雾', tag: '名画高定', hex: '#7A8CA8', trapHex: '#B86A54', note: '晨光在水面散开的蓝紫灰' },
    { name: '敦煌 · 飞天朱砂', tag: '名画高定', hex: '#C94B38', trapHex: '#2C7F78', note: '历经风沙仍炽热的矿石朱红' },
    { name: '蒂芙尼 · 知更鸟蓝', tag: '名画高定', hex: '#5EC2B7', trapHex: '#B84A39', note: '多一分太绿，少一分变天蓝' },
    { name: '梵高 · 向日葵铬黄', tag: '名画高定', hex: '#DCA028', trapHex: '#353F8A', note: '热烈厚重的暖金铬黄' },
    { name: '爱马仕 · 经典马鞍橙', tag: '名画高定', hex: '#E0622C', trapHex: '#24667A', note: '饱和度克制的标志性高定橙' },
    { name: '富士胶片 · 经典青绿', tag: '名画高定', hex: '#4D7C72', trapHex: '#C95A4B', note: '胶片暗部特有的日系青调' },
    { name: '克莱因 · 深海电蓝', tag: '名画高定', hex: '#1B3FA0', trapHex: '#D4A82A', note: '极具穿透力的高纯度宝蓝' },
    { name: '马蒂斯 · 珊瑚剪纸红', tag: '名画高定', hex: '#D44D5C', trapHex: '#3B8A68', note: '轻盈鲜活的粉调洋红' },
    { name: '霍克尼 · 泳池晴蓝', tag: '名画高定', hex: '#4895C4', trapHex: '#D97236', note: '加州午后阳光下的清亮泳池蓝' },
    { name: '柯达 Portra · 暖杏肤调', tag: '名画高定', hex: '#D8A88C', trapHex: '#27598A', note: '经典人像胶片的柔和暖粉杏' },
    { name: '浮世绘 · 普鲁士海靛', tag: '名画高定', hex: '#26456E', trapHex: '#DE9D35', note: '神奈川巨浪里的深邃海靛' },
    { name: '保时捷 · 冰莓粉', tag: '名画高定', hex: '#C49AA6', trapHex: '#2D8A6B', note: '金属冷调与柔和灰粉的微妙交界' }
  ];

  var ALL_COLORS = POOL_LIPSTICK.concat(POOL_ORIENTAL, POOL_ILLUSION, POOL_MASTER);

  var ROUND_SPECS = [
    {
      index: 1,
      title: '裸眼校色',
      mechanic: 'normal',
      timeLimit: 18,
      hideReadout: false,
      illusion: false,
      memorySec: 0,
      ruleText: '热身局 · 拖动色盘与色相条，尽可能贴近目标色'
    },
    {
      index: 2,
      title: '近似色找不同',
      mechanic: 'difference',
      timeLimit: 16,
      ruleText: '四块色卡中有三块同色，找出颜色不同的一块。'
    },
    {
      index: 3,
      title: '错觉陷阱',
      mechanic: 'illusion',
      timeLimit: 16,
      hideReadout: true,
      illusion: true,
      memorySec: 0,
      ruleText: '强反差外框正在骗你的眼睛 · 别被周围颜色带偏'
    },
    {
      index: 4,
      title: '瞬时记忆',
      mechanic: 'memory',
      timeLimit: 16,
      hideReadout: true,
      illusion: false,
      memorySec: 3.2,
      ruleText: '目标色亮 3.2 秒后盖牌 · 凭脑中残像盲调出来'
    },
    {
      index: 5,
      title: '终极盲调',
      mechanic: 'master',
      timeLimit: 18,
      hideReadout: true,
      illusion: true,
      memorySec: 3.8,
      ruleText: '错觉干扰 + 3.8 秒限时记忆 · 决定身价的最后一击'
    }
  ];

  function pickDistinct(pool, usedHexMap, rng, previousHex) {
    var candidates = [];
    for (var i = 0; i < pool.length; i += 1) {
      if (!usedHexMap[pool[i].hex]) {
        candidates.push(pool[i]);
      }
    }
    var src = candidates.length > 0 ? candidates : pool.filter(function (color) {
      return color.hex !== previousHex;
    });
    var chosen = src[Math.floor(rng() * src.length)];
    usedHexMap[chosen.hex] = true;
    return chosen;
  }

  var SKILLS = { match: '调色力', difference: '辨色力', memory: '记忆力' };

  function getSkill(spec) {
    return spec.mechanic === 'difference' ? 'difference' : spec.memorySec > 0 ? 'memory' : 'match';
  }

  function formatSkillScore(skill, score, records) {
    if (typeof score !== 'number') return '尚未测试';
    if (skill !== 'difference') return score.toFixed(1) + '%';
    var questions = records.filter(function (rec) { return rec.spec.mechanic === 'difference'; });
    var correct = questions.filter(function (rec) { return rec.eval.accuracy === 100; });
    return correct.length + ' / ' + questions.length + ' 题';
  }

  function initialHue(color, rng) {
    var math = Chroma.Math;
    var rgb = math.hexToRgb(color.hex);
    return (math.rgbToHsv(rgb.r, rgb.g, rgb.b).h + 115 + Math.floor(rng() * 90)) % 360;
  }

  function buildDifference(spec, base, rng, difficulty) {
    var math = Chroma.Math;
    var rgb = math.hexToRgb(base.hex);
    var hsv = math.rgbToHsv(rgb.r, rgb.g, rgb.b);
    var low = difficulty === 'easy' ? 5.5 : difficulty === 'hard' ? 3 : 4;
    var high = low + 1.4;
    var oddHex = base.hex;
    for (var i = 0; i < 80; i += 1) {
      var candidate = math.hsvToRgb(
        (hsv.h + 348 + rng() * 24) % 360,
        math.clamp(hsv.s + (rng() - 0.5) * 18, 0, 100),
        math.clamp(hsv.v + (rng() - 0.5) * 18, 0, 100)
      );
      var distance = math.evaluateColorMatch(base.hex, candidate).deltaE;
      if (distance >= low && distance <= high) {
        oddHex = math.rgbToHex(candidate.r, candidate.g, candidate.b);
        break;
      }
    }

    if (oddHex === base.hex) {
      // Guarantee an odd swatch even if the random candidates all miss the target range.
      var closestDistance = Infinity;
      for (var step = -25; step <= 25; step += 1) {
        var value = math.clamp(hsv.v + step, 0, 100);
        var fallback = math.hsvToRgb(hsv.h, hsv.s, value);
        var delta = math.evaluateColorMatch(base.hex, fallback).deltaE;
        var error = Math.abs(delta - (low + high) / 2);
        if (delta > 0 && error < closestDistance) {
          closestDistance = error;
          oddHex = math.rgbToHex(fallback.r, fallback.g, fallback.b);
        }
      }
    }

    var answer = Math.floor(rng() * 4);
    var options = [base.hex, base.hex, base.hex, base.hex];
    options[answer] = oddHex;
    return {
      spec: spec,
      color: Object.assign({}, base, { hex: oddHex, name: spec.title, tag: '辨色' }),
      options: options,
      baseHex: base.hex,
      answer: answer
    };
  }

  function buildExam(mode, dailySeed, focus, lastDifference) {
    var daily = mode === 'daily';
    var rng = daily ? Chroma.Math.createSeededRng(dailySeed || Chroma.Math.getTodaySeed()) : Math.random;
    var used = {};
    var specs = ROUND_SPECS.slice();
    var pools = [POOL_LIPSTICK, POOL_ORIENTAL, POOL_ILLUSION, POOL_LIPSTICK.concat(POOL_ORIENTAL), POOL_MASTER];
    function replaceSpec(index, spec, overrides) {
      specs[index - 1] = Object.assign({}, spec, overrides, { index: index });
    }

    if (!daily && focus === 'match') {
      replaceSpec(4, ROUND_SPECS[0], {
        title: '低饱和微调', hideReadout: true,
        ruleText: '观察目标色，微调低饱和色的明暗与饱和度。'
      });
      pools[3] = POOL_ORIENTAL;
    } else if (!daily && focus === 'memory') {
      replaceSpec(3, ROUND_SPECS[3], {
        title: '记忆热身', memorySec: 5, timeLimit: 18,
        ruleText: '先记住目标的颜色，5 秒后盖牌。'
      });
      pools[2] = POOL_LIPSTICK;
    } else if (!daily && focus === 'difference') {
      replaceSpec(2, ROUND_SPECS[1], { timeLimit: 20 });
      replaceSpec(3, ROUND_SPECS[0], {
        title: '近似色校准', hideReadout: true,
        ruleText: '对照两块色卡，留意近似色之间细小的明暗和色相变化。'
      });
      pools[2] = POOL_ORIENTAL;
    }

    return specs.map(function (spec, i) {
      var color = pickDistinct(pools[i], used, rng);
      if (spec.mechanic === 'difference') {
        var difficulty = daily ? 'normal'
          : focus === 'difference' && lastDifference === 100 ? 'hard' : 'easy';
        return buildDifference(spec, color, rng, difficulty);
      }
      return {
        spec: spec,
        color: color,
        initialHue: initialHue(color, rng)
      };
    });
  }

  function isSegmentEnd(stage) {
    return stage % 2 === 0;
  }

  // PLACEHOLDER: tune these pass lines after testing early, middle and late survival.
  var ENDLESS_DIFFICULTY = [
    { from: 21, pass: 85, seconds: 11 },
    { from: 19, pass: 84, seconds: 11 },
    { from: 18, pass: 84, seconds: 12 },
    { from: 17, pass: 83, seconds: 12 },
    { from: 16, pass: 83, seconds: 13 },
    { from: 14, pass: 82, seconds: 13 },
    { from: 13, pass: 82, seconds: 14 },
    { from: 12, pass: 80, seconds: 14 },
    { from: 11, pass: 80, seconds: 15 },
    { from: 8, pass: 78, seconds: 15 },
    { from: 3, pass: 74, seconds: 15 },
    { from: 1, pass: 68, seconds: 16 }
  ];
  var ENDLESS_LATE_COLORS = POOL_MASTER.concat(POOL_ILLUSION, POOL_ORIENTAL);

  function buildEndlessRound(stageNum, usedHexMap, previousRound) {
    var rng = Math.random;
    var pool = stageNum <= 2 ? POOL_LIPSTICK : stageNum <= 10 ? POOL_ORIENTAL : ENDLESS_LATE_COLORS;
    var previousHex = previousRound && (previousRound.baseHex || previousRound.color.hex);
    var color = pickDistinct(pool, usedHexMap, rng, previousHex);
    var difficulty = ENDLESS_DIFFICULTY.find(function (tier) { return stageNum >= tier.from; });
    var spec = {
      index: stageNum,
      title: '极速校准',
      mechanic: 'endless',
      timeLimit: difficulty.seconds,
      hideReadout: stageNum >= 2,
      illusion: false,
      memorySec: 0,
      passThreshold: difficulty.pass,
      ruleText: '及格线 ' + difficulty.pass + '%'
    };

    if (stageNum % 5 === 0) {
      spec.title = ROUND_SPECS[1].title;
      spec.mechanic = 'difference';
      spec.ruleText = ROUND_SPECS[1].ruleText;
      return buildDifference(spec, color, rng, stageNum >= 10 ? 'hard' : 'normal');
    }

    if (stageNum >= 9) {
      spec.title = stageNum >= 23 ? '高压续航' : '双重干扰';
      spec.illusion = true;
      spec.memorySec = stageNum >= 23 ? 2.4 : stageNum === 22 ? 2.7 : 3;
      spec.ruleText += ' · 记忆盲调，错觉外框生效';
    } else if (stageNum >= 7) {
      spec.title = '残像盲调';
      spec.memorySec = 3;
      spec.ruleText += ' · 凭记忆调回目标色';
    } else if (stageNum === 6) {
      spec.title = '错觉围城';
      spec.illusion = true;
      spec.ruleText += ' · 专注中间色块，留意外框干扰';
    } else if (stageNum >= 3) {
      spec.title = '微差考场';
      spec.ruleText += ' · 对照目标色，微调细小色差';
    } else {
      spec.ruleText += ' · 每连续通过 3 关可回复 1 心';
    }

    return { spec: spec, color: color, initialHue: initialHue(color, rng) };
  }

  function getValuation(finalScore) {
    if (finalScore >= 96) {
      return {
        price: '¥128,000',
        rank: 'SSS · 人间取色器',
        summary: '潘通色卡厂连夜给你发 Offer，错觉和盲调都骗不了你。'
      };
    }
    if (finalScore >= 92) {
      return {
        price: '¥58,600',
        rank: 'S · 顶级审美眼',
        summary: '口红色号盲猜大师，差半度灰都能一眼揪出来。'
      };
    }
    if (finalScore >= 85) {
      return {
        price: '¥18,800',
        rank: 'A · 资深穿搭调色官',
        summary: '日常配色和挑滤镜很稳，只在高难度盲调里微偏了一点。'
      };
    }
    if (finalScore >= 75) {
      return {
        price: '¥3,200',
        rank: 'B · 氛围感直觉派',
        summary: '大方向在线，但很容易被环境错觉和明暗悄悄带偏。'
      };
    }
    return {
      price: '¥19.9',
      rank: 'C · 建议开黑白护眼',
      summary: '你的眼睛主打一个随缘看世界，快喊朋友来比比谁更离谱。'
    };
  }

  function getEndlessValuation(clearedCount) {
    if (clearedCount >= 12) {
      return {
        price: '¥256,000',
        rank: 'EX · 视觉魔鬼终结者',
        summary: '错觉和盲调都扛住了，开始比谁能在高压下调得更稳。'
      };
    }
    if (clearedCount >= 8) {
      return {
        price: '¥88,000',
        rank: 'SSS · 无尽猎色师',
        summary: '撑过了错觉和盲调，下一步是稳住两种干扰同时出现的关卡。'
      };
    }
    if (clearedCount >= 5) {
      return {
        price: '¥28,800',
        rank: 'S · 稳定控色手',
        summary: '已经摸到错觉关的门槛，再稳一点就能走进盲调区。'
      };
    }
    if (clearedCount >= 2) {
      return {
        price: '¥4,800',
        rank: 'A · 潜力色感派',
        summary: '拿下 ' + clearedCount + ' 关，摸清无尽及格线节奏后完全能翻倍。'
      };
    }
    return {
      price: '¥19.9',
      rank: 'C · 极限模式劝退体验',
      summary: '无尽模式有点凶，建议先打一局 5 关定级考热热眼。'
    };
  }

  function buildBiasProfile(records) {
    var sumL = 0;
    var sumC = 0;
    var sumW = 0;
    var n = 0;
    for (var i = 0; i < records.length; i += 1) {
      if (!records[i].eval.bias) continue;
      n += 1;
      sumL += records[i].eval.bias.dL;
      sumC += records[i].eval.bias.dC;
      sumW += records[i].eval.bias.warm;
    }
    if (!n) return '尚无调色记录';
    var avgL = sumL / n;
    var avgC = sumC / n;
    var avgW = sumW / n;

    var traits = [];
    if (Math.abs(avgL) >= 3.2) {
      traits.push(avgL > 0 ? '偏爱调亮（容易过曝）' : '下手偏暗（偏稳重）');
    }
    if (Math.abs(avgC) >= 4.2) {
      traits.push(avgC > 0 ? '饱和度下手偏猛' : '偏爱低饱和灰调');
    }
    if (Math.abs(avgW) >= 4.2) {
      traits.push(avgW > 0 ? '眼睛自带暖光滤镜' : '眼睛自带冷白滤镜');
    }
    if (traits.length === 0) {
      traits.push('冷暖明暗极其均衡，几乎没有系统偏色');
    }
    return traits.join(' · ');
  }

  Chroma.Palettes = {
    ALL_COLORS: ALL_COLORS,
    SKILLS: SKILLS,
    getSkill: getSkill,
    formatSkillScore: formatSkillScore,
    isSegmentEnd: isSegmentEnd,
    buildExam: buildExam,
    buildEndlessRound: buildEndlessRound,
    getValuation: getValuation,
    getEndlessValuation: getEndlessValuation,
    buildBiasProfile: buildBiasProfile
  };

  global.ChromaGame = Chroma;
}(window));
