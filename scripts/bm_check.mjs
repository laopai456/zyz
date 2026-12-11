// ============================================================
// 黑色星期市离线点验（2026-12-10 黑市批）：node vm 里跑 wx/game.js（js/ 的单文件构建）
// 验：功德落盘 / 黑市账落盘 / 货单文案逐字 / launchRun 开局吃货 / 黑市屏画与买钮 / 主菜单入口钮
// 用法：node scripts/bm_check.mjs   （前提：wx/game.js 是 js/ 最新构建，落后先跑 build-wx.mjs）
// ============================================================
import { readFileSync } from 'fs';
import { join } from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const bundle = readFileSync(join(ROOT, 'wx', 'game.js'), 'utf8');

// ---- 假 2D 上下文 / 存储（与 mode_sim.mjs 同款，删到只剩用得着的） ----
function fakeCtx() {
  const grad = { addColorStop() {} };
  return {
    setTransform() {}, transform() {}, translate() {}, scale() {}, rotate() {},
    save() {}, restore() {},
    clearRect() {}, fillRect() {}, strokeRect() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
    arc() {}, arcTo() {}, ellipse() {}, quadraticCurveTo() {}, bezierCurveTo() {},
    rect() {}, clip() {}, fill() {}, stroke() {},
    fillText() {}, strokeText() {},
    measureText: s => ({ width: String(s).length * 8 }),
    drawImage() {},
    createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => null,
    setLineDash() {},
    imageSmoothingEnabled: true, globalAlpha: 1, globalCompositeOperation: 'source-over',
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 2,
    font: '', textAlign: 'left', textBaseline: 'alphabetic',
    shadowBlur: 0, shadowColor: '', shadowOffsetX: 0, shadowOffsetY: 0,
  };
}
function fakeCanvas(w = 390, h = 844) {
  const ctx = fakeCtx();
  const cv = {
    width: w, height: h, style: {},
    getContext: () => ctx,
    addEventListener() {}, removeEventListener() {},
    requestAnimationFrame: cb => setTimeout(() => cb(Date.now() - t0), 16),
    cancelAnimationFrame() {},
    setPointerCapture() {}, releasePointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
  };
  ctx.canvas = cv;
  return cv;
}
function fakeAudioCtx() {
  return {
    sampleRate: 44100, currentTime: 0, state: 'running', resume() {}, destination: {},
    createOscillator: () => ({ type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, onended: null }),
    createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
    createBufferSource: () => ({ buffer: null, connect() {}, start() {}, stop() {} }),
  };
}
const storage = new Map();
const wxMock = {
  getSystemInfoSync: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }),
  createCanvas: (() => { let n = 0; return () => (n++ === 0 ? fakeCanvas(1170, 2532) : fakeCanvas()); })(),
  createImage: () => {
    const img = {};
    let v = '';
    Object.defineProperty(img, 'src', {
      get: () => v,
      set(s) { v = s; setTimeout(() => { img.width = 64; img.height = 64; if (img.onload) img.onload(); }, 0); },
      configurable: true,
    });
    return img;
  },
  onTouchStart() {}, onTouchMove() {}, onTouchEnd() {}, onTouchCancel() {},
  onWindowResize() {}, onHide() {},
  getStorageSync: k => (storage.has(k) ? storage.get(k) : ''),
  setStorageSync: (k, v2) => storage.set(k, v2),
  removeStorageSync: k => storage.delete(k),
  clearStorageSync: () => storage.clear(),
  getFileSystemManager: () => ({ readFileSync: (p, enc) => readFileSync(join(ROOT, 'wx', p), enc) }),
  getLaunchOptionsSync: () => ({ query: {} }),
  createWebAudioContext: fakeAudioCtx,
};
const t0 = Date.now();
const sandbox = { wx: wxMock, console, setTimeout, setInterval, clearTimeout, clearInterval, performance: { now: () => Date.now() - t0 } };
sandbox.GameGlobal = sandbox;
const ctx = vm.createContext(sandbox);
vm.runInContext(bundle, ctx, { timeout: 30000, filename: 'game.js' });
await new Promise(r => setTimeout(r, 2500));
const ev = code => vm.runInContext(code, ctx, { timeout: 60000 });
sandbox.__ctx = fakeCtx();

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.error('  ✗ ' + msg); } };

// ---- 1. 主菜单入口钮 + 黑市屏绘制不炸 ----
console.log('[1] 屏与入口');
ok(ev('UI.begin(); MenuUI.drawMenu(__ctx); UI.btns.some(function(b){return b.id==="market";})'), '主菜单注册了 market 入口钮');
ev('Main.scene="market"; MenuUI.drawMarket(__ctx);');
ok(ev('UI.btns.filter(function(b){return String(b.id).indexOf("bm_")===0;}).length') === 7, '黑市屏注册 6 个买钮 + 返回钮');

// ---- 2. 货单文案逐字（2026-12-10 用户拍板句） ----
console.log('[2] 货单文案');
const want = [
  ['incense', '香烛', '下局开局行囊添两张符丹', 100],
  ['mp', '灵力香', '下局开局灵力加10', 80],
  ['reroll', '重抽券', '下局命格可重抽一次', 150],
  ['guard', '保命符', '第一次致命伤免死', 500],
  ['gear', '紫装保底', '下局第一件补给必出紫以上', 800],
  ['lamp', '长明灯', '下局寿命上限加1 - 至多加到4', 1000],
];
for (const [id, name, desc, price] of want) {
  const g = ev(`JSON.stringify((function(){var g=MenuUI.MARKET_GOODS.filter(function(x){return x.id==="${id}";})[0];return g?{n:g.name,d:g.desc,p:g.price,c:g.cap}:null;})())`);
  const o = JSON.parse(g);
  ok(!!o && o.n === name && o.d === desc && o.p === price, `${name}：名/句/价全对${o && o.n !== name ? '（实际=' + g + '）' : ''}`);
}
ok(ev('MenuUI.MARKET_GOODS.filter(function(x){return x.id==="lamp";})[0].cap') === 3, '长明灯囤货上限=3');

