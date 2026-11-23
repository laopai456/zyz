// v8 经济带校准：三档走查（速通收山/午休死亡/妖气全通）——验证结算帽落带
// 跑法：node out/calib-v8.js（只读 config/rogue 数值，手工建模收入流，不依赖浏览器）
const fs = require('fs');
eval(fs.readFileSync('js/config.js', 'utf8') + '\n;globalThis.CONFIG = CONFIG;');

// 收入模型（与 rogue.js 新定价一致）：
//   杀怪 1/只 · 层末 4×yaoMult · 妖王 16×yaoMult · 宝箱 6~14(均10)×yaoMult(守宝×2 摊进期望)
//   事件均~6 · 妖穴押注不产功德（产装备）；闸费 TOLL[0..k]
function run({ depth, yaoPerLayer, chestLuck }) {
  const R = CONFIG.ROGUE;
  let merit = 0, yaoqi = 0, tolls = 0, layer = 1;
  const quota = n => Math.min(R.TOLL ? 8 : 8, 5 + Math.floor(n * 0.3));   // quota [5,0.3,8]
  for (; layer <= depth; layer++) {
    const rooms = 2;                                   // combat [2,2,6] → 2 间
    const kills = rooms * quota(layer);
    merit += kills * 1;                                // 杀怪（不吃妖气）
    merit += Math.round(4 * (1 + 0.1 * yaoqi));        // 层末
    if (layer % 5 === 0) merit += Math.round(16 * (1 + 0.1 * yaoqi));   // 妖王层
    merit += Math.round(10 * (1 + 0.1 * yaoqi) * (chestLuck || 1));     // 宝箱（守宝期望已摊）
    merit += 6;                                        // 事件
    if (yaoPerLayer && layer < depth) yaoqi++;         // 每层层末选深入（最后一层不用）
    // 闸口：TOLL_LAYERS [3,5,7,9]
    const gi = R.TOLL_LAYERS.indexOf(layer);
    if (gi >= 0 && layer < depth) tolls += R.TOLL[gi];
  }
  const base = R.CASH_OUT_BASE[Math.min(depth, R.CASH_OUT_BASE.length - 1)];
  const keep = Math.min(Math.round(Math.max(0, merit - tolls) * R.KEEP_RATE), R.KEEP_CAP);
  const cash = base + keep;
  return { depth, merit, tolls, net: merit - tolls, base, keep, cashout: cash, death: Math.round(cash * R.DEATH_RATE) };
}

const cases = [
  ['怂局：4层收手（妖气0）', run({ depth: 4, yaoPerLayer: false })],
  ['怂局：6层收手（妖气5）', run({ depth: 6, yaoPerLayer: true })],
  ['午休死亡：8层力尽（妖气7）', run({ depth: 8, yaoPerLayer: true })],
  ['贪局：9层闸口破产（妖气8）', run({ depth: 9, yaoPerLayer: true })],
  ['头奖：10层全通（妖气9）', (() => { const r = run({ depth: 10, yaoPerLayer: true, chestLuck: 1.2 }); r.cashout += 150; return r; })()],
];
console.log('场景'.padEnd(24), '毛功德', '闸费', '净剩', '收山奖', '带走', '收山结算', '死亡结算');
for (const [name, r] of cases)
  console.log(name.padEnd(22), String(r.merit).padStart(5), String(r.tolls).padStart(5), String(r.net).padStart(5),
    String(r.base).padStart(5), String(r.keep).padStart(5), String(r.cashout).padStart(6), String(r.death).padStart(6));
console.log('\n目标带：收山/死亡局 100-300 · 全通 570（稀有大奖）');
