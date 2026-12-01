Object.defineProperty(exports, "__esModule", {
  value: true
});
var _instanceof = require("../@swc/runtime/_instanceof");
/* =====================================================================
 * 《星环穿刺》v0.1 · 平台无关核心层（Phase 3 集成版）
 * ---------------------------------------------------------------------
 * 只做纯逻辑与 Canvas 2D 绘制，不碰任何浏览器文档对象、浏览器本地存储、
 * 网络请求或平台专属 API。两端各自写一层「平台适配」注入 storage / audio /
 * images 与输入。图片与音频文件一律由适配层加载后注入，本层不产生任何请求。
 *   Game    —— 状态机、判定、计分关卡、重开、A01–A10 动效状态
 *   UI      —— 四页布局、按钮热区、说明页排版
 *   Painter —— 全部 Canvas 2D 绘制（素材 + 游戏内容 + 四页 UI）
 * 判定口径：「点击瞬间锁定圆盘角度」(shot.a = PORT - rot)，发射动画只是
 * 视觉补间、不参与判定。数值与手感逐项对齐 prototype/index.html。
 * A07 按主理人唯一裁决：进关判定瞬间立即 dir*=-1 + toast，只播「翻转后」
 * 0.5s 反向指示，绝不延后翻转。刻度弧用方案 A：底图静态弧保留，不另画
 * 常驻刻度弧，只在 A07 叠半透明冷白高亮扫动光带。
 * UMD：浏览器挂全局对象，微信小游戏走 module.exports。
 * ===================================================================== */
