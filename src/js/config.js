/* =====================================================================
 * 《星环穿刺》v0.1 · 数值配置表
 * 平台无关：网页预览版与微信小游戏包共用同一份文件（逐字节复制）。
 * 策划改数值只改这里。锁定数值来自 prototype/index.html，不得在别处另写一份。
 * UMD：浏览器挂全局对象，微信小游戏走 module.exports。
 * ===================================================================== */
(function(global, factory) {
  var isCJS = typeof module === "object" && module.exports;
  var api = factory();
  if (isCJS) module.exports = api;
  if (global) global.GameConfig = api;
})(typeof GameGlobal !== "undefined" ? GameGlobal : typeof self !== "undefined" ? self : null, function() {
  "use strict";
  return {
    /* ---- 设计稿 / UI 尺寸契约（策划文档 6 节，程序与美术共同遵守）---- */
    DESIGN_W: 750,
    DESIGN_H: 1624,
    SAFE_TOP: 120,
    SAFE_BOTTOM: 100,
    CX: 375,
    CY: 650,
    R: 200,
    NL: 124,
    F_TITLE: 64,
    F_BODY: 32,
    F_AUX: 24,
    BTN_MIN: 88,
    /* ---- 难度曲线（3.4 锁定，与原型逐项一致）---- */
    BASE_SPEED: 0.85,
    MAX_SPEED: 3.30,
    STEP_SPEED: 0.035,
    LEVEL_BONUS: 0.22,
    PER_LEVEL: 8,
    RING_SIZE: 16,
    RING_BONUS: 10,
    MAX_REVIVES: 3,
    WARMUP: 5,
    REVERSE_LEVEL: 3,
    HIT_GAP: 0.165,
    RISK_GAP: 0.34,
    REVIVE_CLEAR_GAP: 0.42,
    /* ---- 手感 / 时序 ---- */
    LOAD_GAP: 46,
    SHOT_TIME: 0.11,
    OVER_DELAY: 0.43,
    FLOAT_LIFE: 0.9,
    PART_LIFE: 0.55,
    FADE_TIME: 0.30,
    PRESS_TIME: 0.12,
    TAU: Math.PI * 2,
    PORT: Math.PI / 2,
    /* ---- 配色（6.5 主色 + 关卡循环色）---- */
    /* 主理人最终裁断：6 关邻近冷色循环（L7 回 L1）。琥珀专供险过/警示，
          不进关卡色；避免红绿对撞。换色只影响视觉，不动任何判定数值。 */
    COLORS: [
      "#54E6D2",
      "#5CD8EE",
      "#62A8FF",
      "#7C92FF",
      "#8B7CFF",
      "#A67CFF"
    ],
    BG: "#0b1026",
    INK: "#f2f5ff",
    SUB: "#9aa6cf",
    MINT: "#54e6d2",
    VIOLET: "#8b7cff",
    AMBER: "#ffb454",
    RED: "#ff6b7a",
    NOTE: "#6f7ba6",
    HELP_INK: "#c6cdee",
    FONT: '-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",system-ui,sans-serif',
    /* ---- 本地存储键（S9 定死，两端同名）---- */
    KEYS: {
      best: "p0_best",
      sound: "p0_sound",
      seenHelp: "p0_seen_help",
      vibrate: "p0_vibrate",
      runs: "p0_runs",
      achv: "p0_achv"
    },
    /* ---- 游戏圈跳转链接：MP 后台「游戏圈-基础设置-游戏内打开」生成后填入 ----
     * 留空时点按钮会提示未配置，不影响任何玩法；两端共用同一份。 */
    CLUB_OPENLINK: "-SSEykJvFV3pORt5kTNpS4OOSCVa1439bVgQCrT6lOgRtsoPAx_n2jHVRv4Ggbjoc-QirPgVLzNTF9ThkQF_Y8h6TfDl7nWRdkb2ghuHIEV1z5DOD8yqZ8KBZ-6KdtdexBAAdK7PjJq9meMGAYdZP2flKbF5hRwVSBRWiqU7G-D_1kmtB-KkOHi88iDEBTiKZAeqPXtyXKWlkv3o7lg8sWRQRx-1lQP7ncv_6OokRRUCNIXpme245iZMWCuj0f8cHB2q6YoMU9_8MLyMU5xXuqf_5PG5F4b-SRly10MZWbeSLwyjjftm5hcU5EUAe5Ltmh2hzqR1Lvwr4HdeQff-QQ",
    /* ---- 激励视频复活广告位。留空时使用免费复活；流量主开通后只填此 ID ---- */
    REVIVE_AD_UNIT_ID: "adunit-250c5f1087853cf1",
    /* ---- 成就表（v0.2 成就系统）----
     * id 用于落盘，改名不影响已解锁记录；cond 是展示给玩家的达成条件。 */
    ACHV: [{
        id: "a_first",
        name: "星芒初现",
        cond: "插上第一根针"
      },
      {
        id: "a_5",
        name: "微光成势",
        cond: "单局拿到 5 分"
      },
      {
        id: "a_lv2",
        name: "环心初定",
        cond: "单局插满 8 根"
      },
      {
        id: "a_risky3",
        name: "毫厘惊鸿",
        cond: "单局险过 3 次"
      },
      {
        id: "a_rev",
        name: "逆轨回旋",
        cond: "第 3 关起再插满 3 根"
      },
      {
        id: "a_10",
        name: "十芒贯星",
        cond: "单局拿到 10 分"
      }
    ],
    /* ---- 音效名（平台适配层负责映射到真实文件 / 代码合成音）---- */
    SFX: {
      fire: "fire",
      hit: "hit",
      risky: "risky",
      level: "level",
      fail: "fail",
      ui: "ui"
    },
    /* ---- 动效时长（A01–A10，animation/动效规格表 §1；单位秒）---- */
    FX: {
      A01_DOWN: 0.12,
      A01_UP: 0.15,
      A01_TOTAL: 0.27,
      A02: 0.11,
      A03: 0.90,
      A04: 0.25,
      A04_MIX: 0.08,
      A04_FLOAT: 0.15,
      A05: 0.15,
      A06: 0.40,
      A06_COLOR: 0.25,
      A07: 0.50,
      A08: 0.55,
      A08_SHAKE: 0.45,
      A09: 0.30,
      A09_DELAY: 0.06,
      A09_NEW: 0.24,
      A10: 0.30,
      A10_CLOSE: 0.20,
      CARD_DELAY: 0.43,
      TOAST: 1.10,
      DISK_FLASH: 0.22,
      INPUT_LOCK: 0.30,
      PARTICLE_LIFE: 0.55
    },
    /* ---- 混音基准（audio/音效清单与触发说明.md §6）---- */
    MIX: {
      bgm: 0.35,
      fire: 0.65,
      hit: 0.85,
      risky: 0.90,
      level: 0.95,
      fail: 0.95,
      ui: 0.45
    },
    /* ---- 音频真实文件名（短 SFX 为 .wav、BGM 为 .mp3；sfx_ui 无文件）---- */
    AUDIO_FILES: {
      bgm: "bgm_main.mp3",
      fire: "sfx_fire.wav",
      hit: "sfx_score.wav",
      risky: "sfx_risky.wav",
      level: "sfx_level.wav",
      fail: "sfx_fail.wav"
    },
    /* ---- 素材固有尺寸（不依赖 image.width，SVG 也能稳定绘制）---- */
    IMG_SIZE: {
      home_bg: [
        750,
        1624
      ],
      game_ringcore: [
        400,
        400
      ],
      game_needle: [
        24,
        180
      ],
      game_needle_risky: [
        24,
        180
      ],
      home_startbtn_normal: [
        460,
        110
      ],
      home_startbtn_pressed: [
        460,
        110
      ],
      ui_btn_ghost_normal: [
        460,
        110
      ],
      ui_btn_ghost_pressed: [
        460,
        110
      ],
      ui_icon_sound_on: [
        48,
        48
      ],
      ui_icon_sound_off: [
        48,
        48
      ],
      ui_panel_card: [
        460,
        560
      ],
      ui_divider: [
        420,
        2
      ],
      game_needle_svg: [
        24,
        180
      ]
    },
    CARD_SLICE: 40,
    /* ui_panel_card.svg 九宫格 insets */
    NEEDLE_K: 124 / 164,
    /* 针图可见实体 164px → 契约 NL=124 */
    /* ---- 素材归档清单（只登记、不加载）------------------------------
     * 口径：代码引用与 preview/assets/ 归档一律按真实扩展名，不写死 .png。
     * 本阶段 P0 骨架的界面全部代码绘制、音效全部代码合成，下面只是集成时的
     * 对号入座表，运行时没有任何路径会读它去加载文件，因此不会产生 404；
     * assets/ 目录本阶段只有 .gitkeep 占位。
     * 三方素材到位后按原名拷进 preview/assets/img/ 与 audio/，并同步 minigame/assets/；
     * art/_source/、audio/tools/ 不进包。集成由主理人另行派发，本阶段不执行。 */
    ASSETS: {
      img: {
        dir: "assets/img/",
        /* 主理人最终白名单：4 张 PNG（含险过态针） */
        png: [{
            file: "home_bg.png",
            use: "P1 首页底图 750x1624"
          },
          {
            file: "game_ringcore.png",
            use: "P2 星环核心 400x400 RGBA"
          },
          {
            file: "game_needle.png",
            use: "能量针\xb7普通 24x180 RGBA"
          },
          {
            file: "game_needle_risky.png",
            use: "能量针\xb7险过（换图变色，不 tint）"
          }
        ],
        /* 主理人最终白名单：9 个 SVG，扩展名按真实格式 */
        svg: [{
            file: "home_startbtn_normal.svg",
            use: "主按钮\xb7默认"
          },
          {
            file: "home_startbtn_pressed.svg",
            use: "主按钮\xb7按下"
          },
          {
            file: "ui_icon_sound_on.svg",
            use: "音效开图标"
          },
          {
            file: "ui_icon_sound_off.svg",
            use: "音效关图标"
          },
          {
            file: "ui_btn_ghost_normal.svg",
            use: "次要按钮\xb7默认"
          },
          {
            file: "ui_btn_ghost_pressed.svg",
            use: "次要按钮\xb7按下"
          },
          {
            file: "ui_panel_card.svg",
            use: "结算/说明卡片底（九宫格）"
          },
          {
            file: "ui_divider.svg",
            use: "数值区分割线"
          },
          {
            file: "game_needle.svg",
            use: "能量针矢量\xb7可改色（本版可不引用）"
          }
        ]
      },
      audio: {
        dir: "assets/audio/",
        /* #8 音效线实际交付：短 SFX 为 .wav、BGM 为 .mp3，按原名归档不加子目录 */
        files: [{
            file: "bgm_main.mp3",
            use: "主 BGM 32s 循环"
          },
          {
            file: "sfx_fire.wav",
            use: "发射"
          },
          {
            file: "sfx_score.wav",
            use: "普通命中"
          },
          {
            file: "sfx_risky.wav",
            use: "险过"
          },
          {
            file: "sfx_level.wav",
            use: "过关"
          },
          {
            file: "sfx_fail.wav",
            use: "撞针"
          }
        ],
        codeOnly: [
          "sfx_ui"
        ]
      }
    },
    /* ---- 文案 ---- */
    TEXT: {
      badge: "单机 \xb7 时机挑战",
      title: "星环穿刺",
      tagline1: "看准空档，单指点一下。",
      tagline2: "针越密，心跳越快。",
      bestLabel: "本地最高分",
      start: "开始游戏",
      help: "玩法说明",
      rankEntry: "排行榜",
      achvEntry: "成就",
      setEntry: "设置",
      clubEntry: "游戏圈",
      clubTip: "游戏圈功能即将开放",
      homeNote: "纯单机 \xb7 无联网 \xb7 数据只存本机",
      hudScore: "分数",
      hudLevel: "关卡",
      hudBest: "最高",
      gameTip: "点击屏幕任意处发射 \xb7 别撞到已有的针",
      overTitle: "撞针了",
      overAsk: "差之毫厘",
      statScore: "本局分数",
      statPins: "插针数",
      statBest: "最高分",
      again: "再来一局",
      overHelp: "查看玩法说明",
      backHome: "回首页",
      reviveFree: "免费复活",
      reviveAd: "看广告复活",
      reviveLoading: "正在准备复活…",
      reviveHint: "本局还可复活 {n} 次",
      reviveToast: "复活成功，继续冲刺",
      reviveFail: "广告未完成，暂时无法复活",
      helpTitle: "玩法说明",
      closeHelp: "知道了",
      soundOn: "音效：开",
      soundOff: "音效：关",
      toastStart: "看准空档，点一下",
      toastWarmup: "热身结束，开始加速",
      ringClear: "星环稳定！+{n}",
      shareTitle: "星环穿刺 \xb7 看准空档，单指点一下",
      shareBtn: "分享成绩",
      shareTip: "分享功能请在微信小游戏中使用",
      /* ---- v0.2 三系统文案 ---- */
      rankTitle: "本地排行榜",
      rankSub: "最近 5 局 \xb7 仅保存在本机",
      rankEmpty: "还没有记录，先玩一局",
      rankPinUnit: "插针",
      achvTitle: "成就",
      achvProgress: "已达成 {n} / 6",
      setTitle: "设置",
      setSoundOn: "音效：开",
      setSoundOff: "音效：关",
      setVibrateOn: "震动：开",
      setVibrateOff: "震动：关",
      setClear: "清除本地记录",
      setClearConfirm: "再点一次以确认清除",
      setAbout: "关于与隐私",
      back: "返回",
      clearedToast: "已清除本机记录",
      newBest: "刷新了最高分。",
      achvToast: "成就达成：{name}",
      aboutFoot: "《星环穿刺》为免费单机游戏 \xb7 不联网 \xb7 不收集个人信息"
    }
  };
});