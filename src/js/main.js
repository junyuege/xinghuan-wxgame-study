/* =====================================================================
 * 《星环穿刺》v0.1 · 微信小游戏「平台适配层」+ 启动（Phase 3 集成版）
 * 只在这里碰 wx.*。核心逻辑全部来自 core.js（与网页预览版逐字节共用）。
 * 小游戏环境没有 DOM：不使用浏览器文档对象、浏览器本地存储、网页图片/音频
 * 构造器或 DOM 事件监听。所有能力走 wx.* 对应 API。
 * 素材只从 assets/img/（4 张 PNG，wx.createImage）与 assets/audio/（6 个音频，
 * wx.createInnerAudioContext）加载；SVG 按 ASSET_MANIFEST 8.2 用 Canvas 重绘。
 * ===================================================================== */
"use strict";
var CONFIG = require("./config.js");
var CORE = require("./core.js");
var MIX = CONFIG.MIX,
  AF = CONFIG.AUDIO_FILES;
/* ---------------- 存储适配：wx.setStorageSync / getStorageSync ---------------- */
var storage = {
  get: function get(k, def) {
    try {
      var v = wx.getStorageSync(k);
      return v === undefined || v === null || v === "" ? def === undefined ? null : def : v;
    } catch (e) {
      return def === undefined ? null : def;
    }
  },
  set: function set(k, v) {
    try {
      wx.setStorageSync(k, v);
    } catch (e) {}
  }
};
/* ---------------- 音频适配：6 个常驻 InnerAudioContext ----------------
 * 真实文件已归档（5 个 .wav + bgm_main.mp3），不再有「文件不存在 → 静音降级」。
 * 并发天然受限于 6 个常驻实例；同类 60ms 节流；混音基准按 CONFIG.MIX。
 * sfx_ui 无文件，用 wx.createWebAudioContext() 代码合成（不支持时静音兜底）。 */
var SFX_FILES = {
  fire: "assets/audio/" + AF.fire,
  hit: "assets/audio/" + AF.hit,
  risky: "assets/audio/" + AF.risky,
  level: "assets/audio/" + AF.level,
  fail: "assets/audio/" + AF.fail
};
var ctxs = {},
  bgm = null;
[
  "fire",
  "hit",
  "risky",
  "level",
  "fail"
].forEach(function(name) {
  var a = wx.createInnerAudioContext();
  a.src = SFX_FILES[name];
  a.volume = MIX[name];
  ctxs[name] = a;
});
bgm = wx.createInnerAudioContext();
bgm.src = "assets/audio/" + AF.bgm;
bgm.loop = true;
bgm.volume = MIX.bgm;
var wactx = null,
  audioReady = false,
  muted = false;
var lastPlay = {},
  fade = null,
  wasPlayingBeforeHide = false;

function toneUI() {
  if (!wactx || muted) return;
  try {
    var t0 = wactx.currentTime,
      o = wactx.createOscillator(),
      g = wactx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(1250, t0);
    o.frequency.exponentialRampToValueAtTime(880, t0 + 0.060);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.12 * MIX.ui, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.060);
    o.connect(g);
    g.connect(wactx.destination);
    o.start(t0);
    o.stop(t0 + 0.062);
  } catch (e) {}
}

function startFade(from, to, dur, pauseAtEnd) {
  fade = {
    t: 0,
    dur: dur,
    from: from,
    to: to,
    pause: !!pauseAtEnd
  };
}