(function(global, factory) {
  var isCJS = typeof module === "object" && module.exports;
  var CONFIG = isCJS ? require("./config.js") : global && global.GameConfig;
  var api = factory(CONFIG);
  if (isCJS) module.exports = api;
  if (global) global.GameCore = api;
})(typeof GameGlobal !== "undefined" ? GameGlobal : typeof self !== "undefined" ? self : null, function(CONFIG) {
  "use strict";
  var TAU = CONFIG.TAU,
    PORT = CONFIG.PORT;
  var CX = CONFIG.CX,
    CY = CONFIG.CY,
    R = CONFIG.R,
    NL = CONFIG.NL;
  var W = CONFIG.DESIGN_W,
    H = CONFIG.DESIGN_H;
  var T = CONFIG.TEXT,
    FX = CONFIG.FX,
    IMG = CONFIG.IMG_SIZE;
  /* EASE：照抄 animation/demo.html 内置 TWEEN，避免手写近似造成手感偏差 */
  var EASE = {
    linear: function linear(t) {
      return t;
    },
    easeOut: function easeOut(t) {
      return 1 - Math.pow(1 - t, 3);
    },
    easeIn: function easeIn(t) {
      return t * t * t;
    },
    easeInOut: function easeInOut(t) {
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    },
    easeOutBack: function easeOutBack(t) {
      var c1 = 1.70158,
        c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }
  };

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function angleDiff(a, b) {
    var d = Math.abs((a - b) % TAU);
    return d > Math.PI ? TAU - d : d;
  }

  function safeGet(storage, k, def) {
    try {
      var v = storage.get(k, def);
      return v === undefined || v === null ? def === undefined ? null : def : v;
    } catch (e) {
      return def === undefined ? null : def;
    }
  }

  function hex2rgb(h) {
    h = h.replace("#", "");
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16)
    ];
  }
  /* 存储里的 JSON 一律容错解析：坏数据当作空，绝不让游戏起不来 */
  function parseList(v) {
    try {
      var a = JSON.parse(v);
      return a && a.length ? a : [];
    } catch (e) {
      return [];
    }
  }

  function parseObj(v) {
    try {
      var o = JSON.parse(v);
      return o && typeof o === "object" && !_instanceof._(o, Array) ? o : {};
    } catch (e) {
      return {};
    }
  }

  function mmdd(ts) {
    var d = new Date(ts || 0),
      m = d.getMonth() + 1,
      day = d.getDate();
    return (m < 10 ? "0" + m : m) + "-" + (day < 10 ? "0" + day : day);
  }

  function lerpRGB(a, b, t) {
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t
    ];
  }

  function rgbCSS(c) {
    return "rgb(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + ")";
  }
  /* 计时器：-1 表示未激活；到时长自动回到 -1 */
  function tick(v, dt, dur) {
    if (v < 0) return v;
    v += dt;
    return v >= dur ? -1 : v;
  }

  function makeFx() {
    return {
      numT: -1,
      /* A05 中心数字弹跳 */
      flashT: -1,
      /* A04 险过闪光 */
      riskyMix: 0,
      /* A04 双图交叉淡入 0→1 (0.08s) */
      haloT: -1,
      /* A06 扩散光环 */
      diskFlash: 0,
      /* A06 底盘微闪，峰值 0.22 */
      colorT: -1,
      colorFrom: null,
      colorTo: null,
      sweepT: -1,
      sweepDir: 1,
      /* A07 翻转后反向扫动光带 */
      hintT: -1,
      /* A07 文字「方向已反转！」 */
      shakeT: -1,
      shakeDX: 0,
      shakeDY: 0,
      cardT: -1,
      /* A10 结算卡片淡入 */
      overlayT: 0,
      overlayDir: 1,
      showOverlay: false,
      fadeT: -1,
      fadeFrom: null
    };
  }
  /* ===================================================================
   * Game —— 纯状态机
   * =================================================================== */
  function Game(deps) {
    deps = deps || {};
    this.storage = deps.storage || {
      get: function get() {
        return null;
      },
      set: function set() {}
    };
    this.audio = deps.audio || {
      ensure: function ensure() {},
      play: function play() {}
    };
    /* 静音开关在音频初始化「之前」从本地存储读出（清单 §4） */
    this.best = parseInt(safeGet(this.storage, CONFIG.KEYS.best, "0"), 10) || 0;
    this.soundOn = safeGet(this.storage, CONFIG.KEYS.sound, "1") !== "0";
    this.seenHelp = safeGet(this.storage, CONFIG.KEYS.seenHelp, "0") === "1";
    /* v0.2 三系统：震动开关、本机成绩、成就解锁记录 */
    this.vibrateOn = safeGet(this.storage, CONFIG.KEYS.vibrate, "1") !== "0";
    this.runs = parseList(safeGet(this.storage, CONFIG.KEYS.runs, "[]"));
    this.achv = parseObj(safeGet(this.storage, CONFIG.KEYS.achv, "{}"));
    this.haptics = deps.haptics || null; /* 平台层注入，本层不直接调用任何平台 API */
    this.openClub = deps.openClub || null; /* 游戏圈跳转：平台层注入，小程序端用 wx.createPageManager */
    this.share = deps.share || null; /* 分享：平台层注入，小程序端用 wx.shareAppMessage */
    this.reviveRequest = deps.reviveRequest || null; /* 平台层注入：免费复活或激励视频 */
    this.reviveIsAd = !!deps.reviveIsAd;
    this.revivePending = false;
    this.clearArmed = false;
    this.clearT = 0;
    if (this.audio.setMuted) this.audio.setMuted(!this.soundOn);
    this.state = "home";
    this.helpFrom = "home";
    this.helpScroll = 0;
    this.inputLock = 0;
    this.pressed = null;
    this.toast = {
      text: "",
      color: "",
      t: 0
    };
    this._helpLaid = null;
    this._scrollToAbout = false;
    this.aboutOffset = 0;
    this.levelRGB = hex2rgb(CONFIG.COLORS[0]);
    this.fx = makeFx();
    this.stars = [];
    for (var i = 0; i < 46; i++) {
      this.stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.random() * 1.8 + 0.5,
        a: Math.random() * 0.5 + 0.15
      });
    }
    this.resetRound();
  }
  Game.prototype.sfx = function(name) {
    if (this.soundOn) this.audio.play(name);
  };
  /* S8 一键重开：全部状态归零，尤其 dir/speed 与所有动效残留 */
  Game.prototype.resetRound = function() {
    this.rot = 0;
    this.speed = CONFIG.BASE_SPEED;
    this.dir = 1;
    this.level = 1;
    this.needles = [];
    this.shot = null;
    this.score = 0;
    this.placed = 0;
    this.riskyCount = 0;
    this.newBest = false;
    this.floats = [];
    this.particles = [];
    this.levelFlash = 0;
    this.overT = 0;
    this.overShown = false;
    this.overSub = "";
    this.reviveCount = 0;
    this.revivePending = false;
    this.runId = String(Date.now()) + "-" + Math.floor(Math.random() * 1000000);
    this.levelRGB = hex2rgb(CONFIG.COLORS[0]);
    this.fx = makeFx();
    this.clearToast();
  };
  Game.prototype.clearToast = function() {
    this.toast.text = "";
    this.toast.color = "";
    this.toast.t = 99;
  };
  Game.prototype.setToast = function(text, color) {
    this.toast.text = text;
    this.toast.color = color || CONFIG.MINT;
    this.toast.t = 0;
  };
  Game.prototype.press = function(id) {
    this.pressed = {
      id: id,
      t: 0
    };
  };
  Game.prototype.switchState = function(s) {
    if (this.state === s) return;
    var old = this.state;
    this.state = s;
    this.pressed = null;
    this.inputLock = FX.INPUT_LOCK; /* A09：转场 0–300ms 全局输入锁 */
    var fx = this.fx;
    if (s === "help" || old === "help") {
      fx.fadeT = -1;
    } else if (s === "over") {
      fx.fadeT = -1; /* 结算走 A10 卡片淡入，不做页面交叉 */
    } else {
      fx.fadeT = 0;
      fx.fadeFrom = old;
    }
  };
  Game.prototype.startGame = function() {
    this.resetRound();
    this.switchState("playing");
    this.setToast(T.toastStart, CONFIG.MINT);
    /* 同步钩子：BGM 起播留在用户手势调用链内，避开移动端自动播放限制 */
    if (this.audio.onStart) this.audio.onStart();
  };
  Game.prototype.goHome = function() {
    this.switchState("home");
    if (this.audio.onLeaveGame) this.audio.onLeaveGame();
  };
  Game.prototype.openHelp = function() {
    if (this.state === "help") return;
    this.helpFrom = this.state === "over" ? "over" : this.state === "set" ? "set" : "home";
    this.helpScroll = 0;
    this._scrollToAbout = false;
    this.seenHelp = true;
    try {
      this.storage.set(CONFIG.KEYS.seenHelp, "1");
    } catch (e) {}
    this.switchState("help");
    this.fx.showOverlay = true;
    this.fx.overlayT = 0;
    this.fx.overlayDir = 1;
  };
  Game.prototype.closeHelp = function() {
    this.switchState(this.helpFrom);
    this.fx.showOverlay = true;
    this.fx.overlayT = FX.A10_CLOSE;
    this.fx.overlayDir = -1;
  };
  Game.prototype.toggleSound = function() {
    this.soundOn = !this.soundOn;
    try {
      this.storage.set(CONFIG.KEYS.sound, this.soundOn ? "1" : "0");
    } catch (e) {}
    if (this.audio.setMuted) this.audio.setMuted(!this.soundOn);
    if (this.soundOn) {
      this.audio.ensure();
      this.sfx("ui");
    }
  };
  /* ---------------- v0.2 三个系统：震动 / 排行榜 / 成就 ---------------- */
  Game.prototype.toggleVibrate = function() {
    this.vibrateOn = !this.vibrateOn;
    try {
      this.storage.set(CONFIG.KEYS.vibrate, this.vibrateOn ? "1" : "0");
    } catch (e) {}
    if (this.vibrateOn && this.haptics) this.haptics("light");
    this.sfx("ui");
  };
  /* 本局成绩落盘：只留最近 20 条，展示时再排序取前 5 */
  Game.prototype.recordRun = function() {
    var rec = {
      id: this.runId,
      s: this.score,
      p: this.placed,
      l: this.level,
      t: Date.now()
    };
    var index = -1;
    for (var i = 0; i < this.runs.length; i++) {
      if (this.runs[i] && this.runs[i].id === this.runId) {
        index = i;
        break;
      }
    }
    if (index >= 0) this.runs[index] = rec;
    else this.runs.push(rec);
    if (this.runs.length > 20) this.runs = this.runs.slice(this.runs.length - 20);
    try {
      this.storage.set(CONFIG.KEYS.runs, JSON.stringify(this.runs));
    } catch (e) {}
  };
  Game.prototype.canRevive = function() {
    return this.state === "over" && this.reviveCount < CONFIG.MAX_REVIVES;
  };
  Game.prototype.revivesLeft = function() {
    return Math.max(0, CONFIG.MAX_REVIVES - this.reviveCount);
  };
  Game.prototype.tryRevive = function() {
    if (!this.canRevive() || this.revivePending) return;
    this.revivePending = true;
    var _$self = this,
      settled = false,
      requestRunId = this.runId;
    var done = function done(ok) {
      if (settled) return;
      settled = true;
      _$self.revivePending = false;
      if (_$self.runId !== requestRunId || _$self.state !== "over") return;
      if (ok && _$self.canRevive()) _$self.reviveNow();
      else if (!ok) _$self.setToast(T.reviveFail, CONFIG.RED);
    };
    if (this.reviveRequest) {
      try {
        this.reviveRequest(done);
      } catch (e) {
        done(false);
      }
    } else {
      done(true);
    }
  };
  Game.prototype.reviveNow = function() {
    if (!this.canRevive()) return false;
    this.reviveCount++;
    this.revivePending = false;
    /* 保留已插针、分数、关卡与速度，只给发射口腾出安全区。 */
    var keep = [],
      nearest = -1,
      minD = TAU,
      i;
    for (i = 0; i < this.needles.length; i++) {
      var dist = angleDiff(this.needles[i].a + this.rot, PORT);
      if (dist < minD) {
        minD = dist;
        nearest = i;
      }
      if (dist >= CONFIG.REVIVE_CLEAR_GAP) keep.push(this.needles[i]);
    }
    if (keep.length === this.needles.length && nearest >= 0) {
      this.needles.splice(nearest, 1);
    } else {
      this.needles = keep;
    }
    this.shot = null;
    this.overT = 0;
    this.overShown = false;
    this.overSub = "";
    this.particles = [];
    this.floats = [];
    this.levelFlash = 0;
    this.fx.shakeT = -1;
    this.fx.shakeDX = 0;
    this.fx.shakeDY = 0;
    this.fx.cardT = -1;
    this.switchState("playing");
    this.fx.haloT = 0;
    this.fx.diskFlash = FX.DISK_FLASH;
    this.setToast(T.reviveToast, CONFIG.MINT);
    this.sfx(CONFIG.SFX.level);
    if (this.vibrateOn && this.haptics) this.haptics("medium");
    if (this.audio.onStart) this.audio.onStart();
    return true;
  };
  Game.prototype.unlock = function(id) {
    if (this.achv[id]) return false;
    var name = id,
      i;
    for (i = 0; i < CONFIG.ACHV.length; i++)
      if (CONFIG.ACHV[i].id === id) name = CONFIG.ACHV[i].name;
    this.achv[id] = Date.now();
    try {
      this.storage.set(CONFIG.KEYS.achv, JSON.stringify(this.achv));
    } catch (e) {}
    this.setToast(T.achvToast.replace("{name}", name), CONFIG.AMBER);
    this.sfx(CONFIG.SFX.level);
    return true;
  };
  /* 每插一根就判一次；条件全从当前局状态推导，不额外记隐藏状态 */
  Game.prototype.checkAchv = function() {
    if (this.placed >= 1) this.unlock("a_first");
    if (this.score >= 5) this.unlock("a_5");
    if (this.level >= 2) this.unlock("a_lv2");
    if (this.riskyCount >= 3) this.unlock("a_risky3");
    if (this.level >= CONFIG.REVERSE_LEVEL && this.placed - (this.level - 1) * CONFIG.PER_LEVEL >= 3) this.unlock("a_rev");
    if (this.score >= 10) this.unlock("a_10");
  };
  /* 清除记录：两段确认，3 秒内没跟第二次就自动解除（防误触） */
  Game.prototype.clearRecords = function() {
    if (this.clearArmed) {
      this.best = 0;
      this.runs = [];
      this.achv = {};
      this.newBest = false;
      try {
        this.storage.set(CONFIG.KEYS.best, "0");
        this.storage.set(CONFIG.KEYS.runs, "[]");
        this.storage.set(CONFIG.KEYS.achv, "{}");
      } catch (e) {}
      this.clearArmed = false;
      this.clearT = 0;
      this.setToast(T.clearedToast, CONFIG.MINT);
      this.sfx("ui");
    } else {
      this.clearArmed = true;
      this.clearT = 0;
      this.sfx("ui");
    }
  };
  Game.prototype.action = function(id) {
    switch (id) {
      case "start":
      case "again":
        this.sfx("ui");
        this.startGame();
        break;
      case "revive":
        this.sfx("ui");
        this.tryRevive();
        break;
      case "home":
        this.sfx("ui");
        this.goHome();
        break;
      case "help":
        this.sfx("ui");
        this.openHelp();
        break;
      case "about":
        this.sfx("ui");
        this.openHelp();
        this._scrollToAbout = true;
        break;
      case "closeHelp":
        this.sfx("ui");
        this.closeHelp();
        break;
      case "sound":
        this.toggleSound();
        break;
      case "vibrate":
        this.toggleVibrate();
        break;
      case "clear":
        this.clearRecords();
        break;
      case "rank":
        this.sfx("ui");
        this.switchState("rank");
        break;
      case "achv":
        this.sfx("ui");
        this.switchState("achv");
        break;
      case "set":
        this.sfx("ui");
        this.switchState("set");
        break;
      case "club":
        this.sfx("ui");
        if (this.openClub) this.openClub();
        else this.setToast(T.clubTip, CONFIG.SUB);
        break;
      case "share":
        this.sfx("ui");
        if (this.share) this.share();
        else this.setToast(T.shareTip, CONFIG.SUB);
        break;
      case "back":
        this.sfx("ui");
        this.goHome();
        break;
    }
  };
  /* ---------------- S5 判定 / S6 计分关卡（与原型逐行一致）---------------- */
  Game.prototype.fire = function() {
    if (this.state !== "playing" || this.shot) return;
    var minD = TAU;
    for (var i = 0; i < this.needles.length; i++) {
      minD = Math.min(minD, angleDiff(this.needles[i].a + this.rot, PORT));
    }
    if (minD < CONFIG.HIT_GAP) {
      this.fail();
      return;
    }
    var risky = this.needles.length > 0 && minD < CONFIG.RISK_GAP;
    /* 点击瞬间锁定圆盘角度；发射动画只是视觉补间、不参与判定 */
    this.shot = {
      a: PORT - this.rot,
      risky: risky,
      t: 0
    };
    this.placed++;
    if (risky) this.riskyCount++;
    this.score += risky ? 2 : 1;
    if (this.score > this.best) {
      this.best = this.score;
      this.newBest = true;
      try {
        this.storage.set(CONFIG.KEYS.best, String(this.best));
      } catch (e) {}
    }
    if (this.placed > CONFIG.WARMUP) this.speed = Math.min(CONFIG.MAX_SPEED, this.speed + CONFIG.STEP_SPEED);
    /* 全部反馈 t=0ms 同帧起 */
    this.sfx(CONFIG.SFX.fire);
    var fx = this.fx;
    fx.numT = 0; /* A05 */
    fx.riskyMix = 0; /* A04 双图交叉淡入 */
    if (risky) fx.flashT = 0; /* A04 闪光 */
    if (this.placed % CONFIG.PER_LEVEL === 0) {
      this.level++;
      this.speed = Math.min(CONFIG.MAX_SPEED, this.speed + CONFIG.LEVEL_BONUS);
      /* A07 唯一裁决：此刻立即反转，绝不延后 */
      if (this.level >= CONFIG.REVERSE_LEVEL) this.dir *= -1;
      fx.colorFrom = this.levelRGB.slice();
      fx.colorTo = hex2rgb(CONFIG.COLORS[(this.level - 1) % CONFIG.COLORS.length]);
      fx.colorT = 0; /* A06 RGB 插值 0.25s */
      fx.haloT = 0;
      fx.diskFlash = FX.DISK_FLASH;
      if (this.level >= CONFIG.REVERSE_LEVEL) {
        fx.sweepT = 0;
        fx.sweepDir = this.dir;
        fx.hintT = 0; /* 翻转后 0.5s 指示 */
      }
      this.sfx(CONFIG.SFX.level);
      this.setToast("第 " + this.level + " 关 \xb7 " + (this.dir < 0 ? "反向旋转" : "加速了"), CONFIG.COLORS[(this.level - 1) % CONFIG.COLORS.length]);
    } else {
      this.sfx(risky ? CONFIG.SFX.risky : CONFIG.SFX.hit);
    }
    /* A03 飘字生成位置 (525,560) */
    this.floats.push({
      txt: risky ? "险！+2" : "+1",
      x: CX + R * 0.75,
      y: CY - R * 0.45,
      t: 0,
      color: risky ? CONFIG.AMBER : CONFIG.MINT,
      risky: risky
    });
    if (this.placed === CONFIG.WARMUP) this.setToast(T.toastWarmup, CONFIG.AMBER);
    /* v0.2：插针触感 + 成就即时判定（每根针就判，不等结算） */
    if (this.vibrateOn && this.haptics) this.haptics("light");
    this.checkAchv();
  };
  Game.prototype.fail = function() {
    this.switchState("over");
    this.sfx(CONFIG.SFX.fail);
    this.clearToast();
    this.fx.shakeT = 0;
    this.fx.shakeDX = 0;
    this.fx.shakeDY = 0;
    /* A08：30 粒子、life 上限 0.55s，430ms 后只剩 <=120ms 纯淡出 */
    for (var i = 0; i < 30; i++) {
      var a = Math.random() * TAU;
      this.particles.push({
        x: CX + Math.cos(a) * R,
        y: CY + Math.sin(a) * R,
        vx: Math.cos(a) * (60 + Math.random() * 150),
        vy: Math.sin(a) * (60 + Math.random() * 150),
        t: 0,
        life: FX.PARTICLE_LIFE
      });
    }
    this.recordRun();
    if (this.vibrateOn && this.haptics) this.haptics("medium");
    var rings = Math.floor(this.placed / CONFIG.RING_SIZE);
    this.overSub = this.newBest ? T.newBest : this.placed < 4 ? "再看准一点，空档比看上去宽。" : rings === 0 ? "再插 " + (CONFIG.RING_SIZE - this.placed) + " 根就能稳住星环。" : rings === 1 ? "稳住 1 个星环了，再来一次。" : "稳住 " + rings + " 个星环，手感很稳。";
    this.overT = 0;
    this.overShown = false;
    if (this.audio.onFail) this.audio.onFail(); /* BGM 0.15s 淡出 */
  };
  /* P0 满环清零：插满 RING_SIZE 根即稳住星环，清空盘面重来。
   * placed / level / speed 全部累计不重置——空间清空了，但转得更快、方向照反转，
   * 核心难度曲线与判定口径一个不动。加分走正常计分路径并即时刷 best。 */
  Game.prototype.clearRing = function() {
    this.needles.length = 0;
    this.score += CONFIG.RING_BONUS;
    if (this.score > this.best) {
      this.best = this.score;
      this.newBest = true;
      try {
        this.storage.set(CONFIG.KEYS.best, String(this.best));
      } catch (e) {}
    }
    this.sfx(CONFIG.SFX.level);
    var fx = this.fx;
    fx.haloT = 0;
    fx.diskFlash = FX.DISK_FLASH;
    if (this.vibrateOn && this.haptics) this.haptics("medium");
    /* 先判成就，再设满环提示——避免成就 toast 抢走这次的星环稳定反馈 */
    this.checkAchv();
    this.setToast(T.ringClear.replace("{n}", CONFIG.RING_BONUS), CONFIG.MINT);
    this.floats.push({
      txt: "+" + CONFIG.RING_BONUS,
      x: CX,
      y: CY - R * 0.7,
      t: 0,
      color: CONFIG.MINT,
      risky: false
    });
    /* 24 粒星尘沿环圈散开，复用 A08 粒子系统，不引入新机制 */
    for (var i = 0; i < 24; i++) {
      var a = Math.random() * TAU;
      this.particles.push({
        x: CX + Math.cos(a) * R,
        y: CY + Math.sin(a) * R,
        vx: Math.cos(a) * (55 + Math.random() * 110),
        vy: Math.sin(a) * (55 + Math.random() * 110),
        t: 0,
        life: FX.PARTICLE_LIFE
      });
    }
  };
  /* ---------------- S1 主循环 / 全部动效计时 ---------------- */
  Game.prototype.update = function(dt) {
    dt = Math.max(0, Math.min(0.05, dt || 0));
    var fx = this.fx;
    if (this.state === "playing") this.rot += this.speed * this.dir * dt;
    else if (this.state === "over") this.rot += this.speed * this.dir * dt * 0.12;
    if (this.shot) {
      this.shot.t += dt / CONFIG.SHOT_TIME;
      if (this.shot.t >= 1) {
        this.needles.push({
          a: this.shot.a,
          risky: this.shot.risky
        });
        this.shot = null;
        /* 满环清零：针真正落地后才计数，避开发射动画时序错位 */
        if (this.needles.length >= CONFIG.RING_SIZE) this.clearRing();
      }
    }
    /* A01 按钮：0.12s 按下 + 0.15s 回弹 */
    if (this.pressed) {
      this.pressed.t += dt;
      if (this.pressed.t >= FX.A01_TOTAL) this.pressed = null;
    }
    this.inputLock = Math.max(0, this.inputLock - dt);
    /* A02 / A04 / A05 / A06 / A07 计时器 */
    fx.numT = tick(fx.numT, dt, FX.A05);
    fx.flashT = tick(fx.flashT, dt, FX.A04);
    if (fx.riskyMix < 1) fx.riskyMix = Math.min(1, fx.riskyMix + dt / FX.A04_MIX);
    fx.haloT = tick(fx.haloT, dt, FX.A06);
    fx.diskFlash = fx.haloT >= 0 ? FX.DISK_FLASH * (1 - EASE.easeOut(clamp(fx.haloT / FX.A06, 0, 1))) : 0;
    fx.colorT = tick(fx.colorT, dt, FX.A06_COLOR);
    if (fx.colorT >= 0 && fx.colorFrom && fx.colorTo) {
      this.levelRGB = lerpRGB(fx.colorFrom, fx.colorTo, EASE.easeInOut(clamp(fx.colorT / FX.A06_COLOR, 0, 1)));
    } else if (fx.colorT < 0 && fx.colorTo) {
      this.levelRGB = fx.colorTo.slice();
      fx.colorTo = null;
    }
    fx.sweepT = tick(fx.sweepT, dt, FX.A07);
    fx.hintT = tick(fx.hintT, dt, FX.A07);
    fx.fadeT = tick(fx.fadeT, dt, FX.A09);
    /* A08 震动：只作用圆盘层，HUD 不动 */
    if (fx.shakeT >= 0) {
      var st = fx.shakeT;
      fx.shakeDX = 6 * Math.exp(-8 * st) * Math.sin(TAU * 7 * st);
      fx.shakeDY = 3 * Math.exp(-8 * st) * Math.sin(TAU * 9 * st + 1);
      fx.shakeT += dt;
      if (fx.shakeT >= FX.A08_SHAKE) {
        fx.shakeT = -1;
        fx.shakeDX = 0;
        fx.shakeDY = 0;
      }
    }
    /* P4 覆盖层 / A10 卡片 */
    if (fx.showOverlay) {
      if (fx.overlayDir > 0) fx.overlayT = Math.min(FX.A09, fx.overlayT + dt);
      else {
        fx.overlayT -= dt;
        if (fx.overlayT <= 0) {
          fx.overlayT = 0;
          fx.showOverlay = false;
        }
      }
    }
    fx.cardT = tick(fx.cardT, dt, FX.A10);
    if (this.toast.text) {
      this.toast.t += dt;
      if (this.toast.t > FX.TOAST) this.clearToast();
    }
    /* 清除记录的两段确认 3 秒后自动失效 */
    if (this.clearArmed) {
      this.clearT += dt;
      if (this.clearT > 3) {
        this.clearArmed = false;
        this.clearT = 0;
      }
    }
    var i, p;
    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 180 * dt;
      if (p.t >= p.life) this.particles.splice(i, 1);
    }
    for (i = this.floats.length - 1; i >= 0; i--) {
      this.floats[i].t += dt;
      if (this.floats[i].t >= FX.A03) this.floats.splice(i, 1);
    }
    this.levelFlash = fx.diskFlash;
    /* 撞针 430ms 后出结算：清空残留飘字/粒子/提示，并启动 A10 卡片淡入 */
    if (this.state === "over" && !this.overShown) {
      this.overT += dt;
      if (this.overT >= FX.CARD_DELAY) {
        this.overShown = true;
        this.floats = [];
        this.particles = [];
        this.levelFlash = 0;
        this.clearToast();
        fx.cardT = 0;
      }
    }
  };
  Game.prototype.scrollHelp = function(dy) {
    this.helpScroll = clamp(this.helpScroll + dy, 0, UI.helpMaxScroll(this));
  };
  /* ===================================================================
   * UI —— 四页布局与按钮热区（设计稿坐标，热区均 >= 88x88）
   * =================================================================== */
  var UI = {};
  UI.buttons = function(game) {
    var s = game.state;
    if (s === "home") return [{
        id: "start",
        x: 145,
        y: 650,
        w: 460,
        h: 110,
        label: T.start,
        kind: "primary"
      },
      {
        id: "rank",
        x: 145,
        y: 790,
        w: 460,
        h: 100,
        label: T.rankEntry,
        kind: "ghost"
      },
      {
        id: "achv",
        x: 145,
        y: 905,
        w: 460,
        h: 100,
        label: T.achvEntry,
        kind: "ghost"
      },
      {
        id: "help",
        x: 145,
        y: 1020,
        w: 460,
        h: 110,
        label: T.help,
        kind: "ghost"
      },
      {
        id: "club",
        x: 145,
        y: 1150,
        w: 460,
        h: 100,
        label: T.clubEntry,
        kind: "pill"
      },
      {
        id: "set",
        x: 145,
        y: 1265,
        w: 460,
        h: 100,
        label: T.setEntry,
        kind: "pill"
      }
    ];
    if (s === "over") {
      if (!game.overShown) return [];
      if (game.canRevive()) return [{
          id: "revive",
          x: 145,
          y: 930,
          w: 460,
          h: 104,
          label: game.revivePending ? T.reviveLoading : (game.reviveIsAd ? T.reviveAd : T.reviveFree) + "（" + game.revivesLeft() + "）",
          kind: "primary"
        },
        {
          id: "again",
          x: 145,
          y: 1048,
          w: 460,
          h: 100,
          label: T.again,
          kind: "ghost"
        },
        {
          id: "share",
          x: 145,
          y: 1165,
          w: 220,
          h: 100,
          label: T.shareBtn,
          kind: "ghost"
        },
        {
          id: "help",
          x: 385,
          y: 1165,
          w: 220,
          h: 100,
          label: T.overHelp,
          kind: "ghost"
        },
        {
          id: "home",
          x: 145,
          y: 1270,
          w: 460,
          h: 100,
          label: T.backHome,
          kind: "ghost"
        }
      ];
      return [{
          id: "again",
          x: 145,
          y: 930,
          w: 460,
          h: 100,
          label: T.again,
          kind: "primary"
        },
        {
          id: "share",
          x: 145,
          y: 1044,
          w: 460,
          h: 100,
          label: T.shareBtn,
          kind: "ghost"
        },
        {
          id: "help",
          x: 145,
          y: 1158,
          w: 460,
          h: 100,
          label: T.overHelp,
          kind: "ghost"
        },
        {
          id: "home",
          x: 145,
          y: 1272,
          w: 460,
          h: 100,
          label: T.backHome,
          kind: "ghost"
        }
      ];
    }
    if (s === "help") return [{
      id: "closeHelp",
      x: 145,
      y: 1350,
      w: 460,
      h: 110,
      label: T.closeHelp,
      kind: "primary"
    }];
    if (s === "set") return [{
        id: "sound",
        x: 145,
        y: 400,
        w: 460,
        h: 100,
        label: game.soundOn ? T.setSoundOn : T.setSoundOff,
        kind: "ghost"
      },
      {
        id: "vibrate",
        x: 145,
        y: 520,
        w: 460,
        h: 100,
        label: game.vibrateOn ? T.setVibrateOn : T.setVibrateOff,
        kind: "ghost"
      },
      {
        id: "clear",
        x: 145,
        y: 640,
        w: 460,
        h: 100,
        label: game.clearArmed ? T.setClearConfirm : T.setClear,
        kind: "ghost"
      },
      {
        id: "about",
        x: 145,
        y: 760,
        w: 460,
        h: 100,
        label: T.setAbout,
        kind: "ghost"
      },
      {
        id: "back",
        x: 145,
        y: 1350,
        w: 460,
        h: 110,
        label: T.back,
        kind: "primary"
      }
    ];
    if (s === "rank" || s === "achv") return [{
      id: "back",
      x: 145,
      y: 1350,
      w: 460,
      h: 110,
      label: T.back,
      kind: "primary"
    }];
    return [];
  };
  /* 排行榜：按分数降序，同分取更晚的一局，只展示前 5 */
  UI.topRuns = function(game) {
    var arr = (game.runs || []).slice();
    arr.sort(function(a, b) {
      return b.s - a.s || b.t - a.t;
    });
    return arr.slice(0, 5);
  };
  UI.achvCount = function(game) {
    var n = 0;
    for (var i = 0; i < CONFIG.ACHV.length; i++)
      if (game.achv[CONFIG.ACHV[i].id]) n++;
    return n;
  };
  UI.hit = function(game, x, y) {
    var bs = UI.buttons(game);
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
    }
    return null;
  };
  UI.HELP_LINES = [{
      t: "h2",
      s: "一、玩法"
    },
    {
      t: "li",
      s: "屏幕中央有一个持续旋转的星环，正下方是待发射的能量针。"
    },
    {
      t: "li",
      s: "单指点击屏幕任意位置即可发射一根针，针会钉在星环上并随星环一起旋转。"
    },
    {
      t: "li",
      s: "如果点击时那个位置已经有针，就会撞针，本局结束。"
    },
    {
      t: "li",
      s: "点击的瞬间就决定了针的位置，发射动画只是表现，不需要预判提前量。"
    },
    {
      t: "h2",
      s: "二、计分与关卡"
    },
    {
      t: "li",
      s: "每成功插入一根针 +1 分。"
    },
    {
      t: "li",
      s: "贴着已有的针擦过去算「险过」，+2 分。"
    },
    {
      t: "li",
      s: "每 8 根进一关，星环随之加速并换色。"
    },
    {
      t: "li",
      s: "从第 3 关起，星环会改变旋转方向。"
    },
    {
      t: "li",
      s: "每局最多复活 3 次；复活会清掉发射口附近的针，并保留当前分数。"
    },
    {
      t: "h2",
      s: "三、小提示"
    },
    {
      t: "p",
      s: "针越密，可用空档越窄。想拿高分就得敢于贴着已有的针下手。"
    },
    {
      t: "p",
      s: "速度会越来越快，与其盯着针，不如盯住针与针之间的缝隙。"
    },
    {
      t: "h2",
      s: "四、设置与隐私"
    },
    {
      t: "p",
      s: "音效可在首页开关，选择会记在本机。"
    },
    {
      t: "p",
      s: "《星环穿刺》为免费单机游戏，不含账号、不含联网、不含广告与内购。"
    },
    {
      t: "p",
      s: "隐私说明：本作不收集、不上传任何个人信息；最高分、音效开关、是否已读说明仅保存在本机存储中，卸载或清除数据即消失。"
    }
  ];
  UI.HELP_VIEW = {
    x: 85,
    y: 310,
    w: 580,
    h: 1010
  };
  UI.layoutHelp = function(ctx, game) {
    if (game._helpLaid) return game._helpLaid;
    var lines = [],
      y = 0;
    ctx.save();
    for (var i = 0; i < UI.HELP_LINES.length; i++) {
      var L = UI.HELP_LINES[i],
        isH2 = L.t === "h2";
      var fs = isH2 ? CONFIG.F_BODY : CONFIG.F_AUX;
      var indent = L.t === "li" ? 30 : 0;
      ctx.font = (isH2 ? "800 " : "400 ") + fs + "px " + CONFIG.FONT;
      var wrapped = wrapText(ctx, (L.t === "li" ? "\xb7 " : "") + L.s, UI.HELP_VIEW.w - indent);
      var lh = isH2 ? 52 : 42;
      if (isH2) y += 18;
      for (var j = 0; j < wrapped.length; j++) {
        lines.push({
          s: wrapped[j],
          t: L.t,
          fs: fs,
          x: UI.HELP_VIEW.x + indent,
          y: UI.HELP_VIEW.y + y
        });
        y += lh;
      }
      if (L.s.indexOf("四、设置与隐私") >= 0) game.aboutOffset = Math.max(0, y - UI.HELP_VIEW.h + 90);
      y += 12;
    }
    ctx.restore();
    game._helpLaid = {
      lines: lines,
      total: y
    };
    return game._helpLaid;
  };
  UI.helpMaxScroll = function(game) {
    return game._helpLaid ? Math.max(0, game._helpLaid.total - UI.HELP_VIEW.h) : 0;
  };
  /* ===================================================================
   * Painter —— 全部 Canvas 2D 绘制（750x1624 设计稿坐标）
   * =================================================================== */
  function Painter() {
    this._bg = null;
    this._glow = null;
    this.images = {};
  }
  Painter.prototype.setImages = function(map) {
    this.images = map || {};
  };
  Painter.prototype.img = function(k) {
    return this.images && this.images[k];
  };
  Painter.prototype.draw = function(ctx, game) {
    ctx.clearRect(0, 0, W, H);
    var fx = game.fx;
    /* 背景：渐变底 + 首页底图按权重交叉（A09 页面转场） */
    this.drawGradientBg(ctx);
    var base = game.state === "help" ? game.helpFrom : game.state;
    var p = fx.fadeT >= 0 ? clamp(fx.fadeT / FX.A09, 0, 1) : 1;
    var oldA = fx.fadeT >= 0 ? 1 - EASE.easeIn(p) : 0;
    var newA = fx.fadeT >= 0 ? EASE.easeOut(clamp((fx.fadeT - FX.A09_DELAY) / FX.A09_NEW, 0, 1)) : 1;
    var homeW = base === "home" ? newA : fx.fadeFrom === "home" ? oldA : 0;
    if (homeW > 0) this.drawHomeBg(ctx, homeW);
    /* 底图已烧进星点，首页有底图时不再叠代码星点 */
    if (!(base === "home" && this.img("home_bg"))) this.drawStars(ctx, game);
    /* 游戏内容 */
    var showGame = game.state === "playing" || game.state === "over" || game.state === "help" && game.helpFrom === "over";
    if (showGame) this.drawGame(ctx, game);
    /* 页面静态 UI：A09 旧页淡出 + 新页淡入（旧页不带按钮，避免重影） */
    if (fx.fadeT >= 0 && fx.fadeFrom) this.drawScreen(ctx, game, fx.fadeFrom, oldA, false);
    this.drawScreen(ctx, game, game.state, newA, !fx.showOverlay);
    if (fx.showOverlay) this.drawHelpOverlay(ctx, game);
    this.drawToast(ctx, game);
    this.drawHint(ctx, game);
  };
  Painter.prototype.drawGradientBg = function(ctx) {
    if (!this._bg) {
      this._bg = ctx.createRadialGradient(CX, H * 0.34, 0, CX, H * 0.34, H * 0.95);
      this._bg.addColorStop(0, "#1b2454");
      this._bg.addColorStop(0.45, "#101638");
      this._bg.addColorStop(1, "#080c1e");
    }
    ctx.fillStyle = this._bg;
    ctx.fillRect(0, 0, W, H);
  };
  Painter.prototype.drawHomeBg = function(ctx, alpha) {
    var im = this.img("home_bg");
    if (!im) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.drawImage(im, 0, 0, IMG.home_bg[0], IMG.home_bg[1], 0, 0, W, H);
    ctx.restore();
  };
  Painter.prototype.drawStars = function(ctx, game) {
    for (var i = 0; i < game.stars.length; i++) {
      var s = game.stars[i];
      ctx.globalAlpha = s.a;
      ctx.fillStyle = "#cdd8ff";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  /* ---- 游戏内容（含 A02–A08 全部 Canvas 动效） ---- */
  Painter.prototype.drawGame = function(ctx, game) {
    var col = rgbCSS(game.levelRGB),
      fx = game.fx;
    var loadY = CY + R + CONFIG.LOAD_GAP;
    /* A02 发射轨道 */
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.lineWidth = 1;
    ctx.setLineDash([
      4,
      7
    ]);
    ctx.beginPath();
    ctx.moveTo(CX, CY + R + 6);
    ctx.lineTo(CX, Math.min(H - CONFIG.SAFE_BOTTOM, loadY + NL + 46));
    ctx.stroke();
    ctx.setLineDash([]);
    /* 光晕 */
    if (!this._glow) {
      this._glow = ctx.createRadialGradient(CX, CY, 0, CX, CY, R * 2.4);
      this._glow.addColorStop(0, "rgba(84,230,210,.10)");
      this._glow.addColorStop(1, "rgba(84,230,210,0)");
    }
    ctx.fillStyle = this._glow;
    ctx.beginPath();
    ctx.arc(CX, CY, R * 2.1, 0, TAU);
    ctx.fill();
    /* A06 底盘微闪（alpha 峰值 0.22） */
    if (fx.diskFlash > 0) {
      ctx.save();
      ctx.globalAlpha = fx.diskFlash;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(CX, CY, R * 2.1, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    /* A08 震动只包圆盘层，HUD 不包 */
    ctx.save();
    ctx.translate(fx.shakeDX, fx.shakeDY);
    /* 星环：底图整体随 rot 旋转，中心透明洞留给针数 */
    var ring = this.img("game_ringcore");
    if (ring) {
      ctx.save();
      ctx.translate(CX, CY);
      ctx.rotate(game.rot);
      ctx.drawImage(ring, -IMG.game_ringcore[0] / 2, -IMG.game_ringcore[1] / 2, IMG.game_ringcore[0], IMG.game_ringcore[1]);
      ctx.restore();
    } else {
      ctx.fillStyle = "rgba(16,22,54,.96)";
      ctx.beginPath();
      ctx.arc(CX, CY, R - 5, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.10)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(CX, CY, R * 0.62, 0, TAU);
      ctx.stroke();
    }
    /* A06 关卡换色：代码描边（RGB 插值），不改底图、不叠 tint */
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(6, R * 0.075);
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(CX, CY, R - 2, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
    /* 方案 A：常驻方向标识由底图静态弧提供，这里不再画第二段刻度弧 */
    /* A07：翻转后 0.5s 半透明冷白高亮扫动光带（叠在底图弧上，不新增常驻弧） */
    if (fx.sweepT >= 0) {
      var sp = clamp(fx.sweepT / FX.A07, 0, 1),
        se = EASE.easeInOut(sp);
      var start = game.rot + fx.sweepDir * Math.PI * se;
      ctx.save();
      ctx.globalAlpha = 0.45 * (1 - EASE.easeIn(sp));
      ctx.strokeStyle = "rgba(242,245,255,.9)";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(CX, CY, R * 0.62, start, start + Math.PI / 3);
      ctx.stroke();
      ctx.restore();
    }
    /* 已插入的针（普通/险过换图；第三参是 alpha，第五参才决定用哪张图） */
    for (var j = 0; j < game.needles.length; j++) {
      this.drawNeedleAt(ctx, game.needles[j].a + game.rot, 1, 0, game.needles[j].risky);
    }
    /* A02 飞行针 / A04 双图交叉淡入；待发针与发射起点完全重合 gap=46 */
    if (game.shot) {
      var off = CONFIG.LOAD_GAP * (1 - game.shot.t);
      if (game.shot.risky) {
        this.drawNeedleAt(ctx, PORT, 1 - fx.riskyMix, off, false);
        this.drawNeedleAt(ctx, PORT, fx.riskyMix, off, true);
      } else this.drawNeedleAt(ctx, PORT, 1, off, false);
    } else if (game.state === "playing") {
      this.drawNeedleAt(ctx, PORT, 1, CONFIG.LOAD_GAP, false);
    }
    /* 中心针数（A05 弹跳只作用数字本体） */
    var numScale = 1;
    if (fx.numT >= 0) {
      var np = clamp(fx.numT / FX.A05, 0, 1);
      numScale = np <= 0.4 ? 1 + 0.2 * EASE.easeOut(np / 0.4) : 1 + 0.2 * (1 - EASE.easeIn((np - 0.4) / 0.6));
    }
    ctx.fillStyle = CONFIG.INK;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.save();
    ctx.translate(CX, CY - R * 0.03);
    ctx.scale(numScale, numScale);
    ctx.font = "800 " + Math.round(R * 0.62) + "px " + CONFIG.FONT;
    ctx.fillText(String(game.placed), 0, 0);
    ctx.restore();
    ctx.fillStyle = "rgba(154,166,207,.9)";
    ctx.font = "500 " + Math.max(10, Math.round(R * 0.14)) + "px " + CONFIG.FONT;
    ctx.fillText("根针", CX, CY + R * 0.32);
    ctx.restore(); /* 震动层结束 */
    /* A06 扩散光环 */
    if (fx.haloT >= 0) {
      var hp = clamp(fx.haloT / FX.A06, 0, 1),
        he = EASE.easeOut(hp);
      ctx.save();
      ctx.globalAlpha = 0.7 * (1 - he);
      ctx.strokeStyle = col;
      ctx.lineWidth = 8 - 6 * he;
      ctx.beginPath();
      ctx.arc(CX, CY, R * (1 + 0.5 * he), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    /* A04 险过闪光（圆心 375,850） */
    if (fx.flashT >= 0) {
      var fp = clamp(fx.flashT / FX.A04, 0, 1),
        fe = EASE.easeOut(fp);
      ctx.save();
      ctx.globalAlpha = 1 - fe;
      ctx.strokeStyle = CONFIG.AMBER;
      ctx.lineWidth = 6 - 5 * fe;
      ctx.beginPath();
      ctx.arc(CX, 850, 56 * (0.7 + 0.9 * fe), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    /* A08 粒子（30 个批量 Canvas 绘制，不铺 DOM 节点） */
    for (var k = 0; k < game.particles.length; k++) {
      var pt = game.particles[k];
      ctx.globalAlpha = Math.max(0, 1 - pt.t / pt.life);
      ctx.fillStyle = k % 3 === 0 ? CONFIG.RED : col;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.2, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    /* A03 飘字：前 500ms 恒 1 上浮 40px，后 400ms 淡出再飘 6px */
    for (var m = 0; m < game.floats.length; m++) {
      var f = game.floats[m],
        ft = f.t,
        fy, fa, fs = 1;
      if (ft <= 0.5) {
        fy = f.y - 40 * EASE.easeOut(ft / 0.5);
        fa = 1;
      } else {
        var u = (ft - 0.5) / 0.4;
        fy = f.y - 40 - 6 * EASE.easeOut(u);
        fa = 1 - u;
      }
      if (f.risky) fs = 1.18 - 0.18 * EASE.easeOutBack(clamp(ft / 0.15, 0, 1));
      ctx.save();
      ctx.globalAlpha = clamp(fa, 0, 1);
      ctx.translate(f.x, fy);
      ctx.scale(fs, fs);
      drawText(ctx, f.txt, 0, 0, CONFIG.F_BODY, f.color, "center", "800");
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };
  /* 针：优先 PNG 换图；图片未加载时退回代码线条（占位降级，不黑屏）
   alpha = 不透明度（A04 交叉淡入用），extraR = 相对 R 的额外半径（待发/飞行针），
   risky = 是否使用 game_needle_risky.png（换图变色，不对 PNG 做 tint） */
  Painter.prototype.drawNeedleAt = function(ctx, ang, alpha, extraR, risky) {
    if (alpha <= 0) return;
    var useRisky = !!risky;
    var im = useRisky ? this.img("game_needle_risky") : this.img("game_needle");
    var k = CONFIG.NEEDLE_K;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    if (im) {
      ctx.translate(CX, CY);
      ctx.rotate(ang - Math.PI / 2);
      ctx.drawImage(im, -12 * k, R + (extraR || 0) - 8 * k, IMG.game_needle[0] * k, IMG.game_needle[1] * k);
    } else {
      var c = Math.cos(ang),
        s = Math.sin(ang),
        r0 = R + (extraR || 0);
      ctx.strokeStyle = useRisky ? CONFIG.AMBER : "rgba(238,244,255,.95)";
      ctx.lineWidth = Math.max(4, R * 0.048);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(CX + r0 * c, CY + r0 * s);
      ctx.lineTo(CX + (r0 + NL) * c, CY + (r0 + NL) * s);
      ctx.stroke();
      ctx.fillStyle = useRisky ? CONFIG.AMBER : "#ffffff";
      ctx.beginPath();
      ctx.arc(CX + r0 * c, CY + r0 * s, Math.max(2.6, R * 0.028), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  };
  /* ---- 页面分派（A09 交叉淡入：旧页不带按钮） ---- */
  Painter.prototype.drawScreen = function(ctx, game, st, alpha, withButtons) {
    st = st === "help" ? game.helpFrom : st;
    if (st === "home") this.drawHome(ctx, game, alpha, withButtons);
    else if (st === "playing") this.drawHud(ctx, game, alpha);
    else if (st === "over" && game.overShown) this.drawOver(ctx, game, alpha, withButtons);
    else if (st === "set") this.drawSet(ctx, game, alpha, withButtons);
    else if (st === "rank") this.drawRank(ctx, game, alpha, withButtons);
    else if (st === "achv") this.drawAchv(ctx, game, alpha, withButtons);
  };
  /* 三个系统页共用的页头：大标题 + 一行辅助说明 */
  Painter.prototype.drawPageHead = function(ctx, title, sub) {
    drawText(ctx, title, CX, 285, CONFIG.F_TITLE, CONFIG.INK, "center", "800");
    if (sub) drawText(ctx, sub, CX, 350, CONFIG.F_AUX, CONFIG.SUB);
  };
  Painter.prototype.drawSet = function(ctx, game, alpha, withButtons) {
    ctx.save();
    ctx.globalAlpha = alpha;
    this.drawPageHead(ctx, T.setTitle, null);
    drawText(ctx, T.aboutFoot, CX, 930, CONFIG.F_AUX, CONFIG.NOTE);
    ctx.restore();
    if (withButtons) this.drawButtons(ctx, game, alpha);
  };
  Painter.prototype.drawRank = function(ctx, game, alpha, withButtons) {
    ctx.save();
    ctx.globalAlpha = alpha;
    this.drawPageHead(ctx, T.rankTitle, T.rankSub);
    var top = UI.topRuns(game);
    if (!top.length) {
      drawText(ctx, T.rankEmpty, CX, 720, CONFIG.F_BODY, CONFIG.SUB);
    } else {
      for (var i = 0; i < top.length; i++) {
        var r = top[i],
          y = 430 + i * 124,
          cy = y + 55;
        roundRectPath(ctx, 145, y, 460, 110, 18);
        ctx.fillStyle = "rgba(255,255,255," + (i === 0 ? 0.075 : 0.045) + ")";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255," + (i === 0 ? 0.16 : 0.09) + ")";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        /* 名次：前三用主色实心，其余描边 */
        var cx0 = 205;
        if (i < 3) {
          ctx.fillStyle = CONFIG.MINT;
          ctx.beginPath();
          ctx.arc(cx0, cy, 26, 0, TAU);
          ctx.fill();
          drawText(ctx, String(i + 1), cx0, cy, CONFIG.F_AUX, "#08122A", "center", "800");
        } else {
          ctx.strokeStyle = "rgba(242,245,255,.30)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx0, cy, 26, 0, TAU);
          ctx.stroke();
          drawText(ctx, String(i + 1), cx0, cy, CONFIG.F_AUX, CONFIG.SUB, "center", "600");
        }
        drawText(ctx, String(r.s), 545, cy - 15, CONFIG.F_BODY, i === 0 ? CONFIG.MINT : CONFIG.INK, "right", "800");
        drawText(ctx, T.rankPinUnit + " " + r.p + " \xb7 " + mmdd(r.t), 545, cy + 22, CONFIG.F_AUX, CONFIG.SUB, "right");
      }
    }
    ctx.restore();
    if (withButtons) this.drawButtons(ctx, game, alpha);
  };
  Painter.prototype.drawAchv = function(ctx, game, alpha, withButtons) {
    ctx.save();
    ctx.globalAlpha = alpha;
    var n = UI.achvCount(game);
    this.drawPageHead(ctx, T.achvTitle, T.achvProgress.replace("{n}", String(n)));
    for (var i = 0; i < CONFIG.ACHV.length; i++) {
      var a = CONFIG.ACHV[i],
        got = !!game.achv[a.id];
      var y = 410 + i * 132,
        cy = y + 55,
        cx0 = 200;
      roundRectPath(ctx, 145, y, 460, 110, 18);
      ctx.fillStyle = "rgba(255,255,255," + (got ? 0.065 : 0.03) + ")";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255," + (got ? 0.14 : 0.07) + ")";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (got) {
        ctx.fillStyle = CONFIG.MINT;
        ctx.beginPath();
        ctx.arc(cx0, cy, 17, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = "#08122A";
        ctx.lineWidth = 3.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx0 - 7, cy);
        ctx.lineTo(cx0 - 2, cy + 6);
        ctx.lineTo(cx0 + 8, cy - 7);
        ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(242,245,255,.22)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx0, cy, 17, 0, TAU);
        ctx.stroke();
      }
      drawText(ctx, a.name, 240, cy - 17, CONFIG.F_BODY, got ? CONFIG.INK : CONFIG.SUB, "left", "800");
      drawText(ctx, a.cond, 240, cy + 22, CONFIG.F_AUX, CONFIG.NOTE, "left");
      if (got) drawText(ctx, mmdd(game.achv[a.id]), 570, cy, CONFIG.F_AUX, CONFIG.MINT, "right", "600");
    }
    ctx.restore();
    if (withButtons) this.drawButtons(ctx, game, alpha);
  };
  Painter.prototype.drawHome = function(ctx, game, alpha, withButtons) {
    ctx.save();
    ctx.globalAlpha = alpha;
    drawText(ctx, T.badge, CX, 250, CONFIG.F_AUX, CONFIG.MINT, "center", "600");
    drawText(ctx, T.title, CX, 340, CONFIG.F_TITLE, CONFIG.INK, "center", "800");
    drawText(ctx, T.tagline1, CX, 430, CONFIG.F_AUX, CONFIG.SUB);
    drawText(ctx, T.tagline2, CX, 472, CONFIG.F_AUX, CONFIG.SUB);
    drawText(ctx, T.bestLabel, CX, 540, CONFIG.F_AUX, CONFIG.SUB);
    drawText(ctx, String(game.best), CX, 585, CONFIG.F_BODY, CONFIG.MINT, "center", "800");
    drawText(ctx, T.homeNote, CX, 1440, CONFIG.F_AUX, CONFIG.NOTE);
    ctx.restore();
    if (withButtons) this.drawButtons(ctx, game, alpha);
  };
  Painter.prototype.drawHud = function(ctx, game, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    var cells = [{
        x: 35,
        l: T.hudScore,
        v: game.score
      },
      {
        x: 275,
        l: T.hudLevel,
        v: game.level
      },
      {
        x: 515,
        l: T.hudBest,
        v: game.best
      }
    ];
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i];
      roundRectPath(ctx, c.x, 140, 210, 110, 14);
      ctx.fillStyle = "rgba(255,255,255,.055)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.09)";
      ctx.lineWidth = 1;
      ctx.stroke();
      drawText(ctx, c.l, c.x + 105, 178, CONFIG.F_AUX, CONFIG.SUB);
      drawText(ctx, String(c.v), c.x + 105, 222, CONFIG.F_BODY, CONFIG.INK, "center", "800");
    }
    drawText(ctx, T.gameTip, CX, 1400, CONFIG.F_AUX, CONFIG.SUB);
    ctx.restore();
  };
  Painter.prototype.drawOver = function(ctx, game, alpha, withButtons) {
    var fx = game.fx,
      cp = fx.cardT >= 0 ? clamp(fx.cardT / FX.A10, 0, 1) : 1;
    var ease = EASE.easeOut(cp),
      sc = 0.92 + 0.08 * EASE.easeOutBack(cp);
    ctx.save();
    ctx.globalAlpha = alpha * ease * 0.88;
    ctx.fillStyle = "#060916";
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = alpha * clamp(EASE.easeOutBack(cp), 0, 1);
    ctx.translate(CX, 880);
    ctx.scale(sc, sc);
    ctx.translate(-CX, -880);
    this.drawPanel(ctx, 105, 380, 540, 1000);
    drawText(ctx, "✳", CX, 470, CONFIG.F_TITLE, CONFIG.RED);
    drawText(ctx, T.overTitle, CX, 570, CONFIG.F_TITLE, CONFIG.INK, "center", "800");
    drawText(ctx, game.overSub, CX, 660, CONFIG.F_AUX, CONFIG.SUB);
    this.drawDivider(ctx, 165, 720, 420);
    this.drawDivider(ctx, 165, 865, 420);
    var stats = [{
        x: 195,
        l: T.statScore,
        v: game.score,
        hi: false
      },
      {
        x: 375,
        l: T.statPins,
        v: game.placed,
        hi: false
      },
      {
        x: 555,
        l: T.statBest,
        v: game.best,
        hi: true
      }
    ];
    for (var i = 0; i < stats.length; i++) {
      var s = stats[i];
      drawText(ctx, s.l, s.x, 762, CONFIG.F_AUX, CONFIG.SUB);
      drawText(ctx, String(s.v), s.x, 815, CONFIG.F_BODY, s.hi ? CONFIG.MINT : CONFIG.INK, "center", "800");
    }
    var canRevive = game.canRevive();
    drawText(ctx, canRevive ? game.revivePending ? T.reviveLoading : T.reviveHint.replace("{n}", game.revivesLeft()) : T.overAsk, CX, canRevive ? 900 : 910, CONFIG.F_AUX, canRevive ? CONFIG.MINT : CONFIG.AMBER);
    ctx.restore();
    if (withButtons) this.drawButtons(ctx, game, alpha * clamp(EASE.easeOutBack(cp), 0, 1));
  };
  /* ---- P4 说明/关于覆盖层（A09 通用弹卡，0.96 起点） ---- */
  Painter.prototype.drawHelpOverlay = function(ctx, game) {
    var fx = game.fx;
    var dur = fx.overlayDir > 0 ? FX.A09 : FX.A10_CLOSE;
    var p = clamp(fx.overlayT / dur, 0, 1);
    var a = fx.overlayDir > 0 ? EASE.easeOut(p) : EASE.easeIn(p);
    var sc = 0.96 + 0.04 * EASE.easeOutBack(p);
    ctx.save();
    ctx.globalAlpha = a * 0.92;
    ctx.fillStyle = "#060916";
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = a;
    ctx.translate(CX, 825);
    ctx.scale(sc, sc);
    ctx.translate(-CX, -825);
    this.drawPanel(ctx, 45, 180, 660, 1290);
    drawText(ctx, T.helpTitle, CX, 245, CONFIG.F_BODY, CONFIG.MINT, "center", "800");
    var laid = UI.layoutHelp(ctx, game);
    if (game._scrollToAbout) {
      game._scrollToAbout = false;
      game.helpScroll = clamp(game.aboutOffset, 0, UI.helpMaxScroll(game));
    }
    var v = UI.HELP_VIEW;
    ctx.save();
    ctx.beginPath();
    ctx.rect(v.x, v.y, v.w, v.h);
    ctx.clip();
    var sy = v.y - game.helpScroll;
    for (var i = 0; i < laid.lines.length; i++) {
      var L = laid.lines[i],
        yy = sy + (L.y - v.y);
      if (yy < v.y - 50 || yy > v.y + v.h + 50) continue;
      var color = L.t === "h2" ? CONFIG.MINT : L.t === "note" ? CONFIG.NOTE : CONFIG.HELP_INK;
      drawText(ctx, L.s, L.x, yy, L.fs, color, "left", L.t === "h2" ? "800" : "400");
    }
    ctx.restore();
    var max = UI.helpMaxScroll(game);
    if (max > 0) {
      ctx.fillStyle = "rgba(255,255,255,.08)";
      roundRectPath(ctx, 690, v.y, 6, v.h, 3);
      ctx.fill();
      var th = Math.max(60, v.h * v.h / laid.total);
      ctx.fillStyle = "rgba(84,230,210,.55)";
      roundRectPath(ctx, 690, v.y + (v.h - th) * (game.helpScroll / max), 6, th, 3);
      ctx.fill();
    }
    ctx.restore();
    this.drawButtons(ctx, game, a);
  };
  Painter.prototype.drawToast = function(ctx, game) {
    if (!game.toast.text) return;
    var t = game.toast.t,
      a, ty;
    if (t < 0.15) {
      a = t / 0.15;
      ty = 12 * (1 - a);
    } else if (t > FX.TOAST - 0.2) {
      a = Math.max(0, (FX.TOAST - t) / 0.2);
      ty = 0;
    } else {
      a = 1;
      ty = 0;
    }
    ctx.save();
    ctx.globalAlpha = Math.min(1, a);
    ctx.shadowColor = game.toast.color;
    ctx.shadowBlur = 24;
    drawText(ctx, game.toast.text, CX, 300 + ty, CONFIG.F_BODY, game.toast.color, "center", "800");
    ctx.restore();
  };
  /* A07 文字「方向已反转！」：淡入 0.2s / 停留 0.2s / 淡出 0.1s，深色胶囊底衬 */
  Painter.prototype.drawHint = function(ctx, game) {
    var t = game.fx.hintT;
    if (t < 0) return;
    var a, ty;
    if (t <= 0.2) {
      var q = EASE.easeOut(t / 0.2);
      a = q;
      ty = 12 * (1 - q);
    } else if (t <= 0.4) {
      a = 1;
      ty = 0;
    } else {
      a = 1 - EASE.easeIn((t - 0.4) / 0.1);
      ty = 0;
    }
    ctx.save();
    ctx.globalAlpha = clamp(a, 0, 1);
    roundRectPath(ctx, 195, 365, 360, 70, 35);
    ctx.fillStyle = "rgba(8,12,30,.78)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.lineWidth = 1;
    ctx.stroke();
    drawText(ctx, "方向已反转！", CX, 400 + ty, CONFIG.F_BODY, CONFIG.AMBER, "center", "800");
    ctx.restore();
  };
  /* 九宫格卡片（ui_panel_card.svg，insets=40）；小游戏端回退 Canvas 重绘 */
  Painter.prototype.drawPanel = function(ctx, x, y, w, h) {
    var im = this.img("ui_panel_card");
    if (im) {
      draw9Slice(ctx, im, IMG.ui_panel_card[0], IMG.ui_panel_card[1], x, y, w, h, CONFIG.CARD_SLICE);
      return;
    }
    roundRectPath(ctx, x, y, w, h, 28);
    ctx.fillStyle = "rgba(20,28,58,.96)";
    ctx.fill();
    ctx.strokeStyle = "rgba(242,245,255,.12)";
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  Painter.prototype.drawDivider = function(ctx, x, y, w) {
    var im = this.img("ui_divider");
    if (im) {
      ctx.drawImage(im, 0, 0, IMG.ui_divider[0], IMG.ui_divider[1], x, y, w, 2);
      return;
    }
    ctx.fillStyle = "rgba(242,245,255,.10)";
    ctx.fillRect(x, y, w, 2);
  };
  /* ---- 按钮：SVG 两态切图（网页端）/ Canvas 参数重绘（小游戏端 8.2） ---- */
  Painter.prototype.drawButtons = function(ctx, game, alpha) {
    var bs = UI.buttons(game);
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i],
        pr = game.pressed && game.pressed.id === b.id ? game.pressed : null;
      var scale = 1,
        bright = 0,
        isPressed = false;
      if (pr) {
        var t = pr.t;
        isPressed = true;
        if (t < FX.A01_DOWN) scale = 1 - 0.04 * EASE.easeOut(t / FX.A01_DOWN);
        else scale = 0.96 + 0.04 * EASE.easeOutBack(clamp((t - FX.A01_DOWN) / FX.A01_UP, 0, 1));
        bright = 0.15 * (1 - clamp(t / FX.A01_TOTAL, 0, 1));
      }
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
      ctx.scale(scale, scale);
      ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2));
      if (b.kind === "primary" || b.kind === "ghost" || b.kind === "pill") {
        var key = (b.kind === "primary" ? "home_startbtn_" : "ui_btn_ghost_") + (isPressed ? "pressed" : "normal");
        var im = b.kind === "pill" ? null : this.img(key);
        if (im) {
          ctx.drawImage(im, 0, 0, 460, 110, b.x, b.y, b.w, b.h);
        } else if (b.kind === "primary") {
          var g = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
          g.addColorStop(0, isPressed ? "#7CF5E4" : "#54E6D2");
          g.addColorStop(1, isPressed ? "#86BCFF" : "#62A8FF");
          roundRectPath(ctx, b.x, b.y, b.w, b.h, 52);
          ctx.fillStyle = g;
          ctx.fill();
          ctx.strokeStyle = "#54E6D2";
          ctx.globalAlpha = clamp(alpha, 0, 1) * (isPressed ? 0.60 : 0.35);
          ctx.lineWidth = isPressed ? 11 : 8;
          ctx.stroke();
          ctx.globalAlpha = clamp(alpha, 0, 1);
          roundRectPath(ctx, b.x, b.y, b.w, b.h, 52);
          ctx.strokeStyle = "#F2F5FF";
          ctx.globalAlpha = clamp(alpha, 0, 1) * (isPressed ? 0.70 : 0.40);
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.globalAlpha = clamp(alpha, 0, 1);
        } else if (b.kind === "ghost") {
          roundRectPath(ctx, b.x, b.y, b.w, b.h, 52);
          ctx.fillStyle = "rgba(242,245,255," + (isPressed ? 0.14 : 0.06) + ")";
          ctx.fill();
          ctx.strokeStyle = "rgba(242,245,255," + (isPressed ? 0.34 : 0.18) + ")";
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          roundRectPath(ctx, b.x, b.y, b.w, b.h, 44);
          ctx.fillStyle = isPressed ? "#22344F" : "#18243A";
          ctx.fill();
          ctx.strokeStyle = isPressed ? "#7D94B4" : "#506783";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        drawText(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, CONFIG.F_BODY, b.kind === "primary" ? "#08122A" : b.kind === "pill" ? "#EAF2FF" : CONFIG.INK, "center", "800");
      } else {
        if (b.id === "sound") {
          var icon = this.img(game.soundOn ? "ui_icon_sound_on" : "ui_icon_sound_off");
          if (icon) ctx.drawImage(icon, 0, 0, 48, 48, b.x + b.w / 2 - 90, b.y + b.h / 2 - 24, 48, 48);
          drawText(ctx, b.label, b.x + b.w / 2 + 18, b.y + b.h / 2, CONFIG.F_AUX, CONFIG.SUB, "center", "600");
        } else {
          drawText(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, CONFIG.F_AUX, CONFIG.SUB, "center", "600");
        }
      }
      if (bright > 0) {
        roundRectPath(ctx, b.x, b.y, b.w, b.h, 52);
        ctx.fillStyle = "rgba(255,255,255," + bright + ")";
        ctx.fill();
      }
      ctx.restore();
    }
  };
  /* ================= 绘制工具 ================= */
  function drawText(ctx, str, x, y, size, color, align, weight) {
    ctx.font = (weight || "400") + " " + size + "px " + CONFIG.FONT;
    ctx.fillStyle = color || CONFIG.INK;
    ctx.textAlign = align || "center";
    ctx.textBaseline = "middle";
    ctx.fillText(str, x, y);
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function draw9Slice(ctx, im, iw, ih, x, y, w, h, ins) {
    var cw = iw - 2 * ins,
      ch = ih - 2 * ins,
      dw = w - 2 * ins,
      dh = h - 2 * ins;
    if (dw <= 0 || dh <= 0) {
      ctx.drawImage(im, 0, 0, iw, ih, x, y, w, h);
      return;
    }
    var xs = [
        0,
        ins,
        iw - ins
      ],
      ys = [
        0,
        ins,
        ih - ins
      ];
    var xd = [
        x,
        x + ins,
        x + ins + dw
      ],
      yd = [
        y,
        y + ins,
        y + ins + dh
      ];
    var sw = [
        ins,
        cw,
        ins
      ],
      sh = [
        ins,
        ch,
        ins
      ],
      ddw = [
        ins,
        dw,
        ins
      ],
      ddh = [
        ins,
        dh,
        ins
      ];
    for (var r = 0; r < 3; r++)
      for (var c = 0; c < 3; c++) ctx.drawImage(im, xs[c], ys[r], sw[c], sh[r], xd[c], yd[r], ddw[c], ddh[r]);
  }

  function wrapText(ctx, text, maxW) {
    var out = [],
      line = "";
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (line && ctx.measureText(line + ch).width > maxW) {
        out.push(line);
        line = ch;
      } else line += ch;
    }
    if (line) out.push(line);
    for (var j = out.length - 1; j > 0; j--) {
      if (out[j].length === 1 && /[。，、；：？！」』）】·.,;:?!]/.test(out[j])) {
        out[j - 1] += out[j];
        out.splice(j, 1);
      }
    }
    return out;
  }
  return {
    Game: Game,
    UI: UI,
    Painter: Painter,
    EASE: EASE
  };
});