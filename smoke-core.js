/* 临时验收脚本：不加载 wx / canvas，只跑核心状态机，验证反编译产物逻辑完整 */
const path = require("path");
const CORE = require(path.join(__dirname, "src/js/core.js"));
const CONFIG = require(path.join(__dirname, "src/js/config.js"));

const g = new CORE.Game({});
g.switchState("playing");
g.soundOn = false;

let guard = 0;
function fireAndSettle() {
  g.fire();
  // 走真实时序：tick 推进发射补间，落位后 shot 归 null
  while (g.shot && guard++ < 2000) g.update(0.016);
}

const log = [];
for (let i = 0; i < 40 && g.state === "playing"; i++) {
  fireAndSettle();
  if (g.state !== "playing") break;
  // 让圆盘转一会儿再插下一根，制造真实角度差
  for (let k = 0; k < 20; k++) g.update(0.016);
  if (i === 7 || i === 15) log.push({ at: i + 1, score: g.score, level: g.level, speed: +g.speed.toFixed(3), needles: g.needles.length });
}

console.log(JSON.stringify({
  state: g.state,
  placed: g.placed,
  score: g.score,
  level: g.level,
  speed: +g.speed.toFixed(3),
  needles: g.needles.length,
  ringClears: Math.floor(g.placed / CONFIG.RING_SIZE),
  overSub: g.state === "over" ? g.overSub : null,
  checkpoints: log
}, null, 2));