function applyVolumes() {
  [
    "fire",
    "hit",
    "risky",
    "level",
    "fail"
  ].forEach(function(name) {
    ctxs[name].volume = muted ? 0 : MIX[name];
  });
}
var audio = {
  ensure: function ensure() {
    if (audioReady) return;
    audioReady = true;
    if (!wactx && wx.createWebAudioContext) {
      try {
        wactx = wx.createWebAudioContext();
      } catch (e) {
        wactx = null;
      }
    }
  },
  setMuted: function setMuted(m) {
    muted = m;
    applyVolumes();
    if (bgm) bgm.volume = muted ? 0 : fade ? fade.to : MIX.bgm;
  },
  play: function play(name) {
    if (!audioReady || muted) return;
    if (name === "ui") {
      toneUI();
      return;
    }
    var a = ctxs[name];
    if (!a) return;
    var now = Date.now();
    if (lastPlay[name] && now - lastPlay[name] < 60) return;
    lastPlay[name] = now;
    try {
      a.seek(0);
      a.play();
    } catch (e) {}
  },
  /* 由 core 在用户手势调用链内同步调用 */
  onStart: function onStart() {
    if (!audioReady) return;
    try {
      bgm.seek(0);
      bgm.volume = 0;
      bgm.play();
    } catch (e) {}
    startFade(0, MIX.bgm, 0.30, false);
  },
  onFail: function onFail() {
    if (audioReady) startFade(bgm.volume, 0, 0.15, true);
  },
  onLeaveGame: function onLeaveGame() {
    if (audioReady) startFade(bgm.volume, 0, 0.15, true);
  },
  update: function update(game, dt) {
    if (!fade) return;
    fade.t += dt;
    var p = Math.max(0, Math.min(1, fade.t / fade.dur));
    bgm.volume = muted ? 0 : fade.from + (fade.to - fade.from) * p;
    if (p >= 1) {
      if (fade.pause) {
        try {
          bgm.pause();
        } catch (e) {}
      }
      fade = null;
    }
  },
  onHide: function onHide(game) {
    wasPlayingBeforeHide = game.state === "playing";
    if (bgm) {
      try {
        bgm.pause();
      } catch (e) {}
    }
  },
  onShow: function onShow(game) {
    if (!bgm || !wasPlayingBeforeHide || game.state !== "playing") return;
    try {
      bgm.play();
    } catch (e) {}
  }
};
/* ---------------- 触感适配：wx.vibrateShort（不支持则静默跳过）---------------- */
var haptics = function haptics(kind) {
  if (!wx.vibrateShort) return;
  try {
    wx.vibrateShort({
      type: kind === "medium" ? "medium" : "light"
    });
  } catch (e) {}
};
/* ---------------- 游戏圈跳转：wx.createPageManager（openlink 由 MP 后台生成）----------------
 * CONFIG.CLUB_OPENLINK 留空时给「即将开放」提示，不弹空白页、不报错。 */
var openClub = function openClub() {
  var link = CONFIG.CLUB_OPENLINK;
  if (!link) {
    try {
      wx.showToast({
        title: CONFIG.TEXT.clubTip,
        icon: "none"
      });
    } catch (e) {}
    return;
  }
  if (!wx.createPageManager) {
    try {
      wx.showToast({
        title: CONFIG.TEXT.clubTip,
        icon: "none"
      });
    } catch (e) {}
    return;
  }
  try {
    var pm = wx.createPageManager();
    pm.load({
      openlink: link
    }).then(function() {
      pm.show();
    }).catch(function(err) {
      /* 诊断用：真机调试 Console 会显示官方错误码（-1 openlink 异常 / -2 基础库低 /
       * -3 设备不支持 / -4 业务方报错 / -6 网络 / -7 频繁 / -8 版本不匹配）*/
      try {
        console.error("[club] load fail code=" + (err && err.errCode) + " msg=" + (err && err.errMsg));
      } catch (e2) {}
      try {
        wx.showToast({
          title: "暂时打不开，请稍后再试",
          icon: "none"
        });
      } catch (e) {}
    });
  } catch (e) {
    try {
      console.error("[club] openClub exception=" + (e && e.message));
    } catch (e2) {}
  }
};
/* ---------------- 分享：右上角转发 + 游戏内主动分享 ----------------
 * 卡片图用当前画布裁一块 5:4 区域（围绕星环），不联网、不依赖外部图。 */
function shareImage() {
  try {
    var cw = canvas.width,
      ch = canvas.height;
    var cx = ox * dpr + CONFIG.CX * q,
      cy = oy * dpr + CONFIG.CY * q;
    var sw = Math.min(cw, 700 * q),
      sh = sw * 4 / 5;
    if (sh > ch) {
      sh = ch;
      sw = sh * 5 / 4;
    }
    var x = cx - sw / 2;
    if (x < 0) x = 0;
    if (x + sw > cw) x = cw - sw;
    var y = cy - sh / 2;
    if (y < 0) y = 0;
    if (y + sh > ch) y = ch - sh;
    return canvas.toTempFilePathSync({
      x: x,
      y: y,
      width: sw,
      height: sh,
      destWidth: 500,
      destHeight: 400
    });
  } catch (e) {
    return "";
  }
}

