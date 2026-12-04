// ============================================================
// 小游戏 bundle 离线冒烟测试：node 里模拟 wx 环境，完整跑 wx/game.js
// 抓：引用错误/TDZ、垫片集成错、启动链（Pixel.init→Assets.load→MenuUI 首帧）异常
// 用法：node scripts/wx_smoke.mjs
// 断言口径：跑若干帧后 window.__lastErr 必须为空 + 画面绘制活动 > 0
// ============================================================
import { readFileSync } from 'fs';
import { join } from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const bundle = readFileSync(join(ROOT, 'wx', 'game.js'), 'utf8');

// ---- 计数器与假 2D 上下文 ----
const stats = { frames: 0, drawImage: 0, fillText: 0, fillRect: 0, errors: [] };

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

// ---- 假音频 ----
function fakeAudioCtx() {
  return {
    sampleRate: 44100, currentTime: 0, state: 'running',
    resume() {}, destination: {},
    createOscillator: () => ({ type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, onended: null }),
    createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }),
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
    createBufferSource: () => ({ buffer: null, connect() {}, start() {}, stop() {} }),
  };
}

// ---- 假 wx ----
const storage = new Map();
const touchCbs = { start: [], move: [], end: [], cancel: [] };
const wxMock = {
  getSystemInfoSync: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }),
  createCanvas: (() => {
    let n = 0;
    return () => (n++ === 0 ? fakeCanvas(1170, 2532) : fakeCanvas());
  })(),
  createImage: () => {
    const img = {};
    let v = '';
    Object.defineProperty(img, 'src', {
      get: () => v,
      set(s) {
        v = s;
        setTimeout(() => { img.width = 64; img.height = 64; if (img.onload) img.onload(); }, 0);
      },
      configurable: true,
    });
    return img;
  },
  onTouchStart: cb => touchCbs.start.push(cb),
  onTouchMove: cb => touchCbs.move.push(cb),
  onTouchEnd: cb => touchCbs.end.push(cb),
  onTouchCancel: cb => touchCbs.cancel.push(cb),
  onWindowResize() {}, onHide() {},
  getStorageSync: k => (storage.has(k) ? storage.get(k) : ''),
  setStorageSync: (k, v2) => storage.set(k, v2),
  removeStorageSync: k => storage.delete(k),
  clearStorageSync: () => storage.clear(),
  getFileSystemManager: () => ({ readFileSync: (p, enc) => readFileSync(join(ROOT, 'wx', p), enc) }),
  getLaunchOptionsSync: () => ({ query: {} }),
  createWebAudioContext: fakeAudioCtx,
};

// ---- 环境装配：GameGlobal 自引用即全局，游戏裸名引用才能命中垫片 ----
const sandbox = {
  wx: wxMock,
  GameGlobal: null,
  console,
  setTimeout, setInterval, clearTimeout, clearInterval,
  performance: { now: () => Date.now() },
};
sandbox.GameGlobal = sandbox;
const ctx = vm.createContext(sandbox);

const t0 = Date.now();
try {
  vm.runInContext(bundle, ctx, { timeout: 30000, filename: 'game.js' });
} catch (e) {
  console.error('✗ bundle 顶层求值崩溃：', e && e.stack || e);
  process.exit(1);
}
console.log('[ok] bundle 顶层求值通过（adapter + 18 文件 + 引导）');

// ---- 等帧跑起来 + 素材异步加载完 ----
function nowMs() { return Date.now() - t0; }
await new Promise(r => setTimeout(r, 2500));

// ---- 模拟点击（主菜单中央，开局大钮附近）----
for (const cb of touchCbs.start) cb({ changedTouches: [{ identifier: 1, clientX: 195, clientY: 620 }] });
for (const cb of touchCbs.end) cb({ changedTouches: [{ identifier: 1, clientX: 195, clientY: 620 }] });
await new Promise(r => setTimeout(r, 1200));

