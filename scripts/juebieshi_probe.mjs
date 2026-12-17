// ============================================================
// 诀别诗参数真值探针（2026-12-17）：邪修 immortal+找怪假人打穿关10，逐关采样
//   等级/攻击/寿命上限（=「多余心」真值）/绿妖实血/妖王实血（含逐关 ramp 的刷怪真值），
// 再按四条曲线算刀数表：无命格 / 平率3% / 平率4% / 阶梯5-3-2（关1-3:5%/关4-6:3%/关7起:2%）。
// 折算公式按 atkMult 乘法链旁挂一份：atk×(1 + 率×(上限-1))。
// 只量伤害账：1 条命的生存/赌桌经济是玩法层，归实机验收，这里不量。
// 用法：node scripts/juebieshi_probe.mjs [种子数=3]   前提：wx/game.js 是最新构建
// ============================================================
import { readFileSync } from 'fs';
import { join } from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const bundle = readFileSync(join(ROOT, 'wx', 'game.js'), 'utf8');
const NS = +(process.argv[2] || 3);

// ---- 假 2D 上下文（mode_sim.mjs 同款） ----
const stats = { frames: 0, drawImage: 0, fillText: 0, fillRect: 0 };
function fakeCtx() {
  const grad = { addColorStop() {} };
  return {
    setTransform() {}, transform() {}, translate() {}, scale() {}, rotate() {},
    save() {}, restore() {},
    clearRect() {}, fillRect() { stats.fillRect++; }, strokeRect() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
    arc() {}, arcTo() {}, ellipse() {}, quadraticCurveTo() {}, bezierCurveTo() {},
    rect() {}, clip() {}, fill() {}, stroke() {},
    fillText() { stats.fillText++; }, strokeText() {},
    measureText: s => ({ width: String(s).length * 8 }),
    drawImage() { stats.drawImage++; },
    createImageData: (w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w || 1, height: h || 1 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w || 1, height: h || 1 }),
    putImageData() {},
    createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => null,
    setLineDash() {},
    imageSmoothingEnabled: true, imageSmoothingQuality: 'high',
    globalAlpha: 1, globalCompositeOperation: 'source-over',
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10,
    lineDashOffset: 0, font: '', textAlign: 'left', textBaseline: 'alphabetic',
    shadowBlur: 0, shadowColor: '', shadowOffsetX: 0, shadowOffsetY: 0,
  };
}
function fakeCanvas(w = 300, h = 150) {
  const ctx = fakeCtx();
  const cv = {
    width: w, height: h, style: {},
    getContext: () => ctx,
    addEventListener() {}, removeEventListener() {},
    requestAnimationFrame: cb => setTimeout(() => { stats.frames++; cb(nowMs()); }, 16),
    cancelAnimationFrame: id => clearTimeout(id),
    setPointerCapture() {}, releasePointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }),
  };
  ctx.canvas = cv;
  return cv;
}
function fakeAudioCtx() {
  return {
    sampleRate: 44100, currentTime: 0, state: 'running',
    resume() {}, destination: {},
    createOscillator: () => ({ type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, onended: null }),
    createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }),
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
function nowMs() { return Date.now() - t0; }
const sandbox = {
  wx: wxMock, GameGlobal: null, console,
  setTimeout, setInterval, clearTimeout, clearInterval,
  performance: { now: () => Date.now() - t0 },
};
sandbox.GameGlobal = sandbox;
const ctx = vm.createContext(sandbox);
vm.runInContext(bundle, ctx, { timeout: 30000, filename: 'game.js' });
console.log('[ok] bundle 顶层求值通过');
await new Promise(r => setTimeout(r, 2500));

const ev = code => vm.runInContext(code, ctx, { timeout: 120000 });

// ---- 停自带循环，改手动泵帧 + 采样器 ----
ev('Main._armRaf = function () {};');
await new Promise(r => setTimeout(r, 200));