function shareData() {
  var d = {
    title: CONFIG.TEXT.shareTitle
  };
  var img = shareImage();
  if (img) d.imageUrl = img;
  return d;
}
if (wx.showShareMenu) {
  try {
    wx.showShareMenu({
      menus: [
        "shareAppMessage"
      ]
    });
  } catch (e) {}
}
if (wx.onShareAppMessage) wx.onShareAppMessage(function() {
  return shareData();
});
var share = function share() {
  if (!wx.shareAppMessage) {
    try {
      wx.showToast({
        title: CONFIG.TEXT.shareTip,
        icon: "none"
      });
    } catch (e) {}
    return;
  }
  try {
    wx.shareAppMessage(shareData());
  } catch (e) {}
};
/* ---------------- 复活：激励视频广告 ----------------
 * 启动时创建并预加载广告实例；完整观看才允许复活。 */
var rewardedReviveAd = null,
  pendingReviveDone = null;
var reviveAdShowTimer = null,
  reviveAdCloseTimer = null;

function clearReviveAdTimer() {
  if (reviveAdShowTimer) {
    clearTimeout(reviveAdShowTimer);
    reviveAdShowTimer = null;
  }
  if (reviveAdCloseTimer) {
    clearTimeout(reviveAdCloseTimer);
    reviveAdCloseTimer = null;
  }
}

function finishRevive(ok) {
  clearReviveAdTimer();
  var done = pendingReviveDone;
  pendingReviveDone = null;
  if (done) done(ok);
}

function initReviveAd() {
  if (!CONFIG.REVIVE_AD_UNIT_ID || !wx.createRewardedVideoAd) return false;
  try {
    rewardedReviveAd = wx.createRewardedVideoAd({
      adUnitId: CONFIG.REVIVE_AD_UNIT_ID
    });
    rewardedReviveAd.onClose(function(res) {
      /* 旧基础库的 res 可能为空，此时按完整观看处理。 */
      finishRevive(!res || !!res.isEnded);
    });
    rewardedReviveAd.onError(function(err) {
      try {
        console.error("[revive-ad] " + (err && err.errCode) + " " + (err && err.errMsg));
      } catch (e) {}
      finishRevive(false);
    });
    Promise.resolve(rewardedReviveAd.load()).catch(function(err) {
      try {
        console.error("[revive-ad] preload fail " + (err && err.errMsg));
      } catch (e) {}
    });
    return true;
  } catch (e) {
    rewardedReviveAd = null;
    return false;
  }
}

function requestRevive(done) {
  if (!CONFIG.REVIVE_AD_UNIT_ID) {
    done(true);
    return;
  }
  if (!rewardedReviveAd && !initReviveAd()) {
    done(false);
    return;
  }
  try {
    pendingReviveDone = done;
    clearReviveAdTimer();
    reviveAdShowTimer = setTimeout(function() {
      if (!pendingReviveDone) return;
      try {
        console.error("[revive-ad] show timeout");
      } catch (e) {}
      finishRevive(false);
    }, 10000);
    Promise.resolve(rewardedReviveAd.show()).catch(function() {
      return Promise.resolve(rewardedReviveAd.load()).then(function() {
        return rewardedReviveAd.show();
      });
    }).then(function() {
      if (reviveAdShowTimer) {
        clearTimeout(reviveAdShowTimer);
        reviveAdShowTimer = null;
      }
      if (!pendingReviveDone) return;
      reviveAdCloseTimer = setTimeout(function() {
        if (!pendingReviveDone) return;
        try {
          console.error("[revive-ad] close timeout");
        } catch (e) {}
        finishRevive(false);
      }, 120000);
    }).catch(function(err) {
      try {
        console.error("[revive-ad] show fail " + (err && err.errMsg));
      } catch (e) {}
      finishRevive(false);
    });
  } catch (e) {
    finishRevive(false);
  }
}
initReviveAd();
var game = new CORE.Game({
  storage: storage,
  audio: audio,
  haptics: haptics,
  openClub: openClub,
  share: share,
  reviveRequest: requestRevive,
  reviveIsAd: !!CONFIG.REVIVE_AD_UNIT_ID
});
var painter = new CORE.Painter();
/* ---------------- 素材加载：4 张 PNG（wx.createImage） ----------------
 * SVG 不在小游戏端加载，Painter 自动回退到 ASSET_MANIFEST 8.2 的 Canvas 重绘。 */
var images = {};
var IMG_FILES = {
  home_bg: "home_bg.png",
  game_ringcore: "game_ringcore.png",
  game_needle: "game_needle.png",
  game_needle_risky: "game_needle_risky.png"
};
Object.keys(IMG_FILES).forEach(function(key) {
  var im = wx.createImage();
  im.onload = function() {
    images[key] = im;
    painter.setImages(images);
  };
  im.onerror = function() {};
  im.src = "assets/img/" + IMG_FILES[key];
});
/* ---------------- 画布：上屏 canvas + 750x1624 设计稿 contain 缩放 ---------------- */
var canvas = wx.createCanvas();
var ctx = canvas.getContext("2d");
var W = 0,
  H = 0,
  dpr = 1;