// ---- 战斗房演习：直接开一局进战斗房，点空地/点顶栏/滑动 + 完整触摸拖动链 ----
// （2026-12-04 补：onTap 里 R is not defined 这类引用错误只在战斗中点地才炸，纯跑帧抓不到）
try {
  vm.runInContext(`
    Rogue.startRun('taoist', 'fanjian', 'normal');
    Main.startRoom('combat');
    Main.room.onTap(180, 420);          // 点空地：走过去（曾经炸 R 的那行）
    Main.room.onTap(60, 100);           // 点地图上沿：走位钳制分支
    Main.room.onSwipe(40, 0);           // 滑动挥砍
  `, ctx, { filename: 'smoke-combat.js' });
} catch (e) {
  console.error('✗ 战斗房演习崩溃：', e && e.stack || e);
  process.exit(1);
}
// wx 触摸回调 → pointer 合成事件 → Main 手势状态机 → walkTo 的整条链
for (const cb of touchCbs.start) cb({ changedTouches: [{ identifier: 2, clientX: 195, clientY: 522 }] });
for (const cb of touchCbs.move) cb({ changedTouches: [{ identifier: 2, clientX: 260, clientY: 560 }] });
for (const cb of touchCbs.end) cb({ changedTouches: [{ identifier: 2, clientX: 260, clientY: 560 }] });
await new Promise(r => setTimeout(r, 800));

// ---- 弹窗走查（2026-12-04 底栏四钮：装备/宝物/行囊/必杀技 + 弹窗三页签各画一遍）----
// 战斗是实时的：上一段演习的假人等不到这里就被围殴死了（死屏没底栏=按钮登记表空）。
// 走查前重开一局满状态，每步前补满命，全程 <1.5s 打不完一波。
try {
  vm.runInContext(`
    Rogue.startRun('taoist', 'fanjian', 'normal');
    Main.startRoom('combat');
    if (!Main.room || Main.scene !== 'room') throw new Error('没进战斗房');
  `, ctx, { filename: 'smoke-bag0.js' });
  await new Promise(r => setTimeout(r, 300));       // 让底栏至少画过几帧（UI.btns 登记）
  vm.runInContext(`
    Main.room.modal = null; Main.room.state = 'fight';   // 关掉开局自动弹的新妖首见弹窗（debut 挡住底栏 !this.modal 分支）
    Rogue.run.mh = 9;
    Main.room.onTap(48, 606);           // 装备钮 → equip 页
    if (!Main.room.modal || Main.room.modal.tab !== 'equip') throw new Error('装备页没开: ' + (Main.room.modal && Main.room.modal.tab));
  `, ctx, { filename: 'smoke-bag1.js' });
  await new Promise(r => setTimeout(r, 200));       // equip 页画几帧
  vm.runInContext(`
    Rogue.run.mh = 9;
    Main.room.onTap(146, 548);          // 页签 宝物 → treasure 页
    if (!Main.room.modal || Main.room.modal.tab !== 'treasure') throw new Error('宝物页没切到: ' + (Main.room.modal && Main.room.modal.tab));
  `, ctx, { filename: 'smoke-bag2.js' });
  await new Promise(r => setTimeout(r, 200));       // treasure 页画几帧
  vm.runInContext(`
    Rogue.run.mh = 9;
    Main.room.onTap(224, 548);          // 页签 行囊 → items 页
    if (!Main.room.modal || (Main.room.modal.tab || 'items') !== 'items') throw new Error('行囊页没切到: ' + (Main.room.modal && Main.room.modal.tab));
  `, ctx, { filename: 'smoke-bag3.js' });
  await new Promise(r => setTimeout(r, 200));       // items 页画几帧
  vm.runInContext(`
    Main.room.onTap(297, 548);          // 合上
    if (Main.room.modal) throw new Error('合上没关弹窗');
    Main.room.onTap(136, 606);          // 宝物钮直跳 treasure 页
    if (!Main.room.modal || Main.room.modal.tab !== 'treasure') throw new Error('宝物钮直跳失败');
    Main.room.onTap(297, 548);          // 合上收尾
    if (Main.room.modal) throw new Error('收尾合上没关');
  `, ctx, { filename: 'smoke-bag4.js' });
  await new Promise(r => setTimeout(r, 200));
} catch (e) {
  console.error('✗ 弹窗走查崩溃：', e && e.stack || e);
  process.exit(1);
}

const lastErr = sandbox.GameGlobal.window && sandbox.GameGlobal.window.__lastErr;
const pass = !lastErr && stats.frames > 10 && stats.fillText > 0;

console.log('---- 冒烟结果 ----');
console.log('  帧数:', stats.frames, '| drawImage:', stats.drawImage, '| fillText:', stats.fillText, '| fillRect:', stats.fillRect);
console.log('  存储写入:', [...storage.keys()].join(', ') || '(无)');
console.log('  循环异常 __lastErr:', lastErr ? (lastErr && lastErr.stack || String(lastErr)) : '无');
console.log(pass ? '✓ 冒烟通过' : '✗ 冒烟未过');
process.exit(pass ? 0 : 1);