ev(`
(function () {
  var DT = 50;
  window.__sim = { now: Main._last, S: null, OUT: [] };
  performance.now = function () { return window.__sim.now; };   // 时钟钉死（mode_sim 同款口径）
  Rogue.hurtPlayer = function () { return false; };             // immortal：打不死
  Main.onRunDeath = function () { Rogue.run.hp = Talents.maxHp(Rogue.run); Main.room.state = 'fight'; Main.room.invuln = 2; };
  function click(ids) {
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i], b = null;
      if (id.charAt(0) === '~') { var pre = id.slice(1); b = UI.btns.find(function (x) { return x.en && String(x.id).indexOf(pre) === 0; }); }
      else b = UI.btns.find(function (x) { return x.en && x.id === id; });
      if (b) { Main.room.onClick(b.x + b.w / 2, b.y + b.h / 2); return b.id; }
    }
    return null;
  }
  function autoModal(rm) {   // mode_sim 同款逐类点钮（假人自动过弹窗）
    var M = rm.modal; if (!M) return;
    var S = window.__sim.S, K = M.kind, id = null;
    if (K === 'tip') id = ['tipOk'];
    else if (K === 'debut') id = ['db_ok'];
    else if (K === 'talent') id = ['~talent'];
    else if (K === 'gift') id = ['gift_ok'];
    else if (K === 'awaken') id = ['awaken_ok'];
    else if (K === 'contract') id = [S.contract || 'ct_none'];
    else if (K === 'event') id = M.resultText ? ['ev_ok'] : ['~ev_ch', 'ev_leave'];
    else if (K === 'equip') id = [(Equip.score(M.item) > Equip.score((Rogue.run.equip || {})[M.item.slot])) ? 'eq_put' : 'eq_drop'];
    else if (K === 'chest') id = ['ch_ok'];
    else if (K === 'waveask') {
      var ask = S.ask || 'wa_go';
      if (M.gate && !M.gatePaid) id = ['wa_pay', 'wa_cash'];
      else id = [ask];
    }
    else if (K === 'bossGate') id = ['bg_ok'];
    else if (K === 'branch1') id = [S.b1 || 'b1_fu'];
    else if (K === 'branch2') id = [S.b2 || 'b2_tianshi'];
    else if (K === 'layer') id = ['ly_go'];
    else if (K === 'redraw') id = ['~rd'];
    else if (K === 'bag') id = ['bagClose'];
    if (!id) { S.unknown = S.unknown || []; if (S.unknown.indexOf(K) < 0) S.unknown.push(K); return; }
    click(id);
  }
  window.__sim.start = function () {
    Math.random = (function (s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })((window.__sim.seedBase || 7) >>> 0);
    var S = { unknown: [], lastProgress: 0, lastKills: 0, t0: window.__sim.now, ask: 'wa_go', contract: null, b1: null, b2: null, lastRecL: 0, stopReason: null };
    window.__sim.S = S;
    window.__sim.OUT.length = 0;
    try { localStorage.clear(); } catch (e) {}
    Save.data = Save.fresh();
    Main._skipDraft = true;
    Rogue.run = null; Main.room = null; Main.scene = 'menu'; Main.settle = null; Main._modeCried = false; Main._screenSeen = undefined; window.__lastErr = null;
    Main.launchRun('taoist', 'fanjian', 'lever');
    S.lastProgress = window.__sim.now; S.lastKills = 0;
    return Main.scene;
  };
  window.__sim.pump = function (frames) {
    var S = window.__sim.S;
    for (var i = 0; i < frames; i++) {
      window.__sim.now += DT;
      Main._loop(window.__sim.now);
      var rm = Main.room, r = Rogue.run;
      if (rm && r && Main.scene === 'room' && rm.state !== 'dead') r.hp = Math.max(r.hp, Talents.maxHp(r));   // immortal 回满
      if (rm && r && Main.scene === 'room' && rm.state === 'fight' && !rm.modal) {
        var best = null, bd = 1e9;   // 找怪走位（mode_sim 同款）：离得远点地走过去，贴到 85 内站定
        for (var q = 0; q < rm.mobs.length; q++) { var m = rm.mobs[q]; if (m.hp <= 0) continue; var dd = Math.hypot(m.x - rm.px, m.y - rm.py); if (dd < bd) { bd = dd; best = m; } }
        if (best && bd > 85) rm.walkTo = { x: best.x, y: best.y }; else rm.walkTo = null;
        if (r.layer !== S.lastRecL) {   // 进新关第一帧：记等级/攻击/上限真值
          S.lastRecL = r.layer;
          window.__sim.OUT.push({ L: r.layer, wave: r.wave, lv: r.lv, atk: Talents.atk(r), mh: Talents.maxHp(r), greenHp: 0, bossHp: 0 });
          S.lastProgress = window.__sim.now;
        }
        var rec = window.__sim.OUT[window.__sim.OUT.length - 1];
        for (var j = 0; j < rm.mobs.length; j++) {   // 本关首个绿妖/妖王的实血（刷出来就带 ramp/mobMult，是真值）
          var mm = rm.mobs[j];
          if (!rec.greenHp && mm.variant === 'green' && mm.maxHp) rec.greenHp = mm.maxHp;
          if (!rec.bossHp && mm.boss && mm.maxHp) rec.bossHp = mm.maxHp;
        }
        if (r.kills !== S.lastKills) { S.lastKills = r.kills; S.lastProgress = window.__sim.now; }
      }
      var err = window.__lastErr;
      if (err) { S.stopReason = 'exception'; S.err = String(err && err.stack || err); break; }
      if (Main.scene !== 'room' || !rm || !r) { S.stopReason = 'end:' + Main.scene + (Main.settle && Main.settle.win ? ':win' : ''); break; }
      if (window.__sim.now - S.lastProgress > 240000) { S.stopReason = 'stuck'; break; }
      if (r.layer > 10) { S.stopReason = 'depth10'; break; }
      autoModal(rm);
    }
    return S.stopReason;
  };
})();
`);