// ---- 3. 功德落盘 ----
console.log('[3] 功德落盘');
ev('Save.data.merit = 0; Save.saveMerit();');
ev('Save.addMerit(600);');
ok(storage.get('zyz_merit') === '600', 'addMerit 写穿 localStorage（zyz_merit=600）');
ev('Save.load();');
ok(ev('Save.data.merit') === 600, '重载后功德还在（600）');
ok(ev('Save.spendMerit(1000)') === false, '余额不足拒付（1000>600=false）');
ok(ev('Save.spendMerit(150)') === true && ev('Save.data.merit') === 450, 'spendMerit 扣款对（600-150=450）');
ev('Save.load();');
ok(ev('Save.data.merit') === 450, '扣款也落盘（重载=450）');

// ---- 4. 黑市账落盘 + takeBM 清账 ----
console.log('[4] 黑市账');
ev('Save.addBM("lamp", 4); Save.addBM("guard", 1);');
ok(JSON.parse(storage.get('zyz_blackmarket')).lamp === 4, 'addBM 写穿 localStorage');
ev('Save.load();');
ok(ev('Save.bmCount("lamp")') === 4 && ev('Save.bmCount("guard")') === 1, '重载后囤货还在');
const taken = JSON.parse(ev('JSON.stringify(Save.takeBM())'));
ok(taken.lamp === 4 && taken.guard === 1, 'takeBM 整袋带走');
ok(ev('Save.bmCount("lamp")') === 0 && storage.get('zyz_blackmarket') === '{}', '带走即清账（内存+落盘都空）');

// ---- 5. launchRun 开局吃货 ----
console.log('[5] 开局吃货（散修）');
ev('Save.addBM("lamp", 5); Save.addBM("mp", 2); Save.addBM("incense", 1); Save.addBM("reroll", 1); Save.addBM("guard", 1); Save.addBM("gear", 1);');
ev('Main.launchRun("taoist", "fanjian", "normal");');
ok(ev('Rogue.run.maxHpBonus') === 3, `长明灯5盏只吃3（散修1心→4封顶，实际=${ev('Rogue.run.maxHpBonus')}）`);
ok(ev('Rogue.run.shenli') === 20, `灵力香×2=开局10+20顶到上限20（实际=${ev('Rogue.run.shenli')}）`);
ok(ev('Rogue.run._rerollVoucher') === true, '重抽券上账');
ok(ev('Rogue.run._guardCharm') === 1, '保命符上账');
ok(ev('Rogue.run._purpleFirst') === true, '紫装保底上账');
ok(ev('Rogue.run.items.length') === 2, `香烛=行囊添两张符丹（实际${ev('Rogue.run.items.length')}张）`);
ok(ev('Rogue.run.items.every(function(id){return ["jinchuang","huichun","jinzhongfu","dahuandan"].indexOf(id)>=0;})'), '塞的都是丹符池里的货');
ok(ev('Rogue.run.items.length <= Events.bagCap(Rogue.run)'), '不流行囊上限');
ok(JSON.parse(storage.get('zyz_blackmarket') || '{}') && Object.keys(JSON.parse(storage.get('zyz_blackmarket'))).length === 0, '吃完整袋账清空');
ok(ev('Rogue.run.hp') === ev('Talents.maxHp(Rogue.run)'), '寿命上限加1连当前命一起补满');

// ---- 6. 黑市买钮交互 ----
console.log('[6] 买钮交互');
ev('Main.scene="market"; Save.data.merit = 0; Save.saveMerit(); MenuUI.drawMarket(__ctx);');
const buyBtn = JSON.parse(ev(`JSON.stringify(UI.btns.filter(function(b){return b.id==="bm_incense";})[0]||null)`));
ev(`MenuUI.clickMarket(${buyBtn.x + buyBtn.w / 2}, ${buyBtn.y + buyBtn.h / 2});`);
ok(ev('MenuUI._bmMsg') === '功德不够', '买不起点灰钮：报「功德不够」');
ok(ev('Save.bmCount("incense")') === 0, '拒买不扣不囤');
ev('Save.data.merit = 300; Save.saveMerit(); MenuUI.drawMarket(__ctx);');
ev(`MenuUI.clickMarket(${buyBtn.x + buyBtn.w / 2}, ${buyBtn.y + buyBtn.h / 2});`);
ok(ev('Save.bmCount("incense")') === 1 && ev('Save.data.merit') === 200, '买得起：扣100囤1（300→200）');
const lampBtn = JSON.parse(ev(`JSON.stringify(UI.btns.filter(function(b){return b.id==="bm_lamp";})[0]||null)`));
ev('Save.addBM("lamp", 3); MenuUI.drawMarket(__ctx);');
const lampBtnFull = JSON.parse(ev(`JSON.stringify(UI.btns.filter(function(b){return b.id==="bm_lamp";})[0]||null)`));
ok(lampBtnFull && lampBtnFull.en === false, '长明灯囤满3盏：钮灰死点不动');
ev(`MenuUI.clickMarket(${lampBtn.x + lampBtn.w / 2}, ${lampBtn.y + lampBtn.h / 2});`);
ok(ev('Save.bmCount("lamp")') === 3, '灰死钮点击无效');

console.log(`\n---- 点验完：${pass} 过 / ${fail} 挂 ----`);
process.exit(fail ? 1 : 0);