var s = 1,
  q = 1,
  ox = 0,
  oy = 0;
var clubButton = null,
  clubButtonVisible = false;
/* 首页优先使用游戏圈专用原生按钮，不再经 PageManager 的 openlink 版本校验。
 * 低版本或不支持该 API 时保留画布按钮，由 openClub() 走旧兜底。 */
function createClubButton() {
  if (!wx.createGameClubButton) return;
  try {
    if (clubButton && clubButton.destroy) clubButton.destroy();
    clubButton = wx.createGameClubButton({
      type: "text",
      text: CONFIG.TEXT.clubEntry,
      style: {
        left: ox + 145 * s,
        top: oy + 1150 * s,
        width: 460 * s,
        height: 100 * s,
        backgroundColor: "#18243A",
        borderColor: "#506783",
        borderWidth: Math.max(1, Math.round(2 * s)),
        borderRadius: 50 * s,
        color: "#EAF2FF",
        textAlign: "center",
        fontSize: Math.round(32 * s),
        lineHeight: Math.round(100 * s)
      }
    });
    clubButtonVisible = game.state === "home";
    if (!clubButtonVisible && clubButton.hide) clubButton.hide();
  } catch (e) {
    clubButton = null;
    clubButtonVisible = false;
  }
}

function syncClubButton() {
  if (!clubButton) return;
  var visible = game.state === "home";
  if (visible === clubButtonVisible) return;
  try {
    if (visible) clubButton.show();
    else clubButton.hide();
    clubButtonVisible = visible;
  } catch (e) {}
}

function recalc() {
  var sys = wx.getSystemInfoSync();
  W = sys.windowWidth;
  H = sys.windowHeight;
  dpr = sys.pixelRatio || 1;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  var sa = sys.safeArea || {
    left: 0,
    top: 0,
    width: W,
    height: H
  };
  var availW = sa.width || W,
    availH = sa.height || H;
  s = Math.min(availW / CONFIG.DESIGN_W, availH / CONFIG.DESIGN_H);
  ox = (sa.left || 0) + (availW - CONFIG.DESIGN_W * s) / 2;
  oy = (sa.top || 0) + (availH - CONFIG.DESIGN_H * s) / 2;
  q = s * dpr;
  painter._bg = null;
  painter._glow = null;
  createClubButton();
}
recalc();
if (wx.onWindowResize) wx.onWindowResize(recalc);

function toDesign(clientX, clientY) {
  return {
    x: (clientX - ox) / s,
    y: (clientY - oy) / s
  };
}
/* ---------------- 输入：wx.onTouchStart / Move / End ---------------- */
var lastTouchY = null;

function onDown(clientX, clientY) {
  audio.ensure(); /* 首次触摸后才允许播放音频 */
  if (game.inputLock > 0) return; /* A09 转场 0–300ms 全局输入锁 */
  var p = toDesign(clientX, clientY);
  var act = CORE.UI.hit(game, p.x, p.y);
  if (act) {
    game.press(act);
    game.action(act);
  } else if (game.state === "playing") game.fire();
  lastTouchY = p.y;
}
wx.onTouchStart(function(e) {
  var t = e.touches && e.touches[0] || e.changedTouches && e.changedTouches[0];
  if (t) onDown(t.clientX, t.clientY);
});
wx.onTouchMove(function(e) {
  var t = e.touches && e.touches[0];
  if (!t) return;
  var p = toDesign(t.clientX, t.clientY);
  if (game.state === "help" && lastTouchY !== null) game.scrollHelp(lastTouchY - p.y);
  lastTouchY = p.y;
});
wx.onTouchEnd(function() {
  lastTouchY = null;
});
if (wx.onTouchCancel) wx.onTouchCancel(function() {
  lastTouchY = null;
});
/* ---------------- 主循环 ---------------- */
var last = 0;

function resetClock() {
  last = 0;
}
wx.onHide(function() {
  resetClock();
  audio.onHide(game);
});
wx.onShow(function() {
  resetClock();
  audio.onShow(game);
});

function frame() {
  var now = Date.now();
  var dt = last ? (now - last) / 1000 : 0;
  last = now;
  game.update(dt);
  syncClubButton();
  audio.update(game, dt);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#080c1e";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(q, 0, 0, q, ox * dpr, oy * dpr);
  painter.draw(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);