// ---- 跑 N 个种子，聚合逐关真值 ----
const rows = [];
for (let k = 0; k < NS; k++) {
  const sd = 7 + k;
  ev(`window.__sim.seedBase = ${sd};`);
  const scene = ev('window.__sim.start()');
  if (scene !== 'room') throw new Error('没进战斗房: ' + scene);
  let reason = null;
  while (!reason) reason = ev('window.__sim.pump(400)');
  const OUT = JSON.parse(ev('JSON.stringify(window.__sim.OUT)'));
  const unknown = JSON.parse(ev('JSON.stringify(window.__sim.S.unknown || [])'));
  const err = ev('window.__sim.S.err || ""');
  console.log(`[种子${sd}] ${reason} 采样${OUT.length}关${unknown.length ? ' 没处理的弹窗:' + unknown.join(',') : ''}${err ? ' 异常:' + err : ''}`);
  rows.push(OUT);
}

// ---- 聚合（逐关取中位数） + 四条曲线刀数表 ----
const med = arr => { const a = arr.filter(x => x > 0).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };
const byL = {};
for (const out of rows) for (const rec of out) (byL[rec.L] = byL[rec.L] || []).push(rec);
const RATES = {
  无命格: null,
  平率3: () => 0.03,
  平率4: () => 0.04,
  阶梯532: L => (L <= 3 ? 0.05 : L <= 6 ? 0.03 : 0.02),
};
const hits = (hp, atk, rate, mh) => Math.ceil(hp / (atk * (1 + rate * (mh - 1))));
const fmt = x => (Math.round(x * 10) / 10).toString();

console.log('\n==== 逐关真值（中位数；上限=多余心来源，绿妖/妖王=刷出实血含ramp） ====');
console.log('关  等级  攻击    上限 | 绿妖血 → 刀数[无命/3%/4%/阶梯] | 妖王血 → 刀数[无命/3%/4%/阶梯]  折算率[3/4/阶梯]');
const oneShot = {};
for (const L of Object.keys(byL).map(Number).sort((a, b) => a - b)) {
  const rs = byL[L];
  const lv = med(rs.map(r => r.lv)), atk = med(rs.map(r => r.atk)), mh = med(rs.map(r => r.mh));
  const gh = med(rs.map(r => r.greenHp)), bh = med(rs.map(r => r.bossHp));
  const rateOf = k => (RATES[k] ? RATES[k](L) : 0);
  const gH = R0 => (gh ? hits(gh, atk, R0, mh) : '-');
  const bH = R0 => (bh ? hits(bh, atk, R0, mh) : '-');
  for (const k of Object.keys(RATES)) { const g = gH(rateOf(k)); if (g === 1) (oneShot[k] = oneShot[k] || []).push(L); }
  console.log(`${String(L).padStart(2)}  Lv${String(lv).padStart(2)}  ${fmt(atk).padStart(5)}  ${String(mh).padStart(3)} | ${String(gh).padStart(4)} → [${gH(0)}/${gH(rateOf('平率3'))}/${gH(rateOf('平率4'))}/${gH(rateOf('阶梯532'))}] | ${bh ? String(bh).padStart(4) + ' → [' + [bH(0), bH(rateOf('平率3')), bH(rateOf('平率4')), bH(rateOf('阶梯532'))].join('/') + ']' : '  - '}  [${[0.03, 0.04, rateOf('阶梯532')].map(r => '+' + Math.round(r * (mh - 1) * 100) + '%').join('/')}]`);
}
console.log('\n一刀秒检查（绿妖）: ' + Object.keys(oneShot).map(k => k + '→关' + oneShot[k].join(',')).join('  ') || '四条曲线都没有一刀秒');
const last = byL[Math.max(...Object.keys(byL).map(Number))];
if (last && med(last.map(r => r.bossHp))) {
  const L10 = Math.max(...Object.keys(byL).map(Number));
  const rs = byL[L10], atk = med(rs.map(r => r.atk)), mh = med(rs.map(r => r.mh)), bh = med(rs.map(r => r.bossHp));
  console.log(`关${L10} 妖王战时长（0.9秒/刀，不含技能定格）: 无命 ${fmt(hits(bh, atk, 0, mh) * 0.9)}s | 平率3 ${fmt(hits(bh, atk, 0.03, mh) * 0.9)}s | 平率4 ${fmt(hits(bh, atk, 0.04, mh) * 0.9)}s | 阶梯 ${fmt(hits(bh, atk, 0.02, mh) * 0.9)}s`);
}
console.log(`\n[计时] ${(Date.now() - t0) / 1000 > 1 ? ((Date.now() - t0) / 1000).toFixed(1) + 's' : Date.now() - t0 + 'ms'}`);
process.exit(0);
