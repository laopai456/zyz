// ===== 自动生成：node scripts/build-wx.mjs，勿手改；源头在 js/ 与 wx/adapter.js =====

/* global wx, GameGlobal */

// ---- 屏幕 ----
const __sys = wx.getSystemInfoSync();
let __SCREEN_W = __sys.windowWidth;
let __SCREEN_H = __sys.windowHeight;
const __DPR = Math.max(1, Math.min(__sys.pixelRatio || 1, 3));   // 游戏读 window.devicePixelRatio 用（cap 3 同浏览器版）
const __Q = Math.min(__DPR, 2);                                   // 真实渲染清晰度（device px / css px），真机帧率不行就调这里

// 主画布：第一次 wx.createCanvas() = 满屏屏上画布，必须先于一切离屏创建
const __real = wx.createCanvas();

// ---- 信箱适配 ----
// css 层：360×640 逻辑坐标 → 有效区（居中留黑带）
let __fit = Math.min(__screenFit(), 4);           // css px / 逻辑单位
// device 层：有效区在缓冲区里的缩放与偏移
let __S = 1, __K = 1, __OX = 0, __OY = 0, __BW = 0, __BH = 0;

function __screenFit() {
  return Math.min(__SCREEN_W / 360, __SCREEN_H / 640);
}

function __layout() {
  __fit = Math.min(__screenFit(), 4);
  __BW = Math.round(__SCREEN_W * __Q);
  __BH = Math.round(__SCREEN_H * __Q);
  __real.width = __BW;
  __real.height = __BH;
  __S = __fit * __Q;                              // device px / 逻辑单位（信箱有效区缩放）
  __K = __BW / (360 * __DPR);                     // 虚拟缓冲(360×dpr) → 真实缓冲 的映射系数
  __OX = (__BW - 360 * __S) / 2;
  __OY = (__BH - 640 * __S) / 2;
}
__layout();
console.log('[wx] 屏', __SCREEN_W + 'x' + __SCREEN_H, 'dpr', __DPR, '清晰度', __Q, '缩放', __fit.toFixed(3), '缓冲', __BW + 'x' + __BH, '偏移', Math.round(__OX) + ',' + Math.round(__OY));   // 真机开调试(vConsole)对这条=满屏适配参数一眼见分晓

// ---- 主画布代理（document.getElementById('game') 的返回物）----
// width/height 读写伪装成 360×dpr 画布，真实缓冲固定满屏
const __fakeW = { v: 360 };
const __fakeH = { v: 640 };
const __canvasHandlers = {};
const __canvasProxy = {
  getContext() { return __ctxProxy; },
  addEventListener(t, f) { (__canvasHandlers[t] = __canvasHandlers[t] || []).push(f); },
  removeEventListener(t, f) {
    const l = __canvasHandlers[t];
    if (l) { const i = l.indexOf(f); if (i >= 0) l.splice(i, 1); }
  },
  setPointerCapture() {}, releasePointerCapture() {},
  getBoundingClientRect() {
    const left = (__SCREEN_W - 360 * __fit) / 2;
    const top = (__SCREEN_H - 640 * __fit) / 2;
    return {
      left, top,
      width: 360 * __fit, height: 640 * __fit,
      right: left + 360 * __fit, bottom: top + 640 * __fit,
      x: left, y: top,
    };
  },
};
Object.defineProperty(__canvasProxy, 'width', { get: () => __fakeW.v, set(v) { __fakeW.v = v; } });
Object.defineProperty(__canvasProxy, 'height', { get: () => __fakeH.v, set(v) { __fakeH.v = v; } });
Object.defineProperty(__canvasProxy, 'style', { value: {}, configurable: true });

// ---- ctx 代理：拦截 setTransform 复合适配矩阵，其余全透传 ----
const __realCtx = __real.getContext('2d');
const __ctxProxy = new Proxy(__realCtx, {
  get(t, k) {
    if (k === 'setTransform') {
      // 游戏的 a=dpr 是「逻辑→虚拟缓冲(360×dpr)」的缩放；__K 才是「虚拟缓冲→真实缓冲」，
      // 两者相乘恰好 = 逻辑→真实。此前误乘成 __S*a（多乘一份 dpr）→ 整帧放大 dpr 倍歪屏。
      return (a, b, c, d, e, f) => {
        // 黑带每帧先擦黑：游戏只清信箱有效区（映射区内），任何一笔画出界（负坐标/超 640 的
        // 浮字粒子等）漏进上下黑带后永不清理=残影。浏览器版画布边界外看不见，真机满屏缓冲全暴露。
        // 本拦截点=游戏每帧重置变换（main.js 帧首），顺手擦带时机正好；游戏随后自设 fillStyle 不受污染。
        t.setTransform(1, 0, 0, 1, 0, 0);
        t.fillStyle = '#000';
        t.fillRect(0, 0, __BW, __OY);                                    // 上带
        t.fillRect(0, __OY + 640 * __S, __BW, __BH - __OY - 640 * __S);  // 下带
        t.fillRect(0, 0, __OX, __BH);                                    // 左带
        t.fillRect(__OX + 360 * __S, 0, __BW - __OX - 360 * __S, __BH);  // 右带
        t.setTransform(__K * a, __K * b, __K * c, __K * d, __K * e + __OX, __K * f + __OY);
      };
    }
    if (k === 'canvas') return __canvasProxy;
    const v = t[k];
    return typeof v === 'function' ? v.bind(t) : v;
  },
  set(t, k, v) { t[k] = v; return true; },
});

// ---- window 垫片 ----
const __winHandlers = {};
const window = {
  devicePixelRatio: __DPR,
  innerWidth: __SCREEN_W,
  innerHeight: __SCREEN_H,
  AudioContext: wx.createWebAudioContext || undefined,   // audio.js: new (window.AudioContext||window.webkitAudioContext)()
  webkitAudioContext: wx.createWebAudioContext || undefined,
  addEventListener(t, f) { (__winHandlers[t] = __winHandlers[t] || []).push(f); },
  removeEventListener(t, f) {
    const l = __winHandlers[t];
    if (l) { const i = l.indexOf(f); if (i >= 0) l.splice(i, 1); }
  },
  dispatchEvent(ev) {
    (ev && ev.type ? __winHandlers[ev.type] || [] : []).forEach(f => { try { f(ev); } catch (e) { console.error(e); } });
    return true;
  },
};
// ---- 标题字体（子集 TTF；menu.js 主菜单标题读 window.__titleFont，未定义=回退系统衬线）----
// 字体=霞鹜文楷 Medium（2026-12-07 用户拍「清晰好认」：马善政毛笔楷书三度反馈看不清，换正楷笔画；OFL 开源）
// 子集再生成：python -m fontTools.subset assets/fonts/LXGWWenKai-Medium.ttf --text="修仙不一样看好，这爆炸会很帅仙生易如反掌" --output-file=assets/fonts/title-subset.ttf --no-hinting
// （改标题措辞必须重跑，缺字会掉回衬线）
try {
  const __fam = wx.loadFont && wx.loadFont('fonts/title-subset.ttf');
  if (__fam) window.__titleFont = `"${__fam}","LXGW WenKai","MaShanZheng","Noto Serif SC","STZhongsong","KaiTi","SimSun",serif`;
} catch (e) { /* 老基础库无此 API：静默回退 */ }

// ---- document 垫片 ----
const document = {
  getElementById(id) { return id === 'game' ? __canvasProxy : null; },
  createElement(tag) { return tag === 'canvas' ? wx.createCanvas() : null; },   // 第二次起 = 离屏画布
  addEventListener() {}, removeEventListener() {},
  fonts: { load() { return Promise.resolve([]); } },   // 书法字体不进包，预热调用直接空转
};

// ---- Image 垫片：剥掉 ?v= 防缓存参数（包内路径不认查询串）----
// webp→png 别名：构建期把模式图转成 png 入包（部分机型不支持 webp），
// 但游戏代码硬路径是 .png（assets.js:81-98）——这里就地改读包内同名 .png
function __aliasSrc(v) {
  let p = String(v).split('?')[0];
  if (/\.png$/i.test(p)) p = p.replace(/\.png$/i, '.png');
  return p;
}

function Image() {
  const img = wx.createImage();
  // 找到底层 src 属性（访问器或可写值属性都接），包一层剥查询串+别名。
  // 真机的原生 Image 未必给可扒的存取器——只认 desc.set 的旧写法在真机上静默失效，
  // 图片全按「路径?时间戳」找不到（2026-12-07 真机首预览「显示不对」根因之一；构建期已把
  // bundle 里的 ？v= 与 .png 一并清掉，这里属兜底，管住运行时拼出来的其它路径）。
  let orig = null, proto = img;
  while (proto && !orig) {
    orig = Object.getOwnPropertyDescriptor(proto, 'src');
    proto = Object.getPrototypeOf(proto);
  }
  if (orig && (orig.set || orig.writable)) {
    let last = '';
    const mine = {
      get() { return orig.get ? orig.get.call(img) : last; },
      set(v) {
        last = __aliasSrc(v);
        if (orig.set) orig.set.call(img, last);
        else {                                    // 值属性原生：换回原描述符写入再挂回拦截
          Object.defineProperty(img, 'src', orig);
          try { img.src = last; } catch (e) { console.error('[wx] Image.src 写入失败', e); }
          Object.defineProperty(img, 'src', mine);
        }
      },
      configurable: true, enumerable: true,
    };
    Object.defineProperty(img, 'src', mine);
  } else {
    console.warn('[wx] Image.src 不可拦：查询串/webp 别名失效，路径必须原样干净');
  }
  return img;
}

// ---- localStorage 垫片（全游戏就 zyz_unlocks / zyz_carry / zyz_codex 三个真 key）----
const localStorage = {
  getItem(k) {
    try { const v = wx.getStorageSync(k); return (v === '' || v == null) ? null : String(v); }
    catch (e) { return null; }
  },
  setItem(k, v) { try { wx.setStorageSync(k, String(v)); } catch (e) { /* 写不进就算了，同浏览器版口径 */ } },
  removeItem(k) { try { wx.removeStorageSync(k); } catch (e) {} },
  clear() { try { wx.clearStorageSync(); } catch (e) {} },
};

// ---- fetch 垫片：全游戏仅 assets.js 读 assets/manifest.json 一处 ----
function fetch(url) {
  return new Promise((resolve) => {
    try {
      const p = String(url).split('?')[0];
      const txt = wx.getFileSystemManager().readFileSync(p, 'utf8');
      resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(txt)), text: () => Promise.resolve(txt) });
    } catch (e) {
      resolve({ ok: false, status: 404, json: () => Promise.reject(e), text: () => Promise.resolve('') });
    }
  });
}

// ---- location 垫片：调试参数接启动 query（?debug=layer=9 照常可用）----
(function __initLocation() {
  let q = {};
  try { q = (wx.getLaunchOptionsSync() || {}).query || {}; } catch (e) {}
  const s = Object.keys(q).map(k => k + '=' + encodeURIComponent(q[k])).join('&');
  GameGlobal.location = { search: s ? '?' + s : '', href: '', protocol: 'file:' };
})();

// ---- URLSearchParams 兜底（平台若无原生实现）----
if (typeof GameGlobal.URLSearchParams === 'undefined') {
  GameGlobal.URLSearchParams = function (s) {
    this._m = {};
    String(s || '').replace(/^\?/, '').split('&').forEach(p => {
      const i = p.indexOf('=');
      if (i > 0) {
        try {
          this._m[decodeURIComponent(p.slice(0, i))] = decodeURIComponent(p.slice(i + 1));
        } catch (e) { /* 乱码参数忽略 */ }
      }
    });
  };
  GameGlobal.URLSearchParams.prototype.get = function (k) {
    return k in this._m ? this._m[k] : null;
  };
}

// ---- performance 兜底 ----
if (typeof GameGlobal.performance === 'undefined' || !GameGlobal.performance.now) {
  GameGlobal.performance = { now: () => Date.now() };
}

// ---- rAF：走主画布的帧回调 ----
if (typeof GameGlobal.requestAnimationFrame === 'undefined') {
  GameGlobal.requestAnimationFrame = __real.requestAnimationFrame.bind(__real);
  GameGlobal.cancelAnimationFrame = __real.cancelAnimationFrame.bind(__real);
}

// ---- 触屏 → Pointer 事件 ----
// 游戏输入全走 canvas 的 pointerdown/move/up/cancel（坐标经
// getBoundingClientRect 换算），window 上还有一条 pointerdown 解锁音频。
function __firePointer(type, touch) {
  const ev = {
    type,
    pointerId: touch.identifier != null ? touch.identifier : 0,
    pointerType: 'touch',
    isPrimary: true,
    clientX: touch.clientX,
    clientY: touch.clientY,
    pageX: touch.pageX != null ? touch.pageX : touch.clientX,
    pageY: touch.pageY != null ? touch.pageY : touch.clientY,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {},
  };
  window.dispatchEvent(ev);                          // 音频解锁那条
  const l = __canvasHandlers[type];
  if (l) l.forEach(f => { try { f(ev); } catch (e) { console.error(e); } });
}

wx.onTouchStart(ts => ts.changedTouches.forEach(t => __firePointer('pointerdown', t)));
wx.onTouchMove(ts => ts.changedTouches.forEach(t => __firePointer('pointermove', t)));
wx.onTouchEnd(ts => ts.changedTouches.forEach(t => __firePointer('pointerup', t)));
wx.onTouchCancel(ts => ts.changedTouches.forEach(t => __firePointer('pointercancel', t)));

// ---- 窗口事件 ----
if (wx.onWindowResize) {
  wx.onWindowResize(res => {
    window.innerWidth = res.windowWidth;
    window.innerHeight = res.windowHeight;
    __SCREEN_W = res.windowWidth; __SCREEN_H = res.windowHeight;
    __layout();
    window.dispatchEvent({ type: 'resize' });
  });
}
if (wx.onHide) wx.onHide(() => window.dispatchEvent({ type: 'blur' }));   // 失焦清键，同浏览器版

// 挂到全局：游戏代码裸名引用 window/document/localStorage/fetch/Image 时沿作用域链命中
GameGlobal.window = window;
GameGlobal.document = document;
GameGlobal.localStorage = localStorage;
GameGlobal.fetch = fetch;
GameGlobal.Image = Image;

;
// ----- js/core/config.js -----
// ============================================================
// 数值默认表 v5 —— 国风肉鸽跑图 + 消消精英房
// 设计文档未定的数值全部集中在这里，改这里即可调参
// ============================================================
const CONFIG = {
  LOGICAL_W: 360,          // 逻辑分辨率（竖屏手机比例）
  LOGICAL_H: 640,
  SAVE_KEY: 'pixel-arpg-save-v2',

  // ---------------- 地牢房间 ----------------
  ROOM: {
    TILE: 40,
    COLS: 9, ROWS: 12,     // 单屏房间 360x480（y 96..576）
    DECOR: 4,              // 每房间装饰（树/石）数量，带碰撞
  },

  // ---------------- 难度分档（v8 赌桌版：单模式 10 层快进快出；修罗/地狱保留键位防旧档崩溃，不再开放） ----------------
  DIFFS: {
    fanjian: {
      name: '入局', color: '#7de89a', layers: 10, branch2: 6, redrawAt: 6,   // 二转=打完第五层进第六层弹（用户定 2026-11-27；活值在此，BRANCH.L2 未接线）
      bossAt: [3, 6],                              // 妖王层位次（用户定 2026-11-27：3层地头蛇魔/6层海嘴子魔/10层终极赢家；10关以后的安排未提及前不设）
      desc: '十层大乘 - 速成修仙',
      curve: { hp: 1.12, atk: 1.07, speedCap: 16, purpleAt: 5, goldAt: 9,
               combat: [2, 2, 6], quota: [3, 0.35, 6], wave: [4, 6, 9], elite: [99],
               spawnCap: 5, spawnInt: [2.4, 1.0], chestAt: 2, starterChest: 1, eliteAt: 99, eliteTeach: 0,
               waveStart: 3, behav: [2, 4, 6], bands: 4, per: 3,
               spec2: { infect: 5, stone: 7, hook: 8, rot: 9, curse: 10 } },   // 五新怪进池层位（2026-11-30 用户拍：按关铺满10关，前面出过的混合出；场上特殊模式≤4家）
    },
    xiuluo: {
      name: '修罗', color: '#ffd166', layers: 60, branch2: 30, redrawAt: 20,
      desc: '原版节奏 - 60层终关',
      curve: { hp: 1.12, atk: 1.07, speedCap: 25, purpleAt: 21, goldAt: 45,
               combat: [4, 7, 15], quota: [7, 0.35, 24], wave: [10, 25, 45], elite: [30, 48],
               spawnCap: 7, spawnInt: [2.4, 0.9], chestAt: 15, eliteAt: 15, behav: [6, 12, 27], bands: 6, per: 10,
               spec2: { infect: 9, stone: 15, hook: 19, rot: 23, curse: 27 } },
    },
    diyuy: {
      name: '地狱', color: '#ff6b81', layers: 100, branch2: 30, redrawAt: 20,
      desc: '旧版全难度 - 100层终关',
      curve: { hp: 1.15, atk: 1.08, speedCap: 30, purpleAt: 21, goldAt: 51,
               combat: [4, 9, 15], quota: [8, 0.35, 28], wave: [10, 25, 45], elite: [25, 60],
               spawnCap: 7, spawnInt: [2.4, 0.9], chestAt: 15, eliteAt: 15, behav: [10, 20, 45], bands: 9, per: 11,
               spec2: { infect: 14, stone: 22, hook: 28, rot: 34, curse: 40 } },
    },
  },
  // 当前 run 的难度档（无 run 时兜底地狱档——仅菜单期数值展示会用到）
  diffOf: function (r) { return CONFIG.DIFFS[r && r.diff] || CONFIG.DIFFS.diyuy; },

  // ---------------- 肉鸽 Run ----------------
  ROGUE: {
    LAYERS: 100,             // （已被难度分档 DIFFS 取代，仅旧引用兜底）地狱档100层：5的倍数层出妖王，100为终极
    BOSS_EVERY: 5,
    // 妖王名册（layer 字段=旧难度档 5/10/…/95 位次，修罗/地狱未开；凡间入局不走此字段——按 DIFFS.fanjian.bossAt=[3,6] 出 1/2 号位，10 层终极=赢家镜像）
    // 1/2 号位已换春典原创立绘：地头蛇魔/海嘴子魔（2026-11-27）
    // 终关妖王=玩家自己的镜像，名叫「赢家」（波30/第10关）：不取 名册立绘，用职业精灵放大一号 + final×1.3；名册仅 1-9 关演出与旧难度档（修罗/地狱）使用
    BOSS_LIST: [
      { layer: 5,  slot: 'bosscq_ditoushe', name: '地头蛇魔', lihui: 'bosscq_ditoushe' },
      { layer: 10, slot: 'bosscq_haizuizi', name: '海嘴子魔', lihui: 'bosscq_haizuizi' },
      { layer: 15, slot: 'boss_15', name: '赤焰山猫', lihui: '3000' },
      { layer: 20, slot: 'boss_20', name: '赤尾狐妖', lihui: '2002' },
      { layer: 25, slot: 'boss_25', name: '金瞳鼠妖', lihui: '4000' },
      { layer: 30, slot: 'boss_30', name: '藏钱松精', lihui: '4002' },
      { layer: 35, slot: 'boss_35', name: '幽灯鬼火', lihui: '5000' },
      { layer: 40, slot: 'boss_40', name: '苍狼妖将', lihui: '5003' },
      { layer: 45, slot: 'boss_45', name: '夜行刀客', lihui: '2015' },
      { layer: 50, slot: 'boss_50', name: '玄鼠盗帅', lihui: '5002' },
      { layer: 55, slot: 'boss_55', name: '朱羽翼卫', lihui: '4003' },
      { layer: 60, slot: 'boss_60', name: '锤妖小圣', lihui: '5011' },
      { layer: 65, slot: 'boss_65', name: '赤蟹妖姬', lihui: '5012' },
      { layer: 70, slot: 'boss_70', name: '白骨巫姬', lihui: '5014' },
      { layer: 75, slot: 'boss_75', name: '望月仙子', lihui: '4023' },
      { layer: 80, slot: 'boss_80', name: '幽冥妖姬', lihui: '5021' },
      { layer: 85, slot: 'boss_85', name: '金甲天官', lihui: '5022' },
      { layer: 90, slot: 'boss_90', name: '九尾黑狐', lihui: '2021_skin3' },
      { layer: 95, slot: 'boss_95', name: '金身天王', lihui: '4031_skin1' },
      { layer: 100, slot: 'boss_99', name: '堕天魔王', lihui: '4022_skin1', final: true },
    ],
    // 层构成与难度系数（v5 的三层手调表由 CONFIG.layerCfg(n) 公式取代）
    // 妖物变体（复用史莱姆 AI 改参数；behavior 挂新行为）
    MOBS: {
      green:  { hp: 24, atk: 5, speed: 45, scale: 1.3, drop: 1, atkInt: 1.5, range: 24 },
      red:    { hp: 17, atk: 4, speed: 72, scale: 1.15, drop: 1, atkInt: 1.3, range: 24 },
      purple: { hp: 19, atk: 6, speed: 36, scale: 1.3, drop: 1, atkInt: 2.2, range: 24,
                ranged: { keepDist: 110, bulletSpeed: 120, interval: 2.4 } },   // 水鱼精(吐弹妖)：远程吐弹保持距离——距离长/攻速慢（2026-11-30 用户拍），红名特殊怪；变种走bz档全方位加强
      gold:   { hp: 60, atk: 8, speed: 27, scale: 1.5, drop: 3, atkInt: 1.8, range: 26 },
      bomb:     { hp: 14, atk: 7, speed: 82, scale: 1.1, drop: 1, atkInt: 1.0, range: 24, behavior: 'bomb' },      // 自爆妖：贴身点火0.7s爆炸
      split:    { hp: 30, atk: 5, speed: 55, scale: 1.5, drop: 1, atkInt: 1.4, range: 24, behavior: 'split' },     // 分裂妖：死亡裂成两只
      shielder: { hp: 34, atk: 5, speed: 50, scale: 1.35, drop: 2, atkInt: 1.6, range: 24, behavior: 'shielder' }, // 盾卫：周期给同伴上妖盾
      summoner: { hp: 22, atk: 6, speed: 42, scale: 1.25, drop: 2, atkInt: 2.0, range: 24, behavior: 'summoner' }, // 唤妖师：读条唤小妖
      freezer:  { hp: 20, atk: 1, speed: 58, scale: 1.2, drop: 1, atkInt: 2.4, range: 26, behavior: 'freezer' },   // 冰霜妖：咬中冻玩家1.2s
      charger:  { hp: 30, atk: 1, speed: 40, scale: 1.45, drop: 2, atkInt: 2.5, range: 30, behavior: 'charger' },  // 冲撞妖：瞄线0.6s后直线冲
      stone:    { hp: 26, atk: 5, speed: 48, scale: 1.35, drop: 2, atkInt: 1.9, range: 26, behavior: 'stone' },   // 石化妖：咬中石化0.5秒移不动（2026-11-30新；石化词缀退役效果归它）
      infect:   { hp: 28, atk: 5, speed: 46, scale: 1.4, drop: 2, atkInt: 1.9, range: 24, behavior: 'infect' },  // 感染妖：把别的怪同化成同类，全场合围（2026-11-30新）
      hook:     { hp: 24, atk: 5, speed: 54, scale: 1.25, drop: 2, atkInt: 1.8, range: 24, behavior: 'hook' },   // 勾魂妖：它在场别站桩，原地不动1.5秒掉命（2026-11-30新）
      rot:      { hp: 46, atk: 6, speed: 28, scale: 1.65, drop: 3, atkInt: 2.2, range: 26, behavior: 'rot' },    // 腐烂妖：死了烂成一滩尸沼4秒别踩（2026-11-30新）
      curse:    { hp: 20, atk: 4, speed: 60, scale: 1.15, drop: 3, atkInt: 1.6, range: 24, behavior: 'curse' },  // 诅咒妖：杀它中一条限时诅咒8秒（2026-11-30新）
    },
    // 妖物皮肤池（2026-11-27 春典全家福：十变体各双皮轮换=本体+异色变体；再扩池走新记号变体）
    MOB_SKINS: {
      green:  ['mobcq_tutiaozi', 'mobcq_tutiaozi_d'],
      red:    ['mobcq_shouma', 'mobcq_shouma_d'],
      purple: ['mobcq_shuiyu', 'mobcq_shuiyu_d'],
      gold:   ['mobcq_feiyang', 'mobcq_feiyang_d'],
      bomb:     ['mobcq_feie', 'mobcq_feie_d'],
      freezer:  ['mobcq_que', 'mobcq_que_d'],
      charger:  ['mobcq_ma', 'mobcq_ma_d'],
      split:    ['mobcq_feng', 'mobcq_feng_d'],
      shielder: ['mobcq_jiaque', 'mobcq_jiaque_d'],
      summoner: ['mobcq_yan', 'mobcq_yan_d'],
    },
    // 妖/精/怪/魔=四档强度（用户定 2026-11-27：后缀即军衔，血/攻/速/防阶梯；魔=妖王级走 BOSS 体系不在此表）
    MOB_TIER: {
      guai: { name: '怪', hpMult: 1,    atkMult: 1,    speedMult: 1,    def: 0    },
      jing: { name: '精', hpMult: 1.18, atkMult: 1.12, speedMult: 1.06, def: 0.08 },
      yao:  { name: '妖', hpMult: 1.38, atkMult: 1.25, speedMult: 1.12, def: 0.15 },
      bz:   { name: '变种', hpMult: 2.07, atkMult: 1.88, speedMult: 1.68, def: 0.23, fxBoost: 1.5 },   // 变种档=妖档×1.5（2026-11-29 用户定：变种起码比本体强1.5倍，怪级起步退役）；fxBoost=特效轴倍率
    },
    // 皮肤→名字/档位：变种一律怪级起步、名字带「变种」前缀（用户定：变种起码是怪级别，显示变种XX怪）
    SKIN_META: {
      mobcq_tutiaozi:   { name: '土条子妖',     tier: 'yao' },
      mobcq_shouma:     { name: '瘦马妖',       tier: 'yao' },
      mobcq_feng:       { name: '蜂妖',         tier: 'yao' },
      mobcq_ma:         { name: '麻妖',         tier: 'yao' },
      mobcq_yan:        { name: '燕妖',         tier: 'yao' },
      mobcq_que:        { name: '鹊妖',         tier: 'yao' },
      mobcq_shuiyu:     { name: '水鱼精',       tier: 'jing' },
      mobcq_feie:       { name: '飞蛾精',       tier: 'jing' },
      mobcq_jiaque:     { name: '家雀儿怪',     tier: 'guai' },
      mobcq_feiyang:    { name: '肥羊怪',       tier: 'guai' },
      mobcq_tutiaozi_d: { name: '变种土条子怪', tier: 'bz' },
      mobcq_shouma_d:   { name: '变种瘦马怪',   tier: 'bz' },
      mobcq_feng_d:     { name: '变种蜂怪',     tier: 'bz' },
      mobcq_ma_d:       { name: '变种麻怪',     tier: 'bz' },
      mobcq_yan_d:      { name: '变种燕怪',     tier: 'bz' },
      mobcq_que_d:      { name: '变种鹊怪',     tier: 'bz' },
      mobcq_shuiyu_d:   { name: '变种水鱼怪',   tier: 'bz' },
      mobcq_feie_d:     { name: '变种飞蛾怪',   tier: 'bz' },
      mobcq_jiaque_d:   { name: '变种家雀儿怪', tier: 'bz' },
      mobcq_feiyang_d:  { name: '变种肥羊怪',   tier: 'bz' },
    },
    // 词缀妖（v9.1 每关铺一种新buff怪：词条附身普通妖；名字用用户拍板词——高速/高攻/高防/高血/减速/石化）
    MOB_AFFIX: {
      swift:   { name: '高速', speedMult: 1.5, color: '#6ab4f0' },
      furious: { name: '高攻', atkMult: 1.7, color: '#ff6b81' },
      chill:   { name: '减速', color: '#7fd0e8' },                       // 命中：玩家减速（移速×0.6，1.6秒）
      tough:   { name: '高防', cut: 0.55, color: '#b0b6c8' },            // 承伤×0.55
      vital:   { name: '高血', hpMult: 2.2, color: '#7de89a' },
    },
    AFFIX_AT_STAGE: { 2: 'swift', 5: 'furious', 6: 'chill', 8: 'tough', 9: 'vital' },   // 解锁关→新词缀（石化词缀2026-11-30退役：效果归石化妖，关10腾空）

    // 地牢背景层段：按难度档分段换景（凡间3段/10层 · 修罗6段/10层 · 地狱9段/11层）
    // （2026-12-03 起退居兜底：十关每关一换走 STAGE_BG_FILE 下行线，段位表只在缺图时垫背）
    BG_BAND_FILE: { 1: 'bg_05' },   // 第1段换废庙乱葬岗（用户定：开场就要坟地废庙感，原城市街景退役）
    // 十关换景下行线（2026-12-03 用户拍「DU狗一步步走向地狱深渊，背景越来越神话阴暗」：每关一换，三模式共用；
    // 走位：地面坟场→大牢→牢笼→鬼门→阴土→妖窟→阴池→深渊→黄泉道→登基台。关9=AI新图黄泉道，缺图暂垫鬼门铜门）
    STAGE_BG_FILE: {
      1: 'bg_05',   // 试手气   - 乱葬岗哨（开场坟地感，用户定，不动）
      2: 'bg_01',   // 开门红   - 东厂狱址（赢第一把就被「请」进大牢）
      3: 'bg_04',   // 手气不好 - 金甲牢笼（关起来打）
      4: 'bg_03',   // 输红眼   - 鬼门铜门（鬼门关，中线过门闯阴间）
      5: 'bg_07',   // 翻本     - 尸眠洞（踏进阴土）
      6: 'bg_06',   // 套牢     - 噬魂妖窟（套牢之地；关6妖王海嘴子魔同场）
      7: 'bg_08',   // 借贷     - 幽莲池（借的是阴债）
      8: 'bg_02',   // 孤注一掷 - 浮尸渊（渊=深渊本体，往渊里跳）
      9: 'bg_10',   // 最后一舞 - 黄泉道（AI补图；缺图自动垫浮尸渊前的旧段位）
      10: 'bg_09',  // 我不是DU神，谁是？- 妖皇登基台（走到台前，坐上去的才是DU神）
    },
    bgBand: function (layer, diffKey) {
      const D = CONFIG.DIFFS[diffKey] || CONFIG.DIFFS.diyuy;
      return Math.min(D.curve.bands, Math.max(1, Math.ceil(layer / D.curve.per)));
    },
    ELITE_AFFIX: { statMult: 1.8, scaleMult: 1.3, dropMult: 3, chance: 0.3 },
    MINIBOSS: { statMult: 3, scaleMult: 1.5,
                reward: [{ merit: 40, shenli: 2 }, { merit: 60, shenli: 3 }] },
    BOSS: { hp: 320, atk: 15, speed: 40, scale: 2.4,
            summonHpPct: 0.2, summonCount: 2, summonCap: 4,
            reward: { merit: 16, shenli: 5 }, clearBonus: 150,
            // 三套路+二阶段：弹幕环 / 蓄力冲锋 / 召唤阵；50%血线狂暴提速提速加频
            patCd1: 4.5, patCd2: 3.0, ringBullets: 12, ringBullets2: 18,
            bulletSpeed: 115, chargeSpeed: 380, chargeTime: 0.42,
            windupRing: 0.8, windupCharge: 0.7, windupSummon: 0.9 },
    MOBS_PER_ROOM: [3, 5],   // (已废弃，被讨伐配额制取代，留作兼容)
    XP_PER_KILL: 8, MERIT_PER_KILL: 1, SHENLI_PER_KILL: 1, SHENLI_CAP: 20, SHENLI_CAP_PER_LV: 2,
    SKILL_SHENLI: 10,                     // 技能一次吃灵力（2026-12-03 用户定「一次10灵力」：手动长按=周身爆一圈必收，自动放也收；CD只管自动放的节奏，灵力不够=哑火）
    SKILL_KILL_SHENLI_CAP: 5,             // 单次技能击杀回灵上限（2026-12-09 用户拍：防邪修怪海一波技能回满灵力无限连放）——帽阶梯四态见 Talents.skillKillCap
    // ---- 心法体系批（2026-12-11 拍板落地）：邪修经济钩子常量 + 后期利息递增 ----
    DEBT_INTEREST_BASE: 1,                // 透支利息：波 1-15 每波 1 条命（现状口径原样）
    DEBT_INTEREST_LATE: 2,                // 波 16 起每波 2 条命（2026-12-11 用户拍：后期利息递增对冲两清——只动透支利息这一道，典当契/借据不动）
    DEBT_INTEREST_LATE_WAVE: 16,
    LEVER_PAYOFF_COST: 250,               // 功德两清：关6 起总台一次性档的功德价（≈剩余约 12 波利息的功德定价；此后每波透支利息不再扣，本局一次，重开新局重置）
    FREE_INTEREST_KILLS: 15,              // 连杀免息（批3钩子a，lever 常驻全局判定）：开波 15 秒内杀满 15 只→当场冲销当波利息（免息按当波利息全额冲）
    FREE_INTEREST_SECS: 15,
    XIANGQING_RATE: 100,                  // 香火情（批3新卡86）：透支利息改扣功德，100功德抵1条命（功德不足照扣，默认自动）
    ELITE_WIN: { merit: 25, shenli: 3 },               // （缚妖阵已退役，字段留作兼容）
    ELITE_LOSE_PENALTY: 20,
    ELITE_TEACH: { bonusMerit: 45, bonusShenli: 3 },
    AMBUSH: { count: 3, merit: 6 },
    CHEST: { meritMin: 6, meritMax: 14, shenli: 2 },
    DRAFT_TIER_W: [50, 25, 12, 8, 3.5, 1.5],  // 命格六档权重（凡/灵/玄/异/仙/禁忌）
    TALENT_TIER_W: [40, 24, 16, 10, 6, 4, 1.2],    // 天赋七档权重（白/绿/蓝/紫/金/红/七彩）——七彩仅读狗/氪佬入池
    XIANG_RATE: 5,               // 跨局功德：挂机托管每分钟累积（2026-12-01 用户拍：香火退役并账，键名留旧防调用点漂移）
    XIANG_REROLL_COST: 100,      // 功德兑换一次命格重抽的价钱
    IDLE_DMG_MULT: 0.7,          // 挂机托管伤害折损（手动操作全额，鼓励动手）

    // ---------------- v8 赌桌层（v9.6 改波键：闸口/押注一律以 r.wave 为键） ----------------
    TOLL_WAVES: [9, 15, 21, 27], // 闸口波：清完这几波想继续，先交买路钱（波9/15/21/27=关3/5/7/9末）
    TOLL: [30, 60, 120, 220],    // 第 k 道闸的基础价（读狗局×3=90/180/360/660，由 leverMult 放大）
    LAYER_BET: { base: 8, per: 2 },       // 押层注价 8+2×层 → 下层收获×2（仅旧层流弹窗兜底引用，波流押注走1心口径）
    PLEDGE_PCT: 0.15, PLEDGE_MAX: 2,      // 押血抵半：付一成半上限血，闸费对折，每局2次
    YAO_PER: 0.1, YAO_CAP: 20,            // 妖气：每深入一次 +1，奖励倍率 +0.1（帽×3）
    LEVER: { STAKES: [1, 2, 4], RAISE_MAX: 2, TABLE_PLAY_MAX: 3 },   // 读狗押局：心上桌三档注（心）、加注最多连抬两次、每个台子心上桌最多三把
    CASH_OUT_BASE: [0, 30, 50, 70, 100, 130, 160, 200, 240, 280, 400],   // 收手奖·按走到第几关（L10=通关基准，与头奖150合计≈570）
    KEEP_RATE: 0.4, KEEP_CAP: 120,        // 局内净剩只带走四成、封顶120（治经济爆炸）
    DEATH_RATE: 0.5,                      // 死亡：整式再对半（收手永远优于暴毙）
    CLUES: {                              // 门牌线索——赌狗直话，不搞文艺腔
      luck: '稳赚不赔', risk: '富贵险中求', jump: '跳关，道爷，我成啦！',
      guai: '妖　谭',
    },

    // ---------------- 模式（选职业后选，妖物强度与收益各不同） ----------------
    MODES: {
      normal: { name: '散修', mobMult: 1,  spawnMult: 1,   tag: '中等', hearts: 1,  desc: '飞升是一种智慧', deathLine: '她说：你是个好人' },
      whale:  { name: '仙二代', mobMult: 3, spawnMult: 0.7, mobSpd: 0.75, fieldN: 5, tag: '简单', hearts: 10, waveFull: true,
                ramp: { hp: [1.5, 1.8, 2.5, 3] },   // 开局降血（2026-12-17 用户「仙二代开局变种怪打起来太慢没体验」：变种=本体×2.07+军衔减伤23%，再叠全量3倍血=关1一刀21+刀磨死；关1-2 血×1.5/1.8、关3 ×2.5、关4起回到全量3，末位沿用=邪修 ramp 同机制）
                desc: '误闯仙家', note: '** 开局送三件宝物 - 行囊塞满丹符', deathLine: '不过是些许风霜罢了' },   // 每波重置满命（2026-11-30 用户拍）；fieldN=同屏下限显式化（2026-12-04 修「layer≤2压3」条款误伤后各模式都走自家字段）；note=选人卡注脚两颗星（2026-12-04 用户拍；开局三连抽=三件自动上身，无品阶保底所以不写「高级」；2026-12-06 用户拍「最省事」：三件里固定一件落在宝物槽，「宝物」页开局不空；2026-12-09 用户拍「写」：行囊塞满随 fillWhaleBag 上线补进卡面）
      lever:  { name: '邪修', mobMult: 2, spawnMult: 2.1, quotaGrowth: 1.05, mobSpd: 1.4, atkIntMult: 0.6, fieldN: 16, capAdd: 12, xpMult: 0.35, tag: '地狱', rewardMult: 3, hearts: 24, empty: true, startMerit: -99999, atkMult: 2.5,
                ramp: { mobSpd: [0.75, 0.78, 1.0, 1.2, 1.4], atkInt: [3.0, 2.8, 1.6, 1.0, 0.6], tokens: [2, 2, 4, 6, 0], hp: [1.2, 1.2, 2], special: [0, 0.2, null] },   // 邪修逐关曲线（CONFIG.layerRamp 按关取，末位一直沿用）：mobSpd=怪速倍率（关1-2 红妖 54-56，慢过主角 75，会走位就甩得开）/atkInt=咬人间隔倍率（越大咬得越稀，头一口的迟疑同乘）/tokens=围攻上限（同时贴身咬的普通怪只数，其余围而不打；0=不限）/hp=怪血倍率（关1-2 脆：站桩两刀、动手一刀一个；关3起回到 ×2）/special=刷怪时特殊怪的占比（关2 通用池原本一半是一口两条的自爆/分裂，压到两成；null=照旧池内等概率）
                desc: '老实修仙，很枯燥吧？', note: '* 开局送高级宝物一件', deathLine: '天宫风好大，我好冷', deathLines: ['天宫风好大，我好冷', '不是修仙害了你，是这个乱世害了你啊。', '事到如今，最对不起的就是家人'], deathLinesSea: ['今天炼体，明天渡劫', '赢了位列仙班，输了地府上班'] },   // 三模式人设（2026-12-04 用户两拍：怪「移动快/血量少/讨伐多/蜂拥而至/攻击频次高」=风浪越大鱼越贵；2026-12-09 用户拍：xpMult 0.35 防怪海50级搬空牌库，前轻后重关1=10渐进到16+，借寿每波封顶2条）；2026-12-12 用户令「1-2关看起来很难很疯狂，但能过，后面再拉难度」→ 拆开「看着疯」和「真咬人」：上面的 mobSpd/atkIntMult/fieldN/capAdd/spawnMult 改回 12-04 全量值（=第5关起的口径，末位沿用），前4关走 ramp：同屏怪照旧铺满、讨伐数不削（看着疯），怪慢过主角+咬得稀+围攻上限（打得过）；命池 20→24 实心、前5波透支免息沿用 12-11 批；血×2/配额1.05^波/利息递增/丹药锁死不动。注：spawnMult 只进讨伐配额公式，不管同屏数量（12-11 批把它当「蜂拥」削是标错了，已改回）
    },
    CONTRACTS: {                          // 读狗桌上的三份契（用户定：过第一关才弹三选一，签了这局不反悔；普通模式不碰）
      pawn:     { name: '典当契', meritGain: 200, itemTier: 2, waveHpCost: 1, desc: ['当场拿200功德，送一件上品宝物', '代价：每波开始还1条命（最后一条不收，借寿补得回来）'] },
      loan:     { name: '借据', meritGain: 400, itemTier: 3, maxHpNow: 5, maxHpPerLayer: 1, desc: ['当场拿400功德，送一件极品宝物', '代价：寿命上限立刻-5，每过一关再-1（上限没了吸不回来）'] },
      leverage: { name: '倍功书', itemTier: 2, meritMult: 1.5, keepHp: 10, desc: ['功德奖励再×1.5，送一件上品宝物', '代价：每关末手里得留够10条命，不够就渡劫失败出局'] },
    },
    STONE: { chance: 0.75, delayMin: 2, delayMax: 4, warnT: 0.8, liveT: 6, pickR: 60, waitAfter: 2, min: 3, max: 4 },   // 天降奇石：每波75%掉一颗（预警0.8s→落地停6s→走近自动拾取），集满3~4颗（每轮重掷；2026-12-15 用户拍「3-4颗就能发动」，原3~6——乱战里捡石头费劲，先保证必杀开得出去）灭杀技就绪，手点清屏+立绘切屏，清屏后停2秒再进下一波；pickR 26→60（2026-12-03 用户拍「走近奇石自动拾取」——26=必须踩上去，老周盲测两回6秒内没摸到，还把金圈当危险圈不敢近身）
    STREAK: { window: 5, showAt: 2, milestones: [10, 20, 30, 50, 75, 100, 150, 200] },   // 连斩计数（2026-12-19 阿澈第1轮「普攻无打击停顿，刷怪大部分时间是焦虑不是爽」——顿帧/音效/火星本来都在，是没被看见）：纯表现不碰任何数值；window=距上一杀超过几秒算断（弹窗定格期间不走表），showAt=连到几只才上屏，milestones=连到这几个数在主角头顶喊一声
    BAG_STACK: 99,                        // 行囊堆叠制每类上限（2026-12-17 用户拍「堆叠吧」——「99补给」执念落地：同类叠一格，用一颗少一颗；格子数=种类上限照旧 3/4/6）
    AD_GIFT: { merit: 120 },              // 新手礼包（直发，广告系统未实装）：功德+回春丹+护身符+妖物0.8倍+随机装备一件
    // ---------------- v9 十关机制表：每关教一种风险——难度来自机制不来自数值 ----------------
    // note=关机关提示（陨石/毒沼这类地形机关专用）；妖怪教学归首见弹窗一家=图鉴+机制，一句话提示退役（2026-12-01 用户拍）
    // 关名退役（2026-12-15 用户拍「开局宣言不要了，关名用副标题，原来的关名也扔了」）：旧关名（试手气/开门红…）与开局宣言同日退役，邪修横幅只亮 tag 一句
    STAGES: {
      1:  { tag: '这次不一样，大的要来了', force: ['green', 'red'] },   // 关1新句（2026-12-15 用户逐字拍）；第 1 关先不出自爆妖（2026-12-09 用户拍：给散修起手熟悉走位/闪身步/长按技能；自爆妖按 behav[0]=2 从第 2 关进池并走首秀保底）
      2:  { tag: '赢才是最恐怖的', note: '陨石雨 - 地上先出圈后掉石，请躲避', hazard: { kind: 'meteor', int: 1.4, tele: 0.9, r: 34 } },
      3:  { tag: '你就是怕我好起来', force: ['freezer', 'green', 'red'] },
      4:  { tag: '张张嘴，摇摇头', force: ['charger', 'red', 'green'] },
      6:  { tag: '你只是怕了', note: '毒沼 - 地上发绿光的别踩', hazard: { kind: 'poison', int: 2.4, tele: 1.0, r: 46, dur: 6 } },
      5:  { tag: '仙代危机', force: ['infect', 'green', 'red', 'purple'] },
      7:  { tag: '听君一席话，多打十年工', force: ['stone', 'split', 'green'] },
      8:  { tag: '有靠山就没问题', force: ['hook', 'summoner', 'shielder', 'green'] },
      9:  { tag: '赢了成仙，输了成精', note: '陨石又来了 - 地上烂泥滩别踩', hazard: { kind: 'meteor', int: 1.8, tele: 0.9, r: 30 }, force: ['freezer', 'rot', 'red'] },
      10: { tag: '我不是斗帝，谁是？' },                 // 终关收尾梗从旧关名平移（关名退役时保住这一句；不要就说一声撤）
    },
    // 散仙专属十关名（2026-12-01 用户逐字拍定；）
    STAGE_NAMES_NORMAL: {
      1: '她和别人不一样',
      2: '她只是慢热',
      3: '她不是吊着我',
      4: '她真的很懂我',
      5: '她有自己的难处',
      6: '女孩子腼腆是对的',
      7: '她那个血型不爱回消息',
      8: '她心里有我',
      9: '我有自己的节奏',
      10: '我没招了',
    },
    // 仙二代专属十关名（2026-12-01 用户逐字拍定；）
    STAGE_NAMES_WHALE: {
      1: '我们不一样',
      2: '我避他锋芒？',
      3: '我想要，我得到',
      4: '渡劫只是见我的门槛',
      5: '重铸仙门荣光，我义不容辞',
      6: '我对修仙没有兴趣',
      7: '我的起点，你的终点',
      8: '前途，很贵吗',
      9: '能走到这一步，很辛苦吧',
      10: '我能走到今天，全靠我自己',
    },
  },

  // ---------------- 命格攻击系数（顶层！命格侧代码读 CONFIG.X——JIUSHI 曾错放 ROGUE 块内致真实页面读 undefined=NaN，f7a3cfd 带出的雷 2026-12-11 修） ----------------
  JIUSHI_RATE: 0.05,                    // 九世好人（金命格，2026-12-11 用户拍「九世好人，攻击力等于功德」）：每100已赚功德攻击+5%（口径=CONFIG.meritEarned 与两清/香火情同款）
  DANGCHU_ATK: 0.03,                    // 丹固醇（红命格，2026-12-15 用户拍健美梗「不断嗑药增加属性」）：每嗑一颗道具永久+3%攻击，可叠加
  JUEBIESHI_RATES: [0.05, 0.03, 0.02],  // 诀别诗（邪修专属金命，2026-12-17 用户拍「做成衰减」）：多余寿命折攻阶梯=关1-3/关4-6/关7起，末位=下限钉死。sim真值探针(scripts/juebieshi_probe.mjs三种子)验过：开局+115%只把保护关绿妖压到一刀、关10妖王70→46刀、关7起绿妖回2刀不蒸发
  JUEBIESHI_FADE: [4, 7],               // 诀别诗降档关位：进第4关/第7关各淡一档（浮字各教一次；与 RATES 三档一一对应）
  DANGCHU_BITE: 5,                      // 丹固醇代价（类固醇副作用）：每嗑满5颗，寿命上限-1
  // ---- 七彩彩蛋「普通人罢了」（2026-12-11 用户拍）：全程白阶心法+白命格熬到关6层首融合，动态霓虹流光+可成长 ----
  PUTONG_LAYER: 6,                      // 融合触发层：关6层首（纯白熬到关6=考验彩心；邪修开局命格两红一金天然无法触发）
  PUTONG_BASE: 6,                       // 每持有1张白阶心法，攻击+6%（2026-12-15 用户拍「实际作用太弱了点」翻倍：3→6，改回=3）
  PUTONG_STAGE: 2,                      // 每成长阶再+2%（同上翻倍：1→2，改回=1）
  PUTONG_GROWTH: [4, 10, 18, 26],       // 成长四道坎（同命格成长管线波数）
  // ---- 天打雷劈（红命格，2026-12-15 用户拍「天打雷劈+黑白骨架」；常数必须在顶层——JIUSHI 错位雷防复发） ----
  THUNDER_BASE: 4,                      // 每波雷数起步（卡面原话「每波天降4道天雷」）
  THUNDER_PER_MERIT: 100,               // 每100已赚功德 +1道（卡面注释原话）
  THUNDER_CAP: 6,                       // 成长封顶：最多 4+6=10 道/波
  THUNDER_GRACE: 3,                     // 每波开始宽限秒（妖怯场3秒同款节奏，头3秒不劈）
  THUNDER_INT: 6,                       // 出雷间隔秒（×0.85~1.15 抖动=陨石机关同款）
  THUNDER_TELE: 0.8,                    // 预警秒（陨石0.9同族，雷快一拍）
  THUNDER_R: 32,                        // 伤害半径（陨石34/30取中；圈内+10都算中，同陨石口径）
  THUNDER_PCT: 0.06,                    // 特殊/精英/妖王每口=6%最大寿命（刮骨2%/口同族口径）
  THUNDER_BITE_CAP: 3,                  // 波内每只最多吃3口（封顶18%：雷海磨不死王，最后一刀留玩家）
  THUNDER_SKULL_T: 0.4,                 // 黑白骨架闪烁时长（亮80/灭60/亮100/灭60/亮80ms；初版0.25秒用户实测看不清，加长）

  // ---- 蝴蝶效应（金命格，2026-12-16 用户亲出「杀一只同类全灭」；2026-12-17 改口径=在场同名全灭不影响刷新；常数顶层——JIUSHI 错位雷防复发位） ----
  BUTTERFLY_QUOTA: 2,                   // 连锁死每只算2只讨伐配额（用户拍「讨伐数X2统计」）
  BUTTERFLY_GAP: 0.15,                  // 蝴蝶逐只起飞间隔秒（蝴蝶钟；12-17 子弹时间批从0.2收：慢动作里错峰×2倍感知，0.15=实感0.3秒一只）
  BUTTERFLY_FLIGHT: 0.45,               // 每只蝴蝶飞行时长秒（蝴蝶钟；12-16 用户两连拍从0.22两度放慢，12-17 子弹时间批保持——实感时长=÷SLOW_F=0.9秒）
  BUTTERFLY_SLOWMO: 0.25,               // 子弹时间：蝴蝶在飞=全场时间×0.25（2026-12-17 用户拍「为了表现效果让整个画面慢速」；飞完下一帧自动回原速）
  BUTTERFLY_SLOW_F: 0.5,                // 蝴蝶自身时间倍率（世界0.25蝴蝶0.5=比慢世界快一档，主角感）

  // ---------------- 攻击形式九件（2026-12-11 拍板，全邪修专属 modes:['lever']；数值=初稿，全程可调） ----------------
  // 全是条件型被动（命中/低血/贴身才触发），无自动决策；斩杀入财道 tids、罡风入命道 tids，余七件独立不进任何 SYS 线。
  // 半径/垂距等内部几何值不上屏（文案红线：卡面只写词单拍定值），这里集中挂以便电池调参。
  ATTACK_FORMS: {
    BRAND_N: 3,               // 烙印：印满3层炸一圈（词单4「印满3层炸一圈」，不写延迟）
    BRAND_RAD: 60,            // 烙印爆炸圈半径（内部几何，不上屏）
    BRAND_MULT: 1.5,          // 烙印爆炸每只吃1.5倍攻（词单「1.5倍攻」）；爆炸=玩家来源，圈内清印（含被炸到的）
    COMBO_STEP: 0.10,         // 连击：每刀+10%×连击数（词单「每刀+10%最多5层」）
    COMBO_CAP: 5,             // 连击最多叠5层（同目标第6刀起不再涨；换目标重数）
    DUPU_T: 3,                // 以毒攻毒：毒3秒（复用 m.poison，蚀骨蛊同状态）
    DUPU_DPS: 0.3,            // 以毒攻毒：毒每秒0.3×当前攻（取整；词单「毒每秒掉血」）
    DUPU_BONUS: 1.2,          // 以毒攻毒：对带毒的妖伤害+20%（普攻主刀/技能直接命中两处乘）
    JQ_MULT: 0.4,             // 剑气：贯穿线上妖吃40%（词单「40%」）
    JQ_PERP: 22,              // 剑气垂距（内部几何，不上屏）
    SP_MULT: 0.3,             // 顺劈：扇内妖吃30%×层数（词单「30%」）
    SP_HALF_ANGLE: Math.PI / 4,  // 顺劈：前方约90°扇形（半角45°），半径=普攻范围
    GW_MULT: 0.5,             // 罡风：每秒0.5倍攻（词单「0.5倍攻」）；tick 不叠烙印（拍板）
    GW_RAD: 60,               // 罡风周身半径（内部几何，不上屏）
    GW_SEC: 1,                // 罡风每秒一跳
    EXEC_HP: 0.2,             // 斩杀：寿命低于20%（词单「寿命低于20%」）；妖王（variant 'boss'）与守关精英（miniboss）不吃，普攻主刀独占
    EXEC_MERIT: 1.3,          // 斩杀功德+30%（该次击杀乘区；旗标一次性消费，连锁击杀不吃）
    GG_PCT: 0.02,             // 刮骨：攻击附带妖寿命上限2%的伤害（三处：普攻主刀/技能直接命中/烙印爆炸；妖王/守关全额——拍板不减半）
  },

  // ---------------- 职业（道士单职业：择角页已下架，剑客/和尚残留 2026-11-27 清） ----------------
  CLASSES: {
    taoist:    { name: '道士', atkBase: 9,  atkRange: 110, skill: { name: '撒火符', mult: 1.2, cd: 6, radius: 80 } },
  },
  PLAYER: { NAME: '贾见无', SPEED: 75, RANGE: 36, ATK_INT: 0.9, HEARTS: 5, DASH_CD: 3.5, DASH_CD_WHALE: 2.0, DASH_CD_LV_MULT: 0.95, DASH_CD_MIN: 1.2, DASH_CD_WHALE_MIN: 0.8, DASH_IFRAME: 0.45, SKILL_IFRAME: 1.40, ROLL_DIST: 85, HIT_DIR_T: 0.45 },   // HIT_DIR_T=受击方向红弧亮几秒（2026-12-19 阿澈第1轮「两次死都不知道被谁从哪个方向碰的」：朝凶手方向亮一道红弧，地形机关没有凶手不出弧）；闪身步（2026-12-08 用户定名）：散修/邪修冷却 3.5s 起手（仙二代 2.0s），每级 ×0.95 缩短（保底 1.2s / 0.8s）；拖过 85px 引导线变金、松手即出，短拖走去松手点；放技能给 SKILL_IFRAME 1.40s 无敌（0.95s 定格时停 + 0.45s 收招保护）   // NAME=主角名（用户定 2026-11-30，前名王大海退役；职业名「道士」另存 CLASSES，命格「道士限定」标签在用，勿混）

  // ---------------- 转职树（2026-11-27 调：一转=打完第二层进第三层路口弹、蛇王毕业考；二转=打完第五层进第六层路口弹、虎王毕业考（用户定）；两转与读狗三契错层不叠，构筑在终关前成型） ----------------
  BRANCH: {
    L1: 3, L2: 6,
    B1: {
      fu:  { name: '符修', color: '#ffd166',
             desc: { taoist: '符纳火雷冰，二转择符道流派' } },
      gui: { name: '鬼仙', color: '#9be8d8',
             desc: { taoist: '身后幽灵帮你撕咬妖物' } },
    },
    // 二转流派（按系；fu 流派修饰符：mult=技能倍率加成 / crit=暴击率 / freeze=定身秒 / spread=灼杀蔓延）
    SCHOOLS: {
      fu: [
        { id: 'longhu',  name: '火符·龙虎', color: '#ff7043', desc: '符击点燃，灼杀蔓延火势', mult: 0, crit: 0, freeze: 0, spread: true },
        { id: 'tianshi', name: '雷符·天师', color: '#c8a2ff', desc: '落雷直伤+30%，暴击20%双倍', mult: 0.3, crit: 0.2, freeze: 0, spread: false },
        { id: 'beiming', name: '冰符·北冥', color: '#6ab4f0', desc: '冰符命中冰冻，更容易受到暴击伤害', mult: -0.2, crit: 0, freeze: 1.5, spread: false },
      ],
      gui: [
        { id: 'jiangshi', name: '僵尸道长', color: '#8fd18f', desc: '僵尸仆从越打越多', },
        { id: 'zhiren',   name: '纸匠', color: '#e8d9a0', desc: '定时产生自爆纸人', },
        { id: 'yanggui',  name: '养鬼人', color: '#9be8d8', desc: '身后幽灵越大，战力越高', },
      ],
    },
    // 符修二转技能名（职业×流派）
    FU_NAME: {
      taoist:    { longhu: '龙虎火符', tianshi: '五雷正法', beiming: '玄冰符' },
    },
    // 鬼仙技能名 / 鬼仆名（职业×流派）
    GUI_SKILL: { none: '召灵', jiangshi: '召尸令', zhiren: '撒纸人', yanggui: '放鬼' },
    GUI_MINION: {
      taoist:    { none: '鬼仆', jiangshi: '僵尸', zhiren: '纸人', yanggui: '冤魂' },
    },
    // 符修普攻元素（二转后普攻带流派效果）
    FU_HIT: { longhu: { ignite: true }, tianshi: { crit: 0.15 }, beiming: { chill: 0.72 } },
  },

  // ---------------- 消消精英房（缚妖阵 v8 退役，battle/board 已删；只留活着的灼烧参数） ----------------
  BATTLE: {
    BURN_TURNS: 3,           // 灼烧持续（天赋余烬→4）——1心制战斗房仍在用
  },

  GEM_COLORS: ['#e74c3c', '#2f80c9', '#2ecc71', '#f1c40f', '#c957e6'],   // 蓝压深/紫提亮拉开色差（每色另有独立纹样兜底）
};

// 关名统一入口：散修/仙二代各走专属十关名表；邪修只亮副题一句（2026-12-15 用户拍「关名用副标题，原来的关名也扔了」：tag 挪进 name 槽，横幅/结算两个口自动跟着变）
CONFIG.stageTitle = function (layer, mode) {
  const md = mode || (typeof Rogue !== 'undefined' && Rogue.run && Rogue.run.mode);
  if (md === 'normal' || md === 'whale') {
    const tbl = md === 'whale' ? CONFIG.ROGUE.STAGE_NAMES_WHALE : CONFIG.ROGUE.STAGE_NAMES_NORMAL;
    const nm = tbl && tbl[layer];
    if (nm) return { name: nm, tag: '' };
  }
  const stg = CONFIG.ROGUE.STAGES && CONFIG.ROGUE.STAGES[layer];
  return stg && stg.tag ? { name: stg.tag, tag: '' } : null;
};

// 派生数值：maxHP / 当前ATK / 升级需求
function heroMaxHp(lv) { return CONFIG.PLAYER.HEARTS; }   // 旧基准（5心）；v9.5 起局面心数走 MODES[].hearts（按难度分化）
function heroAtk(cls, lv) { return CONFIG.CLASSES[cls].atkBase + 2 * (lv - 1); }
function xpNeed(lv) { return lv === 1 ? 20 : 10 + 8 * (lv - 1); }   // 首级门槛=5杀：首房节拍「杀满5→开门→选心法」

// 透支利息当波应扣量（只动透支这一道；2026-12-11 用户拍：后期利息递增对冲两清）——波 1-15 每波 1 条命，波 16 起每波 2 条
CONFIG.debtInterest = function (wave) {
  return (wave >= CONFIG.ROGUE.DEBT_INTEREST_LATE_WAVE ? CONFIG.ROGUE.DEBT_INTEREST_LATE : CONFIG.ROGUE.DEBT_INTEREST_BASE);
};

// 本局已赚功德=净功德减开局底盘（2026-12-11 集成修正：邪修 startMerit -99999「还不清」人设照旧上 HUD，但两清 250 / 香火情 100 这类「花功德」判定按已赚口径——净功德恒 -9.5 万会让两条功德钩子永远灰=死码）
CONFIG.meritEarned = function (r) {
  return r.merit - ((CONFIG.ROGUE.MODES[r.mode] || {}).startMerit || 0);
};

// 诀别诗阶梯率：关1-3=5%/关4-6=3%/关7起=2%（档位跟 JUEBIESHI_FADE 关位走，改关位两处自动同步）
CONFIG.juebieshiRate = function (n) { return CONFIG.JUEBIESHI_RATES[n < CONFIG.JUEBIESHI_FADE[0] ? 0 : n < CONFIG.JUEBIESHI_FADE[1] ? 1 : 2]; };


// 层曲线公式：按 run 的难度档取参（凡间平缓/墙在25-30 · 修罗原版节奏 · 地狱旧版指数墙）
CONFIG.layerCfg = function (n, diffKey) {
  const D = CONFIG.DIFFS[diffKey || (typeof Rogue !== 'undefined' && Rogue.run && Rogue.run.diff)] || CONFIG.DIFFS.diyuy;
  const C = D.curve;
  const boss = (D.bossAt ? D.bossAt.indexOf(n) >= 0 : n % CONFIG.ROGUE.BOSS_EVERY === 0) || n >= D.layers;
  return {
    hpMult: Math.pow(C.hp, n - 1),                       // 妖物血量指数（凡间×15/修罗×800/地狱×12万@顶）
    atkMult: Math.pow(C.atk, n - 1),                     // 妖物攻击指数
    speedAdd: Math.min(C.speedCap, (n - 1) * 0.6),       // 妖物提速有上限
    mobPool: (CONFIG.ROGUE.STAGES && CONFIG.ROGUE.STAGES[n] && CONFIG.ROGUE.STAGES[n].force) ||
             (n >= C.goldAt ? ['green', 'red', 'purple', 'gold']
             : n >= C.purpleAt ? ['green', 'red', 'purple']
                               : ['green', 'red']
              ).concat(n >= (C.behav ? C.behav[0] : 12) ? ['bomb', 'split'] : [],
                       n >= (C.behav ? C.behav[1] : 20) ? ['shielder'] : [],
                       n >= (C.behav ? C.behav[2] : 28) ? ['summoner'] : [],
                       n >= (C.spec2 ? C.spec2.infect : 999) ? ['infect'] : [],   // 五新特殊怪进池（2026-11-30）
                       n >= (C.spec2 ? C.spec2.stone : 999) ? ['stone'] : [],
                       n >= (C.spec2 ? C.spec2.hook : 999) ? ['hook'] : [],
                       n >= (C.spec2 ? C.spec2.rot : 999) ? ['rot'] : [],
                       n >= (C.spec2 ? C.spec2.curse : 999) ? ['curse'] : []),
    eliteChance: n >= 2 ? Math.min(0.35, 0.08 + n * 0.006) : 0,
    combatRooms: Math.min(C.combat[1], C.combat[0] + Math.floor((n - 1) / C.combat[2])),
    eventRooms: 1,
    chestRooms: (n >= C.chestAt || (C.starterChest && n === 1)) ? 1 : 0,   // 凡间首层加一口「新手藏宝」：装备系统第2分钟就亮相（10层起回常态）
    eliteRooms: (n >= C.eliteAt || n === C.eliteTeach) ? 1 : 0,   // 缚妖阵：按档回池；凡间第2层固定一场做教学
    bossRooms: boss ? 1 : 0,
    isBossLayer: boss,
    rewardMult: 1 + 0.1 * (n - 1),                       // 杀怪/妖王奖励随层放大
    // ---- 讨伐配额制：一波定胜负（3~6只杀满开门）；spawnMult 按模式分化数量（仙二代×0.7少/邪修×1.9多——2026-12-04 三模式人设） ----
    killQuota: (() => {
      const md = typeof Rogue !== 'undefined' && Rogue.run && CONFIG.ROGUE.MODES[Rogue.run.mode];
      return Math.max(1, Math.round((md && md.spawnMult || 1) * Math.min(C.quota[2], C.quota[0] + Math.floor(n * C.quota[1]))));
    })(),
    waveSize: 3 + C.wave.filter(t => n >= t).length,     // 每波只数按档阈值递增
    spawnCap: C.spawnCap,                                // 同屏并发上限（性能+压迫感平衡）
    spawnInt: Math.max(C.spawnInt[1], C.spawnInt[0] - n * 0.02),   // 补波间隔秒（越深层越快）
    waveStart: C.waveStart || C.waveSize,                // 首波只数（序章1-2只，缺省同 waveSize）
    eliteTeach: C.eliteTeach,                            // 教学缚妖阵层（凡间第2层，缺省无）
    behav: C.behav,                                      // 新行为解锁层 [炸弹分裂, 盾卫, 唤妖]（首秀保底用）
  };
};

// 逐关曲线取值（2026-12-12 邪修「前2关看着疯但能过」批）：md.ramp[key] = [关1, 关2, ...]，末位一直沿用；没配曲线的模式/键原样返回 fallback
CONFIG.layerRamp = function (md, key, layer, fallback) {
  const a = md && md.ramp && md.ramp[key];
  return Array.isArray(a) && a.length ? a[Math.max(0, Math.min((layer || 1) - 1, a.length - 1))] : fallback;
};

// 消消乐（缚妖阵）难度公式预留：玩法后续设计，入口见 rogue/room 的 elite 占位房
CONFIG.eliteCfg = function (n) {
  return {
    slashes: 20 + n * 2,                     // 总刀数随层
    dmgPerTurn: 5 + Math.floor(n / 2),       // 每回合反噬
    locks: Math.min(8, Math.floor(n / 8)),   // 锁定符文数
    ultUses: 3,
    note: '拖动换块 - 连锁斩妖',
  };
};

;
// ----- js/core/utils.js -----
// ============================================================
// 小工具：数学、随机、补间动画、飘字
// ============================================================
const U = {
  clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  dist: (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1),
  randInt: (a, b) => a + Math.floor(Math.random() * (b - a + 1)),
  pick: (arr) => arr[Math.floor(Math.random() * arr.length)],

  // 逻辑帧间隔等待（配合 async 回合序列）
  sleep(ms) { return new Promise(res => setTimeout(res, ms)); },
};

// 补间：每帧由主循环调用 FX.update(dt)
const FX = {
  list: [],
  add(dur, update, done) { this.list.push({ t: 0, dur, update, done }); },
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const tw = this.list[i];
      tw.t += dt;
      const p = U.clamp(tw.t / tw.dur, 0, 1);
      tw.update(p);
      if (p >= 1) { this.list.splice(i, 1); if (tw.done) tw.done(); }
    }
  },
};

// 飘字（各场景各自持有实例数组，scene.draw 时按自己的坐标系渲染）
class FloatText {
  constructor(x, y, text, color, opts = {}) {
    this.x = x; this.y = y; this.text = text; this.color = color;
    this.t = 0; this.dur = opts.dur || 1.0;
    this.size = opts.size || 12; this.vy = opts.vy ?? -28;
    this.pop = /^(?:-\d|[^\s-]{1,6} -\d)/.test(text);   // 只有伤害/掉命数字出场才弹一下：「-7」「-1条命 - 妖名」，以及带短标签的「破甲 -12」；击杀掉落三连字上下只隔 14px，放大就叠成一团（2026-12-19 实拍后收窄）
    this.dead = false;
  }
  update(dt) { this.t += dt; if (this.t >= this.dur) this.dead = true; }
  draw(ctx) {
    const p = this.t / this.dur;
    const y = this.y + this.vy * p;
    ctx.globalAlpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
    ctx.font = `bold ${this.size}px "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    const pop = this.pop && this.t < 0.12 ? 1.35 - 0.35 * (this.t / 0.12) : 1;   // 出场头 0.12 秒从 1.35 倍缩回原大：伤害数字「砸」出来（2026-12-19 打击感包；原一出生就是原大=没出手感）
    if (pop !== 1) { ctx.save(); ctx.translate(this.x, y); ctx.scale(pop, pop); ctx.strokeText(this.text, 0, 0); ctx.fillStyle = this.color; ctx.fillText(this.text, 0, 0); ctx.restore(); }
    else { ctx.strokeText(this.text, this.x, y); ctx.fillStyle = this.color; ctx.fillText(this.text, this.x, y); }
    ctx.globalAlpha = 1;
  }
}

// 颜色明度调整（#rrggbb, pct -100~100）
function shade(hex, pct) {
  const n = parseInt(hex.slice(1), 16);
  const f = v => U.clamp(Math.round(v + (pct > 0 ? (255 - v) * pct / 100 : v * pct / 100)), 0, 255);
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('');
}
// 圆角矩形路径（独立小工具，供 UI / 场景共用）
function rrPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ============================================================
// 即时模式 UI：圆角渐变按钮 + 精致面板（draw 注册矩形，pointerup 命中）
// ============================================================
const UI = {
  btns: [],
  begin() { this.btns = []; },
  button(ctx, x, y, w, h, label, opts = {}) {
    const en = opts.enabled !== false;
    const look = en && opts.grey !== true;                  // grey=true：画成灰的但点得动（2026-12-05 透支锁回血丹：钮照旧灰着，点一下让它把「为什么不能吃」说出口——原来一灰，events 里那句拒用的话就永远说不出来了）
    const id = opts.id || label;
    this.btns.push({ x, y, w, h, en, id });
    if (opts.invisible) return id;                         // 只注册命中区，不画外观（卡片等自绘外观用）
    const r = opts.radius ?? Math.min(h / 2, 7);
    const base = opts.color || '#3d4770';
    // 渐变主体 + 顶部高光
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    if (look) { g.addColorStop(0, shade(base, 22)); g.addColorStop(0.5, base); g.addColorStop(1, shade(base, -16)); }
    else { g.addColorStop(0, '#2a2e40'); g.addColorStop(1, '#1e2230'); }
    rrPath(ctx, x, y, w, h, r);
    ctx.fillStyle = g; ctx.fill();
    ctx.save();                                            // 顶部内高光
    rrPath(ctx, x + 1, y + 1, w - 2, h / 2, r - 1);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,' + (look ? 0.13 : 0.05) + ')';
    ctx.fillRect(x + 1, y + 1, w - 2, h / 2);
    ctx.restore();
    // 描边（金色调，禁用置灰）
    rrPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
    ctx.strokeStyle = look ? (opts.border || '#8a94c8') : '#4a4f64';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // 文字
    ctx.fillStyle = look ? '#fff' : '#7d8299';
    ctx.font = `bold ${opts.size || 13}px "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
    return id;
  },
  // 精致面板：深色渐变底 + 双层描边 + 四角饰角
  panel(ctx, x, y, w, h, opts = {}) {
    const r = opts.radius ?? 10;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, opts.color0 || '#2c3354');
    g.addColorStop(1, opts.color1 || '#1b1f38');
    rrPath(ctx, x, y, w, h, r);
    ctx.fillStyle = g; ctx.fill();
    rrPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
    ctx.strokeStyle = opts.border || '#7a6a3a'; ctx.lineWidth = 1.6; ctx.stroke();
    rrPath(ctx, x + 3.5, y + 3.5, w - 7, h - 7, r - 3);
    ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 1; ctx.stroke();
    // 四角饰角（金色短 L 线）
    ctx.strokeStyle = opts.corner || '#d9b45a'; ctx.lineWidth = 2;
    const L = 9, ins = 2.5;
    for (const [cx, cy, dx, dy] of [[x + ins, y + ins, 1, 1], [x + w - ins, y + ins, -1, 1], [x + ins, y + h - ins, 1, -1], [x + w - ins, y + h - ins, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L);
      ctx.stroke();
    }
  },
  hit(x, y) {  // 后注册的（弹窗按钮）优先命中
    for (let i = this.btns.length - 1; i >= 0; i--) {
      const b = this.btns[i];
      if (b.en && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
    }
    return null;
  },
  // 一行里几段不同颜色的字（例：金字「已解锁新命格」+ 品阶色的命格名 + 浅色效果，2026-12-02 用户令「命格名字用颜色标注出他们本身的阶级」）：
  // 整行居中；超宽时整行横向压进 maxW（不折行）
  richLine(ctx, parts, cx, y, maxW) {
    let total = 0;
    for (const p of parts) { ctx.font = p.font; total += ctx.measureText(p.text).width; }
    const k = total > maxW ? maxW / total : 1;
    ctx.save();
    ctx.textAlign = 'left';
    if (k < 1) { ctx.translate(cx, 0); ctx.scale(k, 1); ctx.translate(-cx, 0); }
    let x = cx - total / 2;
    for (const p of parts) { ctx.font = p.font; ctx.fillStyle = p.color; ctx.fillText(p.text, x, y); x += ctx.measureText(p.text).width; }
    ctx.restore();
  },
  // 按像素宽折行（中文按字断、数字/英文一整块不拆，用当前 ctx.font 量宽）：返回行数组；句号、右括号这类收尾符号不开头（宁可上一行略宽）
  wrap(ctx, text, maxW) {
    const out = [], NO_HEAD = '。，、；：？！」）】…', OPEN_TAIL = '（「『【';
    const units = String(text || '').match(/[\x21-\x7e·×]+|[\s\S]/g) || [];   // ASCII 可连写的（含 %+-:. 等）成一块，其余（含中文、空格）逐字——逐字硬切曾把「攻击 +37%」切成「攻」「击」（2026-12-07 用户拍「修」）
    let line = '';
    for (const u of units) {
      const head = u.length === 1 && NO_HEAD.includes(u);
      if (line && !head && ctx.measureText(line + u).width > maxW) {
        let cut = line.replace(/\s+$/, ''), carry = '';
        while (cut && OPEN_TAIL.includes(cut.slice(-1))) { carry = cut.slice(-1) + carry; cut = cut.slice(0, -1); }   // 前括号不挂行尾，跟到下一行（实机验出「行囊扩至四格（」，2026-12-07）
        if (cut) out.push(cut);
        line = carry;
      }
      if (!line && u === ' ') continue;   // 行首不给空格
      line += u;
    }
    if (line) out.push(line.replace(/\s+$/, ''));
    return out;
  },
  // 按字数切块（数字/英文一整块不拆，「%」「+」跟住数字）：约 maxChars 字一行；收尾符号不开头（宁可上一行多一个字）。
  // 逐字硬切曾把命格卡「开局功德 +80」切成「+8」「0」、心法卡「冷却 +30%」切成「+30」「%」（2026-12-07 用户拍「修」）
  chunk(text, maxChars) {
    const out = [], NO_HEAD = '。，、；：？！」）】…', OPEN_TAIL = '（「『【';
    const units = String(text || '').match(/[\x21-\x7e·×]+|[\s\S]/g) || [];
    let line = '';
    for (const u of units) {
      const head = u.length === 1 && NO_HEAD.includes(u);
      if (line && line.length >= maxChars && !head) {
        let cut = line, carry = '';
        while (cut && OPEN_TAIL.includes(cut.slice(-1))) { carry = cut.slice(-1) + carry; cut = cut.slice(0, -1); }   // 前括号不挂行尾（实机验出「行囊扩至四格（」，2026-12-07）
        if (cut) out.push(cut);
        line = carry;
      }
      if (!line && u === ' ') continue;
      line += u;
    }
    if (line) out.push(line);
    return out;
  },
};

;
// ----- js/core/audio.js -----
// ============================================================
// 8-bit 合成音效：WebAudio 振荡器+噪声，零素材依赖
// 首次用户手势时初始化（浏览器自动播放策略）；Sfx.enabled 可静音
// ============================================================
const Sfx = {
  ctx: null,
  enabled: true,

  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* 无音频环境 */ }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  },

  // 单音：freq 起始频率，slide=结束频率（0 表示不滑），dur 秒
  tone(freq, dur, type = 'square', vol = 0.07, slide = 0, delay = 0) {
    const c = this.ctx;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  },

  // 噪声爆点（打击/爆炸感）
  noise(dur = 0.08, vol = 0.05, delay = 0) {
    const c = this.ctx;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = buf;
    g.gain.setValueAtTime(vol, c.currentTime + delay);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + delay + dur);
    s.connect(g); g.connect(c.destination);
    s.start(c.currentTime + delay);
  },

  // k：只有 'die' 用——连斩内第几杀（0 起），逐杀升半音、最多升一个八度，断了从头数（2026-12-19 打击感包）
  play(name, k = 0) {
    if (!this.enabled) return;
    if (!this.ensure()) return;
    switch (name) {
      case 'atk':     this.tone(620, 0.06, 'square', 0.05, 380); break;
      case 'skill':   this.tone(740, 0.09, 'square', 0.06, 980); this.noise(0.06, 0.04); break;
      case 'heal':    this.tone(523, 0.1, 'sine', 0.06, 660); this.tone(784, 0.12, 'sine', 0.05, 0, 0.08); break;
      case 'die':     { const f = 440 * Math.pow(2, Math.max(0, Math.min(12, Math.floor(k) || 0)) / 12); this.tone(f, 0.14, 'square', 0.06, f / 4); this.noise(0.1, 0.05); break; }   // k=0 时与原音一模一样（440→110）
      case 'hurt':    this.tone(200, 0.16, 'sawtooth', 0.07, 80); break;
      case 'levelup': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.12, 'square', 0.06, 0, i * 0.09)); break;
      case 'chest':   [659, 830, 988].forEach((f, i) => this.tone(f, 0.1, 'square', 0.055, 0, i * 0.07)); break;
      case 'talent':  this.tone(587, 0.09, 'triangle', 0.06); this.tone(880, 0.12, 'triangle', 0.055, 0, 0.09); break;   // 选卡确认（2026-12-10 拍板③新 case）：双音上行 D5→A5 五度，三角波+两音音程与 chest 三音上行错开，不与开宝箱混淆
      case 'summon':  this.tone(110, 0.3, 'sawtooth', 0.07, 55); this.noise(0.18, 0.05); break;
      case 'event':   this.tone(587, 0.1, 'triangle', 0.055, 740); break;
      case 'click':   this.tone(880, 0.04, 'square', 0.04); break;
      case 'win':     [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.14, 'square', 0.06, 0, i * 0.11)); break;
      case 'lose':    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.07, 0, i * 0.16)); break;
    }
  },
};

;
// ----- js/view/pixel.js -----
// ============================================================
// 矢量立绘系统：角色/妖物全部改为 Canvas 矢量绘制，
// 启动时以 8 倍超采样烘焙成离屏画布（无外部素材依赖）。
// 对外 API 与旧像素系统完全一致：
//   Pixel.sprites.{taoist,mob_*,elite,tree,rock}
//   Pixel.portraits.{taoist}
//   Pixel.drawSprite(ctx, spr, x, y, scale, flash, squash)
// 风格：不休战队式的 Q 版质感——渐变上色 + 深色描边 + 高光 + 大眼睛
// ============================================================
const Pixel = {
  sprites: {},
  portraits: {},

  // 精灵壳（2026-12-07 真机「素材占满屏」根修）：不再对原生离屏画布 defineProperty 伪装逻辑尺寸——
  // 工具的画布是 JS 对象伪装百灵百验，真机是原生绑定伪装不上/原生 drawImage 不认假属性，
  // 精灵就按真实位图（8 倍超采样）画出来=占满整屏。改包纯 JS 壳：逻辑尺寸写在壳上（缩放数学用），
  // 真位图挂 _bm（drawImage 用），_white=受击闪白剪影。任何平台行为一致。
  wrapSprite(bm, white, lw, lh) {
    return { width: lw, height: lh, _bm: bm, _white: white || null };
  },

  // 超采样烘焙：painter 在 logicalW×logicalH 逻辑坐标里作画，
  // 实际位图放大 RES 倍保证任意缩放平滑；壳上暴露逻辑尺寸保持旧调用兼容
  bakeArt(logicalW, logicalH, painter) {
    const RES = 8;
    const cv = document.createElement('canvas');
    cv.width = logicalW * RES; cv.height = logicalH * RES;
    const c = cv.getContext('2d');
    c.scale(RES, RES);
    c.lineJoin = 'round'; c.lineCap = 'round';
    painter(c, logicalW, logicalH);
    // 受击闪白用的剪影（先烘焙再覆盖 width/height，保证拿到真实位图尺寸）
    const wt = document.createElement('canvas');
    wt.width = cv.width; wt.height = cv.height;
    const wc = wt.getContext('2d');
    wc.drawImage(cv, 0, 0);
    wc.globalCompositeOperation = 'source-in';
    wc.fillStyle = '#fff'; wc.fillRect(0, 0, wt.width, wt.height);
    return Pixel.wrapSprite(cv, wt, logicalW, logicalH);
  },

  // 以 (x,y) 为脚底中心绘制；flash>0 叠加白色剪影受击闪烁；
  // squash 纵向压扁时横向微膨胀（等体积呼吸感）；flip 水平翻转朝向
  drawSprite(ctx, spr, x, y, scale = 1, flash = 0, squash = 1, flip = false) {
    const bm = spr._bm || spr;                      // 精灵壳→真位图（原生画布不吃属性伪装，2026-12-07）
    const w = spr.width * scale * (1 + (1 - squash) * 0.6);
    const h = spr.height * scale * squash;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';            // 2026-12-03 补：默认 low 采样在大倍率缩放上又糊又躁（妖怪位图每帧重采样到屏上几十px）
    if (flip) { ctx.translate(x, y); ctx.scale(-1, 1); ctx.translate(-x, -y); }
    ctx.drawImage(bm, x - w / 2, y - h, w, h);
    if (flash > 0) {
      ctx.globalAlpha = Math.min(1, flash);
      ctx.drawImage(spr._white, x - w / 2, y - h, w, h);
    }
    ctx.restore();
  },

  // 状态染色（2026-12-08 用户拍「完全看不出怪物变色」加重）：按精灵自身形状烘一张色剪影（按色缓存），
  // 叠画在妖物身上=整个身子变色，一眼读出火/冰/毒/雷
  drawTint(ctx, spr, color, x, y, scale = 1, flip = false) {
    const t = spr._tints || (spr._tints = {});
    let cv = t[color];
    if (!cv) {
      const bm = spr._bm || spr;
      cv = document.createElement('canvas');
      cv.width = Math.max(1, bm.width); cv.height = Math.max(1, bm.height);
      const c = cv.getContext('2d');
      c.drawImage(bm, 0, 0);                        // 借位图自身的 alpha 形状
      c.globalCompositeOperation = 'source-in';     // 只留形状，整体灌色
      c.fillStyle = color;
      c.fillRect(0, 0, cv.width, cv.height);
      t[color] = cv;
    }
    const w = spr.width * scale, h = spr.height * scale;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (flip) { ctx.translate(x, y); ctx.scale(-1, 1); ctx.translate(-x, -y); }
    ctx.drawImage(cv, x - w / 2, y - h, w, h);
    ctx.restore();
  },

  init() {
    const OUT = '#2b2740';                       // 角色通用描边色

    // ================= 通用绘制小工具 =================
    function rr(c, x, y, w, h, r) {              // 圆角矩形 path
      r = Math.min(r, w / 2, h / 2);
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    }
    function lg(c, x1, y1, x2, y2, stops) {      // 线性渐变
      const g = c.createLinearGradient(x1, y1, x2, y2);
      for (const [p, col] of stops) g.addColorStop(p, col);
      return g;
    }
    function rg(c, x, y, r0, r1, stops) {        // 径向渐变
      const g = c.createRadialGradient(x, y, r0, x, y, r1);
      for (const [p, col] of stops) g.addColorStop(p, col);
      return g;
    }
    function shape(c, pathFn, fill, stroke, lw = 1.1) {
      c.beginPath(); pathFn();
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
    }
    function capsule(c, x1, y1, x2, y2, w, color, outline) {
      if (outline) {
        c.strokeStyle = outline; c.lineWidth = w + 1.8;
        c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
      }
      c.strokeStyle = color; c.lineWidth = w;
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    }
    // 大眼睛：眼白 + 虹膜 + 瞳孔 + 双高光（裁在眼白内）
    function eye(c, x, y, w, h, iris, o = {}) {
      c.beginPath();
      c.ellipse(x, y, w / 2, h / 2, o.tilt || 0, 0, Math.PI * 2);
      c.fillStyle = '#fff'; c.fill();
      c.strokeStyle = '#3a3248'; c.lineWidth = 0.6; c.stroke();
      c.save(); c.clip();
      const iy = y + h * 0.1;
      c.beginPath(); c.ellipse(x, iy, w * 0.36, h * 0.44, 0, 0, Math.PI * 2);
      c.fillStyle = iris; c.fill();
      c.beginPath(); c.ellipse(x, iy + h * 0.04, w * 0.17, h * 0.24, 0, 0, Math.PI * 2);
      c.fillStyle = '#23243c'; c.fill();
      c.beginPath(); c.ellipse(x - w * 0.13, y - h * 0.1, w * 0.14, h * 0.17, 0, 0, Math.PI * 2);
      c.fillStyle = '#fff'; c.fill();
      c.beginPath(); c.ellipse(x + w * 0.12, iy + h * 0.22, w * 0.08, h * 0.1, 0, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,255,255,0.85)'; c.fill();
      c.restore();
    }
    // 萌系大眼（克鲁赛德比例）：虹膜占满眼眶、上深下亮、双高光、粗上眼线
    function bigEye(c, x, y, w, h, cTop, cBot) {
      const rx = w / 2, ry = h / 2;
      c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      c.fillStyle = '#fff'; c.fill();
      c.strokeStyle = '#3a3248'; c.lineWidth = w > 8 ? 1.5 : 1.1; c.stroke();
      c.save(); c.clip();
      const ig = c.createLinearGradient(0, y - ry, 0, y + ry);
      ig.addColorStop(0, cTop); ig.addColorStop(1, cBot);
      c.beginPath(); c.ellipse(x, y + ry * 0.06, rx * 0.8, ry * 0.88, 0, 0, Math.PI * 2);
      c.fillStyle = ig; c.fill();
      c.beginPath(); c.ellipse(x, y + ry * 0.16, rx * 0.42, ry * 0.52, 0, 0, Math.PI * 2);
      c.fillStyle = '#20223a'; c.fill();
      c.beginPath(); c.ellipse(x - rx * 0.32, y - ry * 0.28, rx * 0.36, ry * 0.3, 0, 0, Math.PI * 2);
      c.fillStyle = '#fff'; c.fill();
      c.beginPath(); c.ellipse(x + rx * 0.3, y + ry * 0.44, rx * 0.22, ry * 0.18, 0, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.fill();
      c.restore();
      c.strokeStyle = '#3a3248'; c.lineWidth = w > 8 ? 2 : 1.4;   // 粗上眼线
      c.beginPath(); c.ellipse(x, y + ry * 0.06, rx, ry, 0, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
    }
    function blush(c, x, y, w, h, a = 0.35) {
      c.save(); c.globalAlpha = a;
      c.beginPath(); c.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
      c.fillStyle = '#ff8f9e'; c.fill(); c.restore();
    }
    function sparkle(c, x, y, r, color = '#fff', a = 0.85) {
      c.save(); c.globalAlpha = a; c.strokeStyle = color; c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x - r, y); c.lineTo(x + r, y);
      c.moveTo(x, y - r); c.lineTo(x, y + r);
      c.stroke(); c.restore();
    }

    // ================= 三职业共用身体 / 头部 =================
    // 袍身（肩→散摆）+ 腰带 + 靴；所有职业都是长袍遮腿，只露靴
    function heroBody(c, o) {
      const robe = () => {
        c.beginPath();
        c.moveTo(17.0, 25.2);
        c.bezierCurveTo(15.6, 31, 14.4, 36, 14.2, 41.4);
        c.lineTo(33.8, 41.4);
        c.bezierCurveTo(33.6, 36, 32.4, 31, 31.0, 25.2);
        c.bezierCurveTo(28.5, 23.6, 19.5, 23.6, 17.0, 25.2);
        c.closePath();
      };
      shape(c, robe, lg(c, 0, 24, 0, 42, [[0, o.robe[0]], [1, o.robe[1]]]), o.outline);
      c.save(); robe(); c.clip();                          // 下摆压暗
      c.fillStyle = 'rgba(0,0,0,0.10)'; c.fillRect(10, 37.6, 28, 5);
      c.restore();
      if (o.sash) {
        shape(c, () => rr(c, 13.4, 33.0, 21.2, 3.9, 1.9),
          lg(c, 0, 33, 0, 37, [[0, o.sash[0]], [1, o.sash[1]]]), o.outline, 0.9);
      }
      for (const bx of [17.4, 25.6]) {                     // 靴
        shape(c, () => rr(c, bx, 42.6, 5, 4.2, 1.6), o.boots, o.outline, 1);
      }
    }
    // 头 + 五官；hair 为类专属发型回调（画在头之后、五官之前）
    function heroHead(c, o) {
      shape(c, () => { c.ellipse(24, 14.2, 9.8, 9.9, 0, 0, Math.PI * 2); },
        rg(c, 21, 10, 2, 12, [[0, '#ffe3c1'], [1, '#efb27e']]), o.outline);
      o.hair(c, o.outline);
      if (o.eyes === 'open') {
        eye(c, 19.6, 19.3, 4.7, 5.3, o.iris);
        eye(c, 28.4, 19.3, 4.7, 5.3, o.iris);
      } else if (o.eyes === 'happy') {                     // 眯眯笑 ∩
        c.strokeStyle = '#3a3248'; c.lineWidth = 1.2;
        for (const ex of [19.6, 28.4]) {
          c.beginPath(); c.moveTo(ex - 2.1, 19.9);
          c.quadraticCurveTo(ex, 17.7, ex + 2.1, 19.9); c.stroke();
        }
      } else if (o.eyes === 'slim') {                      // 丹凤眼
        eye(c, 19.4, 19.5, 4.6, 4.1, o.iris, { tilt: 0.14 });
        eye(c, 28.6, 19.5, 4.6, 4.1, o.iris, { tilt: -0.14 });
        c.strokeStyle = '#4a3f5a'; c.lineWidth = 0.9;
        c.beginPath(); c.moveTo(17.2, 18.0); c.quadraticCurveTo(19.4, 16.8, 21.6, 18.0); c.stroke();
        c.beginPath(); c.moveTo(26.4, 18.0); c.quadraticCurveTo(28.6, 16.8, 30.8, 18.0); c.stroke();
      }
      blush(c, 16.6, 21.5, 3.2, 2, 0.32);
      blush(c, 31.4, 21.5, 3.2, 2, 0.32);
      if (o.mouth === 'smile') {
        c.strokeStyle = '#8a4a3a'; c.lineWidth = 1.1;
        c.beginPath(); c.moveTo(22.6, 22.2);
        c.quadraticCurveTo(24, 23.5, 25.4, 22.2); c.stroke();
      } else if (o.mouth === 'open') {                     // 开口笑
        shape(c, () => {
          c.moveTo(22.3, 22.0);
          c.quadraticCurveTo(24, 24.6, 25.7, 22.0);
          c.closePath();
        }, '#7a4030', '#5c2e22', 0.8);
        c.save(); c.clip();
        c.fillStyle = '#ff9a8a'; c.beginPath(); c.ellipse(24, 24.1, 1.7, 0.9, 0, 0, Math.PI * 2); c.fill();
        c.restore();
      }
    }
    // 头顶轮廓冷光（左上方向）——提升"立绘感"的最后一步
    function rimLight(c, cx, cy, r, a0 = Math.PI * 1.05, a1 = Math.PI * 1.75, color = 'rgba(255,255,255,0.4)') {
      c.save(); c.strokeStyle = color; c.lineWidth = 1.6;
      c.beginPath(); c.arc(cx, cy, r, a0, a1); c.stroke(); c.restore();
    }

    // ================= 道士 =================
    // 道士三模式换色皮（2026-12-01 用户拍：三难度=三人物，场上小豆丁跟着模式换装）
    //   base=主菜单默认(黑金官袍) normal=平民(灰蓝粗布旧布带木簪) whale=氪佬(金袍黑绦墨镜金链) lever=DU狗(灰黄破袍补丁倦眼草枝簪)
    const TAOIST_MODES = {
      base:   { robe: ['#46539e', '#262f5e'], sash: ['#f2cf6e', '#d9a12e'], sleeveR: '#3a4486', sleeveL: '#3d4a90',
                trim: 'rgba(232,178,58,0.9)', hairpin: '#e8b23a', pinBead: '#f2cf6e' },
      normal: { robe: ['#93a2c2', '#5a6a8e'], sash: ['#b8a888', '#8f7d5e'], sleeveR: '#8b9cbd', sleeveL: '#7f90b0',
                trim: null, hairpin: '#b08a5a', pinBead: '#c9a06a' },
      whale:  { robe: ['#f4cf6e', '#d9a12e'], sash: ['#3a3450', '#232032'], sleeveR: '#eec04a', sleeveL: '#e2ac36',
                trim: 'rgba(255,242,190,0.95)', hairpin: '#e8b23a', pinBead: '#fff0b0', glasses: true, chain: true },
      lever:  { robe: ['#b3aa86', '#7e7048'], sash: ['#6a5a40', '#524430'], sleeveR: '#a89f7c', sleeveL: '#9a8f6c',
                trim: null, hairpin: '#7a6a50', pinBead: null, patches: true, tired: true },
    };
    function paintTaoist(c, P = TAOIST_MODES.base) {
      heroBody(c, {
        robe: P.robe, sash: P.sash,
        boots: '#2e3450', outline: OUT,
      });
      if (P.patches) {                                     // DU狗：破袍补丁两块（压在袍身、袖下）
        for (const [qx, qy] of [[17.8, 28.4], [26.4, 37.2]])
          shape(c, () => rr(c, qx, qy, 4.2, 3.6, 0.8), '#5f5442', OUT, 0.6);
      }
      // 拂尘（左手）：柄 + 白丝穗
      capsule(c, 13.4, 34.6, 11.2, 25.4, 1.5, '#5a4030', OUT);
      c.save();
      c.strokeStyle = 'rgba(245,248,252,0.92)'; c.lineWidth = 0.9;
      for (const [dx, droop] of [[-2.2, 7.5], [-0.8, 8.6], [0.8, 8.2], [2.2, 7.0]]) {
        c.beginPath(); c.moveTo(11.2, 25.4);
        c.quadraticCurveTo(11.2 + dx, 30, 11.2 + dx * 1.6, 25.4 + droop + 4);
        c.stroke();
      }
      c.restore();
      shape(c, () => { c.ellipse(11.2, 24.9, 1.3, 1.1, 0, 0, Math.PI * 2); }, '#e8b23a', OUT, 0.8); // 穗环
      capsule(c, 30.4, 27.6, 33.2, 33.6, 3.4, P.sleeveR, OUT);             // 右臂袖
      shape(c, () => { c.ellipse(33.4, 34.6, 1.7, 1.6, 0, 0, Math.PI * 2); }, '#f2c59e', OUT, 0.9);
      capsule(c, 17.6, 27.6, 14.6, 33.6, 3.4, P.sleeveL, OUT);             // 左臂袖
      shape(c, () => { c.ellipse(14.0, 34.8, 1.8, 1.7, 0, 0, Math.PI * 2); }, '#f4cba2', OUT, 0.9);
      if (P.trim) {                                                        // 袍身金绦（平民/DU狗无）
        c.save(); c.strokeStyle = P.trim; c.lineWidth = 1;
        c.beginPath(); c.moveTo(19.4, 25.5); c.lineTo(19.4, 32.6);
        c.moveTo(28.6, 25.5); c.lineTo(28.6, 32.6); c.stroke(); c.restore();
      }

      heroHead(c, {
        outline: OUT, eyes: 'slim', iris: '#b07a2a',
        browColor: '#3a3450', mouth: null,
        hair(c2, OUTLINE) {
          shape(c2, () => {                                  // 道冠发盖：中分 + 美人尖
            c2.moveTo(15.0, 17.2);
            c2.bezierCurveTo(13.8, 8.2, 18.2, 3.6, 24, 3.6);
            c2.bezierCurveTo(29.8, 3.6, 34.2, 8.2, 33.0, 17.2);
            c2.lineTo(28.4, 12.6); c2.lineTo(24, 15.4); c2.lineTo(19.6, 12.6);
            c2.closePath();
          }, lg(c2, 0, 4, 0, 18, [[0, '#3a344e'], [1, '#232032']]), OUTLINE);
          shape(c2, () => { c2.ellipse(24, 3.6, 3.4, 3.1, 0, 0, Math.PI * 2); },   // 发髻
            lg(c2, 0, 0.6, 0, 6.8, [[0, '#4a4266'], [1, '#2a2440']]), OUTLINE, 1);
          capsule(c2, 19.8, 4.2, 28.4, 3.2, 1.3, P.hairpin, OUTLINE);              // 簪：氪佬金簪/平民木簪/DU狗草枝
          if (P.pinBead)
            shape(c2, () => { c2.ellipse(28.9, 3.1, 1, 1, 0, 0, Math.PI * 2); }, P.pinBead, OUTLINE, 0.7);
          // 八字须
          c2.strokeStyle = '#6b6478'; c2.lineWidth = 1.1;
          c2.beginPath(); c2.moveTo(22.5, 21.6); c2.quadraticCurveTo(21, 22.6, 20.4, 24.2); c2.stroke();
          c2.beginPath(); c2.moveTo(25.5, 21.6); c2.quadraticCurveTo(27, 22.6, 27.6, 24.2); c2.stroke();
          capsule(c2, 24, 23.2, 24, 26.6, 1.5, '#6b6478', OUTLINE);                // 山羊须
        },
      });
      if (P.chain) {                                       // 氪佬：颈下金链挂铜钱坠
        c.save(); c.strokeStyle = '#f2cf6e'; c.lineWidth = 1.3;
        c.beginPath(); c.moveTo(20.6, 24.8); c.quadraticCurveTo(24, 27.8, 27.4, 24.8); c.stroke(); c.restore();
        shape(c, () => { c.ellipse(24, 28.6, 1.6, 1.6, 0, 0, Math.PI * 2); }, '#f2cf6e', OUT, 0.8);
        c.save(); c.fillStyle = '#d9a12e';
        c.beginPath(); c.ellipse(24, 28.6, 0.55, 0.55, 0, 0, Math.PI * 2); c.fill(); c.restore();
      }
      if (P.glasses) {                                     // 氪佬：黑墨镜压住双眼（眼位 19.4/28.6, y19.5）
        shape(c, () => rr(c, 15.4, 17.2, 17.2, 4.4, 1.8), '#141220', OUT, 0.9);
        c.save(); c.fillStyle = 'rgba(255,255,255,0.28)';
        for (const lx of [19.8, 28.9]) { c.beginPath(); c.ellipse(lx, 19.3, 0.9, 0.7, 0, 0, Math.PI * 2); c.fill(); }
        c.restore();
      }
      if (P.tired) {                                       // DU狗：眼下倦圈
        c.save(); c.strokeStyle = 'rgba(58,44,72,0.6)'; c.lineWidth = 1.2;
        for (const ex of [19.4, 28.6]) { c.beginPath(); c.arc(ex, 22.2, 2.1, Math.PI * 0.12, Math.PI * 0.88); c.stroke(); }
        c.restore();
      }
      rimLight(c, 24, 14.2, 8.9);
    }

    // ================= 妖物四型（24×24） =================
    const MOB_OUT = {
      green: '#175430', red: '#6b1f16', purple: '#3c1e5c', gold: '#8a6a10',
    };
    function blobPath(c, cx = 12, top = 3.5, w = 8.5, bot = 22.5) {  // 圆润妖物身形
      c.beginPath();
      c.moveTo(cx - w, 13.5);
      c.bezierCurveTo(cx - w, top + 3, cx - w * 0.45, top, cx, top);
      c.bezierCurveTo(cx + w * 0.45, top, cx + w, top + 3, cx + w, 13.5);
      c.bezierCurveTo(cx + w, bot - 3, cx + w * 0.55, bot, cx, bot);
      c.bezierCurveTo(cx - w * 0.55, bot, cx - w, bot - 3, cx - w, 13.5);
      c.closePath();
    }
    const paintMob = {
      green(c) {                                           // 妖藤芽
        shape(c, () => blobPath(c), rg(c, 9, 8, 2, 14, [[0, '#8ce8a8'], [0.6, '#3bb26e'], [1, '#1f7a45']]), MOB_OUT.green);
        capsule(c, 12, 4.6, 12, 1.6, 1.2, '#1e8449', MOB_OUT.green);       // 顶茎
        for (const [lx, rot] of [[9.6, -0.55], [14.4, 0.55]])             // 双叶
          shape(c, () => { c.ellipse(lx, 2.2, 2.9, 1.5, rot, 0, Math.PI * 2); },
            lg(c, lx - 3, 1, lx + 3, 3.5, [[0, '#a4f296'], [1, '#4db56a']]), MOB_OUT.green, 0.8);
        eye(c, 9.6, 13.4, 4.2, 4.9, '#2b4a3e');
        eye(c, 14.4, 13.4, 4.2, 4.9, '#2b4a3e');
        blush(c, 7.2, 16.2, 2.6, 1.6); blush(c, 16.8, 16.2, 2.6, 1.6);
        c.strokeStyle = '#1d5c38'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(10.8, 16.8); c.quadraticCurveTo(12, 18, 13.2, 16.8); c.stroke();
        c.save(); blobPath(c); c.clip();                   // 底部压暗
        c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(2, 18.5, 20, 5); c.restore();
      },
      red(c) {                                             // 火魈
        for (const s of [-1, 1])                           // 双角
          shape(c, () => {
            c.moveTo(12 + s * 5.4, 6.6);
            c.quadraticCurveTo(12 + s * 8.6, 4.4, 12 + s * 9.2, 0.8);
            c.quadraticCurveTo(12 + s * 7.2, 2.6, 12 + s * 4.2, 4.6);
            c.closePath();
          }, lg(c, 12, 0, 12, 7, [[0, '#f6ecd2'], [1, '#d9c39a']]), '#8a6a4a', 0.8);
        shape(c, () => blobPath(c, 12, 3.2, 8.6, 21.8),
          rg(c, 9, 8, 2, 14, [[0, '#ff9a80'], [0.6, '#e05238'], [1, '#a83226']]), MOB_OUT.red);
        eye(c, 9.4, 12.6, 3.9, 4.4, '#8a2a1e');
        eye(c, 14.6, 12.6, 3.9, 4.4, '#8a2a1e');
        c.strokeStyle = '#5c1512'; c.lineWidth = 1.2;      // 怒眉
        c.beginPath(); c.moveTo(7.4, 9.6); c.lineTo(11.0, 11.0); c.stroke();
        c.beginPath(); c.moveTo(16.6, 9.6); c.lineTo(13.0, 11.0); c.stroke();
        shape(c, () => {                                   // 獠牙咧嘴
          c.moveTo(8.6, 16.2);
          c.quadraticCurveTo(12, 19.6, 15.4, 16.2);
          c.quadraticCurveTo(12, 17.6, 8.6, 16.2);
          c.closePath();
        }, '#5c1512', '#40100c', 0.7);
        c.fillStyle = '#fff';                              // 双獠牙
        c.beginPath(); c.moveTo(10.2, 16.6); c.lineTo(10.9, 18.4); c.lineTo(11.5, 16.8); c.closePath(); c.fill();
        c.beginPath(); c.moveTo(12.9, 16.8); c.lineTo(13.5, 18.4); c.lineTo(14.2, 16.6); c.closePath(); c.fill();
      },
      purple(c) {                                          // 影妖（尖帽幽影）
        shape(c, () => {                                   // 钟形罩袍 + 波浪下摆
          c.moveTo(12, 1.2);
          c.bezierCurveTo(6.5, 1.6, 3.4, 8, 3.0, 15.5);
          c.quadraticCurveTo(5.0, 17.8, 7.0, 15.8);
          c.quadraticCurveTo(9.0, 18.2, 11.0, 16.2);
          c.quadraticCurveTo(13.0, 18.4, 15.0, 16.2);
          c.quadraticCurveTo(17.0, 18.2, 19.0, 15.8);
          c.quadraticCurveTo(21.0, 17.8, 21.0, 15.5);
          c.bezierCurveTo(20.6, 8, 17.5, 1.6, 12, 1.2);
          c.closePath();
        }, lg(c, 0, 2, 0, 18, [[0, '#b57ed4'], [1, '#6d3a96']]), MOB_OUT.purple);
        shape(c, () => { c.ellipse(12, 10.2, 5.4, 4.4, 0, 0, Math.PI * 2); }, '#2a1740', null);  // 兜帽阴影
        c.save(); c.shadowColor = '#ffd166'; c.shadowBlur = 2.5;                 // 帽下妖瞳
        c.fillStyle = '#ffd166';
        c.beginPath(); c.ellipse(9.8, 10.2, 1.5, 1.0, -0.3, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(14.2, 10.2, 1.5, 1.0, 0.3, 0, Math.PI * 2); c.fill();
        c.restore();
        c.save(); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 0.9;
        c.beginPath(); c.arc(12, 11, 8.6, Math.PI * 1.15, Math.PI * 1.55); c.stroke(); c.restore();
      },
      gold(c) {                                            // 金魄
        shape(c, () => blobPath(c, 12, 4.4, 8.4, 22.4),
          rg(c, 9, 9, 2, 14, [[0, '#ffefA0'], [0.6, '#f2c23a'], [1, '#c08a12']]), MOB_OUT.gold);
        shape(c, () => {                                   // 三尖冠
          c.moveTo(7.6, 4.6); c.lineTo(8.4, 0.9); c.lineTo(10.2, 3.4);
          c.lineTo(12, 0.4); c.lineTo(13.8, 3.4); c.lineTo(15.6, 0.9);
          c.lineTo(16.4, 4.6); c.closePath();
        }, lg(c, 0, 0.4, 0, 4.8, [[0, '#ffe066'], [1, '#d9a12e']]), '#9a7410', 0.8);
        shape(c, () => { c.ellipse(12, 4.3, 0.9, 0.9, 0, 0, Math.PI * 2); }, '#e0483a', '#8a2018', 0.6); // 冠珠
        eye(c, 12, 13.0, 6.0, 6.4, '#b07a2a');             // 独目
        blush(c, 6.6, 16.0, 2.4, 1.5); blush(c, 17.4, 16.0, 2.4, 1.5);
        c.strokeStyle = '#8a6a10'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(10.8, 17.6); c.quadraticCurveTo(12, 18.7, 13.2, 17.6); c.stroke();
        sparkle(c, 4.4, 6.2, 1.6); sparkle(c, 19.8, 8.6, 1.3);
        c.save(); blobPath(c, 12, 4.4, 8.4, 22.4); c.clip();
        c.fillStyle = 'rgba(0,0,0,0.10)'; c.fillRect(2, 18.4, 20, 5); c.restore();
      },
      stone(c) {                                           // 石化妖（占位皮：灰岩身+裂纹，换素材流水线后续替换）
        shape(c, () => blobPath(c, 12, 4.6, 8.8, 22.2),
          rg(c, 9, 8, 2, 14, [[0, '#cfd6e2'], [0.6, '#98a2b5'], [1, '#5f6878']]), MOB_OUT.purple);
        c.strokeStyle = '#4a5162'; c.lineWidth = 1;        // 岩缝
        c.beginPath(); c.moveTo(8, 10); c.lineTo(11, 13); c.lineTo(9.5, 17); c.stroke();
        c.beginPath(); c.moveTo(15.5, 9); c.lineTo(13.5, 13.5); c.stroke();
        eye(c, 9.4, 12.8, 3.6, 4.2, '#3a4050');
        eye(c, 14.6, 12.8, 3.6, 4.2, '#3a4050');
        c.strokeStyle = '#3a4050'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(10.4, 17.4); c.lineTo(13.6, 17.4); c.stroke();
      },
      infect(c) {                                          // 感染妖（占位皮：毒胞身+脓点）
        shape(c, () => blobPath(c), rg(c, 9, 8, 2, 14, [[0, '#e59aff'], [0.6, '#b44ad0'], [1, '#6e2490']]), MOB_OUT.purple);
        for (const [px, py, pr] of [[8, 8, 1.6], [15.5, 6.5, 1.3], [16, 12, 1.5], [7, 15, 1.2]])
          shape(c, () => { c.arc(px, py, pr, 0, Math.PI * 2); }, '#e8b0f5', '#8a3aa8', 0.6);
        eye(c, 9.6, 12.6, 3.8, 4.4, '#4a1a60');
        eye(c, 14.4, 12.6, 3.8, 4.4, '#4a1a60');
        c.fillStyle = '#4a1a60';                           // 滴毒嘴
        c.beginPath(); c.moveTo(11, 17); c.quadraticCurveTo(12, 19.6, 13, 17); c.closePath(); c.fill();
      },
      hook(c) {                                            // 勾魂妖（占位皮：幽蓝身+白瞳+锁魂钩）
        shape(c, () => blobPath(c, 12, 2.8, 7.8, 21.6),
          rg(c, 9, 8, 2, 14, [[0, '#9fb4e8'], [0.6, '#4a5e96'], [1, '#232c4e']]), MOB_OUT.purple);
        eye(c, 9.4, 11.6, 3.4, 4.0, '#e8f0ff');
        eye(c, 14.6, 11.6, 3.4, 4.0, '#e8f0ff');
        c.strokeStyle = '#c8d8ff'; c.lineWidth = 1.4;      // 锁魂链钩
        c.beginPath(); c.moveTo(16.5, 14.5); c.quadraticCurveTo(20.5, 16, 19.5, 20); c.stroke();
        c.beginPath(); c.arc(19, 20.2, 1.4, 0.4, Math.PI * 1.35); c.stroke();
        c.strokeStyle = '#1a2240'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(10, 16.4); c.quadraticCurveTo(12, 18.2, 14, 16.4); c.stroke();
      },
      rot(c) {                                             // 腐烂妖（占位皮：矮胖毒沼身+鼓泡）
        shape(c, () => blobPath(c, 12, 6.5, 9.2, 22.8),
          rg(c, 9, 9, 2, 14, [[0, '#c2d070'], [0.6, '#8a9a3e'], [1, '#4e5c1e']]), MOB_OUT.gold);
        for (const [px, py] of [[8, 9], [14.5, 7.5], [16.5, 12]])
          shape(c, () => { c.arc(px, py, 1.3, 0, Math.PI * 2); }, 'rgba(210,230,140,0.85)', '#5c6e2a', 0.6);
        eye(c, 9.4, 13.4, 3.5, 4.0, '#2c3410');
        eye(c, 14.6, 13.4, 3.5, 4.0, '#2c3410');
        c.strokeStyle = '#2c3410'; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(9.5, 17.6); c.quadraticCurveTo(12, 19.4, 14.5, 17.6); c.stroke();
        c.save(); blobPath(c, 12, 6.5, 9.2, 22.8); c.clip();
        c.fillStyle = 'rgba(40,50,10,0.18)'; c.fillRect(2, 19, 20, 5); c.restore();
      },
      curse(c) {                                           // 诅咒妖（占位皮：紫黑身+独眼红瞳+符痕）
        shape(c, () => blobPath(c, 12, 3.6, 8.2, 22),
          rg(c, 9, 8, 2, 14, [[0, '#b48ae0'], [0.6, '#6e3aa8'], [1, '#341a58']]), MOB_OUT.purple);
        eye(c, 12, 11.5, 4.6, 4.6, '#d02840');             // 独眼
        c.fillStyle = '#1a0e2e';
        c.beginPath(); c.arc(12, 11.5, 1.6, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#d02840'; c.lineWidth = 1;        // 符痕
        c.beginPath(); c.moveTo(9.5, 17.5); c.lineTo(14.5, 17.5); c.moveTo(12, 16); c.lineTo(12, 19); c.stroke();
      },
    };

    // ================= 妖将 / 妖王（32×32） =================
    function paintElite(c) {
      const OUT2 = '#2a1440';
      for (const s of [-1, 1])                             // 巨角（先画，被身体压住根部）
        shape(c, () => {
          c.moveTo(16 + s * 4.4, 9.0);
          c.bezierCurveTo(16 + s * 9.5, 8.0, 16 + s * 12.5, 5.0, 16 + s * 13.5, 0.6);
          c.bezierCurveTo(16 + s * 10.5, 3.0, 16 + s * 7.5, 5.0, 16 + s * 4.0, 6.4);
          c.closePath();
        }, lg(c, 16, 0, 16, 9, [[0, '#f6ecd2'], [1, '#c9a97a']]), '#7a5a34', 0.9);
      shape(c, () => {                                     // 魁梧身形：宽肩→收腰
        c.moveTo(4.2, 12.5);
        c.bezierCurveTo(4.2, 7.0, 9.5, 3.2, 16, 3.2);
        c.bezierCurveTo(22.5, 3.2, 27.8, 7.0, 27.8, 12.5);
        c.lineTo(26.6, 23.5);
        c.bezierCurveTo(26.6, 28.6, 23.0, 31.0, 16, 31.0);
        c.bezierCurveTo(9.0, 31.0, 5.4, 28.6, 5.4, 23.5);
        c.closePath();
      }, lg(c, 0, 3, 0, 31, [[0, '#9a55c8'], [0.55, '#71389e'], [1, '#4a2270']]), OUT2, 1.1);
      c.save(); c.beginPath();                             // 胸甲压暗 + 金 V 纹
      c.moveTo(4.2, 12.5);
      c.bezierCurveTo(4.2, 7.0, 9.5, 3.2, 16, 3.2);
      c.bezierCurveTo(22.5, 3.2, 27.8, 7.0, 27.8, 12.5);
      c.lineTo(26.6, 23.5);
      c.bezierCurveTo(26.6, 28.6, 23.0, 31.0, 16, 31.0);
      c.bezierCurveTo(9.0, 31.0, 5.4, 28.6, 5.4, 23.5);
      c.closePath(); c.clip();
      c.fillStyle = 'rgba(20,8,40,0.35)'; c.fillRect(4, 3, 24, 9);
      c.strokeStyle = '#e8b23a'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(9.5, 8.5); c.lineTo(16, 15.5); c.lineTo(22.5, 8.5); c.stroke();
      c.restore();
      c.save(); c.shadowColor = '#ffd166'; c.shadowBlur = 2.5;   // 斜吊妖瞳
      c.fillStyle = '#ffd166';
      c.beginPath(); c.ellipse(12.2, 11.4, 2.5, 1.5, -0.35, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(19.8, 11.4, 2.5, 1.5, 0.35, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#1e1230';
      c.beginPath(); c.ellipse(12.2, 11.4, 0.8, 1.2, -0.35, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(19.8, 11.4, 0.8, 1.2, 0.35, 0, Math.PI * 2); c.fill();
      c.restore();
      shape(c, () => {                                     // 獠牙嘴
        c.moveTo(11.5, 17.0);
        c.quadraticCurveTo(16, 21.0, 20.5, 17.0);
        c.quadraticCurveTo(16, 18.8, 11.5, 17.0);
        c.closePath();
      }, '#3a1030', '#240a20', 0.8);
      c.fillStyle = '#fff';
      c.beginPath(); c.moveTo(13.2, 17.6); c.lineTo(13.9, 19.6); c.lineTo(14.6, 17.9); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(17.4, 17.9); c.lineTo(18.1, 19.6); c.lineTo(18.8, 17.6); c.closePath(); c.fill();
      for (const s of [-1, 1]) {                           // 手臂 + 爪
        capsule(c, 16 + s * 10.8, 13.5, 16 + s * 12.6, 21.5, 3.4, '#8244b0', OUT2);
        c.fillStyle = '#e8d8f2';
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.moveTo(16 + s * (11.4 + i * 1.3), 21.0);
          c.lineTo(16 + s * (11.1 + i * 1.4), 24.0);
          c.lineTo(16 + s * (12.2 + i * 1.2), 21.6);
          c.closePath(); c.fill();
        }
      }
    }

    // ================= 场景装饰 =================
    function paintTree(c) {
      shape(c, () => rr(c, 10.3, 14.5, 3.4, 8, 1.2), lg(c, 10, 14, 14, 23, [[0, '#9a6434'], [1, '#6b4222']]), '#3d2513', 1);
      for (const [tx, ty, tr] of [[12, 8.5, 6.2], [7.2, 12.0, 4.6], [16.8, 12.0, 4.6]])
        shape(c, () => { c.ellipse(tx, ty, tr, tr * 0.92, 0, 0, Math.PI * 2); },
          rg(c, tx - tr * 0.4, ty - tr * 0.4, 1, tr * 1.4, [[0, '#6fdc96'], [1, '#2f9e5c']]), '#1d6b3c', 1);
      c.save(); c.globalAlpha = 0.3; c.fillStyle = '#fff';
      c.beginPath(); c.ellipse(9.6, 7.2, 1.7, 1.2, -0.5, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    function paintRock(c) {
      shape(c, () => {
        c.moveTo(3.8, 20.5); c.lineTo(4.6, 13.0); c.lineTo(9.8, 8.2);
        c.lineTo(16.8, 8.8); c.lineTo(21.0, 14.0); c.lineTo(20.2, 20.5);
        c.closePath();
      }, lg(c, 0, 8, 0, 21, [[0, '#b4bec2'], [1, '#64747a']]), '#38434a', 1);
      c.save(); c.globalAlpha = 0.45; c.fillStyle = '#e2ebee';    // 顶面受光
      c.beginPath(); c.moveTo(6.2, 12.6); c.lineTo(10.2, 9.4); c.lineTo(15.6, 9.8); c.lineTo(12.4, 12.8); c.closePath(); c.fill();
      c.restore();
      c.strokeStyle = 'rgba(40,55,62,0.55)'; c.lineWidth = 0.8;
      c.beginPath(); c.moveTo(10.4, 13.2); c.lineTo(9.2, 17.4); c.stroke();
      c.beginPath(); c.moveTo(15.8, 12.4); c.lineTo(17.4, 16.8); c.stroke();
    }

    // ================= 半身立绘（64×64，选人卡 / 大招特写） =================
    function portraitBase(c, accent) {
      c.fillStyle = '#161b30'; c.fillRect(0, 0, 64, 64);   // 深底
      shape(c, () => { c.ellipse(32, 34, 27, 26, 0, 0, Math.PI * 2); },
        rg(c, 32, 34, 3, 27, [[0, accent + 'cc'], [0.65, accent + '55'], [1, accent + '00']]), null);
      c.save(); c.globalAlpha = 0.07; c.fillStyle = '#fff';// 斜向微光
      c.beginPath(); c.moveTo(-10, 64); c.lineTo(24, -10); c.lineTo(44, -10); c.lineTo(10, 64); c.closePath(); c.fill();
      c.restore();
    }
    // 半身像共用头部（比全身像眼睛更大更亮）
    function portraitHead(c, o) {
      shape(c, () => { c.ellipse(32, 27.5, 15.8, 15.6, 0, 0, Math.PI * 2); },
        rg(c, 26, 20, 3, 20, [[0, '#ffe3c1'], [1, '#efb27e']]), o.outline);
      o.hair(c, o.outline);
      if (o.eyes === 'open') {
        eye(c, 25.0, 31.6, 7.4, 8.4, o.iris);
        eye(c, 39.0, 31.6, 7.4, 8.4, o.iris);
        c.strokeStyle = o.browColor; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(21.2, 26.6); c.quadraticCurveTo(25.0, 24.8, 28.6, 26.4); c.stroke();
        c.beginPath(); c.moveTo(35.4, 26.4); c.quadraticCurveTo(39.0, 24.8, 42.8, 26.6); c.stroke();
      } else if (o.eyes === 'happy') {
        c.strokeStyle = '#3a3248'; c.lineWidth = 1.9;
        for (const ex of [25.0, 39.0]) {
          c.beginPath(); c.moveTo(ex - 3.2, 32.2);
          c.quadraticCurveTo(ex, 28.8, ex + 3.2, 32.2); c.stroke();
        }
        c.strokeStyle = o.browColor; c.lineWidth = 1.4;
        c.beginPath(); c.moveTo(21.6, 27.4); c.quadraticCurveTo(25.0, 25.8, 28.4, 27.2); c.stroke();
        c.beginPath(); c.moveTo(35.6, 27.2); c.quadraticCurveTo(39.0, 25.8, 42.4, 27.4); c.stroke();
      } else {                                             // slim 丹凤眼
        eye(c, 24.6, 31.8, 7.2, 6.2, o.iris, { tilt: 0.16 });
        eye(c, 39.4, 31.8, 7.2, 6.2, o.iris, { tilt: -0.16 });
        c.strokeStyle = '#4a3f5a'; c.lineWidth = 1.3;
        c.beginPath(); c.moveTo(20.6, 29.4); c.quadraticCurveTo(24.6, 27.2, 28.4, 29.2); c.stroke();
        c.beginPath(); c.moveTo(35.6, 29.2); c.quadraticCurveTo(39.4, 27.2, 43.4, 29.4); c.stroke();
      }
      blush(c, 20.6, 35.8, 5, 3, 0.32); blush(c, 43.4, 35.8, 5, 3, 0.32);
      if (o.mouth === 'smile') {
        c.strokeStyle = '#8a4a3a'; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(29.6, 38.6); c.quadraticCurveTo(32, 40.8, 34.4, 38.6); c.stroke();
      } else if (o.mouth === 'open') {
        shape(c, () => {
          c.moveTo(29.2, 38.2);
          c.quadraticCurveTo(32, 42.4, 34.8, 38.2);
          c.closePath();
        }, '#7a4030', '#5c2e22', 1);
        c.save(); c.clip();
        c.fillStyle = '#ff9a8a'; c.beginPath(); c.ellipse(32, 41.6, 2.6, 1.4, 0, 0, Math.PI * 2); c.fill();
        c.restore();
      }
      rimLight(c, 32, 27.5, 14.6, Math.PI * 1.02, Math.PI * 1.72, 'rgba(255,255,255,0.5)');
    }
    function portraitShoulders(c, o) {                     // 肩部衣袍
      shape(c, () => {
        c.moveTo(6, 64);
        c.bezierCurveTo(7, 52, 14, 45.5, 32, 45.5);
        c.bezierCurveTo(50, 45.5, 57, 52, 58, 64);
        c.closePath();
      }, lg(c, 0, 45, 0, 64, [[0, o.robe[0]], [1, o.robe[1]]]), o.outline, 1.2);
      if (o.trim) {
        c.strokeStyle = o.trim; c.lineWidth = 1.4;
        c.beginPath(); c.moveTo(26.5, 46.5); c.lineTo(32, 52.5); c.lineTo(37.5, 46.5); c.stroke();
      }
    }

    function paintPortraitTaoist(c) {
      const A = '#e8b23a';
      portraitBase(c, A);
      portraitShoulders(c, { robe: ['#46539e', '#262f5e'], outline: OUT, trim: A });
      portraitHead(c, {
        outline: OUT, eyes: 'slim', iris: '#b07a2a', browColor: '#3a3450', mouth: null,
        hair(c2, OUTLINE) {
          shape(c2, () => {
            c2.moveTo(17.6, 29.0);
            c2.bezierCurveTo(15.8, 15.0, 22.2, 9.2, 32, 9.2);
            c2.bezierCurveTo(41.8, 9.2, 48.2, 15.0, 46.4, 29.0);
            c2.lineTo(40.0, 22.4); c2.lineTo(32, 27.0); c2.lineTo(24.0, 22.4);
            c2.closePath();
          }, lg(c2, 0, 9, 0, 30, [[0, '#3a344e'], [1, '#232032']]), OUTLINE, 1.2);
          shape(c2, () => { c2.ellipse(32, 8.4, 5.4, 4.8, 0, 0, Math.PI * 2); },
            lg(c2, 0, 3.6, 0, 13.2, [[0, '#4a4266'], [1, '#2a2440']]), OUTLINE, 1.1);
          capsule(c2, 24.4, 9.0, 39.8, 7.2, 2, A, OUTLINE);
          shape(c2, () => { c2.ellipse(40.6, 7.0, 1.6, 1.6, 0, 0, Math.PI * 2); }, '#f2cf6e', OUTLINE, 0.9);
          c2.strokeStyle = '#6b6478'; c2.lineWidth = 1.6;
          c2.beginPath(); c2.moveTo(29.4, 35.4); c2.quadraticCurveTo(26.8, 37.2, 25.8, 40.2); c2.stroke();
          c2.beginPath(); c2.moveTo(34.6, 35.4); c2.quadraticCurveTo(37.2, 37.2, 38.2, 40.2); c2.stroke();
          capsule(c2, 32, 37.4, 32, 43.6, 2.2, '#6b6478', OUTLINE);
        },
      });
    }
    // ================= 潮玩小摆件（2026-12-01 用户拍：主菜单不放人物放道具——牌/骰/麻将/钱/虚拟币/潮鞋/刀皮贴纸/球类；12-04 用户拍骰子/纸牌修仙化=葫芦/符纸+按钮签筒） =================
    function paintPropFu(c) {                            // 符纸两张：后垫符 + 朱砂符文前排
      c.save(); c.translate(10.5, 17.5); c.rotate(-0.2);
      shape(c, () => rr(c, -6.5, -9, 13, 18, 2), '#e9d9a8', OUT, 1);
      c.restore();
      c.save(); c.translate(20, 15); c.rotate(0.14);
      shape(c, () => rr(c, -6.5, -9, 13, 18, 2), lg(c, -6.5, -9, 6.5, 9, [[0, '#f6e8bd'], [1, '#e8d49a']]), OUT, 1);
      c.strokeStyle = '#c8202a'; c.lineWidth = 1.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, -5.5); c.lineTo(0, 5.5); c.stroke();
      c.beginPath(); c.moveTo(-3, -3); c.lineTo(3, -1.2); c.moveTo(3, 1.2); c.lineTo(-3, 3); c.stroke();
      c.fillStyle = '#c8202a'; c.beginPath(); c.arc(0, 4.6, 1.2, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    function paintPropGourd(c) {                         // 葫芦：红身金塞系绳
      shape(c, () => { c.ellipse(16, 20, 9, 7.5, 0, 0, Math.PI * 2); },
        lg(c, 7, 13, 25, 27, [[0, '#e8574a'], [1, '#b3281f']]), OUT, 1.1);
      shape(c, () => { c.ellipse(16, 11.5, 5.2, 4.6, 0, 0, Math.PI * 2); },
        lg(c, 11, 7, 21, 16, [[0, '#f07a68'], [1, '#c8392e']]), OUT, 1);
      shape(c, () => rr(c, 13.6, 5.6, 4.8, 3.4, 1.2), '#e0a52e', OUT, 0.9);
      c.strokeStyle = '#e0a52e'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(16, 5.6); c.quadraticCurveTo(19.5, 2.8, 22, 4.4); c.stroke();
      c.fillStyle = 'rgba(255,232,160,0.55)';
      c.beginPath(); c.ellipse(12.8, 18.5, 1.6, 2.4, -0.5, 0, Math.PI * 2); c.fill();
    }
    function paintPropQiantong(c) {                      // 签筒：竹筒签束，一支签弹出
      c.strokeStyle = '#a8875a'; c.lineWidth = 1.6; c.lineCap = 'round';
      for (const [sx, sy, ex, ey] of [[11, 12, 9.4, 5.5], [16, 11, 16, 4], [21, 12, 22.6, 5.5]]) {
        c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
      }
      c.fillStyle = '#d9302a'; c.beginPath(); c.arc(16, 4, 1.1, 0, Math.PI * 2); c.fill();
      shape(c, () => {
        c.moveTo(9, 13); c.lineTo(23, 13); c.lineTo(21.6, 27); c.lineTo(10.4, 27); c.closePath();
      }, lg(c, 9, 13, 23, 27, [[0, '#e2cf9e'], [1, '#b3985f']]), OUT, 1.1);
      c.strokeStyle = '#8f753f'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(9.8, 18); c.lineTo(22.2, 18); c.moveTo(10.2, 22.5); c.lineTo(21.8, 22.5); c.stroke();
      shape(c, () => { c.ellipse(16, 13, 7, 2.2, 0, 0, Math.PI * 2); },
        lg(c, 9, 11, 23, 15, [[0, '#f2e4b8'], [1, '#cdb27a']]), OUT, 1);
      c.fillStyle = '#d9302a'; c.fillRect(10.2, 14.6, 11.6, 2.2);
      c.fillStyle = '#ffe08a'; c.fillRect(14.6, 14.6, 2.8, 2.2);
    }
    function paintPropQian(c) {                          // 单签：竹签一支朱砂头
      shape(c, () => rr(c, 13.6, 4, 4.8, 24, 2.2), lg(c, 13.6, 4, 18.4, 28, [[0, '#e2cf9e'], [1, '#b3985f']]), OUT, 1);
      c.fillStyle = '#d9302a'; c.beginPath(); c.arc(16, 7.5, 1.5, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#8f753f'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(14, 16); c.lineTo(18, 16); c.stroke();
    }
    function paintPropMahjong(c) {                       // 麻将两张：红中 + 垫牌
      c.save(); c.translate(10, 17); c.rotate(-0.15);
      shape(c, () => rr(c, -6, -10, 12, 20, 2.4), '#e9e2c8', OUT, 1);
      c.restore();
      c.save(); c.translate(20.5, 15.5); c.rotate(0.12);
      shape(c, () => rr(c, -6, -10, 12, 20, 2.4), lg(c, -6, -10, 6, 10, [[0, '#f7f2df'], [1, '#e6dfc2']]), OUT, 1);
      c.fillStyle = '#c8202a'; c.font = 'bold 12px "Microsoft YaHei", sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('中', 0, 0.5);
      c.restore();
    }
    function paintPropCoin(c) {                          // 金钱：金锭垫底 + 铜钱方孔
      shape(c, () => { c.ellipse(11, 24, 7.5, 3.2, 0, 0, Math.PI * 2); }, lg(c, 4, 21, 18, 27, [[0, '#f2cf6e'], [1, '#d9a12e']]), OUT, 1);
      shape(c, () => { c.ellipse(19, 14, 9, 9, 0, 0, Math.PI * 2); }, lg(c, 10, 5, 28, 23, [[0, '#ffe08a'], [1, '#e0a52e']]), OUT, 1.1);
      c.fillStyle = '#8a5a12'; c.fillRect(15.6, 10.6, 6.8, 6.8);
      c.fillStyle = '#ffe08a'; c.fillRect(16.8, 11.8, 4.4, 4.4);
    }
    function paintPropLingshi(c) {                       // 灵石：青碧晶石+亮棱两粒星
      shape(c, () => {
        c.moveTo(9, 24); c.lineTo(6, 15); c.lineTo(11, 7.5); c.lineTo(21, 7.5); c.lineTo(26, 15); c.lineTo(23, 24); c.closePath();
      }, lg(c, 6, 7.5, 26, 24, [[0, '#9df2df'], [1, '#27a08b']]), OUT, 1.1);
      shape(c, () => {
        c.moveTo(11, 7.5); c.lineTo(21, 7.5); c.lineTo(23.5, 12.5); c.lineTo(8.5, 12.5); c.closePath();
      }, '#d2fcf0', OUT, 0.9);
      c.fillStyle = '#eafffa';
      c.beginPath(); c.ellipse(13.5, 18.5, 1.5, 2.6, -0.4, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(6, 6, 0.9, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(26.5, 6, 0.7, 0, Math.PI * 2); c.fill();
    }
    function paintPropSticker(c) {                       // 贴纸：金圆底红星
      shape(c, () => { c.ellipse(16, 17, 9.5, 9.5, 0, 0, Math.PI * 2); }, '#ffdf6b', OUT, 1.1);
      c.fillStyle = '#d9302a'; c.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr2 = i % 2 ? 2.4 : 5.4, a = -Math.PI / 2 + i * Math.PI / 5;
        const px = 16 + Math.cos(a) * rr2, py = 17 + Math.sin(a) * rr2;
        if (i) c.lineTo(px, py); else c.moveTo(px, py);
      }
      c.closePath(); c.fill();
    }
    function paintPropSneaker(c) {                       // 球鞋：白底红面蓝跟标
      shape(c, () => {
        c.moveTo(4, 22); c.lineTo(4, 18); c.quadraticCurveTo(8, 17.5, 11, 14);
        c.quadraticCurveTo(14, 10.5, 19, 10.5); c.quadraticCurveTo(24, 10.5, 27, 15);
        c.quadraticCurveTo(28.5, 17.5, 28.5, 19); c.lineTo(28.5, 22); c.closePath();
      }, lg(c, 4, 10, 28, 22, [[0, '#e8574a'], [1, '#c8392e']]), OUT, 1.1);
      shape(c, () => rr(c, 3, 21.4, 26.5, 4.6, 2.2), '#f2f4f8', OUT, 1);
      c.strokeStyle = '#f2f4f8'; c.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        c.beginPath(); c.moveTo(14 + i * 3.4, 12.6 + i * 1.4); c.lineTo(17.5 + i * 3.4, 11.6 + i * 1.4); c.stroke();
      }
      c.fillStyle = '#2e6ad0'; c.fillRect(24.4, 11.2, 3, 3.4);
    }
    function paintPropKnife(c) {                         // CSGO刀皮：渐变刀刃 + 金柄钉 + 稀有金星
      shape(c, () => {
        c.moveTo(3.5, 20.5); c.quadraticCurveTo(6, 13, 13, 9.5); c.lineTo(21, 17.5);
        c.quadraticCurveTo(13, 19.5, 3.5, 20.5); c.closePath();
      }, lg(c, 4, 9, 21, 20, [[0, '#7de8ff'], [0.5, '#9a6bff'], [1, '#ff6bd5']]), OUT, 1);
      shape(c, () => rr(c, 19, 17, 9.5, 4.2, 1.6), '#5a4030', OUT, 0.9);
      c.fillStyle = '#f2cf6e';
      for (const px of [21.5, 25.5]) { c.beginPath(); c.ellipse(px, 19.2, 0.9, 0.9, 0, 0, Math.PI * 2); c.fill(); }
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr2 = i % 2 ? 1.6 : 3.6, a = -Math.PI / 2 + i * Math.PI / 5;
        const px = 26.5 + Math.cos(a) * rr2, py = 8.5 + Math.sin(a) * rr2;
        if (i) c.lineTo(px, py); else c.moveTo(px, py);
      }
      c.closePath(); c.fillStyle = '#f2cf6e'; c.fill();
    }
    function paintPropSoccer(c) {                        // 足球：白球黑五角
      shape(c, () => { c.ellipse(16, 16.5, 10.5, 10.5, 0, 0, Math.PI * 2); }, '#f4f6fb', OUT, 1.1);
      c.fillStyle = '#232030'; c.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / 5;
        const px = 16 + Math.cos(a) * 4.2, py = 14.5 + Math.sin(a) * 4.2;
        if (i) c.lineTo(px, py); else c.moveTo(px, py);
      }
      c.closePath(); c.fill();
      c.strokeStyle = '#232030'; c.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / 5 + Math.PI / 5;
        c.beginPath(); c.moveTo(16 + Math.cos(a) * 4.4, 14.5 + Math.sin(a) * 4.4);
        c.lineTo(16 + Math.cos(a) * 10, 14.5 + Math.sin(a) * 10); c.stroke();
      }
    }
    function paintPropBasketball(c) {                    // 篮球：橙球黑缝线
      shape(c, () => { c.ellipse(16, 17, 10.5, 10.5, 0, 0, Math.PI * 2); },
        lg(c, 6, 7, 26, 27, [[0, '#f09a3e'], [1, '#d96e1e']]), OUT, 1.1);
      c.strokeStyle = '#5c2e10'; c.lineWidth = 1.1;
      c.beginPath(); c.moveTo(16, 6.5); c.lineTo(16, 27.5); c.moveTo(5.5, 17); c.lineTo(26.5, 17); c.stroke();
      c.beginPath(); c.arc(4.5, 17, 9.5, -0.9, 0.9); c.stroke();
      c.beginPath(); c.arc(27.5, 17, 9.5, Math.PI - 0.9, Math.PI + 0.9); c.stroke();
    }

    // ================= 烘焙注册 =================
    const HERO = { taoist: (c) => paintTaoist(c) };
    for (const [name, fn] of Object.entries(HERO))
      this.sprites[name] = this.bakeArt(48, 48, fn);
    for (const [m, P] of Object.entries(TAOIST_MODES))   // 三模式换色皮：场上小豆丁按 Rogue.run.mode 取 taoist_{mode}，缺皮回 base
      if (m !== 'base') this.sprites['taoist_' + m] = this.bakeArt(48, 48, (c) => paintTaoist(c, P));
    const PROPS = {                                      // 潮玩散件（主菜单亮相+开局钮签筒用）
      prop_fu: paintPropFu, prop_gourd: paintPropGourd, prop_mahjong: paintPropMahjong,
      prop_coin: paintPropCoin, prop_lingshi: paintPropLingshi, prop_sticker: paintPropSticker,
      prop_sneaker: paintPropSneaker, prop_knife: paintPropKnife,
      prop_soccer: paintPropSoccer, prop_bball: paintPropBasketball,
      prop_qiantong: paintPropQiantong, prop_qian: paintPropQian,
    };
    for (const [name, fn] of Object.entries(PROPS))
      this.sprites[name] = this.bakeArt(32, 32, fn);
    for (const [name, fn] of Object.entries(paintMob))
      this.sprites['mob_' + name] = this.bakeArt(24, 24, fn);
    this.sprites.elite = this.bakeArt(32, 32, paintElite);
    this.sprites.tree = this.bakeArt(24, 24, paintTree);
    this.sprites.rock = this.bakeArt(24, 24, paintRock);
    this.portraits.taoist = this.bakeArt(64, 64, paintPortraitTaoist);
  },
};


;
// ----- js/view/assets.js -----
// ============================================================
// 素材加载层（三层替换链，方便占位素材批量换正版）：
//   ① assets/sets/{activeSet}/{kind}/{槽位}.png   ← 当前套件（占位/成稿），由
//      assets/manifest.json 的 activeSet 驱动，台账也记在该文件（出处/状态）
//   ② assets/{kind}/{槽位}.png                     ← 旧路径定稿家
//   ③ Pixel 矢量烘焙                               ← 永远兜底，游戏不会缺图
// 槽位见 LOGICAL（方形透明 PNG，脚底贴边，四周留白自动裁掉）。
// 换素材 = 换 sets/ 目录文件 + manifest 一行，零代码改动。
// 注意：自动裁透明边依赖 getImageData，file:// 下 canvas 会被
// 污染而抛错——此时跳过裁剪用整图（http://127.0.0.1 下正常）。
// ============================================================
const Assets = {
  LOGICAL: {
    sprites: { taoist: 48, elite: 32,
      mob_green: 24, mob_red: 24, mob_purple: 24, mob_gold: 24, tree: 24, rock: 24,
      boss_05: 40, boss_10: 40, boss_15: 40, boss_20: 40, boss_25: 40,
      boss_30: 40, boss_40: 40, boss_35: 40, boss_45: 40, boss_50: 40,
      boss_55: 40, boss_60: 40, boss_65: 40, boss_70: 40, boss_75: 40,
      boss_80: 40, boss_85: 40, boss_90: 40, boss_95: 40, boss_99: 40,
      mobsk_tree: 24, mobsk_mist: 24, mobsk_mummy: 24,
      mobsk_wolf: 24, mobsk_redbat: 24, mobsk_rat: 24,
      mobsk_drop: 24, mobsk_oneeye: 24, mobsk_wraith: 24,
      mobsk_skull: 24, mobsk_scarab: 24, mobsk_warlock: 24,
      mingui_ghost: 24, jiangshi_zombie: 24, zhiren_paper: 24,   // 鬼仙三仆从（AI原创自有版权，2026-12-01 用户选版）
      mobcq_shuiyu: 24, mobcq_feiyang: 24, mobcq_tutiaozi: 24,
      mobcq_shouma: 24, mobcq_jiaque: 24, mobcq_feie: 24,
      mobcq_feng: 24, mobcq_ma: 24, mobcq_yan: 24, mobcq_que: 24,
      mobcq_tutiaozi_d: 24, mobcq_shuiyu_d: 24, mobcq_feiyang_d: 24, mobcq_shouma_d: 24,
      mobcq_jiaque_d: 24, mobcq_feie_d: 24, mobcq_feng_d: 24, mobcq_ma_d: 24,
      mobcq_yan_d: 24, mobcq_que_d: 24,
      bosscq_ditoushe: 40, bosscq_haizuizi: 40,
      boss_yingjia: 40, mob_tiangu: 24, boss_xianzu: 40, boss_winner: 40 },   // 终关美女赢家+天狗召唤物+仙族跪缚像+赢家西装像（2026-12-09 用户拍）
    portraits: { taoist: 64 },
  },
  // 大招特写横图（整图直接用，不归一化）：assets/ult/{cls}.png——灭杀切屏槽，道士图未接入前回退立绘卡版
  ULT: {},
  ultImgs: {},

  // 模式人物图（assets/modes/{mode}.png 选人立绘 / {mode}_atk.png 战斗攻击切屏）：硬路径直载，缺图回退旧链
  modeArt: {},
  modeUnit: {},    // 攻击图烘出的场上单位版（44×58 画布+_white），room 主角绘制优先用它

  ASSET_SET: '',   // 当前素材套件名，由 manifest.activeSet 驱动；'' = 只用旧路径
  manifest: null,  // assets/manifest.json：槽位台账（出处/状态），发布前清点的唯一依据
  bgImgs: {},      // 地牢背景整图（bg/bg_XX，JPG 不透明，room 按 cover 裁绘；缺图回退棋盘格）

  load() {
    fetch('assets/manifest.json')
      .then(r => r.ok ? r.json() : null)
      .then(m => {
        this.manifest = m;
        if (m && m.activeSet) this.ASSET_SET = m.activeSet;
        console.log('素材套件:', this.ASSET_SET || '(旧路径)');
      })
      .catch(() => {})
      .finally(() => this._loadAll());
  },

  _loadAll() {
    for (const [name, size] of Object.entries(this.LOGICAL.sprites))
      this._load('sprites', name, size, size);
    for (const [name, size] of Object.entries(this.LOGICAL.portraits))
      this._load('portraits', name, size, size);
    // 地牢背景：台账里 kind=bg 的槽位逐张整图加载（JPG 无需归一化）
    if (this.manifest && this.ASSET_SET)
      for (const [slot, info] of Object.entries(this.manifest.slots || {}))
        if (slot.startsWith('bg/')) {
          const name = slot.slice(3);
          const img = new Image();
          img.onload = () => { this.bgImgs[name] = img; console.log('背景已接入:', name); };
          img.onerror = () => { /* 缺图 → room 回退棋盘格 */ };
          img.src = `assets/sets/${this.ASSET_SET}/bg/${info.file}`;
        }
    for (const cls of Object.keys(this.ULT)) {
      const img = new Image();
      img.onload = () => { this.ultImgs[cls] = img; console.log('大招图已接入:', cls); };
      img.onerror = () => { /* 无素材 → 回退立绘卡版切屏 */ };
      img.src = `${this._urls('ult', cls)[0]}`;
    }
    // 模式人物图：三模式×（立绘+攻击图）硬路径直载，缺图静默（选人面板/灭杀切屏自动回退）
    // 攻击图额外烘一份 44×58 场上单位版（含 _white 白剪影，受击闪白用）——场上主角直接是设计好的攻击形象
    for (const k of ['normal', 'whale', 'lever'])
      for (const suf of ['', '_atk', '_land', '_kowtow', '_kowtowUp']) {
        const img = new Image();
        img.onload = () => {
          this.modeArt[k + suf] = img;
          if (suf === '_atk') this._bakeModeUnit(k, img);
          console.log('模式人物图已接入:', k + suf);
        };
        img.onerror = () => { /* 缺图 → 选人面板/场上/灭杀切屏回退旧链 */ };
        img.src = `assets/modes/${k}${suf}.png`;   // webp 480×640：六张共约250KB，公网/手机秒到（原768 PNG共4.5MB曾把手机端拖成豆丁兜底）
      }
    // 阵亡白色阿飘立绘（2026-12-09 用户拍「阵亡后变成白色阿飘那种形象」）：四套谢幕过场通用
    {
      const img = new Image();
      img.onload = () => { this.modeArt.ghost = img; console.log('模式人物图已接入: ghost'); };
      img.onerror = () => { /* 缺图 → 谢幕回退模式立绘 */ };
      img.src = `assets/modes/ghost.png`;
    }
    // 转职全系形象（2026-12-09 用户拍「转职都应该更换形象，让人明显感觉到变化和成就感」）：一转(符修/鬼仙)+二转六流派，场上主角+切屏+转职卡预览同步换装
    for (const b of ['fu', 'gui', 'longhu', 'tianshi', 'beiming', 'jiangshi', 'zhiren', 'yanggui']) {
      const k = 'normal_' + b;
      const img = new Image();
      img.onload = () => { this.modeArt[k] = img; this._bakeModeUnit(k, img); console.log('模式人物图已接入:', k); };
      img.onerror = () => { /* 缺图 → 场上回退一转或初始攻击图 */ };
      img.src = `assets/modes/${k}.png`;
    }
    // 必杀切屏仙人立绘（2026-12-10 用户令「仙人抚我顶，结发授长生」）：缺图回 room._xianCard 代码手绘兜底
    {
      const img = new Image();
      img.onload = () => { this.modeArt.xian = img; console.log('模式人物图已接入: xian'); };
      img.onerror = () => { /* 缺图 → 必杀切屏回代码手绘仙人 */ };
      img.src = `assets/modes/xian.png`;
    }
    // 预载书法字体（canvas 绘制前必须已加载）
    if (document.fonts && document.fonts.load) {
      document.fonts.load('36px "LXGW WenKai"');
      document.fonts.load('bold 30px "LXGW WenKai"');
      document.fonts.load('36px "MaShanZheng"');
      document.fonts.load('15px "ZhiMangXing"');
    }
  },

  // 攻击图烘 44×58 场上单位版：8 倍超采样位图 + 白剪影（drawSprite 受击闪白依赖 _white），逻辑尺寸不变
  _bakeModeUnit(key, img) {
    if (typeof Pixel !== 'undefined' && Pixel.bakeArt) {
      this.modeUnit[key] = Pixel.bakeArt(44, 58, (c) => {
        c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
        c.drawImage(img, 0, 0, 44, 58);
      });
      return;
    }
    const cv = document.createElement('canvas'); cv.width = 44; cv.height = 58;
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = true;
    g.drawImage(img, 0, 0, 44, 58);
    const wc = document.createElement('canvas'); wc.width = 44; wc.height = 58;
    const wg = wc.getContext('2d');
    wg.drawImage(img, 0, 0, 44, 58);
    wg.globalCompositeOperation = 'source-in';
    wg.fillStyle = '#fff'; wg.fillRect(0, 0, 44, 58);
    cv._white = wc;
    this.modeUnit[key] = cv;
  },

  // 套件目录优先 → 旧路径回退
  _urls(kind, name) {
    const urls = [];
    if (this.ASSET_SET) urls.push(`assets/sets/${this.ASSET_SET}/${kind}/${name}.png`);
    urls.push(`assets/${kind}/${name}.png`);
    return urls;
  },

  _load(kind, name, lw, lh) {
    const urls = this._urls(kind, name);
    const img = new Image();
    let i = 0;
    img.onload = () => {
      try {
        const cv = this._normalize(img, lw, lh);
        if (kind === 'sprites') Pixel.sprites[name] = cv;
        else Pixel.portraits[name] = cv;
        console.log('AI素材已接入:', kind + '/' + name);
      } catch (e) {
        console.warn('素材接入失败，回退矢量:', name, e.message);
      }
    };
    img.onerror = () => {
      i += 1;
      if (i < urls.length) img.src = `${urls[i]}`;
      /* 全部缺 → 保持矢量 */
    };
    img.src = `${urls[0]}`;
  },

  // 裁透明边 → 等比缩进逻辑框 → 底部居中锚点 → 高清画布（逻辑尺寸覆盖保持旧缩放数学）
  _normalize(img, lw, lh) {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    if (!iw || !ih) throw new Error('empty image');
    let sx = 0, sy = 0, sw = iw, sh = ih;
    try {
      const m = document.createElement('canvas');
      m.width = iw; m.height = ih;
      const mc = m.getContext('2d');
      mc.drawImage(img, 0, 0);
      const d = mc.getImageData(0, 0, iw, ih).data;
      let minX = iw, minY = ih, maxX = -1, maxY = -1;
      for (let y = 0; y < ih; y++)
        for (let x = 0; x < iw; x++)
          if (d[(y * iw + x) * 4 + 3] > 16) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
      if (maxX > minX && maxY > minY) { sx = minX; sy = minY; sw = maxX - minX + 1; sh = maxY - minY + 1; }
    } catch (e) { /* file:// 污染：跳过裁剪 */ }

    const RES = 8;
    const scale = Math.min(lw / sw, lh / sh);
    const dw = Math.max(1, Math.round(sw * scale)), dh = Math.max(1, Math.round(sh * scale));
    const cv = document.createElement('canvas');
    cv.width = lw * RES; cv.height = lh * RES;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(img, sx, sy, sw, sh, (lw - dw) / 2 * RES, (lh - dh) * RES, dw * RES, dh * RES);
    // 受击闪白剪影（drawSprite 的 flash 依赖 _white）
    const wt = document.createElement('canvas');
    wt.width = cv.width; wt.height = cv.height;
    const wc = wt.getContext('2d');
    wc.drawImage(cv, 0, 0);
    wc.globalCompositeOperation = 'source-in';
    wc.fillStyle = '#fff'; wc.fillRect(0, 0, wt.width, wt.height);
    return Pixel.wrapSprite(cv, wt, lw, lh);   // 精灵壳：原生画布不吃属性伪装，真机按真位图画会大 8 倍占满屏（2026-12-07）
  },
};

;
// ----- js/view/moblook.js -----
// ============================================================
// 妖物外观层（占位方案）：按关换色 + 微增肥 + 阶段光效
// ——正式素材（每关变体立绘/变形精灵）出库后整文件替换：
//    MobLook.sprite(base, stage) 改成查表返回对应阶段贴图即可，room.js 不用动
// ============================================================
const MobLook = {
  // 关2~10 阶段色（关1=原始形象不染色）：青绿→青→蓝→紫→金→橙→赤→猩红→绯红，压迫感逐关递进
  TINT: [null, '#2fbf6b', '#22b09e', '#3d7bfb', '#9a55ea', '#e8a33d', '#ff7a3d', '#f4522f', '#d9283c', '#ff2f5e'],
  tint(stage) { return this.TINT[Math.max(0, stage - 1)] || null; },

  // 变形占位：每关体型 +2%，封顶 1.18（高关妖物肉眼可见大一圈）
  grow(stage) { return Math.min(1.18, 1 + 0.02 * (stage - 1)); },

  _seq: 0, _cache: {},

  // 原始精灵按关染色（source-atop 只染精灵像素，不吃背景）；缓存避免每帧建画布
  sprite(base, stage) {
    if (!base || stage <= 1) return base;
    if (!base._mlKey) base._mlKey = 'k' + (++this._seq);
    const key = base._mlKey + '|' + stage;
    let cv = this._cache[key];
    if (cv) return cv;
    const bm = base._bm || base;                   // 精灵壳→真位图（2026-12-07 真机根修：壳上 width/height 是逻辑值，真尺寸以位图为准）
    const rw = bm.width, rh = bm.height;           // 2026-12-03 修：原先拿逻辑值 24×24 当画布尺寸=染色时先压瘪8倍，关2起每只妖糊一档（用户抓到「妖怪像素变模糊」）
    cv = document.createElement('canvas');
    cv.width = rw; cv.height = rh;
    const c = cv.getContext('2d');
    c.drawImage(bm, 0, 0, rw, rh);
    c.globalCompositeOperation = 'source-atop';
    c.globalAlpha = 0.34;
    c.fillStyle = this.tint(stage);
    c.fillRect(0, 0, rw, rh);
    this._cache[key] = Pixel.wrapSprite(cv, base._white, base.width, base.height);   // 染色品也包壳：原生画布不吃属性伪装（真机会按真位图画成 8 倍占满屏）
    return this._cache[key];
  },

  _rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  },

  // 特效占位：关4起脚下阶段色光圈；关8起两只环绕妖火
  aura(ctx, x, y, scale, stage) {
    if (stage < 4) return;
    const col = this.tint(stage);
    const r = 15 * scale + Math.sin(performance.now() / 200) * 2;
    const g = ctx.createRadialGradient(x, y - 3, 2, x, y - 3, r);
    g.addColorStop(0, this._rgba(col, 0.22));
    g.addColorStop(1, this._rgba(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y - 3, r, 0, Math.PI * 2); ctx.fill();
    if (stage >= 8) {
      const t = performance.now() / 300;
      ctx.fillStyle = this._rgba(col, 0.8);
      for (let i = 0; i < 2; i++) {
        const a = t + i * Math.PI;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 13 * scale, y - 9 + Math.sin(a) * 4, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },

  // 变种标识（用户定 2026-11-27）：异色皮怪脚下淡黑雾环+头顶灰字，第1关就有——
  // 只标品种不带状态语义（红雾/光圈/橙圈继续专属于词缀/精英/狂暴，两套语言不打架）；皮 id 以 _d 结尾即变种
  variantRing(ctx, x, y, scale) {
    const r = 13 * scale + Math.sin(performance.now() / 260) * 1.5;
    const g = ctx.createRadialGradient(x, y - 2, 1, x, y - 2, r);
    g.addColorStop(0, 'rgba(10,12,22,0.30)');
    g.addColorStop(1, 'rgba(10,12,22,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y - 2, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,12,22,0.30)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(x, y - 2, r * 0.7, r * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
  },
};

;
// ----- js/core/save.js -----
// ============================================================
// 无存档模式（v8.1）：一局一清，不读不写 localStorage——例外是几本单独 key 落盘的账（解锁/斩妖录/教学提示，见下）
// 跨局功德一本账（2026-12-01 用户拍：香火退役）：局末折算+挂机累积都进 data.merit，
//   命格重抽（关6起每局一次·100）曾是唯一消费口——2026-12-10 黑市（主菜单「黑色星期市」）开张后功德起落盘
//   （zyz_merit，做法同解锁账）：攒的钱刷新就没，攒钱党等黑市开张等于白攒
// 永久解锁（2026-12-02 用户令「命格解锁是永久」）：白绿蓝开局全有；紫/金/红打过关底妖王逐档解锁
//   （第3关妖王=紫 / 第6关妖王=金 / 末关通关=红）。这本账单独落 localStorage（同收手宝物 zyz_carry 的做法），
//   是「每把都是新的」之外唯一跨刷新的进度；花功德解锁的参悟屏同日退役
// 斩妖录（2026-12-05）：已录的妖王同样跨刷新留着（zyz_codex），做法同解锁账——图鉴是给回头的人翻的，刷新就没等于白录
// ============================================================
const Save = {
  data: null,
  UNLOCK_KEY: 'zyz_unlocks',                     // 永久解锁账：{ boss: 已解锁到第几档（0/3/4/5）, fresh: 刚解锁、下一局开局必出一张的档位, freshId: 那一档里掷定的那张命格（下一局必出它，过关面板报的也是它）, freshTalent: 同一档里掷定的一张心法（下一局头一次心法三选一必出它；2026-12-02 用户「解锁都提示」；2026-12-10 起作镜像展示用，兑现队列见 freshQ）, freshQ: 掷定心法兑现队列（2026-12-10 拍板⑪：同局连破两档逐手逐张兑现，不再互相覆盖；draw3 先吃队列、空了退回 freshTalent 旧字段兼容旧档）, lastRed: 上一次红档掷定的心法 id（2026-12-10 拍板红轮换：下次红掷排除它，旧档无字段=不排除）, fuFirstHandDone: 存档首局豁免已用（2026-12-10 拍板：0=下一局首手保留本命硬保底一次，用完置 1） }
  CODEX_KEY: 'zyz_codex',                        // 斩妖录账：已录妖王的 id 列表（2026-12-05 用户令「其他直接修」：原先只记在内存里、刷新即清；做法同解锁账，单独一个 key）
  TUT_KEY: 'zyz_tutorial',                       // 教学关账：练过一遍（或跳过）就不再问（2026-12-08 用户拍「第一关询问是否进入教学关卡…有跳过」）
  TIPS_KEY: 'zyz_tips',                          // 教学提示账：已读过的提示原文（2026-12-07 用户拍「修复」教学每局重弹——教一遍就够，回头客不唠叨；奇石那条特殊：摸到头一颗奇石才记账，见 room.js STONE_TIP）
  MERIT_KEY: 'zyz_merit',                        // 跨局功德账（2026-12-10 黑市开张起落盘，做法同解锁账）
  BM_KEY: 'zyz_blackmarket',                     // 黑市已买未吃的货：{ incense/mp/reroll/guard/lamp: 件数 }，launchRun 开局一次性吃掉并清账（2026-12-10 用户拍「黑色星期市」）

  fresh() {
    return {
      ver: 3, merit: this.loadMerit(), bm: this.loadBM(), bestLayer: 0, sfx: true,
      codex: this.loadCodex(), metVariants: [],     // 斩妖录跨刷新留着；已弹过首见弹窗的变种仍是会话级（刷新后会再教）
      tipsSeen: this.loadTips(),                    // 教学提示账同样跨刷新（做法同解锁/斩妖录账）
      unlocks: this.loadUnlocks(),
      _lossStreak: 0,                            // 跨局连败计数（连败垂怜用；收手/通关清零）
      midrun: null,                              // 局内快照（仅内存：首死重打用；刷新/关页即丢——2026-11-25 用户定「每把都是新的」，跨局只认收手宝物）
    };
  },

  load() {
    this.data = this.fresh();                        // 无存档：每次进来都是干净的一局
    return true;
  },

  addMerit(n) { this.data.merit = Math.max(0, this.data.merit + n); this.saveMerit(); },   // 跨局功德入账（局末折算/挂机累积共用；2026-12-10 起随改随落盘）
  spendMerit(n) {                                     // 跨局功德消费（命格重抽/黑市）：不够返回 false 不扣
    if (this.data.merit < n) return false;
    this.data.merit -= n;
    this.saveMerit();
    return true;
  },

  // ---- 功德落盘 + 黑市账（2026-12-10 用户拍「黑色星期市」）：做法同解锁账，try/catch 隐身模式写不进就算了 ----
  loadMerit() {
    let v = 0;
    try { v = +localStorage.getItem(this.MERIT_KEY) || 0; } catch (e) { }
    return v > 0 ? Math.floor(v) : 0;
  },
  saveMerit() { try { localStorage.setItem(this.MERIT_KEY, String(Math.max(0, this.data.merit || 0))); } catch (e) { } },
  loadBM() {
    let o;
    try { o = JSON.parse(localStorage.getItem(this.BM_KEY) || 'null'); } catch (e) { o = null; }
    return o && typeof o === 'object' ? o : {};
  },
  saveBM() { try { localStorage.setItem(this.BM_KEY, JSON.stringify(this.data.bm || {})); } catch (e) { } },
  addBM(id, n) { const bm = this.data.bm || (this.data.bm = {}); bm[id] = (bm[id] || 0) + n; this.saveBM(); },
  bmCount(id) { return (this.data.bm && this.data.bm[id]) || 0; },
  takeBM() {                                          // 开局吃货：整袋带走并清账（没吃进的货=这局没这福分，如行囊满塞不进的香烛）
    const bm = this.data.bm || {};
    this.data.bm = {};
    this.saveBM();
    return bm;
  },

  flush() {
    // 无存档模式：元数据不落盘，midrun 也不出内存（「继续上局」已退役，2026-11-25 每把都是新的）
  },

  reset() {
    try { localStorage.removeItem(CONFIG.SAVE_KEY); localStorage.removeItem('pixel-arpg-save-v1'); } catch (e) { }
    this.data = this.fresh();
    this.flush();
  },

  recordLayer(layer) { if (layer > this.data.bestLayer) { this.data.bestLayer = layer; this.flush(); } },

  // ---- 永久解锁：命格与天赋同一把尺（品阶 0~5；七彩 6 不设门，靠模式限定）----
  loadUnlocks() {
    const u = { boss: 0, fresh: 0, freshId: 0, freshTalent: 0, freshQ: [], lastRed: 0, fuFirstHandDone: 0 };
    try { Object.assign(u, JSON.parse(localStorage.getItem(this.UNLOCK_KEY) || 'null') || {}); } catch (e) { }
    if (!(u.boss >= 0)) u.boss = 0;                  // 账本被手改坏也不至于把池子锁死
    if (!(u.fresh >= 0)) u.fresh = 0;
    const hasO = typeof Origins !== 'undefined' && Origins.byId(u.freshId), hasT = typeof Talents !== 'undefined' && Talents.byId(u.freshTalent);
    if (!hasO) u.freshId = 0;                        // 旧账没有这一项/卡被删了：退回该档随机（openDraft 兜底）
    if (!hasT) u.freshTalent = 0;
    if (!Array.isArray(u.freshQ)) u.freshQ = [];     // 旧档无字段=空队列（draw3 退回 freshTalent 旧单值字段）
    u.freshQ = u.freshQ.filter(id => typeof Talents !== 'undefined' && Talents.byId(id));   // 坏编号兜底同心法单值
    if (!(u.lastRed >= 0)) u.lastRed = 0;            // 旧档无字段=红掷不排除（现状 50/50）
    if (!u.fuFirstHandDone) u.fuFirstHandDone = 0;   // 旧档无字段=存档首局豁免自动生效一次（合理）
    return u;
  },
  saveUnlocks() {
    const u = this.data.unlocks;
    try { localStorage.setItem(this.UNLOCK_KEY, JSON.stringify({ boss: u.boss, fresh: u.fresh, freshId: u.freshId, freshTalent: u.freshTalent, freshQ: u.freshQ || [], lastRed: u.lastRed || 0, fuFirstHandDone: u.fuFirstHandDone || 0 })); } catch (e) { /* 隐身模式等写不进就算了 */ }
  },
  // ---- 斩妖录：同解锁账的做法；读回来只认图鉴里还存在的条目（妖王被删被改的不带回） ----
  loadCodex() {
    let arr;
    try { arr = JSON.parse(localStorage.getItem(this.CODEX_KEY) || '[]'); } catch (e) { arr = null; }
    if (!Array.isArray(arr)) arr = [];
    return arr.filter(id => typeof Codex !== 'undefined' && Codex.byId(id));
  },
  saveCodex() {
    try { localStorage.setItem(this.CODEX_KEY, JSON.stringify(this.data.codex)); } catch (e) { /* 隐身模式等写不进就算了 */ }
  },
  // ---- 教学提示账：同解锁/斩妖录账的做法；按提示原文记账（文案改了旧账自然失配，新句会再教一遍，正合适） ----
  loadTips() {
    let arr;
    try { arr = JSON.parse(localStorage.getItem(this.TIPS_KEY) || '[]'); } catch (e) { arr = null; }
    if (!Array.isArray(arr)) arr = [];
    return arr.filter(s => typeof s === 'string');
  },
  tipSeen(t) { return (this.data.tipsSeen || []).includes(t); },
  markTip(t) {
    const arr = this.data.tipsSeen || (this.data.tipsSeen = []);
    if (!arr.includes(t)) { arr.push(t); try { localStorage.setItem(this.TIPS_KEY, JSON.stringify(arr)); } catch (e) { /* 隐身模式等写不进就算了 */ } }
  },
  tutorialSeen() { try { return localStorage.getItem(this.TUT_KEY) === '1'; } catch (e) { return false; } },
  markTutorial() { try { localStorage.setItem(this.TUT_KEY, '1'); } catch (e) { /* 写不进就算了，下局再问 */ } },
  tierOpen(tier) { return tier <= 2 || tier === 6 || tier <= (this.data.unlocks.boss || 0); },
  // 这一层打下来解锁哪一档：关底位次查该难度的 bossAt（第1位=紫 第2位=金），末关妖王=通关=红；不是关底返回 0
  unlockTierAt(layer, run) {
    const D = CONFIG.diffOf(run);
    if (layer >= D.layers) return 5;
    const i = (D.bossAt || []).indexOf(layer);
    return i >= 0 ? Math.min(4, 3 + i) : 0;
  },
  // 下一档还差哪个妖王（纯提示用，2026-12-19 阿澈第1轮）：紫=第一个关底位、金=第二个关底位、红=终关，口径同 unlockTierAt；返回 [层位, 档位]，全开完返回 null
  nextBossTier(run) {
    const D = CONFIG.diffOf(run), ba = D.bossAt || [], cur = this.data.unlocks.boss || 0;
    return [[ba[0], 3], [ba[1], 4], [D.layers, 5]].filter(s => s[0]).find(s => s[1] > cur) || null;
  },
  // 打过关底妖王时记一笔（试炼局不记，调用方把关）；返回这次新解锁的档位，没新增返回 0
  recordBoss(layer, run) {
    const tier = this.unlockTierAt(layer, run);
    if (!tier || tier <= (this.data.unlocks.boss || 0)) return 0;
    this.data.unlocks.boss = tier;
    this.data.unlocks.fresh = tier;                  // 刚解锁的这一档：下一局开局三选一必出一张（解锁了得让人看见）
    // 这一档里当场掷定一张（2026-12-02 用户令「打印出随机解锁的新命格和效果」）：过关面板报名字和效果，下一局必出的就是这同一张——说到做到
    // 模式限定的卡（鸿运当头=DU狗专属）不掷：平民下一局出不了；寿命上限不够扣的卡由 openDraft 兜底换同档随机
    const bag = (typeof Origins !== 'undefined' ? Origins.DATA : []).filter(o => o.tier === tier && !o.modes);
    this.data.unlocks.freshId = bag.length ? U.pick(bag).id : 0;
    // 心法同样掷定一张（2026-12-02 用户「解锁都提示」）：过关面板报名字+效果，下一局头一次心法三选一必出它。
    // 垃圾卡、转职系（下一局转不转职没保证）、模式限定卡不掷。
    // 2026-12-10 拍板⑬红轮换：红档（tier5）掷定排除上一次红掷中那张（lastRed 记账；旧档无字段=不排除，现状 50/50）——50/50 换序，曝光零变化。
    // 2026-12-10 拍板⑪双解锁排队：掷定 push 进 freshQ 队列逐手兑现（同局连破两档不再覆盖先掷定的）；freshTalent 旧字段保留最新一张给结算屏/过关面板报名字，draw3 消费优先走队列
    const tbag = (typeof Talents !== 'undefined' ? Talents.DATA : []).filter(t => t.tier === tier && !t.junk && !t.branch && !t.modes && (!t.cls || t.cls === 'taoist'));
    let redBag = tbag;
    if (tier === 5 && this.data.unlocks.lastRed) redBag = tbag.filter(t => t.id !== this.data.unlocks.lastRed);   // 红轮换：上一次红掷那张这次不出
    const pickT = redBag.length ? U.pick(redBag) : (tbag.length ? U.pick(tbag) : null);   // 排除后空袋兜底回全袋（理论到不了：红池两张）
    if (pickT) {
      this.data.unlocks.freshTalent = pickT.id;
      (this.data.unlocks.freshQ || (this.data.unlocks.freshQ = [])).push(pickT.id);
      if (tier === 5) this.data.unlocks.lastRed = pickT.id;
    } else this.data.unlocks.freshTalent = 0;
    this.saveUnlocks();
    return tier;
  },
};

;
// ----- js/content/origins.js -----
// ============================================================
// 开局命格：每次开 run 抽三选一（六档品阶加权），整局生效
// 凡命(白)/灵命(绿)/玄命(蓝)/异命(紫)/仙命(金)/禁忌命(红)
// 白绿蓝开局全有；紫/金/红打过关底妖王逐档解锁，解锁是永久的（2026-12-02 用户令，参悟屏退役；见 Save.tierOpen）
// 2026-12-02 用户拍「命格按建议改」：紫金红从多到少——紫 4→21 / 金 26→14 / 红 15→10（金降紫 17 条、红降金 5 条；名单见 2026-12-02 汇报）。心法那边的「余烬」没动（用户只说了命格）
// 效果出口供 Talents / Events / Rogue 组合
// ============================================================
const Origins = {
  TIERS: ['', '', '', '', '', '', '神曲'],   // 阶名退役（2026-12-18 用户拍「只保留七彩神曲，其他阶名都不要了，直接看颜色」）：空档卡顶不画字，认档全走卡框颜色；数组占位必须留着（卡顶绘制/蜕变横幅按档位取字，神曲留档七彩）
  TIER_COLOR: ['#e6eaf4', '#7de89a', '#6ab4f0', '#c8a2ff', '#ffd166', '#ff6b81', '#ffffff'],   // 七彩命静态兜底白——实际卡面/光焰走霓虹流光（色相随时间转圈）
  SHIGU_DPS: [2, 4, 8, 14, 24],                     // 蚀骨蛊五阶：每秒蚀毒伤害（对 thresholds 4/10/18/26）
  XJ_KILLS: [8, 6, 5, 4, 3],                        // 血晶五阶：每杀X只护盾+1层（波末清空，2026-11-30 用户拍）

  DATA: [
    // ---- 凡命（白）=融合饲料：卡下注释只画融合进度 X/6（2026-12-15 用户拍「顶多加个1/6的提示」选活进度；句子版「全程白阶心法-关6融合七彩命」被毙） ----
    { id: 'fuze',    name: '恭喜发财', tier: 0, desc: '开局功德 +80' },
    { id: 'jianbu',  name: '像风一样', tier: 0, desc: '移动速度 +8%' },
    { id: 'yaodao',  name: '你的背包', tier: 0, desc: '行囊扩至四格' },
    // ---- 灵命（绿） ----
    { id: 'xuewang', name: '身体健康', tier: 1, desc: '寿命上限 +1' },
    { id: 'jingli',  name: '面具', tier: 1, desc: '每层开始 +2 灵力' },
    // ---- 玄命（蓝） ----
    { id: 'tiegu',   name: '难念的经', tier: 2, desc: '每波开始，护盾+1层' },
    { id: 'jianzhong', name: '踏山河', tier: 2, desc: '技能冷却 -10%' },
    // ---- 异命（紫） ----
    { id: 'tiansha', name: '孤独患者', tier: 3, desc: '攻击 +12%，寿命上限 -1', capCut: 1 },
    { id: 'buzhui',  name: '年轮', tier: 3, desc: '每层开始回 15% 寿命' },
    { id: 'shilai',  name: '魔鬼邂逅', tier: 3, desc: '奇石自动飞向你' },   // 2026-12-15 用户拍「自动吸取奇石」：12-15 高手机器人报告「乱战里奇石基本捡不到、必杀开不出去」——紫命=节奏型，把必杀的供给从看运气变成稳定送到手（名字「石来运转」是词单，待用户过目）；12-15 压简 3行→1行
    // ---- 仙命（金） ----
    { id: 'jiushi',  name: '刀剑如梦', tier: 4, gmerit: true, desc: '每100功德，攻击+5%' },   // 2026-12-11 用户拍「攻击力等于功德」：换算口径+5%/百（已赚口径=CONFIG.meritEarned，邪修负底盘不挡路；三模式通用；花功德即掉攻，钱包即武力）；gmerit=功德成长标记→卡标「可成长」
    { id: 'shashen', name: '我没那种命', tier: 4, desc: '击杀回6条命' },
    { id: 'gongde',  name: '乱世巨星', tier: 3, desc: '击杀功德获取 +20%' },
    { id: 'xianlin', name: '借过一下', tier: 3, desc: '移速 +15%，技能冷却 -15%' },
    { id: 'hudie', name: '蝴蝶效应', tier: 4, desc: '杀一只，在场同类全灭' },   // 2026-12-16 用户亲出整张卡（名字+金色+机制）；2026-12-17 用户改口径「在场的所有同名怪全灭，不影响再次刷新出该类怪物」=绝迹机制退役，desc 同步去掉「本局绝迹」；连锁按同名家族算一家（皮底名，_d 变种皮同家；唤妖师帮手穿燕妖皮=燕妖家、感染同化体=infect 家——账本类≠玩家眼里同类的坑）；圈外只留妖王/守关妖（精英照触发照被扫；杀妖王守关浮字教一次）；连锁死算2只讨伐不结账（天雷收账口径+用户拍「讨伐数X2统计」）；雷劈不算亲手斩；BUTTERFLY_* 顶层常数
    { id: 'juebieshi', name: '诀别诗', tier: 4, modes: ['lever'], desc: '寿命锁定 1，多余寿命折算成攻击。' },   // 2026-12-17 用户亲拍机制+文案（原话「寿命锁定 1 ，多余寿命折算成攻击。」逐字收，只去了逗号前多余空格）；衰减阶梯5/3/2%挂顶层CONFIG.JUEBIESHI_RATES（sim真值探针定）；锁上限走 Talents.maxHp 包装（折算读 maxHpRaw-1：捡命涨攻、借据/丹固醇削上限也削攻，一个公式）；透支反噬「打死不收」与赌桌五件「永远留1心」守卫现成兜底=赌桌经济冻结是牌面代价；典当契押命在1心局变免费白送→摊牌滤除（room._contractList）
    // ---- 禁忌命（红） ----
    { id: 'tidie',   name: '向天再借五百年', tier: 5, desc: '每层免死，回 30% 寿命' },
    { id: 'duoshe',  name: '男儿当自强', tier: 5, desc: '攻击 +25%，寿命上限 -2', capCut: 2 },
    { id: 'nitian',  name: '沧海一声笑', tier: 5, desc: '寿命上限 +2，开局功德 +200' },
    { id: 'buhua',   name: '铁血丹心', tier: 4, desc: '受控时长减半，每中一次控回 1 灵力' },
    // ---- v9.1 反制/遭遇流批（命格管「你会遇到什么」，天赋管「遇到之后榨多少」） ----
    { id: 'shigu',   name: '蚀骨蛊', tier: 1, growth: true,
      names: ['蚀骨蛊', '蚀髓蛊', '蚀魂蛊', '万蛊图', '万蛊'],
      descs: ['命中附蚀毒：每秒掉血 2', '命中附蚀毒：每秒掉血 4', '命中附蚀毒：每秒掉血 8', '命中附蚀毒：每秒掉血 14', '命中附蚀毒：每秒掉血 24'],
      thresholds: [4, 10, 18, 26] },
    { id: 'weiya',   name: '剑魂', tier: 2, desc: '煞气压场：全场妖物移速 -10%' },
    { id: 'tianyan', name: '明年今日', tier: 0, desc: '每波清完，先知道下一波掉什么' },
    { id: 'caixing', name: '天外来物', tier: 0, desc: '补给和奇遇变多，无事变少' },
    { id: 'huofu',   name: '爱拼才会赢', tier: 2, desc: '遇上的事收益翻倍，但每波要多杀一只' },   // 2026-12-15 用户拍换：原「裙下之臣」字面撞微信审核低俗词库
    { id: 'pojun',   name: '枪火', tier: 3, desc: '无视一切减伤' },
    { id: 'cangbao', name: '炼金术', tier: 3, desc: '每口宝箱打开永远是双份' },
    { id: 'budexian', name: '凡人歌', tier: 5, desc: '波波有事发生，就是每件事都打对折' },
    { id: 'sangdan', name: '孤勇者', tier: 4, desc: '你被控的瞬间，控你的妖也被定身1秒' },
    // ---- 成长命格（绿起步，随波蜕变；越往后越慢：4/10/18/26 波四道坎，金→红最难破） ----
    { id: 'xuejingG', name: '血晶', tier: 1, growth: true,
      names: ['血晶', '血玉', '血珀', '血河图', '认真的血'],
      descs: ['每杀8只护盾+1层（波末清空）', '每杀6只护盾+1层（波末清空）', '每杀5只护盾+1层（波末清空）', '每杀4只护盾+1层（波末清空）', '每杀3只护盾+1层（波末清空）'],   // 旧「击杀回复N条命」=旧血量制残留+超模，2026-11-30 用户拍改护盾
      thresholds: [4, 10, 18, 26] },
    { id: 'potongG', name: '破铜', tier: 1, growth: true,
      names: ['破铜', '铜精', '铜魂', '金铁图', '金钟罩铁布衫'],
      descs: ['攻击 +3%', '攻击 +7%', '攻击 +12%', '攻击 +18%', '攻击 +28%'],
      thresholds: [4, 10, 18, 26] },
    { id: 'fuzhongG', name: '福种', tier: 1, growth: true,
      names: ['福种', '福苗', '福树', '福缘图', '十面埋福'],
      descs: ['功德获取 +5%', '功德获取 +12%', '功德获取 +20%', '功德获取 +30%', '功德获取 +45%'],
      thresholds: [4, 10, 18, 26] },
    { id: 'jiyingG', name: '疾影', tier: 1, growth: true,
      names: ['疾影', '疾风', '疾雷', '罡风图', '面对疾风吧'],
      descs: ['移动速度 +4%', '移动速度 +8%', '移动速度 +13%', '移动速度 +19%', '移动速度 +26%'],
      thresholds: [4, 10, 18, 26] },
    // ---- v9.4 规则命格批：禁忌管「你要付什么代价」，金命管「世界给你什么方便」——条条挂活钩，鸡肋与苛刻自便 ----
    { id: 'taozhai',    name: '命硬', tier: 5, desc: '每波有突变妖物 - 击杀功德+40%' },   // 2026-12-15 压简批：「词缀」=开发词玩家没见过，伞词用户拍「突变妖物」；「必有+逗号」会把 9 单位行画成 108px 超框、8 字直排又劈出孤儿字，松成「每波有」正好两行干净落框
    { id: 'xueqi',      name: '小人国', tier: 5, desc: '闪身步无敌翻倍，冷却+60%' },
    { id: 'yaoluan',    name: '神啊救救我吧', tier: 5, desc: '精英出没翻倍，终关妖王血 -20%' },
    { id: 'sancai',     name: '尸变', tier: 5, desc: '结算后继续闯关 - 功德减半，奇遇翻倍' },
    { id: 'kongshou',   name: '无人之境', tier: 4, desc: '不再掉补给，击杀功德 +1' },
    { id: 'tanpiao',    name: '弱水三千', tier: 4, desc: '行囊扩至六格；装满后再捡的道具折成功德，只 +5' },
    { id: 'guzhu',      name: '指纹', tier: 4, desc: '每波都能收手，但只有两件挑' },
    { id: 'ximing',     name: '罗生门', tier: 4, desc: '挨打后无敌减半，闪身步冷却-40%' },   // 12-17 用户拍「仙命·」前缀去掉（六张金命全抹，卡池一个格式）；2026-12-15 压简批：两句换序避开逗号跟英文块拼行   // 2026-12-15 压简批：原句第一行「闪身步冷却 -40%，」画出来约103px超卡框（用户实拍），两句换序避开逗号跟英文块拼行；只丢「时间」两字
    { id: 'huyufu',     name: '防不胜防', tier: 3, desc: '开局行囊自带一枚护身符' },
    { id: 'shunfeng',   name: '天下无双', tier: 3, desc: '每层第一波少杀 2 只，层末灵力 +1' },
    { id: 'shuangtiao', name: '大开眼界', tier: 4, desc: '收手挑宝变四选一' },
    { id: 'zhaocaijin', name: '无条件', tier: 4, desc: '补给功德翻倍，附带装备品质更高' },
    { id: 'jubao',      name: '好运来', tier: 3, desc: '奇遇功德翻倍' },
    { id: 'yaoxiang',   name: '阿司匹林', tier: 3, desc: '行囊里的回春丹多补 1 条命，金疮药效力 +50%' },
    { id: 'sanjia',     name: '阴天快乐', tier: 3, desc: '妖商心情好，买丹再送一件道具' },
    { id: 'jianduo',    name: '想自由', tier: 3, desc: '每件事处理完，功德 +5' },
    { id: 'touzhu',     name: '残酷月光', tier: 3, desc: '每层开始灵力 +3' },
    { id: 'xueer',      name: '悟性过人', tier: 4, desc: '升级三选一变四选一' },
    { id: 'shiyi',      name: '够钟', tier: 3, desc: '碰上无事，也补 8 功德' },
    { id: 'yingming',   name: '打回原形', tier: 3, desc: '挨打后无敌更久' },
    { id: 'qinggong',   name: '下山', tier: 3, desc: '闪身步滑得更远（+30%）' },
    { id: 'qianzhuang', name: '体面', tier: 3, desc: '见好就收多带10%' },
    { id: 'yaotanmi',   name: '说谎', tier: 3, desc: '怪谈更容易找上门' },
    { id: 'shuangdan',  name: '你瞒我瞒', tier: 3, desc: '开局多给一颗回春丹' },
    { id: 'wendang',    name: '人来人往', tier: 3, desc: '每层第一波不出精英' },
    { id: 'taotie',     name: '人非草木', tier: 3, desc: '服食任何道具，附带灵力 +1' },
    { id: 'chiyi',      name: '于心有愧', tier: 4, desc: '每波开头三秒，妖物减移速' },
    { id: 'shoulu',     name: '生命树', tier: 4, desc: '撑到终关，妖王奖励 +50%' },   // 2026-12-15 用户拍换：原「一丝不挂」字面撞微信审核低俗词库（歌名身份不救字面扫描）
    // ---- v9.6.1 金红档大规则批（2026-11-27 用户挑号 5/6/7/8 落地；1~4 号未选作废） ----
    { id: 'hongyun', name: '知足', tier: 5, desc: '猜赢拿两件 - 收手挑一件', modes: ['lever'] },
    { id: 'yiya',    name: '天后', tier: 5, desc: '反弹伤害' },
    { id: 'duoshi',  name: '小幸运', tier: 4, desc: '突变妖物死后，必掉一颗奇石' },   // 2026-12-15 压简批：「词缀」=开发词玩家没见过（场上飘字叫高速妖/高攻妖），伞词用户拍「突变妖物」；12-17 用户拍「仙命·」前缀去掉
    { id: 'duoyi',   name: '特别的人', tier: 4, desc: '每波清完，结算多一件宝物' },   // 12-17 用户拍「仙命·」前缀去掉
    // ---- 12-15 奇石/嗑药梗批（2026-12-15 用户逐条拍：「红豆」「每次放必杀掉1条命」「丹固醇」） ----
    { id: 'hongdou', name: '红豆', tier: 5, desc: '必杀只需一颗奇石 - 每次放必杀掉1条命' },   // 一颗红豆放必杀，代价=折寿1条（最后一条不收，照典当契先例）；开局掷的3~4作废、重掷也恒1（choose/_castWipe 两处收口）
    { id: 'dangchu', name: '小尖尖', tier: 5, gmerit: true, desc: '吃道具攻击永久+3%，嗑满5颗，寿命上限-1' },   // 行囊里吃进肚子的才数（被拒的透支锁丹不算）；+3%/颗挂 Origins.atkMult，扣上限挂 Talents.maxHp（DANGCHU_ATK/DANGCHU_BITE 顶层常数）；gmerit=吃丹成长→卡标「可成长」（豁免「只和功德」：吃丹=健美梗本体，用户逐字拍过的机制）；12-15 压简 4行→3行，数字机制一字不动
    { id: 'tianglei', name: '惊雷', tier: 5, gmerit: true, note: '每100功德，多一道雷', desc: '每波天降4道天雷 - 劈妖当场劈死，劈你掉1条命' },   // 2026-12-15 用户拍「天打雷劈+黑白骨架」：天雷不分敌我=红阶「你要付什么代价」；雷数跟已赚功德实时走（九世好人同款钱包张力，花功德雷变少）；吃实伤的妖闪黑白骨架豆丁（用户点名的卡通电击效果）；雷劈死的妖算配额不算斩妖=功德/经验/灵力/连杀全不结（THUNDER_* 顶层常数）；gmerit=功德成长→卡标「可成长」
    // ---- 七彩命（全游戏唯一，永不入抽卡池：纯白彩蛋融合专属——全程白阶心法+白命格熬到关6层首融合，2026-12-11 用户拍「普通人罢了·动态霓虹流光·可成长」）----
    { id: 'putongren', name: '天命最高', tier: 6, gmerit: true, desc: '每持有1张白阶心法，攻击+6%',   // 卡面实时数走 CONFIG.PUTONG_BASE/STAGE（融合弹窗按当前阶算），desc 只对齐基准值（2026-12-15 用户拍翻倍 3→6）
      modes: ['normal', 'whale'] },   // 邪修开局命格两红一金=天然融不出，彩蛋归散修/仙二代
  ],

  byId(id) { return this.DATA.find(o => o.id === id); },
  has(r, id) { return !!r && (r.origin === id || r.origin2 === id); },
  unlocked(o) { return Save.tierOpen(o.tier); },
  // 卡池深浅（纯提示，2026-12-19 阿澈第1轮：主留存钩子「打过关底妖王逐档解锁」第一小时够不到，也没人知道后面还有多少）：这个模式抽得到的卡里已解锁几张/共几张；七彩不算（永不入池）
  poolCount(mode) {
    const all = this.DATA.filter(o => o.tier < 6 && (!o.modes || o.modes.includes(mode)));
    return { have: all.filter(o => this.unlocked(o)).length, all: all.length };
  },
  // 三类标（2026-12-15 用户拍「命格：可融合，可成长，或者即战力这样的区分提示」）：一词一类，原样上卡
  cat(o) {
    if (o.growth || o.gmerit) return '可成长';   // 五绿波数蜕变 + 功德/吃丹成长（九世/天雷/丹固醇/七彩）
    if (o.tier === 0) return '可融合';           // 白命格=七彩饲料（普通人罢了纯白融合线）
    return '即战力';                             // 选定立刻生效，恒定不成长
  },
  // 白卡融合进度（2026-12-15 用户拍「顶多加个1/6的提示」选活进度）：当前第几关/6，进关涨一格，关6层首融出七彩
  fuseHint(r) { return '融合 ' + Math.min(6, Math.max(1, (r && r.layer) || 1)) + '/6'; },

  // 成长命格：当前阶段（0=绿 … 4=红），由已过波数对阈值数出来
  gstage(r, id) {
    const o = this.byId(id);
    if (!o || !o.growth) return 0;
    let s = 0;
    for (const t of o.thresholds) if (r && r.wave >= t) s++;
    return s;
  },
  // 抽卡/展示用视图：成长命格返回当前阶段的 name/tier/desc
  view(o, r) {
    if (!o.growth) return o;
    const s = this.gstage(r, o.id);
    return { name: o.names[s], tier: 1 + s, desc: o.descs[s], growth: true, stage: s };
  },

  // ---- 修饰出口（Talents / room 各钩子从这里取；无命格时全是零影响） ----
  atkMult(r)    {
    let m = this.has(r, 'potongG') ? [1.03, 1.07, 1.12, 1.18, 1.28][this.gstage(r, 'potongG')]
      : this.has(r, 'tiansha') ? 1.12 : this.has(r, 'duoshe') ? 1.25 : 1;
    if (this.has(r, 'jiushi')) m *= 1 + Math.max(0, CONFIG.meritEarned(r)) / 100 * CONFIG.JIUSHI_RATE;   // 九世好人（2026-12-11 用户拍）：攻击随已赚功德涨（实时跟钱包走：赚功德涨攻、花功德掉攻）
    if (this.has(r, 'dangchu')) m *= 1 + (r._dangchu || 0) * CONFIG.DANGCHU_ATK;   // 丹固醇（2026-12-15 用户拍健美梗）：嗑下的每一颗都长在身上
    if (this.has(r, 'juebieshi')) m *= 1 + CONFIG.juebieshiRate(r.layer) * Math.max(0, Talents.maxHpRaw(r) - 1);   // 诀别诗：折算读实时「上限-1」——强体/金刚/命硬捡了涨攻，借据/丹固醇副作用削上限也削攻（九世/丹固醇同款乘法链旁挂；阶梯率随关走=「诗越念越淡」）
    if (this.has(r, 'putongren')) {                // 七彩·普通人罢了（2026-12-11 用户拍彩蛋）：白即是力——每张白阶心法攻击+（3%+成长阶1%），白卡越多越强
      let wn = 0;
      for (const id in (r.talents || {})) { const t = Talents.byId(+id); if (t && t.tier === 0) wn += 1; }
      m *= 1 + wn * (CONFIG.PUTONG_BASE + this.pstage(r) * CONFIG.PUTONG_STAGE) / 100;
    }
    return m;
  },
  pstage(r) {                                        // 普通人罢了成长阶（0~4）：随波数过坎（4/10/18/26，同命格成长管线）
    let s = 0;
    for (const t of CONFIG.PUTONG_GROWTH) if (r && r.wave >= t) s++;
    return s;
  },
  cutMult(r)    { return 1; },   // 受伤加减成退役（1心制下乘区恒空，2026-11-27 词条整批转护盾）；占位防旧引用
  speedMult(r)  {
    if (this.has(r, 'jiyingG')) return [1.04, 1.08, 1.13, 1.19, 1.26][this.gstage(r, 'jiyingG')];
    return this.has(r, 'jianbu') ? 1.08 : this.has(r, 'xianlin') ? 1.15 : 1;
  },
  hpFlat(r)     { let n = 0; if (this.has(r, 'xuewang')) n += 1; if (this.has(r, 'nitian')) n += 2; if (this.has(r, 'tiansha')) n -= 1; if (this.has(r, 'duoshe')) n -= 2; return n; },   // 天煞-1/夺舍-2（1心制下受伤+%是空代价，2026-11-27改真代价）
  vamp(r)       {
    return this.has(r, 'shashen') ? 6 : 0;
  },
  layerShenli(r){ return (this.has(r, 'jingli') ? 2 : 0) + (this.has(r, 'touzhu') ? 3 : 0); },
  cdMult(r)     { return this.has(r, 'jianzhong') ? 0.9 : this.has(r, 'xianlin') ? 0.85 : 1; },
  gainMult(r)   {
    let g = 1;
    if (this.has(r, 'fuzhongG')) g *= [1.05, 1.12, 1.2, 1.3, 1.45][this.gstage(r, 'fuzhongG')];
    if (this.has(r, 'gongde')) g *= 1.2;
    if (this.has(r, 'taozhai')) g *= 1.4;                    // 讨债：词缀必带的辛苦钱
    return g;
  },
  bagCap(r)     { return this.has(r, 'tanpiao') ? 6 : this.has(r, 'yaodao') ? 4 : 3; },
  thunderCount(r) { return CONFIG.THUNDER_BASE + Math.min(CONFIG.THUNDER_CAP, Math.floor(Math.max(0, CONFIG.meritEarned(r)) / CONFIG.THUNDER_PER_MERIT)); },   // 天打雷劈：每波雷数（已赚口径实时跟钱包=九世好人同款；赚功德雷变多、花功德雷变少）

  // 层开始钩子（不堕轮回回血），由 Rogue._enterLayer 调
  onLayerStart(r) {
    if (this.has(r, 'buzhui')) {
      const mh = Talents.maxHp(r);
      r.hp = Math.min(mh, r.hp + Math.round(mh * 0.15));
    }
  },

  // 三选一：按品阶加权无放回抽 3（紫/金/红打过对应关底妖王才入池；开局无重抽，重玩唯一途径见过层弹窗）
  // 难度起手分化：氪佬三金起手 / 读狗两红一金起手（难度自带的不看参悟解锁）；平民纯随机
  draw3(r) {
    const W = CONFIG.ROGUE.DRAFT_TIER_W;
    const mode = r && r.mode;
    const okM = o => !o.modes || o.modes.includes(mode);   // 模式限定命格（鸿运当头=读狗专属）：不匹配的不进池（天赋侧命硬 L183 同款规矩）
    const mh = r ? Talents.maxHp(r) : 99;                  // 当前寿命上限：上限不够扣的卡不上桌（用户拍A 2026-11-27：平民1命时天煞/夺舍的扣上限被max(1)兜底=空代价白送）
    const okCap = o => !o.capCut || mh > o.capCut;
    if (mode === 'whale' || mode === 'lever') {
      const tier = mode === 'whale' ? 4 : 5;
      const picks = this.DATA.filter(o => o.tier === tier && okM(o) && okCap(o)).sort(() => Math.random() - 0.5).slice(0, mode === 'lever' ? 2 : 3);
      if (mode === 'lever') {                        // 读狗：红池就3张，三红=局局同款——两红保底+一金凑变化（红池扩容后再回三红）
        const golds = this.DATA.filter(o => o.tier === 4 && okM(o) && okCap(o)).sort(() => Math.random() - 0.5);
        if (golds.length) picks.push(golds[0]);
      }
      for (let i = picks.length; i < 3; i++) {       // 池子不足时往高档补位（防御性）
        const rest = this.DATA.filter(o => !picks.includes(o) && okM(o) && okCap(o)).sort((a, b) => b.tier - a.tier);
        if (!rest.length) break;
        picks.push(rest[0]);
      }
      return picks;
    }
    const bag = this.DATA.filter(o => o.tier < 6 && this.unlocked(o) && okM(o) && okCap(o));   // tier6 七彩永不入池（普通人罢了=纯白融合专属）
    const picks = [];
    const rest = bag.filter(o => !picks.includes(o));
    while (picks.length < 3 && rest.length) {
      const ws = rest.map(o => W[o.tier]);
      let t = Math.random() * ws.reduce((a, b) => a + b, 0), idx = 0;
      for (let i = 0; i < rest.length; i++) { t -= ws[i]; if (t <= 0) { idx = i; break; } }
      picks.push(rest.splice(idx, 1)[0]);
    }
    // 连败垂怜：跨局连败≥2，三选一保底一张灵命以上（天命照拂，断死亡螺旋）
    if ((Save.data._lossStreak || 0) >= 2 && picks.length && !picks.some(o => o.tier >= 1)) {
      const better = rest.filter(o => o.tier >= 1);
      if (better.length) picks[picks.length - 1] = U.pick(better);
    }
    return picks;
  },

  // 选定命格（立时生效的部分在此结算）
  choose(r, id) {
    r.origin = id;
    r._pureWhite = this.byId(id).tier === 0;     // 纯白彩蛋口径（2026-12-11）：开局命格白=纯白在册；重抽命格走这里自动重算
    if (id === 'fuze') r.merit += 80;
    if (id === 'nitian') r.merit += 200;
    if (id === 'hongdou') r.stoneNeed = 1;       // 红豆：开局掷的3~4作废，必杀只需一颗（重掷口径在 room._castWipe 同步）
    r.hp = Talents.maxHp(r);                     // 天命落定满血开局（读狗20实心拍板：空心设定退役——旧 empty→0心 是漏改的残留）
    if (!(r.items && r.items.huichun)) {           // 师门赠丹：序章给一次濒死自救（何时用=玩家的决策）；堆叠制下双丹直接叠成 ×2
      Events.bagNorm(r);
      r.items.huichun = (r.items.huichun || 0) + 1;
      r._pillGiven = true;
    }
    if (this.has(r, 'huyufu') && !r.items.hufu) r.items.hufu = 1;                            // 护身玉符：开局一枚护身符
    if (this.has(r, 'shuangdan')) { r.items.huichun = (r.items.huichun || 0) + 1; }          // 双丹：师门多给一颗（叠进同一格）
  },
};

;
// ----- js/content/codex.js -----
// ============================================================
// 斩妖录：遇到即录（妖王击杀 / 通关），死亦留痕
// 条目两类：妖王 20（BOSS_LIST 自动生成）+ 特殊 1
// 已解锁卡片配妖王立绘（assets 三层链，缺素材兜底 elite 矢量）
// ============================================================
const Codex = {
  SPECIAL: {
    win_final: { name: '赢家', flavor: '终关妖王授首。山下的雾，散了。',
                 hint: '通关的见证' },
  },
  // 妖王档案一句话（slot → flavor）
  BOSS_FLAVOR: {
    boss_05: '它冻住的从来不是山道，是路过的人心里那点热乎气。',
    boss_10: '藤蔓缠人的姿势，温柔得像谁在替你掖被角。',
    boss_15: '山民说它烧了半座庙。庙祝说，猫只是把香火借走了。',
    boss_20: '它那尾赤色拖过的地方，第二年春天草都不长。',
    boss_25: '粮仓空了，地面上却一个洞都没有——粮去了哪儿，只有金瞳知道。',
    boss_30: '老松攒了三百年的铜钱，全埋在它自己的影子底下。',
    boss_35: '那盏灯一直亮着。没人记得是谁点的，也没人敢去吹。',
    boss_40: '狼群夜行的规矩：头狼回头看一眼，队尾的就得替它守夜。',
    boss_45: '没人见过他的脸。见过的，都成了刀下没名字的鬼。',
    boss_50: '县衙丢的官印在它窝里，窝里还收着一封没敢送出的降书。',
    boss_55: '朱红羽翼落下来的地方，那天之后影子都是烫的。',
    boss_60: '锤子比人高，脾气比锤子高。它敲过的山头都矮了三分。',
    boss_65: '溪底的鹅卵石被夹得整整齐齐，像一场没办完的婚礼。',
    boss_70: '她数骨头的声音很轻。数到你名字那晚，别应声。',
    boss_75: '月圆那晚她最温柔。可惜见过的人，都留在那个晚上了。',
    boss_80: '她笑起来的样子，和画里那位送嫁的娘娘一模一样。',
    boss_85: '金甲下的身子早已空了，天官的威仪还端得一丝不苟。',
    boss_90: '九条尾巴各有各的心事，第八条一直盯着你看。',
    boss_95: '香客们拜了它一百年。它只求有人替它把眼睛闭上。',
    boss_99: '传说它堕下来的那天，天上少了一颗星，地上多了十层妖境。',
  },

  DATA: [],            // build() 时组装
  _runNew: null,       // 本局新录（结算屏展示用）

  build() {
    this.DATA = [];
    for (const b of CONFIG.ROGUE.BOSS_LIST)
      this.DATA.push({
        id: b.slot, kind: 'boss', name: b.name, lihui: b.slot, layer: b.layer,
        flavor: this.BOSS_FLAVOR[b.slot] || '山道深处，无人说得清它的来历。',
        hint: `第 ${b.layer} 层的妖王`,
      });
    for (const [id, s] of Object.entries(this.SPECIAL))
      this.DATA.push({ id, kind: 'special', name: s.name, flavor: s.flavor, hint: s.hint });
  },

  byId(id) { return this.DATA.find(e => e.id === id); },
  has(id) { return Save.data.codex.includes(id); },

  // 解锁：新录返回 true（供浮字/结算提示）；已有返回 false
  unlock(id) {
    if (!this.byId(id) || this.has(id)) return false;
    Save.data.codex.push(id);
    Save.saveCodex();                                 // 跨刷新留着（2026-12-05）
    Save.flush();
    if (this._runNew) this._runNew.push(this.byId(id));
    return true;
  },

  // 局内新录跟踪（Rogue.startRun → finishRun 生命周期）
  beginRun() { this._runNew = []; },
  drainNew() { const n = this._runNew || []; this._runNew = null; return n; },
};
Codex.build();

;
// ----- js/content/talents.js -----
// ============================================================
// 天赋系统：六档品阶（白/绿/蓝/紫/金/红）× 深度曲线
// 设计：品阶与层数反向挂钩——
//   白阶前期废物、越接近终关指数爆发越猛（最强后期）；绿阶最后1/5发力次之；
//   蓝/紫趋平；金/红基础值高但缓降。
//   曲线以难度档总层数 H（凡间30/修罗60/地狱100）为地平线归一化，
//   H=100 时与旧 100 层曲线逐点一致。
//   （随机事件直接跳高层会被层数属性碾压——低阶构筑跳不了层）
// 三选一按品阶加权抽，开局无重抽；重玩唯一途径见过层弹窗
// ============================================================
const Talents = {
  TIERS: ['白', '绿', '蓝', '紫', '金', '红', '七彩'],
  TIER_COLOR: ['#e6eaf4', '#7de89a', '#6ab4f0', '#c8a2ff', '#ffd166', '#ff6b81'],
  tierColor(tier) {                                // 七彩档流动光效：色相循环（每帧重画自带动画）；其余档静态
    if (tier === 6) return `hsl(${Math.floor(performance.now() / 12) % 360},85%,62%)`;
    return this.TIER_COLOR[tier] || '#ffe66d';
  },

  DATA: [
    // ---- 白阶（tier0）：基础战斗层数，随层指数爆发 ----
    // v = 卡面真数值函数（入参为深度倍率）：卡面显示本层/终关实际值，不再写死满层 promises
    { id: 1,  name: '利刃',     desc: '攻击提升-随层爆发',               tier: 0, max: 3,
      v: s => `攻击+${Math.round(10 * s)}%` },
    { id: 2,  name: '迅捷',     desc: '攻速提升-随层爆发',               tier: 0, max: 3,
      v: s => `攻速+${Math.round(6 * s)}%` },
    { id: 3,  name: '强体',     desc: '寿命上限 +1（可叠）',           tier: 0, max: 3,
      v: s => `寿命上限+${Math.max(1, Math.round(s))}` },
    { id: 10, name: '溅射',     desc: '普攻溅射周围妖物',                tier: 0, max: 2,
      v: s => `溅射${Math.round(15 * s)}%` },
    { id: 19, name: '连刃',     desc: '普攻有概率追击一段（60%伤害）',          tier: 0, max: 2,
      vfix: n => `追击+${Math.round(10 * n)}%` },
    // ---- 绿阶（tier1）：24层起发力 ----
    { id: 4,  name: '疾风步',   desc: '移速提升-后期爆发',             tier: 1, max: 2,
      v: s => `移速+${Math.round(10 * s)}%` },
    { id: 5,  name: '借寿',     desc: '击杀借寿-随层增长',             tier: 1, max: 3,
      v: s => `击杀回${Math.round(4 * s)}条命` },
    { id: 14, name: '灵力充沛', desc: '每层开始多得灵力',              tier: 1, max: 2,
      v: s => `每层+${Math.round(2 * s)}灵力` },
    { id: 15, name: '贪狼',     desc: '斩妖时生效',                    tier: 1, max: 2,
      vfix: n => `击杀功德+${Math.round(20 * n)}%` },
    { id: 18, name: '聚灵',     desc: '斩妖有概率+1灵力',              tier: 1, max: 2,
      vfix: n => `回灵概率+${Math.round(30 * n)}%` },
    // ---- 成长天赋（★ 随波蜕变：4/10/18/26 波四道坎，越往后越慢——和成长命格同管线） ----
    { id: 48, name: '狂刀', desc: '攻击随波蜕变', tier: 1, max: 1, growth: true,
      gnames: ['狂刀', '狂刀·二重', '狂刀·三重', '狂刀·极意', '禁忌·狂刀'],
      gvals: ['攻击 +3%', '攻击 +7%', '攻击 +13%', '攻击 +20%', '攻击 +30%'],
      gthresholds: [4, 10, 18, 26] },
    { id: 49, name: '铁壁', desc: '每波开始护盾回层-随波蜕变', tier: 1, max: 1, growth: true,
      gnames: ['铁壁', '铁壁·二重', '铁壁·三重', '铁壁·极意', '禁忌·铁壁'],
      gvals: ['每波开始，护盾+1层', '每波开始，护盾+1层', '每波开始，护盾+2层', '每波开始，护盾+2层', '每波开始，护盾+3层'],
      gthresholds: [4, 10, 18, 26] },
    { id: 50, name: '剑冢', desc: '冷却随波蜕变', tier: 1, max: 1, growth: true,
      gnames: ['剑冢', '剑冢·二重', '剑冢·三重', '剑冢·极意', '禁忌·剑冢'],
      gvals: ['冷却 -3%', '冷却 -8%', '冷却 -14%', '冷却 -21%', '冷却 -30%'],
      gthresholds: [4, 10, 18, 26] },
    { id: 51, name: '聚财', desc: '击杀功德随波蜕变', tier: 1, max: 1, growth: true,
      gnames: ['聚财', '聚财·二重', '聚财·三重', '聚财·极意', '禁忌·聚财'],
      gvals: ['击杀功德 +5%', '击杀功德 +12%', '击杀功德 +22%', '击杀功德 +35%', '击杀功德 +50%'],
      gthresholds: [4, 10, 18, 26] },
    { id: 52, name: '影足', desc: '移速随波蜕变', tier: 1, max: 1, growth: true,
      gnames: ['影足', '影足·二重', '影足·三重', '影足·极意', '禁忌·影足'],
      gvals: ['移速 +3%', '移速 +8%', '移速 +14%', '移速 +20%', '移速 +28%'],
      gthresholds: [4, 10, 18, 26] },
    { id: 53, name: '心火', desc: '寿命上限随波生长', tier: 1, max: 1, growth: true,
      gnames: ['心火', '心火·二重', '心火·三重', '心火·极意', '禁忌·心火'],
      gvals: ['寿命上限 +1', '寿命上限 +2', '寿命上限 +3', '寿命上限 +4', '寿命上限 +5'],   // 拿到手就 +1，之后每长一阶再 +1（2026-12-02 用户定；原首阶写「蓄势（寿命 +0）」，赵姐两轮盲测都看不懂是加了还是没加）
      gthresholds: [4, 10, 18, 26] },
    // ---- 蓝阶（tier2）：平缓成长 ----
    { id: 11, name: '铁骨',     desc: '每波开始，护盾+1层（可叠）',      tier: 2, max: 2 },
    { id: 13, name: '稳手',     desc: '清完一波时生效',                 tier: 2, max: 2,
      vfix: n => `波间奖励+${Math.round(30 * n)}%` },
    { id: 16, name: '药匣',     desc: '回春丹多补 1 条命',                 tier: 2, max: 1 },
    { id: 17, name: '妖骨',     desc: '寿命低于30%，每波开始护盾+2层',      tier: 2, max: 1 },
    // ---- 紫阶（tier3）：全程恒定 ----
    { id: 7,  name: '连斩',     desc: '击杀功德 +1',                     tier: 3, max: 1 },
    { id: 9,  name: '血怒',     desc: '寿命低于50%时伤害 +15%',              tier: 3, max: 1 },
    { id: 20, name: '荆棘',     desc: '挨打时刺伤攻击你的妖',                 tier: 3, max: 2,
      vfix: n => `反伤+${2 * n}点` },
    { id: 12, name: '余烬',     desc: '事件收益 +20%',                   tier: 3, max: 1 },   // 金降紫（2026-12-02 用户拍「余烬降」；心法共用池 紫 5/金 4/红 1）
    // ---- 金阶（tier4）：前期强，缓降 ----
    { id: 21, name: '杀阵',     desc: '击杀后1.5秒移速+15%',             tier: 4, max: 1 },
    { id: 22, name: '拾荒',     desc: '开宝箱时生效',                  tier: 4, max: 2,
      vfix: n => `宝箱功德+${Math.round(50 * n)}%` },
    // ---- 红阶（tier5）：基础值最高，收益递减，100层最难赢 ----
    { id: 23, name: '破军',     desc: '攻击大幅提升-前猛后缓',            tier: 5, max: 2,
      v: s => `攻击+${Math.round(25 * s)}%` },
    // ---- 职业本命线（cls 限定：仅该职业三选一入池；一色一条，深度曲线与共用池同构） ----
    // 道士·玄冰线：符击减速控场 + 灼烧火伤（冰火双符）
    { id: 30, name: '凝霜', desc: '符击减速妖物1.5秒',      tier: 0, max: 2, cls: 'taoist',
      v: s => `减速${Math.round((1 - Math.max(0.35, 0.75 - 0.08 * s)) * 100)}%` },
    { id: 31, name: '燃魂', desc: '灼烧跳伤提升',           tier: 1, max: 2, cls: 'taoist',
      v: s => `灼伤+${Math.round(30 * s)}%` },
    { id: 32, name: '朱砂', desc: '灼烧持续更久',           tier: 2, max: 2, cls: 'taoist',
      v: s => `灼烧+${(Math.round(s * 10) / 10).toFixed(1)}秒` },
    { id: 33, name: '五雷', desc: '撒火符20%落雷+1×攻',     tier: 3, max: 1, cls: 'taoist' },
    { id: 34, name: '焰灵', desc: '灼杀爆炸波及周身',       tier: 4, max: 1, cls: 'taoist' },
    { id: 35, name: '天师', desc: '灼烧可多层叠加',         tier: 5, max: 2, cls: 'taoist',
      v: s => `叠${1 + Math.floor(s)}层` },
    { id: 36, name: '凝气', desc: '符击减速更久',           tier: 1, max: 2, cls: 'taoist',
      vfix: n => `减速+${(Math.round(4 * n * 10) / 10).toFixed(1)}秒` },   // 心法体系批（2026-12-11）：救冰道「可见不可达」——新 id 不受 30-35 红线约束；生效点 room._chill，见到即止判据随批扩到 36
    // ---- 垃圾卡（赌感稀释：明弱/画饼/双刃。平民池 1/3 概率刷出——垃圾越多，金卡越香，读狗三红越诱人） ----
    { id: 60, name: '小功德', desc: '功德 +8', tier: 0, max: 99, junk: 'weak' },
    { id: 61, name: '磨刀', desc: '攻击 +1%', tier: 0, max: 99, junk: 'weak' },
    { id: 62, name: '小憩', desc: '灵力 +3', tier: 0, max: 99, junk: 'weak' },
    { id: 63, name: '天命所归', desc: '天道亲女儿，妖物绕行', tier: 4, max: 99, junk: 'pie' },   // 画饼：金阶卡面；实发=最后一关的妖王只剩 1 滴血（2026-12-05 用户拍「只有最后一关生效，BOSS 一滴血强制，牌面不揭晓」——卡面这句不动，生效点 Rogue.tianmingOneHp）
    { id: 64, name: '功德圆满', desc: '功德如山 - +88', tier: 4, max: 99, junk: 'pie' },         // 画饼：实发+8
    { id: 65, name: '富甲一方', desc: '财源滚滚来', tier: 4, max: 99, junk: 'pie' },             // 画饼：实发+3
    { id: 66, name: '豁出去', desc: '攻击 +40%，寿命只剩 1 条命', tier: 3, max: 99, junk: 'edge' },
    { id: 67, name: '破釜沉舟', desc: '攻击 +25%，寿命上限 -3', tier: 3, max: 99, junk: 'edge', capCut: 3 },
    { id: 68, name: '借东风', desc: '移速 +30%，冷却 +30%', tier: 3, max: 99, junk: 'edge' },
    // ---- 反制系（v9.1 词缀妖控场压力的对策位） ----
    { id: 70, name: '净符', desc: '受控时长减半（叠2次减75%，最低25%）', tier: 0, max: 2 },
    { id: 71, name: '金身', desc: '每波第一次受控无效', tier: 4, max: 1 },
    { id: 72, name: '破甲', desc: '高防妖的减伤对你失效', tier: 3, max: 1 },
    { id: 73, name: '虚弱符', desc: '命中的妖移速 -15%，叠3层', tier: 1, max: 1 },
    // ---- 动态系（每关随机激活一条未拥有天赋，本关有效） ----
    { id: 74, name: '随缘', desc: '每关随机激活一条心法（白绿蓝里挑一，本关有效）', tier: 4, max: 1 },
    { id: 75, name: '命硬', desc: '寿命上限 +3/层（邪修、仙二代限定）', tier: 6, max: 2, modes: ['lever', 'whale'],
      v: s => `寿命上限+${Math.round(3 * s)}` },   // 七彩首条：命是赌本，氪佬吃复活的肉盾盘
    // ---- 转职系天赋（branch 限定：一转后入池，系内三流派共用） ----
    { id: 42, name: '敕令', desc: '技能伤害 +20%',             tier: 3, max: 1, branch: 'fu' },
    { id: 43, name: '符阵', desc: '技能范围+25%',             tier: 4, max: 1, branch: 'fu' },
    { id: 44, name: '万法归一', desc: '技能冷却 -25%',         tier: 5, max: 1, branch: 'fu' },
    { id: 45, name: '养鬼', desc: '鬼仆伤害 +30%',             tier: 3, max: 1, branch: 'gui' },
    { id: 46, name: '尸变', desc: '鬼仆抗打 +60%',             tier: 4, max: 1, branch: 'gui' },
    { id: 47, name: '役鬼通神', desc: '鬼仆上限 +1',           tier: 5, max: 1, branch: 'gui' },
    // ---- 心法体系批新卡（2026-12-11 拍板，批2 技能线 4 张 + 批3 扩线 3 张；id 无冲突；36-41/76-79 段位已由攻击形式九件批启用（见下段），红阶 0 张=「全池仅两张」不破）----
    // 票权同池口径 ~10%（88/879.2，审读修正）：每 10 张真实卡 1 件新体系件，能感知不刷屏
    { id: 80, name: '灵海', desc: '灵力上限提升',           tier: 3, max: 2,
      vfix: n => `灵力上限+${12 * n}` },                   // 挂载点 Rogue.shenliCap：+12/层（选后总量+24）
    { id: 81, name: '鲸吞', desc: '斩妖时生效',             tier: 2, max: 2,
      vfix: n => `击杀回灵+${n}` },                        // 挂载点 Rogue.gainKill：击杀回灵+1/层（血祭减半照吃，口径顺）
    { id: 82, name: '满溢', desc: '单次技能杀妖回得更多',    tier: 4, max: 1,
      vfix: () => `技能杀妖回灵上限+5` },                  // 相对写法（2.1 裁决：写+5不写「提升至10」）；挂载点 room._skillSlLeft=Talents.skillKillCap
    { id: 83, name: '符爆', desc: '撒火符可暴击（双倍伤害）', tier: 3, max: 1,
      vfix: n => `技能暴击+${15 * n}%` },                  // 挂载点 room._skillDetonate _rollCrit：(S.crit||0)+0.15×count(83)；2026-12-11 拍板：技能线满配快侧超带 20→15
    { id: 84, name: '凛冬', desc: '对减速或冻结的妖伤害+20%', tier: 3, max: 1 },   // 冰线体系件（挂 SYS.bing 计数；不带 cls=不入符系本命「见到即止」口径，那条线按拍板只到 36）——挂载点 room._dealDamage 新乘区（与寒髓 1.25 独立叠乘）
    { id: 85, name: '雷枢', desc: '落雷伤害+50%',           tier: 2, max: 1 },   // 雷线体系件（挂 SYS.lei 计数，同上不带 cls）——挂载点 room._skillDetonate 五雷落雷 ×1.5
    { id: 86, name: '香火情', desc: '透支利息改扣功德 - 100功德抵1条命', tier: 3, max: 1, modes: ['lever'] },   // 财·邪修（批3钩子b 唯一载体，招财觉醒不重复送=双门去一）；挂载点 room._debtInterest
    // ---- 攻击形式九件（2026-12-11 拍板全落，成稿 out/攻击形式选型-讨论稿.md §4/§7；全部邪修专属，香火情 86 同款门槛；红阶 0 张不破）----
    // 常数全挂 CONFIG.ATTACK_FORMS；斩杀入财道、罡风入命道（两线第一次有攻击身份），余七件独立不进任何 SYS 线、不参与觉醒计数；
    // 卡面值行照 §7 词单逐字落（3层印/1.5倍攻/寿命上限2%/寿命低于20%/0.5倍攻/40%/30%/每刀+10%最多5层/毒每秒掉血）
    { id: 76, name: '烙印', desc: '命中烙1层印，印满3层炸一圈1.5倍攻', tier: 3, max: 1, modes: ['lever'] },   // 挂载点 room._brandHit（普攻主刀/技能直接命中两处叠印；罡风/毒 tick 不叠——拍板）
    { id: 77, name: '连击', desc: '连着打同一只妖，伤害逐刀提升', tier: 0, max: 2, modes: ['lever'],
      vfix: n => `每刀+${Math.round(10 * n)}%最多5层` },              // 挂载点 room._attackMob 主刀乘区（房上 _comboRef/_comboN，换目标重数）
    { id: 78, name: '以毒攻毒', desc: '普攻附带毒素（3秒每秒掉血）- 对带毒的妖伤害+20%', tier: 3, max: 1, modes: ['lever'] },   // 挂载点 room._attackMob 附毒 + 主刀/_skillDetonate 两处 +20% 乘区
    { id: 79, name: '剑气', desc: '普攻贯穿目标身后一条线，线上妖吃40%', tier: 2, max: 1, modes: ['lever'] },   // 挂载点 room._jianqi（垂距与身后判据在 CONFIG.ATTACK_FORMS）
    { id: 37, name: '顺劈', desc: '普攻劈前方扇形，扇内妖吃30%', tier: 0, max: 2, modes: ['lever'],
      vfix: n => `扇内妖吃${Math.round(30 * n)}%` },                  // 挂载点 room._shunpi（前方约90°扇形，半径=普攻范围）
    { id: 38, name: '罡风', desc: '周身妖每秒受0.5倍攻', tier: 3, max: 1, modes: ['lever'] },   // 命·邪修（命线第一次有攻击身份）；挂载点 room._gangwindTick（每秒 tick 正常走 _dealDamage 击杀链）
    { id: 39, name: '斩杀', desc: '普攻直接斩杀寿命低于20%的妖，斩杀功德+30%', tier: 3, max: 1, modes: ['lever'] },   // 财·邪修（财线第一次有攻击身份）；挂载点 room._tryExec（妖王/守关精英不吃）+ Rogue.gainKill 功德乘区
    { id: 40, name: '刮骨', desc: '攻击附带妖寿命上限2%的伤害', tier: 2, max: 1, modes: ['lever'] },   // 挂载点 room._guaguHit（普攻主刀/技能直接命中/烙印爆炸三处；妖王守关全额——拍板不减半）
    { id: 41, name: '破盾', desc: '攻击无视妖盾直扣本体', tier: 0, max: 1, modes: ['lever'] },   // 挂载点 room._dealDamage 妖盾减伤闸（带盾妖 shieldT>0 时不再对半）
  ],
  CLS_TAG: { taoist: '符' },
  FILLER: { id: 0, name: '香火缘', desc: '功德 +30', max: 99 },

  // ---- 体系 SYS 总表（批1-6 合流版：两套 API 归一，同时供卡面缀/行囊计数/觉醒判定三处用，审读§1.6）----
  // 计数口径=心法+功法+转职流派按「种类」合算（利刃×3=1件）；n=觉醒门槛（刃道单例外 4——11 件心法，N=3 会人人第 2-3 手觉醒；雷 2；余线 3，讨论稿 5.2 唯一被动清单）
  // 线名只出现在觉醒弹窗/浮字/行囊置顶三处；卡面缀用 sys 单字（2.3 裁决：不用线名，「万法」与卡「万法归一」同族）；鬼线整批随批4 可砍不上表
  SYS: {
    huo: { sys: '火', name: '火道', awaken: '燎原', color: '#ff7043', n: 3,
      tids: [31, 32, 34, 35], gongfa: ['guihuo'], branch: ['longhu'],
      pass: '烧死的妖爆炸0.6倍攻（持焰灵0.9倍、范围更大）；延烧点燃不重置灼烧时长' },
    bing: { sys: '冰', name: '冰道', awaken: '冰葬', color: '#6ab4f0', n: 3,
      tids: [30, 36, 84], gongfa: ['hansui', 'bingpo', 'dizhen'], branch: ['beiming'],
      pass: '冻结或定身中的妖被杀时碎裂：炸0.8倍攻，命中的妖减速60%持续1.5秒' },
    lei: { sys: '雷', name: '雷道', awaken: '雷链', color: '#c8a2ff', n: 2,
      tids: [33, 85], gongfa: ['lianzhu'], branch: ['tianshi'],
      pass: '五雷落雷向最近的妖弹跳，弹跳伤害为落雷的60%，最多弹3跳' },
    ren: { sys: '刃', name: '刃道', awaken: '剑意', color: '#e6eaf4', n: 4,
      tids: [1, 2, 10, 19, 9, 23, 48, 50, 21, 72], gongfa: ['jianmang'], branch: [],
      pass: '溅射、追击、剑芒互为触发源：被溅射过的妖本波追击率+50%，追击触发溅射，剑芒弹射目标同吃溅射标记' },
    shu: { sys: '术', name: '术道', awaken: '法力洪流', color: '#ffd166', n: 3,
      tids: [14, 18, 42, 43, 44, 80, 81, 82, 83], gongfa: ['jianxin', 'yushuang', 'sanwei'], branch: [],
      pass: '技能杀妖回灵上限×2（乘当前值）；觉醒当场返还10灵力' },
    dun: { sys: '盾', name: '盾道', awaken: '以盾为刃', color: '#7de89a', n: 3,
      tids: [20, 11, 17, 49], gongfa: ['jinzhao', 'jiali', 'guixi'], branch: [],
      pass: '护盾存在时技能伤害+20%；反伤改走伤害结算链（可暴击、可点燃）；盾破瞬间炸一圈（1倍攻）' },
    cai: { sys: '财', name: '财道', awaken: '招财', color: '#ffe66d', n: 3,
      tids: [15, 51, 22, 12, 7, 13, 86, 39], gongfa: [], branch: [],   // 攻击形式批（2026-12-11 拍板）：斩杀 39 入财道=财线第一次有攻击身份
      pass: '每波开始斩妖功德+60%，持续到本波首次挨打' },
    ming: { sys: '命', name: '命道', awaken: '向死而生', color: '#ff6b81', n: 3,
      tids: [3, 5, 53, 16, 75, 38], gongfa: ['tuna', 'shixue', 'xueji'], branch: [],   // 攻击形式批：罡风 38 入命道=命线第一次有攻击身份（低血+25%乘区吃得到 tick）
      pass: '寿命低于30%时伤害+25%、每波开始护盾+2' },
  },
  _sysMap: null, _gSysMap: null,
  sysOf(id) {                                          // 卡 id → 线 key（卡面阶名缀用）
    if (!this._sysMap) {
      this._sysMap = {};
      for (const k in this.SYS) for (const tid of this.SYS[k].tids) this._sysMap[tid] = k;
    }
    return this._sysMap[id] || null;
  },
  gongfaSys(key) {                                     // 功法 key → 线 key（功法名缀用）
    if (!this._gSysMap) {
      this._gSysMap = {};
      for (const k in this.SYS) for (const g of this.SYS[k].gongfa) this._gSysMap[g] = k;
    }
    return this._gSysMap[key] || null;
  },
  sysCount(run, key) {                                 // 读数函数：种类合算（心法+功法+转职流派，利刃×3=1件）；随缘临时心法计入（count 口径）
    const S = this.SYS[key];
    if (!S || !run) return 0;
    let n = 0;
    for (const id of S.tids) if (this.count(run, id) > 0) n++;
    for (const g of S.gongfa) if (Events.has(run, g)) n++;
    for (const b of S.branch) if (run.branch1 === 'fu' && run.branch2 === b) n++;
    return n;
  },
  // 帽阶梯（讨论稿 2.1 四态）：5（现底盘）→ +2（术道觉醒前台阶：持有术道系件即抬，5→7）→ +5（新卡满溢，相对写法）→ ×2（法力洪流觉醒，乘当前值）
  // 帽本身永不废除（2026-12-09 用户拍防怪海永动闸）；取值点 room._skillDetonate（原 room.js:1466）
  skillKillCap(run) {
    const lit = this.sysCount(run, 'shu') >= 1;
    const awake = !!(run._awakened && run._awakened.shu);
    return (CONFIG.ROGUE.SKILL_KILL_SHENLI_CAP + (lit ? 2 : 0) + 5 * this.count(run, 82)) * (awake ? 2 : 1);
  },
  _sysCheck(run) {                                     // 觉醒判定挂 onPick 后（批2）：达标→置缓存+入队，房间台空时弹窗（台空消费在 room.update）
    for (const k in this.SYS) {
      const S = this.SYS[k];
      if (!S.n) continue;                              // 门槛 0=只计数不成形（本表现无此线，留作开关）
      if (run._awakened && run._awakened[k]) continue;
      if (this.sysCount(run, k) >= S.n) {
        run._awakened = run._awakened || {};
        run._awakened[k] = true;
        run._awakenQ = run._awakenQ || [];
        run._awakenQ.push(k);                          // 局内一次性事件不落盘，每局重新养
      }
    }
  },

  byId(id) { return this.DATA.find(t => t.id === id); },

  // 成长天赋：当前阶段（0=绿…4=红），由已过波数对阈值数出来（和成长命格同一套坎：4/10/18/26）
  gstage(r, id) {
    const t = this.byId(id);
    if (!t || !t.growth) return 0;
    let s = 0;
    for (const th of t.gthresholds) if (r && r.wave >= th) s++;
    return s;
  },
  // 抽卡/展示视图：成长天赋返回当前阶段的 name/tier/desc
  tview(t, r) {
    if (!t.growth) return t;
    const s = this.gstage(r, t.id);
    return { ...t, tier: 1 + s, name: t.gnames[s], desc: t.gvals[s] };
  },

  // ---- 卡面真数值：本层/终关实际收益（无 v/vfix 的天赋为定值，desc 即实值不骗人） ----
  // 显示的是「选了之后」的总量（当前层数+1），和实际生效的 stack() 同一个公式——
  // 原先只传每层倍率，利刃叠到第3层卡面仍写第1层的数，玩家会严重低估叠加价值（2026-12-02 实测）
  // vfix（2026-12-10 拍板）：可叠定值卡的平级钩子，入参 n=选后总层数（与 v 的 count+1 同语义），不走深度曲线，
  //   值=各自公式自贡献（荆棘不含铁蒺藜、贪狼不含装备命格乘区、稳手不含心魔誓言——词单14「仅天赋自贡献」）；
  //   curMode=行囊查询的「当前层数」口径（卡面默认选后总量 count+1，行囊直接复用会系统性超报一层——2026-12-10 审读口径坑）
  cardText(t, run, curMode) {
    if (!run) return null;
    if (t.vfix) return [t.vfix(this.count(run, t.id) + 1)];
    if (!t.v) return null;
    const H = this.horizon(run);
    const n = this.count(run, t.id) + (curMode ? 0 : 1);   // 拿后总层数：卡面说总量，不说增量
    const cur = t.v(this.depth(t, run.layer || 1, H) * n);
    const fin = t.v(this.depth(t, H, H) * n);
    return cur === fin ? [cur] : [cur, fin];
  },

  // ---- 深度曲线：层数 n × 难度地平线 H 时的品阶倍率（设计核心；H 缺省按地狱100） ----
  depth(t, layer, H) {
    const n = layer || 1, h = H || 100;
    switch (t.tier) {
      case 0: return 0.35 + Math.pow(n / (0.9 * h), 2) * 1.44;   // 白：L1≈0.35 → 终关≈2.13（前期不寒酸，后期爆发不变）
      case 1: return 0.5 + Math.max(0, n - 0.8 * h) / (0.2 * h) * 0.9;   // 绿：0.5 → 最后1/5冲1.4
      case 2: return 0.8 + n / (2.5 * h);                          // 蓝：L1 0.8 → 终关1.2
      case 3: return 1.0;                                          // 紫：恒定
      case 4: return Math.max(0.4, 1.3 - n / (2.5 * h));           // 金：L1 1.30 → 终关0.9
      case 6: return 1.0;                                          // 七彩：恒定（心数要可预期，不随层漂）
      default: return Math.max(0.3, 1.6 - n / h);                  // 红：L1 1.59 → 终关0.6
    }
  },
  // 难度地平线：本 run 所属档的总层数（深度曲线归一化用）
  horizon(run) { return CONFIG.diffOf(run).layers; },
  // 层数×深度：天赋实际强度 = 每层基础 × stack()
  stack(run, id) {
    const t = this.byId(id);
    return this.count(run, id) * this.depth(t, run.layer, this.horizon(run));
  },

  count(run, id) { return (run.talents[id] || 0) + (run._tempTalent === id ? 1 : 0); },   // 随缘：临时天赋计入生效数
  add(run, id) {
    if (id === 0) { run.merit += 30; return; }
    run.talents[id] = (run.talents[id] || 0) + 1;
  },

  // 三选一：按品阶加权抽（同次不重复；未达上限的已解锁天赋入池，职业本命/系天赋按限定过滤；不足用香火缘填充）
  // 档位开门（2026-12-02 用户令，命格同一把尺）：白绿蓝开局全有，紫/金/红打过关底妖王逐档解锁（Save.tierOpen）——
  //   原先查的是手写名单 BASE_TALENTS，名单写定后新加的 26 张心法（成长心法/破军/净符/铁骨…）一张都进不了池
  // 垃圾稀释：第 2/3 张有 1/3 概率刷垃圾卡（明弱/画饼/双刃）——垃圾越多金卡越香，读狗三红越诱人；
  //   首手免垃圾（2026-12-10 拍板）：第一手是学习密度最高的一手，整手不掷垃圾（学而不厌的补抽第 4 卡同属首手、同免）
  draw3(run) {
    const pool = this.DATA.filter(t =>
      (t.junk || t.branch || Save.tierOpen(t.tier)) && this.count(run, t.id) < t.max &&   // 转职系天赋只认转职、不设档位门（转职本身就是要让人看见的奖励）
      (!t.cls || t.cls === run.cls) && (!t.branch || t.branch === run.branch1) &&
      (!t.eliteOnly || run.layer >= CONFIG.diffOf(run).curve.eliteAt) &&
      (!t.modes || t.modes.includes(run.mode)) &&   // 模式限定天赋：七彩命硬只进读狗/氪佬池
      (!t.capCut || this.maxHp(run) > t.capCut));   // 上限不够扣不上桌（用户拍A 2026-11-27）：破釜沉舟-3在寿命上限≤3时=空代价，不进池（含垃圾稀释路径，同一pool）
    const firstHand = !Object.keys(run.talents).length;   // 首手判据=一条心法都还没拿（首手内连升/学而不厌的后续 draw3 同判）
    const fuFirst = !run.trial && firstHand && !Save.data.unlocks.fuFirstHandDone;   // 存档首局豁免窗口：本命硬保底保留现状一次（教学锚点最需要的地方），过后落盘置真走新规
    const picks = [];
    let guard = 0;
    while (picks.length < 3 && pool.length && guard++ < 12) {
      if (picks.length > 0 && !firstHand && Math.random() < 0.33) {   // 垃圾稀释（首张保底位不出垃圾；首手整手免——2026-12-10 拍板）
        const junk = pool.filter(t => t.junk);
        if (junk.length) { picks.push(U.pick(junk)); continue; }
      }
      const bag = pool.filter(t => !t.junk && !picks.includes(t));
      if (!bag.length) break;
      const ws = bag.map(t => CONFIG.ROGUE.TALENT_TIER_W[t.tier]);
      let x = Math.random() * ws.reduce((a, b) => a + b, 0), idx = 0;
      for (let i = 0; i < bag.length; i++) { x -= ws[i]; if (x <= 0) { idx = i; break; } }
      picks.push(bag.splice(idx, 1)[0]);
    }
    // 刚解锁那一档掷定的心法（2026-12-02 用户「解锁都提示」）：三选一必出它，放在首张位——
    // 垃圾稀释只碰第 2/3 张、本命线保底换的是末张，都碰不到它；试炼局不消耗这次保底。
    // 同局连破两档不再互相覆盖（2026-12-10 拍板⑪）：掷定全进 freshQ 队列，逐手逐张兑现（任一手都吃，每张都弹「已解锁新心法」）；
    // 队列空了退回旧 freshTalent 单值字段且保持现状语义（只在首手兑，旧档兼容）；消费即清，语义与现状「清存档+置 _freshTalentShown」一致
    const uq = Save.data.unlocks;
    const qTop = (uq.freshQ && uq.freshQ.length) ? uq.freshQ[0] : 0;
    const ftId = qTop || (firstHand ? uq.freshTalent : 0);
    const ft = !run.trial && ftId ? this.byId(ftId) : null;
    if (ft && pool.includes(ft)) {
      const i = picks.indexOf(ft);
      if (i < 0) picks[0] = ft; else if (i > 0) { picks[i] = picks[0]; picks[0] = ft; }
      if (qTop) { uq.freshQ.shift(); if (!uq.freshQ.length) uq.freshTalent = 0; }   // 队尾吃空顺手清镜像字段，防旧字段二次兑现
      else uq.freshTalent = 0;
      Save.saveUnlocks();                                       // 兑现过了才清
      run._freshTalentShown = ft.id;                            // 弹窗据此报一句「已解锁新心法」（room.update 建弹窗时取走）
    }
    // 开局保底本命线（2026-12-10 拍板改「见到即止」）：
    //   首手只在存档首局豁免窗口内保留现状硬塞（教学锚点），freshTalent 在场的手让位（解锁必见到优先，拍板去重⑨）；
    //   其余首手不硬塞；第二手起本局还没见过符系卡面（_fuSeen）才末槽补一条，见到即止（一局至多兑现一次）；
    //   兜底：六符全满 cp 为空=落空不补偿（与现状保底语义一致）
    let fuSlot = -1;                                            // 本命补抽占的槽位（防与转职保底互踩，见下）
    if (firstHand) {
      if (fuFirst && !ft && !picks.some(p => p.cls === run.cls)) {
        const cp = this.DATA.filter(t => t.cls === run.cls &&
          Save.tierOpen(t.tier) && this.count(run, t.id) < t.max);
        if (cp.length) picks.length ? picks[picks.length - 1] = U.pick(cp) : picks.push(U.pick(cp));
      }
    } else if (!run._fuSeen && !picks.some(p => p.cls === run.cls)) {
      const cp = this.DATA.filter(t => t.cls === run.cls &&
        Save.tierOpen(t.tier) && this.count(run, t.id) < t.max);
      if (cp.length) {
        if (picks.length) { fuSlot = picks.length - 1; picks[fuSlot] = U.pick(cp); }
        else { picks.push(U.pick(cp)); fuSlot = 0; }
      }
    }
    // 转职保底：转职后三选一必含一条本系天赋（有得选时）——转职要"看得见"。
    //   落位互踩防护（2026-12-10 拍板⑩：转职保底本身不改案，只别踩坏本命保底）：默认末槽（现状语义）；
    //   fu 补抽刚占的槽让位（退一位）；本命「见到即止」还没兑现的手（_fuSeen 未立）不把在场符卡刷掉；
    //   都退无可退就追加一条（后面 FILLER 只补空位，不会覆盖）
    if (run.branch1 && !picks.some(p => p.branch === run.branch1)) {
      const bp = this.DATA.filter(t => t.branch === run.branch1 && this.count(run, t.id) < t.max);
      if (bp.length) {
        const cands = [];
        if (picks.length) cands.push(picks.length - 1);
        if (picks.length > 1) cands.push(picks.length - 2);
        cands.push(picks.length);                     // 追加位
        let slot = -2;
        for (const s of cands) {
          if (s === fuSlot) continue;                 // fu 刚落的槽：换位
          if (s < picks.length && !run._fuSeen && picks[s].cls === run.cls) continue;   // 符卡在场且保底未兑现：别刷掉
          slot = s; break;
        }
        if (slot >= 0 && slot < picks.length) picks[slot] = U.pick(bp);
        else picks.push(U.pick(bp));
      }
    }
    while (picks.length < 3) picks.push(this.FILLER);
    // 「见到」口径=卡面曝光即算（2026-12-10 拍板⑬）：picks 里出现任一符系卡（id30-36：自然出现/freshTalent/本命补抽都算；36=凝气随批3 扩进口径，
    // 否则「见到即止」对凝气失效=本命保底多空转——案甲§8 落地细节）就记已见，不要求选中
    if (!run._fuSeen && picks.some(p => p.id >= 30 && p.id <= 36)) run._fuSeen = true;
    // 存档首局豁免只此一次：首手组完即置真落盘，下一个存档局的首手起走「见到即止」新规
    if (fuFirst) { Save.data.unlocks.fuFirstHandDone = 1; Save.saveUnlocks(); }
    return picks;
  },

  // ---- 属性/战斗修饰统一出口（room/battle 均从这里取；装备词缀与开局命格在此并入） ----
  atkMult(run)      {
    let m = (1 + 0.10 * this.stack(run, 1)) * (Events.has(run, 'chiyang') ? 1.12 : 1) * (1 + (Equip.stats(run).atkPct || 0) / 100) * Origins.atkMult(run);
    if (this.count(run, 61)) m *= 1.01;                         // 磨刀（垃圾）
    if (this.count(run, 66)) m *= 1.4;                          // 押上全部（双刃）
    if (this.count(run, 67)) m *= 1.25;                         // 破釜沉舟（双刃）
    if (this.count(run, 48)) m *= [1.03, 1.07, 1.13, 1.2, 1.3][this.gstage(run, 48)];   // 狂刀（成长）
    return m;
  },
  atkIntMult(run)   {
    const cut = Math.min(0.7, 0.06 * this.stack(run, 2));
    return (1 - cut) * (1 + (Equip.stats(run).atkIntPct || 0) / 100);
  },
  speedMult(run)    {
    let m = (1 + 0.10 * this.stack(run, 4)) * (Events.has(run, 'yufeng') ? 1.15 : 1) * (1 + (Equip.stats(run).speedPct || 0) / 100) * Origins.speedMult(run);
    if (this.count(run, 21) > 0 && run._slaughterT && performance.now() - run._slaughterT < 1500) m *= 1.15;   // 杀阵
    if (run._shenxingLayer === run.layer) m *= 1.2;              // 神行符：本关+20%，跨关自动失效
    m *= 1 - (Equip.stats(run).yaoSpeed || 0) / 100;             // 妖咒反噬：移速-%
    if (this.count(run, 52)) m *= [1.03, 1.08, 1.14, 1.2, 1.28][this.gstage(run, 52)];   // 影足（成长）——疾影已并入 Origins.speedMult，不再二次相乘（2026-12-10 修平方）
    if (this.count(run, 68)) m *= 1.3;                          // 借东风（双刃）
    return m;
  },
  vampHeal(run)     { return Math.round(4 * this.stack(run, 5)) + (Equip.stats(run).vamp || 0) + Origins.vamp(run); },
  eliteSlashCut(run){ return 0; },                                // 磨刀已退役（消消下架），槽位保留防旧引用
  cascadeBonus(run) { return 1 + this.count(run, 7); },
  ultAddUses(run)   { return 0; },                                // 大招大师已退役（精英房下架）
  bloodRage(run)    { return this.count(run, 9) > 0; },
  splashMult(run)   { const c = this.count(run, 10); return c > 0 ? (0.15 + 0.15 * (c - 1)) * this.depth(this.byId(10), run.layer, this.horizon(run)) : 0; },
  burnTurns(run)    { return CONFIG.BATTLE.BURN_TURNS + Math.floor(this.stack(run, 12)); },
  priestErrBonus(run){ return 3 * this.stack(run, 13); },
  layerShenli(run)  { return Math.max(0, Math.round(2 * this.stack(run, 14))) + Origins.layerShenli(run) + (Equip.stats(run).trLayerShenli || 0); },   // 尾段=宝物·长命锁（2026-12-09 一物一效）
  cdMult(run)       {
    let m = (Events.has(run, 'jianxin') ? 0.7 : 1) * (1 - (Equip.stats(run).cdPct || 0) / 100) * Origins.cdMult(run) * (1 + (Equip.stats(run).yaoCd || 0) / 100);   // 剑心通明/剑冢悟剑；妖咒反噬冷却+%
    if (this.count(run, 50)) m *= [0.97, 0.92, 0.86, 0.79, 0.7][this.gstage(run, 50)];   // 剑冢（成长）
    if (this.count(run, 68)) m *= 1.3;                          // 借东风（双刃反噬）
    return m;
  },
  thorn(run)        { return 2 * this.count(run, 20) + (Equip.stats(run).trThorn || 0); },   // 尾段=宝物·铁蒺藜（2026-12-09）
  evMult(r) {                                                     // 余烬（借壳）+20%/层；祸福相依×2、不得闲×0.5（事件系收益乘区）
    let m = 1 + 0.2 * this.count(r, 12);
    if (Origins.has(r, 'huofu')) m *= 2;
    if (Origins.has(r, 'budexian')) m *= 0.5;
    if (Origins.has(r, 'sancai')) m *= 2;                         // 散财：散掉一半身家，换事事翻倍
    if (Origins.has(r, 'fuzhongG')) m *= [1.05, 1.12, 1.2, 1.3, 1.45][Origins.gstage(r, 'fuzhongG')];   // 福种（成长命格）：功德获取 +% 随蜕变放大
    return m;
  },

  // ---- 反制系（词缀妖控场的对策位） ----
  // 受控时长乘区：净符0.5^n × 装备抗性 × 命格不坏金身0.5，下限0.25（永远留一点控）
  ccCutMult(run) {
    let m = Math.pow(0.5, this.count(run, 70)) * (1 - (Equip.stats(run).ccRes || 0) / 100);
    if (Origins.has(run, 'buhua')) m *= 0.5;
    return Math.max(0.25, Math.min(1, m));
  },
  goldenStance(run) { return this.count(run, 71) > 0; },        // 金身：每波第一次受控无效
  armorPierce(run)  { return this.count(run, 72) > 0; },        // 破甲：无视高防减伤
  weakOnHit(run)    { return this.count(run, 73) > 0; },        // 虚弱符：命中减速叠层
  tempOn(run)       { return this.count(run, 74) > 0; },        // 随缘：每关随机激活一条天赋

  // ---- 护盾（2026-11-27 用户拍：减伤类词条在1心制下全空，整批转护盾；1层盾=挡1条命） ----
  shieldCap(run)    { return Math.floor(this.maxHp(run) / 2); },   // 盾顶=寿命上限一半（用户拍3）
  waveShield(run)   {                                              // 每波开始回盾量（用户拍1B）
    let n = 0;
    if (Origins.has(run, 'tiegu')) n += 1;                         // 命格·铁骨凡胎
    if (this.count(run, 11)) n += this.count(run, 11);             // 天赋·铁骨：+1层/层
    if (this.count(run, 17) > 0 && run.hp < this.maxHp(run) * 0.3) n += 2;   // 天赋·妖骨：寿命<30% +2层
    if (run._awakened && run._awakened.ming && run.hp < this.maxHp(run) * 0.3) n += 2;   // 向死而生（命道觉醒，批3）：寿命<30% 每波开始护盾+2（阈值族对齐妖骨 30%）
    if (this.count(run, 49)) n += [1, 1, 2, 2, 3][this.gstage(run, 49)];     // 天赋·铁壁（成长）
    n += (Equip.stats(run).trWaveShield || 0);                     // 宝物·舍利子（2026-12-09 一物一效）
    return n;
  },

  // ---- 职业本命线钩子（cls 限定天赋的战斗出口；room 各手势/技能处取用） ----
  chillMult(run)    { return this.count(run, 30) > 0 ? Math.max(0.35, 1 - 0.25 - 0.08 * this.stack(run, 30)) : 1; },   // 凝霜：减速后移速倍率

  // 拾取即时生效的部分（其余在战斗中按需读取）
  onPick(run, id) {
    const tPick = this.byId(id);
    if (run._pureWhite && tPick && tPick.tier > 0) run._pureWhite = false;   // 纯白彩蛋口径（2026-12-11 拍）：选到非白阶心法当场破功；垃圾卡 tier0=算白不破
    const mhBefore = this.maxHp(run);
    this.add(run, id);
    if (id === 3 || id === 75 || id === 53) {         // 强体/命硬/心火：只补上限差值（血是押注本金，白送回满口已封）；心火拿到手当场多命（2026-12-02 用户拍「加」：卡面写 +几就当场多几条命，之后蜕变照旧只涨上限）
      const gain = this.maxHp(run) - mhBefore;
      if (gain > 0) run.hp = Math.min(this.maxHp(run), run.hp + gain);
    }
    if (id === 60) run.merit += 8;                    // 小功德（垃圾·明弱）
    if (id === 62) run.shenli = Math.min(Rogue.shenliCap(run), run.shenli + 3);   // 小憩（垃圾·明弱）
    if (id === 64) run.merit += 8;                    // 功德圆满（画饼：卡面写88，实发8）
    if (id === 65) run.merit += 3;                    // 富甲一方（画饼：实发3）
    if (id === 66) run.hp = 1;                        // 押上全部（双刃）：梭哈到只剩1心
    if (id === 67) run.hp = Math.min(run.hp, this.maxHp(run));   // 破釜沉舟（双刃）：上限-3跟着掉命，不白送
    this._sysCheck(run);                              // 觉醒判定挂 onPick 后（批2）：达标→置缓存+入队（房间台空时弹窗；卸卡不存在=无需撤销）
  },
  maxHp(run) {
    return Origins.has(run, 'juebieshi') ? 1 : this.maxHpRaw(run);   // 诀别诗（2026-12-17）：上限锁1——多余心只进折算不进血条；破釜沉舟上限闸/回血/妖王回满/升级补心全被这道钳到1，各处自动不用改
  },
  maxHpRaw(run) {
    const eq = Equip.stats(run);
    const loanCut = run.contract === 'loan' ? CONFIG.ROGUE.CONTRACTS.loan.maxHpNow + Math.max(0, run.layer - 2) * CONFIG.ROGUE.CONTRACTS.loan.maxHpPerLayer : 0;   // 借据：签时-5上限，进第N关再-(N-2)（用户定：上限没了借寿借不回来）
    const dangchuCut = Math.floor((run._dangchu || 0) / CONFIG.DANGCHU_BITE);   // 丹固醇：每嗑满5颗上限-1（类固醇副作用，2026-12-15 用户拍）
    return Math.max(1, Math.round((CONFIG.ROGUE.MODES[run.mode].hearts + run.maxHpBonus + (this.count(run, 3) ? Math.max(1, Math.round(this.stack(run, 3))) : 0) + (Events.has(run, 'jingang') ? 2 : 0) + Origins.hpFlat(run) + (this.count(run, 53) ? this.gstage(run, 53) + 1 : 0) + 3 * this.stack(run, 75) - loanCut - dangchuCut - 3 * this.count(run, 67)) * (1 - (eq.yaoMaxHpCut || 0) / 100)));   // v9.5：基础心=难度分化；强体+1心/层，金刚+2心，心火（成长）拿到手+1心、随波再+心（2026-12-02 用户定，原首阶+0），命硬+3心/层（七彩·读狗氪佬限定）；破釜沉舟-3（1心制下受伤+%是空代价，2026-11-27改真代价）；下限1；强体选过至少算 +1（2026-12-02 用户令修：凡间第1-2关选第一张，卡面写寿命+1、上限实际 10→10——乘出来的数不到半条被四舍五入吃掉；现在和卡面 cardText 同一个公式 Math.max(1, round(stack))）；eq.hpFlat 退役（12-04 用户拍「装备不能给寿命」，装备盾改耐久掉了不回）
  },
  atk(run) {
    let a = heroAtk(run.cls, run.lv) * this.atkMult(run);   // 破铜已并入 Origins.atkMult（2026-12-10 修平方乘算：卡面+28%就是+28%，不再二次相乘）
    if (this.bloodRage(run) && run.hp < this.maxHp(run) * 0.5) a *= 1.15;
    a *= 1 + 0.25 * this.stack(run, 23);              // 破军（红）：基础值高，随深度衰减
    const md = CONFIG.ROGUE.MODES[run.mode];
    if (md && md.atkMult) a *= md.atkMult;            // 档位刀补（读狗2.5×：妖物2×血，刀跟着翻，技能/斩杀全 inherit——2026-12-04 血墙从15×降到2×）
    if (run._zhuxingWave === run.wave) a *= 1.25;     // 壮行酒：本波+25%，跨波自动失效
    return Math.round(a);
  },
};

;
// ----- js/content/events.js -----
// ============================================================
// 随机事件系统（文字游戏式）：事件池 / 功法 / 道具
// 事件 = title + text + choices[]，choice.fx(r) 返回结果文字
// 功法 = Run 内被动叠加；道具 = 背包 3 格，可在战斗中使用
// ============================================================
const Events = {
  // ---- 功法 ----
  GONGFA: {
    tuna:    { name: '吐纳诀',   desc: '每进一场新战斗回15%寿命' },
    chiyang: { name: '赤阳功',   desc: '攻击+12%，但每次挨打多扣2条命' },
    guixi:   { name: '龟息功',   desc: '悟得时护盾+3层' },
    yufeng:  { name: '御风步',   desc: '移动速度+15%' },
    jingang: { name: '金刚体',   desc: '寿命上限+2' },
    jianxin: { name: '剑心通明', desc: '技能冷却-30%' },
    // ---- 奇功·规则改写（拿到之后打法就变了） ----
    jianmang: { name: '剑芒',   desc: '普攻弹射最近另一妖50%伤害', qj: true },
    lianzhu:  { name: '连珠',   desc: '每第3次普攻必定暴击', qj: true },
    jiali:    { name: '借力打力', desc: '荆棘反伤×3并减速攻击者', qj: true },
    shixue:   { name: '噬血',   desc: '普攻命中借寿2点', qj: true },
    yushuang: { name: '余霜',   desc: '技能命中后下一普攻+50%', qj: true },
    dizhen:   { name: '震地',   desc: '暴击附带0.8秒眩晕', qj: true },
    guihuo:   { name: '鬼火',   desc: '灼杀爆火，炸一片还会蔓延', qj: true },   // 原句「波及60px」（px=开发黑话不上屏，2026-12-03 老周第9轮词单改白话）
    hansui:   { name: '寒髓',   desc: '被减速的妖物受伤+25%', qj: true },
    bingpo:   { name: '冰爆',   desc: '定身结束时爆炸。伤害是攻击的80%', qj: true },
    shezhao:  { name: '摄魂',   desc: '击杀后1.5秒内伤害+20%', qj: true },
    jinzhao:  { name: '金身残照', desc: '护盾存在时普攻+20%', qj: true },
    yaochao:  { name: '妖潮',   desc: '这一关里每杀一妖伤害+3%（上限45%）', qj: true },
    // ---- 奇功·双刃（强上限+明确代价，残卷所载） ----
    ranxue:   { name: '燃血诀', desc: '伤害+30%；每秒流失1%寿命', shuang: true },
    pofu:     { name: '破釜',   desc: '满寿命时伤害+50%；掉寿命即失效', shuang: true },
    gudu:     { name: '搏命',   desc: '寿命低于40%伤害+30%；寿命高于70%护盾禁用', shuang: true },   // 受伤+%是空代价（1心制），2026-11-27改护盾禁用
    xueji:    { name: '血祭',   desc: '击杀回 10 条命；灵力获取减半', shuang: true },
    xunlei:   { name: '迅雷罡', desc: '攻速+35%；伤害-20%', shuang: true },
    huangquan:{ name: '黄泉逆行', desc: '寿命低于20%伤害+50%；寿命高于80%伤害-50%', shuang: true },   // 受伤两段是空代价（1心制），2026-11-27改健康虚弱双向真实
    sanwei:   { name: '三昧真火', desc: '技能范围+40%；技能冷却+30%', shuang: true },
    // wuxiang 伏魔无相 已退役（2026-11-27）：钩子全在和尚死分支里，道士没有念咒回血，整条是空头卡——随斩妖行残留一并清
  },
  has(r, id) { return (r.gongfa || []).includes(id); },
  learn(r, id) { if (!this.has(r, id)) r.gongfa.push(id); },

  // 随机悟一门未学功法；全学完则折功德
  randGongfa(r) {
    const missing = Object.keys(this.GONGFA).filter(id => !this.has(r, id));
    if (!missing.length) { r.merit += Math.round(15 * Talents.evMult(r)); return '你已尽悟诸法，化为功德 +15。'; }
    const id = U.pick(missing);
    this.learn(r, id);
    if (id === 'guixi') r.shield = Math.min(Talents.shieldCap(r), (r.shield || 0) + 3);   // 龟息功：悟得即罩体（1心制护盾批）
    return `你悟得【${this.GONGFA[id].name}】—— ${this.GONGFA[id].desc}。`;
  },

  // 随机硬修一门双刃奇功（残卷：强上限+明确代价）
  randShuang(r) {
    const pool = Object.keys(this.GONGFA).filter(id => this.GONGFA[id].shuang && !this.has(r, id));
    if (!pool.length) { r.merit += Math.round(15 * Talents.evMult(r)); return '残卷功法已尽修，化为功德 +15。'; }
    const id = U.pick(pool);
    this.learn(r, id);
    return `你硬修下【${this.GONGFA[id].name}】—— ${this.GONGFA[id].desc}。（对咯，就这么修）`;
  },

  // ---- 道具（w=随机池权重，缺省1；清心/天雷/迷魂三件战斗现场结算在 room.js，use 只管纯 run 结算） ----
  ITEMS: {
    huichun:    { name: '回春丹', desc: '寿命上限 +1，多 1 条命', w: 3 },
    hufu:       { name: '护身符', desc: '致命伤免死，回30%寿命（自动）', w: 2 },
    yaodan:     { name: '妖丹',   desc: '使用：功德+25', w: 2 },
    linglu:     { name: '灵露',   desc: '使用：灵力+5', w: 3 },
    jinchuang:  { name: '金疮药', desc: '保底加1条命 - 上限超5条加30%', w: 2 },
    dahuandan:  { name: '大还丹', desc: '回满寿命', w: 1 },
    gaoxiang:   { name: '高香',   desc: '使用：功德+60', w: 1 },
    lingye:     { name: '灵液',   desc: '使用：灵力+8', w: 2 },
    anshenxiang:{ name: '安神香', desc: '使用：妖气-2（倍率回落）', w: 2 },
    jinzhongfu: { name: '罡气符', desc: '使用：护盾+2（通常挡两次受击）', w: 2 },   // 2026-11-30 用户拍：金钟罩族改名护身罡气
    qingxinfu:  { name: '清心符', desc: '使用：解冰冻-石化-减速，1.5秒内免控', w: 2 },
    tianleifu:  { name: '天雷符', desc: '使用：天雷洗地，全场妖物受3×攻伤害', w: 1 },
    xisuidan:   { name: '洗髓丹', desc: '使用：寿命上限+1（本局）', w: 1 },
    zhuxingjiu: { name: '壮行酒', desc: '使用：本波伤害+25%', w: 2 },
    shenxingfu: { name: '神行符', desc: '使用：本关移速+20%', w: 2 },
    mihunxiang: { name: '迷魂香', desc: '使用：全场妖物减速4秒（妖王减半）', w: 2 },
  },
  bagCap(r) { return Origins.bagCap(r); },                 // 行囊阔绰命格 → 4 格（堆叠制里=可放几种）
  // ---- 堆叠制行囊（2026-12-17 用户拍「堆叠吧」）：r.items = {种类:颗数}，每类上限 CONFIG.ROGUE.BAG_STACK=99——「用了就没了」的格子制退役；bagNorm 把旧数组/外厂直塞一律归一 ----
  bagNorm(r) {
    if (Array.isArray(r.items)) { const o = {}; r.items.forEach(id => { if (id && this.ITEMS[id]) o[id] = (o[id] || 0) + 1; }); r.items = o; }
    if (!r.items) r.items = {};
    return r.items;
  },
  count(r, id) { return this.bagNorm(r)[id] || 0; },
  kinds(r) { const o = this.bagNorm(r); return Object.keys(o).filter(id => this.ITEMS[id] && o[id] > 0); },   // 插入序=捡到序
  add(r, id, n = 1) {
    const o = this.bagNorm(r);
    if (!o[id] && this.kinds(r).length >= this.bagCap(r)) return false;   // 新种类且格满=没处放（折功德走外层 randItem）
    o[id] = Math.min(CONFIG.ROGUE.BAG_STACK, (o[id] || 0) + n);
    return true;
  },
  take(r, id) {                                            // 无效果消耗一颗（护身符/房间侧先例）
    const o = this.bagNorm(r);
    if (!o[id]) return false;
    if (--o[id] <= 0) delete o[id];
    return true;
  },
  randItem(r, text) {                       // 得随机道具（按 w 加权）；满则折功德
    const pool = [];
    Object.keys(this.ITEMS).forEach(k => { for (let i = 0, n = this.ITEMS[k].w || 1; i < n; i++) pool.push(k); });
    const id = U.pick(pool);
    if (this.add(r, id)) return `${text}得【${this.ITEMS[id].name}】。`;
    const fold = Origins.has(r, 'tanpiao') ? 5 : 10;   // 貔貅：满囊折功德只有+5（desc承诺接线，2026-11-29 用户批）
    const gain = Math.round(fold * Talents.evMult(r));
    r.merit += gain;
    return `${text}行囊已满，折成功德 +${gain}。`;
  },
  use(r, id) {
    this.bagNorm(r);
    if (!r.items[id]) return null;
    let text = '';
    const debt = r.merit < 0;                            // 底层设定：功德为负=透支状态=回血道具锁死（任何模式适用；读狗开局欠400，还清自动解锁）
    const noHeal = () => `功德是负的，身体透支着，${this.ITEMS[id].name}也没用。`;   // 拒用句里丹名跟着手里的丹走（2026-12-05 用户令「其他直接修」：回春丹那句原样不变，金疮药/大还丹原先也说「回春丹也没用」）
    if (id === 'huichun') {
      if (debt) return noHeal();
      const extra = (Origins.has(r, 'yaoxiang') ? 1 : 0) + Talents.count(r, 16);  // 药力浑厚多补1条（2026-12-03 用户拍）+ 药匣多补1条/层（2026-12-10 用户拍 B 案接线，原「+30%」一命制没处安放）；满血时顶不进的部分照孤注邀局「超上限照涨」先例顶进上限
      const mh0 = Talents.maxHp(r), hp0 = r.hp;
      r.maxHpBonus += 1;                                 // 2026-12-03 用户拍「甲」：回血改实打实加命（原「回50%寿命」满血时白吃还谎报，1命人物永无用武之地）
      const after = hp0 + 1 + extra, mh1 = Talents.maxHp(r);
      if (after > mh1) r.maxHpBonus += after - mh1;
      r.hp = Math.min(Talents.maxHp(r), after);
      text = `回春化雾，寿命上限 +${Talents.maxHp(r) - mh0}，多 ${r.hp - hp0} 条命。`;   // 数永远按实际涨的报，不谎报
    } else if (id === 'yaodan') {
      r.merit += Math.round(25 * Talents.evMult(r));
      text = '药力化开，功德 +25。';
    } else if (id === 'linglu') {
      r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 5);
      text = '灵露入腹，灵力 +5。';
    } else if (id === 'jinchuang') {
      if (debt) return noHeal();
      const mh = Talents.maxHp(r), yx = Origins.has(r, 'yaoxiang') ? 1.5 : 1;   // 仙·药香：效力 +50%
      const heal = mh > 5 ? Math.max(1, Math.round(mh * 0.3 * yx)) : Math.max(1, Math.round(yx));   // 保底加1条命；寿命上限超5条改按30%回（6~7上限=2条，2026-12-08 用户拍）
      r.hp = Math.min(mh, r.hp + heal);
      text = `金疮药下肚，补${heal}条命。`;
    } else if (id === 'dahuandan') {
      if (debt) return noHeal();
      r.hp = Talents.maxHp(r);
      text = '大还丹入腹，寿命全满。';
    } else if (id === 'gaoxiang') {
      r.merit += Math.round(60 * Talents.evMult(r));
      text = '高香一炷，功德 +60。';
    } else if (id === 'lingye') {
      r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 8);
      text = '灵液入腹，灵力 +8。';
    } else if (id === 'anshenxiang') {
      r.yaoqi = Math.max(0, (r.yaoqi || 0) - 2);
      text = '安神香一点，妖气 -2（收益倍率回落）。';
    } else if (id === 'jinzhongfu') {
      r.shield = Math.min(Talents.shieldCap(r), (r.shield || 0) + 2);   // 盾顶=寿命上限一半（2026-11-27 用户拍3）
      text = '护身罡气护体，护盾 +2。';
    } else if (id === 'xisuidan') {
      r.maxHpBonus += 1;
      r.hp = Math.min(Talents.maxHp(r), r.hp + 1);       // 照升级先例补一颗当前心
      text = '洗髓伐毛，寿命上限 +1（本局）。';
    } else if (id === 'zhuxingjiu') {
      r._zhuxingWave = r.wave;                           // 本波有效，跨波自动失效（等值比较，无清理点）
      text = '酒壮怂人胆，本波伤害 +25%。';
    } else if (id === 'shenxingfu') {
      r._shenxingLayer = r.layer;                        // 本关有效，跨关自动失效
      text = '神行上路，本关移速 +20%。';
    } else return null;                                  // 清心/天雷/迷魂在 room.js 战斗现场结算
    if (--r.items[id] <= 0) delete r.items[id];          // 堆叠制：用一颗少一颗，嗑完整堆才空格
    if (Origins.has(r, 'taotie')) r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 1);   // 饕餮：吃什么都顺一口灵力
    return text;
  },

  // ---- 事件池 ----
  POOL: [
    {
      id: 'spring', title: '山涧灵泉',
      text: '林间小潭泛着微光，寒气沁人，潭底似有灵砂闪动。',
      choices: [
        { label: '捧水喝', fx: r => {
          const mh = Talents.maxHp(r), h = Math.round(mh * U.randInt(25, 40) / 100);
          r.hp = Math.min(mh, r.hp + h);
          return `清泉入腹，补${h}条命。`;
        } },
        { label: '灌壶水带走', fx: r => {
          if (Events.add(r, 'huichun')) return '你灌满水壶，凝成一枚【回春丹】。';
          r.merit += Math.round(30 * Talents.evMult(r));
          return '水壶已满，你收了潭边灵砂，功德 +30。';
        } },
      ],
    },
    {
      id: 'stele', title: '无名残碑',
      text: '半截石碑立在荒草间，碑文古朴，隐有剑意流转。',
      choices: [
        { label: '参悟碑文', fx: r => Events.randGongfa(r) },
        { label: '拓印卖钱', fx: r => { r.merit += Math.round(12 * Talents.evMult(r)); return '拓片卖给了收购的先生，功德 +12。'; } },
      ],
    },
    {
      id: 'elder', title: '云游老道',
      text: '一位老道坐在青石上打盹，葫芦里酒香四溢。',
      choices: [
        { label: '上前听道', fx: r => Events.randGongfa(r) },
        { label: '花功德买丹', fx: r => {
          if (r.merit < 10) return '功德不足，老道笑着摆了摆手。';
          r.merit -= 10;
          Events.add(r, 'huichun');
          Events.add(r, 'linglu');
          return '老道赠你【回春丹】与【灵露】。';
        } },
      ],
    },
    {
      id: 'merchant', title: '行脚妖商',
      text: '戴着斗笠的妖商挑着担子，口中念念有词："买丹咯——同行都是恩人，巴不得别人赚！"',
      choices: [
        { label: '花8功德买丹', fx: r => {
          if (r.merit < 8) return '功德不够，妖商把担子挑走了。';
          r.merit -= 8;
          let text = Events.randItem(r, '一手交钱一手交货，');
          if (Origins.has(r, 'sanjia')) text += Events.randItem(r, '老主顾还送一件——');   // 货比三家：买一送一
          return text;
        } },
        { label: '掀了它的摊子', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.2);
          r.hp = Math.max(1, r.hp - hurt);
          return Events.randItem(r, '妖物反噬咬了你一口（-' + hurt + '条命），但');
        } },
      ],
    },
    {
      id: 'graves', title: '荒山义冢',
      text: '累累坟茔间纸钱飘舞，似有低声呜咽。',
      choices: [
        { label: '焚香祭拜', fx: r => {
          r.merit += Math.round(8 * Talents.evMult(r));
          const mh = Talents.maxHp(r), h = Math.round(mh * 0.15);
          r.hp = Math.min(mh, r.hp + h);
          return `亡者安息，功德 +8，补${h}条命。`;
        } },
        { label: '搜寻遗物', fx: r => {
          if (Math.random() < 0.6) return Events.randItem(r, '你从旧棺中翻出一物，');
          r.merit += Math.round(4 * Talents.evMult(r));
          return '只有几枚铜钱，功德 +4。';
        } },
      ],
    },
    {
      id: 'brokensword', title: '崖前断剑',
      text: '半截断剑插在崖边石缝里，剑身刻着"不平"二字。',
      choices: [
        { label: '参悟剑意', fx: r => Events.randGongfa(r) },
        { label: '熔了卖钱', fx: r => { r.merit += Math.round(15 * Talents.evMult(r)); return '好钢！铁匠出的价不低，功德 +15。'; } },
      ],
    },
    {
      id: 'bell', title: '林中古钟',
      text: '一口铜钟半埋在藤蔓里，钟声能传出十里。',
      choices: [
        { label: '撞钟三响', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 3);
          r.merit += Math.round(4 * Talents.evMult(r));
          return '钟声涤荡心神，灵力 +3，功德 +4。';
        } },
        { label: '钟下默祷', fx: r => {
          const mh = Talents.maxHp(r), h = Math.round(mh * 0.2);
          r.hp = Math.min(mh, r.hp + h);
          return `心神安宁，补${h}条命。`;
        } },
      ],
    },
    {
      id: 'child', title: '迷路孩童',
      text: '一个孩子蹲在岔路口抽泣，说是与家人走散了。',
      choices: [
        { label: '送他回家', fx: r => {
          r.merit += Math.round(8 * Talents.evMult(r));
          Events.add(r, 'huichun');
          return `孩子家人千恩万谢，功德 +8，还赠了枚【回春丹】。`;
        } },
        { label: '径直走过', fx: r => {
          r.merit = Math.max(0, r.merit - 2);
          return '哭声在身后渐渐远去，你心中难安，功德 -2。';
        } },
      ],
    },
    {
      id: 'herb', title: '崖壁药圃',
      text: '崖壁上有人开垦的药圃，大小药株齐齐整整——守园的似乎不在。',
      choices: [
        { label: '只采小株', fx: r => {
          Events.add(r, 'huichun');
          return '你摘了株熟透的，得【回春丹】。';
        } },
        { label: '连大株拔走', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.15);
          r.hp = Math.max(1, r.hp - hurt);
          Events.add(r, 'huichun');
          Events.add(r, 'huichun');
          return `归途中被看园的妖鹊啄伤（-${hurt}条命），但得【回春丹】×2。`;
        } },
      ],
    },
    {
      id: 'cave', title: '妖穴洞口',
      text: '山壁上有个黑黢黢的洞口，隐约透出宝光，也透出腥风。',
      choices: [
        { label: '摸进去', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 4);
          r.merit += Math.round(10 * Talents.evMult(r));
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.1);
          r.hp = Math.max(1, r.hp - hurt);
          return `洞底有妖兽巢穴遗落的宝物：灵力 +4，功德 +10（-${hurt}条命）。`;
        } },
        { label: '绕开走', fx: r => '腥风太重，你掩鼻绕行。' },
      ],
    },
    {
      id: 'moon', title: '溪中月影',
      text: '夜色下溪水映着圆月，波光如练，四下寂静。',
      choices: [
        { label: '静坐悟道', fx: r => Events.randGongfa(r) },
        { label: '捧水洗伤口', fx: r => {
          const mh = Talents.maxHp(r), h = Math.round(mh * 0.25);
          r.hp = Math.min(mh, r.hp + h);
          return `月光似有凉意，补${h}条命。`;
        } },
      ],
    },
    {
      id: 'altar', title: '荒村香案',
      text: '破败村庄里只剩一座香案，供品竟还新鲜。',
      choices: [
        { label: '上香祈福（6功德）', fx: r => {
          if (r.merit < 6) return '功德不足，香炉冷冷清清。';
          r.merit -= 6;
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 5);
          return '香烟笔直上升，灵力 +5。';
        } },
        { label: '拿走供品', fx: r => {
          r.merit += Math.round(12 * Talents.evMult(r));
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.15);
          r.hp = Math.max(1, r.hp - hurt);
          return `供品值些钱，功德 +12——夜里却辗转难眠（-${hurt}条命）。`;
        } },
      ],
    },
    {
      id: 'crane', title: '仙鹤载客',
      text: '一只白鹤落在面前，俯身展翅，似邀你同游云海。远处的妖气浓得化不开。',
      choices: [
        { label: '稳飞几层', fx: r => {
          const n = U.randInt(1, 2);
          r.pendingJump = Math.max(1, r.layer + n);
          return `仙鹤振翅，青云直上——第 ${r.layer + n} 层在望！`;
        } },
        { label: '搏命远飞', fx: r => {
          if (Math.random() < 0.3) {
            const back = U.randInt(2, 3);
            r.pendingJump = Math.max(1, r.layer - back);
            return `妖风骤起，鹤鸣哀厉——你直坠 ${back} 层！`;
          }
          const up = U.randInt(3, 6);
          r.pendingJump = Math.min(CONFIG.diffOf(r).layers, r.layer + up);
          return `风雷相送，扶摇直上 ${up} 层——高处的妖，一下就能打死你！`;
        } },
      ],
    },
    {
      id: 'rift', title: '时空乱流',
      text: '脚下裂开一圈银色漩涡，吸力疯狂，不知通向何方。',
      choices: [
        { label: '听天由命', fx: r => {
          const delta = U.randInt(-3, 3);
          r.pendingJump = Math.max(1, Math.min(CONFIG.diffOf(r).layers, r.layer + delta));
          return `天旋地转——落地时已是第 ${r.pendingJump} 层。`;
        } },
        { label: '死死抓住地面', fx: r => {
          r.merit += Math.round(4 * Talents.evMult(r));
          return '漩涡散去，你惊出一身冷汗，功德 +4。';
        } },
      ],
    },
    {
      id: 'valley', title: '崖底幽谷', cond: r => r.layer >= 5,
      text: '一步踏空，你顺着崖缝滚进浓雾弥漫的谷底——似有宝光闪动，只是谷口高不可攀。',
      choices: [
        { label: '谷底寻宝再攀回', fx: r => {
          const back = U.randInt(1, 3);
          r.pendingJump = Math.max(1, r.layer - back);
          return Equip.gainOrMerit(r, r.layer, `谷底藏有前人遗物：`) + ` 你攀藤而上，回到第 ${r.pendingJump} 层。`;
        } },
        { label: '咬牙攀回原层', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.2);
          r.hp = Math.max(1, r.hp - hurt);
          return `指尖磨破，攀回崖顶（-${hurt}条命）。`;
        } },
      ],
    },
    {
      id: 'jade', title: '玉简传讯', cond: r => r.layer >= 3,
      text: '一枚玉简破空而至，悬在眼前刻下涟漪般的符纹，似乎记着一条登天梯的路。',
      choices: [
        { label: '照着玉简走一遭', fx: r => {
          if (Math.random() < 0.4) {
            const back = U.randInt(1, 2);
            r.pendingJump = Math.max(1, r.layer - back);
            return `符纹崩碎，气流反卷——你被卷回了 ${back} 层！`;
          }
          const up = U.randInt(2, 5);
          r.pendingJump = Math.min(CONFIG.diffOf(r).layers, r.layer + up);
          return `玉简引路，瞬息千里——直上 ${up} 层！`;
        } },
        { label: '收起玉简慢慢琢磨', fx: r => {
          r.merit += Math.round(8 * Talents.evMult(r));
          return '符纹入脑，隐隐有成，功德 +8。';
        } },
      ],
    },
    {
      id: 'canjuan', title: '残卷奇功', cond: r => r.layer >= 3,
      text: '崖壁裂缝里塞着半卷功法，字迹狂乱，页边批满朱砂小字："爽则爽矣，伤身伤神。"读罢只觉字字在理——听君一席话，多打十年工。',
      choices: [
        { label: '照着硬修（奇功带代价）', fx: r => Events.randShuang(r) },
        { label: '烧了取暖', fx: r => { r.merit += Math.round(8 * Talents.evMult(r)); return '火光一闪，纸灰打着旋落下。功德 +8。'; } },
      ],
    },
    {
      id: 'blood_stone', cat: 'risk', cond: r => r.layer >= 3, title: '血契石像',
      text: '荒径尽头立着一尊裂口石像，底座刻着两个凹槽：一个盛血，一个盛钱。',
      choices: [
        { label: '刻血换宝（-20%寿命）', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.2);
          r.hp = Math.max(1, r.hp - hurt);
          return Equip.gainOrMerit(r, r.layer, `血渗进石纹，凹槽里吐出一物（-${hurt}条命）：`);
        } },
        { label: '焚香还愿（-10功德，回30%寿命）', fx: r => {
          if (r.merit < 10) return '功德不足，石像闭目不理。';
          r.merit -= 10;
          const mh = Talents.maxHp(r), h = Math.round(mh * 0.3);
          r.hp = Math.min(mh, r.hp + h);
          return `石像睁眼，血槽泛光，补${h}条命。`;
        } },
      ],
    },
    {
      id: 'dice_yao', cat: 'risk', cond: r => r.layer >= 4, title: '猜匣妖摊',
      text: '山洞里支着张匣子摊，独眼妖商拍着木匣：「客官，猜一把？吃喝玩乐都是赔，只有猜匣有来回。」',
      choices: [
        { label: '我掏一包辣条 - 8功德（五五开）', fx: r => {
          if (r.merit < 8) return '本钱都不够，妖商斜眼看你。';
          if (Math.random() < 0.5) { r.merit += Math.round(14 * Talents.evMult(r)); return '匣盖揭开——开的是你猜的图案！功德 +14。'; }
          r.merit -= 8;
          return '匣盖揭开——妖商笑出了声。功德 -8。';
        } },
        { label: '出20功德猜一把 - 30%胜', fx: r => {
          if (r.merit < 20) return '妖商掂了掂你的钱袋：「不够格。」';
          if (Math.random() < 0.3) { r.merit += Math.round(50 * Talents.evMult(r)); return '大满贯！满桌妖物都静了。功德 +50。'; }
          r.merit -= 20;
          return '妖商收钱的手比你的眼睛还快。功德 -20。';
        } },
        { label: '不玩', fx: r => '你转身就走，身后飘来一声「怂」。妖商放下助人情结，尊重你的命运。' },
      ],
    },
    {
      id: 'lamp_elder', cat: 'luck', cond: r => r.layer >= 3, title: '灯油老人',
      text: '路边坐着个打盹的老人，脚边一盏油灯，火苗随山风忽明忽暗——像某种行情。',
      choices: [
        { label: '添灯油（-6功德，妖气-2）', fx: r => {
          if (r.merit < 6) return '老人抬了抬眼皮：「灯油，也涨价喽。」';
          r.merit -= 6;
          r.yaoqi = Math.max(0, (r.yaoqi || 0) - 2);
          return '灯苗窜高，又稳稳落下。你身上的贪气淡了些，妖气 -2（背着宝物的妖变少、奖励倍率回落）。［反转术式］';
        } },
        { label: '借火歇脚', fx: r => {
          const mh = Talents.maxHp(r), h = Math.round(mh * 0.1);
          r.hp = Math.min(mh, r.hp + h);
          return `老人往旁边挪了挪。火光烘着肩膀，补${h}条命。`;
        } },
      ],
    },
    {
      id: 'night_bazaar', cat: 'luck', title: '鬼市地摊',
      text: '深夜的山坳里亮着一排灯笼，摊主个个低着头，钱袋都摆在摊面最显眼的地方。',
      choices: [
        { label: '花功德换东西（-15功德）', fx: r => {
          if (r.merit < 15) return '摊主们头也不抬，你连价都问不动。';
          r.merit -= 15;
          return Equip.gainOrMerit(r, r.layer, '钱货两讫，灯笼下递来一件：');
        } },
        { label: '只逛不买', fx: r => '看了三家，什么都没买。有个摊主悄悄冲你点了点头。' },
      ],
    },
    {
      id: 'ferry', cat: 'jump', title: '渡口船夫',
      text: '河边泊着一条乌篷船，船夫披蓑戴笠：「过河还是赶路？我这船，快。」',
      choices: [
        { label: '付12功德，渡你一程', fx: r => {
          if (r.merit < 12) return '船夫摇摇头，把篙插回了水里。';
          r.merit -= 12;
          r.pendingJump = Math.min(CONFIG.diffOf(r).layers, r.layer + 1);
          return '船到岸时你多走了一关。回头，船已经进了雾里。';
        } },
        { label: '沿堤走', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 2);
          return '堤上风大，吹得人清醒。灵力 +2。';
        } },
      ],
    },
    {
      id: 'scarecrow', title: '田中稻草人',
      text: '山坳里一小片田，田中稻草人穿着件真人的衣裳，袖口还在随风摆。',
      choices: [
        { label: '鞠躬还礼', fx: r => {
          r.merit += Math.round(8 * Talents.evMult(r));
          return '衣摆无风自动，像朝你还了一礼。功德 +8。';
        } },
        { label: '剥衣卖钱', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.max(1, Math.round(mh * 0.1));
          r.hp = Math.max(1, r.hp - hurt);
          r.merit += Math.round(15 * Talents.evMult(r));
          return `衣裳到手，田里所有稻草人的头一齐转了过来。功德 +15，-${hurt}条命。`;
        } },
      ],
    },
    {
      id: 'post_station', title: '荒驿站',
      text: '荒废的驿站里灶膛居然是热的，柜台上压着半锭碎银和一行字：「替我看灶，别问为什么。」',
      choices: [
        { label: '替他看一夜灶', fx: r => {
          const mh = Talents.maxHp(r), h = Math.max(1, Math.round(mh * 0.15));
          r.hp = Math.min(mh, r.hp + h);
          r.merit += Math.round(6 * Talents.evMult(r));
          return `灶火烘了一夜，睡得出奇踏实。补${h}条命，功德 +6。`;
        } },
        { label: '翻柜台账本', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 4);
          return '账本记的全是过路人没敢问的事。灵力 +4。';
        } },
      ],
    },
    {
      id: 'mountain_imp', title: '山魈搬家',
      text: '一只矮小山魈扛着包袱赶路，见了你也不躲，只把包袱往身后藏了藏。',
      choices: [
        { label: '帮它扛一程', fx: r => {
          r.merit += Math.round(10 * Talents.evMult(r));
          return '它冲你咧嘴一笑，功德 +10。' + Events.randItem(r, '临别从包袱里摸出一件谢礼，');
        } },
        { label: '抢它的包袱', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.max(1, Math.round(mh * 0.1));
          r.hp = Math.max(1, r.hp - hurt);
          return `山魈哭得像漏了气的风箱，包袱倒是沉（-${hurt}条命）。` + Events.randItem(r, '翻到底有一件，');
        } },
      ],
    },
    {
      id: 'hanging_coffin', cond: r => r.layer >= 4, title: '悬棺栈道',
      text: '峭壁上一排悬棺，木桩朽了大半，栈道窄得只容侧身。',
      choices: [
        { label: '贴壁过，不动它们', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 3);
          return '棺缝里漏下来的风，比山风凉得多。灵力 +3。';
        } },
        { label: '撬开一口', fx: r => {
          if (Math.random() < 0.6) return Events.randItem(r, '棺中物保存完好，');
          r.merit += Math.round(4 * Talents.evMult(r));
          return '棺里空空，只有一层薄灰和半枚铜钱。功德 +4。';
        } },
      ],
    },
    {
      id: 'shadow_play', cond: r => r.layer >= 3, title: '皮影戏班',
      text: '幕布后有光影晃动，皮影演的是明日的你——被围、被咬、力尽。',
      choices: [
        { label: '赏12功德，请他们改改戏本', fx: r => {
          if (r.merit < 12) return '幕布后传来一声叹息，戏照演。';
          r.merit -= 12;
          return '幕后的手顿了顿，皮影转身拱手，戏文换了折。' + Events.randGongfa(r);
        } },
        { label: '转身不看', fx: r => '没看见，就当不会发生。' },
      ],
    },
    {
      id: 'herb_witch', title: '药妇的秤',
      text: '路旁卖药的老妇支着一杆小秤：「称称？我这秤，称得出你缺什么。」',
      choices: [
        { label: '买一束药草（-6功德）', fx: r => {
          if (r.merit < 6) return '老妇把秤一收：「没钱就别病。」';
          r.merit -= 6;
          if (Events.add(r, 'jinchuang')) return '老妇递来一束捆好的药草，正是【金疮药】。';
          r.merit += 6;
          return '行囊塞不下，老妇又把药收了回去，功德还你。';
        } },
        { label: '让她称一称', fx: r => {
          if (Math.random() < 0.5) {
            const mh = Talents.maxHp(r), h = Math.max(1, Math.round(mh * 0.25));
            r.hp = Math.min(mh, r.hp + h);
            return `秤杆稳稳落下。她说：「虚的。」药汤一碗下肚，补${h}条命。`;
          }
          return '秤杆翘了翘，她说：「你缺的不是药。」';
        } },
      ],
    },
    {
      id: 'thunder_wood', cat: 'risk', cond: r => r.layer >= 3, title: '雷击木',
      text: '一棵老树被雷劈开半边，焦黑的枝干里嵌着几颗发亮的果子。',
      choices: [
        { label: '捡雷果吃', fx: r => {
          const mh = Talents.maxHp(r);
          if (Math.random() < 0.5) {
            r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 5);
            return '雷气入腹，窍穴通明。灵力 +5。';
          }
          const hurt = Math.max(1, Math.round(mh * 0.05));
          r.hp = Math.max(1, r.hp - hurt);
          return `雷气还在果子里炸开（-${hurt}条命）。嘴里却泛起一丝回甘。`;
        } },
        { label: '削片焦木佩身', fx: r => Equip.gainOrMerit(r, r.layer, '焦木削成一片小牌，贴身戴上——') },
      ],
    },
    {
      id: 'old_well', cat: 'risk', title: '古井',
      text: '井台上绳痕深陷，井底隐约有水光，扔块石头下去，回声比预期慢半拍。',
      choices: [
        { label: '投5功德许愿', fx: r => {
          if (r.merit < 5) return '井底连回声都懒得给你。';
          r.merit -= 5;
          if (Math.random() < 0.5) return Events.randItem(r, '井水晃了晃，浮上来一件，');
          return '井水晃了晃，算是收下了。';
        } },
        { label: '捞井底的铜钱', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.max(1, Math.round(mh * 0.1));
          r.hp = Math.max(1, r.hp - hurt);
          r.merit += Math.round(10 * Talents.evMult(r));
          return `铜钱是沾了水的凉（-${hurt}条命）。功德 +10。`;
        } },
      ],
    },
    {
      id: 'night_watch', title: '守夜人',
      text: '山口的哨棚里坐着个打盹的守夜人，火盆只剩一点红。',
      choices: [
        { label: '替他添把火', fx: r => {
          r.merit += Math.round(8 * Talents.evMult(r));
          return '他没醒，火苗替他点了点头。功德 +8。';
        } },
        { label: '问他借近路', fx: r => {
          r.yaoqi = Math.min(CONFIG.ROGUE.YAO_CAP, (r.yaoqi || 0) + 1);
          r.merit += Math.round(20 * Talents.evMult(r));
          return '路是近了，你把不该惊动的东西也惊动了。功德 +20，妖气 +1（奖励倍率上浮）。';
        } },
      ],
    },
    {
      id: 'beggar_poet', title: '乞诗翁',
      text: '桥洞下坐着个衣衫褴褛的老者，正拿树枝在泥地上写诗，写了又抹，抹了又写。',
      choices: [
        { label: '蹲下读完', fx: r => {
          r.merit += Math.round(8 * Talents.evMult(r));
          return '最后一句被雨水泡烂了，你替他补上了。功德 +8。';
        } },
        { label: '舍10功德', fx: r => {
          if (r.merit < 10) {
            r.merit += Math.round(4 * Talents.evMult(r));
            return '老者笑笑：「那你听完就走吧，也是缘。」功德 +4。';
          }
          r.merit -= 10;
          return '老者从袖子里摸出个纸包——' + Events.randItem(r, '打开一看，');
        } },
      ],
    },
    {
      id: 'dangxin', title: '妖市当铺 - 当本源',
      text: '柜后的老妖咧着嘴：「本源也能当。代价嘛——嘿嘿，当出去的，可就长不回来了。」',
      cond: r => r.mode === 'lever' || r.mode === 'whale',   // 赌狗/氪佬限定（平民心太少，扣不起）
      choices: [
        { label: '当两条本源', fx: r => {
          r.maxHpBonus -= 2;
          r.hp = Math.min(r.hp, Talents.maxHp(r));
          r.merit += Math.round(180 * Talents.evMult(r));
          return '两条本源进了柜台，当票飘进钱袋。寿命上限 -2——长不回来了，功德 +180。';
        } },
        { label: '捂着胸口走人', fx: r => '你捂着胸口出去。老妖在背后笑：「还会回来的。」' },
      ],
    },
    {
      id: 'xuechou', title: '桌角骨签',
      text: '摊主收摊，桌角落下一支骨签没人收。签身刻着小字：「按指为誓，一命换一物。」',
      cond: r => r.mode === 'lever' || r.mode === 'whale',
      choices: [
        { label: '按指接签', fx: r => {
          r.maxHpBonus -= 1;
          r.hp = Math.min(r.hp, Talents.maxHp(r));
          r.stoneHave = (r.stoneHave || 0) + 2;   // 不给宝物：随机宝物可能带hpFlat词缀净赚心上限，白嫖洞（实测+15）——改奇石充能，血换灭杀爆发
          return '指腹一按，小字亮起，一颗温热的奇石滚了出来。（寿命上限 -1，长不回来；奇石 +2）';
        } },
        { label: '不碰它', fx: r => '骨签上的小字好像在笑。你没接。' },
      ],
    },
    {
      id: 'rengxin', title: '没人认领的赌注',
      text: '摊主一拍惊堂木：「前头客人押了枚丹药，三局没回来赎——按规矩，归你了。」',
      choices: [
        { label: '收下', fx: r => {
          r.maxHpBonus += 1;
          r.hp = Math.min(Talents.maxHp(r), r.hp + 1);   // 照洗髓丹先例补一颗当前心
          return '丹药下肚，寿命上限 +1，多 1 条命。';
        } },
        { label: '不接，来路不明', fx: r => '你没接。摊主把丹药收回匣子，接着开下一局。' },
      ],
    },
    {
      id: 'zhuanggu', title: '壮骨汤',
      text: '后厨老妖守着一锅浓汤：「喝了它，骨头扛打。」',
      choices: [
        { label: '喝一碗（灵力 -4）', fx: r => {
          if (r.shenli < 4) return '灵力不够，汤再香也只能咽口水。';
          r.shenli -= 4;
          r.maxHpBonus += 1;
          r.hp = Math.min(Talents.maxHp(r), r.hp + 1);
          return '汤入喉，骨头发暖。寿命上限 +1。';
        } },
        { label: '不喝', fx: r => '老妖撇撇嘴：「不喝拉倒，别挡着锅。」' },
      ],
    },
    {
      id: 'xuedangpu', title: '血当铺',
      text: '暗巷口挂着盏血红灯笼，掌柜敲着算盘：「活命也能典当。存我三条命，先拿走一大笔功德——后头遇上了，还能凭票来赎压箱底的货。」',
      cond: r => !r._pawnTag && r.hp >= 4,
      choices: [
        { label: '当3条命换功德', fx: r => {
          if (r.hp < 4) return '命不够当的（至少留 1 条命），掌柜把算盘拨回去。';
          r.hp -= 3;
          r._pawnTag = true;
          const gain = Math.round(240 * Talents.evMult(r));
          r.merit += gain;
          return `3 条命存进柜台，换来功德 +${gain} 和一张血红当票。掌柜笑眯眯：「后头碰上了，凭票来赎好货。」`;
        } },
        { label: '留着命走人', fx: r => '你把命攥紧走开。掌柜在灯笼下摇摇头：「有急用再来。」' },
      ],
    },
    {
      id: 'xuedangpu_redeem', title: '血当铺 - 凭票赎物',
      text: '那盏血红灯笼又出现在转角。掌柜从柜底托出个沉甸甸的红匣：「当票还在？拿 5 条命来，匣里的压箱底宝物归你。」',
      cond: r => !!r._pawnTag,
      choices: [
        { label: '付5条命赎宝物', fx: r => {
          if (r.hp < 6) return '命不够赎的（要留 1 条命），掌柜把红匣扣上了。';
          r.hp -= 5;
          r._pawnTag = false;
          const eq = Equip.roll(r.layer + 5, r);
          Equip.putOn(r, eq);
          return `当票化灰，5 条命换回【${eq.name}】（已装备）。` + Events.randItem(r, '掌柜顺手又塞给你一件零碎——');
        } },
        { label: '撕票不赎', fx: r => {
          r._pawnTag = false;
          return '你把当票撕成两半。掌柜笑笑：「也好，先前那三条命就归店里了。」';
        } },
      ],
    },
    {
      id: 'gouhun_duya', title: '勾魂猜灯',
      text: '路边鬼灯下支着张小桌，勾魂小鬼提着灯笼：「拿 2 条命比灯苗——赢，我多贴你 3 条命；输，连本带利扣 4 条。你这辈子，有没有为修仙拼过命？」',
      cond: r => r.hp >= 5,
      choices: [
        { label: '拿2条命比灯苗', fx: r => {
          if (r.hp < 5) return '本钱不够，小鬼摆手赶你走。';
          if (Math.random() < 0.45) {
            const after = r.hp + 3, mh = Talents.maxHp(r);
            if (after > mh) r.maxHpBonus += (after - mh);
            r.hp = after;
            return '灯苗窜得更高，你赢了！小鬼骂骂咧咧，你还是回了 3 条命。';
          }
          const lost = Math.min(r.hp - 1, 4);
          r.hp -= lost;
          return `灯苗矮了一截！小鬼一把抓走 ${lost} 条命，提灯溜了。`;
        } },
        { label: '不碰这局', fx: r => '你绕过鬼灯走开。小鬼在后头撇嘴：「胆小鬼。」' },
      ],
    },
  ],


  // ---- 妖谭池（v9 回归）：随机触发的志怪小事件，纯风味小收益，抉择照旧玩家亲手点 ----
  GUAIPool: [
    {
      id: 'guai_qiang', guai: true, title: '墙中磨牙声',
      text: '投宿的客舍里，墙壁深处传来细密的磨牙声，不紧不慢，像是有什么东西整夜没睡。',
      choices: [
        { label: '贴耳去听', fx: r => '声音沉进墙里，你却记住了一种奇异的韵律。' + Events.randGongfa(r) },
        { label: '蒙头睡去', fx: r => {
          const mh = Talents.maxHp(r), h = Math.min(1, Math.round(mh * 0.15));
          r.hp = Math.min(mh, r.hp + h);
          return `磨牙声竟成了摇篮曲，你睡得出奇安稳，回了一条命。`;
        } },
      ],
    },
    {
      id: 'guai_zhiren', guai: true, title: '纸人递信',
      text: '山道转角立着个纸人，双手捧着封信，信封上端端正正写着你的名字。',
      choices: [
        { label: '收下信', fx: r => { r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 4); return '信里只有一片干荷叶，清香入腹，灵力 +4。'; } },
        { label: '烧掉它', fx: r => { r.merit += Math.round(15 * Talents.evMult(r)); return '纸人化作青烟，烟里掉出一小锭银子，功德 +15。'; } },
      ],
    },
    {
      id: 'guai_jing', guai: true, title: '镜面多了一人',
      text: '荒宅玄关的铜镜蒙着灰。镜里的你身后，还站着另一个你，笑容和你一模一样。',
      choices: [
        { label: '回头对视', fx: r => { r.merit += Math.round(18 * Talents.evMult(r)); return '你与镜中人对视良久，它先败下阵去。这份镇定折成功德 +18。'; } },
        { label: '带走铜镜', fx: r => '铜镜入行囊的一瞬轻得反常。' + Events.randItem(r, '镜底夹层里藏着一件好东西——') },
      ],
    },
    {
      id: 'guai_deng', guai: true, title: '雾夜引路灯',
      text: '浓雾里飘着一盏白灯笼，不紧不慢在前方引路，从来不肯回头。',
      choices: [
        { label: '跟灯走一段', fx: r => {
          const n = U.randInt(1, 2);
          r.pendingJump = Math.min(CONFIG.diffOf(r).layers, r.layer + n);
          return `灯在岔路口停了停，替你多照出 ${n} 关好路。回头时灯已不见。`;
        } },
        { label: '让灯先走', fx: r => {
          const mh = Talents.maxHp(r);
          r.hp = Math.min(mh, r.hp + 1);
          return '你侧身让路，雾气忽然散开一角，月色入怀，回了一条命。';
        } },
      ],
    },
    {
      id: 'guai_yu', guai: true, title: '雨夜叩门',
      text: '破庙漏雨的夜里，门外传来叩门声，三下一停，天亮也不歇。',
      choices: [
        { label: '起身开门', fx: r => '门外无人，只有雨。你却在这场雨里听懂了些什么。' + Events.randGongfa(r) },
        { label: '蒙被数到天亮', fx: r => { r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 3); return '数到第九百九十七下，敲门声停了。心神竟前所未有地安定，灵力 +3。'; } },
      ],
    },
    {
      id: 'guai_yuan', guai: true, title: '怨戏台',
      text: '荒村戏台的锣鼓自己响了起来，台上戏子水袖翻飞，唱的竟是你今日进山的遭遇。',
      choices: [
        { label: '打赏叫好', fx: r => { r.merit += Math.round(15 * Talents.evMult(r)); return '你掷出一串铜钱。戏子朝你端端正正一拜，锣鼓声歇，功德 +15。'; } },
        { label: '听完这折戏', fx: r => { Events.add(r, 'huichun'); r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 3); return '戏到动人处你落下泪来。散场时手里多了枚【回春丹】，灵力 +3。'; } },
      ],
    },
    {
      id: 'guai_wedding', guai: true, title: '百鬼娶亲',
      text: '山道上忽然亮起一长串红灯笼，唢呐声由远及近——迎亲的队伍没有一个人有脚。',
      choices: [
        { label: '退到道旁让路', fx: r => {
          r.merit += Math.round(12 * Talents.evMult(r));
          return '轿帘掀开一角，冲你抛了颗喜糖。沾了喜气，功德 +12。';
        } },
        { label: '混进队伍讨喜酒', fx: r => Events.randItem(r, '喜酒入喉是温的。队伍散进雾里，你手里多出个红纸包，') },
      ],
    },
    {
      id: 'guai_ink', guai: true, title: '砚中画像',
      text: '荒学塾的砚台里，残墨自己洇开，画出了你的侧脸——比真实的你多了一道疤。',
      choices: [
        { label: '问它为何多画', fx: r => {
          r.merit += Math.round(10 * Talents.evMult(r));
          return '墨迹顿了顿，在画角题了两个字：防身。功德 +10。';
        } },
        { label: '把画收进怀里', fx: r => '墨像入怀的重量，像多背了一个人的命。' + Events.randGongfa(r) },
      ],
    },
    {
      id: 'guai_wellread', guai: true, title: '井底读书声',
      text: '半夜路过枯井，井底传来朗朗读书声，一句一顿，像在等人应和。',
      choices: [
        { label: '应了下半句', fx: r => '井底静了片刻，飘上来一句：「孺子可教。」' + Events.randGongfa(r) },
        { label: '拱手道别', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 3);
          return '读书声停了，井水映出一轮好月。灵力 +3。';
        } },
      ],
    },
    {
      id: 'guai_bridge', guai: true, title: '回头桥',
      text: '一座独木桥横在雾里，桥头木牌歪歪扭扭：「过桥莫回头。」',
      choices: [
        { label: '径直走过去', fx: r => {
          r.merit += Math.round(12 * Talents.evMult(r));
          return '身后脚步声跟了一路，落桥那刻全散了。功德 +12。';
        } },
        { label: '偏要回头', fx: r => {
          r.hp = Math.min(Talents.maxHp(r), r.hp + 1);
          return '你回头看见的，是自己来时的路。眼泪掉下去，胸口却热了。回了一条命。';
        } },
      ],
    },
    {
      id: 'guai_frost', guai: true, title: '霜花成字',
      text: '破屋的窗棂上，霜花一夜之间结成了字，笔画端正，是个「归」字。',
      choices: [
        { label: '照着描一遍', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 4);
          return '指尖过处霜花微融，一股暖意顺笔入了心神。灵力 +4。';
        } },
        { label: '呵气化开它', fx: r => {
          r.merit += Math.round(8 * Talents.evMult(r));
          return '霜字化成水痕，像谁替你叹了口气。功德 +8。';
        } },
      ],
    },
    {
      id: 'guai_watchman', guai: true, title: '哑更夫',
      text: '打更的梆子声在巷口响，更夫的嘴却一张一合不出声——他敲的不是更，是口信。',
      choices: [
        { label: '替他喊一嗓子', fx: r => {
          r.merit += Math.round(10 * Talents.evMult(r));
          return '你喊了声「天干物燥」，更夫深深一揖，梆子声轻快了。功德 +10。';
        } },
        { label: '陪他走一更', fx: r => {
          r.hp = Math.min(Talents.maxHp(r), r.hp + 1);
          return '一更走完，梆子声里你的脚步稳了很多。回了一条命。';
        } },
      ],
    },
    {
      id: 'guai_paper_bridge', guai: true, title: '铺满纸钱的桥',
      text: '桥面撒满纸钱，桥头石墩上搁着个缺口碗，碗沿磨得发亮——过桥的都放一枚。',
      choices: [
        { label: '放一枚铜钱（-8功德）', fx: r => {
          if (r.merit < 8) {
            r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 2);
            return '你摸了摸口袋，桥下的水声替你叹了口气。灵力 +2。';
          }
          r.merit -= 8;
          r.hp = Math.min(Talents.maxHp(r), r.hp + 1);
          return '走过桥，脚步轻得不像自己。回了一条命。';
        } },
        { label: '蹚水绕过去', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 2);
          return '鞋袜全湿，好在没惊动什么。灵力 +2。';
        } },
      ],
    },
    {
      id: 'guai_monkey', guai: true, title: '知祸福的白猴',
      text: '白猴守着一面「知祸福」幡，爪里攥把竹签，见了你就把签筒往你面前推了推。',
      choices: [
        { label: '抽一签（-5功德）', fx: r => {
          if (r.merit < 5) return '白猴把签筒收了回去，撇了撇嘴。';
          r.merit -= 5;
          if (Math.random() < 0.6) return Events.randGongfa(r);
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 4);
          return '签文都写着好话，猴子的笑也像真笑。灵力 +4。';
        } },
        { label: '只看不抽', fx: r => {
          r.merit += Math.round(4 * Talents.evMult(r));
          return '白猴百无聊赖，翻了个跟斗给你看。功德 +4。';
        } },
      ],
    },
    {
      id: 'guai_incense', guai: true, title: '树荫里的一炷香',
      text: '大槐树下立着座无名香炉，香灰新旧层叠。树影在地上画了个圈，圈里凉快得很。',
      choices: [
        { label: '续一炷香（-6功德）', fx: r => {
          if (r.merit < 6) return '香炉是旧的，你的口袋也是。';
          r.merit -= 6;
          r.yaoqi = Math.max(0, (r.yaoqi || 0) - 1);
          return '树影圈里坐了片刻，身上的贪气淡了。妖气 -1（奖励倍率回落）。';
        } },
        { label: '圈外歇脚', fx: r => {
          const mh = Talents.maxHp(r), h = Math.max(1, Math.round(mh * 0.1));
          r.hp = Math.min(mh, r.hp + h);
          return `圈外也有荫，只是没那么凉快。补${h}条命。`;
        } },
      ],
    },
    {
      id: 'guai_shadow', guai: true, title: '长出一截的影子',
      text: '灯下你的影子比外人多出一截，多出的那截在朝你摆手。',
      choices: [
        { label: '当没看见', fx: r => {
          r.merit -= 8;
          return '影子安静下来。你觉得兜里轻了，摸出来的铜钱少了几枚。功德 -8。';
        } },
        { label: '回头问它要什么（-10功德）', fx: r => {
          if (r.merit < 10) return '影子摆了摆手，像在说算了。';
          r.merit -= 10;
          return Events.randItem(r, '影子指了指你身后。你把带不动的行李留下，它递上来——');
        } },
      ],
    },
  ],

  // 门牌分类（v8：赌狗直话线索用）——luck 稳赚不赔 / risk 富贵险中求 / jump 跳层
  CAT: {
    spring: 'luck', stele: 'luck', elder: 'luck', bell: 'luck', child: 'luck',
    moon: 'luck', graves: 'luck', brokensword: 'luck', lamp_elder: 'luck',
    merchant: 'risk', herb: 'risk', cave: 'risk', altar: 'risk', canjuan: 'risk',
    blood_stone: 'risk', dice_yao: 'risk',
    crane: 'jump', rift: 'jump', valley: 'jump', jade: 'jump',
  },

  // 按 id 回灌完整事件对象（descriptor 快照只存 id：JSON 深拷会丢 choices[].fx 函数）
  byId(id) {
    return this.POOL.find(e => e.id === id) || this.GUAIPool.find(e => e.id === id) || null;
  },

  random(r) {
    r.seenEvents = r.seenEvents || [];
    const ok = e => (!e.cond || e.cond(r)) && !r.seenEvents.includes(e.id);
    const normal = this.POOL.filter(ok);
    const guai = this.GUAIPool.filter(ok);          // 妖谭池：15% 权重随机触发（v9 回归）
    const src = (guai.length && Math.random() < 0.15) ? guai
              : (normal.length ? normal : this.POOL.filter(e => !e.cond || e.cond(r)));
    const ev = U.pick(src);
    if (!ev.cat) ev.cat = this.CAT[ev.id] || 'luck'; // 门牌线索分类（赌狗直话）
    r.seenEvents.push(ev.id);
    return ev;
  },

  randomGuai(r) {                                     // 怪谈独抽：30波波间掉落用（见过的跳过，池尽回普通池）
    r.seenEvents = r.seenEvents || [];
    const unseen = this.GUAIPool.filter(e => !r.seenEvents.includes(e.id));
    return unseen.length ? U.pick(unseen) : this.random(r);
  },

  choose(r, ev, idx) {
    const text = ev.choices[idx].fx(r);
    if (Origins.has(r, 'jianduo')) { const g = Math.round(5 * Talents.evMult(r)); r.merit += g; return `${text}（见多识广，功德 +${g}）`; }   // 见多识广：事事长见识
    return text;
  },
};

;
// ----- js/content/equip.js -----
// ============================================================
// 装备系统 v7：五槽（武器/防具/饰品/面具/宝物）· 品阶随掉落层缩放
// 词缀复用 Talents 战斗钩子；同槽替换制；战力值统一出口
// ============================================================
const Equip = {
  SLOTS: {
    weapon:    '武器', armor: '防具', accessory: '饰品', mask: '面具', treasure: '宝物',
  },
  TIERS: ['凡品', '良品', '上品', '极品', '仙品'],
  TIER_COLOR: ['#9aa0b5', '#7fd4e8', '#7de89a', '#c8a2ff', '#ffd166'],
  // 读狗押局「直接买断」价表（按品阶，心结算；拍板：凡品1/良品2/上品4/极品8，仙品拍板表未列按同倍延伸）
  BUYOUT_HEARTS: [1, 2, 4, 8, 16],

  // 词缀池（fmt 用于面板显示；数值随品阶与掉落层缩放）
  // 12-04 用户拍「装备不能给寿命，只能加护盾层数，层数掉了无法恢复跟耐久一样」：hpFlat 词缀退役，
  // cutPct 从「每波回盾」改「护盾耐久」（一次性层数，掉了不回，随装备上身入池）
  AFFIX: {
    atkPct:    { name: '攻击', fmt: v => `攻击 +${v}%` },
    speedPct:  { name: '移速', fmt: v => `移速 +${v}%` },
    cutPct:    { name: '护盾耐久', fmt: v => `护盾耐久 +${Equip.shieldLayers(v)}层` },   // 1心制下受伤-%是空词条，2026-11-27转护盾（键名留旧防存档迁移）；2026-12-04 每波回盾改耐久盾
    cdPct:     { name: '冷却', fmt: v => `技能冷却 -${v}%` },
    atkIntPct: { name: '攻速', fmt: v => `攻速 +${v}%` },
    gainPct:   { name: '功德', fmt: v => `击杀功德获取 +${v}%` },
    vamp:      { name: '借寿', fmt: v => `击杀借寿 +${v}` },
    ccRes:     { name: '抗性', fmt: v => `受控时长 -${v}%` },
    // 宝物谱四键（2026-12-09 一物一效）：卡面句沿用天赋卡现役措辞（每层+N灵力/受击反伤/每波回盾），不新造词
    trWaveShield: { name: '回盾',  fmt: v => `每波回盾 +${v}层` },
    trLayerShenli:{ name: '层灵',  fmt: v => `每层+${v}灵力` },
    trThorn:      { name: '反伤',  fmt: v => `受击反伤 +${v}` },
    trDashCd:     { name: '步冷',  fmt: v => `闪身步冷却 -${v}%` },
  },
  SLOT_POOL: {
    weapon:    ['atkPct', 'atkIntPct', 'vamp'],
    armor:     ['cutPct', 'ccRes', 'speedPct'],   // hpFlat 退役（12-04），第三词条补移速（拿不准：备选=2词条防具）
    accessory: ['atkPct', 'speedPct', 'ccRes'],
    mask:      ['cdPct', 'atkPct', 'atkIntPct'],
    treasure:  ['gainPct', 'speedPct', 'ccRes'],   // 旧档词条宝物抬阶/评分还在用（2026-12-09 宝物改谱后 roll 不再走这里）
  },
  // 各词缀基值（品阶和层数在此基础上放大）
  BASE: { atkPct: 7, speedPct: 5, cutPct: 10, cdPct: 4, atkIntPct: 5, gainPct: 10, vamp: 2, ccRes: 10 },   // cutPct 4→10：耐久盾是一次性池子，基数放大

  // 宝物谱（2026-12-09 用户拍「宝物=一物一效功能件」设计案落地）：宝物槽不再掷随机词条，掉进宝物槽的从这张谱抽一件本局没拿过的。
  // 数据形状照旧（{slot,tier,name,affixes 单键单值}+谱号 tKey），stats()/宝物页/押局/旧档全走老路，零迁移。
  // 数值口径（审读#6/#7）：百分比件只随品阶放大 round(基数×(1+0.4×品阶))，不吃层系数（防仙品×7.2 通胀）；
  // 层数/灵力/反伤整数件按阶平表（防乘区把「+1层」吹成「+3层」、盾耐久超盾顶白给）。
  // 仙品档≈现役仙品单词条×1.5；玉如意攻速基数对齐武器池 5（宝物不压武器一头）。
  TREASURE: [
    { key: 'gainPct',       name: '聚宝囊', vals: [20, 28, 36, 44, 52] },   // 功德获取
    // 借寿（vamp）不得入谱（2026-12-09 sim 实证：邪修开局保底极/仙谱件，摇到借寿=每杀回 7~8 条命，3/8 种子打穿关10；
    // 旧世界借寿只活在武器池且评分压不过攻击词条、来得很晚，这道闸不许拆）——名额换缩地符（机动力防御向，锚点 room.js _dashCdCalc）
    { key: 'trDashCd',      name: '缩地符', vals: [20, 28, 36, 44, 52] },   // 闪身步冷却（_dashCdCalc 尾部消费）
    { key: 'speedPct',      name: '山河图', vals: [10, 14, 18, 22, 26] },   // 移速
    { key: 'ccRes',         name: '渡厄珠', vals: [20, 28, 36, 44, 52] },   // 受控时长（消费端 ccCutMult 已有 0.25 下限）
    { key: 'cutPct',        name: '乾坤袋', vals: [12, 16, 20, 28, 36] },   // 护盾耐久 raw（÷4=层数：+3/+4/+5/+7/+9 层平阶）
    { key: 'trWaveShield',  name: '舍利子', vals: [1, 1, 2, 2, 3] },        // 每波回盾（Talents.waveShield 尾部消费）
    { key: 'trLayerShenli', name: '长命锁', vals: [2, 3, 3, 4, 5] },        // 每层灵力（Talents.layerShenli 尾部消费）
    { key: 'cdPct',         name: '木鱼',   vals: [10, 14, 18, 22, 26] },   // 技能冷却
    { key: 'atkIntPct',     name: '玉如意', vals: [5, 7, 9, 11, 13] },      // 攻速
    { key: 'trThorn',       name: '铁蒺藜', vals: [2, 3, 4, 5, 6] },        // 受击反伤（Talents.thorn 尾部消费）
  ],

  // 护盾耐久：raw 值折层数（卡面/入池同一公式）
  shieldLayers(v) {
    return Math.max(1, Math.round((v || 0) / 4));
  },
  // 妖咒：妖物血淬炼的强词条+代价（极品/仙品掉落概率附加）——拿到它要掂量代价
  YAOZHU: [
    { curse: 'yaoRecv',     bonus: 'atkPct',    cname: '重伤', cfmt: () => `重伤：护盾禁用` },   // 1心制下受伤+%是空代价，2026-11-27改护盾禁用
    { curse: 'yaoMaxHpCut', bonus: 'atkPct',    cname: '虚弱', cfmt: v => `虚弱：寿命上限 -${v}%` },
    { curse: 'yaoSpeed',    bonus: 'atkIntPct', cname: '迟缓', cfmt: v => `迟缓：移速 -${v}%` },
    { curse: 'yaoCd',       bonus: 'atkPct',    cname: '硬直', cfmt: v => `硬直：技能冷却 +${v}%` },
    { curse: 'yaoGain',     bonus: 'gainPct',   cname: '厄运', cfmt: v => `厄运：击杀功德获取 -${v}%` },
    { curse: 'yaoShenli',   bonus: 'vamp',      cname: '贪婪', cfmt: v => `贪婪：每杀灵力 -${v}` },
  ],
  // 命名素材
  NAMES: {
    weapon:    ['青锋剑', '赤霞刀', '寒月枪', '裂山锏', '听雨剑'],
    armor:     ['玄龟甲', '云锦袍', '铁蓑衣', '蟒纹靠', '月白衫'],
    accessory: ['灵玉环', '护心镜', '赤绳结', '碧霞佩', '铃铛'],
    mask:      ['傩戏面', '狐面', '夜枭面', '笑罗刹', '鬼趣面'],
    treasure:  ['聚宝囊', '紫金葫', '山河图', '渡厄珠', '乾坤袋'],
  },

  // 品阶掷取：层数把高品质概率逐步抬高
  rollTier(layer) {
    const adv = Math.min(40, layer * 0.8);
    const w = [
      Math.max(8, 55 - adv),
      25 + adv * 0.30,
      12 + adv * 0.35,
      6 + adv * 0.20,
      2 + adv * 0.15,
    ];
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; }
    return 0;
  },

  // 掉落一件装备（品阶/词缀值随掉落层缩放；极品+25%概率妖咒附加；宝物槽走谱不走词条）
  roll(layer, r) {
    const tier = this.rollTier(layer);
    const slot = U.pick(Object.keys(this.SLOTS));
    if (slot === 'treasure') return this.rollTreasure(tier, r);   // 宝物=一物一效（2026-12-09），妖咒随词条一并退役
    const pool = this.SLOT_POOL[slot];
    const nAff = 1 + (tier >= 2 ? 1 : 0) + (tier >= 4 ? 1 : 0);   // 上品2词条、仙品3词条
    const picks = pool.slice(0, nAff);
    const layerK = 1 + 0.03 * (Math.min(layer, 60) - 1);           // 60层后不再膨胀
    const affixes = {};
    picks.forEach(k => {
      affixes[k] = Math.round(this.BASE[k] * (1 + 0.4 * tier) * layerK);
    });
    let yaozhu = null;
    if (tier >= 3 && Math.random() < 0.25) {
      const y = U.pick(this.YAOZHU);
      const bv = Math.round(this.BASE[y.bonus] * (1 + 0.4 * tier) * layerK * 1.8);   // 强词条：1.8倍
      affixes[y.bonus] = (affixes[y.bonus] || 0) + bv;
      yaozhu = { curse: y.curse, val: 8 + 2 * tier, name: y.cname };
    }
    const name = `${this.TIERS[tier]}·${yaozhu ? '妖咒·' : ''}${U.pick(this.NAMES[slot])}`;
    return { slot, tier, name, affixes, yaozhu };
  },

  // 抽一件谱上宝物：本局没拿过的优先（r 不传=不排重，离线模拟等老签名兼容）；谱见齐后全谱重抽允许复得。
  // 记账不在 roll（开局送件的重掷循环会烧谱，2026-12-09 审读#2）：上身 putOn / 折功德 gainOrMerit 两处才算「见过」。
  rollTreasure(tier, r) {
    const seen = (r && r._trSeen) || [];
    let pool = this.TREASURE.filter(t => !seen.includes(t.key));
    if (!pool.length) pool = this.TREASURE;
    const t = U.pick(pool);
    return { slot: 'treasure', tier, tKey: t.key, name: `${this.TIERS[tier]}·${t.name}`, affixes: { [t.key]: t.vals[tier] } };
  },

  // 同槽战力粗评分（自动换装与对比用）
  score(item) {
    if (!item) return -1;
    if (item.tKey) return 20 + item.tier * 8;   // 谱件按品阶单标尺：效果随品阶单调，mode_sim/挂机自动装同吃这把尺（2026-12-09）
    const a = item.affixes;
    return (a.atkPct || 0) * 3 + (a.speedPct || 0) * 1.5 +
           (a.cutPct || 0) * 2 + (a.cdPct || 0) * 2 + (a.atkIntPct || 0) * 1.5 +
           (a.gainPct || 0) * 1 + (a.vamp || 0) * 2 + (a.ccRes || 0) * 1 + (item.yaozhu ? 6 : 0);   // ccRes 原先漏计，顺手补上
  },

  // 穿戴（同槽替换，返回被换下的旧件或 null）；护盾耐久词缀当场入池——12-04 用户拍「层数掉了无法恢复跟耐久一样」：
  // 耐久池本局只出不进（换装不退已入池层数，旧件没吸收完的部分视作赠出），上身立刻挂到当前盾上
  putOn(run, item) {
    run.equip = run.equip || {};
    const old = run.equip[item.slot] || null;
    run.equip[item.slot] = item;
    if (item.tKey) (run._trSeen = run._trSeen || []).push(item.tKey);   // 谱件上身即记「见过」——开局/押局/馈赠/转世五条产宝路全过这里（2026-12-09）
    const v = (item.affixes || {}).cutPct || 0;
    if (v > 0) {
      const layers = this.shieldLayers(v);
      run._eqShieldLeft = (run._eqShieldLeft || 0) + layers;
      run.shield = Math.min(Talents.shieldCap(run), (run.shield || 0) + layers);
    }
    return old;
  },

  // 旧存档迁移：hpFlat(寿命上限)词缀退役（12-04 用户拍「装备不能给寿命」）——按 6:1 折成护盾耐久（cutPct 4点=1层：52寿命→9层）
  migrate(item) {
    const a = item && item.affixes;
    if (a && a.hpFlat) {
      a.cutPct = (a.cutPct || 0) + Math.max(1, Math.round(a.hpFlat / 6)) * 4;
      delete a.hpFlat;
    }
    return item;
  },

  // 五槽词缀汇总（Talents 各钩子从这里取；妖咒反噬值也在此并入）
  stats(run) {
    const out = {};
    for (const item of Object.values(run.equip || {})) {
      if (item.yaozhu) out[item.yaozhu.curse] = (out[item.yaozhu.curse] || 0) + item.yaozhu.val;
      for (const [k, v] of Object.entries(item.affixes || {}))
        out[k] = (out[k] || 0) + v;
    }
    const hx = run && run._hex;                         // 诅咒妖限时诅咒（8秒）：与穿戴妖咒同一通道，六处消费者自动生效
    if (hx && hx.until > performance.now()) out[hx.key] = (out[hx.key] || 0) + hx.val;
    return out;
  },

  // 装备每波回盾已退役（12-04 用户拍：装备盾改耐久，掉了不回）——每波回盾只剩命格/天赋侧 Talents.waveShield

  // 战力值（HUD 显示用）
  power(run) {
    return Math.round(Talents.atk(run) * 2.5 + Talents.maxHp(run) * 0.6);
  },

  // 掉落结算：比当前槽位强则自动穿上，否则折功德（返回结果文字）；谱件只有「同件升阶」才自动换——不同宝物各是各的被动，
  // 替谁留谁不替玩家做主（2026-12-09）；折功德也算「见过」，防谱见齐前同一件反复掉（审读#11）
  gainOrMerit(r, layer, text = '') {
    const item = this.roll(layer, r);
    const cur = (r.equip || {})[item.slot];
    const isTr = item.slot === 'treasure';
    const up = isTr
      ? (cur
        ? (cur.tKey
          ? (cur.tKey === item.tKey && item.tier > cur.tier)
          : this.score(item) > this.score(cur))               // 旧档词条宝物在位：照旧评分比，赢得过就换
        : true)
      : (!cur || this.score(item) > this.score(cur));
    if (up) {
      this.putOn(r, item);
      return `${text}捡到【${item.name}】并装备（${this.affixText(item)}）。`;
    }
    const m = 8 * (item.tier + 1);
    r.merit += m;
    if (item.tKey) (r._trSeen = r._trSeen || []).push(item.tKey);
    const sameT = isTr && cur && cur.tKey === item.tKey;
    return `${text}捡到【${item.name}】，${sameT ? '身上已有这件宝物' : '身上已经有更好的了'}，折成功德 +${m}。`;
  },

  // 读狗押局「加注抬阶」：品阶+1 重掷词条（槽位与名号不动；词条按新品阶同 roll 口径重掷，含妖咒掷取）
  raiseTier(item, layer) {
    if (item.tKey) {   // 谱件抬阶：同一件变大（品阶+1 按谱表取值），不重掷不出咒（2026-12-09 一物一效）
      const t = this.TREASURE.find(x => x.key === item.tKey);
      const tier = Math.min(this.TIERS.length - 1, item.tier + 1);
      if (t) return { slot: item.slot, tier, tKey: item.tKey, name: `${this.TIERS[tier]}·${t.name}`, affixes: { [item.tKey]: t.vals[tier] } };
    }
    const tier = Math.min(this.TIERS.length - 1, item.tier + 1);
    const pool = this.SLOT_POOL[item.slot];
    const nAff = 1 + (tier >= 2 ? 1 : 0) + (tier >= 4 ? 1 : 0);   // 上品2词条、仙品3词条（同 roll）
    const layerK = 1 + 0.03 * (Math.min(layer, 60) - 1);
    const affixes = {};
    pool.slice(0, nAff).forEach(k => {
      affixes[k] = Math.round(this.BASE[k] * (1 + 0.4 * tier) * layerK);
    });
    let yaozhu = null;
    if (tier >= 3 && Math.random() < 0.25) {
      const y = U.pick(this.YAOZHU);
      const bv = Math.round(this.BASE[y.bonus] * (1 + 0.4 * tier) * layerK * 1.8);   // 强词条：1.8倍（同 roll）
      affixes[y.bonus] = (affixes[y.bonus] || 0) + bv;
      yaozhu = { curse: y.curse, val: 8 + 2 * tier, name: y.cname };
    }
    const base = item.name.split('·').pop();     // 「极品·妖咒·青锋剑」→「青锋剑」：抬阶不换名号
    return { slot: item.slot, tier, name: `${this.TIERS[tier]}·${yaozhu ? '妖咒·' : ''}${base}`, affixes, yaozhu };
  },

  affixText(item) {
    const parts = Object.entries(item.affixes)
      .map(([k, v]) => this.AFFIX[k].fmt(v));
    if (item.yaozhu) {
      const y = this.YAOZHU.find(x => x.curse === item.yaozhu.curse);
      if (y) parts.push(y.cfmt(item.yaozhu.val));
    }
    return parts.join('，');
  },
};

;
// ----- js/game/rogue.js -----
// ============================================================
// 肉鸽 Run 状态机：层/房间流转、门选择、精英房配置、事件、结算
// ============================================================
const Rogue = {
  run: null,

  startRun(cls, diff, mode) {
    mode = CONFIG.ROGUE.MODES[mode] ? mode : 'normal';
    this.run = {
      cls, lv: 1, xp: 0,
      diff: diff || 'fanjian',                   // 难度档（凡间30/修罗60/地狱100，菜单选难度入口传入）
      mode,                                      // 模式（v8：普通/氪佬/网贷/杠杆）
      mobMult: CONFIG.ROGUE.MODES[mode].mobMult || 1,   // 妖物血量轴（仙二代3血厚/邪修4血薄×刀补2.5——2026-12-04 三模式人设）
      mobSpd: CONFIG.ROGUE.MODES[mode].mobSpd || 1,     // 妖物移速轴（仙二代0.75慢/邪修1.4快/散修1正常——2026-12-04 用户拍三模式人设）（邪修前4关走 CONFIG.ROGUE.MODES.lever.ramp 逐关爬到这个值）
      atkIntMult: CONFIG.ROGUE.MODES[mode].atkIntMult || 1,   // 妖物攻频轴（邪修×0.6咬得更勤——2026-12-04 用户拍「攻击频次高」）（邪修前4关走 ramp 逐关收到这个值）
      hp: CONFIG.ROGUE.MODES[mode].hearts, maxHpBonus: 0,   // 心数按难度分化；读狗20实心=血=赌桌唯一的钱（关末不回满）
      merit: CONFIG.ROGUE.MODES[mode].startMerit || 0, shenli: CONFIG.ROGUE.SKILL_SHENLI, contract: null,   // 开局送10灵力=进场就能放一发技能（2026-12-03 用户拍「开局送」），之后杀妖回；读狗欠债-99999进场（还不清）；契：过第1关三选一（典当契/借据/杠杆书）；底层规则：功德为负=透支=回血道具锁死；氪佬每帧钳制恒不为负
      origin: null,                              // 开局命格（天定抽取，不可选）
      origin2: null,                             // 连锁命格（天命垂青类）
      originRerolled: false,                     // 命格重玩：过20层一次机会
      wave: 1,                                   // 单图30波：当前波数（关=ceil(波/3)，第30波=终关妖王）
      stoneHave: 0,                              // 天降奇石：已收集数（每波随机掉，走过去摸）
      stoneNeed: U.randInt(CONFIG.ROGUE.STONE.min, CONFIG.ROGUE.STONE.max),   // 本轮集满所需（3~4随机，清屏后重掷；2026-12-15 用户拍「3-4颗就能发动」，原3~6）
      talents: {},
      gongfa: [], items: {}, seenEvents: [],     // 功法 / 道具（堆叠制{种类:颗数}，2026-12-17 用户拍「堆叠」）/ 已见事件
      equip: {},                                 // 装备五槽 {weapon,armor,accessory,mask,treasure}
      pendingJump: null,                         // 奇遇跳层目标（room 结算用）
      layer: 1, kills: 0, pendingPicks: 0,
      layerState: null,
      ambushMerit: 0, _tidieLayer: 0,            // 禁忌·替死：本层已发动标记
      shield: 0,                                 // 护身罡气：先吃盾再掉命（词条/罡气符给的护盾，1层=挡1条命）
      yaoqi: 0,                                  // 妖气：总台选「继续深入」+1，波间保底倍率 +0.1/点（贪欲温度计）
      _pledgeLeft: CONFIG.ROGUE.PLEDGE_MAX,      // 押血抵半：每局限用次数
      _waveBet: 0,                               // 押波注：目标波号（该波波间保底 ×2；终关波30不算兑现）
      _sancaiLeft: 5,                            // 禁忌·梭哈：总台深入后功德散一半，每局最多5次
      branch1: null, branch2: null,              // 转职：10层一转(fu符修/gui鬼仙)、30层二转流派
      _guiSouls: 0,                              // 养鬼：击杀积魂（放鬼爆发）
    };
    Save.data.midrun = null;                     // 新开局作废旧续玩档
    Save.flush();
    Codex.beginRun();                            // 局内图鉴新录跟踪（死亡即进展）
    this._enterLayer(1);
  },

  _layerCounts(layer) {
    const c = CONFIG.layerCfg(layer);
    return { combat: c.combatRooms, elite: c.eliteRooms, event: c.eventRooms, chest: c.chestRooms, boss: c.bossRooms };
  },

  // ---- 单图30波 ----
  waveStage(wave) { return Math.min(10, Math.ceil(wave / 3)); },   // 关=3波（1-3自爆/4-6陨石/…/28-30终关）
  isFinalWave(wave) { return wave >= 30; },
  // 每波讨伐配额：平民基准每3波+1（波1=5 → 波28-29=13），波与波之间肉眼可见地涨；再乘 spawnMult 与 quotaGrowth——
  // 卡奴/读狗配额几何级抬升（2026-11-25 用户令「压迫感不够足」）：卡奴×1.025^波（波30≈29只）、读狗1.15底×1.045^波（波30≈58只；2026-12-04 用户拍A+B从1.03底/36只加压）；氪佬/平民不挂生长恒定；祸福相依：事收益翻倍的代价是每波多杀一只
  waveQuota(wave, layer) {
    const md = CONFIG.ROGUE.MODES[this.run && this.run.mode];
    const base = (4 + Math.ceil(wave / 3)) * ((md && md.spawnMult) || 1) * (md && md.quotaGrowth ? Math.pow(md.quotaGrowth, wave - 1) : 1);
    const firstOfLayer = (wave - 1) % 3 === 0 && Origins.has(this.run, 'shunfeng') ? 2 : 0;   // 顺风局：每层第一波少杀2只
    let q = Math.max(1, Math.round(base) - firstOfLayer + (Origins.has(this.run, 'huofu') ? 1 : 0));
    if (layer && this.run && this.run.mode === 'normal' && layer <= 3) q = Math.max(2, Math.round(q * 0.8));   // 平民前三关减压（2026-12-03 用户拍「稍微小心一点不会死」）：杀满开门的配额 -20%，关4起恢复
    return q;
  },
  waveSpeedMult(wave) { return 1 + 0.03 * (wave - 1); },   // 波次提速：每波+3%（波30≈1.87倍；2026-12-03 用户拍「后期整体加压」从+2%加陡，前期波数小几乎无感，难度差照旧走 mobMult 属性差）
  waveHpMult(wave) { return Math.pow(1.035, wave - 1); },   // 波次血量：每波×1.035（波30≈2.7倍；2026-12-03 用户拍「后期整体加压」从×1.025加陡）；隐藏曲线不上屏（2026-11-29 用户拍）

  shenliCap(r) {
    const lv = (r && r.lv) || 1;
    return CONFIG.ROGUE.SHENLI_CAP + Math.max(0, lv - 1) * (CONFIG.ROGUE.SHENLI_CAP_PER_LV || 0)   // 初始 20，每升 1 级灵力上限 +2（2026-12-09 用户拍）
      + 12 * ((r && Talents.count(r, 80)) || 0);   // 灵海（批2新卡80）：灵力上限+12/层——「攒的容器」
  },

  _enterLayer(layer) {
    const r = this.run;
    r.layer = layer;
    r.layerState = { remaining: this._layerCounts(layer), combatCleared: 0, eliteUsed: false };
    r.shenli = Math.min(this.shenliCap(r), r.shenli + Talents.layerShenli(r));
    Origins.onLayerStart(r);                        // 不堕轮回：进新层回血
    {   // 随缘：每关随机激活一条未拥有的天赋（本关有效，关界重摇）
      if (Talents.tempOn(r)) {
        const pool = Talents.DATA.filter(t => !t.junk && !t.growth && t.tier <= 2 && !t.branch && Talents.count(r, t.id) === 0);
        if (pool.length) {
          const t = U.pick(pool);
          if (r._tempTalent !== t.id) { r._tempTalent = t.id; r._tempFresh = true; }
        }
      } else r._tempTalent = null;
    }
  },


  enterRoom(type, door) {
    const r = this.run, ls = r.layerState;
    if (type === 'tutorial') return { type: 'tutorial', layer: r.layer, quota: 0, mobs: [] };   // 教学关：不刷怪不动账（2026-12-08 用户拍「第一关前练四种操作」），波数/房间余额都不碰
    ls.remaining[type]--;
    if (type === 'combat') ls.combatCleared++;
    const C = CONFIG.layerCfg(r.layer);

    if (type === 'combat') {
      // 讨伐配额房：cfg 带配额，首波先进场（序章首波只来1-2只），后续波由 room 按 spawnInt 补
      const mobs = this.spawnWave(r.layer, Math.min(C.waveStart || C.waveSize, C.waveSize, C.killQuota, C.spawnCap));
      // 新行为首秀保底：解锁层首间战斗房必出1只新妖（池子对了也可能连几房看不见）
      const b = C.behav;
      if (b && ls.combatCleared === 1) {
        const debut = b[0] === r.layer ? 'bomb' : b[1] === r.layer ? 'shielder' : b[2] === r.layer ? 'summoner' : null;
        if (debut && !mobs.some(m => m.variant === debut) && mobs.length)
          mobs[U.randInt(0, mobs.length - 1)] = { variant: debut, skin: this._skin(debut, r.mode === 'normal' && r.layer <= 3), debut: true };   // 首秀保底同吃变种限流（不然保底那只能绕过每波3只的口子）
      }
      return { type, layer: r.layer, quota: C.killQuota, mobs };
    }
    if (type === 'boss') {
      if (!C.isBossLayer) {                          // 普通层终点：无名守关妖
        const variant = U.pick(C.mobPool);
        return { type: 'boss', layer: r.layer, mobs: [{ variant, skin: this._skin(variant), elite: false, miniboss: true }] };
      }
      // 妖王层：凡间按 bossAt 位次取名册（3层蛇/6层虎/10层终极赢家），旧难度档照 5/10/…/95 节奏
      const at = CONFIG.DIFFS[r.diff] && CONFIG.DIFFS[r.diff].bossAt;
      const idx = at
        ? Math.min(CONFIG.ROGUE.BOSS_LIST.length, at.indexOf(r.layer) >= 0 ? at.indexOf(r.layer) + 1 : at.length + 1)
        : Math.min(CONFIG.ROGUE.BOSS_LIST.length, Math.max(1, Math.round(r.layer / CONFIG.ROGUE.BOSS_EVERY)));
      return { type: 'boss', layer: r.layer, mobs: [], boss: true, bossIdx: idx };
    }
    if (type === 'event') {
      // 事件掷门时已拍死（descriptor 带 ev.id）：进门按 id 回灌完整对象，刷新续档不重摇（磨牙声不会变药圃）
      const ev = door && door.evId ? Events.byId(door.evId) : Events.random(r);
      return { type: 'event', layer: r.layer, ev, evId: ev.id };
    }
    if (type === 'chest') return { type: 'chest', layer: r.layer };
    return { type: 'combat', layer: r.layer, mobs: [{ variant: 'green', elite: false }] };
  },

  // 妖物随机皮肤（行为组池里抽；池缺失/素材未接则 undefined → 矢量兜底）；noVar=只要本体皮（变种限流用）
  _skin(variant, noVar) {
    const pool = CONFIG.ROGUE.MOB_SKINS[variant];
    if (!pool || !pool.length) return undefined;
    if (noVar) {
      const base = pool.filter(s => !String(s).endsWith('_d'));
      if (base.length) return U.pick(base);
    }
    return U.pick(pool);
  },

  // 生成一批妖物（波次刷怪共用）：变体按层池抽；精英由房间定额指派（防随机掉包感）
  spawnWave(layer, n, modes) {
    const C = CONFIG.layerCfg(layer);
    const pool = modes ? C.mobPool.filter(v => {                     // 场上特殊模式≤4家（用户令）：模式集外的特殊怪不出
      const b = CONFIG.ROGUE.MOBS[v] && CONFIG.ROGUE.MOBS[v].behavior;
      return !b || modes.indexOf(v) >= 0;
    }) : C.mobPool;                                                  // 蝴蝶效应绝迹过滤退役（2026-12-17 用户改口径「不影响再次刷新出该类怪物」）
    const vCap = this.run && (this.run.mode === 'normal' || this.run.mode === 'whale') && layer <= 3 ? 3 : 99;   // 平民/仙二代前三关变种限流（2026-12-03 用户拍「变种怪前三关最多每波出三个。血量太厚了影响平衡」；2026-12-17 用户「仙二代开局变种打起来太慢」同享：控量+开局降血双管——bz 档单价不动，超额的直接褪回本体皮）
    const spShare = this.run ? CONFIG.layerRamp(CONFIG.ROGUE.MODES[this.run.mode], 'special', layer, null) : null;   // 邪修前两关特殊怪占比（2026-12-12「看着疯但能过」批）：spawnWave 原是池内等概率，关2 通用池「绿/红/自爆/分裂」一半是一口两条的特殊怪——散修一波杀四五只不显，邪修一波十五六只就是七八只；曲线给了 special 就按占比先分特殊/普通再各抽各的（没给=原样等概率，别的模式别的关零影响）
    const spList = spShare != null ? pool.filter(v => CONFIG.ROGUE.MOBS[v] && CONFIG.ROGUE.MOBS[v].behavior) : null, nmList = spList ? pool.filter(v => !spList.includes(v)) : null;
    const list = [];
    let vN = 0;
    for (let i = 0; i < n; i++) {
      const variant = spList ? ((spList.length && Math.random() < spShare) ? U.pick(spList) : U.pick(nmList.length ? nmList : spList)) : U.pick(pool);
      const skin = this._skin(variant, vN >= vCap);
      if (skin && String(skin).endsWith('_d')) vN++;
      list.push({ variant, skin });
    }
    return list;
  },

  // ---- v8 赌桌出口（功德统一走收支口；押血是玩家签字的账，不走护盾/替死链） ----
  leverMult(r) { return r.mode === 'lever' ? (CONFIG.ROGUE.MODES.lever.rewardMult || 3) : 1; },
  gainMerit(r, n) { r.merit += Math.max(0, Math.round(n * this.leverMult(r) * (r.contract === 'leverage' ? CONFIG.ROGUE.CONTRACTS.leverage.meritMult : 1) * (r._vowGain || 1))); },   // 杠杆书：功德奖励再×1.5（用户定）；心魔誓言【不入轮回】等：本局功德获取 +X%（2026-12-07 用户拍）
  spendMerit(r, n, allowDebt) {                       // allowDebt=读狗闸口赊账专用：不够也扣，欠得更深（用户拍板「庄家巴不得你欠更多」）
    n = Math.round(n);
    if (!allowDebt && r.merit < n) return false;
    r.merit -= n;
    return true;
  },
  stakeHp(r, n) {
    n = Math.round(n);
    if (n <= 0 || r.hp <= 1) return false;           // 就剩一口气时不许押（也没法押）
    r.hp = Math.max(1, r.hp - n);
    return true;
  },
  yaoMult(r) { return 1 + CONFIG.ROGUE.YAO_PER * Math.min(r.yaoqi || 0, CONFIG.ROGUE.YAO_CAP); },
  // 闸口：清完这几波想继续深入，先交买路钱（付不起可押血抵半，再不行只能收手=到头）；波键读 TOLL_WAVES，杠杆档闸费同倍放大
  gateFor(r) {
    const gi = CONFIG.ROGUE.TOLL_WAVES.indexOf(r.wave);
    return gi >= 0 ? { index: gi, wave: r.wave, toll: Math.round(CONFIG.ROGUE.TOLL[gi] * this.leverMult(r)) } : null;
  },

  // 天命所归（金阶心法 63）：只在最后一关生效——妖王只剩 1 滴血（2026-12-05 用户拍「天命所归只有最后一关生效，BOSS 一滴血强制，牌面不揭晓」：
  // 卡面照旧「天道亲女儿，妖物绕行」，不说明、不揭晓；前面九关选了它等于没效果，这是设计）
  tianmingOneHp(r, layer) {
    return !!r && layer >= CONFIG.diffOf(r).layers && Talents.count(r, 63) > 0;
  },

  // ---- 终关妖王=玩家自己的镜像，名叫「赢家」（拍板 M1/M2） ----
  // 同职业精灵放大一号（玩家1.3 → 妖王2.0），血量乘区在 rogue 侧按人物补上（旧路径 bossIdx 兜底吃不到）
  spawnMirrorBoss(r) {
    const B = CONFIG.ROGUE.BOSS, C = CONFIG.layerCfg(r.layer), mm = r.mobMult || 1;
    // 终关血量按人物加压（2026-12-05 用户令「终关妖王偏弱，可以处理就处理掉」；离线不死傀儡实测：散修 4.9 秒倒、邪修 1.7 秒倒、仙二代 56 秒本来就够）——
    // 目标是不死傀儡也得打 20 秒上下：散修 ×6（实量 ×4 只到 13.5 秒，再提一档）、邪修 ×15、仙二代不动。带「天命所归」时妖王 1 滴血，不吃这条
    const FINAL_HP = { normal: 7.8, whale: 1.3, lever: 19.5 };
    const hp = Math.round(B.hp * C.hpMult * 0.6 * (FINAL_HP[r.mode] || 1.3) * mm * (Origins.has(r, 'yaoluan') ? 0.8 : 1));   // 妖乱：妖王血-20%
    const beauty = r.mode === 'normal';   // 散修终关=仙女+天狗群（2026-12-09 用户拍「boss是个美女…身边围绕大量狗召唤物」+「boss应该叫仙女」）
    const xianzu = r.mode === 'whale';    // 仙二代终关=跪在专机上的自己：荆棘冠冕+枷锁缠身+白客机+背后祖辈荣光，名叫「仙族」（2026-12-09 用户拍「不得自由」+「脚下是飞机」）
    const winner = r.mode === 'lever';    // 邪修终关=功成名就的自己：西装革履举钞票扇意气风发，名叫「赢家」（2026-12-09 用户拍「功成名就西装革履」）
    return {
      variant: 'boss', boss: true, mirror: true, beauty,
      bossName: beauty ? '仙女' : xianzu ? '仙族' : '赢家',
      bossSlot: beauty ? 'boss_yingjia' : xianzu ? 'boss_xianzu' : 'boss_winner',   // 三家全走专属立绘（bossSlot=精灵键，room 绘制直接取 Pixel.sprites[slot]）
      hp, maxHp: hp,
      atk: Math.round(B.atk * C.atkMult * 1.3 * mm),
      speed: (B.speed + C.speedAdd) * this.waveSpeedMult(r.wave),
      scale: 2.4, drop: 0, atkInt: 1.8, range: 30,   // 三家专属立绘统一 40px 逻辑位 × 2.4 妖王块头
      ranged: null, shootT: 0, x: 0, y: 0, flash: 0, atkTimer: 1, wanderT: 0, tx: 0, ty: 0,
      home: null, summonStage: 0, miniboss: false, affix: null,
      bossPhase: 1, pat: null, patCd: 2.5, charge: null,
    };
  },

  gainKill(reward = {}) {
    const r = this.run;
    r.kills++;
    const xpMult = (CONFIG.ROGUE.MODES[r.mode] && CONFIG.ROGUE.MODES[r.mode].xpMult) || 1;               // 邪修怪海经验折算（×0.35，2026-12-09 用户拍：通关落回 ~25 级，逼出长远构筑取舍；不再叠吃序章减半免得前两关 1 经验/杀饿死在 Lv.1）
    const baseXp = (r.layer <= 2 && r.mode !== 'lever') ? Math.round(CONFIG.ROGUE.XP_PER_KILL / 2) : CONFIG.ROGUE.XP_PER_KILL;
    const xpGain = Math.max(1, Math.round(baseXp * xpMult));
    this.gainXp(xpGain);
    if (reward) reward.xp = xpGain;
    const exec = r._execKill === true;                // 斩杀（攻击形式批39·财道，2026-12-11 拍板）：房间侧普攻处决落旗标，这里一次性消费=只罩这一刀（_killMob 内部连锁击杀赶不上下一次 gainKill 就读不到旗标）
    r._execKill = false;
    const gm = (1 + (Equip.stats(r).gainPct || 0) / 100) * Origins.gainMult(r)
      * (1 + 0.2 * Talents.count(r, 15))                          // 贪狼：击杀功德+20%/层
      * (Talents.count(r, 51) ? [1.05, 1.12, 1.22, 1.35, 1.5][Talents.gstage(r, 51)] : 1)   // 聚财（成长）
      * ((r._awakened && r._awakened.cai && r._caiHitWave !== r.wave) ? 1.6 : 1)   // 招财（财道觉醒，批3）：每波开始「斩妖功德+60%」持续到本波首次挨打（_caiHitWave 在 room._hurtPlayer 落账，_waveBanner 每波复位；2026-12-11 拍板：招财1156s/向死1202s 慢侧超带=剂量不足，50→60）
      * (exec ? CONFIG.ATTACK_FORMS.EXEC_MERIT : 1)               // 斩杀功德+30%（该次击杀独享）
      * (1 - (Equip.stats(r).yaoGain || 0) / 100);                // 妖咒反噬：功德-%
    const before = r.merit;
    this.gainMerit(r, (reward.merit ?? CONFIG.ROGUE.MERIT_PER_KILL) * gm);   // 击杀功德走统一收支口：读狗×3 全局生效
    if (reward.merit != null) reward.merit = r.merit - before;               // 击杀浮字按实入账显示
    if (Origins.has(r, 'kongshou')) r.merit += 1;               // 空手：波间不掉补给，卖力气的钱
    let sl = (reward.shenli ?? CONFIG.ROGUE.SHENLI_PER_KILL);
    sl = Math.max(0, sl - (Equip.stats(r).yaoShenli || 0));    // 妖咒反噬：每杀灵力-
    const slBase = sl;                                        // 聚灵「不偷渡」判据的基线（鲸吞加入后 sl 会被新卡抬高，语义保持原样）
    sl += Talents.count(r, 81);                               // 鲸吞（批2新卡81）：击杀回灵+1/层（血祭减半照吃，口径顺——加在减半之前）
    if (Events.has(r, 'xueji')) sl *= 0.5;                    // 血祭：灵力获取减半（换击杀回血）
    if (slBase > 0 && Math.random() < 0.3 * Talents.count(r, 18)) sl += 1;   // 聚灵：30%概率+1灵力（技能回灵达上限 sl=0 时不偷渡；基线取鲸吞加入前）
    r.shenli = Math.min(this.shenliCap(r), r.shenli + sl);
    if (Talents.count(r, 21) > 0) r._slaughterT = performance.now();   // 杀阵计时起点
    if (r.branch1 === 'gui') r._guiSouls = (r._guiSouls || 0) + 1;     // 鬼仆积魂：击杀攒魂（养鬼天赋另加成伤害）
    const vh = Talents.vampHeal(r);
    if (vh > 0) {
      if (r.mode === 'lever' || r.merit < 0) {                // 邪修/透支：借寿每波封顶回2条（每杀若干只回1条），彻底断掉怪海永动满血（2026-12-09 用户拍）
        if (r._vampWaved !== r.wave) { r._vampWaved = r.wave; r._vampWaveGot = 0; r._vampKills = 0; }
        if ((r._vampWaveGot || 0) < 2) {
          r._vampKills = (r._vampKills || 0) + 1;
          const need = Math.max(5, 12 - Math.min(7, Math.floor(vh / 2)));
          if (r._vampKills >= need) {
            r._vampKills = 0;
            if (r.hp < Talents.maxHp(r)) { r.hp = Math.min(Talents.maxHp(r), r.hp + 1); r._vampWaveGot++; }
          }
        }
      } else {
        r.hp = Math.min(Talents.maxHp(r), r.hp + vh);
      }
    }
  },

  gainXp(n) {
    const r = this.run;
    r.xp += n;
    while (r.xp >= xpNeed(r.lv)) {
      r.xp -= xpNeed(r.lv);
      const before = Talents.maxHp(r);
      const slCapBefore = this.shenliCap(r);
      r.lv++;
      const gain = Talents.maxHp(r) - before;
      if (gain > 0) r.hp = Math.min(Talents.maxHp(r), r.hp + gain);   // 升级补上限差值：上限成长不稀释当前血条
      const slGain = this.shenliCap(r) - slCapBefore;
      if (slGain > 0) r.shenli = Math.min(this.shenliCap(r), r.shenli + slGain);   // 升级加灵力上限并顺手补进差值（2026-12-09 用户拍）
      r.pendingPicks++;                              // 大额奶量仍留给命格/事件/吸血
    }
  },

  hurtPlayer(n) {
    const r = this.run;
    let dmg = Math.max(1, Math.round(n));                                    // 1心制：减伤乘区已退役（乘完也被max(1)兜回1），来多少算多少
    if (Events.has(r, 'chiyang')) dmg += 2;                                  // 赤阳功反噬
    this._absorbed = 0;
    if (r.shield > 0 && dmg > 0) {                 // 护身罡气：先吃盾再掉血
      const ab = Math.min(r.shield, dmg);
      r.shield -= ab; dmg -= ab; this._absorbed = ab;
      if (dmg <= 0) return false;                  // 盾全挡：一滴不掉
    }
    r.hp = Math.max(0, r.hp - dmg);
    if (r.hp <= 0 && Origins.has(r, 'tidie') && r._tidieLayer !== r.layer) { // 禁忌·替死：每层一次免死
      r._tidieLayer = r.layer;
      r.hp = Math.max(1, Math.round(Talents.maxHp(r) * 0.3));
      this._tidieFired = true;                        // 房间侧读这面旗飘浮字（rogue 无房间引用，同 _absorbed 旗标先例；2026-12-11 试玩挂账：静默免死玩家不知被救过）
    }
    return r.hp <= 0;                                // true = 死亡
  },

  openChest(mult = 1) {
    const r = this.run, C = CONFIG.ROGUE.CHEST;
    if (Origins.has(r, 'cangbao')) mult *= 2;                 // 藏宝鼠：守宝妖看着的箱子永远是双份
    const merit = Math.round(U.randInt(C.meritMin, C.meritMax) * mult * (1 + 0.5 * Talents.count(r, 22)));   // 拾荒
    this.gainMerit(r, merit);
    r.shenli = Math.min(this.shenliCap(r), r.shenli + C.shenli);
    return { merit: Math.round(merit * this.leverMult(r)) };
  },

  // ---- 关底妖王（2026-12-02 用户令「补上妖王」）：凡间 bossAt=[3,6] 这两关打完、跨到下一关之前先过关底妖王 ----
  // （此前波流里只有波 30 终关赢家，第 3/6 关的妖王代码在、入口没接——紫/金两档真局里解不了）。第 10 关妖王=终关赢家走波 30，不在此列
  bossGate(layer) {
    const D = CONFIG.diffOf(this.run), at = D.bossAt || [];
    return !!this.run && layer < D.layers && at.includes(layer);
  },
  bossInfo(layer) {                                  // 关底位次 → 名册条目（第 1 位地头蛇魔 / 第 2 位海嘴子魔）；不是关底返回 null
    const at = CONFIG.diffOf(this.run).bossAt || [], i = at.indexOf(layer);
    return i >= 0 ? (CONFIG.ROGUE.BOSS_LIST[i] || null) : null;
  },

  // ---- 层与结算 ----
  onBossCleared() {
    const r = this.run, C = CONFIG.layerCfg(r.layer);
    if (!CONFIG.ROGUE.MODES[r.mode].empty) r.hp = Talents.maxHp(r);   // 打赢妖王寿命回满（DU狗照旧「寿命回不来」：命是它赌桌上唯一的钱）
    r._bossBeat = r._bossBeat || {}; r._bossBeat[r.layer] = true;      // 记一笔打过：过关面板「确定」后 startNextLayer 凭这个放行，不会连环再弹一只
    if (!C.isBossLayer) {                            // 防御分支：普通层终点小额奖励
      const merit = Math.round(4 * this.yaoMult(r));
      const shenli = 2;
      this.gainMerit(r, merit);
      r.shenli = Math.min(this.shenliCap(r), r.shenli + shenli);
      return { nextLayer: r.layer + 1, gate: this.gateFor(r), msg: `守关妖伏诛！+${merit}功德 +${shenli}灵力` };
    }
    const mult = this.yaoMult(r);                    // 终关波30不兑现押注（押波注只在波间保底结算，删旧终关×2判定）
    const rew = {
      merit: Math.round(CONFIG.ROGUE.BOSS.reward.merit * mult),
      shenli: CONFIG.ROGUE.BOSS.reward.shenli + Math.floor((r.yaoqi || 0) / 5),
    };
    const DL = CONFIG.diffOf(r);
    {   // 永久解锁（2026-12-02 用户令）：打过关底妖王，紫/金/红逐档解锁；试炼局不算
      const tier = r.trial ? 0 : Save.recordBoss(r.layer, r);
      if (tier) {                                    // 过关面板/结算屏据此报「新解锁」+ 那张掷定的新命格、新心法（用户令「打印出随机解锁的新命格和效果」「解锁都提示」）
        r._unlockedTier = tier;
        r._unlockedId = Save.data.unlocks.freshId || 0;
        r._unlockedTalent = Save.data.unlocks.freshTalent || 0;
      }
    }
    if (r.layer >= DL.layers) {                      // 终关妖王=玩家镜像「赢家」→ 通关（图鉴解锁「赢家」，旧三名退役）
      this.gainMerit(r, Math.round(rew.merit * (Origins.has(r, 'shoulu') ? 1.5 : 1)));   // 守路：撑到终关，妖王奖励+50%
      Codex.unlock('win_final');
      return { win: true, bet: false, msg: `${r.mode === 'normal' ? '仙女' : r.mode === 'whale' ? '仙族' : '赢家'}授首！+${rew.merit}功德`, unlocked: r._unlockedTier || 0, unlockedId: r._unlockedId || 0, unlockedTalent: r._unlockedTalent || 0 };   // 终关妖王名随人物（2026-12-09 用户拍：散修仙女/仙二代仙族/邪修赢家）
    }
    const m0 = r.merit;
    this.gainMerit(r, rew.merit);                     // 走统一收支口（读狗×3、杠杆书×1.5 在里面乘）
    const got = r.merit - m0;                         // 面板报实入账的数（原先写基数 16，读狗实际到手 48，对不上）
    r.shenli = Math.min(this.shenliCap(r), r.shenli + rew.shenli);
    const boss = this.bossInfo(r.layer);             // 按 bossAt 位次查名册（原先按「层号÷5」算，第 6 关会查成第 1 位地头蛇魔）
    const rec = boss && Codex.unlock(boss.slot);     // 遇到即录：图鉴死亡亦留痕
    return {
      nextLayer: r.layer + 1, gate: this.gateFor(r), bet: false,
      msg: `${boss ? boss.name : '妖王'}伏诛！+${got}功德 +${rew.shenli}灵力` +
           (rec ? `（图鉴已录「${boss.name}」）` : ''),
      unlocked: r._unlockedTier || 0,
      unlockedId: r._unlockedId || 0,
      unlockedTalent: r._unlockedTalent || 0,
    };
  },

  // ---- v8 结算帽：入账 = 收手奖(按走到第几关) + min(净剩×0.4, 120)；死亡整式对半；通关加头奖；杠杆档全式×3 ----
  settleExit(exit) {
    const r = this.run, R = CONFIG.ROGUE;
    const lm = this.leverMult(r);
    const base = (R.CASH_OUT_BASE[Math.min(r.layer, R.CASH_OUT_BASE.length - 1)] || 0) * lm;
    const keep = Math.min(Math.round(Math.max(0, r.merit) * R.KEEP_RATE * (Origins.has(r, 'qianzhuang') ? 1.1 : 1)), R.KEEP_CAP * lm);   // 钱庄：多带一成净剩
    let paid = base + keep;
    const win = exit === 'win';
    if (win) paid += CONFIG.ROGUE.BOSS.clearBonus * lm;
    if (exit === 'death') paid = Math.round(paid * R.DEATH_RATE);
    return { exit, win, paid, base, keep, raw: r.merit };
  },

  equipList(r) {                                      // 结算屏的装备宝物清单（按槽位序，空槽不列）
    return Object.keys(Equip.SLOTS).filter(s => r.equip && r.equip[s]).map(s => ({ slot: s, it: r.equip[s] }));
  },

  finishRun(exit) {
    const r = this.run;
    const win = r.won === true;
    exit = exit || (win ? 'win' : 'death');
    const settle = this.settleExit(exit);
    if (!r.trial) {                                  // 试炼局：功德/最高层不落盘（图鉴照录）
      Save.data.midrun = null;                       // 局终了：续玩档作废
      if (exit !== 'death') Save.addMerit(settle.paid);   // 死亡不入账（用户定：香火只进收手/通关的钱——想拿钱就活着收手）
      Save.recordLayer(win ? CONFIG.diffOf(r).layers : r.layer);
      if (exit === 'death') Save.data._lossStreak = (Save.data._lossStreak || 0) + 1;   // 跨局连败垂怜计数（收手/通关清零）
      else Save.data._lossStreak = 0;
      Save.flush();
    }
    return {
      win, exit, settle,
      layer: r.layer, wave: r.wave, lv: r.lv, kills: r.kills,
      equip: this.equipList(r),
      origin: r.origin ? Origins.byId(r.origin) : null,
      newCodex: Codex.drainNew(),                  // 本局新录图鉴（结算屏展示）
      unlocked: r._unlockedTier || 0,              // 本局打过关底妖王新解锁的档位（结算屏报「新解锁」用；没有=0）
      unlockedId: r._unlockedId || 0,             // 解锁那刻掷定的那张命格（结算屏报名字+效果用；没有=0）
      unlockedTalent: r._unlockedTalent || 0,       // 解锁那刻掷定的那张心法（同上）
      // 坏编号兜底：表里查不到的心法/功法/道具直接跳过——结算屏按这些条目逐行取名字，一个查不到的编号会让整屏画到一半断掉、按钮全没（2026-12-01 实测）
      talents: Object.entries(r.talents).filter(([id]) => Talents.byId(+id)).map(([id, n]) => ({ t: Talents.byId(+id), n })),
      gongfa: (r.gongfa || []).filter(id => Events.GONGFA[id]).map(id => Events.GONGFA[id].name),
      items: Events.kinds(r).map(id => Events.ITEMS[id].name + ((r.items[id] || 1) > 1 ? '×' + r.items[id] : '')),   // 堆叠制：按种类列+颗数（2026-12-17 用户拍「堆叠吧」）
    };
  },
};

;
// ----- js/view/skillfx.js -----
// ============================================================
// SkillFx —— 技能特效雏形框架 v1（每条特效独立设计，互不共用编排）
//   · 游戏逻辑只调 SkillFx.play(id, room, args)；调特效不碰逻辑，改特效不碰逻辑。
//   · 每个条目自带配色/构图注释，想重做某一条只改那一条。
//   · 素材槽（换素材流水线接口）：Pixel.sprites['fx_<id>'] 若存在则优先贴图，
//     程序绘制自动让位——出正式美术时不需要改任何游戏代码。
//   · 底层画笔仍是 room 的 _lineFx/_ringFx/_spark/_slipFx/_fireFx/_thunderFx/…，
//     条目只负责「怎么编排」。
// ============================================================
const SkillFx = {
  DEF: {},
  reg(id, name, cast) { this.DEF[id] = { id, name, cast }; },
  play(id, room, a) {
    const d = this.DEF[id];
    if (!d || !room) return;
    const spr = typeof Pixel !== 'undefined' && Pixel.sprites && Pixel.sprites['fx_' + id];   // 素材槽：有专属贴图就走贴图
    if (spr) { room.parts.push({ spriteFx: true, spr, x: (a && a.x) || room.px, y: (a && a.y) || room.py, t: 0, dur: 0.32 }); return; }
    try { d.cast(room, a || {}); } catch (e) { /* 特效永不打断战斗 */ }
  },
  has(id) { return !!this.DEF[id]; },

  // ---------------- 流派色板（换色层）：转职以后符纸/尾焰/落点/环一眼认系 ----------------
  // slip=符纸本体 stroke=符纸描边 trail=拖尾 glow=光晕/起手光；gold=未转职默认金符
  TINT: {
    gold:   { slip: '#ffe66d', stroke: '#c8920f', trail: '#ffe66d', glow: '#ffd166' },   // 一转符修（无二转）
    longhu: { slip: '#ff5c4d', stroke: '#b3221c', trail: '#ff8a7a', glow: '#e8302a' },   // 龙虎：正红符纸（2026-12-01 用户拍）
    tianshi:{ slip: '#c8a2ff', stroke: '#7a5ab0', trail: '#e0d0ff', glow: '#c8a2ff' },   // 天师：雷紫（普攻直雷无符，此板用于环/浮字）
    beiming:{ slip: '#7db8f0', stroke: '#3a6ea8', trail: '#a8d8ff', glow: '#6ab4f0' },   // 北冥：冰蓝
    gui:    { slip: '#9be8d8', stroke: '#4a9a8f', trail: '#c8fff2', glow: '#9be8d8' },   // 鬼仙：青魂
  },
  tintKey(r) { return r.branch1 === 'gui' ? 'gui' : (this.TINT[r.branch2] ? r.branch2 : 'gold'); },
};

// ---------------- 普攻 ----------------

// 道士普攻：发射原点严格锁法器——氪佬=枪口 / 平民=指尖（2026-12-01 用户拍：不从角色周身撒）
// 氪佬=枪口脉冲扇形爆发五张美钞（出膛猛冲带拖影→末段减速翻面摇摆坠落，扇形扩散轨迹交叉）；
// DU狗=单骰弹出（原样）；平民/符修=指尖三符扇形脉冲（符纸随流派换色：金/正红/雷紫/冰蓝）
SkillFx.reg('atk_taoist', '道士普攻', (room, a) => {
  const r = Rogue.run;
  const tk = SkillFx.tintKey(r);
  const face = room.face || 1;
  const ox = room.px + face * 13, oy = room.py - 24;   // 发射原点：氪佬枪口 / 平民指尖
  if (r.mode === 'whale' && !r.branch1) {
    // 钞票枪漫天乱飞（2026-12-09 用户拍「不要抛物线，要漫天无序飞舞像钞票枪喷出去」）：
    // 13 张美钞从枪口爆喷，落点大范围散布、弧线正负乱掺（负弧=先向上飘再落）、各自翻面摇摆——不再齐射
    for (let i = 0; i < 13; i++) {
      const tx = a.m.x + (Math.random() - 0.5) * 175;   // 目标前后左右 ±87px 撒开
      const ty = a.m.y - 12 + (Math.random() - 0.5) * 95;
      const arc = (Math.random() - 0.35) * 48;          // 弧线乱掺
      room._slipFx(ox, oy, tx, ty, arc, tk);
    }
    return;
  }
  if (r.mode === 'lever' && !r.branch1) {
    room._slipFx(ox, oy, a.m.x, a.m.y - 12, 3, tk);
    return;
  }
  for (const [dx, arc] of [[-12, 12], [0, 9], [12, 12]])
    room._slipFx(ox, oy, a.m.x + dx, a.m.y - 12, arc, tk);
});

// 天师普攻：不掷符，天雷直落（雷白紫）
SkillFx.reg('atk_tianshi', '天师普攻', (room, a) => {
  room._thunderFx(a.m);
});

// ---------------- 技能 ----------------

// 撒火符：六张符纸指尖脉冲扇形齐飞 + 双蓄力环缓缓涨满（定格 0.55 秒）——爆环火圈在引爆帧 _skillDetonate 出
SkillFx.reg('skill_taoist', '撒火符', (room, a) => {
  const { cx, cy, rad, branch2 } = a;
  const tk = SkillFx.tintKey(Rogue.run);
  const face = room.face || 1;
  const ox = room.px + face * 13, oy = room.py - 24;   // 原点锁指尖（同普攻）
  for (let i = 0; i < 6; i++) room._slipFx(ox, oy, cx, cy, 8 + i * 5, tk);
  room._ringFx(cx, cy - 10, branch2 === 'beiming' ? '#6ab4f0' : '#ff7043', rad, 0.90);
  room._ringFx(cx, cy - 10, '#fff3c4', rad * 0.55, 0.78);
});

// 五雷正法：落点白闪双圈蓄力 + 火星四散（定格 0.95 秒）——天雷在引爆帧 _skillDetonate 砸落
SkillFx.reg('skill_taoist_tianshi', '五雷正法', (room, a) => {
  room._ringFx(a.cx, a.cy - 10, '#f0e6ff', 60, 0.90);
  room._ringFx(a.cx, a.cy - 10, '#c8a2ff', 34, 0.78);
  room._spark(a.cx, a.cy - 12, '#e8d9ff', 10, 60);
});

// ---------------- 鬼仙三流派（各自独立签名） ----------------

// 召灵（鬼仙通用）：三缕紫白魂线自地升起 + 青环 + 魂火（「从地里唤」）
SkillFx.reg('gui_none', '召灵', (room) => {
  room._ringFx(room.px, room.py - 10, '#9be8d8', 40, 0.4);
  room._spark(room.px, room.py - 14, '#9be8d8', 8, 60);
  for (let i = 0; i < 3; i++) room._lineFx(room.px - 14 + i * 14, room.py + 6, room.px - 8 + i * 12, room.py - 44, '#c8a2ff', 0.26);
});

// 召尸令：一张土黄符咒贴地飞出 + 尸土环（「入土唤尸」）
SkillFx.reg('gui_jiangshi', '召尸令', (room) => {
  room._slipFx(room.px, room.py - 16, room.px, room.py + 20, 4, 'gui');
  room._ringFx(room.px, room.py + 6, '#b8a06a', 34, 0.4, '#7d6b45');
  room._spark(room.px, room.py + 4, '#b8a06a', 6, 40);
});

// 撒纸人：三张白纸片斜飞散开 + 纸白环（「纸片蜂群」）
SkillFx.reg('gui_zhiren', '撒纸人', (room) => {
  for (let i = 0; i < 3; i++) room._slipFx(room.px - 10 + i * 10, room.py - 10, room.px - 26 + i * 26, room.py - 40 + (i % 2) * 14, 14, 'gui');
  room._ringFx(room.px, room.py - 12, '#e8d9a0', 30, 0.35);
});

// 放鬼：四缕青蓝魂弧从四周汇入英雄体内 + 深蓝环（「泄魂放鬼」）
SkillFx.reg('gui_yanggui', '放鬼', (room) => {
  const px = room.px, py = room.py;
  for (const [dx, dy] of [[-34, -20], [34, -20], [-30, 16], [30, 16]])
    room._slipFx(px + dx, py + dy, px, py - 14, 6, 'gui');
  room._ringFx(px, py - 10, '#4a90d9', 36, 0.4, '#9be8d8');
});

// ---------------- 二转流派命中签名 ----------------

// 龙虎爆燃：火圈爆燃 + 橙色爆环 + 火星 6（火势蔓延的「爆」）
SkillFx.reg('school_longhu', '龙虎爆燃', (room, a) => {
  room._fireFx(a.m.x, a.m.y, 28);
  room._ringFx(a.m.x, a.m.y - 10, '#ff7043', 40, 0.3, '#ffb74d');
  room._spark(a.m.x, a.m.y - 12, '#ff7043', 6, 55);
});

// 天师落雷：双段天雷（雷白紫）
SkillFx.reg('school_tianshi', '天师落雷', (room, a) => {
  room._thunderFx(a.m);
});

// 北冥霜环：冰蓝双环（定身的「霜」）
SkillFx.reg('school_beiming', '北冥霜环', (room, a) => {
  room._ringFx(a.m.x, a.m.y - 10, '#6ab4f0', 42, 0.3, '#a8d8ff');
});

// ---------------- 命格视觉签名 ----------------

// 金钟罩吸伤：冰蓝双层小环扣在英雄身上（盾在吃刀）
SkillFx.reg('sig_shield', '护身罡气', (room) => {   // 2026-11-30 金钟罩→护身罡气（用户拍）
  room._ringFx(room.px, room.py - 12, '#6ab4f0', 30, 0.3, '#cfe8ff');
  room._ringFx(room.px, room.py - 12, '#cfe8ff', 18, 0.22);
});

// 护身符碎裂：金环炸开 + 14 粒金火花（免死的一次性）
SkillFx.reg('sig_hufu', '护身符碎裂', (room) => {
  room._ringFx(room.px, room.py - 10, '#ffe66d', 60, 0.4);
  room._spark(room.px, room.py - 14, '#ffe66d', 14, 70);
});

// ---------------- 平民转职新形态（2026-12-01 用户拍设计） ----------------

// 铜钱剑（符修近身收残）：金弧斩线落点 + 金火星 + 铜钱色小环（「收！」）
SkillFx.reg('fu_coinsword', '铜钱剑收残', (room, a) => {
  const m = a.m;
  room._lineFx(room.px, room.py - 18, m.x, m.y - 12, '#ffd166', 0.14);
  room._spark(m.x, m.y - 14, '#ffd166', 10, 85);
  room._ringFx(m.x, m.y - 12, '#f2cf6e', 26, 0.22);
});

// 自爆纸人（纸匠）：纸白爆裂 + 双纸环（贴身即炸）
SkillFx.reg('paper_boom', '自爆纸人', (room, a) => {
  const n = a.n;
  room._spark(n.x, n.y - 10, '#e8d9a0', 16, 95);
  room._ringFx(n.x, n.y - 10, '#e8d9a0', 62, 0.3, '#f4f6fb');
  room.shake = Math.max(room.shake || 0, 3);
});

;
// ----- js/game/room.js -----
// ============================================================
// 单屏战斗房：妖物波次、门选择、事件/宝箱/三选一弹窗、挂机开关
// 改造自 v4 world.js（AI/挂机逻辑复用，地图改为单屏房间）
// ============================================================
// 新妖首见：每变种第一次照面弹窗讲一次机制（会话级：无存档模式刷新页面后会再教）
const DEBUT_NAMES = { bomb: '自爆妖', split: '分裂妖', shielder: '盾卫妖', summoner: '唤妖师', freezer: '冰霜妖', charger: '冲撞妖',
  stone: '石化妖', infect: '感染妖', hook: '勾魂妖', rot: '腐烂妖', curse: '诅咒妖' };   // 红名特殊怪名（2026-11-30 用户拍：十一家=六旧行为+五新怪；水鱼精是普通怪只是会远程，不上红名）
const STONE_TIP = '天降奇石 - 走近了自动拾取 - 集齐可使用技能击杀全屏妖怪一次';   // 奇石教学卡：读到「摸到头一颗奇石」为止，每局开头重教；摸到才记账不再弹（2026-12-07 用户拍「修复」教学缺口——教到学会为止）
const DEBUT_HINTS = {
  bomb: '贴身点火0.7秒就炸，别让它近身',
  split: '死了会裂成两只小的，挑空地杀',
  shielder: '隔一会儿给同伴上妖盾，先拆盾',
  summoner: '会念咒唤小妖，先杀念咒的',
  freezer: '咬一口就把你冻住，离远点打',
  charger: '冲之前先瞄你一眼，看到瞄线就躲开',
  stone: '咬中就把你石化，动不了半秒',
  infect: '会把别的怪同化成它的样子，先杀了它',
  hook: '它在场别站桩，站着不动会掉命',
  rot: '死了会烂成一滩，4秒内别踩',
  curse: '杀了它你会中一个随机诅咒，看着办',
};
// 诅咒妖的随机限时诅咒（8秒，走装备妖咒同名词缀通道；2026-11-30 用户批）
const HEX_POOL = [
  { key: 'yaoRecv',     val: 1,  txt: '重伤 - 护盾禁用' },
  { key: 'yaoMaxHpCut', val: 15, txt: '虚弱 - 寿命上限-15%' },
  { key: 'yaoSpeed',    val: 30, txt: '迟缓 - 移速-30%' },
  { key: 'yaoCd',       val: 30, txt: '硬直 - 技能冷却+30%' },
  { key: 'yaoGain',     val: 30, txt: '厄运 - 功德获取-30%' },
  { key: 'yaoShenli',   val: 2,  txt: '贪婪 - 每杀灵力-2' },
];

class RoomScene {
  constructor(cfg) {
    this.cfg = cfg;
    const R = CONFIG.ROOM;
    this.mapX = 0;
    this.mapY = (Rogue.run && Rogue.run.mode === 'lever') ? 96 : 80;   // 顶栏高度：2026-12-02 用户拍「压矮」96→80（已讨伐与奇石并作一行）；DU狗杠杆局右边多一行杠杆提示，照旧 96
    this.topPad = 78;                                  // 主角脚底离地图上沿的最小距离：立绘 75 高、脚底为锚点，78 = 站到最上沿整个人还在地图里（原 16，约八成立绘钻进顶栏底下，2026-12-02 赵姐盲测）。普攻射程 110 > 78，上沿窄带里的妖怪照打得到
    this.MH = R.ROWS * R.TILE;                        // 480

    this.state = 'fight';                             // fight|clear|event|chest|talent|layer|dead
    this.idle = false;
    this.px = R.COLS * R.TILE / 2;
    this.py = this.mapY + this.MH - 40;
    this.invuln = 0.5;
    this.atkTimer = 0; this.skillCd = 0;
    this.playerFlash = 0;
    this.floats = [];
    this.bullets = [];
    this.mobs = [];
    this.mobsLeft = 0;
    this.modal = null;                                // {kind, ...}
    this._debutQueue = [];                            // 新妖首见弹窗队列（同波多个新妖排着讲）
    this.banner = null;                               // 顶部横幅文字（限时）
    this._bannerQ = [];                               // 横幅排队（2026-12-15）：关名亮着时后到的通知排队，不顶掉
    this.stone = null;                                // 天降奇石实体（{phase:'warn'|'live', x, y, t}）
    this._stoneT = null; this._stoneWave = null;      // 本波落石倒计时 / 已掷的波号（每波只掷一次）
    this._wipeWait = 0; this._wipeCutT = 0; this._skillCutT = 0;   // 清屏后等待 / 立绘切屏剩余时长 / 技能立绘切屏剩余时长
    this.t0 = 0;
    this.shake = 0;                                   // 受击震屏强度（像素，随时间衰减）
    this.hurtFx = 0;                                  // 受伤红晕强度 0~1
    this._streak = 0; this._streakT = 0; this._streakPop = 0;   // 连斩计数 / 距断还剩几秒 / 上屏弹一下的进度（纯表现，不碰任何数值；参数 CONFIG.ROGUE.STREAK）
    this._hitDir = null;                              // 受击方向指示 {a: 朝凶手的角度, t: 1→0}（时长 CONFIG.PLAYER.HIT_DIR_T）
    this.parts = [];                                  // 粒子/光环/剑痕特效
    this.zones = [];                                  // 符修燃灯符阵（地面灼烧区）
    this.hazards = [];                                // v9 关卡机制：陨石/毒沼预警圈（+天打雷劈的紫圈）
    this._skulls = [];                                // 天打雷劈：黑白骨架豆丁闪烁记录（被劈死的妖出场后在这闪完再散）
    this._bolts = [];                                 // 天打雷劈：粗雷记录（三层描边分叉闪电，屏幕顶劈到落点）
    this._thdT = 3; this._thdWaveSeen = null; this._thdTidaoShown = false;   // 天打雷劈：出雷表/波号记账（新波=3秒宽限重上膛）/替天行道每波首只
    this._hudieFx = [];                               // 蝴蝶效应：白蝴蝶飞行记录（飞到落一只碎一只）
    this._hudieWaveSeen = null; this._hudieShown = false;   // 蝴蝶效应：波号记账/「蝴蝶效应」浮字每波首只
    this._rotPuddles = [];                            // 腐烂妖尸沼（4秒踩=2心/0.5s，2026-12-04 用户拍「都算」）
    this._infectedN = 0;                              // 感染妖同化计数（每房上限3）
    this._hookT = 0; this._hookBX = null; this._hookBY = null;   // 勾魂：站桩计时/基准点
    this.stageHazard = null; this._hzT = 0;
    this._bgShown = null; this._bgFade = 0;           // 十关换景：当前亮出的关号 / 换幕压黑倒计时（跨关渐变换景用；startRoom 会从前一房接过 _bgShown）
    this.face = 1; this.moving = false;               // 朝向/移动状态（行走动效用）
    this.lungeT = 0; this.lungeVX = 0; this.lungeVY = 0;  // 攻击前冲（方向×剩余时长）
    this.swingT = 0; this.swingA0 = 0; this.swingA1 = 0;  // 挥砍弧（角度窗口随目标设定）
    this.walkTo = null;                               // 点地移动目标 {x,y}
    this.target = null;                               // （v9 弃用：攻击全自动）
    this._dashT = 0; this._dashCd = 0; this._dashCdMax = CONFIG.PLAYER.DASH_CD; this._dashReadyT = 0;   // 闪身步（冲刺帧无敌）+ 回气环进度/完成闪光
    this._dashDir = null; this._dashSpd = 0; this._dashGhosts = []; this._dashGhostT = 0;   // 闪身步方向/速度/残影队列
    this._skillStopT = 0; this._skillBlast = null; this._blastFlash = 0; this._castGlowT = 0; this._castTitleT = 0;   // 技能定格时停+引爆（2026-12-08/09 用户拍：变暗+闪光+火焰+时停+古风楷体大字「看好，这爆炸会很帅」）
    this.frozen = 0;                                  // 被冻：移动锁（冰冻妖命中）
    this.slowT = 0; this.holdT = 0; this.holdKind = null;   // 受控：减速（词缀）/石化（石化妖咬中，移不动）

    this._rampKey = null; this._rampN = 0;            // 剑势：连打同一目标的叠伤计数（破绽天赋已退役，字段保留防旧引用）
    this._seekTgt = null; this._seekT = 0;            // 挂机追击承诺：锁定目标1.5秒防振荡
    this.minions = [];                                // 鬼仆（鬼仙系：僵尸/纸人/养鬼）
    {   // 常驻鬼仆跨房跟行（2026-12-01 用户拍：鬼仙=身后幽灵撕咬主C，常驻；僵尸道长另按击杀攒的群补员）
      const r0 = Rogue.run;
      if (r0.branch1 === 'gui') {
        const g = this._makeMinion('ghost', 1, r0.branch2 === 'yanggui' ? '冤魂' : '幽灵');
        g.dur = 0;                                    // 常驻：撕咬主C（养鬼人线随击杀成长）
        this._applyGhostLv(g);
        this.minions.push(g);
        if (r0.branch2 === 'jiangshi') {
          const cap = 1 + Talents.count(r0, 47);
          const n = 1 + Math.min(4, Math.floor((r0._zsKills || 0) / 8));
          for (let i = 0; i < Math.min(cap, n); i++)
            this.minions.push(this._makeMinion('zombie', 1, (CONFIG.BRANCH.GUI_MINION[r0.cls] || {}).jiangshi || '僵尸'));
        }
      }
    }

    // 装饰障碍（避开门口与出生区）
    this.decor = [];
    const safeZones = [
      { x: R.COLS * R.TILE / 2, y: this.mapY + this.MH - 44 },   // 玩家出生区
      { x: R.COLS * R.TILE / 2, y: this.mapY + 18 },             // 门区
    ];
    for (let i = 0; i < CONFIG.ROOM.DECOR; i++) {
      let x, y, tries = 0;
      do {
        const c = U.randInt(1, R.COLS - 2), r = U.randInt(2, R.ROWS - 3);
        x = c * R.TILE + R.TILE / 2;
        y = this.mapY + r * R.TILE + R.TILE / 2;
      } while (++tries < 20 && safeZones.some(s => U.dist(x, y, s.x, s.y) < 80));
      this.decor.push({ s: Math.random() < 0.5 ? 'tree' : 'rock', x, y });
    }

    const type = cfg.type;
    if (type === 'event') {
      this.state = 'event';
      Sfx.play('event');
      const ev = (cfg.evId && Events.byId(cfg.evId)) || cfg.ev || Events.random(Rogue.run);   // 快照只存 id（JSON 会丢函数），按 id 回灌
      this.modal = { kind: 'event', ev };
    } else if (type === 'chest') {
      this.state = 'chest';
      Sfx.play('chest');
      const rew = Rogue.openChest();
      this.modal = { kind: 'chest', merit: rew.merit, equip: Equip.roll(cfg.layer, Rogue.run) };
    } else if (type === 'boss' && cfg.boss) {
      this.state = 'fight';
      this.bossWave = true;                           // 妖王房（第 3/6 关关底妖王，2026-12-02 接回波流）：必杀技照终关妖王的规矩不吃这套（钮不亮、_castWipe 挡）
      this._stageInit(cfg.layer);
      this.stageHazard = null;                        // 妖王房不刷地形机关（2026-12-03 用户拍「清理」：关6毒沼不进妖王房，小怪房照旧）；提示同理由下一行清掉
      this._tipQueue = [];                            // 妖王房不补关机关提示（这一关第一波已经定格教过），别在妖王出场前再弹一次
      this._spawnBoss();
    } else {
      this.state = 'fight';
      this.waveMode = true;                           // 单图30波：一座图刷到底，开门=推波
      this.stage = cfg.layer;
      this.quota = Rogue.waveQuota(Rogue.run.wave, cfg.layer);   // 每波讨伐配额按波平滑推进（3→12）；cfg.layer 本身就是关号（layer 参与平民前三关减压）
      this.roomKills = 0;
      if (cfg.type === 'tutorial') {                  // 教学关（2026-12-08 用户拍「不刷怪，让玩家熟练四种操作」）：配额清零=永不补怪，进门先问练不练
        this.quota = 0;
        if (!Rogue.run._tutAsked) {
          Rogue.run._tutAsked = true;
          this.modal = { kind: 'tutask' };
          this.state = 'tip';
        }
      }
      this._stageInit(cfg.layer);
      if (cfg.type !== 'tutorial') this._waveBanner();   // 教学关不亮波横幅（正式第一关另起时再亮）
      this._growthCheck();                            // 跨关蜕变：放在关卡横幅之后，别被盖掉（关卡边界=蜕变坎）
      if (Rogue.run._tempFresh) {                     // 随缘：本关临时天赋报到位
        const tt = Talents.byId(Rogue.run._tempTalent);
        if (tt) this.float(`随缘 - ${tt.name} - 本关`, '#c8a2ff', 180, this.mapY + 160, 13);
        Rogue.run._tempFresh = false;
      }
      // 精英定额：前2层不出精英（新手温和），之后每房必现 1 只，按档阈值 +1（凡间24层 / 修罗30·48层 / 地狱25·60层）
      // 仙·稳当：每层第一波不出精英；禁忌·妖乱：精英定额翻倍
      const firstWave = (Rogue.run.wave - 1) % 3 === 0;
      this.eliteBudget = cfg.layer < 3 || (firstWave && Origins.has(Rogue.run, 'wendang')) ? 0
        : (1 + CONFIG.diffOf(Rogue.run).curve.elite.filter(t => cfg.layer >= t).length) * (Origins.has(Rogue.run, 'yaoluan') ? 2 : 1);
      this._tagEliteList(cfg.mobs || []);
      this._tagBuffList(cfg.mobs || [], true);        // 词缀妖：每波保底1只本关新词缀（首秀）
      this._buffTagged = true;
      if (Rogue.run._carried) {                       // 上局收手挑的宝已自动上身：报个到（排队亮，不顶关名——2026-12-15 前它会直接盖掉关1关名）
        this.queueBanner({ text: '上局宝物已装备', t: 2.5 });
        Rogue.run._carried = false;
      }
      // 先摆好馈赠台/三契弹窗，再刷怪：首波新妖若触发首见则排进 _debutQueue，等馈赠/三契关完按顺序弹出，不再被直接覆盖吞掉
      if (Rogue.run._leverGift) {                     // 读狗开局馈赠：上台面特写（banner 一闪而过不明显）
        this.state = 'gift';
        this.modal = { kind: 'gift', item: Rogue.run._leverGiftItem };
        Rogue.run._leverGift = false;
        Rogue.run._leverGiftItem = null;
      }
      if (Rogue.run._contractPending) {               // 读狗过第1关：庄家摊牌三份契（用户定：过一关再弹，信息量不压新手）
        this.state = 'contract';
        this.modal = { kind: 'contract' };
        Rogue.run._contractPending = false;
      }
      this._spawnMobs(cfg.mobs || []);
      this._pawnToll();                               // 典当契：本波还债（波次守卫在函数里，续玩重进不重复扣）
      this._debtInterest();                           // 透支利息：DU狗每波付1条命（守卫同典当契，跨关重建房也只收一次）
      this._juebieshiFX();                            // 诀别诗：拿牌横幅+降档教学（旗子守卫自记，重复调用不重复飘）
      if (Rogue.isFinalWave(Rogue.run.wave)) {        // 第30波=终关妖王（续玩落在这波也直接开打；有弹窗在台就别抢回战斗态）
        if (!this.modal) this.state = 'fight';
        this.quota = 0; this.roomKills = 0; this.bossWave = true;
        this._spawnBoss();
      }
      if (cfg.ambushMerit) this.ambushMerit = cfg.ambushMerit;
      {   // 序章第一房：三种手势在怪影里各教一遍 + 行囊赠丹提醒（只教一次，不唠叨）
        const rr = Rogue.run;
        if (this.cfg.layer === 1 && !rr._tutorial && !rr._ctrlHint) {   // 教学关里这套浮字多余（四步清单教得更细）
          rr._ctrlHint = true;
          this.float('点击移动 - 拖曳闪身步 - 长按放技能 - 攻击全自动', '#9aa0b5', this.px, this.py - 62, 12);
        }
        if (Events.count(rr, 'huichun') > 0 && rr.merit >= 0 && !rr._pillHint) {   // 透支（功德为负）回血丹锁死：这句教不了，不画饼（2026-12-11 试玩挂账；两清回正后下次进房照常教）
          rr._pillHint = true;
          this.float('行囊里有颗回春丹 - 开行囊吃了多一条命', '#7de89a', this.px, this.py - 44, 11);
        }
      }
    }

    {   // 赌桌梗浮字：上一扇门留下的嘲讽 / 妖气里程碑（换房不丢）；新妖首秀有一句开场白
      const rr = Rogue.run;
      if (rr._taunt) { this.float(rr._taunt, '#c8a2ff', 180, this.mapY + 120, 13); rr._taunt = null; }
      if ((cfg.mobs || []).some(m => m.debut)) this.float('刷新新妖 - 看清再贴脸', '#ff9f6b', 180, this.mapY + 74, 11);
    }

    // 吐纳诀：每进入新房间回复 15% 气血
    if (Events.has(Rogue.run, 'tuna')) {
      const mh = Talents.maxHp(Rogue.run);
      if (Rogue.run.hp < mh) {
        const h = Math.min(mh - Rogue.run.hp, Math.round(mh * 0.15));
        Rogue.run.hp += h;
        this.float(`吐纳诀 +${h}`, '#2ecc71', this.px, this.py - 44, 12);
      }
    }

    {   // 平民过了第一关的怂恿弹窗（startNextLayer 播种在 run 上）：随本房教学提示一起定格弹出，排最前
      const rr = Rogue.run;
      if (rr._recruitTips) {
        this._tipQueue = this._tipQueue || [];
        this._tipQueue.unshift(...rr._recruitTips);
        rr._recruitTips = null;
      }
    }

    if (!Rogue.run._tutorial) this._flushTips('fight');   // 教学提示定格收口：关头机制/第1波生死规则（馈赠台等弹窗在台则让位）；教学关不弹（生死课留给正式第一关，2026-12-08）
  }

  // ---------- 生成 ----------
  _mobStats(variant, layer, opts = {}) {
    const base = CONFIG.ROGUE.MOBS[variant];
    const c = CONFIG.layerCfg(layer);
    const mdK = CONFIG.ROGUE.MODES[Rogue.run.mode] || {};   // 邪修逐关曲线（2026-12-12）：怪血/怪速/咬人间隔按关取——前2关又脆又慢又稀、第3关起血回到 ×2、第5关起全量值；没配曲线的模式原样走 run 上的值
    const mm = +CONFIG.layerRamp(mdK, 'hp', layer, Rogue.run.mobMult || 1) || 1;   // 模式血量轴：邪修2（关1-2 ×1.2 站桩两刀，关3回全量）/仙二代关1-4 走自家 ramp 1.5→3 开局降血（2026-12-17 用户「开局变种打起来太慢」，妖王房不吃 ramp 照全量 mobMult）
    const spdM = +CONFIG.layerRamp(mdK, 'mobSpd', layer, Rogue.run.mobSpd || 1) || 1, biteM = +CONFIG.layerRamp(mdK, 'atkInt', layer, Rogue.run.atkIntMult || 1) || 1;
    const s = {
      variant, hp: Math.round(base.hp * c.hpMult * mm), maxHp: Math.round(base.hp * c.hpMult * mm),
      atk: Math.round(base.atk * c.atkMult * mm), speed: (base.speed + c.speedAdd) * spdM,   // 移速轴：仙二代0.75慢/邪修逐关爬到1.4快（2026-12-04 用户拍三模式人设）；妖王不吃这条（_spawnBoss 自建属性）
      scale: base.scale, drop: base.drop,
      atkInt: base.atkInt * biteM, range: base.range,   // 攻频轴：邪修逐关收到 ×0.6 咬得勤（2026-12-04 用户拍「攻击频次高」）
      ranged: base.ranged || null, shootT: 1,
      behavior: base.behavior || null,                  // 新行为：bomb自爆/split分裂/shielder盾卫/summoner唤妖
      x: 0, y: 0, flash: 0, atkTimer: (U.randInt(5, 15) / 10) * Math.max(1, +CONFIG.layerRamp(mdK, 'hesi', layer, biteM) || 1),   // 头一口的迟疑：贴到跟前多久才敢第一次抬手。缺省跟咬人间隔同乘，只拉长不缩短（全量值 ×0.6 照旧不碰）；邪修前两关可单独给 hesi——治「两只同时上、第二只等完必定咬一口」
      wanderT: 0, tx: 0, ty: 0, home: null,
      aggroed: false, alertT: 0, flank: (Math.random() * 2 - 1) * 1.1,   // 围攻：侧翼角（弧度）
      miniboss: false, boss: false, affix: null,
    };
    const meta = opts.skin && CONFIG.ROGUE.SKIN_META[opts.skin];     // 军衔阶梯（用户定）：妖/精/怪=血攻速防四维拉开，变种一律怪级起步
    const T = meta && CONFIG.ROGUE.MOB_TIER[meta.tier];
    s.name = meta ? meta.name : null;
    s.tier = meta ? meta.tier : null;
    s.def = T ? T.def : 0;
    if (T) {
      s.hp = Math.round(s.hp * T.hpMult); s.maxHp = s.hp;
      s.atk = Math.round(s.atk * T.atkMult);
      s.speed *= T.speedMult;
      s.fxBoost = T.fxBoost || 1;                    // 特效轴倍率：变种档1.5，其余档1
    }
    if (this.waveMode) {                             // 波次 ramp：移速每波+2%、血量每波×1.025（乙案，波30≈2.1倍），体型随关微涨——隐藏曲线不上屏
      s.speed *= Rogue.waveSpeedMult(Rogue.run.wave);
      s.hp = Math.round(s.hp * Rogue.waveHpMult(Rogue.run.wave)); s.maxHp = s.hp;
      s.scale *= MobLook.grow(this.stage);
    }
    if (opts.buff) {                                 // 词缀妖（每关铺一种新buff）：词条改属性+留标签
      const A = CONFIG.ROGUE.MOB_AFFIX[opts.buff];
      s.buff = opts.buff; s.buffName = A.name; s.buffColor = A.color;
      if (A.speedMult) s.speed *= A.speedMult;
      if (A.atkMult) s.atk = Math.round(s.atk * A.atkMult);
      if (opts.buff === 'furious') s.atkInt *= 0.75;   // 高攻（1心制适配）：出手快三成+命中撞人，光堆攻数值没意义
      if (A.hpMult) { s.hp = Math.round(s.hp * A.hpMult); s.maxHp = s.hp; }
    }
    if (opts.elite) {
      const E = CONFIG.ROGUE.ELITE_AFFIX;
      s.elite = true;                                 // 实体携带精英标记（妖口夺食/以牙还牙等读这个）
      s.hp *= E.statMult; s.maxHp = s.hp; s.atk *= E.statMult;
      s.scale *= E.scaleMult; s.drop *= E.dropMult;
      s.affix = Math.random() < 0.5 ? '狂暴' : '硬化';
      if (s.affix === '狂暴') s.atkInt *= 0.67;
    }
    if (opts.miniboss) {
      const M = CONFIG.ROGUE.MINIBOSS;
      s.hp *= M.statMult; s.maxHp = s.hp; s.atk *= M.statMult;
      s.scale *= M.scaleMult; s.drop = 0;             // 奖励由层结算给
      s.miniboss = true;
      if (Rogue.tianmingOneHp(Rogue.run, layer)) { s.hp = 1; s.maxHp = 1; }   // 天命所归：最后一关的守关妖同样只剩 1 滴血
    }
    if (Rogue.run.mode === 'normal' && layer <= 3) s.speed *= 0.85;   // 平民前三关减压（2026-12-03 用户拍「稍微小心一点不会死」）：妖物移速 -15%，关4起恢复；关3妖王不吃这条（_spawnBoss 自建属性不走 _mobStats，2026-12-03 用户拍「妖王强度不变」）
    if (Rogue.run.mode === 'normal' && layer === 1 && Rogue.run.wave <= 2) s.speed *= 0.8;   // 第1关头两波再减压一档（2026-12-08 用户拍「修2」=第10轮散修第1波劝退账：1条命新手还没学会走位就没了；叠前三关≈全程七折，波3起恢复）
    // （2026-12-03 曾按「跑不出攻击范围」给自爆妖封顶玩家9折，用户同日撤回：「后期命多了其实炸也无所谓，增加难度是有趣味性的」——变种自爆 121 vs 玩家 75 的追杀压力是故意的设计，威胁性怪的强度别默认削）
    return s;
  }

  _spawnPoints() {
    const R = CONFIG.ROOM, sp = [];
    for (let i = 0; i < 12; i++) {                    // 刷新点全图随机撒（用户令：不再固定点位/固定从上方来），取用时再按离玩家距离过滤
      const cx = U.randInt(0, R.COLS - 1), ry = U.randInt(1, R.ROWS - 2);
      sp.push({ x: cx * R.TILE + R.TILE / 2, y: this.mapY + ry * R.TILE + R.TILE / 2 });
    }
    return sp;
  }

  // 精英定额打标：把本波中的一只指定为精英（预算用完即止，杜绝随机掉包）
  _tagEliteList(list) {
    if (!this.eliteBudget || this.eliteBudget <= 0 || !list.length) return;
    // 续玩重建时名单里可能已带精英标记：按“本房总额”补差，不重复叠加（否则读档一次多一只精英）
    this.eliteBudget = Math.max(0, this.eliteBudget - list.filter(m => m.elite).length);
    while (this.eliteBudget > 0) {
      const cands = list.filter(m => !m.elite);
      if (!cands.length) break;
      U.pick(cands).elite = true;
      this.eliteBudget--;
    }
  }

  // 词缀妖打标：本关新词缀每波保底1只（首秀），其余怪15%概率带任意已解锁词缀
  _tagBuffList(list, fresh) {
    const table = CONFIG.ROGUE.AFFIX_AT_STAGE;
    const ids = Object.keys(table).filter(s => +s <= this.stage).map(s => table[s]);
    if (!ids.length || !list.length) return;
    const cands = () => list.filter(m => !m.buff && !m.elite && m.variant !== 'boss');
    const nid = table[this.stage];
    if (fresh && nid && cands().length) U.pick(cands()).buff = nid;
    for (const m of cands()) if (Math.random() < 0.15) m.buff = U.pick(ids);
  }

  // 补波：从层曲线生成一批，落点避开玩家，带召唤圈提示
  _pawnToll() {                                       // 典当契：每波开始还1颗心当债（最后一颗庄家不收，借寿补得回来）；按波次守卫，续玩/重打同一波不重复扣
    const r = Rogue.run;
    if (r && r.contract === 'pawn' && r._pawnWaved !== r.wave) {
      r._pawnWaved = r.wave;
      if (r.hp > 1) {
        r.hp -= CONFIG.ROGUE.CONTRACTS.pawn.waveHpCost;
        this.float('折寿抵账 - 支付1条命', '#ff9f6b', 180, this.mapY + 100, 12);
      } else this.float('最后一条命，债主不收', '#9aa0b5', 180, this.mapY + 100, 11);
    }
  }

  _juebieshiFX() {                                    // 诀别诗（2026-12-17）：拿牌横幅+降档教学——旗子守卫自记，跨关重建房/续玩重打不重复飘
    const r = Rogue.run;
    if (!r || !Origins.has(r, 'juebieshi')) return;
    if (!r._jbsShown) { r._jbsShown = true; this.queueBanner({ text: '诀别诗 · 心火只留一颗', t: 2.2 }); }
    if (r.layer >= CONFIG.JUEBIESHI_FADE[0] && !r._jbsFade1) { r._jbsFade1 = true; this.float('诗淡了 - 折算降一档', '#ffd166', 180, this.mapY + 120, 12); }
    if (r.layer >= CONFIG.JUEBIESHI_FADE[1] && !r._jbsFade2) { r._jbsFade2 = true; this.float('诗念到头了 - 折算到此为止', '#9aa0b5', 180, this.mapY + 120, 12); }
  }

  _debtInterest() {                                   // 透支利息：DU狗每波开始支付（2026-12-04 用户拍A「利滚利」：债开始咬命，不只锁药）。
    // 2026-12-11 用户拍两刀：①后期利息递增——波1-15 每波1条命（现状），波16起每波2条（CONFIG.debtInterest；只动透支这一道，典当契/借据不动）；
    // ②功德两清（_leverPayoff）：本局一次性结清，此后每波利息不再扣（递增后的也归零）——连杀免息无可冲销、香火情无息可代，自然空转不出异常。
    // 最后一条免收守卫与 _intWaved 防重复守卫语义原样保留：递增只是把当波应扣量从1变2，「剩余不足应扣额则只扣到剩1」=「打死不收」精神不变；
    // 实付账落 _freeInt（连杀免息冲销用，按当波实付全额冲——后期一次免2条，钩子随难度同步变值钱；功德代付的不冲：免息只退命，2026-12-11 拍板）
    const r = Rogue.run;
    if (r && r.mode === 'lever' && r._intWaved !== r.wave) {
      r._intWaved = r.wave;
      if (r._leverPayoff) return;                     // 功德两清已结清：本局利息恒 0，什么都不做也不飘字
      if (r.wave <= 5) {                              // 开荒免息（2026-12-11 难度调整）：前5波不收息——5条命缓冲正好覆盖前两个总台+契约，攒两清功德的窗口；第6波起利息恢复、波16递增不变；免息/香火情无息可冲自然空转（同两清批先例）
        if (!r._openGraceShown) { r._openGraceShown = true; this.float('透支免息 - 第6波起每波1条命', '#9aa0b5', 180, this.mapY + 120, 12); }
        return;
      }
      const amt = CONFIG.debtInterest(r.wave);
      if (r.hp > 1) {
        const rate = CONFIG.ROGUE.XIANGQING_RATE;
        if (Talents.count(r, 86) > 0 && CONFIG.meritEarned(r) >= rate * amt) {   // 香火情（批3新卡86）：透支利息改扣功德，100功德抵1条命（默认自动；已赚功德不足走下面照扣——判定用已赚口径，净功德恒负的底盘不算数）
          r.merit -= rate * amt;
          this.float(`香火抵息 - ${rate * amt}功德`, '#ffd166', 180, this.mapY + 120, 12);
          r._freeInt = { wave: r.wave, t0: performance.now(), n: 0, paid: rate * amt, kind: 'merit', done: false };
        } else {
          const take = Math.min(amt, r.hp - 1);       // 剩余不足应扣额只扣到剩1（「打死不收」精神原样保留，2026-12-11 递增批注）
          if (take > 0) {
            r.hp -= take;
            if (Talents.count(r, 86) > 0) this.float(`功德不够 - 照扣${take}条命`, '#9aa0b5', 180, this.mapY + 144, 11);   // 词单5：代付失败如实报（数字随实扣，递增后可为2）
            this.float(`-${take}条命 - 心魔反噬（透支）`, '#ff6b81', 180, this.mapY + 120, 13);   // 递增浮字如实：第一波扣2时就是「-2条命 - 心魔反噬（透支）」（数字随实际应扣量）；「心魔反噬」四字是 12-04 用户修仙化时亲自换上的，不动
            if (r._awakened && r._awakened.ming) r._intStakeWave = r.wave + 1;   // 利息转筹码（批3钩子c，随命线觉醒白送）：付息那 1 段→下一波波间保底×2（递增后按全额转；只认付命的息，功德抵付的不转）
            r._freeInt = { wave: r.wave, t0: performance.now(), n: 0, paid: take, kind: 'hp', done: false };
          } else this.float('最后一条命，反噬免收', '#9aa0b5', 180, this.mapY + 120, 12);
        }
      } else this.float('最后一条命，反噬免收', '#9aa0b5', 180, this.mapY + 120, 12);
    }
  }

  _freeIntKill() {                                    // 连杀免息（批3钩子a，lever 常驻全局判定，不绑卡不绑觉醒——裸 build 够不着=天然门槛）：
    // 波初利息照常挂账；开波 15 秒内杀满 15 只→当场冲销当波利息+浮字。超窗或已冲销即停表。两清后 _freeInt 不立账=判定自然不触发
    const r = Rogue.run;
    const fi = r && r._freeInt;
    if (!fi || fi.wave !== r.wave || fi.done) return;
    const C = CONFIG.ROGUE, winMs = C.FREE_INTEREST_SECS * 1000;
    if (performance.now() - fi.t0 > winMs) { fi.done = true; return; }   // 窗口已过：本波免不了了
    fi.n++;
    if (fi.n >= C.FREE_INTEREST_KILLS) {
      fi.done = true;
      if (fi.paid > 0 && fi.kind === 'hp') {           // 免息只退命（2026-12-11 拍板：香火情代付的功德照扣不退——原额退功德把代付吞回去，两钩子叠着近乎免费；改后叠加=真实机会成本，功德代付的局连杀达标也不退款不飘字）
        r.hp = Math.min(Talents.maxHp(r), r.hp + fi.paid);
        this.float('利息免收 - 15杀·15秒', '#7de89a', 180, this.mapY + 120, 13);
      }
    }
  }

  _rollModes(C) {                                     // 场上特殊模式≤4家（用户令 2026-11-30）：沿用场上已活的，再从池里随机补足
    const alive = [];
    for (const m of this.mobs)
      if (m.hp > 0 && m.variant !== 'boss' && CONFIG.ROGUE.MOBS[m.variant] &&
          CONFIG.ROGUE.MOBS[m.variant].behavior && !alive.includes(m.variant)) alive.push(m.variant);
    const out = alive.slice(0, 4);
    const rest = C.mobPool.filter(v => CONFIG.ROGUE.MOBS[v] && CONFIG.ROGUE.MOBS[v].behavior && !out.includes(v));
    while (out.length < 4 && rest.length) out.push(rest.splice(U.randInt(0, rest.length - 1), 1)[0]);
    return out;
  }

  _nextWave(C) {
    if (Origins.has(Rogue.run, 'chiyi')) this._graceT = 3;   // 迟疑：新窝落地，妖物愣三秒
    const remain = this.quota - this.roomKills;
    const md = CONFIG.ROGUE.MODES[Rogue.run.mode] || {};
    const capBase = C.spawnCap + (this.waveMode ? Math.floor((Rogue.run.wave - 1) / 5) : 0) + (md.capAdd || 0);   // 同屏上限随波放宽（波30=+5）；邪修蜂拥+12
    const leverFloor = Math.min(md.fieldN || 16, 6 + this.cfg.layer * 2);   // 邪修前轻后重（2026-12-09 用户拍）：关1=8/关2=10/关3=12/关4=14/关5+=16，把高难筛选拉进中后期
    let cap = (this.cfg.layer <= 2 && Rogue.run.mode !== 'lever') ? Math.min(capBase, 4)
      : (Rogue.run.mode === 'lever' && this.cfg.layer <= 4 ? Math.min(capBase, leverFloor + 2) : capBase);   // 序章同屏≤4；邪修前4关渐进，关5起全量放开
    if (Rogue.run.mode === 'normal') {
      if (this.cfg.layer === 1 && Rogue.run.wave <= 2) cap = Math.min(capBase, 3);   // 第1关头两波再减压（2026-12-08 用户拍「修2」=第10轮散修第1波劝退账）：同屏≤3，波3起回到≤5
      else if (this.cfg.layer <= 3) cap = Math.min(capBase, 5);  // 平民前三关减压（2026-12-03 用户拍「稍微小心一点不会死；同屏怪压到5只」）：同屏≤5，关4起恢复
      else cap = Math.max(cap, 8);                               // 平民同屏≥8（用户令：怪要密），关4起恢复
    }
    const n = Math.max(1, Math.min(C.waveSize, cap - this.mobs.length, remain));
    const list = Rogue.spawnWave(this.cfg.layer, n, this._rollModes(C));
    this._tagEliteList(list);
    this._tagBuffList(list, !this._buffTagged || Origins.has(Rogue.run, 'taozhai'));   // 讨债：每波必带词缀；常规只保底首秀窝
    this._buffTagged = true;
    const minSpawn = (this.cfg.layer === 1 && Rogue.run.wave === 1 && !Rogue.run._tutorial) ? 150 : 80;   // 开局第一波刷点保底拉远（2026-12-18 阿澈第1轮「第一波5秒撞上贴脸刷的妖暴毙」：80px 手一动就撞脸上，150≈两步路程留反应窗；教学关本来不刷怪不参与）
    let sp = this._spawnPoints().filter(p => U.dist(p.x, p.y, this.px, this.py) > minSpawn);
    if (Rogue.run.mode === 'normal' && this.cfg.layer === 1 && Rogue.run.wave <= 2)   // 头两波刷点压进 300 脱战线内：300 外的怪每帧被「追丢脱战」解掉战意，最近怪锁战意也压不过它（room.js:1528 后手于 :634），站桩不动的玩家眼前永远没怪走近、波卡死——怪减到 3 只后此局才高发（2026-12-08 验「修2」发现）
      sp = sp.filter(p => U.dist(p.x, p.y, this.px, this.py) <= 260);
    const pool = sp.length ? sp : this._spawnPoints();
    list.forEach((m, i) => {
      const s = this._mobStats(m.variant, this.cfg.layer, { elite: m.elite, miniboss: m.miniboss, buff: m.buff, skin: m.skin });
      if (m.skin) s.skin = m.skin;
      const p = pool[i % pool.length];
      s.x = p.x + U.randInt(-20, 20); s.y = p.y + U.randInt(-20, 20);
      s.home = { x: s.x, y: s.y };
      this.mobs.push(s);
      this._meetVariant(s);   // 新妖首见弹窗
      this._ringFx(s.x, s.y - 10, m.buff ? CONFIG.ROGUE.MOB_AFFIX[m.buff].color : '#7f5ddf', 26, 0.35);
      if (m.elite) {
        this._ringFx(s.x, s.y - 10, '#ff9f6b', 40, 0.5);
        this.float('精英现身！', '#ff9f6b', s.x, s.y - 44, 12);
        Sfx.play('summon');
      } else if (m.buff) {
        const A = CONFIG.ROGUE.MOB_AFFIX[m.buff];
        this.float(A.name + '妖', A.color, s.x, s.y - 44, 12);
      }
    });
    if (!this._waveHintShown) {                        // 补波提示：每房只飘一次，免得糊屏
      this._waveHintShown = true;
      this.float('妖气翻涌 - 还剩' + Math.max(0, this.quota - this.roomKills) + '只', '#9b8ae0', this.px, this.py - 66, 11);
    }
  }

  _spawnMobs(list) {
    const sp0 = this._spawnPoints();
    const minSpawn = (this.cfg.layer === 1 && Rogue.run.wave === 1 && !Rogue.run._tutorial) ? 150 : 80;   // 开局第一波同款保底（2026-12-18 阿澈第1轮，见补波处注）
    const spf = sp0.filter(p => U.dist(p.x, p.y, this.px || 180, this.py || 400) > minSpawn);   // 随机点位也避开玩家
    const sp = spf.length ? spf : sp0;
    list.forEach((m, i) => {
      const s = this._mobStats(m.variant, this.cfg.layer, { elite: m.elite, miniboss: m.miniboss, buff: m.buff, skin: m.skin });
      if (m.skin) s.skin = m.skin;                   // 随机皮肤贴图（矢量史莱姆兜底）
      const p = sp[i % sp.length];
      s.x = p.x + U.randInt(-20, 20); s.y = p.y + U.randInt(-20, 20);
      s.home = { x: s.x, y: s.y };
      this.mobs.push(s);
      this._meetVariant(s);   // 新妖首见弹窗
      if (m.elite) this.float('精英现身！', '#ff9f6b', s.x, s.y - 44, 12);   // debut浮字退役（2026-12-01 用户拍）：首见撞弹窗标题、回头撞头顶红名，认怪归红名
      else if (m.buff) {
        const A = CONFIG.ROGUE.MOB_AFFIX[m.buff];
        this.float(A.name + '妖', A.color, s.x, s.y - 44, 12);
      }
    });
    this.mobsLeft = this.mobs.length;
  }

  _meetVariant(s) {                                   // 新妖首次照面：记入会话名单+排弹窗
    if (!s.behavior || !Save.data) return;
    const mv = Save.data.metVariants = Save.data.metVariants || [];
    if (mv.includes(s.variant)) return;
    mv.push(s.variant);
    this._debutQueue.push({ kind: 'debut', variant: s.variant, name: DEBUT_NAMES[s.variant] || '妖物', hint: DEBUT_HINTS[s.variant] || '', skin: s.skin || null, prev: null });
    if (!this.modal) this._nextDebut();
  }

  _nextDebut() {                                      // 出队一张：先确认台空再出队，绝不先 shift 再丢弃
    if (this.modal || !this._debutQueue || !this._debutQueue.length) return;
    if (this._hudieFx && this._hudieFx.length) return;   // 蝴蝶连锁飞行中不插首见弹窗（update 每帧再来问，飞完自动出队；同升级弹窗压拍口径）
    const d = this._debutQueue.shift();
    d.prev = this.state;
    this.modal = d;
    this.state = 'debut';
  }

  _spawnBoss() {
    const r = Rogue.run;
    let m;
    if (this.waveMode && Rogue.isFinalWave(r.wave)) {
      // 波30终关：妖王=玩家自己的镜像「赢家」（职业精灵放大一号，终关血量乘区按人物在 rogue 侧补上：散修×6 / 邪修×15 / 仙二代不动）
      m = Rogue.spawnMirrorBoss(r);
    } else {
      const B = CONFIG.ROGUE.BOSS, C = CONFIG.layerCfg(this.cfg.layer);
      const info = CONFIG.ROGUE.BOSS_LIST[(this.cfg.bossIdx || 1) - 1] || { slot: 'boss_05', name: '妖王' };
      const finalMult = info.final ? 1.3 : 1;        // 99 终极妖王额外加压（旧层流路径）
      const mm = r.mobMult || 1;                     // 模式倍率同步到妖王
      m = {
        variant: 'boss', boss: true, bossName: info.name, bossSlot: info.slot,
        hp: Math.round(B.hp * C.hpMult * 0.6 * finalMult * mm * (Origins.has(r, 'yaoluan') ? 0.8 : 1)),
        maxHp: Math.round(B.hp * C.hpMult * 0.6 * finalMult * mm * (Origins.has(r, 'yaoluan') ? 0.8 : 1)),   // 妖乱：妖王血-20%
        atk: Math.round(B.atk * C.atkMult * finalMult * mm),
        speed: (B.speed + C.speedAdd) * (this.waveMode ? Rogue.waveSpeedMult(r.wave) : 1),
        scale: B.scale, drop: 0, atkInt: 1.8, range: 30,
        ranged: null, shootT: 0, x: 0, y: 0, flash: 0, atkTimer: 1, wanderT: 0, tx: 0, ty: 0,
        home: null, summonStage: 0, miniboss: false, affix: null,
        bossPhase: 1, pat: null, patCd: 2.5, charge: null,
      };
    }
    if (Rogue.tianmingOneHp(r, r.layer)) { m.hp = 1; m.maxHp = 1; }   // 天命所归：最后一关的妖王只剩 1 滴血（血上限一起压到 1，否则出生即判进二阶段）
    m.x = CONFIG.ROOM.COLS * CONFIG.ROOM.TILE / 2;
    m.y = this.mapY + 120;
    m.home = { x: m.x, y: m.y };
    this.mobs.push(m);
    if (m.beauty) {                                  // 美女赢家开场自带一圈舔狗（2026-12-09 用户拍「身边围绕大量的狗召唤物」），后续召唤照常补到成群
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6 + 0.35;
        const s = this._mobStats('green', 3, { skin: 'mob_tiangu' });
        s.skin = 'mob_tiangu'; s._tiangu = true;     // _mobStats 不回填 opts.skin 显式钉皮肤；_tiangu=护主计数
        s.x = U.clamp(m.x + Math.cos(a) * 72, 20, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 20);
        s.y = U.clamp(m.y + 42 + Math.sin(a) * 34, this.mapY + 30, this.mapY + this.MH - 20);
        s.home = { x: s.x, y: s.y };
        this.mobs.push(s);
      }
    }
    this.mobsLeft = 1;
    this.banner = { text: `妖王 - ${m.bossName} 出阵`, t: 2.5 };
    this.float('最可怕的东西：超长前摇和零帧起手', '#ff9f6b', 180, this.mapY + 60, 11);
    this.bossIntro = 2.0;                            // 出场黑幕+立绘C位+名帖（2026-12-01 用户拍「出场太草率」：加立绘大图+拉长定格）
  }

  _summonBossAdds(boss) {
    const alive = this.mobs.filter(m => m.variant !== 'boss').length;
    const beauty = !!boss.beauty;                     // 美女赢家：唤的是舔狗，而且量大成群（2026-12-09 用户拍）
    const count = beauty ? 5 : CONFIG.ROGUE.BOSS.summonCount;
    const cap = beauty ? 12 : CONFIG.ROGUE.BOSS.summonCap;
    const n = Math.min(count, cap - alive);
    for (let i = 0; i < n; i++) {
      const s = beauty
        ? this._mobStats('green', 3, { skin: 'mob_tiangu' })   // 赢家的天狗：献媚小奶狗成群围上来
        : this._mobStats('green', 3, { skin: Rogue._skin('green') });   // 妖王帮手走绿池=蛇王唤本家小蛇（带名带档）
      if (beauty) { s.skin = 'mob_tiangu'; s._tiangu = true; }   // _mobStats 不回填 opts.skin 必须显式钉；_tiangu=护主计数（2026-12-09 实机抓到：不钉=召出一圈绿史莱姆）
      s.x = boss.x + U.randInt(-60, 60); s.y = boss.y + U.randInt(20, 60);
      s.home = { x: s.x, y: s.y };
      this.mobs.push(s);
    }
    if (n > 0) {
      Sfx.play('summon');
      this.shake = 4;
      this._ringFx(boss.x, boss.y - 14, beauty ? '#ff9f6b' : '#8e44ad', beauty ? 96 : 80, 0.4);
      this.float(beauty ? '仙女唤出天狗！' : '妖王唤出小妖！', beauty ? '#ffd166' : '#ff6b81', this.px, this.py - 44, 13);
    }
  }
  _tianguAlive() { return this.mobs.reduce((n2, x) => n2 + (x._tiangu && x.hp > 0 ? 1 : 0), 0); }   // 活着的天狗数：>0=赢家免伤（天狗护主，2026-12-09 用户拍）

  // ---------- 工具 ----------
  float(text, color, x = this.px, y = this.py - 26, size = 12, opts = {}) {
    this.floats.push(new FloatText(x, y, text, color, { size, ...opts }));   // opts：说明句要停得久、飘得慢（dur/vy）
  }
  _hitstop(s) { this.hitstop = Math.max(this.hitstop || 0, s); }   // 顿帧：世界短暂定格（打击感）
  _streakStyle(n) {                                    // 连斩计数的样子：越连越大越红（纯表现）
    if (n >= 50) return { c: '#ff6b81', s: 20 };
    if (n >= 20) return { c: '#ff9f6b', s: 18 };
    if (n >= 10) return { c: '#ffd166', s: 17 };
    return { c: '#e6eaf4', s: 15 };
  }
  inMap(x, y) { return x > 8 && x < CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 8 && y > this.mapY + 8 && y < this.mapY + this.MH - 8; }
  _ended() { return this.state === 'dead' || this.state === 'win' || (typeof Main !== 'undefined' && (Main.scene !== 'room' || Main.room !== this)); }

  // ---------- 帧循环 ----------
  update(dt) {
    const P = CONFIG.PLAYER, r = Rogue.run;
    {   // 掉到只剩1条命：不管怎么掉的（挨打/典当支付/押局输了）都喊一声，回血后再掉还会再喊（2026-12-03 用户拍「可以」）
      if (r && this._lastHp != null && this._lastHp > 1 && r.hp === 1)
        this.float('剩1条命', '#ff6b81', 180, this.mapY + 100, 12);
      if (r) this._lastHp = r.hp;
      if (r && r._faceMeme && r.hp >= Talents.maxHp(r) * 0.5) r._faceMeme = false;   // 濒死那句（「剩N条命 - 未识别到人脸」）回到半血以上就重新上膛，再掉下去还会喊——同上一行「剩1条命」的规矩（2026-12-03 用户拍）；原先一局只喊一次，仙二代改成原地复活后，复活回满再掉下去就没人提醒了（2026-12-05）
    }
    if (this._debutQueue.length && !this.modal) this._nextDebut();   // 前一张弹窗收了，队里还有新妖接着讲
    if (r._tutorial && r._tut) {                      // 教学关：四步全练成自动出发（2026-12-08 用户拍）
      const T = r._tut;
      if (!this._tutDone && T.tap && T.drag && T.roll && T.cast) {
        this._tutDone = true;
        this.float('四种操作都学会了 - 出发！', '#7de89a', 180, this.mapY + 100, 14);
        Sfx.play('event');
        this._tutExitT = 1.2;
      }
      if (this._tutExitT > 0) { this._tutExitT -= dt; if (this._tutExitT <= 0) Main.exitTutorial(); }
    }
    if (this.hitstop > 0) { this.hitstop -= dt; return; }   // 顿帧：世界定格（打击感），一切表现一并暂停
    const fdt = dt;                                   // 蝴蝶专用原始步长（子弹时间里蝴蝶比世界快一档，见 fx 走表）
    if (this._hudieFx && this._hudieFx.length) dt *= CONFIG.BUTTERFLY_SLOWMO;   // 子弹时间：蝴蝶连锁在飞=全场慢速放镜头（2026-12-17 用户拍「为了表现效果让整个画面慢速」；飞完下一帧自动回原速，弹窗压拍同口径等飞完）
    if (this.banner && !this.modal) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }   // 弹窗定格期间不消耗横幅倒计时，关掉弹窗后完整亮出关名
    if (!this.banner && !this.modal && this._bannerQ && this._bannerQ.length) this.banner = this._bannerQ.shift();   // 队首上屏：关名亮完才轮到排队的到账通知
    if (this.bossIntro > 0) this.bossIntro -= dt;
    {   // 十关换景：关号变了起一轮压黑换幕（0.45s压黑→最黑那刻换图→0.45s揭黑；2026-12-03 用户拍「借妖王黑幕机件做渐变」）
      if (this._bgShown == null) this._bgShown = this.stage;                        // 进房首帧直接亮本关景，不起幕
      else if (this._bgShown !== this.stage && !(this._bgFade > 0) && !this.modal) this._bgFade = 0.9;   // 弹窗在台不起幕（2026-12-03 老周第9轮「换景被弹窗盖住=白换」）：台清了再压黑
      if (this._bgFade > 0) {
        this._bgFade -= dt;
        if (this._bgFade <= 0.45 && this._bgShown !== this.stage) this._bgShown = this.stage;   // 半程换图
        if (this._bgFade < 0) this._bgFade = 0;
      }
    }
    if (this.playerFlash > 0) this.playerFlash = Math.max(0, this.playerFlash - dt * 3);
    if (this.invuln > 0) this.invuln -= dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);
    if (this.hurtFx > 0) this.hurtFx = Math.max(0, this.hurtFx - dt * 2.4);
    // 燃血诀：每秒流失1%上限气血（不致死，战斗中才烧）
    this._drainT = (this._drainT || 0) + dt;
    if (this._drainT >= 1) {
      this._drainT -= 1;
      const rr = Rogue.run;
      if (Events.has(rr, 'ranxue') && this.state === 'fight' && rr.hp > 1)
        rr.hp = Math.max(1, rr.hp - Math.max(1, Math.round(Talents.maxHp(rr) * 0.01)));
    }
    const frozenCast = this._skillStopT > 0;          // 技能定格（2026-12-08 用户拍）：全场冻结只走特效与浮字，蓄满一圈引爆
    if (frozenCast) this._skillStopT = Math.max(0, this._skillStopT - dt);
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.t += dt;
      if (p.t >= p.dur) { this.parts.splice(i, 1); continue; }
      if (p.vx != null && p.vy != null) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.9; p.vy *= 0.9; }   // 仅带速度的粒子（符纸/火圈/烧痕无速度，动了会NaN隐形）
    }
    for (const f of this.floats) f.update(dt);
    this.floats = this.floats.filter(f => !f.dead);
    if (frozenCast) {
      if (this._castGlowT > 0) this._castGlowT = Math.max(0, this._castGlowT - dt);
      if (this._castTitleT > 0) this._castTitleT = Math.max(0, this._castTitleT - dt);
      if (this._skillCutT > 0) this._skillCutT = Math.max(0, this._skillCutT - dt);
      if (this._wipeCutT > 0) this._wipeCutT = Math.max(0, this._wipeCutT - dt);   // 必杀切屏照走表（2026-12-10：冻在淡入第一帧=被面板「盖住」的真凶）
      if (this._skillStopT <= 0 && this._skillBlast) this._skillDetonate();   // 定格到点：一圈炸开结账
      return;                                         // 冻结期：妖物/弹幕/鬼仆/玩家/波次全部停摆（真定格）
    }

    // 冻结战局：常规弹窗态之外，行囊/遭遇奇遇/开门态赠装/馈赠/三契/首见/提示/觉醒打开时世界同样暂停（看卡不该挨打）
      const paused = ['event', 'chest', 'talent', 'layer', 'elite', 'equip', 'branch', 'waveask', 'gift', 'contract', 'tip', 'debut', 'bossGate', 'awaken', 'fuse'].includes(this.state) ||
      (this.modal && (['bag', 'gift', 'contract', 'tip', 'debut', 'awaken'].includes(this.modal.kind) || this.modal._keepDoors ||
        (this.modal.kind === 'event' && this.modal.encounter)));
    if (paused) {
      if (this.modal && this._skillCutT > 0.32) this._skillCutT = 0.32;   // 弹窗开门：技能立绘立即进收尾滑出（2026-12-18 阿澈第1轮：2秒立绘压住奇遇弹窗第三个选项钮，17_skill_result.png 实锤；必杀切屏照 2026-12-10 拍板照演满不动）
      if (this._blastFlash > 0) this._blastFlash = Math.max(0, this._blastFlash - dt);   // 爆后弹出升级等弹窗时，让施法演出自然淡出收尾不卡屏
      if (this._castGlowT > 0) this._castGlowT = Math.max(0, this._castGlowT - dt);
      if (this._castTitleT > 0) this._castTitleT = Math.max(0, this._castTitleT - dt);
      if (this._skillCutT > 0) this._skillCutT = Math.max(0, this._skillCutT - dt);
      if (this._wipeCutT > 0) this._wipeCutT = Math.max(0, this._wipeCutT - dt);   // 必杀切屏在弹窗态照走表：清屏秒升级时，仙人要满透明度压着心法面板演满2秒再淡出（2026-12-10 用户拍「改」；原先藏在 !this.modal 闸里被冻在 12% 透明度=看着像被面板盖住）
      if (this.modal && this.modal.kind === 'waveask' && this.modal.cards) this._cardTick(dt);   // 读狗牌局：翻牌节奏照走表（弹窗暂停期唯一活着的推进器）
      // 挂机只代「杂活」弹窗（宝箱/装备）；技能三选一、奇遇抉择、层末三选、闸口买路钱必须玩家亲手点——保参与感
      const AUTO_KINDS = ['chest', 'equip'];
      if (this.idle && this.modal && AUTO_KINDS.includes(this.modal.kind)) {
        if (this.autoT === undefined) this.autoT = 0.6;
        this.autoT -= dt;
        if (this.autoT <= 0) { this.autoT = 0.6; this._autoModal(); }
      }
      return;
    }

    if (this._streakT > 0) { this._streakT -= dt; if (this._streakT <= 0) { this._streakT = 0; this._streak = 0; } }   // 连斩走表：窗口内没再斩就断（顿帧/弹窗/技能定格期间本函数走不到这里=不走表，看卡不亏连斩）
    if (this._streakPop > 0) this._streakPop = Math.max(0, this._streakPop - dt * 6);
    if (this._hitDir) { this._hitDir.t -= dt / CONFIG.PLAYER.HIT_DIR_T; if (this._hitDir.t <= 0) this._hitDir = null; }

    // 氪佬护底：功德恒不为负（有钱人透支不了这个字）——每帧钳制自愈，永远用得了道具
    if (Rogue.run.mode === 'whale' && Rogue.run.merit < 0) Rogue.run.merit = 0;

    // ---- v9 关卡机制：天降陨石/毒沼（预警圈收拢→结算；毒沼落地后成沼持续一段；必杀技清屏等待期不再刷/伤） ----
    if (this.state === 'fight' && !(this._wipeWait > 0)) { this._tickPuddles(dt); if (this._ended()) return; this._tickHook(dt); if (this._ended()) return; }   // 尸沼+勾魂规则：只在战斗态走表
    if (this.stageHazard && this.state === 'fight' && !(this._wipeWait > 0)) {
      const H = this.stageHazard, R2 = CONFIG.ROOM;
      this._hzT -= dt;
      if (this._hzT <= 0) {
        this._hzT = H.int * (0.85 + Math.random() * 0.3);
        const tx = U.randInt(40, R2.COLS * R2.TILE - 40);
        const ty = U.randInt(this.mapY + 60, this.mapY + this.MH - 40);
        this.hazards.push({ x: tx, y: ty, r: H.r, tele: H.tele, t: 0, kind: H.kind, dur: H.dur || 0, live: 0 });
      }
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        if (this._ended()) return;
        const h = this.hazards[i];
        if (h.kind === 'thunder') continue;           // 天雷走自己那张表（下面 tianglei 块），陨石/毒沼别把它当毒沼收了
        h.t += dt;
        if (h.kind === 'meteor') {
          if (h.t >= h.tele) {                            // 落点结算：圈内=1心
            this._fireFx(h.x, h.y, Math.round(h.r * 1.4), 20);
            this._ringFx(h.x, h.y, '#ffd166', h.r * 2.4, 0.4);   // 落地火光冲击环（用户令：要看得见落石火光）
            this.shake = Math.max(this.shake, 5);
            if (U.dist(this.px, this.py, h.x, h.y) <= h.r + 10) this._hurtPlayer(1);
            this.hazards.splice(i, 1);
            if (this._ended()) return;
          }
        } else {                                          // poison：落地成沼，持续内踩=1心/0.5s
          if (!h.live && h.t >= h.tele) { h.live = h.dur; this._ringFx(h.x, h.y, '#7de89a', h.r, 0.5); }
          if (h.live > 0) {
            h.live -= dt;
            h._tick = (h._tick || 0) - dt;
            if (h._tick <= 0) { h._tick = 0.5; if (U.dist(this.px, this.py, h.x, h.y) <= h.r) this._hurtPlayer(1); }
            if (h.live <= 0) this.hazards.splice(i, 1);
            if (this._ended()) return;
          }
        }
      }
    }

    // ---- 天打雷劈：黑白骨架豆丁散场（被劈死的妖出场后在这闪两三下再冒紫火星；不挂战斗态闸=必杀清屏等待期也不冻结演出） ----
    if (this._skulls.length) {
      for (let i = this._skulls.length - 1; i >= 0; i--) {
        const s = this._skulls[i];
        s.t -= dt;
        if (s.t <= 0) {
          if (s.dead) { this._spark(s.x, s.y - 14, '#c8a2ff', 12, 70); Sfx.play('die'); }
          this._skulls.splice(i, 1);
        }
      }
    }
    if (this._bolts.length) {                         // 粗雷走表：0.34秒抖闪后散
      for (let i = this._bolts.length - 1; i >= 0; i--) {
        const b = this._bolts[i];
        b.t += dt;
        if (b.t >= b.dur) this._bolts.splice(i, 1);
      }
    }
    if (this._hudieFx.length) {                       // 蝴蝶效应走表：白蝴蝶逐只飞落，落到即收账（连锁死算2只讨伐不结账）
      for (let i = this._hudieFx.length - 1; i >= 0; i--) {
        const b = this._hudieFx[i];
        b.t += fdt * CONFIG.BUTTERFLY_SLOW_F;         // 蝴蝶走原始钟×自身半速（世界慢它也慢，但比世界快一档=子弹时间的主角；落地判定照 butterfly 钟一律）
        if (b.t < 0) continue;                        // 负t=错峰还没起飞
        if (b.t >= b.dur) {
          const t = b.target;
          if (t && !t.dead && this.mobs.indexOf(t) >= 0) this._killMobByButterfly(t);
          this._hudieFx.splice(i, 1);
        }
      }
    }
    // ---- 天打雷劈（2026-12-15 用户拍「天打雷劈+黑白骨架」）：紫圈预警→落雷。普通小妖当场毙命=算配额不算斩妖（功德/经验/灵力/连杀全不结，天道收走）；
    //      特殊/精英/妖王吃6%最大寿命（波内3口帽）；劈你走地形1条。独立于 stageHazard 走表——妖王房 stageHazard 为 null 照劈（借天杀王是设计内）。 ----
    if (this.state === 'fight' && !(this._wipeWait > 0) && Origins.has(Rogue.run, 'tianglei')) {
      if (this._thdWaveSeen !== Rogue.run.wave) {       // 新一波：宽限重上膛 + 替天行道每波首只 + 波内吃雷口数清零
        this._thdWaveSeen = Rogue.run.wave;
        this._thdT = CONFIG.THUNDER_GRACE;
        this._thdTidaoShown = false;
        for (const m of this.mobs) m._thdHits = 0;
      }
      this._thdT -= dt;
      if (this._thdT <= 0) {
        this._thdT = CONFIG.THUNDER_INT * (0.85 + Math.random() * 0.3);   // 抖动=陨石机关同款
        const R2 = CONFIG.ROOM;
        const tx = U.randInt(40, R2.COLS * R2.TILE - 40);
        const ty = U.randInt(this.mapY + 60, this.mapY + this.MH - 40);
        this.hazards.push({ x: tx, y: ty, r: CONFIG.THUNDER_R, tele: CONFIG.THUNDER_TELE, t: 0, kind: 'thunder' });
        if (!Rogue.run._thdTaught) { Rogue.run._thdTaught = true; this.float('天雷 - 紫圈别站', '#c8a2ff', this.px, this.py - 60, 12); }   // 每局第一道预警时教一次（一行一条一个信息）
      }
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i];
        if (h.kind !== 'thunder') continue;
        h.t += dt;
        if (h.t >= h.tele) { this._thunderStrike(h); this.hazards.splice(i, 1); }
        if (this._ended()) return;
      }
    }

    const keys = (typeof Main !== 'undefined' && Main.keys) || {};
    const ix = (keys['ArrowLeft'] || keys['a'] ? -1 : 0) + (keys['ArrowRight'] || keys['d'] ? 1 : 0);
    const iy = (keys['ArrowUp'] || keys['w'] ? -1 : 0) + (keys['ArrowDown'] || keys['s'] ? 1 : 0);
    if (ix || iy) this.idle = false;
    if (ix) this.face = ix;
    this.moving = !!(ix || iy);
    // 键盘接管时清掉触屏指令
    if (ix || iy) { this.walkTo = null; this.target = null; }
    // 点地移动 / 拖动摇杆：朝落点走，到达即停（无碰撞拦截；挂机托管时不抢方向盘）
    if (this.walkTo && !this.idle) {
      const dx = this.walkTo.x - this.px, dy = this.walkTo.y - this.py, dd = Math.hypot(dx, dy);
      if (dd < 7) { this.walkTo = null; this.moving = false; }
      else {
        const step = P.SPEED * Talents.speedMult(r) * dt;
        this._tryMove(dx / dd * step, dy / dd * step);
        if (Math.abs(dx) > 4) this.face = dx > 0 ? 1 : -1;
        this.moving = true;
      }
    }
    if (this.lungeT > 0) this.lungeT = Math.max(0, this.lungeT - dt);
    if (this.swingT > 0) this.swingT = Math.max(0, this.swingT - dt);
    this.atkTimer -= dt; this.skillCd = Math.max(0, this.skillCd - dt);
    if (this._shenliTipT > 0) this._shenliTipT -= dt;
    if (this._ultTipT > 0) this._ultTipT -= dt;
    if (this._numTipT > 0) this._numTipT -= dt;
    if (this._dashCd > 0) {
      this._dashCd = Math.max(0, this._dashCd - dt);
      if (this._dashCd === 0) this._dashReadyT = 0.35;   // 回气完成：脚下亮环闪一下
    }
    if (this._dashReadyT > 0) this._dashReadyT = Math.max(0, this._dashReadyT - dt);
    if (this._graceT > 0) this._graceT -= dt;         // 迟疑：波开头三秒妖物慢半拍的计时
    if (this._blastFlash > 0) this._blastFlash = Math.max(0, this._blastFlash - dt);   // 引爆强闪光衰减
    if (this._castGlowT > 0) this._castGlowT = Math.max(0, this._castGlowT - dt);     // 施法屏幕变暗收尾
    if (this._castTitleT > 0) this._castTitleT = Math.max(0, this._castTitleT - dt);   // 古风楷体大字收尾
    if (this._skillCutT > 0) this._skillCutT = Math.max(0, this._skillCutT - dt);     // 技能立绘切屏收尾（含妖王战）
    if (this.frozen > 0) { this.frozen -= dt; this.walkTo = null; }   // 冰冻：移动锁（解除前走不动）
    if (this.holdT > 0) { this.holdT -= dt; this.walkTo = null; if (this.holdT <= 0) this.holdKind = null; }   // 石化：移动锁
    if (this.slowT > 0) this.slowT -= dt;
    // 翻滚冲刺：位移优先级最高，冲刺帧无敌（躲弹幕/拉开自爆距离的唯一身法）；按步长夹齐 _dashT 保准距 + 留残影
    if (this._dashT > 0) {
      const stepDt = Math.min(dt, this._dashT);
      this._dashT = Math.max(0, this._dashT - dt);
      this._tryMove(this._dashDir.x * this._dashSpd * stepDt, this._dashDir.y * this._dashSpd * stepDt);
      this.moving = true;
      this._dashGhostT -= dt;
      if (this._dashGhostT <= 0) {
        this._dashGhostT = 0.032;
        this._dashGhosts.push({ x: this.px, y: this.py, face: this.face, t: 0, dur: 0.28 });
      }
    }
    for (let i = this._dashGhosts.length - 1; i >= 0; i--) {
      this._dashGhosts[i].t += dt;
      if (this._dashGhosts[i].t >= this._dashGhosts[i].dur) this._dashGhosts.splice(i, 1);
    }
    const spd = P.SPEED * Talents.speedMult(r) * (this.slowT > 0 ? 0.6 : 1);   // 词缀·减速：移速×0.6
    if ((ix || iy) && !this.frozen && this.holdT <= 0 && this.inMap(this.px, this.py)) {
      const l = Math.hypot(ix, iy) || 1;
      this._tryMove((ix / l) * spd * dt, (iy / l) * spd * dt);
    }
    // ---- v9 普攻全自动；技能手操靠长按放，挂机才自动放（2026-12-09 用户拍：进场不替玩家甩大招；鬼仙无普攻，仍自动召小弟）。挂机关不代走位 ----
    if (this.state === 'fight' && !this.idle) {
      const near = this._nearestMob();
      const C = CONFIG.CLASSES[r.cls];
      const rng = C.atkRange || P.RANGE;
      const inputMove = !!(ix || iy || (this.walkTo && !this.frozen && this.holdT <= 0));
      if (near.m) {
        near.m.aggroed = true;                        // 交战即锁战意：双方相向不再僵持
        this.face = near.m.x > this.px ? 1 : -1;      // 交战即转身朝最近目标：立绘翻转/弹幕发射原点（枪口/指尖）同帧对齐——不再「怪在左攻击手在右」（2026-12-01 用户报：走位输入抢朝向导致翻转慢半拍）
        const skillRng = Math.max(rng, (C.skill && C.skill.radius) || 0);
        if (r.branch1 === 'gui' && near.d <= skillRng && this.skillCd <= 0) this._castSkill(1);   // 手操只帮鬼仙自动召小弟（鬼仙无普攻）；符修/未转职由玩家长按放技能
        if (r.branch1 === 'gui') {                    // 鬼仙：撒符退役（2026-12-01 用户拍）——攻击全靠身后幽灵撕咬，玩家只走位
          if (!inputMove && this._dashT <= 0) this.moving = false;
        } else if (near.d <= rng) {
          if (!inputMove && this._dashT <= 0) this.moving = false;
          if (this.atkTimer <= 0) this._attackMob(near.m, 1);
        } else if (!inputMove && this._dashT <= 0) this.moving = false;   // 超射程且无输入：站桩等怪进射程
      } else if (!inputMove && this._dashT <= 0) this.moving = false;
    }
    if (this.idle) {
      this._autoTick(dt);
      Save.addMerit(dt * CONFIG.ROGUE.XIANG_RATE / 60);   // 跨局功德：挂机托管累积（2026-12-01 用户拍：香火退役并账）
    }


    // 符修铜钱剑：近身残血自动补刀（2026-12-01 用户拍——撒符之外加近身收怪手段；妖王/守关不吃处决）
    if (this.state === 'fight' && r.branch1 === 'fu') {
      this._coinT = (this._coinT || 0) - dt;
      if (this._coinT <= 0) {
        let tgt = null;
        for (const m of this.mobs) {
          if (m.boss || m.miniboss || m.hp <= 0 || m.hp > m.maxHp * 0.3) continue;
          if (U.dist(m.x, m.y, this.px, this.py) <= 44) { tgt = m; break; }
        }
        if (tgt) {
          this._coinT = 0.8;
          SkillFx.play('fu_coinsword', this, { m: tgt });
          this._dealDamage(tgt, Math.max(tgt.hp, Math.round(Talents.atk(r) * 3)));   // 保底斩杀线：3×攻与余血取大
          this.float('铜钱剑 - 收！', '#ffd166', tgt.x, tgt.y - 34, 12);
        }
      }
    }

    if (this._ended()) return;
    this._gangwindTick(dt);                           // 罡风（攻击形式批38·命道）：周身妖每秒一跳0.5倍攻（tick 不叠烙印——拍板；定格时停期不跳，上面 frozenCast 早退已挡）
    if (this._ended()) return;
    this._updateMobs(dt);
    if (this._ended()) return;
    this._updateMinions(dt);
    if (this._ended()) return;
    this._updateBullets(dt);
    if (this._ended()) return;
    // 燃灯符阵：地面灼烧区 0.5s 一跳（战斗中结算）
    for (let i = this.zones.length - 1; i >= 0; i--) {
      if (this._ended()) return;
      const zn = this.zones[i];
      zn.t += dt; zn.tick -= dt;
      if (zn.tick <= 0 && this.state === 'fight') {
        zn.tick = 0.5;
        for (const t of [...this.mobs]) {
          if (this._ended()) return;
          if (t.hp > 0 && U.dist(t.x, t.y, zn.x, zn.y) <= zn.r)
            this._dealDamage(t, Math.round(Talents.atk(r) * 0.25 * this._outMult()), '符阵');
        }
      }
      if (zn.t >= zn.dur) this.zones.splice(i, 1);
    }
    if (this._ended()) return;

    // 战斗结束判定
    if (this.state === 'fight') {
      const C = CONFIG.layerCfg(this.cfg.layer);
      // ---- 天降奇石（2026-11-25 用户拍板）：每波随机落一颗，走过去摸；集满3~4颗（每轮重掷，2026-12-15 用户拍「3-4颗就能发动」）灭杀技就绪，手点清屏 ----
    if (this._wipeCutT > 0) this._wipeCutT -= dt;     // 必杀切屏走表挪出闸门（2026-12-10：原先挂在 !this.modal 里，弹窗一开就冻屏）
    if (this._wipeWait > 0) this._wipeWait -= dt;   // 清屏后的等待：金光驻留，缓一拍再进下一波
      if (!this.modal && this.waveMode && !this.bossWave && !Rogue.run._tutorial) {   // 教学关不落石（2026-12-18 阿澈第1轮：奇石教学弹窗盖住四步清单打断练习；退教学后第一波照常掷石头）
        const r1 = Rogue.run, ST = CONFIG.ROGUE.STONE;
        if (this._stoneWave !== r1.wave) {            // 新波开：掷这一波掉不掉（约75%）
          this._stoneWave = r1.wave;
          this._stoneT = Math.random() < ST.chance ? ST.delayMin + Math.random() * (ST.delayMax - ST.delayMin) : null;
        }
        if (this.stone) {
          this.stone.t += dt;
          if (this.stone.phase === 'warn' && this.stone.t >= ST.warnT) {
            this.stone.phase = 'live'; this.stone.t = 0;
            this._ringFx(this.stone.x, this.stone.y, '#ffd166', 34, 0.5);
            Sfx.play('summon');
            this.float('天降奇石！', '#ffd166', this.stone.x, this.stone.y - 30, 13);
            if (!r1._stoneTip && !Save.tipSeen(STONE_TIP)) {   // 头一回见奇石：教学改弹窗（2026-12-03 用户拍「奇石的文案没看见，写成弹窗样式」——浮字在乱战里根本看不见，老周盲测两回没读到）；2026-12-04 用户拍「说明放一张卡片」：两句并一张卡只打断一次；2026-12-07 教到学会为止——摸到头一颗才记账（Save.markTip 在拾取处），没摸过的回头客每局开头重教
              r1._stoneTip = true;
              this._tipQueue = this._tipQueue || [];
              this._tipQueue.push(STONE_TIP);
              this._flushTips('fight');
            }
          } else if (this.stone.phase === 'live') {
            if (Origins.has(r1, 'shilai')) {   // 石来运转（紫命 2026-12-15 用户拍「自动吸取奇石」）：不用捡——落地就朝主角匀速飞，起飞时记下全程距离、按 0.6 秒飞完定速，掉在哪儿都一秒内到手（速度若按每帧剩余距离折算会越飞越慢，远处超时）；飞进摸拾圈(60)照常走下面的收集链（浮字/教学记账/集满横幅全不变）
              if (this.stone._flyD == null) this.stone._flyD = U.dist(this.px, this.py, this.stone.x, this.stone.y) || 1;
              const fd = U.dist(this.px, this.py, this.stone.x, this.stone.y) || 1;
              const fly = Math.min(fd, (this.stone._flyD / 0.6) * dt);
              this.stone.x += (this.px - this.stone.x) / fd * fly;
              this.stone.y += (this.py - this.stone.y) / fd * fly;
            }
            if (U.dist(this.px, this.py, this.stone.x, this.stone.y) < ST.pickR) {   // 走过去摸到=收集
              this.stone = null; this._stoneT = null;
              r1.stoneHave = (r1.stoneHave || 0) + 1;
              Save.markTip(STONE_TIP);               // 摸到头一颗奇石=教学完成，教学卡从此不再弹（2026-12-07 用户拍「修复」教学缺口）
              Sfx.play('levelup');
              this._ringFx(this.px, this.py - 10, '#ffd166', 48, 0.5);
              if (r1.stoneHave >= r1.stoneNeed) {
                this.float('奇石集满 - 必杀技就绪！', '#ffe66d', this.px, this.py - 56, 14);
                this.banner = { text: '必杀技就绪 - 底栏点亮，想清哪波点哪波', t: 2.5 };
              } else this.float(`奇石 +1（${r1.stoneHave}/${r1.stoneNeed}）`, '#ffd166', this.px, this.py - 56, 13);
            } else if (this.stone.t >= ST.liveT) {     // 停6秒没人摸：化尘溜走（灰圈散场让丢失看得见——浮字在乱战里看不见，2026-12-03 老周挂账「石头过期无提示」，2026-12-07 用户拍「修复」）
              this._ringFx(this.stone.x, this.stone.y, '#9aa0b5', 30, 0.6);
              this.float('奇石化尘溜走', '#9aa0b5', this.stone.x, this.stone.y - 24, 11);
              this.stone = null; this._stoneT = null;
            }
          }
        } else if (this._stoneT != null) {             // 落石预告倒计时
          this._stoneT -= dt;
          if (this._stoneT <= 0) {
            this._stoneT = null;
            const p = this.clampPoint(40 + Math.random() * (CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 80), this.mapY + 60 + Math.random() * (this.MH - 100));
            this.stone = { phase: 'warn', x: p.x, y: p.y, t: 0 };
          }
        }
      }
      if (this.quota) {                               // 讨伐配额房：配额=房长，杀满即开门（余妖撤退，不要求清场）
        const mdk = CONFIG.ROGUE.MODES[Rogue.run.mode] || {};
        const floorN = Rogue.run.mode === 'normal'
          ? (this.cfg.layer === 1 && Rogue.run.wave <= 2 ? Math.min(C.spawnCap, 3)   // 第1关头两波再减压：补怪下限3（2026-12-08 用户拍「修2」=第10轮散修第1波劝退账）
             : this.cfg.layer <= 3 ? Math.min(C.spawnCap, 5) : 8)   // 前三关减压：补怪下限最多5；关4起恢复「平民≥8」怪要密（用户令；2026-12-03 用户拍前三关减压、同屏5只）
          : Rogue.run.mode === 'lever'
          ? Math.min(mdk.fieldN || 16, 6 + this.cfg.layer * 2)      // 邪修前轻后重（2026-12-09 用户拍）：关1=8/关2=10/关3=12/关4=14/关5+=16
          : (mdk.fieldN || C.spawnCap);   // 单屏下限（场上始终保持，死一只当场补齐）
        if (this.roomKills < this.quota && this.mobs.length < floorN &&
            !(Rogue.run.mode !== 'normal' && this.cfg.layer <= 2 && this.roomKills === 0)) {   // 序章杀过妖才补波：开局2只打完才进下一波（平民要密度，开局就补满）
          this._nextWave(C);
        } else if (!Rogue.run._tutorial && this.roomKills >= this.quota && !(this._wipeWait > 0)) {   // 灭杀清屏后停一拍再走清波流程；教学关不算清房（配额0=0≥0瞬间「清完」会原地推波刷出第1波，2026-12-08 实测修）
          if (this.mobs.length) {                     // 讨伐已满：余妖遁走（不算击杀）
            for (const m of this.mobs) this._ringFx(m.x, m.y - 10, '#9aa0b5', 26, 0.4);
            this.float('余妖退散 - 讨伐已满', '#9aa0b5', this.px, this.py - 60, 12);
            this.mobs.length = 0;
            this.mobsLeft = 0;
          }
          this._onRoomCleared();
        }
      } else if (!Rogue.run._tutorial && this.mobsLeft <= 0) this._onRoomCleared();   // 教学关不走出这条清房路（同上：不刷怪不推波，2026-12-08）
    }

    // 血怒触发浮字（2026-12-10 拍板④）：有血怒（id9）时向下穿越 50% 血线的瞬间飘一次——「怒」图标是状态、这一声是节拍；
    // 每次跨线都报但 3 秒冷却（贴线拉扯防刷屏），回血到 ≥50% 复位可再报；弹窗暂停期不发，排队等台清（同 _pendFloat 排队模式）
    if (Talents.count(r, 9) > 0) {
      const below = r.hp < Talents.maxHp(r) * 0.5;
      const nowT = performance.now();
      if (below && !r._rageOn && (!r._rageCd || nowT - r._rageCd >= 3000)) {
        r._rageOn = true; r._rageCd = nowT;
        if (this.state === 'fight' && !this.modal) this.float('血怒 - 伤害+15%', '#ff6b81', this.px, this.py - 52, 12);
        else r._ragePend = true;
      } else if (!below && r._rageOn) r._rageOn = false;   // 回血过线复位：下次再跌破还能报（仍受 3 秒冷却约束）
    }
    if (r._ragePend && this.state === 'fight' && !this.modal) { r._ragePend = false; this.float('血怒 - 伤害+15%', '#ff6b81', this.px, this.py - 52, 12); }   // 血怒浮字排队放出：弹窗期攒的，台清了才放

    // 顶栏三个数的一回说明（2026-12-02 用户令「说明文案补」）：排着队，等真打起来、台上没弹窗再飘（转职完紧跟着关卡横幅和教学定格，当场飘会被盖掉）
    if (this._numTipPend && this.state === 'fight' && !this.modal) { const k = this._numTipPend; this._numTipPend = null; this._numTip(k); }
    if (r._pendFloat && this.state === 'fight' && !this.modal) { const pf = r._pendFloat; r._pendFloat = null; this.float(pf.text, pf.color, 180, this.mapY + 120, 12); }   // 跨关转存的寿命浮字：新房开打、台清了才放（2026-12-03）
    // 流派觉醒（批2）：台空时弹窗（复用 gift 骨架的排队模式）——判定挂 Talents.onPick 后（_sysCheck 入队），这里只管消费队列
    if ((this.state === 'fight' || this.state === 'clear') && !this.modal && r._awakenQ && r._awakenQ.length) {
      const line = r._awakenQ.shift();
      const SY = Talents.SYS[line];
      if (SY) {
        this._awakenBack = this.state;
        this.state = 'awaken';
        if (line === 'shu') r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 10);   // 法力洪流：觉醒当场返还 10 灵力（仪式兑现，讨论稿 5.2）
        this.float(`觉醒·${SY.awaken}`, SY.color, 180, this.mapY + 100, 14);
        this._ringFx(this.px, this.py - 12, SY.color, 78, 0.65, '#fff3c4');
        const cc = SY.color;                          // 光焰按线色闪 900ms（拿卡同款；col 通道见 _auraBuild）
        this._auraFlash = { col: [parseInt(cc.slice(1, 3), 16), parseInt(cc.slice(3, 5), 16), parseInt(cc.slice(5, 7), 16)], t0: performance.now(), dur: 900 };
        this.modal = { kind: 'awaken', line };
      }
    }
    // 升级三选一（清房瞬间升级也要当场弹：先记住回来时是战斗还是清房）；蝴蝶连锁飞行中压一拍——先看完整因果链再谈升级（2026-12-17 用户「杀完就弹窗，蝴蝶效果莫名其妙」：弹窗把世界冻住，蝴蝶僵在尸点、收完弹窗怪突然齐死）
    if ((this.state === 'fight' || this.state === 'clear') && r.pendingPicks > 0 && !this.modal && !(this._hudieFx && this._hudieFx.length)) {
      this._talentBack = this.state;
      this.state = 'talent';
      const picks = Talents.draw3(r);
      if (Origins.has(r, 'xueer')) {                  // 学而不厌：四选一（防重取一张补位）
        const extra = Talents.draw3(r).find(o => !picks.some(p => p.id === o.id));
        if (extra) picks.push(extra);
      }
      this.modal = { kind: 'talent', picks, fresh: !!r._freshTalentShown };   // fresh=这一手是解锁保底的那张心法（弹窗底下报一句）
      r._freshTalentShown = null;
    }
  }

  // 位移（装饰已改为纯视觉不碰撞——点怪追打必须顺，石头不许拦路）：仅边界钳制
  clampPoint(x, y) {                                  // 拖动摇杆用：把任意点夹回竞技场范围
    return {
      x: U.clamp(x, 14, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 14),
      y: U.clamp(y, this.mapY + this.topPad, this.mapY + this.MH - 6),   // 上沿用 topPad（2026-12-02：立绘不再钻进顶栏底下）
    };
  }

  _tryMove(dx, dy) {
    if (dx === 0 && dy === 0) return;
    this.px = U.clamp(this.px + dx, 14, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 14);
    this.py = U.clamp(this.py + dy, this.mapY + this.topPad, this.mapY + this.MH - 6);
  }

  _nearestMob() {
    let best = null, bd = 1e9;
    for (const m of this.mobs) {
      const d = U.dist(m.x, m.y, this.px, this.py);
      if (d < bd) { bd = d; best = m; }
    }
    return { m: best, d: bd };
  }

  // ---------- 打击感特效 ----------
  _spark(x, y, color, n = 4, spd = 55) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = spd * (0.5 + Math.random());
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, dur: 0.3, color, size: 3 });
    }
  }
  _ringFx(x, y, color, r1 = 70, dur = 0.28, color2) {
    this.parts.push({ ring: true, x, y, r0: 10, r1, t: 0, dur, color, color2 });
  }
  _lineFx(x1, y1, x2, y2, color, dur = 0.16) {
    this.parts.push({ line: true, x1, y1, x2, y2, t: 0, dur, color });
  }
  _slipFx(x1, y1, x2, y2, arc = 8, tint) {
    const T = SkillFx.TINT[tint] || SkillFx.TINT.gold;          // 流派色板：转职后符纸换装（金/正红/雷紫/冰蓝/青魂）
    const rM = Rogue.run;
    const kind = (rM.mode === 'whale' || rM.mode === 'lever') && !rM.branch1 ? (rM.mode === 'whale' ? 'bill' : 'die') : 'fu';   // 三赌徒弹幕（2026-12-01 用户拍）：氪佬=绿美钞/DU狗=骰子，平民=黄符（转职符修后随流派色）
    const arc2 = kind === 'die' ? 3 : arc;                    // 骰子=弹出去（低弧短抛）；符纸/美钞走调用弧
    const dur2 = kind === 'die' ? 0.3 : (kind === 'bill' ? 0.5 : 0.35);   // 骰子原 0.22 秒太快看不见（2026-12-02 用户反馈「太小了看不到」）
    this.parts.push({
      slip: true, kind, x: x1, y: y1, tx: x2, ty: y2, arc: arc2, t: 0, dur: dur2, color: tint || '',
      sc: 0.85 + Math.random() * 0.3,             // 景深：远小近锐，错落分层
      al: 0.72 + Math.random() * 0.28,            // 远处淡
      ph: Math.random() * Math.PI * 2,            // 相位：翻面/摇摆/偏转各走各的→轨迹交叉
      fz: kind === 'die' ? 2.2 + Math.random() * 2.3 : 4 + Math.random() * 5,   // 翻面速度（骰子翻得慢些才看得清是骰子）
      drop: (kind === 'die' ? 2 : 6) + Math.random() * 9,   // 末段重力坠落（骰子快弹基本不坠）
      sway: 1.5 + Math.random() * 2.5,            // 末段气流摇摆
    });
    this.parts.push({ x: x1, y: y1, vx: 30, vy: -20, t: 0, dur: 0.25, color: T.slip, size: 3 });   // 发射原点冲击闪光×2（随流派）
    this.parts.push({ x: x1 - 5, y: y1 + 3, vx: -22, vy: -16, t: 0, dur: 0.2, color: T.trail, size: 2 });
  }
  // 邪修技能切屏：正侧面光速磕头两帧动图（2026-12-09 用户拍「立绘不断磕头做成动图速度非常快」）——
  // 两帧同包围盒对齐（膝盖/骰子纹丝不动）：跪坐直腰合十（起）↔ 90°弯腰俯地猛磕（落）0.08s 极速交替，砸地帧微震+额前冲击白线+尘土
  _kowtowCard() {
    const up = Assets.modeArt.lever_kowtowUp, down = Assets.modeArt.lever_kowtow;
    if (!up || !down) return null;
    this._ktCv = this._ktCv || document.createElement('canvas');
    const cv = this._ktCv;
    if (cv.width !== 360) { cv.width = 360; cv.height = 192; }
    const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 360, 192);
    gr.addColorStop(0, '#151a2e'); gr.addColorStop(0.55, '#2a2418'); gr.addColorStop(1, '#0b0d16');
    g.fillStyle = gr; g.fillRect(0, 0, 360, 192);
    const band = g.createLinearGradient(0, 0, 360, 0);
    band.addColorStop(0, 'rgba(255,209,102,0.3)'); band.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = band; g.fillRect(0, 0, 360, 192);
    const t = performance.now();
    const slamming = Math.floor(t / 80) % 2 === 0;    // 0.08s 极速交替（每秒 6.25 个响头）
    const src = slamming ? down : up;
    const iw = src.width || src.naturalWidth || 640, ih = src.height || src.naturalHeight || 480;
    const scale = 186 / ih, dw = iw * scale, dh = ih * scale;
    const cx = 138, by = 188 + (slamming ? 2 : 0);    // 底边锁定不乱跳，砸地微震 2px
    g.drawImage(src._bm || src, cx - dw / 2, by - dh, dw, dh);
    if (slamming) {                                   // 砸地瞬间：额前冲击辐射线 + 迸飞尘土
      const ix = cx - 44, iy = by - 36;
      g.strokeStyle = 'rgba(255,240,190,0.9)'; g.lineWidth = 2;
      for (const [dx1, dy1, dx2, dy2] of [[-12, -16, -24, -26], [0, -18, -2, -32], [-18, -2, -32, -6]]) {
        g.beginPath(); g.moveTo(ix + dx1, iy + dy1); g.lineTo(ix + dx2, iy + dy2); g.stroke();
      }
      g.fillStyle = 'rgba(225,210,178,0.9)';
      const ph = (t / 55) % 1;
      for (let i = 0; i < 6; i++) {
        const a2 = 2.4 + i * 0.32, v2 = (14 + (i % 3) * 14) * (0.55 + ph * 0.7);
        g.fillRect(ix + Math.cos(a2) * v2, iy + Math.sin(a2) * v2 * 0.65, 3.2, 3.2);
      }
    }
    return cv;
  }

  _xianCard() {                                       // 必杀切屏仙人立绘（2026-12-10 用户令「仙人抚我顶，结发授长生」）：素材图 assets/modes/xian.png 优先，缺图回代码手绘兜底
    this._xnCv = this._xnCv || document.createElement('canvas');
    const cv = this._xnCv;
    if (cv.width !== 360) { cv.width = 360; cv.height = 192; }
    const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 360, 192);
    gr.addColorStop(0, '#1a1c30'); gr.addColorStop(0.55, '#2a2418'); gr.addColorStop(1, '#0b0d16');
    g.fillStyle = gr; g.fillRect(0, 0, 360, 192);
    const band = g.createLinearGradient(0, 0, 360, 0);
    band.addColorStop(0, 'rgba(255,209,102,0.28)'); band.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = band; g.fillRect(0, 0, 360, 192);
    const img = Assets.modeArt && Assets.modeArt.xian;
    if (img) {                                        // 素材轨：立绘钉在左半区，右半区留给金字
      const iw = img.width || img.naturalWidth || 768, ih = img.height || img.naturalHeight || 1024;
      const s = Math.min(150 / iw, 172 / ih), dw = iw * s, dh = ih * s;
      const cx = 96, cy = 94;
      const glow = g.createRadialGradient(cx, cy, 10, cx, cy, 92);
      glow.addColorStop(0, 'rgba(255,225,150,0.42)'); glow.addColorStop(1, 'rgba(255,225,150,0)');
      g.fillStyle = glow; g.fillRect(cx - 96, cy - 96, 192, 192);
      g.drawImage(img, cx - dw / 2, cy - dh / 2 + 6, dw, dh);
      // 手势修正覆盖（仅限站姿候选A，2026-12-10 用户挑B后此块默认不跑）：A的手掌手性三轮拧不过来 → 宽袖盖手+掌下程序金球；B摊掌用户明知收货不盖
      if (Assets.modeArt.xianVariant === 'a') {
        g.lineJoin = 'round';
        g.fillStyle = '#ffffff'; g.strokeStyle = '#20242e'; g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(52, 56);
        g.quadraticCurveTo(37, 60, 34, 75);
        g.quadraticCurveTo(31, 90, 44, 93);
        g.quadraticCurveTo(59, 95, 67, 84);
        g.quadraticCurveTo(73, 71, 69, 58);
        g.closePath(); g.fill(); g.stroke();
        g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 1.5;   // 袖内一道褶
        g.beginPath(); g.moveTo(47, 60); g.quadraticCurveTo(40, 74, 47, 89); g.stroke();
        const ox = 47, oy = 106, or2 = 11;                       // 掌下金球=奇石意象
        const og = g.createRadialGradient(ox - 3, oy - 4, 2, ox, oy, or2);
        og.addColorStop(0, '#fff3b8'); og.addColorStop(0.55, '#ffd166'); og.addColorStop(1, '#e8a81e');
        g.fillStyle = og; g.strokeStyle = '#20242e'; g.lineWidth = 2;
        g.beginPath(); g.arc(ox, oy, or2, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.beginPath(); g.arc(ox - 4, oy - 4, 2.2, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffe98a';
        g.fillRect(ox + 15, oy - 4, 2.5, 2.5); g.fillRect(ox - 17, oy + 9, 2, 2);
      }
      return cv;
    }
    const t = performance.now() / 1000;
    const cx = 92, cy = 88 + Math.sin(t * 1.6) * 4;   // 悬浮呼吸（手绘兜底）
    {   // 背光金晕
      const glow = g.createRadialGradient(cx, cy, 10, cx, cy, 88);
      glow.addColorStop(0, 'rgba(255,225,150,0.42)'); glow.addColorStop(1, 'rgba(255,225,150,0)');
      g.fillStyle = glow; g.fillRect(cx - 92, cy - 92, 184, 184);
    }
    g.lineJoin = 'round'; g.lineWidth = 2.5; g.strokeStyle = '#2a2418';
    g.fillStyle = '#efe6d2';                          // 宽袖白袍
    g.beginPath();
    g.moveTo(cx, cy - 20);
    g.bezierCurveTo(cx - 42, cy - 12, cx - 52, cy + 28, cx - 56, cy + 76);
    g.quadraticCurveTo(cx - 20, cy + 88, cx + 6, cy + 84);
    g.quadraticCurveTo(cx + 40, cy + 74, cx + 42, cy + 4);
    g.quadraticCurveTo(cx + 28, cy - 18, cx, cy - 20);
    g.fill(); g.stroke();
    g.fillStyle = '#d9b45a';                          // 金绦腰带
    g.fillRect(cx - 24, cy + 26, 54, 7); g.strokeRect(cx - 24, cy + 26, 54, 7);
    g.fillStyle = '#efe6d2';                          // 抚顶的右手：袖中伸出掌心朝下
    g.beginPath();
    g.moveTo(cx + 16, cy + 6);
    g.quadraticCurveTo(cx + 56, cy + 14, cx + 66, cy + 44);
    g.quadraticCurveTo(cx + 69, cy + 53, cx + 58, cy + 53);
    g.quadraticCurveTo(cx + 42, cy + 49, cx + 28, cy + 32);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#f2d8b0';                          // 头
    g.beginPath(); g.arc(cx, cy - 36, 15, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#3a3450';                          // 发髻
    g.beginPath(); g.arc(cx, cy - 54, 7, 0, Math.PI * 2); g.fill(); g.stroke();
    g.strokeStyle = '#8a6a3a'; g.lineWidth = 3;       // 木簪
    g.beginPath(); g.moveTo(cx - 12, cy - 56); g.lineTo(cx + 13, cy - 59); g.stroke();
    g.strokeStyle = '#2a2418'; g.lineWidth = 2.5;
    g.fillStyle = '#f5f2ea';                          // 长须垂胸
    g.beginPath();
    g.moveTo(cx - 9, cy - 31);
    g.quadraticCurveTo(cx - 13, cy + 6, cx - 4, cy + 32);
    g.lineTo(cx + 4, cy + 32);
    g.quadraticCurveTo(cx + 13, cy + 6, cx + 9, cy - 31);
    g.closePath(); g.fill();
    g.lineWidth = 1.8;                                // 合目长眉（睡仙相）
    g.beginPath(); g.arc(cx - 6, cy - 38, 3.2, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    g.beginPath(); g.arc(cx + 6, cy - 38, 3.2, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    g.fillStyle = 'rgba(255,225,150,0.9)';            // 环身金屑
    for (let i = 0; i < 8; i++) {
      const a = t * (0.6 + i * 0.11) + i * 2.3, rr = 62 + (i % 3) * 15;
      g.fillRect(cx + Math.cos(a) * rr, cy - 12 + Math.sin(a * 0.9) * rr * 0.55, 2.6, 2.6);
    }
    return cv;
  }

  _fireFx(x, y, rad, sparks = 12) {
    this.parts.push({ fire: true, x, y, r: rad, t: 0, dur: 0.5, color: 'rgba(255,105,40,0.5)' });
    this.parts.push({ fire: true, x, y, r: rad * 0.6, t: 0, dur: 0.35, color: 'rgba(255,180,80,0.55)' });   // 内焰双层
    this.parts.push({ scorch: true, x, y, r: rad * 0.8, t: 0, dur: 1.4, color: '' });   // 地表烧痕
    for (let i = 0; i < sparks; i++) {                    // 火星外溅（特效×2）
      const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 60;
      this.parts.push({ x, y: y - 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5 - 40, t: 0, dur: 0.5, color: '#ff9f6b', size: 3 });
    }
  }

  // 玄冰减速（道士·凝霜 / 冰符普攻）：命中挂减速，蓝菱标可见
  _chill(m, forceMult) {
    const r = Rogue.run;
    const mult = forceMult || Talents.chillMult(r);
    if (mult >= 1 || !m || m.hp <= 0) return;
    m.chill = { t: 1.5 + 0.4 * Talents.count(r, 36), mult };   // 凝气（批3新卡36）：符击减速更久（+0.4秒/层，新 id 不受 30-35 红线约束）
    if (!m._chilled) { this.float('缓', '#6ab4f0', m.x, m.y - 40, 11); m._chilled = true; }
  }

  // 冰爆（功法）碎裂炸一圈（批1-4：抽出共用块——定身结束照旧炸，减速结束同炸=转职前冰爆不再空转；复用原值 0.8×攻/60px）
  _iceBlast(m) {
    const r = Rogue.run;
    this._fireFx(m.x, m.y, 60);
    for (const t of this.mobs.slice()) {            // slice 快照：连锁击杀中途 filter 重赋值不踩空（2026-12-11 快照遍历守卫同款）
      if (t !== m && !t.dead && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= 60)
        this._dealDamage(t, Math.round(Talents.atk(r) * 0.8 * this._outMult()), '冰爆');
    }
  }

  // 点燃灼烧：0.5s 跳一次火伤（余烬+朱砂延时、燃魂增伤、天师叠层），挂机折损同步生效
  _ignite(m, mult) {
    const r = Rogue.run;
    const stacks = m.burn ? Math.min(1 + Math.floor(Talents.stack(r, 35)), (m.burn.stacks || 1) + 1) : 1;   // 天师：叠层上限随深度
    m.burn = {
      stacks,
      t: CONFIG.BATTLE.BURN_TURNS + Talents.stack(r, 32),   // 余烬改事件收益后不再偷偷加灼烧时长（2026-12-10 修卡面外残留）
      tick: 0.5,
      dmg: Math.max(1, Math.round(Talents.atk(r) * 0.15 * mult * (1 + 0.3 * Talents.stack(r, 31)) * stacks)),
    };
    this._spark(m.x, m.y - 14, '#ff7043', 3, 35);
    if (stacks > 1) this.float(`灼烧×${stacks}`, '#ff9f6b', m.x, m.y - 38, 11);
  }

  // 条件buff收集（显示用）：魂=积魂 / 怒=血怒 / 骨=妖骨 / 疾=杀阵 / 护=无敌（护盾层数 2026-12-02 改文字标在命的下一行，不再占格）
  _buffList(r) {
    const out = [], now = performance.now();
    if (r.branch1 === 'gui') out.push({ k: '魂' + (r._guiSouls || ''), c: '#9be8d8' });
    if (Talents.count(r, 9) > 0 && r.hp < Talents.maxHp(r) * 0.5) out.push({ k: '怒', c: '#ff6b81' });
    if (Talents.count(r, 17) > 0 && r.hp < Talents.maxHp(r) * 0.3) out.push({ k: '骨', c: '#7de89a' });
    if (Talents.count(r, 21) > 0 && r._slaughterT && now - r._slaughterT < 1500)
      out.push({ k: '疾', c: '#ffd166', t: 1 - (now - r._slaughterT) / 1500 });
    if (this.invuln > 0.5) out.push({ k: '护', c: '#6ab4f0', t: this.invuln / 2 });
    return out;
  }

  // 挥砍刀身：沿角度 a 画一柄带描边的窄刀（刀根窄、刀尖宽）
  _drawBlade(ctx, a, color) {
    const c = Math.cos(a), s = Math.sin(a), nx = -s, ny = c;
    ctx.beginPath();
    ctx.moveTo(c * 10 + nx * 1.5, s * 10 + ny * 1.5);
    ctx.lineTo(c * 37 + nx * 4, s * 37 + ny * 4);
    ctx.lineTo(c * 40, s * 40);
    ctx.lineTo(c * 37 - nx * 1, s * 37 - ny * 1);
    ctx.lineTo(c * 10 - nx * 1, s * 10 - ny * 1);
    ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = 'rgba(18,24,40,0.85)'; ctx.lineWidth = 1; ctx.stroke();
  }

  _dealDamage(m, dmg, label) {
    if (m.dead) return;                               // 尸体闸：已结账的妖不吃任何来源的连锁伤害（2026-12-11 守卫单点收口：灼烧跳血/焰灵/鬼火/落雷/溅射/剑芒统一被闸住，防重复进 _killMob 多计击杀）
    const r = Rogue.run;
    if (m.beauty && this._tianguAlive() > 0) {        // 天狗护主：天狗没清光，赢家免伤免状态（2026-12-09 用户拍「必须击杀所有天狗才能伤害到boss」）
      if ((m._tipAt || 0) < performance.now()) {
        m._tipAt = performance.now() + 1200;
        this.float('天狗护主 - 先清天狗', '#ffd166', m.x, m.y - 44, 12);
      }
      this._spark(m.x, m.y - 14, '#ffd166', 4, 40);   // 金光挡下的轻反馈
      return;
    }
    const pierceAll = Origins.has(r, 'pojun');        // 破军星：无视一切减伤（天赋破甲只穿高防，两者叠加）
    if (m.affix === '硬化' && !pierceAll) dmg = Math.round(dmg * 0.7);
    if (m.buff === 'tough' && !(Talents.armorPierce(r) || pierceAll)) dmg = Math.round(dmg * 0.55);   // 词缀·高防：承伤×0.55
    if (m.hp > 0 && Talents.weakOnHit(r)) {         // 虚弱符：命中上减速叠层（刷新3秒）
      m.weakS = Math.min(3, (m.weakS || 0) + 1);
      m.weakT = performance.now() + 3000;
    }
    if (m.hp > 0 && Origins.has(r, 'shigu')) {      // 蚀骨蛊：命中附蚀毒（3秒每秒掉血，随波蜕变）
      m.poison = { t: 3, dps: Origins.SHIGU_DPS[Origins.gstage(r, 'shigu')] };
    }
    // 冻住的妖挨打×1.5 退役（2026-12-10 用户拍改暴击向）：冻住改为更容易被暴击，暴击率 +30% 在普攻/技能两处滚点加成
    if (m.shieldT > 0 && !pierceAll && Talents.count(r, 41) === 0) dmg = Math.round(dmg * 0.5);   // 妖盾：盾卫所护减伤50%（破军星无视；攻击形式批41破盾：玩家攻击对带盾妖无视妖盾直扣本体——2026-12-11 拍板）
    if (m.def && !pierceAll) dmg = Math.round(dmg * (1 - m.def));   // 军衔防御：妖/精级自带减伤（破军星无视一切减伤）
    const mh = Talents.maxHp(r), hpPct = mh ? r.hp / mh : 1;
    // ---- 奇功伤害层（源状态×目标状态；燃血/破釜/搏命/黄泉/摄魂/妖潮/寒髓/迅雷） ----
    if (Events.has(r, 'ranxue')) dmg *= 1.3;
    if (Events.has(r, 'pofu') && hpPct >= 1) dmg *= 1.5;
    if (Events.has(r, 'gudu') && hpPct < 0.4) dmg *= 1.3;
    if (Events.has(r, 'huangquan') && hpPct < 0.2) dmg *= 1.5;
    if (Events.has(r, 'huangquan') && hpPct > 0.8) dmg *= 0.5;   // 黄泉逆行上半句兑现（批1-3）：「寿命高于80%伤害-50%」——卡面（events.js:34）写了全库无消费的白捡代价，双刃从白拿变真双刃
    if (Events.has(r, 'shezhao') && r._sheZhaoT && performance.now() - r._sheZhaoT < 1500) dmg *= 1.2;
    if (Events.has(r, 'yaochao')) dmg *= 1 + Math.min(0.45, 0.03 * (this._yaochao || 0));
    if (Events.has(r, 'hansui') && m.chill) dmg *= 1.25;
    if (Talents.count(r, 84) > 0 && (m.chill || m.frozen)) dmg *= 1.2;   // 凛冬（批3新卡84）：对减速或冻结的妖伤害+20%（与寒髓独立叠乘）
    if (r._awakened && r._awakened.ming && hpPct < 0.3) dmg *= 1.25;      // 向死而生（命道觉醒，批3）：寿命<30% 伤害+25%（阈值族对齐妖骨 30%/血怒 50%；2026-12-11 拍板：慢侧超带剂量不足 20→25）
    if (Events.has(r, 'xunlei')) dmg *= 0.8;
    dmg = Math.round(dmg);
    m.hp -= dmg; m.flash = 1;
    // 击退：沿受击方向弹开一小段
    const d = U.dist(this.px, this.py, m.x, m.y) || 1;
    const kb = m.boss || m.miniboss ? 3 : 6;
    m.x = U.clamp(m.x + (m.x - this.px) / d * kb, 12, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 12);
    m.y = U.clamp(m.y + (m.y - this.py) / d * kb, this.mapY + 14, this.mapY + this.MH - 10);
    this._spark(m.x, m.y - 14, '#fff3c4', 6, 55);
    if (!label && m.buff === 'tough' && !pierceAll && Talents.armorPierce(r)) label = '破甲';   // 破甲命中标注（2026-12-10 拍板）：破甲天赋穿掉高防减伤的这一刀，浮字带标签（走现成 label 管线；破军星 origin 的全穿不冒领）
    if (label) this.float(`${label} -${dmg}`, '#ff9f6b', m.x, m.y - 30, 12);
    else this.float(`-${dmg}`, '#fff', m.x + U.randInt(-6, 6), m.y - 24);
    if (m.hp <= 0) this._killMob(m);
  }

  // 挂机托管伤害折损出口（动手才全额，挂机×IDLE_DMG_MULT）
  _outMult() { return this.idle ? CONFIG.ROGUE.IDLE_DMG_MULT : 1; }

  _attackNearest(mult) {
    const { m, d } = this._nearestMob();
    const rng = CONFIG.CLASSES[Rogue.run.cls].atkRange || CONFIG.PLAYER.RANGE;
    if (!m || d > rng) return;
    this._attackMob(m, mult);
  }

  // 普攻单体（点怪追打 / 挂机托管 / J键共用）；mult=挂机七折，手动全额
  _attackMob(m, mult = 1) {
    const r = Rogue.run;
    const rng = CONFIG.CLASSES[r.cls].atkRange || CONFIG.PLAYER.RANGE;
    if (!m || m.hp <= 0 || U.dist(this.px, this.py, m.x, m.y) > rng) return;
    let dmg = Talents.atk(r) * mult;
    {   // 攻击形式九件·主刀乘区（2026-12-11 拍板）：连击=连着打同一只妖每刀+10%×连击数最多5层（换目标重数，房上记 _comboRef/_comboN）；
      // 以毒攻毒=对带毒的妖伤害+20%（只乘主刀这一刀）
      const AF = CONFIG.ATTACK_FORMS;
      if (Talents.count(r, 77) > 0) {
        if (this._comboRef === m) this._comboN = Math.min((this._comboN || 1) + 1, AF.COMBO_CAP + 1);
        else { this._comboRef = m; this._comboN = 1; }
        dmg *= 1 + AF.COMBO_STEP * Talents.count(r, 77) * Math.min(this._comboN - 1, AF.COMBO_CAP);
      }
      if (m.poison && Talents.count(r, 78) > 0) dmg *= AF.DUPU_BONUS;
    }
    let crit = false;
    {   // 普攻暴击率：雷符 15% 常驻；打冻住的妖再 +30%（2026-12-10 用户拍「冰符命中冰冻，更容易受到暴击伤害」=改暴击向，替掉旧冻伤×1.5）
      const critC = (r.branch1 === 'fu' && r.branch2 === 'tianshi' ? 0.15 : 0) + (m.frozen ? 0.3 : 0);
      if (critC > 0 && Math.random() < critC) { dmg *= 2; crit = true; }
    }
    // ---- 奇功普攻层：连珠/金身残照/余霜/迅雷 ----
    let forcedCrit = false;
    if (Events.has(r, 'lianzhu')) {                   // 连珠：每第3次普攻必暴击
      this._atkN = (this._atkN || 0) + 1;
      if (this._atkN % 3 === 0) { dmg *= 2; forcedCrit = true; }
    }
    if (Events.has(r, 'jinzhao') && (r.shield || 0) > 0) dmg *= 1.2;   // 金身残照
    if (this._yushuangReady) { dmg *= 1.5; this._yushuangReady = false; this.float('余霜！', '#6ab4f0', m.x, m.y - 50, 12); }
    dmg = Math.round(dmg);
    this.atkTimer = CONFIG.PLAYER.ATK_INT * Talents.atkIntMult(r) * (Events.has(r, 'xunlei') ? 0.74 : 1);   // 迅雷罡：攻速+35%
    Sfx.play('atk');
    const aim = Math.atan2(m.y - 12 - (this.py - 14), m.x - this.px);
    SkillFx.play(r.branch2 === 'tianshi' ? 'atk_tianshi' : 'atk_taoist', this, { m, aim });   // 普攻特效走 SkillFx 独立条目（改特效不碰逻辑）
    {   // 命中即染色（2026-12-09 用户拍「所有颜色只要心法符选了就染色」）：转职前选了对应符系心法，普攻命中就挂真状态；
      // 二转后普攻自带流派元素（下方 FU_HIT）不再重复上账；什么都没选才闪符纸金短染（打中感）
      if (!r.branch2) {
        const burnLine = Talents.count(r, 31) + Talents.count(r, 32) + Talents.count(r, 34) + Talents.count(r, 35) > 0;   // 灼烧族：燃魂/朱砂/焰灵/天师
        const chillLine = Talents.count(r, 30) > 0;                                                                      // 凝霜：卡面原话「符击减速妖物1.5秒」——普攻从今天起真兑现
        const thunderLine = Talents.count(r, 33) > 0;                                                                    // 五雷：紫染短标（落雷照旧只走撒火符 20%）
        if (burnLine && m.hp > 0) this._ignite(m, mult);
        if (chillLine && m.hp > 0) this._chill(m);
        if (thunderLine) m._eleTint = { c: '#c8a2ff', t: 0.4 };
        if (!burnLine && !chillLine && !thunderLine) m._eleTint = { c: '#ffd166', t: 0.3 };
      }
    }
    this._dealDamage(m, dmg);
    // ---- 攻击形式九件·普攻主刀直击段（2026-12-11 拍板落码）：只认主刀这一刀——连刃追击/溅射/剑芒/罡风/毒 tick 都不叠印不附伤 ----
    {   // 烙印叠印（印满3层炸一圈）→ 刮骨附伤（寿命上限2%，妖王守关全额）→ 以毒攻毒附毒（3秒每秒掉血）→ 斩杀处决（寿命低于20%）
      const AF = CONFIG.ATTACK_FORMS;
      if (m.hp > 0 && !m.dead) {
        if (Talents.count(r, 76) > 0) this._brandHit(m);
        if (m.hp > 0 && Talents.count(r, 40) > 0) this._guaguHit(m);
        if (m.hp > 0 && Talents.count(r, 78) > 0)
          m.poison = { t: AF.DUPU_T, dps: Math.max(1, Math.round(Talents.atk(r) * AF.DUPU_DPS)) };   // 复用 m.poison 状态（蚀骨蛊同款）
        if (m.hp > 0 && Talents.count(r, 39) > 0) this._tryExec(m);
      }
    }
    if (crit || forcedCrit) {
      this.float('暴击！', '#ffe66d', m.x, m.y - 46, 14);
      if (r.branch2 === 'tianshi') this._thunderFx(m);                  // 雷暴击：劈大雷
      if (Events.has(r, 'dizhen') && m.hp > 0) this._freeze(m, 0.8);   // 震地：暴击眩晕
    }
    if (Events.has(r, 'shixue') && m.hp > 0) r.hp = Math.min(Talents.maxHp(r), r.hp + 2);   // 噬血
    if (r.branch1 === 'fu' && r.branch2) {            // 符修普攻元素
      const FH = CONFIG.BRANCH.FU_HIT[r.branch2];
      if (FH.ignite && m.hp > 0) this._ignite(m, mult);
      if (FH.chill && m.hp > 0) this._chill(m, FH.chill);
      if (r.branch2 === 'tianshi') { this._thunderFx(m); m._eleTint = { c: '#c8a2ff', t: 0.4 }; }   // 雷符普攻：天雷直落（无符纸）+ 紫染短标
    }
    // （2026-12-01 清：此处旧「ranged 点燃/凝霜」段引用了不存在的变量，每次普攻炸一帧更新——点燃/凝霜已由上方 FU_HIT 按流派接管）
    const renOn = !!(r._awakened && r._awakened.ren);   // 剑意（刃道觉醒，批3）：溅射/追击/剑芒互为触发源（原先 11 件全孤立乘区零协同）
    const sp = Talents.splashMult(r);
    // 连刃：概率追击一段（剑意：被溅射过的妖本波追击率+50%——标记由溅射圈/剑芒弹射两处落；2026-12-11 拍板：剑意 755.7s 独占 <800s 红线，翻倍降为+50%）
    if (m.hp > 0 && Math.random() < 0.1 * Talents.count(r, 19) * (renOn && m._renSplashWave === r.wave ? 1.5 : 1)) {
      this._dealDamage(m, Math.round(dmg * 0.6));
      this.float('连刃！', '#ffe66d', m.x, m.y - 42, 11);
      if (renOn && sp > 0) this._renSplash(m, Math.round(dmg * 0.6 * sp));   // 剑意：追击触发溅射（互为触发源=触发既有溅射效果，以追击伤害为基数把圈再走一遍；无溅射天赋则无事可触发）
    }
    // 溅射天赋（剑意觉醒后：命中者带「本波被溅射」标记）
    if (sp > 0) this._renSplash(m, Math.round(dmg * sp));
    // 剑芒：普攻弹射最近另一妖
    if (Events.has(r, 'jianmang')) {
      let best = null, bd = 90;
      for (const t of this.mobs) {
        if (t === m || t.hp <= 0) continue;
        const dd = U.dist(t.x, t.y, m.x, m.y);
        if (dd < bd) { bd = dd; best = t; }
      }
      if (best) {
        this._lineFx(m.x, m.y - 12, best.x, best.y - 12, '#c8a2ff', 0.15);
        this._dealDamage(best, Math.round(dmg * 0.5), '剑芒');
        if (renOn && best.hp > 0) best._renSplashWave = r.wave;   // 剑意：剑芒弹射目标同吃溅射标记（本波追击率+50%同享=互为触发源）
      }
    }
    // 攻击形式九件·传播段（2026-12-11 拍板）：剑气=主目标身后一条线（垂距<22px）40%；顺劈=前方约90°扇形 30%×层数。基数=主刀最终伤（吃乘区/暴击同源）；
    // 主刀已把妖打死的不再传播（与尸闸同口径：m 已结账，传播无意义）
    if (m.hp > 0) {
      if (Talents.count(r, 79) > 0) this._jianqi(m, dmg, rng);
      if (Talents.count(r, 37) > 0) this._shunpi(m, dmg, rng);
    }
  }

  // 溅射圈（普攻主刀 + 剑意追击触发共用；60px 内每只吃同额伤害）：
  // 剑意觉醒后命中者带 _renSplashWave 标记=「本波被溅射过」，是该妖连刃追击率+50%的判据（2026-12-10 拍板：溅射归属连线剑芒同款细白线）
  _renSplash(m, dmg) {
    const r = Rogue.run;
    for (const t of this.mobs) {
      if (t !== m && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) < 60) {
        this._lineFx(m.x, m.y - 12, t.x, t.y - 12, '#e6eaf4', 0.15);
        this._dealDamage(t, dmg);
        t._renSplashWave = r.wave;
      }
    }
  }

  // ---- 攻击形式九件（2026-12-11 拍板落码，常数全挂 CONFIG.ATTACK_FORMS） ----

  // 烙印（76·紫）：命中叠1层印（按妖记 _brandN），印满3层当场炸一圈（1.5倍攻）——爆炸也是玩家来源（走 _dealDamage 全乘区+挂刮骨），
  // 圈内清印（含被炸到的）。叠印只在普攻主刀/技能直接命中两处调本函数；罡风 tick/毒 tick 不叠印（拍板）
  _brandHit(m) {
    const r = Rogue.run;
    if (!m || m.dead || m.hp <= 0) return;
    m._brandN = (m._brandN || 0) + 1;
    if (m._brandN < CONFIG.ATTACK_FORMS.BRAND_N) { this._spark(m.x, m.y - 14, '#c8a2ff', 2, 24); return; }
    const AF = CONFIG.ATTACK_FORMS, rad = AF.BRAND_RAD;
    this._fireFx(m.x, m.y, rad);
    this._ringFx(m.x, m.y - 12, '#c8a2ff', rad * 2.2, 0.35);
    this.shake = Math.max(this.shake || 0, 2);
    for (const t of this.mobs.slice()) {
      if (U.dist(t.x, t.y, m.x, m.y) > rad) continue;
      t._brandN = 0;                                // 圈内清印（含被炸到的）
      if (t.dead || t.hp <= 0) continue;
      this._dealDamage(t, Math.round(Talents.atk(r) * AF.BRAND_MULT), '烙印');
      if (t.hp > 0 && Talents.count(r, 40) > 0) this._guaguHit(t);   // 引爆也附带刮骨的2%（成稿§4.1 协同）
    }
  }

  // 刮骨（40·蓝）：攻击附带妖寿命上限2%的额外伤害——普攻主刀/技能直接命中/烙印爆炸三处调；妖王/守关全额（拍板：不减半）
  _guaguHit(m) {
    if (!m || m.dead || m.hp <= 0) return;
    this._dealDamage(m, Math.max(1, Math.round(m.maxHp * CONFIG.ATTACK_FORMS.GG_PCT)), '刮骨');
  }

  // 以毒攻毒（78·紫）的附毒在 _attackMob 主刀段直写 m.poison（复用蚀骨蛊状态），无独立函数

  // 斩杀（39·紫·财道）：普攻主刀命中时寿命低于20%的普通妖直接处决（走 _killMob 击杀链照走）；妖王（variant 'boss'）与守关精英（miniboss）不吃——终关必须真打（拍板）。
  // 功德+30% 走 run 级旗标 _execKill，由 Rogue.gainKill 一次性消费（旗标只罩这一刀，_killMob 内部连锁击杀不吃）
  _tryExec(m) {
    const r = Rogue.run;
    if (!m || m.dead || m.hp <= 0 || m.boss || m.miniboss) return;
    if (m.hp >= m.maxHp * CONFIG.ATTACK_FORMS.EXEC_HP) return;
    this.float('直接斩杀！', '#ff6b81', m.x, m.y - 46, 13);
    r._execKill = true;
    try { this._killMob(m); } finally { r._execKill = false; }
  }

  // 剑气（79·蓝）：沿主角→主目标射线延伸，垂距<22px 且位于主目标身旁或身后的其余妖吃40%主刀伤
  _jianqi(m, dmg, rng) {
    const dx = m.x - this.px, dy = m.y - this.py;
    const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    const AF = CONFIG.ATTACK_FORMS;
    for (const t of this.mobs) {
      if (t === m || t.hp <= 0 || t.dead) continue;
      const tx = t.x - this.px, ty = t.y - this.py;
      const proj = tx * ux + ty * uy;               // 沿射线投影：主目标身旁（≈L）或身后（>L）才算贯穿，身前不吃
      if (proj < L - 14) continue;
      if (Math.abs(tx * -uy + ty * ux) >= AF.JQ_PERP) continue;   // 垂距
      this._lineFx(m.x, m.y - 12, t.x, t.y - 12, '#e6eaf4', 0.15);
      this._dealDamage(t, Math.round(dmg * AF.JQ_MULT), '剑气');
    }
  }

  // 顺劈（37·白）：主目标前方约90°扇形（顶点=主角，朝向=主角→主目标，半径=普攻范围）内其余妖吃30%×层数
  _shunpi(m, dmg, rng) {
    const r = Rogue.run;
    const dx = m.x - this.px, dy = m.y - this.py;
    const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    const AF = CONFIG.ATTACK_FORMS, cosHalf = Math.cos(AF.SP_HALF_ANGLE);
    for (const t of this.mobs) {
      if (t === m || t.hp <= 0 || t.dead) continue;
      const tx = t.x - this.px, ty = t.y - this.py;
      const d = Math.hypot(tx, ty);
      if (d > rng || d < 1) continue;               // 半径=普攻范围
      if ((tx * ux + ty * uy) / d < cosHalf) continue;   // 与朝向夹角超过45°=扇外
      this._spark(t.x, t.y - 12, '#ffd166', 3, 30);
      this._dealDamage(t, Math.round(dmg * AF.SP_MULT * Talents.count(r, 37)), '顺劈');
    }
  }

  // 罡风（38·紫·命道）：周身妖每秒受0.5倍攻——tick 正常走 _dealDamage（击杀链照走）但不叠烙印（拍板）。
  // 战斗态每帧累计，满1秒结算一跳（本函数由 update() 战斗段调用）
  _gangwindTick(dt) {
    const r = Rogue.run;
    if (!r || this.state !== 'fight' || Talents.count(r, 38) === 0) return;
    this._gangT = (this._gangT || 0) + dt;
    if (this._gangT < CONFIG.ATTACK_FORMS.GW_SEC) return;
    this._gangT -= CONFIG.ATTACK_FORMS.GW_SEC;
    const AF = CONFIG.ATTACK_FORMS;
    for (const t of this.mobs.slice()) {
      if (!t.dead && t.hp > 0 && U.dist(t.x, t.y, this.px, this.py) <= AF.GW_RAD)
        this._dealDamage(t, Math.round(Talents.atk(r) * AF.GW_MULT), '罡风');
    }
  }

  _swingFx(aim) {
    this.swingA0 = aim - 1.25; this.swingA1 = aim + 1.25;
    this.swingT = 0.22;
  }

  // 调试面板动作（2026-12-09 用户拍「增加个调试模式」）：状态/转职/资源一键上账，验特效不用真玩一局
  _dbgAct(bid) {
    if (!Main._dbg) return;
    const r = Rogue.run;
    const { m } = this._nearestMob();
    if (bid === 'dbg_fire' && m) this._ignite(m, 1);                     // 附火：灼烧红染
    else if (bid === 'dbg_ice' && m) { this._chill(m, 0.6); this._freeze(m, 1.2); }   // 附冰：减速蓝染+定身
    else if (bid === 'dbg_poison' && m) m.poison = { t: 6, dps: 2 };     // 附毒：蚀毒绿染
    else if (bid === 'dbg_thunder' && m) { this._thunderFx(m); m._eleTint = { c: '#c8a2ff', t: 0.4 }; }   // 附雷：紫染短标
    else if (bid === 'dbg_branch') {                                     // 转职循环：初始→一转符修→龙虎→天师→北冥→一转鬼仙→僵尸道长→纸匠→养鬼人
      const seq = [
        [null, null, '转职前'],
        ['fu', null, '一转·符修'],
        ['fu', 'longhu', '二转·火符·龙虎'],
        ['fu', 'tianshi', '二转·雷符·天师'],
        ['fu', 'beiming', '二转·冰符·北冥'],
        ['gui', null, '一转·鬼仙'],
        ['gui', 'jiangshi', '二转·僵尸道长'],
        ['gui', 'zhiren', '二转·纸匠'],
        ['gui', 'yanggui', '二转·养鬼人'],
      ];
      const cur = seq.findIndex(([b1, b2]) => (r.branch1 || null) === b1 && (r.branch2 || null) === b2);
      const [b1, b2, lb] = seq[(cur + 1) % seq.length];
      r.branch1 = b1; r.branch2 = b2;
      if (b1 === 'gui' && !this.minions.some(m2 => m2.kind === 'ghost')) {
        this.minions.push(this._makeMinion('ghost', 1, b2 === 'yanggui' ? '冤魂' : '幽灵'));
      }
      this.float('调试：' + lb, '#9aa0b5', this.px, this.py - 60, 11);
    }
    else if (bid === 'dbg_shenli') r.shenli = Rogue.shenliCap(r);   // 灵力满
    else if (bid === 'dbg_lv') { r.lv++; r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + CONFIG.ROGUE.SHENLI_CAP_PER_LV); this.float('调试：Lv.' + r.lv, '#9aa0b5', this.px, this.py - 60, 11); }   // 升级（闪身步冷却/灵力上限跟着等级走）
    else if (bid === 'dbg_wipe') [...this.mobs].forEach(m2 => { if (m2.hp > 0) { m2.hp = 0; this._killMob(m2); } });   // 清场：直进下一波
    else if (bid === 'dbg_heal') r.hp = Talents.maxHp(r);                // 回满
    else if (bid === 'dbg_dash') { this._dashCd = 0; this._dashReadyT = 0.35; }   // 闪身步就绪
  }

  // 当前技能名（转职后按流派换名）
  _skillName() {
    const r = Rogue.run;
    if (r.branch1 === 'gui') return CONFIG.BRANCH.GUI_SKILL[r.branch2 || 'none'];
    const base = CONFIG.CLASSES[r.cls].skill;
    return r.branch2 ? ((CONFIG.BRANCH.FU_NAME[r.cls] || {})[r.branch2] || base.name) : base.name;
  }

  // 符修技能：基础技能 × 流派修饰（二转后生效）
  _fuSkill(r) {
    const base = { ...CONFIG.CLASSES[r.cls].skill };
    const sch = r.branch2 ? CONFIG.BRANCH.SCHOOLS.fu.find(s => s.id === r.branch2) : null;
    if (sch) {
      base.name = (CONFIG.BRANCH.FU_NAME[r.cls] || {})[sch.id] || base.name;
      base.mult = +(base.mult * (1 + sch.mult)).toFixed(2);
      base.crit = sch.crit; base.freeze = sch.freeze; base.spread = sch.spread;
    }
    return base;
  }

  // 定身（冰符·北冥）：妖王守关减半
  _freeze(m, dur) {
    if (!m || m.hp <= 0) return;
    if (m.boss || m.miniboss) dur *= 0.5;
    m.frozen = { t: dur };
    this.float('定身', '#6ab4f0', m.x, m.y - 38, 11);
  }

  // 二转流派命中特效：一眼认出流派（走 SkillFx 独立条目——天师落雷/龙虎爆燃/北冥霜环）
  _schoolFx(m) {
    const r = Rogue.run;
    if (r.branch1 !== 'fu' || !r.branch2 || m.hp <= 0) return;
    SkillFx.play('school_' + r.branch2, this, { m });
  }

  // 天师落雷：头顶劈下分叉闪电（双描加粗，落点闪圈）
  _thunderFx(m) {
    const mx = m.x, my = m.y;
    const seg = (x1, y1, x2, y2, c) => {              // 双描加粗：主雷更醒目
      this._lineFx(x1, y1, x2, y2, c, 0.3);
      this._lineFx(x1 + 2, y1, x2 + 2, y2, c, 0.3);
    };
    seg(mx, my - 110, mx - 9, my - 76, '#f0e6ff');
    seg(mx - 9, my - 76, mx + 8, my - 46, '#c8a2ff');
    seg(mx + 8, my - 46, mx, my - 12, '#f0e6ff');
    this._lineFx(mx - 3, my - 60, mx - 18, my - 30, '#c8a2ff', 0.26);   // 左分叉
    this._lineFx(mx + 4, my - 55, mx + 20, my - 28, '#c8a2ff', 0.26);   // 右分叉
    this._ringFx(mx, my - 10, '#f0e6ff', 22, 0.16);                      // 落点闪圈
    this._spark(mx, my - 12, '#e8d9ff', 16, 70);
  }

  // 暴击结算：返回放大后伤害并飘字
  _rollCrit(dmg, chance, m) {
    if (chance > 0 && Math.random() < chance) {
      this.float('暴击！', '#ffe66d', m.x, m.y - 46, 14);
      this._spark(m.x, m.y - 14, '#fff3c4', 6, 70);
      this._hitstop(0.03); this.shake = Math.max(this.shake, 2);              // 顿帧：暴击
      if (Events.has(Rogue.run, 'dizhen') && m.hp > 0) this._freeze(m, 0.8);   // 震地：暴击眩晕
      return Math.round(dmg * 2);
    }
    return dmg;
  }

  // 职业技能统一出口：mult=伤害倍率（挂机0.7/手动1）；center=道士AOE圆心（缺省以己为中心）
  // 返回 true=已施放（消耗冷却）；false=落空/条件不足（不耗冷却）
  _castSkill(mult, center, opts = {}) {
    const r = Rogue.run;
    const manual = !!opts.manual;                    // 长按放的（onHold）；缺省=自动放
    // 技能一次 10 灵力（2026-12-03 用户定「一次10灵力」）：手动自动一个价，三种人物通用；冷却只管自动放的节奏，长按不等冷却。
    // 落空不收钱（照旧），真放出去才扣
    const sc = CONFIG.ROGUE.SKILL_SHENLI;
    this._skillFail = null;
    if (sc && r.shenli < sc) {                                  // 灵力不够：哑火
      if (!manual) this.skillCd = Math.max(this.skillCd, 0.5);   // 自动放：半秒后再试；不吭声（2026-12-05 用户拍：自动放失败不飘字——战斗里灵力常年不够 10，三秒一句飘成刷屏，老周第 10 轮「满屏飘，出戏」）
      if (manual && !(this._shenliTipT > 0)) { this._shenliTipT = 3; this.float('灵力不够 - 技能哑火', '#9aa0b5', 180, this.mapY + 100, 11); }   // 只有长按手放才报这一句，三秒内不重复
      this._skillFail = 'shenli';                               // 长按路径据此只报这一句，不再喊「范围里没妖」
      return false;
    }
    if (r.branch1 === 'gui') {
      const ok = this._castGui(mult);
      if (ok) {
        if (sc) r.shenli -= sc;                                 // 鬼仙技能同样吃灵力：召出去了才扣
        this.invuln = Math.max(this.invuln, CONFIG.PLAYER.DASH_IFRAME);   // 鬼仙施法收招保护（无定格，给 0.45s）
      }
      return ok;
    }
    const S = this._fuSkill(r);
    if (this.skillCd > 0 && !manual) return false;     // 自动放要等冷却；长按不等（上面已经按「不等冷却」收过灵力）
    const dmgM = mult * (1 + 0.2 * Talents.count(r, 42))       // 敕令：技能伤害+20%
      * ((r._awakened && r._awakened.dun && (r.shield || 0) > 0) ? 1.2 : 1);   // 以盾为刃（盾道觉醒，批3）：盾存续时技能伤+20%（金身残照扩到技能；普攻侧 room.js 金身残照原样不动）
    const radM = 1 + 0.25 * Talents.count(r, 43);               // 符阵：范围+25%
    const cdM = Talents.count(r, 44) ? 0.75 : 1;                // 万法归一：冷却-25%
    {   // 撒火符=周身爆一圈（2026-12-03 用户定）：以主角为中心——普通妖必死、精英/守关/妖王只掉一截。
      // 定格引爆（2026-12-08 用户拍「放技能所有怪物定格，然后周围一圈怪物被消灭」）：出手先全场冻结 0.55 秒
      //（符纸飞出+蓄力环走完，全场停摆只剩特效），定格到点一圈炸开结账——伤害账全在 _skillDetonate
      const cx = this.px, cy = this.py;
      const rad = S.radius * radM * (Events.has(r, 'sanwei') ? 1.4 : 1);   // 三昧真火：范围+40%
      const hitList = [];
      for (const t of this.mobs) {
        if (t.hp > 0 && U.dist(t.x, t.y, cx, cy) <= rad) hitList.push(t);
      }
      if (!hitList.length) {
        if (manual) {                               // 手动落空：脚底闪一圈算反馈，不收灵力
          this._ringFx(cx, cy, '#c8a2ff', rad, 0.4);
          this.float('落空', '#9aa0b5', cx, cy - 30, 11);
          Sfx.play('atk');
          return true;
        }
        return false;                               // 自动空放：无声失败
      }
      Sfx.play('skill');
      if (r.branch2 === 'tianshi') SkillFx.play('skill_taoist_tianshi', this, { cx, cy, rad });   // 五雷正法：起手蓄力白环
      else SkillFx.play('skill_taoist', this, { cx, cy, rad, branch2: r.branch2 });   // 起手：符纸齐飞+蓄力环
      // 起手升腾烈焰火舌（在定格黑幕中照亮主角周身，2026-12-09 用户拍）
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12 + Math.random() * 0.25, rr = 14 + Math.random() * 26;
        this.parts.push({
          flame: true, x: cx + Math.cos(a) * rr, y: cy - 6 + Math.sin(a) * rr * 0.55,
          vx: Math.cos(a) * 18, vy: -35 - Math.random() * 45,
          t: 0, dur: 0.85 + Math.random() * 0.18,
          color: i % 3 === 0 ? '#fff2b2' : (i % 2 === 0 ? '#ff9f43' : '#ff5232'), size: 4.5 + Math.random() * 3,
        });
      }
      this.shake = Math.max(this.shake || 0, 2.5);
      this._castGlowT = 1.20;                         // 屏幕变暗聚光灯：定格 0.95s + 爆后 0.25s 渐散
      this._castTitleT = 2.00;                        // 古风楷体大字演出时长：进场 0.16s + 稳停 1.49s + 淡出 0.35s（2026-12-09 用户拍：拉长至一眼看清）
      this._castTitleTxt = r.mode === 'whale' ? '仙生，易如反掌' : r.mode === 'lever' ? '会赢的' : '看好，这爆炸会很帅';   // 大字台词按人物分流（2026-12-09 用户拍：仙二代「仙生，易如反掌」/邪修技能名「会赢的」）
      if (manual) this._skillCutT = 2.00;             // 手动放才切立绘：快滑入 0.22s + 稳停 1.46s + 滑出 0.32s（看得清动作与表情）
      if (sc) r.shenli -= sc;                         // 灵力账：真放出去了才扣（落空免扣）
      this.invuln = Math.max(this.invuln, CONFIG.PLAYER.SKILL_IFRAME);   // 放技能无敌帧：1.40s 覆盖 0.95s 定格时停 + 0.45s 收招保护
      this._skillStopT = 0.95;                        // 定格时停时长：0.95 秒（妖物/弹幕/玩家全停，有充足时间看清立绘与大字）
      this._skillBlast = { mult, dmgM, rad, S, hitList, cx, cy };
      if (Events.has(r, 'yushuang')) this._yushuangReady = true;   // 余霜：技能命中后下一普攻+50%
      this.skillCd = S.cd * Talents.cdMult(r) * cdM * (Events.has(r, 'sanwei') ? 1.3 : 1);   // 三昧代价：冷却+30%
      return true;
    }
  }

  // 定格结束的引爆帧（2026-12-08/09 用户拍）：强闪光 + 环状烈焰大爆 + 冲击波 + 强震屏，圈内妖物当场清算
  _skillDetonate() {
    const b = this._skillBlast;
    this._skillBlast = null;
    if (!b) return;
    const r = Rogue.run;
    const { mult, dmgM, rad, S, hitList, cx, cy } = b;
    this._fireFx(cx, cy, Math.round(rad * 1.15), 24);
    // 周围一圈 8 团烈焰环爆 + 14 道升腾火舌（配得上「这爆炸会很帅」）
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8 + 0.2;
      this._fireFx(cx + Math.cos(a) * rad * 0.68, cy + Math.sin(a) * rad * 0.56, Math.round(rad * 0.48), 6);
    }
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14, rr = 12 + Math.random() * rad * 0.75;
      this.parts.push({
        flame: true, x: cx + Math.cos(a) * rr, y: cy - 4 + Math.sin(a) * rr * 0.6,
        vx: Math.cos(a) * (35 + Math.random() * 55), vy: -55 - Math.random() * 75,
        t: 0, dur: 0.48 + Math.random() * 0.22,
        color: i % 3 === 0 ? '#fff5c0' : (i % 2 === 0 ? '#ff9f43' : '#ff4d2e'), size: 5.5 + Math.random() * 4,
      });
    }
    this._ringFx(cx, cy - 10, r.branch2 === 'beiming' ? '#6ab4f0' : '#ff4d2e', rad * 1.55, 0.42, '#ffd166');
    this._ringFx(cx, cy - 10, '#ffd166', rad * 1.22, 0.34);
    this._ringFx(cx, cy - 10, '#fff8dc', rad * 0.88, 0.24);
    this._spark(cx, cy - 12, '#ffd166', 18, 120);
    this._spark(cx, cy - 12, '#ff5c33', 16, 140);
    this._blastFlash = 0.42;                          // 全屏暖白强闪光一瞬
    this.shake = Math.max(this.shake || 0, 10);       // 引爆强震屏
    if (r.branch2 === 'tianshi') this._thunderFx({ x: cx, y: cy });   // 天师：引爆帧天雷砸落
    let live = hitList.filter(t => !t.dead && t.hp > 0);   // 引爆前的活体快照（!t.dead 兜底：施法与引爆之间已被别的来源结账的尸不再进伤害圈）
    this._skillSlLeft = Talents.skillKillCap(r);      // 本次技能击杀回灵上限：防邪修怪海一发回满灵力无限连放（2026-12-09 用户拍）；
    // 帽阶梯四态（讨论稿 2.1）：5 底盘 → +2 术道觉醒前台阶 → +5 满溢（相对写法）→ 法力洪流觉醒×2（乘当前值）——公式在 Talents.skillKillCap
    try {
      for (const t of live) {
        const capM = (t.boss || t.miniboss || t.elite) ? 2.5 : 3.0;   // 技能伤害有上限（普通妖 3.6×攻 / 大块头 3.0×攻，取消无视血量一炸必死）
        let dmg = Math.round(Talents.atk(r) * S.mult * dmgM * capM);
        if (t.poison && Talents.count(r, 78) > 0) dmg = Math.round(dmg * CONFIG.ATTACK_FORMS.DUPU_BONUS);   // 以毒攻毒（攻击形式批78）：对带毒的妖伤害+20%（技能直接命中处——拍板两处乘区之一）
        dmg = this._rollCrit(dmg, (S.crit || 0) + 0.15 * Talents.count(r, 83) + (t.frozen ? 0.3 : 0), t);   // 符爆（批2新卡83）：技能暴击+15%（天师二转 crit 叠至 35%，量纲内不封顶；2026-12-11 拍板：技能线满配 825.4s 快侧超带13%，20→15）；冻住的妖更容易被暴击：+30%（2026-12-10 用户拍改暴击向）
        this._dealDamage(t, dmg, '');   // 不再在伤害飘字前挂「撒火符」（2026-12-09 用户拍去掉撒火符）
        this._schoolFx(t);
        {   // 攻击形式九件·技能直接命中段（2026-12-11 拍板）：烙印叠印（印满3层炸一圈）/刮骨附伤——只认主爆圈这一跳，散符/落雷/雷链不叠
          if (t.hp > 0 && !t.dead) {
            if (Talents.count(r, 76) > 0) this._brandHit(t);
            if (t.hp > 0 && Talents.count(r, 40) > 0) this._guaguHit(t);
          }
        }
        if (t.hp > 0) {
          this._ignite(t, mult);                      // 灼烧：持续跳火伤
          this._chill(t);                             // 凝霜：玄冰减速
          if (S.freeze) this._freeze(t, S.freeze);    // 北冥：冰爆定身
        }
      }
      if (r.branch1 === 'fu') {                         // 符修一转：散符——左右两枚副符齐掷（与主爆同帧结算）
        for (const off of [-60, 60]) {
          const ox = U.clamp(cx + off, 16, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 16), oy = cy + U.randInt(-15, 15);
          if (r.branch2 === 'tianshi') this._thunderFx({ x: ox, y: oy });   // 天师副符也是天雷直落
          else this._slipFx(this.px, this.py - 16, ox, oy, 8, SkillFx.tintKey(r));
          this._fireFx(ox, oy, rad * 0.5);
          for (const t of [...this.mobs]) {
            if (t.hp > 0 && U.dist(t.x, t.y, ox, oy) <= rad * 0.6) {
              this._dealDamage(t, Math.round(Talents.atk(r) * S.mult * dmgM * 0.6), '散符');
              this._schoolFx(t);
              if (t.hp > 0) {
                this._ignite(t, mult * 0.6);
                this._chill(t);
                if (S.freeze) this._freeze(t, S.freeze);
              }
            }
          }
        }
        this.float('散符齐掷！', '#ff9f6b', cx, cy - 52, 11);
      }
    } finally {
      this._skillSlLeft = null;
    }
    live = live.filter(t => !t.dead);                 // 引爆结算完把主爆带走的尸剔出活体名单：五雷只砸幸存者（2026-12-11 根修落雷砸尸体多计击杀/功德/灵力/经验）；没活体就不落雷——灵力在技能起手已扣，不退
    if (Talents.count(r, 33) > 0 && live.length && Math.random() < 0.2) {   // 五雷：20% 落雷补一刀
      const bolt = U.pick(live);
      this._lineFx(cx, cy - 40, bolt.x, bolt.y - 12, '#c8a2ff', 0.2);
      bolt._eleTint = { c: '#c8a2ff', t: 0.4 };          // 五雷落点紫染短标（与雷符普攻同款）
      this._dealDamage(bolt, Math.round(Talents.atk(r) * mult * (Talents.count(r, 85) ? 1.5 : 1)), '五雷');   // 雷枢（批3新卡85）：落雷伤害+50%
      this.float('五雷轰顶！', '#c8a2ff', bolt.x, bolt.y - 46, 12);
      if (r._awakened && r._awakened.lei) {            // 雷链（雷道觉醒，批3）：落雷向最近幸存妖弹跳 ×60%，最多 3 跳（补「无连锁雷」断件）
        const hit = new Set([bolt]);
        let cur = bolt;
        for (let j = 0; j < 3; j++) {
          let best = null, bd = 1e9;
          for (const t of live) {
            if (t === cur || hit.has(t) || t.dead || t.hp <= 0) continue;
            const dd = U.dist(t.x, t.y, cur.x, cur.y);
            if (dd < bd) { bd = dd; best = t; }
          }
          if (!best) break;
          hit.add(best);
          this._lineFx(cur.x, cur.y - 12, best.x, best.y - 12, '#c8a2ff', 0.22);
          this._dealDamage(best, Math.round(Talents.atk(r) * mult * 0.6), '雷链');
          cur = best;
        }
      }
    }
  }

  // 鬼仙技能：召灵/僵尸/纸人/养鬼（长按释放，鬼仆随行作战）
  _castGui(mult) {
    const r = Rogue.run, B = CONFIG.BRANCH;
    const cap = 1 + Talents.count(r, 47);                    // 役鬼通神：上限+1
    const om = this._outMult();
    const sch = r.branch2;
    const mk = sch || 'none';
    const nm = B.GUI_MINION[r.cls] ? (B.GUI_MINION[r.cls][mk] || '鬼仆') : '鬼仆';
    SkillFx.play('gui_' + mk, this, { });             // 鬼仙三流派施法特效：各走各的独立条目
    if (mk === 'zhiren') {                            // 纸人：补满蜂群（脆，即撒即补）
      const capN = 3 + Talents.count(r, 47);
      const alive = this.minions.filter(m => m.kind === 'paper').length;
      for (let i = alive; i < capN; i++) this.minions.push(this._makeMinion('paper', om, nm));
      this.float(`纸人 ×${capN - alive}`, '#e8d9a0', this.px, this.py - 42, 13);
    } else if (mk === 'yanggui') {                    // 养鬼人·放鬼：常驻幽灵归位回满，积魂化怒攻上浮（上限+120%攻）
      const souls = r._guiSouls || 0;
      let g = this.minions.find(n => n.kind === 'ghost');
      if (!g) {
        g = this._makeMinion('ghost', om, nm);
        g.dur = 0; g._baseAtk = g.atk; g._baseScale = g.scale;
        this._applyGhostLv(g);
        this.minions.push(g);
      }
      g.hp = g.maxHp; g.flash = 0.6;
      if (souls > 0) {
        g._soulBuff = Math.min(1.2, (g._soulBuff || 0) + souls * 0.04);
        this._applyGhostLv(g);
        r._guiSouls = 0;                              // 放鬼泄魂，重新养
      }
      this.float(souls > 0 ? `${nm} - 魂${souls}！` : `${nm}归位`, '#9be8d8', this.px, this.py - 42, 14);
    } else {                                          // 召灵/僵尸：常驻鬼仆（补员或回满）
      const kind = mk === 'jiangshi' ? 'zombie' : 'servant';
      const mine = this.minions.filter(m => m.kind === kind);
      if (mine.length >= cap) {
        mine.forEach(m => { m.hp = m.maxHp; m.flash = 0.6; });
        this.float(`${nm}归位`, '#9be8d8', this.px, this.py - 42, 12);
      } else {
        const n = this._makeMinion(kind, om, nm);
        this.minions.push(n);
        this.float(`${nm} 出笼`, '#9be8d8', n.x, n.y - 34, 13);
      }
    }
    Sfx.play('skill');
    if (Events.has(r, 'yushuang')) this._yushuangReady = true;   // 余霜：鬼仙技能同样点亮
    this.skillCd = (mk === 'yanggui' ? 8 : mk === 'zhiren' ? 5 : 4) * Talents.cdMult(r);
    return true;
  }

  // 鬼仆生成（属性随玩家成长×系天赋；om=挂机折损）
  _makeMinion(kind, om, name) {
    const r = Rogue.run, mh = Talents.maxHp(r), atk = Talents.atk(r);
    const hpM = 1 + 0.6 * Talents.count(r, 46);              // 尸变：气血+60%
    const dmgM = 1 + 0.3 * Talents.count(r, 45);             // 养鬼：伤害+30%
    const layer = 1 + 0.04 * (r.layer - 1);                  // 僵尸随层成长
    const defs = {
      servant: { atk: atk * 0.4, hp: mh * 0.45, spd: 62, rng: 26, ai: 1.0, dur: 0, scale: 1.0, spr: 'mingui_ghost' },
      zombie:  { atk: atk * 0.5, hp: mh * 0.6 * layer, spd: 55, rng: 26, ai: 1.0, dur: 0, scale: 1.15, spr: 'jiangshi_zombie' },
      paper:   { atk: atk * 0.25, hp: mh * 0.15, spd: 88, rng: 24, ai: 0.8, dur: 0, scale: 0.85, spr: 'zhiren_paper' },
      ghost:   { atk: atk * 0.35, hp: mh * 0.4, spd: 95, rng: 28, ai: 0.7, dur: 8, scale: 1.0, spr: 'mingui_ghost' },
    };
    const d = defs[kind];
    return {
      kind, name, x: U.clamp(this.px + U.randInt(-26, 26), 14, 346), y: U.clamp(this.py + U.randInt(8, 22), 110, 570),
      hp: Math.round(d.hp * hpM), maxHp: Math.round(d.hp * hpM),
      atk: Math.max(1, Math.round(d.atk * dmgM * om)),
      spd: d.spd, rng: d.rng, ai: d.ai, dur: d.dur, scale: d.scale, spr: d.spr,
      atkTimer: 0.4, flash: 0,
    };
  }

  _applyGhostLv(g) {                                  // 养鬼人：幽灵按击杀成长（攻/体积/范围；魂怒加成独立保留不覆盖）
    const r = Rogue.run;
    g._baseAtk = g._baseAtk || g.atk;
    g._baseScale = g._baseScale || g.scale;
    if (r.branch2 !== 'yanggui') return;
    const lv = Math.min(5, Math.floor((r._ghostKills || 0) / 12));
    g._lv = lv;
    g.atk = Math.round(g._baseAtk * (1 + 0.25 * lv) * (1 + (g._soulBuff || 0)));
    g.scale = g._baseScale + 0.12 * lv;
    g.rng = Math.min(55, 28 + 5 * lv);
  }

  // 鬼仆AI：扑最近妖物、近身缠斗会被反击掉血
  _updateMinions(dt) {
    const rM = Rogue.run;
    if (rM.branch2 === 'zhiren' && this.state === 'fight') {        // 纸匠：定时产出自爆纸人（每7秒一张，场上上限4）
      this._paperT = (this._paperT || 0) - dt;
      if (this._paperT <= 0 && this.minions.filter(n => n.kind === 'paper').length < 4) {
        this._paperT = 7;
        const n = this._makeMinion('paper', this._outMult(), '自爆纸人');
        this.minions.push(n);
        this.float('自爆纸人', '#e8d9a0', n.x, n.y - 34, 11);
      }
    }
    if (rM.branch1 === 'gui' && this.state === 'fight') {           // 常驻幽灵阵亡补召（6秒归位——鬼仙无普攻，不能没有它）
      const hasG = this.minions.some(n => n.kind === 'ghost');
      if (!hasG) {
        this._ghostT = (this._ghostT ?? 6) - dt;
        if (this._ghostT <= 0) {
          this._ghostT = 6;
          const g = this._makeMinion('ghost', this._outMult(), rM.branch2 === 'yanggui' ? '冤魂' : '幽灵');
          g.dur = 0; this._applyGhostLv(g);
          this.minions.push(g);
          this.float('幽灵归位', '#9be8d8', g.x, g.y - 34, 12);
        }
      } else this._ghostT = 6;
    }
    for (let i = this.minions.length - 1; i >= 0; i--) {
      if (this._ended()) return;
      const n = this.minions[i];
      if (n.dur > 0) {
        n.dur -= dt;
        if (n.dur <= 0) { this._spark(n.x, n.y - 12, '#9be8d8', 6, 50); this.minions.splice(i, 1); continue; }
      }
      const { m, d } = this._nearestMobTo(n.x, n.y);
      if (m) {
        if (d > n.rng) {
          const k = n.spd * dt / (d || 1);
          n.x += (m.x - n.x) * k; n.y += (m.y - n.y) * k;
        } else {
          if (n.kind === 'paper') {                     // 自爆纸人：贴身即爆（2026-12-01 用户拍 纸匠）
            SkillFx.play('paper_boom', this, { n });
            for (const t of this.mobs.slice()) if (U.dist(t.x, t.y, n.x, n.y) <= 62) this._dealDamage(t, Math.round(n.atk * 3));
            this.minions.splice(i, 1);
            continue;
          }
          n.atkTimer -= dt;
          if (n.atkTimer <= 0) {
            n.atkTimer = n.ai;
            this._dealDamage(m, n.atk);
            this._lineFx(n.x, n.y - 10, m.x, m.y - 12, '#9be8d8', 0.1);   // 魂击连线：鬼仆出手看得见
            if (Math.random() < 0.25) this.float('魂击', '#9be8d8', m.x, m.y - 30, 10);
          }
          if (d < 30) n.hp -= m.atk * 0.35 * dt;      // 妖物反击：近身缠斗掉血
        }
      }
      if (n.flash > 0) n.flash = Math.max(0, n.flash - dt * 3);
      if (n.hp <= 0) {
        this._spark(n.x, n.y - 12, '#9be8d8', 8, 60);
        this.float(`${n.name} 散了`, '#9aa0b5', n.x, n.y - 30, 11);
        this.minions.splice(i, 1);
      }
    }
  }

  _nearestMobTo(x, y) {
    let best = null, bd = 1e9;
    for (const m of this.mobs) { const d = U.dist(m.x, m.y, x, y); if (d < bd) { bd = d; best = m; } }
    return { m: best, d: bd };
  }

  // 长按 0.45s 不动：放职业技能（2026-12-03 用户定：以主角为中心爆一圈清小怪，10 灵力一次，落点不再看指尖）
  onHold(x, y) {
    if (this.state !== 'fight') return;
    if (this.idle) this.idle = false;
    // 冷却不再是长按的门槛（只管自动放的节奏），灵力才是：够 10 就放，不够哑火——收钱、报句都在 _castSkill 里
    if (this._castSkill(1, null, { manual: true })) {  // 施法成功：松手不当点按（古风楷体大字「看好，这爆炸会很帅」已统一走 _castTitleT 顶层演出）
      if (Rogue.run._tutorial && Rogue.run._tut) Rogue.run._tut.cast = 1;   // 教学关：放技能练成（落空也算，练的是手势，2026-12-08）
      Main._held = true; return;
    }
    if (this._skillFail === 'shenli') { Main._held = true; return; }   // 灵力不够那句已经飘过了，别再喊「范围里没妖」
    this.float('范围里没妖，技能空放', '#9aa0b5', this.px, this.py - 40, 11);
    Main._held = true;                                // 落空也喊一声（危机时按住没反应最劝退），松手不算点按
  }

  // ---------- 顶栏三个数的说明（2026-12-02 用户令「功德、灵力、战力三个数的说明文案补」）----------
  // 收口（2026-12-03 用户拍）：功德、战力不写说明（「战力就是让玩家看着开心」「功德多玩儿几次也能理解」），点上去没话。
  // 灵力这句全模式通用，逐字是用户的：「使用技能，不是放技能，杀妖回复灵力」
  _numTipText(key) {
    if (key === 'shenli')
      return `使用技能一次花 ${CONFIG.ROGUE.SKILL_SHENLI} 灵力 - 杀妖回复灵力`;
    return null;
  }
  _numAt(x, y) {                                      // 这一下点在哪个数的字框里（_numRects 由 HUD 每帧记）；没句子的数不算
    const R = this._numRects;
    if (!R) return null;
    for (const k of ['merit', 'shenli', 'power']) {
      const b = R[k];
      if (b && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && this._numTipText(k)) return k;
    }
    return null;
  }
  _numTip(key) {                                      // 说明句停在顶栏正下方，3.5 秒慢慢往上挪；颜色跟顶栏上那个数同色，一看知道说的是谁
    const txt = this._numTipText(key);
    if (!txt) return false;
    this.float(txt, { merit: '#ffd166', shenli: '#c8a2ff', power: '#7de89a' }[key], 180, this.mapY + 28, 12, { dur: 3.5, vy: -8 });
    return true;
  }

  // ---------- 触屏操控：点地=走过去 / 点怪=走近自动打 / 滑动=朝向挥砍 ----------
  onTap(x, y) {
    const R = CONFIG.ROOM;
    const bid = UI.hit(x, y);
    if (bid) { this.onClick(x, y); return; }          // 按钮/弹窗优先
    if (this.modal && this.modal.kind === 'bag') {    // 行囊面板点外面=合上（2026-12-18 阿澈第1轮：唯一关闭口是字小的「合上」钮还被看成「台上」，点外面/点底栏都不关=卡「关不掉」十几秒）；面板矩形同 drawBag 的 20,78,320,500，改面板先改两处
      const bx = (CONFIG.LOGICAL_W - 320) / 2, by = 78;
      if (x < bx || x > bx + 320 || y < by || y > by + 500) this.modal = null;
      return;                                         // 面板开着：点里面空白不走路不误关
    }
    {   // 顶栏的数（功德/灵力/战力）：点一下飘一句说明，3 秒内不重复；有句子的数才接这一下，接住了就不算点地走路
      const k = !this.modal && this.state === 'fight' ? this._numAt(x, y) : null;
      if (k) { if (!(this._numTipT > 0)) { this._numTipT = 3; this._numTip(k); } return; }
    }
    {   // 灰着的「必杀」钮（没集满奇石）：点一下告诉他这钮是干什么的，3 秒内不重复（2026-12-02 赵姐盲测，句子用户给）
      const ub = UI.btns.find(b => b.id === 'ultBtn');
      if (ub && !ub.en && !this.modal && x >= ub.x && x <= ub.x + ub.w && y >= ub.y && y <= ub.y + ub.h) {
        if (!(this._ultTipT > 0)) { this._ultTipT = 3; this.float('集齐可使用技能击杀全屏妖怪一次', '#c8a2ff', 180, 566, 12); }
        return;
      }
    }
    if (this.state !== 'fight') return;
    if (this.idle) {                                  // 挂机中点屏：不算接管（防进新房随手点关托管）
      if (!this._idleTapHint) {
        this._idleTapHint = true;
        this.float('挂机中 - 滑动闪身步即接管', '#9aa0b5', this.px, this.py - 40, 11);
      }
      return;
    }
    this.walkTo = {                                   // 点空地：走过去（攻击全自动，走位就是全部操作）
      x: U.clamp(x, 14, CONFIG.ROOM.COLS * R.TILE - 14),
      y: U.clamp(y, this.mapY + this.topPad, this.mapY + this.MH - 6),
    };
  }

  // 翻滚行程配方（onSwipe 与拖动金色箭头共用，2026-12-08 用户拍）：
  // 散修/邪修：起步 66px（原 99px 的 2/3）→ 一转 82.5px(+25%) → 二转 99px(+50%)；仙二代维持 297px 不变；轻功另 ×1.3
  _dashPlan() {
    const r = Rogue.run;
    const qg = Origins.has(r, 'qinggong') ? 1.3 : 1;
    if (r.mode === 'whale') {
      const dur = 0.30 * qg, spd = CONFIG.PLAYER.SPEED * 13.2;
      return { dur, spd, dist: dur * spd };
    }
    const br = r.branch2 ? 1.5 : (r.branch1 ? 1.25 : 1);
    const dur = 0.20 * qg;
    const spd = CONFIG.PLAYER.SPEED * 4.4 * br;
    return { dur, spd, dist: dur * spd };
  }

  // 闪身步冷却（2026-12-08 用户拍）：散修/邪修 3.5s 起手（仙二代 2.0s），每级 ×0.95 缩短，保底 1.2s / 0.8s，再乘命格，再乘宝物·缩地符（2026-12-09 一物一效）
  _dashCdCalc() {
    const r = Rogue.run, P = CONFIG.PLAYER;
    const whale = r.mode === 'whale';
    const base = whale ? P.DASH_CD_WHALE : P.DASH_CD;
    const floor = whale ? P.DASH_CD_WHALE_MIN : P.DASH_CD_MIN;
    const lvScale = Math.pow(P.DASH_CD_LV_MULT, Math.max(0, (r.lv || 1) - 1));
    const raw = Math.max(floor, base * lvScale);
    return raw * (Origins.has(r, 'xueqi') ? 1.6 : Origins.has(r, 'ximing') ? 0.6 : 1) * (1 - (Equip.stats(r).trDashCd || 0) / 100);
  }

  // 长拖松手 = 闪身步（v9：唯一的主动身法——穿过弹幕/拉开自爆距离，冲刺帧无敌，带残影）
  onSwipe(dx, dy) {
    if (this.state !== 'fight') return;
    if (this.idle) { this.idle = false; this.float('接管 - 亲手走位全额收益', '#ffe66d', this.px, this.py - 40, 12); }
    if (!dx && !dy) return;
    if (this.frozen > 0 || this.holdT > 0) return;   // 冰冻/石化：身法也锁死
    this.walkTo = null;                               // 滑动打断点地寻路：闪完停在落点，不再接着往旧目标走
    if (this._dashCd > 0) { this.float('闪身步回气中…', '#9aa0b5', this.px, this.py - 40, 11); return; }
    const l = Math.hypot(dx, dy) || 1;
    const plan = this._dashPlan();
    this._dashDir = { x: dx / l, y: dy / l };
    this._dashT = plan.dur;
    this._dashSpd = plan.spd;
    this._dashCd = this._dashCdCalc();
    this._dashCdMax = this._dashCd;
    this._dashReadyT = 0;
    this.invuln = Math.max(this.invuln, CONFIG.PLAYER.DASH_IFRAME * (Origins.has(Rogue.run, 'xueqi') ? 2 : 1));   // 血契：无敌帧翻倍
    this.face = Math.abs(dx) > 4 ? (dx > 0 ? 1 : -1) : this.face;
    this._dashGhosts.push({ x: this.px, y: this.py, face: this.face, t: 0, dur: 0.28 });   // 起点先落第一道残影
    this._dashGhostT = 0.032;
    this._swingFx(Math.atan2(dy, dx));
    if (Rogue.run._tutorial && Rogue.run._tut) Rogue.run._tut.roll = 1;   // 教学关：闪身步练成（2026-12-08）
  }

  _autoTick(dt) {
    const { m, d } = this._nearestMob();
    // ---- 保命走位（v9 挂机的核心价值）：预警圈/毒沼要踩中先撤，自爆妖贴身先拉开——撤离优先，这帧不恋战 ----
    for (const h of this.hazards) {
      const danger = h.t < h.tele ? h.r + 26 : (h.live > 0 ? h.r + 14 : 0);
      const dh = U.dist(this.px, this.py, h.x, h.y);
      if (danger && dh < danger) {
        const dx = this.px - h.x, dy = this.py - h.y, l = dh || 1;
        const sp = CONFIG.PLAYER.SPEED * Talents.speedMult(Rogue.run) * dt;
        this._tryMove(dx / l * sp, dy / l * sp);
        this.moving = true;
        return;
      }
    }
    // 有围攻上限的关，没轮到贴身的自爆妖停在一臂之外干等（约 60 像素）——照旧见 80 像素内有它就跑，就成了跟它互相干等、谁也不动手；这种关只躲点了火的（点火后 0.7 秒才炸，跑得开）。
    // 玩家开不了托管，这段只管我的测试假人（2026-12-13）
    const capOn = +CONFIG.layerRamp(CONFIG.ROGUE.MODES[Rogue.run && Rogue.run.mode], 'tokens', this.cfg.layer, 0) > 0;
    for (const t of this.mobs) {
      if (t.hp > 0 && t.behavior === 'bomb' && (capOn ? t.bombFuse != null : U.dist(this.px, this.py, t.x, t.y) < 80)) {
        const dx = this.px - t.x, dy = this.py - t.y, l = Math.hypot(dx, dy) || 1;
        const sp = CONFIG.PLAYER.SPEED * Talents.speedMult(Rogue.run) * dt;
        this._tryMove(dx / l * sp, dy / l * sp);
        this.moving = true;
        return;
      }
    }
    if (!m) { this._seekTgt = null; return; }
    // 追击承诺：锁定一只怪追1.5秒再重选——多怪等距游荡时逐帧重选最近会来回振荡卡死
    if (this._seekTgt && this._seekTgt.hp > 0 && this._seekT > 0) {
      this._seekT -= dt;
    } else {
      this._seekTgt = m; this._seekT = 1.5;
    }
    const tgt = this._seekTgt;
    tgt.aggroed = true;                               // seek 目标每帧锁战意：游荡怪速度≈英雄速度，不锁就永远追不上（挂机愣住的元凶）
    const d2 = U.dist(this.px, this.py, tgt.x, tgt.y);
    const P = CONFIG.PLAYER, r = Rogue.run, C = CONFIG.CLASSES[r.cls];
    const rng = C.atkRange || P.RANGE;
    const om = this._outMult();                       // 挂机托管伤害×0.7
    // 射程取普攻射程与技能半径的较大者（保险带：技能比普攻远就别傻站着不放）
    if (d2 > Math.max(rng, (C.skill && C.skill.radius) || 0)) {
      const k = P.SPEED * Talents.speedMult(r) * dt / (d2 || 1);
      this._tryMove((tgt.x - this.px) * k, (tgt.y - this.py) * k);
      this.moving = true;
      return;
    }
    if (this.atkTimer <= 0) this._attackNearest(om);
    if (this.skillCd > 0) return;
    this._castSkill(om);                              // 托管放技能（伤害吃挂机折损）
  }

  _updateMobs(dt) {
    const r = Rogue.run;
    // 围攻上限（2026-12-12 用户令「1-2关看起来很难很疯狂，但能过」）：邪修前4关同一时刻只有 tk 只普通怪贴身咬（离主角最近的 tk 只，定身中的不占名额——
    // 免得冻住前排全场停工被钻空子），其余照常压上来但停在一臂之外围住；死一只/脱战一只，下一只自动顶上。不另记状态：每帧按距离现排，妖王/守关不占名额也不受限。
    // 招式已经出了手的同样不占名额也不受限（2026-12-13 修）：点了火的自爆妖、起手中的冲撞妖做完为止——原先它们一出招丢了名额就停在半截
    // （自爆妖带着火杵在外圈，引线不烧、等哪天轮到了才炸，那时预警字早没了）
    const tk = +CONFIG.layerRamp(CONFIG.ROGUE.MODES[r.mode], 'tokens', this.cfg.layer, 0) || 0;
    const biters = tk > 0 ? new Set(this.mobs
      .filter(b => b.hp > 0 && !b.dead && b.aggroed && !b.boss && !b.miniboss && !b.frozen)
      .map(b => ({ b, d: U.dist(b.x, b.y, this.px, this.py) })).sort((a, b) => a.d - b.d).slice(0, tk).map(o => o.b)) : null;
    const list = this.mobs.slice();                   // 快照遍历：连锁击杀（灼杀跳血→焰灵/鬼火爆）中途 filter 重赋值 this.mobs，索引遍历会踩空读尸（2026-12-11 邪修关7-8 崩溃根修）
    for (let i = list.length - 1; i >= 0; i--) {
      if (this._ended()) return;
      const m = list[i];
      if (m.dead) continue;                           // 已结账的尸不再走逻辑（碎裂粒子/浮字在 _killMob 里已放完，尸体本就即时移出场，无残留演出）
      if (m.hp <= 0) { this._killMob(m); continue; }   // 兜底：漏结算的死亡也走击杀出口（静默移除会让守关妖房永不结算）
      if (m.flash > 0) m.flash = Math.max(0, m.flash - dt * 3);
      if (m._eleTint) { m._eleTint.t -= dt; if (m._eleTint.t <= 0) m._eleTint = null; }   // 命中色染短标：到点褪色（火冰毒有常驻状态各染各色）
      if (m._skullT > 0) m._skullT = Math.max(0, m._skullT - dt);   // 天打雷劈：吃雷没死的闪骨架，闪完弹回本体
      if (m.poison) {                                   // 蚀骨蛊：蚀毒每秒跳血，跳完自然死（死亡照走击杀出口）
        m.poison.t -= dt;
        if (!(m.beauty && this._tianguAlive() > 0)) m.hp -= m.poison.dps * dt;   // 天狗护主期间连毒都免（2026-12-09 用户拍）
        if (m.poison.t <= 0) m.poison = null;
      }
      let cf = 1;                                       // 玄冰减速：移速倍率（虚弱符叠层同乘）
      if (m.chill) {
        m.chill.t -= dt;
        if (m.chill.t <= 0) { m.chill = null; m._chilled = false; if (Events.has(r, 'bingpo')) this._iceBlast(m); }   // 冰爆扩减速结束同炸（批1-4）：减速到期同碎裂，转职前冰爆不再空转
        else cf = m.chill.mult;
      }
      cf *= this._weakMult(m) * this._weiya();
      const still = !!m.frozen;                         // 北冥定身：冻结不动不攻击
      if (m.frozen) {
        m.frozen.t -= dt;
        if (m.frozen.t <= 0) {
          m.frozen = null;
          if (Events.has(r, 'bingpo')) this._iceBlast(m);   // 冰爆：定身破碎炸一圈（原值块抽成 _iceBlast 与减速到期共用）
        }
      }
      if (m.burn) {                                     // 灼烧：0.5s 跳一次火伤
        m.burn.t -= dt; m.burn.tick -= dt;
        if (m.burn.tick <= 0) {
          m.burn.tick = 0.5;
          if (!(m.beauty && this._tianguAlive() > 0)) {   // 天狗护主期间火也烧不动（2026-12-09 用户拍）
            m.hp -= m.burn.dmg; m.flash = Math.max(m.flash, 0.4);
            this.float(`-${m.burn.dmg}`, '#ff9f6b', m.x + U.randInt(-5, 5), m.y - 22, 10);
          }
          this._spark(m.x, m.y - 12, '#ff7043', 2, 30);
          if (m.hp <= 0) {
            this._killMob(m);
            if (r._awakened && r._awakened.huo) {          // 燎原（火道觉醒，批3）：烧死的妖爆炸 0.6×攻/75px（持焰灵者 0.9×攻/100px——旧卡不白拿）；强度锚=烧死引爆族区间
              const vy = Talents.count(r, 34) > 0;
              const rad = vy ? 100 : 75, dm = vy ? 0.9 : 0.6;
              this._fireFx(m.x, m.y, rad);
              for (const t of this.mobs.slice()) {
                if (!t.dead && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= rad)
                  this._dealDamage(t, Math.round(Talents.atk(r) * dm * this._outMult()), '燎原');
              }
            }
            if (r.branch1 === 'fu' && r.branch2 === 'longhu') {      // 龙虎：灼杀蔓延火势（燎原觉醒后补叠不缩时长=「延烧点燃不重置灼烧时长」，火借火势链不断）
              const ly = r._awakened && r._awakened.huo;
              for (const t of this.mobs.slice()) {
                if (!t.dead && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= 60) {
                  if (!t.burn) { this._ignite(t, 1); this.float('延烧', '#ff7043', t.x, t.y - 34, 10); }
                  else if (ly) { const t0 = t.burn.t; this._ignite(t, 1); t.burn.t = Math.max(t.burn.t, t0); }   // 已燃目标：补叠层/补伤但灼烧时长只增不减
                }
              }
            }
            if (Talents.count(r, 34) > 0) {             // 焰灵：灼杀爆炸波及周身
              this._fireFx(m.x, m.y, 60);
              for (const t of this.mobs.slice()) {
                if (!t.dead && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= 60)
                  this._dealDamage(t, Math.round(Talents.atk(r) * 0.5 * this._outMult()), '焰灵');
              }
            }
            if (Events.has(r, 'guihuo')) {              // 鬼火：灼杀爆火并延烧周围
              this._fireFx(m.x, m.y, 60);
              for (const t of this.mobs.slice()) {
                if (!t.dead && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= 60) {
                  this._dealDamage(t, Math.round(Talents.atk(r) * 0.5 * this._outMult()), '鬼火');
                  if (t.hp > 0) this._ignite(t, 1);
                }
              }
            }
            continue;
          }
        }
        if (m.burn && m.burn.t <= 0) m.burn = null;
      }
      if (m.alertT > 0) m.alertT -= dt;
      const d = U.dist(m.x, m.y, this.px, this.py);
      if (!m.aggroed && (m.boss || m.miniboss || d < 130)) { m.aggroed = true; m.alertT = 0.7; }   // 进仇恨圈：标记+惊叹
      else if (m.aggroed && !m.boss && !m.miniboss && !m._noDeaggro && d > 300) m.aggroed = false;   // 追丢脱战（被同化的怪永久仇恨不脱战）
      const aggro = m.aggroed && !still;
      const biting = aggro && (!biters || m.boss || m.miniboss || biters.has(m) || m.bombFuse != null || m._chPh != null);   // 攻击手=围攻上限内的那几只（出招中的也算，见上）；上限外的已仇恨怪走下面的「围而不打」
      if (m.shieldT > 0) m.shieldT -= dt;               // 妖盾时长
      if (m._tiangu && this.mobs.some(b => b.beauty && b.hp > 0)) {   // 天狗绕主：永远围着女赢家转圈，不下场咬人（2026-12-09 用户拍「狗会一直围绕女boss身边」）
        const boss = this.mobs.find(b => b.beauty && b.hp > 0);
        m._orbA = (m._orbA == null ? Math.atan2(m.y - boss.y, m.x - boss.x) : m._orbA) + dt * 0.9;
        const tx = boss.x + Math.cos(m._orbA) * 62, ty = boss.y + Math.sin(m._orbA) * 62 * 0.6;
        this._movePoint(m, tx, ty, Math.min(m.speed * 2.4 * dt, U.dist(m.x, m.y, tx, ty)));
      }
      else if (aggro && !biting) {                      // 围而不打：合围到位后停在一臂之外（主角走开就跟上，追丢照旧脱战）
        if (d > m.range + 36) {
          const far = Math.min(1, d / 90);
          const a = Math.atan2(this.py - m.y, this.px - m.x) + (m.flank || 0) * 0.9 * far;
          m.x += Math.cos(a) * m.speed * cf * dt; m.y += Math.sin(a) * m.speed * cf * dt;
        }
      }
      else if (m.boss && aggro) { this._updateBoss(m, dt, d); }
      else if (m.behavior === 'bomb' && aggro) this._updateBomb(m, dt, d);
      else if (m.behavior === 'infect' && aggro) this._updateInfect(m, dt, d);   // 感染妖：周期同化（石化/勾魂/腐烂/诅咒走近战默认，不吃派发）
      else if (m.behavior === 'summoner' && aggro) this._updateSummoner(m, dt, d);
      else if (m.behavior === 'shielder' && aggro) this._updateShielder(m, dt, d);
      else if (m.behavior === 'charger' && aggro) this._updateCharger(m, dt, d);
      else if (m.ranged && aggro) {                       // 远程妖：保持距离吐弹
        if (d > m.ranged.keepDist) this._moveToward(m, dt);
        else if (d < m.ranged.keepDist - 24) this._moveToward(m, dt, -1);
        m.shootT -= dt;
        if (m.shootT <= 0) {
          m.shootT = m.ranged.interval;
          const k = (m.ranged.bulletSpeed * (m.fxBoost || 1)) / (d || 1);   // 变种吐弹妖：弹速也吃fxBoost轴
          this.bullets.push({ x: m.x, y: m.y - 10, vx: (this.px - m.x) * k, vy: (this.py - m.y) * k, atk: m.atk, src: m });   // src=射手：水鱼吐弹按特殊怪2条命算（2026-12-04 用户拍「都算」）
        }
      } else if (aggro) {
        if (d > m.range + 2) {
          // 围攻：带侧翼角合围（远处斜插包抄，逼近后对正），不再排成一条直线
          const far = Math.min(1, d / 90);
          const a = Math.atan2(this.py - m.y, this.px - m.x) + (m.flank || 0) * 0.9 * far;
          m.x += Math.cos(a) * m.speed * cf * dt; m.y += Math.sin(a) * m.speed * cf * dt;
        }
        else this._meleeStep(m, dt, d);
      } else if (!still) {                                // 闲逛（定身时不挪窝）
        m.wanderT -= dt;
        if (m.wanderT <= 0) {
          m.wanderT = U.randInt(15, 30) / 10;
          m.tx = m.home.x + U.randInt(-50, 50); m.ty = m.home.y + U.randInt(-50, 50);
        }
        const dw = U.dist(m.x, m.y, m.tx, m.ty);
        if (dw > 4) this._movePoint(m, m.tx, m.ty, m.speed * 0.4 * cf * dt);
      }
    }
  }

  _moveToward(m, dt, sign = 1) {
    const cf = (m.chill ? m.chill.mult : 1) * this._weakMult(m) * this._weiya() * (this._graceT > 0 ? 0.5 : 1);   // 玄冰减速/虚弱符/威压生效；迟疑：波开头三秒慢半拍
    this._movePoint(m, this.px, this.py, m.speed * cf * dt * sign);
  }
  _weiya() { return Origins.has(Rogue.run, 'weiya') ? 0.9 : 1; }   // 威压：煞气压场，全场妖物移速-10%
  _weakMult(m) {                                      // 虚弱符：命中减速叠层（每层×0.85，最多3层，3秒）
    if (!m.weakT || m.weakT < performance.now()) return 1;
    return Math.pow(0.85, m.weakS || 1);
  }
  _movePoint(m, tx, ty, step) {
    const d = U.dist(m.x, m.y, tx, ty) || 1;
    m.x += (tx - m.x) / d * step; m.y += (ty - m.y) / d * step;
  }

  // 近战出手：0.35秒抬手前摇（红弧预警），移出射程可闪避
  _meleeStep(m, dt, d) {
    if (m.windup != null) {
      m.windup -= dt;
      if (m.windup <= 0) {
        m.windup = null;
        if (d <= m.range + 14) {
          this._hurtPlayer(m.atk, m);
          if (m.behavior === 'freezer' && !this.frozen && !this._ccFree()) {
            const rc = Rogue.run;
            if (Talents.goldenStance(rc) && rc._gStanceWave !== rc.wave) {
              rc._gStanceWave = rc.wave;
              this.float('金身挡下', '#ffd166', this.px, this.py - 46, 12);
            } else {
              const t = 1.2 * (m.fxBoost || 1) * Talents.ccCutMult(rc);   // 变种冰霜冻得更久
              if (t > 0.15) { this.frozen = t; this.float('被冻住了！', '#6ab4f0', this.px, this.py - 44, 12); }
              if (Origins.has(rc, 'sangdan') && m.hp > 0 && !m.frozen) this._freeze(m, 1);   // 丧胆：咬你的冰霜妖自定身
            }
          }
          if (m.behavior === 'stone' && this.holdT <= 0 && !this._ccFree()) {   // 石化妖：咬中石化0.5秒（金身/清心符同链；变种冻更久那条轴共用）
            const rc = Rogue.run;
            if (Talents.goldenStance(rc) && rc._gStanceWave !== rc.wave) {
              rc._gStanceWave = rc.wave;
              this.float('金身挡下', '#ffd166', this.px, this.py - 46, 12);
            } else if (rc.shield > 0) {   // 护身罡气：耗1层免疫石化一次（2026-11-30 用户拍；咬中的伤害照走护盾通道另算）
              rc.shield -= 1;
              this.float('罡气挡下石化', '#6ab4f0', this.px, this.py - 46, 12);
            } else {
              const t = 0.5 * (m.fxBoost || 1) * Talents.ccCutMult(rc);
              if (t > 0.15) {
                this.holdT = t; this.holdKind = 'stone'; this.float('石化', '#c9b291', this.px, this.py - 44, 12);
                // 石化生效的那一口，无敌帧缩到石化时长的一半（2026-12-05 用户令落地「石化期间掉命×2」：原先挨打后的无敌帧 0.7 秒比石化 0.5 秒还长，
                // 石化期间根本挨不到第二下，这条规则实际只对「罗生门」（原仙命·怕死）成立。缩短后，石化期间挨得到的第二下照 _hurtPlayer 的口径翻倍——普通怪 2 条、特殊怪 4 条）
                this.invuln = Math.min(this.invuln, Math.max(0.12, t * 0.5));
              }
            }
          }
        }
      }
    } else {
      m.atkTimer -= dt;
      if (m.atkTimer <= 0) { m.atkTimer = m.atkInt; m.windup = 0.35; }
    }
  }

  // 自爆妖：高速逼近，贴身点火0.7秒后爆炸（预警闪烁，躲开即无伤）
  queueBanner(b) {                                    // 横幅排队：横幅位只有一个，排队等当前的亮完（2026-12-15 关名不被顶）
    (this._bannerQ = this._bannerQ || []).push(b);
  }

  _stageInit(layer) {                                 // v9 每关机制：预警天降/专属怪池/开场喊话
    const stg = CONFIG.ROGUE.STAGES && CONFIG.ROGUE.STAGES[layer];
    this.stageHazard = (stg && stg.hazard) || null;
    this._hzT = 2.2;
    if (!Rogue.run._shenliTipDone) {                  // 每局头一间房飘一句技能说明（2026-12-03 技能统一吃灵力后，第1波起就是相关时刻；原先挂平民一转，那个前提没了）
      Rogue.run._shenliTipDone = true;
      this._numTipPend = 'shenli';
    }
    const st = CONFIG.stageTitle(layer, Rogue.run.mode);
    if (st && st.name && Rogue.run._stageNameAt !== layer) {   // 关名横幅：进关亮一次（平民走穷鬼十关，DU狗/氪佬走赌博梗）
      Rogue.run._stageNameAt = layer;
      this.banner = { text: st.tag ? `关${layer} ${st.name} - ${st.tag}` : `关${layer} ${st.name}`, t: 3 };
    }
    if (stg && stg.note) {                            // note 只装关机关（陨石/毒沼）；妖怪教学归首见弹窗一家=图鉴+机制（2026-12-01 用户拍，一句话提示退役）
      const firstWave = this.waveMode && (Rogue.run.wave - 1) % 3 === 0;   // 关头波（含第1波）：机制提示定格弹窗
      if (firstWave || !this.waveMode) {
        this._tipQueue = this._tipQueue || [];
        this._tipQueue.push(stg.note);
      } else this.banner = { text: stg.note, t: 2.6 };   // 关中波：照旧横幅带过，别每波打断
    }
  }

  _flushTips(after) {                                 // 教学提示定格：点了「确定」才继续（2026-11-25 用户令：横幅玩家根本不看）
    const all = this._tipQueue || [];
    if (!all.length || this.modal || this.state === 'gift') return;   // 有弹窗在台：队列留着，等台空了再放（读狗馈赠台顶掉提示的根因）
    this._tipQueue = [];
    const texts = all.filter(t => !Save.tipSeen(t));   // 教学每存档只弹一遍（2026-12-07 用户拍「修复」教学每局重弹；奇石那条不算数——摸到头一颗才记账）
    texts.forEach(t => { if (t !== STONE_TIP) Save.markTip(t); });
    if (!texts.length) return;
    this.modal = { kind: 'tip', texts, after: after || 'fight' };
    this.state = 'tip';
  }

  _contractList(r) {                                  // 桌上契名单：诀别诗在身去掉典当契（押命=每波1心，1心局变免费白送200功德+宝物）——摊牌画与签约同用一份，钮索引才对得上
    return Origins.has(r, 'juebieshi') ? ['loan', 'leverage'] : ['pawn', 'loan', 'leverage'];
  }

  _signContract(i) {                                  // 桌上三份契：签了当场生效，这局不反悔（用户定三选一）
    const r = Rogue.run, id = this._contractList(r)[i], C = id && CONFIG.ROGUE.CONTRACTS[id];
    if (!C || r.contract) return;
    r.contract = id;
    if (C.meritGain) { r.merit += C.meritGain; this.float(`功德+${C.meritGain}`, '#ffd166', 180, 300, 13); }   // 契上的钱白纸黑字给的，不走×3倍率
    {   // 契里送的宝物直接上身（馈赠同款：高层底 roll 再卡品阶下限）
      let eq = null, tries = 0;
      do { eq = Equip.roll(12, r); } while (eq.tier < C.itemTier && ++tries < 40);
      Equip.putOn(r, eq);
      this.float(`【${eq.name}】已装备`, '#ffe66d', 180, 330, 12);
    }
    if (id === 'loan') r.hp = Math.min(r.hp, Talents.maxHp(r));   // 借据削上限：血跟着上限收口
    this.float(`签了「${C.name}」 - 这局不反悔`, '#ff6b81', 180, 270, 13);
    Sfx.play('summon');
    this.modal = null;
    this.state = 'fight';
    if (this._debutQueue && this._debutQueue.length) this._nextDebut();
    else this._flushTips('fight');
  }

  _waveBanner() {                                     // 每波开场大字：第 X 波（本关机制喊话同行带出，蜕变/妖王横幅会盖过它）
    const stg = CONFIG.ROGUE.STAGES && CONFIG.ROGUE.STAGES[this.stage];
    const r = Rogue.run;
    r._xjKills = 0;
    const mdW = CONFIG.ROGUE.MODES[r.mode];
    if (mdW && mdW.waveFull && r.hp < Talents.maxHp(r)) {   // 氪佬：每波重置满命（2026-11-30 用户拍）
      r.hp = Talents.maxHp(r);
      this.float('仙二代特权 - 寿命回满', '#ffe66d', this.px, this.py - 64, 12);
    }
    this._waveShieldGain(r);                          // 护盾节奏（2026-12-04 改）：装备盾=耐久不掉不回，只有天赋盾每波补
    if (r._awakened && r._awakened.cai) {             // 招财（财道觉醒，批3）：每波开始「斩妖功德+60%」持续到本波首次挨打（挨打落账在 _hurtPlayer；走位直接有经济价值；2026-12-11 拍板：慢侧超带剂量不足 50→60）
      r._caiHitWave = 0;
      this.float('招财 - 斩妖功德+60%', '#ffe66d', this.px, this.py - 44, 11);
    }
    if (this.waveMode && r.wave === 1) {              // 新手第一课：第1波定格弹窗讲生死规则（2026-11-25 赵姐盲测：被碰死一脸懵；用户令定格；2026-12-07 每存档只教一遍，教过的回头客照常亮「第 1 波」横幅）
      const lifeTip = Talents.maxHp(r) <= 1 ? '被妖物碰到也会阵亡 - 你只有一条命'   // 一条命的档（平民）
                                            : '被妖物碰到就会掉一条命 - 掉光就出局'; // 心=命统一叫法（2026-11-27 用户令全库扫心）
      if (!Save.tipSeen(lifeTip)) {
        this._tipQueue = this._tipQueue || [];
        this._tipQueue.unshift(lifeTip);
        return;
      }
    }
    if (!this.banner) this.banner = { text: stg && stg.note ? `第 ${r.wave} 波 - ${stg.note}` : `第 ${r.wave} 波`, t: 2.2 };   // 刚跨关亮了关名横幅时，不让「第 X 波」当场顶掉
  }

  // 护盾节奏（2026-12-04 用户拍「装备盾层数掉了无法恢复跟耐久一样」）：不再清盾重灌——
  // 装备耐久池（_eqShieldLeft）掉了就没了，每波只补天赋/命格侧回盾（铁壁/妖骨等，12-01 当波资源对天赋侧不变）；
  // 盾顶=maxHp/2 照旧封顶；妖咒·重伤=护盾禁用（当波连天赋盾也不回，现有盾还能挡）
  _waveShieldGain(r) {
    const cap = Talents.shieldCap(r);
    let regen = Talents.waveShield(r);
    if ((Equip.stats(r).yaoRecv || 0) > 0) regen = 0;   // 重伤：护盾禁用（卡面写明，这里兜底）
    if (Events.has(r, 'gudu') && r.hp > Talents.maxHp(r) * 0.7) regen = 0;   // 搏命禁用兑现（批1-2）：「寿命高于70%护盾禁用」（events.js:31 卡面在案全库无消费，挂波回盾处）
    const before = r.shield || 0;
    r.shield = Math.min(cap, before + regen);
    if (r.shield > before) this.float(`护盾 +${r.shield - before}层`, '#6ab4f0', this.px, this.py - 64, 12);
  }

  // 冲撞妖：瞄线0.6s（可读预警）→ 直线猛冲（碰到=1心）→ 硬直0.9s（惩罚窗口）
  _updateCharger(m, dt, d) {
    if (m._chPh === 'aim') {
      m._chT -= dt;
      if (m._chT <= 0) {
        const dx = this.px - m.x, dy = this.py - m.y, l = Math.hypot(dx, dy) || 1;
        m._chDir = { x: dx / l, y: dy / l };
        m._chPh = 'dash'; m._chT = 0.32 * (m.fxBoost || 1); m._chHit = false;   // 变种冲得更远
      }
      return;
    }
    if (m._chPh === 'dash') {
      m._chT -= dt;
      const R = CONFIG.ROOM, sp = m.speed * 4.2 * dt;
      m.x = U.clamp(m.x + m._chDir.x * sp, 14, R.COLS * R.TILE - 14);
      m.y = U.clamp(m.y + m._chDir.y * sp, this.mapY + 14, this.mapY + this.MH - 8);
      if (!m._chHit && U.dist(m.x, m.y, this.px, this.py) < 26) { m._chHit = true; this._hurtPlayer(m.atk, m); }
      if (m._chT <= 0) { m._chPh = 'rest'; m._chT = 0.9; }
      return;
    }
    if (m._chPh === 'rest') {
      m._chT -= dt;
      if (m._chT <= 0) m._chPh = null;
      return;
    }
    if (d < 170) { m._chPh = 'aim'; m._chT = 0.6; }   // 视野内：先瞄你一眼（预瞄线就是躲点提示）
  }

  _updateBomb(m, dt, d) {
    if (m.bombFuse != null) {
      m.bombFuse -= dt;
      if (m.bombFuse <= 0) {
        this._fireFx(m.x, m.y, 84, 20);
        this._ringFx(m.x, m.y, '#fff2c8', 100, 0.3);    // 白色冲击波（用户令：自爆要炸得显眼）
        this._ringFx(m.x, m.y, '#ff6b40', 160, 0.45);   // 橙色外环扩散
        this.shake = 8; this._hitstop(0.05);
        Sfx.play('summon');
        if (d < 74 * (m.fxBoost || 1)) this._hurtPlayer(Math.round(m.atk * 1.5), m);   // 变种爆圈更大
        if (this._ended()) return;                                                     // 炸死玩家触发结算/氪佬换房：旧房立刻停手，不再把击杀记进复活后的新局
        this._killMob(m);
      }
      return;
    }
    if (d < 55) { m.bombFuse = 0.7; this.float('自爆预警！', '#ff6b81', m.x, m.y - 40, 12); return; }
    this._moveToward(m, dt);
  }

  // 唤妖师：读条1秒唤小妖（紫圈预警），保持中距离
  _updateSummoner(m, dt, d) {
    if (m.sumW != null && m.sumW > 0) {
      m.sumW -= dt;
      if (m.sumW <= 0) {
        m.sumW = null; m.sumT = 6;
        if (this.mobs.length < CONFIG.layerCfg(this.cfg.layer).spawnCap) {
          const s = this._mobStats('green', this.cfg.layer, { skin: m.skin });   // 唤妖帮手继承本皮（燕妖勾同伙，带名带档）
          s.x = m.x + U.randInt(-30, 30); s.y = m.y + U.randInt(-20, 30);
          s.home = { x: s.x, y: s.y }; s.scale *= 0.9; s.aggroed = true;
          this.mobs.push(s);
          this._ringFx(s.x, s.y - 12, '#8e44ad', 34, 0.4);
          this.float('唤出小妖！', '#c8a2ff', s.x, s.y - 40, 11);
          Sfx.play('summon');
        }
      }
      return;                                           // 读条时不动
    }
    m.sumT = (m.sumT == null ? 3.5 : m.sumT) - dt;
    if (m.sumT <= 0 && this.mobs.length < CONFIG.layerCfg(this.cfg.layer).spawnCap) { m.sumW = 1.0 / (m.fxBoost || 1); return; }   // 变种读条更快
    if (d > 150) this._moveToward(m, dt);
    else if (d < 100) this._moveToward(m, dt, -1);
  }

  // 盾卫：每3秒给130px内同伴上妖盾（减伤50%），自己常规近战
  _updateShielder(m, dt, d) {
    m.auraT = (m.auraT == null ? 2 : m.auraT) - dt;
    if (m.auraT <= 0) {
      m.auraT = 3;
      let best = null, bd = 130;
      for (const t of this.mobs) {
        if (t === m || t.hp <= 0 || t.shieldT > 0) continue;
        const dd = U.dist(t.x, t.y, m.x, m.y);
        if (dd < bd) { bd = dd; best = t; }
      }
      if (best) {
        best.shieldT = 2.5 * (m.fxBoost || 1);   // 变种妖盾更厚
        this.float('妖盾！', '#e6f0ff', best.x, best.y - 36, 11);
        this._ringFx(best.x, best.y - 12, '#e6f0ff', 30, 0.35);
      }
    }
    if (d > m.range + 2) this._moveToward(m, dt);
    else this._meleeStep(m, dt, d);
  }

  _updateInfect(m, dt, d) {                           // 感染妖：周期同化最近的可感染怪（每房上限3；精英/妖王/同类不同化）
    m.infT = (m.infT == null ? 2.5 : m.infT) - dt;
    if (m.infT <= 0) {
      m.infT = 4.5;
      if ((this._infectedN || 0) < 3) {
        let best = null, bd = 130;
        for (const x of this.mobs) {
          if (x === m || x.hp <= 0 || x._infected) continue;
          if (x.boss || x.miniboss || x.elite || x.behavior) continue;
          const dd = U.dist(x.x, x.y, m.x, m.y);
          if (dd < bd) { bd = dd; best = x; }
        }
        if (best) {
          this._infectedN++;
          best._infected = true; best._noDeaggro = true; best.aggroed = true;
          best.behavior = null; best.variant = 'infect'; best.skin = m.skin;   // 换皮换名：头顶红名感染妖（名走DEBUT_NAMES）
          this._ringFx(best.x, best.y - 12, '#c05ae0', 30, 0.4);
          this.float('被同化了！', '#c05ae0', best.x, best.y - 40, 11);
          Sfx.play('summon');
        }
      }
    }
    if (d > m.range + 2) this._moveToward(m, dt);
    else this._meleeStep(m, dt, d);
  }

  _tickPuddles(dt) {                                  // 腐烂妖尸沼：4秒，踩=2心/0.5s（2026-12-04 用户拍「都算」=特殊怪伤翻倍，一跳2条；关6毒沼地形机关照旧1条，在 hazards 循环不走这）
    for (let i = this._rotPuddles.length - 1; i >= 0; i--) {
      if (this._ended()) return;
      const h = this._rotPuddles[i];
      h.t -= dt;
      h._tick = (h._tick || 0) - dt;
      if (h._tick <= 0) { h._tick = 0.5; if (U.dist(this.px, this.py, h.x, h.y) <= h.r) this._hurtPlayer(1, null, 2); }
      if (h.t <= 0) this._rotPuddles.splice(i, 1);
    }
  }

  _tickHook(dt) {                                     // 勾魂规则：勾魂妖在场时原地不动1.5秒=2心（2026-12-04 用户拍「都算」；被控计时暂停防必死连环；挪步重置）
    const src = this.mobs.find(m => m.behavior === 'hook' && m.hp > 0 && m.aggroed);
    if (!src) { this._hookT = 0; this._hookBX = null; return; }
    if (this.frozen > 0 || this.holdT > 0) { this._hookBX = this.px; this._hookBY = this.py; return; }
    if (this._hookBX == null) { this._hookBX = this.px; this._hookBY = this.py; }
    if (U.dist(this.px, this.py, this._hookBX, this._hookBY) > 8) {
      this._hookBX = this.px; this._hookBY = this.py; this._hookT = 0;
    } else {
      this._hookT += dt;
      if (this._hookT >= 1.5) {
        this._hookT = 0; this._hookBX = this.px; this._hookBY = this.py;
        this.float('勾魂 - 原地不动，丢了2条命', '#c8a2ff', this.px, this.py - 50, 12);
        this._hurtPlayer(1, null, 2);
      }
    }
  }

  _applyHex() {                                       // 诅咒妖惩罚：随机一条限时诅咒8秒（走装备妖咒同名词缀通道，stats()单点汇入）
    const hx = HEX_POOL[U.randInt(0, HEX_POOL.length - 1)];
    Rogue.run._hex = { key: hx.key, val: hx.val, until: performance.now() + 8000 };
    this.float('中了诅咒 - ' + hx.txt, '#c05ae0', this.px, this.py - 50, 12);
    this._ringFx(this.px, this.py - 12, '#c05ae0', 40, 0.45);
    Sfx.play('summon');
  }

  // 妖王状态机：三套路（弹幕环/蓄力冲锋/召唤阵）+ 50%血线二阶段狂暴
  _updateBoss(m, dt, d) {
    const B = CONFIG.ROGUE.BOSS;
    if (m.bossPhase === 1 && m.hp <= m.maxHp * 0.5) {   // 二阶段：狂暴
      m.bossPhase = 2; m.speed *= 1.3; m.atkInt *= 0.75;
      this.shake = 8; this._hitstop(0.12);
      this._ringFx(m.x, m.y - 14, '#ff6b81', 110, 0.5);
      this.float('妖王狂暴！', '#ff6b81', m.x, m.y - 60, 16);
      Sfx.play('summon');
    }
    const stage = Math.floor((1 - m.hp / m.maxHp) / B.summonHpPct + 0.0001);
    if (stage > (m.summonStage || 0)) { m.summonStage = stage; this._summonBossAdds(m); }   // 血段召唤（保留）
    if (m.charge) {                                     // 冲锋执行：高速突进，撞人结算
      m.charge.t -= dt;
      m.x = U.clamp(m.x + m.charge.ax * B.chargeSpeed * dt, 14, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 14);
      m.y = U.clamp(m.y + m.charge.ay * B.chargeSpeed * dt, this.mapY + 14, this.mapY + this.MH - 10);
      if (!m.charge.hit && d < 40) {
        this._hurtPlayer(Math.round(m.atk * 1.3), m);
        m.charge.hit = true; this.shake = 7;
      }
      if (m.charge.t <= 0) m.charge = null;
      return;
    }
    if (m.pat) {                                        // 前摇：锁向/倒数，读招窗口
      if (m.pat.type === 'charge' && m.pat.t > 0) {
        const a = Math.atan2(this.py - m.y, this.px - m.x);
        m.pat.ax = Math.cos(a); m.pat.ay = Math.sin(a);
      }
      m.pat.t -= dt;
      if (m.pat.t <= 0) {
        this._bossPattern(m);
        m.pat = null;
        m.patCd = m.bossPhase === 2 ? B.patCd2 : B.patCd1;
      }
      return;
    }
    m.patCd = (m.patCd == null ? B.patCd1 : m.patCd) - dt;
    if (m.patCd <= 0) {                                 // 套路调度
      const roll = Math.random(), p2 = m.bossPhase === 2;
      if (roll < 0.4) m.pat = { type: 'ring', t: B.windupRing };
      else if (roll < 0.72) m.pat = { type: 'charge', t: B.windupCharge, ax: 0, ay: 1 };
      else if (p2) m.pat = { type: 'summon', t: B.windupSummon };
      else m.patCd = 1.2;                               // 一阶段无召唤套路：稍后再掷
      return;
    }
    if (d > m.range + 2) this._moveToward(m, dt);       // 间歇追击
    else this._meleeStep(m, dt, d);
  }

  // 妖王套路释放（前摇结束时）
  _bossPattern(m) {
    const B = CONFIG.ROGUE.BOSS, p2 = m.bossPhase === 2;
    if (m.pat.type === 'ring') {                        // 弹幕环
      const n = p2 ? B.ringBullets2 : B.ringBullets, off = Math.random() * Math.PI * 2;
      for (let i = 0; i < n; i++) {
        const a = off + i * Math.PI * 2 / n;
        this.bullets.push({ x: m.x, y: m.y - 10, vx: Math.cos(a) * B.bulletSpeed, vy: Math.sin(a) * B.bulletSpeed, atk: Math.round(m.atk * 0.6), src: m });   // src=妖王：弹幕环按特殊怪2条命算（2026-12-04 用户拍「都算」）
      }
      this._ringFx(m.x, m.y - 12, '#ff6b81', 60, 0.3);
      this.shake = 4;
      Sfx.play('summon');
    } else if (m.pat.type === 'charge') {               // 蓄力冲锋
      m.charge = { t: B.chargeTime, ax: m.pat.ax, ay: m.pat.ay, hit: false };
      Sfx.play('skill');
    } else {                                            // 召唤阵
      this._ringFx(m.x, m.y - 14, '#8e44ad', 70, 0.5);
      this._summonBossAdds(m);
    }
  }

  _updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      if (this._ended()) return;
      const b = this.bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (!this.inMap(b.x, b.y)) { this.bullets.splice(i, 1); continue; }
      if (U.dist(b.x, b.y, this.px, this.py) < 14) {
        this.bullets.splice(i, 1);
        this._hurtPlayer(b.atk, b.src);               // 带射手判定：水鱼/妖王弹=特殊伤2条命（2026-12-04 用户拍「都算」）
      }
    }
  }

  _ccFree() {                                         // 清心符免控窗：1.5秒内词缀CC/冰冻咬全部无效
    const rc = Rogue.run;
    return !!rc && (rc._ccFreeUntil || 0) > performance.now() / 1000;
  }

  _isSpecialSrc(m) {                                  // 特殊怪伤害源判定（2026-12-04 用户拍「特殊怪扣2条命」+同日「都算」）：红名11家(behavior) + 妖王 + 水鱼精(吐弹远程，config自注红名特殊怪) + 被感染妖同化的换皮体(behavior被清只剩variant=infect) —— 全按2条命算；普通怪(绿/红/金/唤妖帮手)碰撞照旧1条；陨石/毒沼地形机关不在内
    return !!m && (m.boss || m.behavior || m.variant === 'purple' || m.variant === 'infect');
  }

  _hurtPlayer(atk, src, forceHearts) {
    if (this.invuln > 0 || this._ended()) return;
    const rH = Rogue.run;
    if (rH._awakened && rH._awakened.cai && rH._caiHitWave !== rH.wave) rH._caiHitWave = rH.wave;   // 招财（批3）：本波首次挨打即断「斩妖功德+60%」buff（走位直接有经济价值）
    this.invuln = 0.7 * (Origins.has(Rogue.run, 'yingming') ? 1.7 : Origins.has(Rogue.run, 'ximing') ? 0.5 : 1);   // 硬命容错 / 惜命破绽大
    this.playerFlash = 1;
    this.shake = 5;
    this.hurtFx = 0.8;
    if (src && src.x != null && src.y != null) this._hitDir = { a: Math.atan2(src.y - this.py, src.x - this.px), t: 1 };   // 受击方向指示：记下凶手在哪边，主角四周朝那边亮一道红弧（2026-12-19 阿澈第1轮「两次死都不知道被谁从哪个方向碰」）；地形机关没有凶手=不出弧
    this._hitstop(0.02);
    Sfx.play('hurt');
    const shBefore = rH.shield || 0;                  // 盾破检测基线（以盾为刃「盾破瞬间爆一圈」用）
    const nHeart = (forceHearts || (this._isSpecialSrc(src) ? 2 : 1)) * (this.holdT > 0 ? 2 : 1);   // 特殊怪=2条命/普通怪=1条；尸沼/勾魂站桩走 forceHearts=2（「都算」）；石化期间再×2（用户令：石化后死亡失去生命数量×2）
    const died = Rogue.hurtPlayer(nHeart);
    const ab = Rogue._absorbed || 0;                  // 护身罡气本波实挡条数（盾不足时部分吸收：挡几掉几要如实报）
    if (ab > 0 && (Rogue.run._eqShieldLeft || 0) > 0) {
      Rogue.run._eqShieldLeft = Math.max(0, Rogue.run._eqShieldLeft - Math.min(Rogue.run._eqShieldLeft, ab));   // 装备耐久先耗（12-04 用户拍：掉了无法恢复跟耐久一样）
    }
    const kn = src ? ((src.boss || src.miniboss) && src.bossName ? src.bossName : (src.behavior && DEBUT_NAMES[src.behavior] || src.name)) : null;   // 凶手名跟头顶名走：行为怪报首见名（自爆妖），普通怪才报皮肤名（2026-12-10 修）
    this._lastKiller = kn;                            // 记下最近一口的凶手：死亡结算屏要报「碰死你的是谁」（2026-12-18 阿澈第1轮：掉命浮字带凶手名在，但一条命秒死时浮字和结算屏同帧被盖掉，两次死都不知道被谁碰）
    if (ab >= nHeart) {                               // 盾全挡：一滴不掉
      SkillFx.play('sig_shield', this, {});
      this.float(kn ? `${kn}打过来 - 盾挡${nHeart}条命` : `盾挡${nHeart}条命`, '#6ab4f0', this.px, this.py - 34);
      this.shake = 2;
    } else this.float(kn ? `-${nHeart - ab}条命 - ${kn}${ab > 0 ? ' - 盾挡' + ab + '条命' : ''}` : `-${nHeart - ab}条命${ab > 0 ? ' - 盾挡' + ab + '条命' : ''}`, '#ff6b81', this.px, this.py - 26);   // 凶手名上浮字（2026-12-03 老周第9轮「死亡瞬间看不出是谁碰死的」；地形机关无主照旧只报掉命；盾不够挡2条命的特殊怪一击=「-1条命 - 妖名 - 盾挡1条」）
    if (Rogue._tidieFired) {                          // 禁忌·替死发动浮字：静默免死玩家不知被救过（2026-12-11 试玩挂账，hp 2→6 没人解释）
      Rogue._tidieFired = false;
      this.float('替死 - 阳寿未尽，免死一次', '#ffd166', this.px, this.py - 52, 13);
      this._ringFx(this.px, this.py - 8, '#ffd166', 46, 0.6);
    }
    if (src && src.buff && Rogue.run.hp > 0 && !this._ccFree()) {   // 词缀CC：减速（石化词缀已退役归石化妖；金身/净符/抗性/不坏金身层层减免，免控窗内直接无效）
      const A = CONFIG.ROGUE.MOB_AFFIX[src.buff];
      const rc = Rogue.run;
      if (Talents.goldenStance(rc) && rc._gStanceWave !== rc.wave) {
        rc._gStanceWave = rc.wave;                    // 金身：每波第一次受控无效
        this.float('金身挡下', '#ffd166', this.px, this.py - 46, 12);
      } else {
        const cut = Talents.ccCutMult(rc);
        if (src.buff === 'chill') { const t = 1.6 * cut; if (t > 0.15 && this.slowT <= 0) { this.slowT = t; this.float('减速', A.color, this.px, this.py - 46, 12); } }
        if (Origins.has(rc, 'buhua')) {               // 不坏金身：中控回 1 灵力
          rc.shenli = Math.min(Rogue.shenliCap(rc), rc.shenli + 1);
          this.float('+1 灵力', '#7de89a', this.px, this.py - 60, 11);
        }
        if (Origins.has(rc, 'sangdan') && src.hp > 0 && !src.frozen) this._freeze(src, 1);   // 丧胆：控人者自定身1秒
      }
      if (src.buff === 'furious') {                   // 高攻妖（1心制适配）：命中把你撞开一段
        const d = U.dist(src.x, src.y, this.px, this.py) || 1;
        this._tryMove((this.px - src.x) / d * 70, (this.py - src.y) / d * 70);
      }
    }
    const mhNow = Talents.maxHp(Rogue.run);           // 濒死警示：血线过三成喊一声，死要死得明白
    if (!died && Rogue.run.hp > 0 && Rogue.run.hp / mhNow < 0.3 && !this._lowHpWarned) {
      this._lowHpWarned = true;
      this.float('寿命快没了！', '#ff6b81', this.px, this.py - 58, 14);
      Sfx.play('hurt');
    }
    if (!died && !(Rogue._absorbed > 0) && src && src.hp > 0 && Origins.has(Rogue.run, 'yiya')) {   // 以牙还牙：挨打反震一圈，只杀小妖（精英免伤=代价b，用户拍 2026-11-27）
      const dmg = Math.max(1, Math.round(Talents.atk(Rogue.run) * 3));
      let hits = 0;
      for (const m of [...this.mobs]) {
        if (m.elite || m.boss) continue;
        if (U.dist(m.x, m.y, this.px, this.py) > 120) continue;
        m.hp -= dmg; hits++;
        this._spark(m.x, m.y - 12, '#ff6b81', 6, 40);
        if (m.hp <= 0) this._killMob(m);
      }
      if (hits) {
        this._ringFx(this.px, this.py - 10, '#ff6b81', 120, 0.35);
        this.float('以牙还牙 - 反震杀一片', '#ff6b81', this.px, this.py - 72, 13);
      }
    }
    {   // 赌梗血线梗：半血=技术性调整（网贷换贷夫对账）/ 濒死=未识别到人脸（各局一次）
      const rr = Rogue.run;
      if (!died && rr.hp > 0) {
        const pct = rr.hp / mhNow;
        if (pct < 0.5 && !rr._halfMeme) {
          rr._halfMeme = true;
          this.float('不要慌，是技术性调整', '#ff9f6b', 180, 300, 12);   // 半血梗：全档通用（卡奴已退役）
        }
        if (pct < 0.25 && !rr._faceMeme) { rr._faceMeme = true; this.float(`剩${rr.hp}条命 - 未识别到人脸`, '#ff6b81', 180, 320, 14); }   // 梗留着，前面带上明话：还剩几条命、红字、放大（2026-12-05 用户令「其他直接修」；老周第10轮「它扫我脸干啥，哈哈。笑着笑着就剩两条命了」=笑了但没收到警示；原紫色 12px 光一句梗）
      }
    }
    {   // 以盾为刃（盾道觉醒，批3）：盾破瞬间 90px 爆 1×攻——盾从摆着的数字变一记还手（盾=波间资源，破盾也要响）
      const rD = Rogue.run;
      if (!died && rD._awakened && rD._awakened.dun && shBefore > 0 && (rD.shield || 0) <= 0) {
        this._fireFx(this.px, this.py, 90);
        this._ringFx(this.px, this.py - 10, '#7de89a', 110, 0.4);
        this.float('盾破 - 爆发！', '#7de89a', this.px, this.py - 60, 13);
        for (const t of [...this.mobs]) {
          if (t.hp > 0 && U.dist(t.x, t.y, this.px, this.py) <= 90)
            this._dealDamage(t, Math.round(Talents.atk(rD)), '盾破');
        }
      }
    }
    let thorn = Talents.thorn(Rogue.run);              // 荆棘：反伤攻击者
    if (thorn > 0 && !died && src && src.hp > 0) {
      const rT = Rogue.run;
      if (Events.has(rT, 'jiali')) {                   // 借力打力实装（批1-1）：卡面原话兑现「反伤×3并减速攻击者」（events.js:18 死件复活）——减速复用 chill 字段（妖速消费在 _updateMobs cf 现成），1 秒；×3 直乘不入暴击/点燃链=保持文案语义（×3 归甲批1，以盾为刃觉醒不重复送，2.4 裁决）
        thorn *= 3;
        src.chill = { t: 1, mult: 0.6 };
      }
      if (rT._awakened && rT._awakened.dun) {          // 以盾为刃（批3）：反伤改走伤害结算链（可暴击/点燃——审读§2 修正后真实增量只剩这两面；反伤致死本就显式走 _killMob）
        const critC = (rT.branch1 === 'fu' && rT.branch2 === 'tianshi' ? 0.15 : 0) + (src.frozen ? 0.3 : 0);   // 暴击率口径同普攻（雷符常驻+冻住+30%）
        this._dealDamage(src, this._rollCrit(thorn, critC, src), '荆棘');
        if (!rT.branch2 && Talents.count(rT, 31) + Talents.count(rT, 32) + Talents.count(rT, 34) + Talents.count(rT, 35) > 0 && src.hp > 0) this._ignite(src, 1);   // 结算链点燃：普攻点燃门槛族照认（转职前四件任一）
      } else {
        src.hp -= thorn; src.flash = 1;
        this.float(`荆棘 -${thorn}`, '#7de89a', src.x, src.y - 26);
        if (src.hp <= 0) this._killMob(src);
      }
    }
    if (died && Events.count(Rogue.run, 'hufu') > 0) {
      // 护身符：免死并回复 30% 气血（堆叠制：有符就挡，挡一次碎一颗）
      Events.take(Rogue.run, 'hufu');
      Rogue.run.hp = Math.round(Talents.maxHp(Rogue.run) * 0.3);
      Sfx.play('chest');
      SkillFx.play('sig_hufu', this, {});             // 护身符碎裂视觉签名
      this.float('护身符碎裂！免死 - 回30%寿命', '#ffe66d', this.px, this.py - 48, 13);
      return;
    }
    if (died && (Rogue.run._guardCharm || 0) > 0 && Rogue.run.mode !== 'whale') {   // 保命符（2026-12-10 黑市批）：致命伤免死，只服务散修/邪修——仙二代不烧：原地复活免费回满比符的剩1条命好得多，先烧符=白烧500功德；勾【不入轮回】的仙二代也被誓言封印（誓言是契约），正好一道闸管两头。行囊护身符先碎（上一段），碎了还死才轮到它
      Rogue.run._guardCharm--;
      Rogue.run.hp = 1;
      Sfx.play('chest');
      this.float('保命符挡下致命一击', '#ffe66d', this.px, this.py - 48, 13);   // 浮字词待拍（12-10 词单已递）
      return;
    }
    if (died) { Sfx.play('lose'); this.state = 'dead'; Main.onRunDeath(); }
  }

  // ---- 天打雷劈（2026-12-15 用户拍）：落点结算。粗雷专用件 _thunderBolt（用户拍「雷太细形状也不像」重画），不再借火光——橙色火球不像雷。 ----
  _thunderStrike(h) {
    this._thunderBolt(h.x, h.y);
    this._spark(h.x, h.y - 14, '#e8d9ff', 14, 80);    // 落点白紫火星
    this._ringFx(h.x, h.y, '#c8a2ff', h.r * 2.4, 0.4);
    if (U.dist(this.px, this.py, h.x, h.y) <= h.r + 10) this._hurtPlayer(1, { name: '遭雷劈了' });   // 地形口径1条（_isSpecialSrc 不认无名对象=普通怪1条），浮字跟凶手名系统走
    for (const m of this.mobs.slice()) {
      if (m.dead || m.hp <= 0) continue;
      if (U.dist(m.x, m.y, h.x, h.y) > h.r + 14) continue;
      const special = m.boss || m.miniboss || m.elite || m.behavior || m.variant === 'purple' || m.variant === 'infect';   // 特殊类口径同 _isSpecialSrc（红名behavior/妖王/水鱼/感染体）+精英/守关
      if (m._thunderKill) m._thunderKill = false;     // 上口雷的标记用完就撤：这口吃不吃账重新判
      if (!special) {                                 // 普通小妖（绿红金）：当场毙命——算配额不算斩妖
        this._skulls.push({ x: m.x, y: m.y, scale: m.scale, crown: m.boss, t: CONFIG.THUNDER_SKULL_T, dead: true });   // 黑白骨架：出场后闪两三下再散
        m._thunderKill = true;
        this._killMob(m);
      } else {
        if ((m._thdHits || 0) >= CONFIG.THUNDER_BITE_CAP) continue;   // 波内3口帽：只过电不掉血不闪骨架=画面诚实（雷海磨不死王，最后一刀留玩家）
        m._thdHits = (m._thdHits || 0) + 1;
        m.hp -= Math.max(1, Math.round(m.maxHp * CONFIG.THUNDER_PCT));   // 直扣不走 _dealDamage：雷不吃玩家的攻击词条（破军/虚弱符/蚀毒/凛冬都不认雷=不算你斩的）
        m.flash = 1;
        if (m.hp <= 0) {                              // 被雷磨死的：同样算配额不算斩妖（妖王除外=过关流程照走，遗宝照掉）
          this._skulls.push({ x: m.x, y: m.y, scale: m.scale, crown: m.boss, t: CONFIG.THUNDER_SKULL_T, dead: true });
          m._thunderKill = true;
          this._killMob(m);
        } else m._skullT = CONFIG.THUNDER_SKULL_T;    // 吃雷没死：本体↔骨架闪完弹回
      }
    }
  }

  _killMobByThunder(m) {                              // 天雷收账：算配额不算斩妖——不走 gainKill（功德/经验/灵力/连杀免息/血晶/妖口夺食全不结=天道收走）；分裂/腐烂/诅咒不触发（必杀清屏同款）
    m.dead = true;                                    // 进门先落殡：同 _killMob 口径，防连锁碰尸
    this.mobs = this.mobs.filter(t => t !== m);
    if (this.quota) this.roomKills++;                 // 讨伐配额：天雷杀的也开门
    this.mobsLeft = this.mobs.length;
    if (!this._thdTidaoShown) { this._thdTidaoShown = true; this.float('替天行道', '#c8a2ff', m.x, m.y - 44, 12); }   // 每波首只飘一次（不糊屏）
  }

  _hudieFam(m) {                                      // 同名家族=皮底名（2026-12-17 二修：账本类≠玩家眼里的「同类」——唤妖师帮手账上是 green 却穿燕妖皮、感染同化体账上是 infect，按 variant 连锁就「杀了没反应」）：_d 变种皮去尾算同家，无皮怪=池类本身
    return String(m.skin || m.variant).replace(/_d$/, '');
  }
  _hudieTrigger(m, r) {                               // 蝴蝶效应触发判定（2026-12-16 用户亲出「杀一只，同类全灭」；2026-12-17 用户改口径「在场的所有同名怪全灭，不影响再次刷新出该类怪物」=绝迹/硬保底/刷怪过滤全部退役，纯场上结算）：同形家族连锁
    if (m.boss || m.miniboss) {                       // 圈外只留妖王/守关妖（终关必须真打+守关房结算拴在它身上）；精英照触发照被扫（卡面「同类全灭」没写除外）；杀妖王守关时浮字教一次
      if (!r._hudieKingTaught) { r._hudieKingTaught = true; this.float('蝴蝶效应 - 妖王守关不吃', '#9fd8ff', m.x, m.y - 44, 12); }
      return;
    }
    const fam = this._hudieFam(m);
    if (this._hudieWaveSeen !== r.wave) { this._hudieWaveSeen = r.wave; this._hudieShown = false; }   // 新一波：浮字重上膛
    if (!this._hudieShown) { this._hudieShown = true; this.float('蝴蝶效应', '#9fd8ff', m.x, m.y - 44, 12); }   // 每波首只飘一次，触发点上移到这（12-17 修「空连锁无声」：扫不到同类也要有字有蝶）
    if (!r._hudieTaught) { r._hudieTaught = true; this.float('蝴蝶效应 - 斩一只，同类全灭', '#9fd8ff', this.px, this.py - 60, 12); }   // 每局第一次触发教一次（一行一条一个信息）
    let i = 0;
    for (const t of this.mobs) {                      // 场上同名家族逐只上蝴蝶（错峰起飞，落到即碎）；尸点飞出=因果链看得见（2026-12-16 用户拍回 B）；看皮算一家=帮手/同化体/精英/变种皮全在锅里（12-17 二修）
      if (t === m || t.dead || t.boss || t.miniboss) continue;
      if (this._hudieFam(t) !== fam) continue;
      this._hudieFx.push({ x0: m.x, y0: m.y - 20, x1: t.x, y1: t.y - 20, t: -i * CONFIG.BUTTERFLY_GAP, dur: CONFIG.BUTTERFLY_FLIGHT, target: t });
      if (++i >= 8) break;                            // 同屏上限5，8是保险带
    }
    if (!i) this._hudieFx.push({ x0: m.x, y0: m.y - 20, x1: m.x - 34, y1: m.y - 92, t: 0, dur: CONFIG.BUTTERFLY_FLIGHT, target: null });   // 空连锁：没有同类在场也要有一只独舞的蝶从尸点飘起（12-17 修「杀了变种土条子没触发」读感=场上唯一那只时链条无目标，无声=像没触发）
  }

  _killMobByButterfly(m) {                            // 蝴蝶连锁收账：算2只配额不算斩妖——不走 gainKill（功德/经验/灵力/连杀/血晶/妖口夺食全不结）；分裂/腐烂/自爆/诅咒不触发（天雷收账同款口径）
    if (!m || m.dead) return;                         // 空连锁的独舞蝶 target=null：落到半空自然散，无账可结
    m.dead = true;                                    // 进门先落殡：同 _killMob 口径
    this.mobs = this.mobs.filter(t => t !== m);
    if (this.quota) this.roomKills += CONFIG.BUTTERFLY_QUOTA;   // 讨伐数X2统计（用户拍「讨伐数X2统计」）
    this.mobsLeft = this.mobs.length;
    this._spark(m.x, m.y - 14, '#8cc7ff', 16, 75);
    this._ringFx(m.x, m.y - 14, '#8cc7ff', 34, 0.4);    // 落地幽蓝环：连锁死看得见（夜光蓝家族，参照图同色）
    Sfx.play('die');
  }

  _thunderBolt(x, y) {                                // 天打雷劈专用粗雷（2026-12-15 用户给真实闪电参照图重画）：锥形通道上粗下细+高频锯齿+多分叉错峰放电+紫晕白心——不是一根折线
    const top = this.mapY - 30;
    const main = [[x + U.randInt(-30, 30), top]];     // 主通道：14段左右交替锯齿，越靠落点越收拢
    const n = 14;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const nx = i === n ? x : main[i - 1][0] + (i % 2 ? 1 : -1) * U.randInt(7, 22) * (1 - t * 0.45);
      const ny = top + (y - top) * t;
      main.push([nx, ny]);
    }
    const branches = [];                              // 分叉：自身也是小锯齿，错峰出现=放电噼啪感
    for (let i = 3; i < n - 1; i++) {
      if (Math.random() < 0.35) continue;
      const [jx, jy] = main[i];
      const dir = Math.random() < 0.5 ? -1 : 1;
      let px = jx, py = jy;
      const segs = [];
      const steps = 3 + U.randInt(0, 3);
      for (let k = 0; k < steps; k++) {
        const nx = px + dir * U.randInt(5, 16) + U.randInt(-4, 4);
        const ny = py + U.randInt(7, 19);
        segs.push([px, py, nx, ny]);
        px = nx; py = ny;
      }
      branches.push({ segs, delay: Math.random() * 0.1 });
    }
    this._bolts.push({ main, branches, x, y, t: 0, dur: 0.36 });
    this.shake = Math.max(this.shake, 6);
  }

  _skullPhaseOn(e) {                                  // 骨架闪烁节拍：亮80/灭60/亮100/灭60/亮80ms≈0.4s（用户实测看不清，加长闪烁）
    return e < 0.08 || (e >= 0.14 && e < 0.24) || e >= 0.30;
  }

  _drawSkullDoudou(ctx, x, y, scale, crown, elapsed) {   // 黑白骨架豆丁：白骨+黑描黑眼窝，粗线条像素风（程序画，零新素材；实机不行再走AI管线出一枚骨架图兜底）
    const u = scale * 1.15, jx = Math.sin(elapsed * 90) * 1.5 * scale;   // 闪烁期±1.5px抽搐抖动；骨架放大一号（用户实测看不清）
    const BONE = '#f4f4f8', INK = '#141420';
    ctx.save();
    ctx.translate(x + jx, y);
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2.2, 2.2 * u); ctx.fillStyle = BONE;
    const bone = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1 * u, y1 * u); ctx.lineTo(x2 * u, y2 * u); ctx.stroke(); };
    bone(-3, -14, -5, -1); bone(3, -14, 5, -1);       // 腿
    ctx.beginPath(); ctx.ellipse(0, -15 * u, 5 * u, 2.6 * u, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();   // 骨盆
    bone(0, -17, 0, -30);                             // 脊柱
    bone(-6, -19, 6, -19); bone(-7, -22.5, 7, -22.5); bone(-6, -26, 6, -26);   // 肋骨三横
    bone(-8, -29, 8, -29);                            // 锁骨
    bone(-8, -29, -11, -20); bone(8, -29, 11, -20);   // 两臂
    ctx.beginPath(); ctx.arc(0, -37 * u, 6.5 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();   // 头骨
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-2.6 * u, -37.5 * u, 1.8 * u, 0, Math.PI * 2); ctx.fill();        // 黑眼窝
    ctx.beginPath(); ctx.arc(2.6 * u, -37.5 * u, 1.8 * u, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK;
    bone(-3, -31, 3, -31);                            // 牙关
    if (crown) {                                      // 妖王的骨架也戴冠：王到死都是王
      ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#8a6a1c';
      ctx.beginPath();
      ctx.moveTo(-4 * u, -43 * u); ctx.lineTo(-2 * u, -46.5 * u); ctx.lineTo(0, -43.5 * u);
      ctx.lineTo(2 * u, -46.5 * u); ctx.lineTo(4 * u, -43 * u);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  _killMob(m, opts) {
    if (m.dead) return;                               // 幂等守卫：一只妖一生只结一次账（2026-12-11 根修「落雷砸尸体重计 gainKill」；重入直接哑火）
    if (m._thunderKill && !m.boss) { this._killMobByThunder(m); return; }   // 天雷收账：算配额不算斩妖（妖王除外=过关流程照走，遗宝照掉）
    m.dead = true;                                    // 进门先落殡：此后一切连锁爆炸/跳血都算碰尸（死亡碎裂粒子/浮字/音效照走本回合结算，演出不破）
    const r = Rogue.run;
    if (Origins.has(r, 'hudie')) this._hudieTrigger(m, r);   // 蝴蝶效应：进正常结算的刀都算「亲手斩」（雷劈在上门分岔已走掉，连锁死不进 _killMob）
    this._hitstop(m.boss ? 0.09 : 0.045);             // 顿帧：击杀定格
    {   // 连斩计数（纯表现，2026-12-19 打击感包）：走进击杀出口的都算，窗口从这一杀重新起算；雷劈/蝴蝶连锁在上一行已经分岔走掉=不算斩（同「算配额不算斩妖」口径）
      const SK = CONFIG.ROGUE.STREAK;
      this._streak = (this._streakT > 0 ? this._streak : 0) + 1;
      this._streakT = SK.window;
      this._streakPop = 1;
      if (SK.milestones.includes(this._streak)) this.float(`连斩 ×${this._streak}`, this._streakStyle(this._streak).c, this.px, this.py - 72, 17, { dur: 1.3 });
    }
    this.shake = Math.max(this.shake, m.boss ? 6 : 2);
    this.mobs = this.mobs.filter(t => t !== m);
    this._yaochao = (this._yaochao || 0) + 1;                       // 妖潮：房内连击计数
    if (Events.has(r, 'shezhao')) r._sheZhaoT = performance.now();  // 摄魂：击杀起爆发窗
    if (Events.has(r, 'xueji')) {                                   // 血祭：击杀回10
      const h = Math.min(Talents.maxHp(r) - r.hp, 10);
      if (h > 0) { r.hp += h; this.float(`血祭 +${h}`, '#ff6b81', this.px, this.py - 30, 11); }
    }
    if (r.branch2 === 'yanggui') {                                  // 养鬼人：幽灵随击杀成长（每12杀长一级，上限5级）
      r._ghostKills = (r._ghostKills || 0) + 1;
      const g = this.minions.find(n => n.kind === 'ghost');
      if (g) {
        const lv = Math.min(5, Math.floor(r._ghostKills / 12));
        if (lv > (g._lv || 0)) { this._applyGhostLv(g); this.float('幽灵长大！', '#9be8d8', g.x, g.y - 34, 13); }
      }
    }
    if (r.branch2 === 'jiangshi') {                                 // 僵尸道长：越打越多（每8杀+1只，上限5只）
      r._zsKills = (r._zsKills || 0) + 1;
      const zs = this.minions.filter(n => n.kind === 'zombie');
      if (r._zsKills % 8 === 0 && zs.length < 5) {
        const n = this._makeMinion('zombie', this._outMult(), (CONFIG.BRANCH.GUI_MINION[r.cls] || {}).jiangshi || '僵尸');
        this.minions.push(n);
        this.float('僵尸出笼 - 越打越多', '#8fd18f', n.x, n.y - 34, 12);
      }
    }
    if (m.buff && !m.elite && Origins.has(r, 'duoshi')) {           // 妖口夺食：带词缀的小妖必掉一颗奇石（精英不重复掉，用户拍 2026-11-27）
      if ((r.stoneHave || 0) + 1 >= (r.stoneNeed || 999)) {
        r.stoneHave = r.stoneNeed || 1;
        this.float('奇石集满 - 必杀技就绪！', '#ffe66d', this.px, this.py - 56, 14);
        this.banner = { text: '必杀技就绪 - 底栏点亮，想清哪波点哪波', t: 2.5 };
      } else {
        r.stoneHave = (r.stoneHave || 0) + 1;
        this.float(`妖口夺食 - 奇石 +1（${r.stoneHave}/${r.stoneNeed}）`, '#ffd166', this.px, this.py - 56, 13);
      }
      Sfx.play('levelup');
    }
    if (Origins.has(r, 'xuejingG')) {                 // 血晶（成长命格）：每杀X只护盾+1层，波开始统一清零（2026-11-30 用户拍；2026-12-01 盾改当波资源，记账并入 _waveShieldGain）
      r._xjKills = (r._xjKills || 0) + 1;
      const need = Origins.XJ_KILLS[Origins.gstage(r, 'xuejingG')];
      if (r._xjKills >= need) {
        r._xjKills = 0;
        const cap = Talents.shieldCap(r);
        if ((Equip.stats(r).yaoRecv || 0) === 0 && !(Events.has(r, 'gudu') && r.hp > Talents.maxHp(r) * 0.7) && (r.shield || 0) < cap) {   // 重伤禁盾+搏命禁用（批1-2：寿命>70%护盾禁用，与波回盾两处同判）+盾顶=寿命上限一半，口径照走
          r.shield = (r.shield || 0) + 1;
          this.float('血晶 - 护盾+1层', '#ff9f6b', this.px, this.py - 56, 11);
        }
      }
    }
    if (m.behavior === 'rot' && !(opts && opts.noSpawn))              // 腐烂妖：死了烂成一滩（灭杀清屏不留滩=分裂妖先例）
      this._rotPuddles.push({ x: m.x, y: m.y, r: 30 * (m.scale / 1.65), t: 4 });
    if (m.behavior === 'curse' && !(opts && opts.noSpawn))            // 诅咒妖：杀它中随机诅咒（灭杀清屏不触发=用户拍）
      this._applyHex();
    if (m._tiangu && !this.mobs.some(x => x._tiangu && x.hp > 0)) {   // 最后一只天狗倒下：护体告破（2026-12-09 用户拍「必须击杀所有天狗才能伤害到boss」）
      const boss = this.mobs.find(b => b.beauty && b.hp > 0);
      if (boss) {
        this._ringFx(boss.x, boss.y - 12, '#ffd166', 92, 0.55, '#fff3c4');
        this._spark(boss.x, boss.y - 16, '#ffd166', 14, 80);
        this.shake = 5;
        this.float('天狗护体已破！', '#ffd166', boss.x, boss.y - 54, 14);
        Sfx.play('levelup');
      }
    }
    if (m.boss) {
      this._spark(m.x, m.y - 16, '#c8a2ff', 14, 90);
      const text = Equip.gainOrMerit(r, r.layer, '妖王遗宝：');   // 妖王必掉装备（更强则自动换装）
      this.float(text, '#ffd166', this.px, this.py - 60, 12);
      this._bossLootText = text;                      // 过关面板上再报一遍：浮字会被紧跟着弹出的面板盖掉
      this.mobsLeft = 0;
      this._bossCleared();
      return;
    }
    const lv0 = r.lv;
    if (this.quota) this.roomKills++;                 // 讨伐配额：只认击杀数
    this._freeIntKill();                              // 连杀免息（批3钩子a）：lever 常驻全局判定，波初15秒内杀满15只当场冲销当波利息（账在 _debtInterest 落的 _freeInt）
    let slDrop = CONFIG.ROGUE.SHENLI_PER_KILL * (m.drop > 1 ? m.drop : 1);
    if (this._skillSlLeft != null) {                  // 单次技能击杀回灵上限（2026-12-09 用户拍：防怪海一发回满无限连放）
      slDrop = Math.min(slDrop, this._skillSlLeft);
      this._skillSlLeft -= slDrop;
    }
    const drop = { merit: CONFIG.ROGUE.MERIT_PER_KILL * m.drop, shenli: slDrop };
    if (Talents.count(r, 7)) drop.merit += Talents.count(r, 7);   // 连斩（借壳）：击杀功德+1
    Rogue.gainKill(drop);
    // 死亡碎裂粒子（按妖物主色）
    const col = { green: '#2ecc71', red: '#e74c3c', purple: '#9b59b6', gold: '#f1c40f' }[m.variant] || '#fff';
    this._spark(m.x, m.y - 14, col, 16, 80);
    this._ringFx(m.x, m.y - 14, '#fff3c4', Math.round(24 * (m.scale || 1.65)), 0.22, col);   // 击杀光环：妖倒下那一下炸一圈（原只有火星，暗底上不起眼——2026-12-19 打击感包）
    this._ringFx(m.x, m.y - 14, '#ffffff', Math.round(14 * (m.scale || 1.65)), 0.13);      // 里圈白闪：外圈单独一圈细线摆场实拍偏弱，叠一层更小更快的白圈才有「炸开」的分量
    Sfx.play('die', this._streak - 1);                // 连斩内逐杀升半音（最多升一个八度），断了从头数
    this.float(`+${drop.xp || CONFIG.ROGUE.XP_PER_KILL}经验`, '#a8e6cf', m.x, m.y - 34, 11);
    this.float(`+${drop.merit}功德`, '#ffd166', m.x + 8, m.y - 20, 11);
    if (drop.shenli > 0) this.float(`+${drop.shenli}灵力`, '#c8a2ff', m.x - 8, m.y - 46, 11);
    if (r.lv > lv0) {
      Sfx.play('levelup');
      this._ringFx(this.px, this.py - 10, '#ffe66d', 64, 0.45);
      this.float(`Lv.${r.lv} 升级！`, '#ffe66d', this.px, this.py - 52, 14);
    }
    this.mobsLeft = this.mobs.length;                // 含妖王：小怪清光而妖王存活不算清房
    if (r._awakened && r._awakened.bing && m.frozen) {   // 冰葬（冰道觉醒，批3）：冻结/定身中的妖被杀时碎裂——75px 溅 0.8×攻 + 命中者减速 60% 1.5s（补「冻死无下游」断件，-20% 强度换控场）
      this._fireFx(m.x, m.y, 75);
      this._ringFx(m.x, m.y - 10, '#6ab4f0', 90, 0.35);
      this.float('冰葬！', '#6ab4f0', m.x, m.y - 44, 12);
      for (const t of this.mobs.slice()) {
        if (!t.dead && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= 75) {
          this._dealDamage(t, Math.round(Talents.atk(r) * 0.8 * this._outMult()), '冰葬');
          if (t.hp > 0 && !t.chill) t.chill = { t: 1.5, mult: 0.4 };   // 减速60%（mult=移速倍率0.4），不刷新已有减速
        }
      }
    }
    if (m.behavior === 'split' && !m._splitMini && !(opts && opts.noSpawn)) {   // 分裂妖：死亡裂成两只小妖（不再分裂；灭杀技清屏不触发）
      for (let k = 0; k < 2; k++) {
        const s = this._mobStats('split', this.cfg.layer, { skin: m.skin });   // 裂出的小妖继承本皮（小蜂同款，带名带档）
        s.hp = Math.max(1, Math.round(m.maxHp * 0.3)); s.maxHp = s.hp;
        s.atk = Math.max(1, Math.round(m.atk * 0.7));
        s.scale *= 0.7; s._splitMini = true;
        s.x = m.x + (k ? 14 : -14); s.y = m.y + U.randInt(-10, 10);
        s.home = { x: s.x, y: s.y }; s.aggroed = true;
        this.mobs.push(s);
      }
      this.float('分裂！', '#ff9f6b', m.x, m.y - 40, 12);
      this.mobsLeft = this.mobs.length;
    }
  }

  // ---- 天降奇石·全屏灭杀技（2026-11-25 用户拍板）：集满3~4颗奇石手点引爆（2026-12-15 用户拍），立绘切屏+全场清杀+配额直接杀满，停一拍再进下一波 ----
  _castWipe() {
    const r = Rogue.run;
    if (this.modal || this.state !== 'fight' || this.bossWave) return;   // 终关妖王不吃这套；弹窗开着不响应
    if ((r.stoneHave || 0) < (r.stoneNeed || 999)) return;
    r.stoneHave = 0;
    r.stoneNeed = Origins.has(r, 'hongdou') ? 1 : U.randInt(CONFIG.ROGUE.STONE.min, CONFIG.ROGUE.STONE.max);   // 下一轮所需重掷（数量不定；红豆恒1，2026-12-15 用户拍「一颗奇石就能发动」）
    this._wipeCutT = 2.00;                            // 仙人立绘切屏（2026-12-10 用户令：仙人抚我顶，结发授长生；时长跟技能切屏一样=2.00s：0.16s 快进 + 1.52s 稳停 + 0.32s 淡出）
    Sfx.play('levelup');
    this._wipeWait = CONFIG.ROGUE.STONE.waitAfter;    // 清屏后等待，再刷下一波
    this.shake = 8; this._hitstop(0.12);
    for (const m of [...this.mobs]) this._killMob(m, { noSpawn: true });   // 全场清杀：功德/经验/图鉴照常结账，分裂不触发
    this.roomKills = Math.max(this.roomKills, this.quota);   // 配额视为杀满：本波直接完成
    this.mobs.length = 0; this.mobsLeft = 0;
    this.bullets.length = 0; this._rotPuddles.length = 0; this.hazards.length = 0;   // 一并清掉场上弹幕/尸沼/毒沼/预警圈与勾魂，防清屏等待期被残留伤害打死
    this._hookT = 0; this._hookBX = null;
    this.float('清 屏 ！', '#ffd166', 180, this.mapY + 150, 20);
    if (Origins.has(r, 'hongdou') && r.hp > 1) {      // 红豆代价：放必杀折寿1条（最后一条不收，照典当契「最后一条不收」先例；2026-12-15 用户拍）
      r.hp -= 1;
      this.float('-1条命 - 红豆', '#ff6b81', 180, this.mapY + 180, 13);
    }
  }

  _wipeArt(cls, suffix) {                             // 切屏立绘：优先二转/一转专属立绘 → 本模式对应切屏图(_atk/_land) → 正式横图 ultImgs → 像素立绘兜底
    const suf = suffix || '_atk';
    const rr = Rogue.run && Rogue.run.mode ? Rogue.run : null;
    const mk = rr && rr.mode;
    const b1 = rr && rr.branch1;
    const b2 = rr && rr.branch2;
    this._wipePh = this._wipePh || {};
    const ck = [cls, mk || '', b1 || '', b2 || '', suf].join('|');   // 缓存键带上转职态，同房转职立刻切新立绘
    if (this._wipePh[ck]) return this._wipePh[ck];
    const ma = Assets.modeArt || {};
    const branchArt = (b2 && (ma[(mk || 'normal') + '_' + b2] || ma['normal_' + b2]))
      || (b1 && (ma[(mk || 'normal') + '_' + b1] || ma['normal_' + b1]));
    const slot = branchArt || (mk && (ma[mk + suf] || ma[mk + '_atk']));
    const src = slot || Assets.ultImgs[cls] || Pixel.portraits[cls] || (Pixel.sprites && Pixel.sprites[cls]);
    if (!src) return null;
    const cv = document.createElement('canvas'); cv.width = 360; cv.height = 192;
    const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 360, 192);
    gr.addColorStop(0, '#151a2e'); gr.addColorStop(0.55, '#2a2418'); gr.addColorStop(1, '#0b0d16');
    g.fillStyle = gr; g.fillRect(0, 0, 360, 192);
    const band = g.createLinearGradient(0, 0, 360, 0);
    band.addColorStop(0, 'rgba(255,209,102,0.3)'); band.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = band; g.fillRect(0, 0, 360, 192);
    const iw = src.width || src.naturalWidth || 96, ih = src.height || src.naturalHeight || 96;
    const scale = (192 / ih) * 1.12, dw = iw * scale, dh = ih * scale;
    g.drawImage(src._bm || src, 120 - dw / 2, 96 - dh / 2 + 10, dw, dh);   // 精灵壳→真位图（2026-12-07 真机根修）
    this._wipePh[ck] = cv;
    return cv;
  }

  _onRoomCleared() {
    const r = Rogue.run;
    if (this.cfg.type === 'boss' || this.bossWave) { this._bossCleared(); return; }   // 妖王走层间流程
    if (this.waveMode) { this._waveClear(); return; }   // 30波：清波→掷波间掉落（事件/奇遇/怪谈/补给/直下）
    if (this.cfg.ambushMerit) {
      r.merit += this.cfg.ambushMerit;
      this.float(`伏击平定 +${this.cfg.ambushMerit}功德`, '#ffd166', this.px, this.py - 44, 13);
    }
    // 清房奇遇：30% 弹出文字事件，抉择后再开门（首层封顶——序章不搞弹窗游行）
    if (this.cfg.layer >= 2 && Math.random() < 0.3) {
      this.state = 'event';
      Sfx.play('event');
      this.modal = { kind: 'event', ev: Events.random(r), encounter: true };
      return;
    }
    this._waveNext();
  }

  _bossCleared() {
    const res = Rogue.onBossCleared();
    const r = Rogue.run, B = CONFIG.BRANCH, next = res.nextLayer || r.layer + 1;
    // 转职=平民专属翻盘机制（2026-12-01 用户拍：一转二转都留，氪佬/DU狗两档无转职）——补出关口同样只认平民
    // 终极关通关：转职补出优先于结算（跳层直达终关的，不该白拿通关却没见过二转）
    if (res.win && r.mode === 'normal' && r.branch1 && !r.branch2) {
      this._pendingWin = true;
      this.state = 'branch'; this.modal = { kind: 'branch2', nextLayer: next }; return;
    }
    if (res.win && r.mode === 'normal' && !r.branch1) {
      this._pendingWin = true;
      this.state = 'branch'; this.modal = { kind: 'branch1', nextLayer: next }; return;
    }
    if (res.win) { this.state = 'win'; Rogue.run.won = true; Sfx.play('win'); Main.onRunWin(); return; }
    Sfx.play('chest');
    if (!Rogue.run._champagne && CONFIG.layerCfg(r.layer).isBossLayer) {    // 半路妖王：别高兴太早（每局一次）
      Rogue.run._champagne = true;
      Rogue.run._taunt = '大的要来了';
    }
    // 波流关底妖王（第 3/6 关，2026-12-02 用户令「补上妖王」）的过关面板：奖励一句 + 妖王遗宝 + 新解锁的命格（名字品阶色 + 效果），点「确定」进下一关。
    // 买路钱在总台交过、转职在跨关那一步（_waveNext）弹过、妖气在总台「继续深入」加过——所以不走下面那套旧层末面板
    // （深 入/押下一层/见好就收/重玩那套是门牌时代的决策点，留在下面没删，波流里到不了）
    this.state = 'bossGate';
    this.modal = { kind: 'bossGate', nextLayer: next, msg: res.msg || '', unlocked: res.unlocked || 0, unlockedId: res.unlockedId || 0, unlockedTalent: res.unlockedTalent || 0, loot: this._bossLootText || '' };
    return;
    // 转职关口：一转=打完第二层弹（L1=3）/二转=打完第五层弹（凡间 branch2=6，用户定 2026-11-27；跳层漏掉在后续关补出）——仅平民档（2026-12-01 用户拍）
    const L2 = CONFIG.diffOf(r).branch2;
    if (r.mode === 'normal' && !r.branch1 && next >= B.L1) { this.state = 'branch'; this.modal = { kind: 'branch1', nextLayer: next }; return; }
    if (r.mode === 'normal' && r.branch1 && !r.branch2 && next >= L2) { this.state = 'branch'; this.modal = { kind: 'branch2', nextLayer: next }; return; }
    this.state = 'layer';
    this.modal = { kind: 'layer', nextLayer: next, gate: res.gate, bet: res.bet, msg: res.msg, unlocked: res.unlocked || 0 };
  }

  // ---- 30波波间循环 ----
  _waveClear() {                                      // 清波：保底奖励（妖气倍率+押中×2）+ 每5波/闸波开总台（决策红线：必须手点）
    const r = Rogue.run;
    let mult = Rogue.yaoMult(r);                      // 深入妖气：波间保底倍率上浮（+0.1/点）
    let betHit = false;
    if (r._waveBet === r.wave) { mult *= 2; r._waveBet = 0; betHit = true; }   // 上一台押的注，这波兑现（终关波30没有波间结算=不算兑现）
    let stakeHit = false;
    if (r._awakened && r._awakened.ming && r._intStakeWave === r.wave) { mult *= 2; r._intStakeWave = 0; stakeHit = true; }   // 利息转筹码（批3钩子c，随命线觉醒白送）：付息那 1 段买下一波波间保底×2（账落 _debtInterest；终关波30无波间结算=同押注口径自然作废）
    const base = Math.round((12 + r.layer * 2) * (1 + 0.3 * Talents.count(r, 13)) * mult * (r._vowGain || 1));   // 稳手（借壳）：波间奖励+30%/层；心魔誓言本局功德获取+X%（2026-12-07 用户拍）
    r.merit += base;
    r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 2);
    this.float(`奖励 - 功德+${base} 灵力+2`, '#ffd166', 180, this.mapY + 120, 12);
    if (betHit) this.float('下波翻倍 - 本波收获已×2', '#ff9f6b', 180, this.mapY + 144, 12);
    if (stakeHit) this.float('利息转筹码 - 本波保底×2', '#ff9f6b', 180, this.mapY + 160, 12);
    if (Origins.has(r, 'tianyan')) {                  // 天眼通：清波先知下一波掉什么（不得闲的不空手在预掷时同样生效）
      let roll = Math.random();
      const T = this._dropTable();
      if (roll >= T[3] && Origins.has(r, 'budexian')) roll = Math.random() * 0.65;
      r._dropAhead = roll;
      this.float(`下波 - ${this._dropLabel(roll)}`, this._dropColor(roll), 180, this.mapY + 168, 12);
    }
    const full = r.wave === 3 || r.wave % 5 === 0 || (CONFIG.ROGUE.TOLL_WAVES || []).includes(r.wave);   // 总台：每5波（5/10/15/20/25）+闸波（9/15/21/27）+第3波（2026-12-05 用户拍「1可以」：老周两轮最深第4波，总台第5波才开=赌桌这套他一回没摸到；第3波=第1关打完那一下，无闸无翻倍邀局无重抽钮，只多摆一次台）
    const askWave = full || Origins.has(r, 'guzhu');       // 孤注：每波都开台（只挑宝不问深入，M5 口径）
    if (askWave) {
      this.state = 'waveask';
      const n = (Origins.has(r, 'shuangtiao') ? 4 : Origins.has(r, 'guzhu') ? 2 : 3) + (Origins.has(r, 'duoyi') ? 1 : 0);   // 双挑四件 / 孤注两件 / 常规三件；多一件：永远再+1（全模式）
      const opts = [];
      for (let i = 0; i < n; i++) opts.push(Equip.roll(r.layer + 2, r));   // 传 r=挑宝三/四件全是本局没拿过的宝物（2026-12-09 谱唯一性）
      this.modal = { kind: 'waveask', opts, full, gate: full ? Rogue.gateFor(r) : null, gatePaid: false,
        tablePlays: 0, wonItem: false, stake: null, cards: null };   // 读狗押局子状态（心上桌把数/赢过标记/手货/牌局；普通档恒空不用）
    } else this._waveDrop();                          // 非问波不截停：直接掷波间掉落接着浪
  }

  // 波间掉落表：默认 25事件/15怪谈/15奇遇/10补给/35直下；财星照命偏财（补给20/奇遇25/直下15）
  _dropTable() {
    if (Origins.has(Rogue.run, 'yaotanmi')) return [0.20, 0.45, 0.58, 0.68];   // 妖谭迷：怪谈段位放宽
    return Origins.has(Rogue.run, 'caixing') ? [0.25, 0.40, 0.65, 0.85] : [0.25, 0.40, 0.55, 0.65];
  }
  _dropLabel(roll) {
    const T = this._dropTable();
    return roll < T[0] ? '事件' : roll < T[1] ? '怪谈' : roll < T[2] ? '奇遇' : roll < T[3] ? '补给' : '无事';
  }
  _dropColor(roll) {
    const T = this._dropTable();
    return roll < T[0] ? '#c8a2ff' : roll < T[1] ? '#9b8ae0' : roll < T[2] ? '#ffd166' : roll < T[3] ? '#ff9f6b' : '#9aa0b5';
  }

  _waveDrop() {                                       // 「接着浪」：掷掉落（天眼通预掷消费/财星照命偏置/不得闲波波有事）
    const r = Rogue.run;
    const T = this._dropTable();
    let roll = r._dropAhead != null ? r._dropAhead : Math.random();
    r._dropAhead = null;
    if (roll >= T[3] && Origins.has(r, 'budexian')) roll = Math.random() * 0.65;   // 不得闲：波波有事发生
    this.state = 'clear';
    if (roll < T[0]) {                                // 事件
      this.state = 'event'; Sfx.play('event');
      this.modal = { kind: 'event', ev: Events.random(r) };
    } else if (roll < T[1]) {                         // 怪谈（妖谭池独抽，见过的跳过）
      this.state = 'event'; Sfx.play('event');
      this.modal = { kind: 'event', ev: Events.randomGuai(r) };
    } else if (roll < T[2]) {                         // 奇遇：功德+灵力小补给（事件系乘区：余烬/祸福/不得闲），浮字直落
      const gain = Math.round((18 + r.layer * 2) * Talents.evMult(r) * (Origins.has(r, 'jubao') ? 2 : 1) * (r._vowGain || 1));   // 聚宝：奇遇翻倍；心魔誓言本局功德获取+X%（2026-12-07 用户拍）
      r.merit += gain;
      r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 3);
      this.float(`奇遇 - 功德+${gain} 灵力+3`, '#ffd166', 180, this.mapY + 150, 13);
      this._waveNext();
    } else if (roll < T[3] && !Origins.has(r, 'kongshou')) {   // 补给：功德+随机装备（空手：补给改判无事）
      const merit = Math.round(22 + r.layer * 3) * (Origins.has(r, 'zhaocaijin') ? 2 : 1);   // 招财进宝：补给功德翻倍
      this.state = 'chest'; Sfx.play('chest');
      let eq = Equip.roll(r.layer + (Origins.has(r, 'zhaocaijin') ? 4 : 1), r);
      if (r._purpleFirst) {                        // 紫装保底（2026-12-10 黑市批）：本局头一件补给必出紫以上——低阶就重掷（rollTier 各阶权重恒正，哪关都掷得出），保证只罩头一件
        r._purpleFirst = false;
        if (eq.tier < 3) {
          let tries = 0;
          do { eq = Equip.roll(r.layer + (Origins.has(r, 'zhaocaijin') ? 4 : 1), r); } while (eq.tier < 3 && ++tries < 600);
        }
      }
      this.modal = { kind: 'chest', merit, equip: eq, title: '补给', _meritPending: true };
    } else {
      if (Origins.has(r, 'shiyi')) {                  // 拾遗：空手也有拾获
        const g = Math.round(8 * Talents.evMult(r) * (r._vowGain || 1));   // 心魔誓言本局功德获取+X%（2026-12-07 用户拍）
        r.merit += g;
        this.float(`路上捡钱 - 功德+${g}`, '#ffd166', 180, this.mapY + 150, 12);
      }
      this._waveNext();
    }
  }

  _waveNext() {                                       // 推进波次：跨关重建房间（STAGES 机制横幅换幕），同关原地再战
    const r = Rogue.run;
    r.wave++;
    this._pawnToll();                                 // 典当契：新一波开始先还债（同关推波；跨关由进房时收）
    this._debtInterest();                             // 透支利息：同上守卫，跨关分支进新房由构造器收（_intWaved 挡重复）
    this._juebieshiFX();
    if (Rogue.isFinalWave(r.wave)) {                  // 第30波：终关妖王
      this.stage = 10;
      this.quota = 0; this.roomKills = 0;
      this.mobs.length = 0; this.mobsLeft = 0;
      this.state = 'fight';
      this.banner = { text: '终关妖王 - 渡劫', t: 3 };
      this.bossWave = true;
      this._spawnBoss();
      Main.saveMidrun(this.cfg);                      // 波开打前落盘：首死重打=重开本波（用户定：不是继续，也不回退关头）
      return;
    }
    const st = Rogue.waveStage(r.wave);
    if (st !== this.stage) {                          // 跨关：心回满（关末结息），房间重建换机制横幅
      const bossAhead = Rogue.bossGate(this.stage) && st === this.stage + 1 && !(r._bossBeat && r._bossBeat[this.stage]);   // 前面有妖王闸：这次回满跳过，只留打赢妖王那一次（2026-12-03 用户拍「收成一次」，别打完回两回）
      if (CONFIG.ROGUE.MODES[r.mode].empty) {
        r._pendFloat = { text: '折寿过度 - 寿命回不来', color: '#ff6b81' };   // 跨关要重建房间、旧房浮字活不过当帧，转存到新房开打后放（2026-12-03 老周第9轮「回命没解释」）
      } else {
        if (!bossAhead) {
          r.hp = Talents.maxHp(r);
          r._pendFloat = { text: '过关结算 - 寿命回满', color: '#7de89a' };     // 同上转存：原来当场放完就被 startNextLayer 的新房带走，玩家从没看见过这句
        }
        if (Origins.has(r, 'shunfeng')) r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 1);   // 顺风局：层末灵力+1（跟回满分开口，妖王闸前也照给）
      }
      // 转职关口挂波流：关4末（波12清完）一转 / 关8末（波24清完）二转；跳层漏掉的在终关补出（_bossCleared 兜底保留）——仅平民档（2026-12-01 用户拍：转职=平民翻盘机制，氪佬/DU狗无转职）
      const B = CONFIG.BRANCH, L2 = CONFIG.diffOf(r).branch2;
      if (r.mode === 'normal' && !r.branch1 && this.stage >= B.L1) { this.state = 'branch'; this.modal = { kind: 'branch1', nextLayer: st }; return; }
      if (r.mode === 'normal' && r.branch1 && !r.branch2 && this.stage >= L2) { this.state = 'branch'; this.modal = { kind: 'branch2', nextLayer: st }; return; }
      this.stage = st;
      Main.startNextLayer(st);
      return;
    }
    this.quota = Rogue.waveQuota(r.wave, st);
    this.roomKills = 0;
    this._buffTagged = false;
    this.mobs.length = 0; this.mobsLeft = 0;
    this._stageInit(st);
    this._waveBanner();
    if (r._waveBet === r.wave) this.banner = { text: '会赢的（翻倍局）', t: 2.5 };   // 押中横幅：同关推波也喊一嗓子（跨关由 startNextLayer 喊）
    this._growthCheck();                              // 同关内蜕变：横幅在关卡横幅之后（跨关的由构造器报）
    this.state = 'fight';
    this._nextWave(CONFIG.layerCfg(this.cfg.layer));  // 直接撒第一窝怪（序章补波门槛会在 roomKills=0 时锁死，不能靠它开波）
    Main.saveMidrun(this.cfg);                        // 波开打前落盘：首死重打=重开本波（2026-11-25 用户定：是重开不是继续；旧版只拍关头快照，死在第3波会被拉回第1波）
    this._flushTips('fight');                         // 关头教学提示定格（横幅玩家不看，用户令点了确定才继续）
  }

  _growthCheck() {                                    // 成长命格蜕变：明牌大字（波数过坎即蜕）
    const r = Rogue.run;
    for (const id of [r.origin, r.origin2]) {
      const o = id && Origins.byId(id);
      if (!o || !o.growth) continue;
      const s = Origins.gstage(r, id);
      if (s > (r._growthSeen && r._growthSeen[id] || 0)) {
        r._growthSeen = r._growthSeen || {};
        r._growthSeen[id] = s;
        this.banner = { text: `BGM蜕变 - ${o.names[s]}`, t: 3 };   // （阶名）摘掉：阶名退役后空档会画出空括号（2026-12-18 用户拍阶名退役）；头一词随 BGM 批换
        this.float(`★ ${o.names[s]} 蜕变 - ${o.descs[s]}`, '#ffd166', 180, this.mapY + 140, 14);
        Sfx.play('event');
      }
    }
  }


  // ---------- 挂机托管：杂活弹窗自动抉择（技能/奇遇/层末/闸口不在此列，必须人点） ----------
  _autoModal() {
    const M = this.modal, r = Rogue.run;
    if (!M) return;
    if (M.kind === 'chest') {
      this._chestOk();                                // 收下 → 若有装备转装备抉择
    } else if (M.kind === 'equip') {                  // 挂机：只装更强的
      if (Equip.score(M.item) > Equip.score((r.equip || {})[M.item.slot])) Equip.putOn(r, M.item);
      this.modal = null; this._waveNext();
    }
  }

  // 宝箱收下：有装备则转入装备抉择弹窗，否则直接开门
  _chestOk() {
    const M = this.modal, r = Rogue.run;
    if (M && M._meritPending) {                       // 波间补给：领取时才真实入账（弹窗只报数不进账的活bug；走统一收支口，读狗局吃×3倍率与波间保底同口径）
      Rogue.gainMerit(r, M.merit);
      r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + CONFIG.ROGUE.CHEST.shenli);
      M._meritPending = false;
    }
    if (M && M.equip) { this.modal = { kind: 'equip', item: M.equip }; return; }
    this.modal = null; this._waveNext();
  }

  // ---------- 转职弹窗交互（红线：必须玩家手点，挂机不代点） ----------
  _pickBranch(M, bid) {
    const r = Rogue.run;
    if (M.kind === 'branch1' && bid && bid.startsWith('b1_')) {
      r.branch1 = bid.slice(3);
      Sfx.play('event');
      this.modal = null;
      if (this._pendingWin) { this._pendingWin = false; Rogue.run.won = true; Sfx.play('win'); Main.onRunWin(); return true; }
      Main.startNextLayer(M.nextLayer);
      if (Main.room) {
        const col = CONFIG.BRANCH.B1[r.branch1].color || '#ffe66d';
        Main.room._ringFx(Main.room.px, Main.room.py - 12, col, 64, 0.55, '#fff3c4');   // 转职换装光环：进房即有蜕变仪式感
        Main.room._spark(Main.room.px, Main.room.py - 18, col, 16, 75);
        if (Main.room.cfg.type !== 'boss') Main.room.banner = { text: `一转 - ${CONFIG.BRANCH.B1[r.branch1].name}`, t: 2.5 };   // 紧跟着是关底妖王房（第 3 关末）就让「妖王出阵」横幅留着，别盖掉
      }
      return true;
    }
    if (M.kind === 'branch2' && bid && bid.startsWith('b2_')) {
      const sch = CONFIG.BRANCH.SCHOOLS[r.branch1].find(s => s.id === bid.slice(3));
      if (!sch) return false;
      r.branch2 = sch.id;
      Sfx.play('event');
      this.modal = null;
      if (this._pendingWin) { this._pendingWin = false; Rogue.run.won = true; Sfx.play('win'); Main.onRunWin(); return true; }
      Main.startNextLayer(M.nextLayer);
      if (Main.room) {
        const col = sch.color || '#ffe66d';
        Main.room._ringFx(Main.room.px, Main.room.py - 12, col, 78, 0.65, '#fff3c4');
        Main.room._spark(Main.room.px, Main.room.py - 18, col, 22, 90);
        if (Main.room.cfg.type !== 'boss') Main.room.banner = { text: `二转 - ${sch.name}`, t: 2.5 };
      }
      return true;
    }
    return false;
  }

  // ---------- 弹窗交互 ----------
  onClick(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    if (bid.startsWith('dbg_')) { this._dbgAct(bid); return; }   // 调试面板（2026-12-09 用户拍）：先于一切弹窗路由，验特效不用真玩一局
    if (this.modal && this.modal.kind === 'tip') {    // 教学定格：点确定才走，一条出完出下一条
      if (bid === 'tipBet') {                         // 怂恿offer「邪道人人如龙」：先弹转投说明与代价，再问一次「转不转」才转（2026-12-03 用户拍「再询问一次」——老周第9轮：说明弹窗只有确定没有反悔路=「那是上套」）
        this.modal = {
          kind: 'tip',
          texts: ['这就转投邪修模式？ - 整局重开，这局进度清零 - 开局可选高级BGM - 开局送高级宝物一件'],
          launchLever: true, confirmBet: true, after: this.modal.after,
        };
        return;
      }
      if (this.modal.confirmBet) {                    // 确认弹窗只有「转DU狗/不转了」两钮（2026-12-03 用户拍）
        if (bid === 'tipBetGo') {
          const diff = Rogue.run.diff;
          this.modal = null;
          Main.launchRun('taoist', diff, 'lever');    // 走选档同一条launch链（读狗馈赠/高级宝物/-99999赊账全套自带），落命格三选一
          return;
        }
        if (bid === 'tipBetNo') {                     // 反悔：留在平民局接着打
          this.state = this.modal.after || 'fight';
          this.modal = null;
          return;
        }
        return;                                       // 点别处不吞不跳
      }
      if (bid !== 'tipOk') return;
      if ((this.modal.texts[0] || '').indexOf('修仙的钱我出了') >= 0)   // 婉拒怂恿（点了「我是正道的光」）：格言补刀，下一间房门口飘（2026-12-03 用户拍）
        Rogue.run._taunt = '不修仙的人才是最贪婪的，因为他想劳而不获';
      this.modal.texts.shift();
      if (!this.modal.texts.length) { this.state = this.modal.after || 'fight'; this.modal = null; }
      return;
    }
    const r = Rogue.run;
    if (this.modal && (this.modal.kind === 'branch1' || this.modal.kind === 'branch2')) {
      this._pickBranch(this.modal, bid);
      return;
    }
    if (this.modal && this.modal.kind === 'talent' && bid.startsWith('talent')) {
      const idx = +bid.slice(6);
      const picked = this.modal.picks[idx];
      Sfx.play('talent');                             // 选卡音效（2026-12-10 拍板①）：升级/宝箱/奇遇都有音唯选卡哑火，补齐奖励节拍；符卡同响=对称不改变相对曝光
      Talents.onPick(r, picked.id);
      this._auraFlash = { tier: picked.growth ? 1 + Talents.gstage(r, picked.id) : picked.tier, t0: performance.now(), dur: 900 };   // 主角光焰：这张牌的颜色融进原来的色块（0.9 秒过渡，拿牌要看得见）
      r.pendingPicks--;
      this.float('悟得：' + picked.name, '#ffe66d', 180, 300, 14);
      if (r.pendingPicks > 0) {
        const picks = Talents.draw3(r);
        if (Origins.has(r, 'xueer')) {                // 学而不厌：连升多级后续弹窗同样补足四选一
          const extra = Talents.draw3(r).find(o => !picks.some(p => p.id === o.id));
          if (extra) picks.push(extra);
        }
        this.modal.picks = picks;
        this.modal.fresh = !!r._freshTalentShown;      // 常规连升后续手仍不报（保底那张只在头一手里，_freshTalentShown 已在头一手取走）；连破两档排队兑现的手 draw3 会再置真=逐张都报「已解锁新心法」（2026-12-10 拍板⑪）
        r._freshTalentShown = null;
      }
      else { this.modal = null; this.state = this._talentBack || 'fight'; this._talentBack = null; }
      return;
    }
    if (this.modal && this.modal.kind === 'gift') {
      if (bid === 'gift_ok') { this.modal = null; this.state = 'fight'; if (this._debutQueue && this._debutQueue.length) this._nextDebut(); else this._flushTips('fight'); }   // 馈赠收下即开打；排队的首见与教学提示按序补上
      return;
    }
    if (this.modal && this.modal.kind === 'awaken') {   // 流派觉醒（批2）：单钮「继续」，台面还原到弹窗前的状态
      if (bid === 'awaken_ok') { this.modal = null; this.state = this._awakenBack || 'fight'; this._awakenBack = null; }
      return;
    }
    if (this.modal && this.modal.kind === 'fuse') {     // 七彩命格融合（彩蛋「普通人罢了」2026-12-11 用户拍）：单钮继续
      if (bid === 'fuse_ok') { this.modal = null; this.state = this._fuseBack || 'fight'; this._fuseBack = null; }
      return;
    }
    if (this.modal && this.modal.kind === 'contract') {
      if (bid === 'ct_none') { this.modal = null; this.state = 'fight'; if (this._debutQueue && this._debutQueue.length) this._nextDebut(); else this._flushTips('fight'); }   // 都不签：空手上桌（弹窗永不困死人），排队的首见与教学提示按序补上
      else if (bid.indexOf('ct_') === 0) this._signContract(+bid.slice(3));
      return;
    }
    if (this.modal && this.modal.kind === 'waveask') { this._waveAskClick(this.modal, bid); return; }   // 结算界面/读狗押局 → room_table.js
    if (this.modal && this.modal.kind === 'event') {
      const M = this.modal;
      if (M.resultText) {                              // 结果面板：继续 → 跳层/开门
        if (bid === 'ev_ok') {
          this.modal = null;
          if (r.pendingJump != null) { const t = r.pendingJump; r.pendingJump = null; Main.jumpToLayer(t); return; }
          this.state = 'clear';
          this._waveNext();
        }
        return;
      }
      if (bid === 'ev_leave') {                        // 逃生舱：奇遇可以不选直接走（弹窗永不困死人）
        this.modal = null;
        this.state = 'clear';
        this._waveNext();
        return;
      }
      if (bid.startsWith('ev_ch')) {
        const idx = +bid.slice(5);
        M.resultText = Events.choose(r, M.ev, idx);
        Sfx.play('event');
      }
      return;
    }
    if (this.modal && this.modal.kind === 'equip') {
      const M = this.modal;
      if (bid === 'eq_put') { Equip.putOn(r, M.item); this.float('已装备【' + M.item.name + '】', '#ffd166', 180, 300, 13); }
      else if (bid === 'eq_drop') { const back = 8 * (M.item.tier + 1); r.merit += back; this.float(`折成功德 +${back}`, '#ffd166', 180, 300, 12); }
      else return;
      this.modal = null;
      if (M._keepDoors) return;                      // 教学首胜赠装：门已开好，只收装备不重掷
      this._waveNext();
      return;
    }
    if (this.modal && this.modal.kind === 'bag' && (bid === 'bagTabItems' || bid === 'bagTabEquip' || bid === 'bagTabTreasure')) {
      this.modal.tab = bid === 'bagTabEquip' ? 'equip' : bid === 'bagTabTreasure' ? 'treasure' : 'items';   // 弹窗页签：装备/宝物/行囊（2026-12-04 四钮拆分）
      return;
    }
    if (this.modal && this.modal.kind === 'bag' && bid.startsWith('use')) {
      if (performance.now() < (this._bagUseLock || 0)) return;   // 行囊用道具短防连点：挡住手抖双击误用滑上来的下一件道具（不锁「合上」按钮）
      const id = bid.slice(3);                         // 堆叠制钮=种类slug（usehuichun），同一格连用颗颗递减
      const ROOM_FX = {                               // 战斗现场结算的三件（照护身符房间侧处理先例，Events.use 不掺战斗）
        qingxinfu: () => {
          this.frozen = 0; this.holdT = 0; this.holdKind = null; this.slowT = 0;
          r._ccFreeUntil = performance.now() / 1000 + 1.5;
          return '清心定神，解除控制效果。';
        },
        tianleifu: () => {
          const dmg = Math.round(Talents.atk(r) * 3);
          this.mobs.forEach(m => this._dealDamage(m, dmg, '天雷符'));
          return `天雷洗地，全场妖物受 ${dmg} 伤害！`;
        },
        mihunxiang: () => {
          this.mobs.forEach(m => { m.chill = { t: (m.boss || m.miniboss) ? 2 : 4, mult: 0.5 }; });
          return '迷魂香散，全场妖物迟缓（妖王减半）。';
        },
      };
      let text = null, refused = false;
      if (id && ROOM_FX[id]) {
        text = ROOM_FX[id]();
        Events.take(r, id);                          // 战斗现场三件照堆叠扣一颗
      } else if (id) {
        const n0 = Events.count(r, id);
        text = Events.use(r, id);
        refused = !!text && Events.count(r, id) === n0;   // 有回话却没消耗=被拒（功德为负，回血道具锁死）
      }
      if (text && !refused && Origins.has(r, 'dangchu')) {   // 丹固醇（2026-12-15 用户拍健美梗）：吃进肚子的才数——行囊用掉一颗记一颗，被拒的不算；每嗑满5颗上限-1（扣减在 Talents.maxHp），报句跟在丹药回话后面
        r._dangchu = (r._dangchu || 0) + 1;
        if (r._dangchu % CONFIG.DANGCHU_BITE === 0) {
          text += ` 丹固醇 - 嗑满${CONFIG.DANGCHU_BITE}颗，寿命上限-1`;
          r.hp = Math.min(r.hp, Talents.maxHp(r));   // 上限缩了当前命跟着钳（破釜沉舟 onPick 先例，2026-12-15 实测 25/24 的悬空补的）
        }
      }
      if (text) {
        this._bagUseLock = performance.now() + 350;
        // 行囊开着时浮字画在弹窗底下被窗口盖住，改钉在行囊窗口上方的提示条里（成功/被拒都走这里）；
        // 被拒不播回血音效——原先点了没反应却响一声回血，玩家以为自己回了血（2026-12-01 实测）
        if (!refused) Sfx.play('heal');
        Object.assign(this.modal, { msg: text, msgUntil: performance.now() + 2600 });
      }
      return;
    }
    if (this.modal && this.modal.kind === 'chest') {
      if (bid === 'ch_ok') this._chestOk();            // 收下 → 装备抉择/开门
      return;
    }
    if (this.modal && this.modal.kind === 'debut') {   // 新妖首见：只有一个「知道了」；全部点完后补弹排队中的关头提示/怂恿弹窗
      if (bid === 'db_ok') { this.state = this.modal.prev || 'fight'; this.modal = null; this._nextDebut(); if (!this.modal) this._flushTips('fight'); }
      return;
    }
    if (this.modal && this.modal.kind === 'tutask') {  // 教学关进门问：练一遍 / 直接开打（2026-12-08 用户拍「第一关询问是否进入教学关卡…有跳过教学关卡的选项」）
      if (bid === 'tutGo') { this.modal = null; this.state = 'fight'; }
      else if (bid === 'tutSkip') { this.modal = null; this.state = 'fight'; Main.exitTutorial(); }
      return;
    }
    if (bid === 'tutSkip' && Rogue.run._tutorial) { Main.exitTutorial(); return; }   // 练习中途随时跳过（右上角常驻钮）
    if (this.modal && this.modal.kind === 'bossGate') {   // 关底妖王过关面板：「确定」进下一关（玩家手点，挂机不代点）
      if (bid === 'bg_ok') { const next = this.modal.nextLayer; this.modal = null; Main.startNextLayer(next); }
      return;
    }
    if (this.modal && this.modal.kind === 'layer') {
      const M = this.modal;
      if (bid === 'ly_go') {                            // 深入 / 缴买路钱过闸
        const next = M.nextLayer, gate = M.gate;
        if (gate) {
          if (!Rogue.spendMerit(r, gate.toll, r.mode === 'lever')) { this.float('功德不够 - 以命抵半或见好就收', '#ff9f9f', 180, 300, 13); return; }   // 读狗赊账：不够也放行欠更深
          this.float(r.mode === 'lever' ? `欠账过闸 -${gate.toll}（越欠越深，债主笑纳）` : `交了买路钱 -${gate.toll}（功德没丢，山大王替你存着）`, '#ffd166', 180, 300, 13);
        } else {
          r.yaoqi = Math.min(CONFIG.ROGUE.YAO_CAP, (r.yaoqi || 0) + 1);   // 深入=贪一刀：妖气+1（守宝妖概率同步上浮）
          const mk = r.yaoqi >= 12 ? '警告无效' : r.yaoqi >= 9 ? '警告两次' : r.yaoqi >= 6 ? '警告一次' : r.yaoqi >= 5 ? '大的要来了' : null;
          if (mk && !r['_yaoMk' + r.yaoqi]) { r['_yaoMk' + r.yaoqi] = true; r._taunt = mk; }
        }
        this.modal = null;
        Main.startNextLayer(next);
      } else if (bid === 'ly_pledge') {                 // 押命抵半：付一成半上限血，闸费对折（每局限2次）
        const gate = M.gate;
        if (!gate || r._pledgeLeft <= 0) return;
        const cost = Math.max(1, Math.round(Talents.maxHp(r) * CONFIG.ROGUE.PLEDGE_PCT));
        const toll = Math.ceil(gate.toll / 2);
        if (r.hp <= cost + 1) { this.float('命不够抵的 - 见好就收吧', '#ff9f9f', 180, 300, 12); return; }
        if (r.mode !== 'lever' && r.merit < toll) { this.float('抵了命也凑不齐半价 - 见好就收吧', '#ff9f9f', 180, 300, 12); return; }   // 读狗半价也赊
        r.hp -= cost;
        r._pledgeLeft--;
        Rogue.spendMerit(r, toll, r.mode === 'lever');
        const cry = r._pledgeLeft === 0 ? '别人恐惧我贪婪 - 命-' + cost + ' 功德-' + toll + '，过闸'
                                        : '飞升是一种智慧 - 命-' + cost + ' 功德-' + toll + '，过闸';
        this.float(cry, '#ff9f6b', 180, 300, 13);
        this.modal = null;
        Main.startNextLayer(M.nextLayer);
      } else if (bid === 'ly_bet') {                    // 押层注：押血，下层收获×2
        const next = M.nextLayer;
        const cost = CONFIG.ROGUE.LAYER_BET.base + CONFIG.ROGUE.LAYER_BET.per * next;
        if (r.hp <= cost + 2) { this.float(`命不够出（要 ${cost} 条命）`, '#ff9f9f', 180, 300, 12); return; }
        Rogue.stakeHp(r, cost);
        r._layerBet = next;
        this.float(`大哥，懂修仙？ - 支付 ${cost} 条命，下层收获×2`, '#ff9f6b', 180, 300, 12);
        this.modal = null;
        Main.startNextLayer(next);
      } else if (bid === 'ly_cash') {                   // 收手：带走净剩结算离场（体面的到头）
        this.modal = null;
        Main.cashOut();
      } else if (bid === 'ly_redraw') {                 // 命格重玩：按档过 redrawAt 层一次，功德100，重抽三选一（闸口层不开放——不能拿重玩躲买路钱）
        if (M.gate) return;
        if (r.layer >= CONFIG.diffOf(r).redrawAt && !r.originRerolled && Save.spendMerit(CONFIG.ROGUE.XIANG_REROLL_COST)) {
          r.originRerolled = true;
          Sfx.play('event');
          this.modal = { kind: 'redraw', picks: Origins.draw3(r), nextLayer: M.nextLayer };
        }
      }
      return;
    }
    if (this.modal && this.modal.kind === 'redraw' && bid && bid.startsWith('rd')) {
      const o = this.modal.picks[+bid.slice(2)];
      if (o) {
        const r = Rogue.run;
        Origins.choose(r, o.id);                       // 更替命格（被动钩子即时适应）
        r.hp = Math.min(r.hp, Talents.maxHp(r));
        r._taunt = '我太想进步了';                     // 命格重玩=花钱进步
        if (this.modal.waveBack) {                     // 总台香火重抽：选完回总台接着挑（不消耗波次推进）
          const ask = this._waveModal || null;
          this._waveModal = null;
          this.modal = ask;
          this.banner = { text: `BGM更替 - ${o.name}`, t: 2.5 };
          return;
        }
        const next = this.modal.nextLayer;
        this.modal = null;
        Main.startNextLayer(next);
        if (Main.room) Main.room.banner = { text: `BGM更替 - ${o.name}`, t: 2.5 };
      }
      return;
    }
    if (bid === 'ultBtn' && !this.modal) this._castWipe();   // 灭杀技：集满才亮，手点引爆（挂机不代放=决策手点）；挂机钮已撤（2026-12-04 用户拍），idlerestore 路径保留：动手就脱管（room.js ix/iy 清 idle）
    else if (bid === 'eqBtn' && !this.modal) this.modal = { kind: 'bag', tab: 'equip' };   // 底栏直跳装备页（2026-12-03 用户拍）
    else if (bid === 'trBtn' && !this.modal) this.modal = { kind: 'bag', tab: 'treasure' };   // 宝物页=宝物槽+心法+功法（2026-12-04 四钮拆分）
    else if (bid === 'bagBtn' && !this.modal) this.modal = { kind: 'bag', tab: 'items' };   // 行囊页=道具+使用（原行囊页，12-04 钮名跟口径）
    else if (bid === 'bagClose') this.modal = null;
  }

  // ---------- 绘制 ----------
  draw(ctx) {
    UI.begin();
    const R = CONFIG.ROOM, W = CONFIG.LOGICAL_W, r = Rogue.run;
    const C = CONFIG.CLASSES[r.cls];

    // ---- HUD ----
    ctx.fillStyle = '#12141f'; ctx.fillRect(0, 0, W, this.mapY);
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
    const b2n = r.branch2 ? (CONFIG.BRANCH.SCHOOLS[r.branch1].find(s => s.id === r.branch2) || {}).name : '';
    const b1n = r.branch1 ? CONFIG.BRANCH.B1[r.branch1].name : '';
    const waveTag = this.waveMode ? `${CONFIG.diffOf(r).name} 第${r.layer}关 - 第${r.wave}波/30`
      : this.bossWave && r.wave ? `${CONFIG.diffOf(r).name} 第${r.layer}关 - 妖王` : `${CONFIG.diffOf(r).name}第${r.layer}/${CONFIG.diffOf(r).layers}层`;   // 关底妖王房（波流里的非波房间）：顶栏仍按关说，不退回旧的「N/10层」
    ctx.fillText(`${CONFIG.PLAYER.NAME} Lv.${r.lv} - ${waveTag}${b2n ? ' - ' + b2n : b1n ? ' - 一转' + b1n : ''}`, 10, 20);
    const yaoTxt = `妖气 ${r.yaoqi || 0} - 妖气越高，奖励越多`;   // 顶栏妖气行（2026-12-03 用户定）：文字先量宽，左列「奇石」要给它让位
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    const yaoW = ctx.measureText(yaoTxt).width;
    if (this.quota && this.state === 'fight') {       // 讨伐配额进度
      ctx.font = '11px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#9b8ae0';
      const quotaTxt = `已讨伐 ${this.roomKills}/${this.quota}`;
      ctx.fillText(quotaTxt, 10, 72);
      const rw0 = Rogue.run, need = rw0.stoneNeed || CONFIG.ROGUE.STONE.min, have = Math.min(rw0.stoneHave || 0, need);
      const ready0 = have >= need;                    // 奇石计数：必杀技进度常驻左列（集满金字提醒去底栏点）
      const stoneTxt = ready0 ? `必杀技就绪！(${have}/${need})` : `奇石 ${have}/${need}`;
      ctx.font = ready0 ? 'bold 11px "Microsoft YaHei", sans-serif' : '11px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = ready0 ? (Math.floor(performance.now() / 260) % 2 === 0 ? '#ffe66d' : '#ffd166') : '#d9b45a';
      const qx = 10 + ctx.measureText(quotaTxt).width + 12;   // 顶栏压矮（2026-12-02）：奇石挪到「已讨伐」同一行后面；右边要给「妖气」让位，挤不下就横向压扁，不出界不压字
      ctx.fillText(stoneTxt, qx, 72, Math.max(40, W - 10 - yaoW - 10 - qx));
    }
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'right';
    const inDebt = r.merit < 0;                       // 底层设定：功德为负=透支=回血药锁死，红字常驻功德栏（短字防与左侧行相撞）
    const meritTxt = inDebt ? `功德 ${r.mode === 'lever' ? '-99999' : r.merit} - 透支` : `功德 ${r.merit}`;
    const slTxt = `灵力 ${r.shenli}/${Rogue.shenliCap(r)} - 技能-${CONFIG.ROGUE.SKILL_SHENLI}/次`;
    const powTxt = `战力 ${Equip.power(r)}`;          // 战力行文字先量宽：护盾层数要贴着它的左缘排
    ctx.fillStyle = inDebt ? '#ff6b81' : '#ffd166';
    ctx.fillText(meritTxt, W - 10, 20);
    ctx.fillStyle = '#c8a2ff'; ctx.fillText(slTxt, W - 10, 38);
    ctx.fillStyle = '#7de89a'; ctx.fillText(powTxt, W - 10, 56);
    this._numRects = {                                 // 顶栏三个数的字框（点一下出说明，_numAt 用；2026-12-02）：右对齐在 W-10，三行按基线 20/38/56 各占一带
      merit: { x0: W - 10 - ctx.measureText(meritTxt).width - 8, x1: W - 2, y0: 7, y1: 27 },
      shenli: { x0: W - 10 - ctx.measureText(slTxt).width - 8, x1: W - 2, y0: 27, y1: 46 },
      power: { x0: W - 10 - ctx.measureText(powTxt).width - 8, x1: W - 2, y0: 46, y1: 65 },
    };
    if (r.shield > 0) {                              // 护盾层数改文字（2026-12-02 用户令：火焰罩让给牌面颜色，层数标在命的下一行）——挤不下就缩一号
      const powW = ctx.measureText(powTxt).width;
      ctx.textAlign = 'left';
      ctx.font = '11px "Microsoft YaHei", sans-serif';
      const sTxt = `护盾 ${Math.floor(r.shield)}层`;
      let sx = W - 10 - powW - 8 - ctx.measureText(sTxt).width;
      if (sx < 238) { ctx.font = '10px "Microsoft YaHei", sans-serif'; sx = W - 10 - powW - 6 - ctx.measureText(sTxt).width; }
      ctx.fillStyle = '#6ab4f0'; ctx.fillText(sTxt, sx, 54);
      ctx.textAlign = 'right';
      ctx.font = '12px "Microsoft YaHei", sans-serif';
    }
    ctx.fillStyle = (r.yaoqi || 0) >= 5 ? '#ff6b81' : '#ff9f6b';   // 红字阈值适配波流（最多深入8次）：≥5 就上头警告
    ctx.fillText(yaoTxt, W - 10, 74);   // 贪欲温度计：常驻看得见
    // （网贷/杠杆提示行与透支整句改画在地图层之后——HUD黑带装不下六行字，画在这里字底会被地图底衬盖掉）

    const mh = Talents.maxHp(r);
    {   // ≤5颗逐颗画（♥=整心，末位小数半透明）；>5颗按用户定「♥×数字」，不排长队（读狗20心横穿HUD）
      ctx.font = '15px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'left';
      if (mh > 5) {
        const frac = r.hp % 1;
        ctx.fillStyle = r.hp >= 1 ? '#ff5f6d' : '#3a4166';
        ctx.fillText('♥', 12, 40);
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = r.hp >= 1 ? '#ffd166' : '#3a4166';
        ctx.fillText('×' + (Math.floor(r.hp) + (frac > 0 ? '½' : '')), 30, 40);
      } else {
        const hs = 17;
        for (let i = 0; i < mh; i++) {
          const frac = U.clamp(r.hp - i, 0, 1);
          if (frac >= 0.99) { ctx.fillStyle = '#ff5f6d'; ctx.fillText('♥', 12 + i * hs, 40); }
          else if (frac > 0) { ctx.fillStyle = 'rgba(255,95,109,0.45)'; ctx.fillText('♥', 12 + i * hs, 40); }
          else { ctx.fillStyle = '#3a4166'; ctx.fillText('♥', 12 + i * hs, 40); }
        }
        if (mh <= 1 && r.hp > 0) {                        // 只有真·单命档（寿命上限1）常驻提醒；寿命+1后不再喊（用户拍：最后一条命提示去掉，2026-11-28）
          ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff6b81';
          ctx.fillText('最后一条命！', 12 + mh * hs + 4, 39);
        }
        if (Origins.has(r, 'juebieshi')) {                // 诀别诗：折算小字常驻（金色=还在淡的路上，灰字=念到头）；数字实时跟「上限-1」和关数走
          const pct = Math.round(CONFIG.juebieshiRate(r.layer) * (Talents.maxHpRaw(r) - 1) * 100);
          ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'left';
          ctx.fillStyle = pct > 46 ? '#ffd166' : pct > 0 ? '#c9cede' : '#3a4166';
          ctx.fillText(`诗 +${pct}%`, 12 + mh * hs + 4 + 72, 39);
        }
      }
    }
    const need = xpNeed(r.lv);
    ctx.fillStyle = '#10131f'; ctx.fillRect(10, 46, 150, 8);
    ctx.fillStyle = '#3498db'; ctx.fillRect(10, 46, 150 * U.clamp(r.xp / need, 0, 1), 8);
    ctx.fillStyle = '#8f9bd4'; ctx.fillText(`经验 ${r.xp}/${need}`, 166, 54);
    {   // 条件buff条：触发才显示（怒=血怒/骨=妖骨/疾=杀阵/护=无敌，带余量的画顶部进度）
      const buffs = this._buffList(r);
      let bx = 166;
      for (const b of buffs) {
        ctx.fillStyle = '#10131f'; ctx.fillRect(bx, 26, 18, 13);
        if (b.t != null) { ctx.fillStyle = b.c; ctx.fillRect(bx, 26, 18 * U.clamp(b.t, 0, 1), 2); }
        ctx.font = 'bold 10px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = b.c; ctx.fillText(b.k, bx + 9, 37);
        bx += 21;
      }
      if (buffs.length) ctx.textAlign = 'left';
    }

    // ---- 房间 ----
    ctx.save();
    if (this.shake > 0) ctx.translate(U.randInt(-1, 1) * this.shake, U.randInt(-1, 1) * this.shake);
    const ov = this.shake > 0 ? 8 : 0;                // 震屏露边兜底只震屏时铺：平时向多铺8px会盖掉HUD末行字底（杠杆行被切半的根因）
    ctx.beginPath(); ctx.rect(-ov, this.mapY - ov, W + ov * 2, this.MH + ov * 2); ctx.clip();
    ctx.fillStyle = '#23272a';
    ctx.fillRect(-ov, this.mapY - ov, W + ov * 2, this.MH + ov * 2);
    // 地牢背景：十关下行线每关一换（STAGE_BG_FILE）cover 裁绘，压暗一档保精灵可读；缺图回退旧段位表再回棋盘格
    const band = CONFIG.ROGUE.bgBand(r.layer, r.diff);
    const bandFile = (CONFIG.ROGUE.BG_BAND_FILE && CONFIG.ROGUE.BG_BAND_FILE[band]) || ('bg_' + String(band).padStart(2, '0'));
    const bgKey = this._bgShown != null ? this._bgShown : this.stage;
    const bgImg = Assets.bgImgs[(CONFIG.ROGUE.STAGE_BG_FILE && CONFIG.ROGUE.STAGE_BG_FILE[bgKey]) || bandFile] || Assets.bgImgs[bandFile];
    if (bgImg) {
      const s = Math.max(W / bgImg.width, this.MH / bgImg.height);
      const dw = bgImg.width * s, dh = bgImg.height * s;
      ctx.drawImage(bgImg, (W - dw) / 2, this.mapY + (this.MH - dh) / 2, dw, dh);
      ctx.fillStyle = 'rgba(10,12,20,0.28)';
      ctx.fillRect(-8, this.mapY - 8, W + 16, this.MH + 16);
      const stgTint = this.waveMode && MobLook.tint(this.stage);          // 阶段色氛围罩：背景随关推进染色（淡，不抢精灵）
      if (stgTint) { ctx.fillStyle = MobLook._rgba(stgTint, 0.06); ctx.fillRect(-8, this.mapY - 8, W + 16, this.MH + 16); }
    } else {
      for (let row = 0; row < R.ROWS; row++)
        for (let c = 0; c < R.COLS; c++) {
          ctx.fillStyle = (row + c) % 2 ? '#2d3230' : '#333835';
          ctx.fillRect(c * R.TILE, row * R.TILE + this.mapY, R.TILE, R.TILE);
        }
    }
    if (this._bgFade > 0) {                             // 换幕黑幕：只罩地皮不罩人（打架不断视线），借妖王出场同色
      const p = 1 - this._bgFade / 0.9;
      const a = (p < 0.5 ? p * 2 : (1 - p) * 2) * 0.9;
      ctx.fillStyle = `rgba(5,6,12,${a.toFixed(3)})`;
      ctx.fillRect(-8, this.mapY - 8, W + 16, this.MH + 16);
    }
    for (const d of this.decor) Pixel.drawSprite(ctx, Pixel.sprites[d.s], d.x, d.y, 1.4);
    if (this.walkTo) {                                  // 落点标记：脉动小圈
      ctx.strokeStyle = 'rgba(232,234,244,0.55)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.walkTo.x, this.walkTo.y, 6 + Math.sin(performance.now() / 140) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    {                                                   // 手势实时反馈：<20px=长按蓄力金圈；20~ROLL_DIST=短拖淡白寻路线；≥ROLL_DIST=长拖翻滚亮金箭头（预览真实落点）
      const pdn = Main._pd;
      if (pdn && !Main._held && this.state === 'fight') {
        const dx = Main._pl ? Main._pl.x - pdn.x : 0;
        const dy = Main._pl ? Main._pl.y - pdn.y : 0;
        const driftR = Math.hypot(dx, dy);
        if (driftR < 20) {
          const ct = Math.min(1, (performance.now() - pdn.t) / 450);
          if (ct > 0.12) {
            ctx.strokeStyle = `rgba(255,230,109,${0.75 - ct * 0.45})`; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(pdn.x, pdn.y, 4 + ct * 11, 0, Math.PI * 2); ctx.stroke();
          }
        } else {
          const R = CONFIG.ROOM;
          const xMax = R.COLS * R.TILE - 14, yMin = this.mapY + this.topPad, yMax = this.mapY + this.MH - 6;
          const isRoll = driftR >= CONFIG.PLAYER.ROLL_DIST;
          ctx.save();
          ctx.lineCap = 'round';
          if (!isRoll) {                                // 短拖：淡白虚线指向松手点
            const tx = U.clamp(Main._pl.x, 14, xMax), ty = U.clamp(Main._pl.y, yMin, yMax);
            ctx.setLineDash([5, 5]);
            ctx.strokeStyle = 'rgba(232,234,244,0.55)'; ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.moveTo(this.px, this.py - 6); ctx.lineTo(tx, ty); ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath(); ctx.arc(tx, ty, 6, 0, Math.PI * 2); ctx.stroke();
          } else {                                      // 长拖：翻滚预览箭头（就绪=亮金，回气中=灰虚线）
            const ux = dx / driftR, uy = dy / driftR;
            const dist = this._dashPlan().dist;
            const tx = U.clamp(this.px + ux * dist, 14, xMax);
            const ty = U.clamp(this.py + uy * dist, yMin, yMax);
            const ready = this._dashCd <= 0;
            const ang = Math.atan2(ty - this.py, tx - this.px);
            if (ready) {
              ctx.strokeStyle = 'rgba(255,209,102,0.28)'; ctx.lineWidth = 6;
              ctx.beginPath(); ctx.moveTo(this.px, this.py - 6); ctx.lineTo(tx, ty - 6); ctx.stroke();
              ctx.strokeStyle = 'rgba(255,230,109,0.92)'; ctx.lineWidth = 2.5;
              ctx.beginPath(); ctx.moveTo(this.px, this.py - 6); ctx.lineTo(tx, ty - 6); ctx.stroke();
              ctx.fillStyle = '#ffe66d';
              ctx.beginPath();
              ctx.moveTo(tx, ty - 6);
              ctx.lineTo(tx - Math.cos(ang - 0.45) * 11, ty - 6 - Math.sin(ang - 0.45) * 11);
              ctx.lineTo(tx - Math.cos(ang + 0.45) * 11, ty - 6 - Math.sin(ang + 0.45) * 11);
              ctx.closePath(); ctx.fill();
              ctx.strokeStyle = 'rgba(255,230,109,0.65)'; ctx.lineWidth = 1.5;
              ctx.beginPath(); ctx.ellipse(tx, ty - 2, 10, 4.5, 0, 0, Math.PI * 2); ctx.stroke();
            } else {
              ctx.setLineDash([4, 4]);
              ctx.strokeStyle = 'rgba(170,178,200,0.45)'; ctx.lineWidth = 2;
              ctx.beginPath(); ctx.moveTo(this.px, this.py - 6); ctx.lineTo(tx, ty - 6); ctx.stroke();
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(tx - Math.cos(ang - 0.45) * 9, ty - 6 - Math.sin(ang - 0.45) * 9);
              ctx.lineTo(tx, ty - 6);
              ctx.lineTo(tx - Math.cos(ang + 0.45) * 9, ty - 6 - Math.sin(ang + 0.45) * 9);
              ctx.stroke();
            }
          }
          ctx.restore();
        }
      }
    }
    {   // 地表：燃灯符阵金圈 + 烧痕（先于妖物绘制，压在脚下）
      for (const zn of this.zones) {
        const q = zn.t / zn.dur;
        ctx.fillStyle = `rgba(255,120,60,${(0.10 * (1 - q)).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(zn.x, zn.y - 4, zn.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgba(255,159,107,${(0.18 + 0.4 * (1 - q)).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(zn.x, zn.y - 4, zn.r * (0.85 + Math.sin(performance.now() / 180) * 0.08), 0, Math.PI * 2); ctx.stroke();
      }
      for (const p of this.parts) {
        if (!p.scorch) continue;
        const q = p.t / p.dur;
        ctx.fillStyle = `rgba(48,30,20,${(0.5 * (1 - q)).toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgba(255,120,50,${(0.4 * (1 - q)).toFixed(3)})`;
        ctx.lineWidth = 1; ctx.stroke();
      }
    }
    // 慧光/光柱两案的底层（光盘/光条/光环、光柱）：压在妖物、鬼仆、弹丸和主角下面——满状态面积大，盖在怪身上会挡弹幕；贴身能量罩不在这里画，照旧紧贴主角（妖物之后）
    if ((Main.auraStyle || 'shield') !== 'shield') { const tA0 = performance.now(), [ax, ay] = this._heroPos(tA0); this._drawAuraBack(ctx, ax, ay, this._auraBuild(r, tA0), tA0); }
    // 妖物
    for (const m of this.mobs) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(m.x, m.y - 2, 11 * m.scale / 1.5, 4, 0, 0, Math.PI * 2); ctx.fill();
      const stg = this.waveMode && m.variant !== 'boss' ? this.stage : 1;   // 波次外观层：按关染色/光效（妖王有自己的排场）
      const raw = m.variant === 'boss'
        ? (Pixel.sprites[m.bossSlot] || Pixel.sprites.elite)
        : (Pixel.sprites[m.skin] || Pixel.sprites['mob_' + m.variant] || Pixel.sprites.mob_green);   // 新变体兜底绿妖
      const spr = MobLook.sprite(raw, stg);
      // 呼吸压扁：妖物有活着的感觉（各相位不同步）；朝向玩家翻转
      const squash = 1 + Math.sin(performance.now() / 170 + m.x * 0.07) * 0.045;
      if (stg > 1) MobLook.aura(ctx, m.x, m.y, m.scale, stg);
      const isVar = m.variant !== 'boss' && typeof m.skin === 'string' && m.skin.endsWith('_d');   // 变种=异色皮（_d 后缀）
      if (isVar) MobLook.variantRing(ctx, m.x, m.y, m.scale);
      if (m.bossSlot === 'boss_xianzu') {              // 仙族专机：跪在机身上全场飙（2026-12-09 用户拍「脚下是飞机」+参考卡通客机图）——白机身金翼蓝窗、上下两片宽翼板张开（上金下白+红尖）：奶白流线机身/圆舷窗/大玻璃风挡/金毂红尖螺旋桨，识别件全部伸出人外
      // 飞机 v4：参考用户卡通客机图——白机身金翼蓝窗，双翼平展（room.js 同款机形）
      const t = performance.now() / 1000;
      const py = m.y - 4 + Math.sin(t * 9) * 1.6;
      ctx.save(); ctx.translate(m.x, py);
      const faceL = this.px < m.x;                   // 与 drawSprite 同一翻转口径
      if (faceL) ctx.scale(-1, 1);                   // 默认机头朝右画，机头始终对着玩家
      ctx.lineJoin = 'round';
      const OL = '#6b5340';
      for (let i = 0; i < 3; i++) {
        const a = 0.4 - i * 0.12, ph = (t * 5 + i * 0.7) % 1;
        ctx.fillStyle = `rgba(255,255,255,${(a * (1 - ph)).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(-84 - ph * 18 - i * 7, 4, 4.5 - i * 0.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-86, -4); ctx.lineTo(-120, -4); ctx.moveTo(-86, 8); ctx.lineTo(-108, 8); ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = OL;
      // 上翼：金翼身向左上张开（白中带+红尖），参考图同款配色
      ctx.fillStyle = '#f4c542'; ctx.strokeStyle = OL; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(24, -10); ctx.lineTo(-84, -40); ctx.lineTo(-62, -46); ctx.lineTo(18, -16); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#fbf7ee'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-14, -20); ctx.lineTo(-44, -30); ctx.stroke();
      ctx.strokeStyle = '#e05a4a'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(-74, -36.6); ctx.lineTo(-82, -38.6); ctx.stroke();
      ctx.lineCap = 'butt'; ctx.strokeStyle = OL; ctx.lineWidth = 2.5;
      // 高翘尾翼：金色+红顶
      ctx.fillStyle = '#f4c542';
      ctx.beginPath(); ctx.moveTo(-50, -12); ctx.lineTo(-70, -44); ctx.lineTo(-38, -14); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e05a4a';
      ctx.beginPath(); ctx.moveTo(-62, -30); ctx.lineTo(-70, -44); ctx.lineTo(-55, -29); ctx.closePath(); ctx.fill();
      // 水平尾板：白
      ctx.fillStyle = '#efe9da';
      ctx.beginPath(); ctx.moveTo(-66, -2); ctx.lineTo(-44, -4); ctx.lineTo(-42, 6); ctx.lineTo(-64, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      // 机身：奶白渐变流线舱
      const bd = ctx.createLinearGradient(0, -18, 0, 18);
      bd.addColorStop(0, '#fffdf6'); bd.addColorStop(0.55, '#f2ead8'); bd.addColorStop(1, '#d5c9b2');
      ctx.fillStyle = bd; ctx.strokeStyle = OL; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-64, -12);
      ctx.bezierCurveTo(-30, -19, 26, -19, 54, -14);
      ctx.bezierCurveTo(70, -11, 78, -5, 80, 0);
      ctx.bezierCurveTo(77, 9, 64, 15, 48, 16);
      ctx.bezierCurveTo(14, 19, -28, 18, -58, 13);
      ctx.quadraticCurveTo(-70, 11, -64, -12);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // 侧舷窗：一排圆蓝窗（尾段两颗露出）
      for (let i = 0; i < 5; i++) {
        const wx = -54 + i * 13;
        ctx.fillStyle = '#7cc4e8'; ctx.strokeStyle = '#4a90b8'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(wx, -2, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath(); ctx.arc(wx - 1.4, -3.4, 1.4, 0, Math.PI * 2); ctx.fill();
      }
      // 驾驶舱风挡：机头蓝玻璃大罩
      const ws = ctx.createLinearGradient(0, -28, 0, -12);
      ws.addColorStop(0, '#bfe9ff'); ws.addColorStop(1, '#58a8d8');
      ctx.fillStyle = ws;
      ctx.beginPath(); ctx.arc(50, -14, 11, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = OL; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(50, -14, 7, Math.PI * 1.15, Math.PI * 1.5); ctx.stroke();
      // 下翼：白翼身向左下张开（金中带+深金翼尖+红尖帽），参考图同款配色
      ctx.fillStyle = '#fbf7ee'; ctx.strokeStyle = OL; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(24, 2); ctx.lineTo(-84, 24); ctx.lineTo(-62, 32); ctx.lineTo(18, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-22, 8); ctx.lineTo(-26, 17); ctx.stroke();
      ctx.strokeStyle = '#e0a52e'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-58, 18); ctx.lineTo(-70, 21); ctx.stroke();
      ctx.strokeStyle = '#e05a4a'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-76, 22.2); ctx.lineTo(-82, 23.6); ctx.stroke();
      ctx.lineCap = 'butt'; ctx.lineWidth = 2.5; ctx.strokeStyle = OL;
      // 机头螺旋桨：金毂+红尖双叶狂转
      const hb = ctx.createRadialGradient(78, -2, 1, 78, 1, 6);
      hb.addColorStop(0, '#ffe9a8'); hb.addColorStop(1, '#e0a52e');
      ctx.fillStyle = hb; ctx.strokeStyle = OL; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(78, 1, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.save();
      ctx.translate(80, 1); ctx.rotate(t * 30);
      ctx.fillStyle = '#e05a4a';
      rrPath(ctx, -2.2, -21, 4.4, 42, 2); ctx.fill();
      ctx.rotate(Math.PI / 2);
      rrPath(ctx, -2.2, -21, 4.4, 42, 2); ctx.fill();
      ctx.fillStyle = 'rgba(224,90,74,0.18)';
      ctx.beginPath(); ctx.ellipse(0, 0, 6, 20, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore(); ctx.restore();
      }
      const skullOn = m._skullT > 0 && this._skullPhaseOn(CONFIG.THUNDER_SKULL_T - m._skullT);   // 天打雷劈：黑白骨架闪烁帧（亮帧换骨架画，暗帧露本体=本体↔骨架交替）
      if (skullOn) this._drawSkullDoudou(ctx, m.x, m.y, m.scale, m.boss, CONFIG.THUNDER_SKULL_T - m._skullT);
      else Pixel.drawSprite(ctx, spr, m.x, m.y, m.scale, m.flash, squash, this.px < m.x);
      if (m.beauty && this._tianguAlive() > 0) {        // 天狗护主金环：狗没清光=免伤肉眼可见（2026-12-09 用户拍）
        const t = performance.now() / 300;
        ctx.strokeStyle = `rgba(255,209,102,${(0.5 + 0.25 * Math.sin(t)).toFixed(3)})`; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(m.x, m.y - 12, 34 + Math.sin(t) * 3, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,159,107,0.3)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(m.x, m.y - 12, 45, 0, Math.PI * 2); ctx.stroke();
      }
      {   // 符元素染色 v2（2026-12-08 用户拍「完全看不出」加重）：本体剪影整片灌色 + 脚下色池——
        // 火灼烧=红 / 冰减速定身=蓝 / 毒掉血=绿 / 落雷=紫（短染0.4s）；多状态叠染
        const tints = [];
        if (m.burn) tints.push('#ff5a3c');
        if (m.chill || m.frozen) tints.push('#6ab4f0');
        if (m.poison) tints.push('#7de89a');
        if (m._eleTint) tints.push(m._eleTint.c);
        if (tints.length && !skullOn) {               // 骨架闪烁帧不叠染色剪影（会把本体精灵盖回骨架上）
          const flip = this.px < m.x;
          const pulse = 0.55 + Math.sin(performance.now() / 220) * 0.1;   // 呼吸明暗：活的染色不是死贴纸
          const a = tints.length > 1 ? 0.4 : pulse;
          for (const tc of tints) {
            ctx.save();
            ctx.globalAlpha = a;
            Pixel.drawTint(ctx, spr, tc, m.x, m.y, m.scale, flip);
            ctx.restore();
            const rgba = `rgba(${parseInt(tc.slice(1, 3), 16)},${parseInt(tc.slice(3, 5), 16)},${parseInt(tc.slice(5, 7), 16)},`;
            ctx.fillStyle = rgba + '0.45)';
            ctx.beginPath(); ctx.ellipse(m.x, m.y - 2, 14 * m.scale, 5.5 * m.scale, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = rgba + '0.85)';
            ctx.beginPath(); ctx.ellipse(m.x, m.y - 2, 7 * m.scale, 2.8 * m.scale, 0, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      // 血条贴在精灵头顶上方（按实际精灵高度偏移）；满血小怪不画，减少画面噪音
      const barY = m.y - spr.height * m.scale - 7;
      const w = 28 * (m.scale / 1.5);
      if (m.hp < m.maxHp || m.boss || m.miniboss) {
        ctx.fillStyle = '#10131f'; ctx.fillRect(m.x - w / 2, barY, w, 5);
        ctx.fillStyle = m.boss || m.miniboss ? '#ff9f6b' : '#ff6b81';
        ctx.fillRect(m.x - w / 2, barY, w * U.clamp(m.hp / m.maxHp, 0, 1), 5);
      }
      if (m.affix) {                                      // 精英字：怪名常显后让位到第二行
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe66d'; ctx.fillText('精英·' + m.affix, m.x, barY - 16);
      }
      const modeName = m.variant !== 'boss' ? DEBUT_NAMES[m.behavior || m.variant] : null;   // 特殊怪=模式名（与首见弹窗同源；水鱼精归队吐弹妖）
      if ((modeName || m.name) && !m.boss) {              // 怪名常显（用户定）：特殊怪红字模式名（变种加前缀），普通怪浅白精灵名
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = modeName ? '#ff6b81' : (isVar ? '#8a93a8' : '#dfe6ff');   // 特殊怪红名；普通怪本体白/换色变种灰蓝
        ctx.fillText(modeName ? (isVar ? '变种' : '') + modeName : m.name, m.x, barY - 5);
      }
      if (m.alertT > 0) {                                 // 仇恨标记：发现玩家
        ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ff6b81';
        ctx.fillText('!', m.x, barY - 18 - Math.sin(performance.now() / 60) * 2);
      }
      if (m.chill) {                                      // 玄冰减速标记：旋转蓝菱
        ctx.save();
        ctx.translate(m.x, barY - 12);
        ctx.rotate(performance.now() / 280);
        ctx.fillStyle = 'rgba(106,180,240,0.9)';
        ctx.fillRect(-4, -4, 8, 8);
        ctx.restore();
      }
      if (m === this.target && m.hp > 0) {                // 锁定标记：红色倒三角
        const ty2 = barY - 14 - Math.sin(performance.now() / 120) * 2;
        ctx.fillStyle = '#ff6b81';
        ctx.beginPath();
        ctx.moveTo(m.x, ty2 + 7); ctx.lineTo(m.x - 5, ty2); ctx.lineTo(m.x + 5, ty2);
        ctx.closePath(); ctx.fill();
      }
      {   // ---- 读招预警层（前摇/套路/妖盾/狂暴） ----
        const tw = performance.now();
        if (m.windup != null && m.windup > 0) {           // 近战抬手：红弧脉冲
          ctx.fillStyle = `rgba(255,80,80,${(0.22 + 0.28 * Math.abs(Math.sin(tw / 45))).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(m.x, m.y - 8, 16 * m.scale / 1.5 + 3, 0, Math.PI * 2); ctx.fill();
        }
        if (m.boss && m.pat && m.pat.type === 'ring') {   // 弹幕环：扩散红圈
          const p = 1 - m.pat.t / CONFIG.ROGUE.BOSS.windupRing;
          ctx.strokeStyle = `rgba(255,107,129,${(0.3 + 0.5 * p).toFixed(3)})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(m.x, m.y - 10, 26 + p * 95, 0, Math.PI * 2); ctx.stroke();
        } else if (m.boss && m.pat && m.pat.type === 'charge') {   // 冲锋：红色警示带
          ctx.save(); ctx.globalAlpha = 0.4 + 0.3 * Math.abs(Math.sin(tw / 40));
          ctx.strokeStyle = '#ff6b81'; ctx.lineWidth = 12; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(m.x, m.y - 10);
          ctx.lineTo(m.x + m.pat.ax * 200, m.y - 10 + m.pat.ay * 200); ctx.stroke();
          ctx.restore();
        } else if (m.boss && m.pat && m.pat.type === 'summon') {   // 召唤阵：紫圈呼吸
          ctx.strokeStyle = 'rgba(142,68,173,0.85)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(m.x, m.y - 10, 42 + Math.sin(tw / 90) * 6, 0, Math.PI * 2); ctx.stroke();
        }
        if (m.boss && m.bossPhase === 2) {                // 狂暴：周身红环
          ctx.strokeStyle = `rgba(255,107,129,${(0.28 + 0.12 * Math.sin(tw / 160)).toFixed(3)})`; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(m.x, m.y - 12, 30 * m.scale / 1.5 + 4, 0, Math.PI * 2); ctx.stroke();
        }
        if (m.bombFuse != null && m.bombFuse > 0) {       // 自爆引信：红闪 + 地上虚化爆圈（74=真实炸伤半径，边缘渐隐不给像素线）
          const pulse = Math.abs(Math.sin(tw / 55));
          const g2 = ctx.createRadialGradient(m.x, m.y, 12, m.x, m.y, 74);
          g2.addColorStop(0, `rgba(255,90,60,${(0.20 + 0.12 * pulse).toFixed(3)})`);
          g2.addColorStop(0.7, `rgba(255,90,60,${(0.08 + 0.06 * pulse).toFixed(3)})`);
          g2.addColorStop(1, 'rgba(255,90,60,0)');
          ctx.fillStyle = g2;
          ctx.beginPath(); ctx.arc(m.x, m.y, 74, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = `rgba(255,90,60,${(0.3 + 0.3 * pulse).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(m.x, m.y - 10, 22 * m.scale, 0, Math.PI * 2); ctx.fill();
        }
        if (m.sumW != null && m.sumW > 0) {               // 唤妖读条：紫圈
          ctx.strokeStyle = 'rgba(142,68,173,0.85)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(m.x, m.y - 10, 26 + Math.sin(tw / 90) * 4, 0, Math.PI * 2); ctx.stroke();
        }
        if (m.shieldT > 0) {                              // 妖盾：白环
          ctx.strokeStyle = 'rgba(230,240,255,0.75)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(m.x, m.y - 12, 18 * m.scale / 1.5 + 3, 0, Math.PI * 2); ctx.stroke();
        }
        if (m.ranged && m.aggroed && m.shootT < 0.35) {   // 远程吐息前摇：橙晕
          ctx.fillStyle = `rgba(255,170,90,${(0.28 + 0.25 * Math.abs(Math.sin(tw / 50))).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(m.x, m.y - 10, 14 * m.scale / 1.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      if (m.boss && m.bossName) {
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ff6b81'; ctx.fillText(`妖王 - ${m.bossName}`, m.x, barY - 5);
      }
      if (m.miniboss) {
        ctx.font = 'bold 11px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ff9f6b'; ctx.fillText('守关妖', m.x, barY - 5);
      }
    }
    // 鬼仆（鬼仙系随行：幽青环+血条）
    for (const n of this.minions) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(n.x, n.y - 2, 10 * n.scale, 3.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(155,232,216,0.45)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(n.x, n.y - 10, 14 * n.scale, 0, Math.PI * 2); ctx.stroke();
      const spr = Pixel.sprites[n.spr] || Pixel.sprites.mob_green;
      Pixel.drawSprite(ctx, spr, n.x, n.y, n.scale, n.flash, 1, this.px < n.x);
      if (n.hp < n.maxHp) {
        ctx.fillStyle = '#10131f'; ctx.fillRect(n.x - 13, n.y - spr.height * n.scale - 6, 26, 4);
        ctx.fillStyle = '#9be8d8'; ctx.fillRect(n.x - 13, n.y - spr.height * n.scale - 6, 26 * U.clamp(n.hp / n.maxHp, 0, 1), 4);
      }
    }
    // 弹丸
    ctx.fillStyle = '#c8a2ff';
    for (const b of this.bullets) { ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI * 2); ctx.fill(); }
    // 玩家
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(this.px, this.py - 2, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
    // 脚下翻滚回气环：冷却中贴地画进度弧，回气完成瞬间亮环微扩闪一下（2026-12-08 用户拍）
    if (this._dashCd > 0 || this._dashReadyT > 0) {
      ctx.save();
      ctx.translate(this.px, this.py - 2);
      ctx.scale(1, 0.45);
      if (this._dashCd > 0) {
        const prog = U.clamp(1 - this._dashCd / (this._dashCdMax || CONFIG.PLAYER.DASH_CD), 0, 1);
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,209,102,0.88)'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(0, 0, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog); ctx.stroke();
      } else {
        const q = 1 - this._dashReadyT / 0.35;
        ctx.strokeStyle = `rgba(255,230,109,${(0.9 * (1 - q)).toFixed(3)})`; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(0, 0, 17 + q * 8, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
    // 行走弹跳 + 攻击前冲 + 朝向翻转（静态占位图也有活气）
    const tNow = performance.now();
    const sq = this.moving ? 1 + Math.sin(tNow / 90) * 0.055 : 1 + Math.sin(tNow / 150) * 0.03;
    const [px0, py0] = this._heroPos(tNow);
    const accent = r.branch1 === 'gui' ? '#9be8d8' : '#ffd166';
    // 场上主角 = 二转流派形象 → 一转形象（符修/鬼仙） → 模式初始形象（modeUnit 归一烘版） → 兜底豆丁
    const mu = Assets.modeUnit || {};
    const heroSpr = (r.branch2 && (mu[(r.mode || 'normal') + '_' + r.branch2] || mu['normal_' + r.branch2]))
      || (r.branch1 && (mu[(r.mode || 'normal') + '_' + r.branch1] || mu['normal_' + r.branch1]))
      || (r.mode && mu[r.mode])
      || Pixel.sprites[r.cls + '_' + (r.mode || '')] || Pixel.sprites[r.cls];
    // 翻滚残影：画在光焰与本体后面，按存续时间自然淡出（仙二代三倍距拉出一长串）
    for (const g of this._dashGhosts) {
      const a = (1 - g.t / g.dur) * 0.48;
      if (a <= 0.02) continue;
      ctx.save();
      ctx.globalAlpha = a;
      Pixel.drawSprite(ctx, heroSpr, g.x, g.y, 1.3, 0, 1, g.face < 0);
      ctx.restore();
    }
    const aura = this._auraBuild(r, tNow);           // 主角光焰：贴身能量罩的底壳紧贴主角画在背后（绝不遮挡角色）；慧光/光柱的底层已在妖物之前画过，这里只给前景粒子用
    if ((Main.auraStyle || 'shield') === 'shield') this._drawAuraBack(ctx, px0, py0, aura, tNow);
    Pixel.drawSprite(ctx, heroSpr, px0, py0, 1.3, this.playerFlash, sq, this.face < 0);
    {   // 词缀CC状态标识：石化=灰锁+脚下石纹 / 减速=蓝滴（写在头顶，看得见才躲得掉）
      if (this.holdT > 0) {
        ctx.fillStyle = 'rgba(201,178,145,0.25)';
        ctx.beginPath(); ctx.ellipse(px0, py0 - 2, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#c9b291'; ctx.fillText('石化', px0, py0 - 46);
      } else if (this.slowT > 0) {
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#7fd0e8'; ctx.fillText('减速', px0, py0 - 46);
      }
    }
    // 挥砍动作：扇形刀光 + 残影刀身（0.22s 一整击）
    if (this.swingT > 0) {
      const p = 1 - this.swingT / 0.22;
      const sweep = U.lerp(this.swingA0, this.swingA1, Math.min(1, p * 1.4));
      const fade = 1 - p;
      ctx.save();
      ctx.translate(px0, py0 - 14);
      ctx.lineCap = 'round';
      {
        // 扇形刀光（新月填充，随刀扫开；特效×2：更亮更大）
        ctx.globalAlpha = 0.45 * fade;
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(0, 0, 44, this.swingA0, sweep, false);
        ctx.arc(0, 0, 10, sweep, this.swingA0, true);
        ctx.closePath(); ctx.fill();
        // 残影刀身 6 道（特效×2）
        for (let i = 6; i >= 1; i--) {
          ctx.globalAlpha = 0.20 * fade;
          this._drawBlade(ctx, sweep - i * 0.16, accent);
        }
        // 当前刀身（白刃 + 深色描边）
        ctx.globalAlpha = Math.min(1, fade * 1.6);
        this._drawBlade(ctx, sweep, '#f4f8ff');
        ctx.restore();
      }
    }
    this._drawAuraFront(ctx, px0, py0, aura, tNow);  // 主角光焰前景：薄边光轮廓+前掠火舌+蓝白闪电弧与电火花，人物正中完全清晰（慧光/光柱只剩升腾粒子）
    // 头顶标记：一眼认出自己的角色（按职业配色，上下浮动；75px立绘抬到头顶上方不贴脑门）
    const bob = Math.sin(performance.now() / 180) * 2.5;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(this.px, this.py - 78 + bob);
    ctx.lineTo(this.px - 5, this.py - 86 + bob);
    ctx.lineTo(this.px + 5, this.py - 86 + bob);
    ctx.closePath(); ctx.fill();
    // 技能定格时停：深暗压黑全场（压住背景与定格的妖物），主角拎回最亮层+暖金聚光+烈焰双环，随后粒子/火焰/符纸全在暗幕之上炸裂发光（2026-12-09 用户拍）
    if (this._skillStopT > 0 || this._castGlowT > 0) {
      const dimK = this._skillStopT > 0 ? 1 : U.clamp(this._castGlowT / 0.25, 0, 1);
      ctx.fillStyle = `rgba(4,4,14,${(0.70 * dimK).toFixed(3)})`;
      ctx.fillRect(-8, this.mapY - 8, W + 16, this.MH + 16);
      const gr = ctx.createRadialGradient(this.px, this.py - 18, 6, this.px, this.py - 18, 92);
      gr.addColorStop(0, `rgba(255,190,80,${(0.42 * dimK).toFixed(3)})`);
      gr.addColorStop(0.55, `rgba(255,95,40,${(0.18 * dimK).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(255,80,30,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(this.px, this.py - 18, 92, 0, Math.PI * 2); ctx.fill();
      Pixel.drawSprite(ctx, heroSpr, px0, py0, 1.3, 0, 1, this.face < 0);
      ctx.save();
      ctx.translate(this.px, this.py - 2);
      ctx.scale(1, 0.45);
      ctx.strokeStyle = `rgba(255,230,109,${((0.62 + 0.32 * Math.sin(performance.now() / 55)) * dimK).toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 22 + Math.sin(performance.now() / 70) * 4, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(255,96,48,${(0.75 * dimK).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // 粒子 / 光环 / 剑痕特效
    for (const p of this.parts) {
      if (p.scorch) continue;                           // 烧痕已在地表层画过
      const q = p.t / p.dur;
      ctx.globalAlpha = 1 - q;
      if (p.ring) {
        ctx.strokeStyle = p.color; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, U.lerp(p.r0, p.r1, q), 0, Math.PI * 2); ctx.stroke();
        if (p.color2) {
          ctx.strokeStyle = p.color2; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(p.x, p.y, U.lerp(p.r0, p.r1, q) * 0.7, 0, Math.PI * 2); ctx.stroke();
        }
      } else if (p.line) {
        ctx.strokeStyle = p.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke();
      } else if (p.slip) {                              // 独立纸弹幕（2026-12-01 用户拍动态）：脉冲爆发→末段衰减翻面摇摆坠落；轮廓清晰不糊团（无彗尾无光晕）
        const T = SkillFx.TINT[p.color] || SkillFx.TINT.gold;
        const BURST = 0.45;                             // 前 45% 行程=出膛冲刺段（速度快），之后动能衰减交给重力气流
        const q = p.t / p.dur;
        const qq = 1 - Math.pow(1 - q, 2);              // 推进 ease-out：刚射出猛冲，飞远后减速
        const tail = Math.max(0, (q - BURST) / (1 - BURST));   // 末段进度 0→1
        const drop = tail * tail * (p.drop || 8);       // 末段重力坠落
        const sway = Math.sin(q * 9 + p.ph) * (p.sway || 2) * tail;   // 末段气流摇摆
        const sx = U.lerp(p.x, p.tx, qq) + sway;
        const sy = U.lerp(p.y, p.ty, qq) - Math.sin(qq * Math.PI) * (p.arc || 8) + drop;
        const ang = Math.atan2(p.ty - p.y, p.tx - p.x) + Math.sin(q * 22 + p.ph) * 0.5 + tail * (p.ph - Math.PI) * 0.6;   // 末段随机偏转：错落分层轨迹交叉
        // 冲刺段短径向拖影：贴着弹体沿来路两道，出膛时最亮、随速度衰减（末段无拖影=动能没了）
        if (q < BURST) {
          ctx.save();
          ctx.strokeStyle = T.trail;
          for (let i = 2; i >= 1; i--) {
            const q2 = Math.max(0, qq - i * 0.085);
            const gx = U.lerp(p.x, p.tx, q2), gy = U.lerp(p.y, p.ty, q2) - Math.sin(q2 * Math.PI) * (p.arc || 8);
            ctx.globalAlpha = (1 - q / BURST) * 0.34 / i;
            ctx.lineWidth = (p.kind === 'bill' ? 4.5 : p.kind === 'die' ? 4 : 3) / i;
            ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(sx, sy); ctx.stroke();
          }
          ctx.restore();
        }
        // 本体：景深缩放（远小近锐）+ 淡远 + 随机翻面；实色+描边轮廓清晰（不融合成烟雾光晕）
        const dep = p.sc || 1;
        ctx.globalAlpha *= (p.al || 1);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang);
        const flip = (p.kind === 'bill' || p.kind === 'die') ? Math.cos(p.ph + q * p.fz * 6) : 1;   // 纸币/骰子随机翻面（侧视收成一条线）；符纸单面朱砂纹不翻
        const minF = p.kind === 'die' ? 0.5 : 0.08;   // 骰子翻到侧面至少留一半宽（纸是薄片可以收成线，骰子是块收成线就看不见了）
        const fz2 = Math.abs(flip) < minF ? (flip < 0 ? -minF : minF) : flip;
        ctx.scale(dep * fz2, dep);
        if (p.kind === 'bill') {                          // 氪佬弹幕：绿美钞（墨绿票身+浅绿内框+圆印）
          ctx.fillStyle = '#3f7a4e'; ctx.fillRect(-9, -5, 18, 10);
          ctx.strokeStyle = '#2c5a38'; ctx.lineWidth = 1; ctx.strokeRect(-9, -5, 18, 10);
          ctx.strokeStyle = '#a8d8b8'; ctx.lineWidth = 0.8; ctx.strokeRect(-6.6, -3.1, 13.2, 6.2);
          ctx.fillStyle = '#a8d8b8'; ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#2c5a38'; ctx.beginPath(); ctx.arc(0, 0, 1.2, 0, Math.PI * 2); ctx.fill();
        } else if (p.kind === 'die') {                    // DU狗弹幕：白骰子红点（中式骰子的四面），各自翻滚（2026-12-02 用户反馈「太小了看不到」：11px 放大到 18px、描边加粗、飞 0.3 秒）
          ctx.rotate(p.ph + q * p.fz);
          rrPath(ctx, -9, -9, 18, 18, 3);
          ctx.fillStyle = '#f4f6fb'; ctx.fill();
          ctx.strokeStyle = '#232030'; ctx.lineWidth = 1.3; ctx.stroke();   // （OUT 是 pixel.js 局部量，这里引不到=每帧炸画面，2026-12-01 用户手机实机抓到）
          ctx.fillStyle = '#d8283c';
          for (const [dxp, dyp] of [[-4.4, -4.4], [4.4, -4.4], [-4.4, 4.4], [4.4, 4.4]]) { ctx.beginPath(); ctx.arc(dxp, dyp, 2.3, 0, Math.PI * 2); ctx.fill(); }
        } else {
          ctx.fillStyle = T.slip; ctx.fillRect(-8, -4.5, 16, 9);
          ctx.strokeStyle = T.stroke; ctx.lineWidth = 1; ctx.strokeRect(-8, -4.5, 16, 9);
          ctx.fillStyle = '#e0453a';
          ctx.fillRect(-1.5, -4.5, 3, 9);                // 朱砂竖纹
          ctx.fillRect(-5, -2, 2, 2); ctx.fillRect(4, 1, 2, 2);   // 符点
        }
        ctx.restore();
      } else if (p.fire) {                              // 火圈：收拢火焰+亮核
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, U.lerp(p.r, p.r * 0.5, q), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,230,120,0.75)';
        ctx.beginPath(); ctx.arc(p.x, p.y, U.lerp(p.r * 0.45, p.r * 0.15, q), 0, Math.PI * 2); ctx.fill();
      } else if (p.spriteFx) {                          // 素材槽：fx_<id> 专属贴图（换素材流水线入口，缩放淡出）
        const s = 48 * (1 + q * 0.5);
        ctx.globalAlpha = (1 - q) * 0.95;
        Pixel.drawSprite(ctx, p.spr, p.x, p.y, s / Math.max(p.spr.width || 32, 1), 0);
        ctx.globalAlpha = 1;
      } else if (p.flame) {                             // 超赛3能量罩升腾气刃/电火星（锐利尖梭形，赛璐璐硬边无模糊）
        const s = p.size * (1 - q * 0.35), h = s * 3.4;
        if (p.spark) {                                  // 蓝白电火花：十字锐星
          ctx.strokeStyle = p.color; ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(p.x - s * 1.4, p.y); ctx.lineTo(p.x + s * 1.4, p.y);
          ctx.moveTo(p.x, p.y - s * 1.6); ctx.lineTo(p.x, p.y + s * 1.6);
          ctx.stroke();
        } else {                                        // 金色尖刺火刃：折线菱形尖刃
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - h);
          ctx.lineTo(p.x + s * 0.65, p.y - h * 0.22);
          ctx.lineTo(p.x, p.y + s * 0.6);
          ctx.lineTo(p.x - s * 0.65, p.y - h * 0.22);
          ctx.closePath(); ctx.fill();
        }
      } else {
        ctx.fillStyle = p.color;
        const s = p.size * (1 - q * 0.5);
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
    // ---- 天打雷劈顶层演出：粗雷+黑白骨架压在爆炸特效上面（骨架画在妖物层会被火光盖住——用户实测「骨骼没看到」，挪到最上层） ----
    for (const b of this._bolts) {
      const a = 1 - b.t / b.dur, flick = Math.floor(b.t * 48) % 2 === 0 ? 1 : 0.5;   // 电流抖闪（高频半亮）
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let i = 1; i < b.main.length; i++) {         // 主通道逐段三描：紫晕/淡紫身/白心，顶粗底细（参考图锥形）
        const t = i / (b.main.length - 1), k = 1.05 - t * 0.55;
        for (const [w, c, al] of [[16 * k, '#9e78ff', 0.3 * a], [6.5 * k, '#cdb6ff', 0.85 * a * flick], [2.6 * k, '#f4ecff', a * flick]]) {
          ctx.strokeStyle = c; ctx.globalAlpha = al; ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(b.main[i - 1][0], b.main[i - 1][1]);
          ctx.lineTo(b.main[i][0], b.main[i][1]);
          ctx.stroke();
        }
      }
      for (const br of b.branches) {                    // 分叉错峰放电：双描细通道
        if (b.t < br.delay) continue;
        for (const [w, c, al] of [[4, '#cdb6ff', 0.6 * a], [1.8, '#f4ecff', a * flick]]) {
          ctx.strokeStyle = c; ctx.globalAlpha = al; ctx.lineWidth = w;
          ctx.beginPath();
          for (const s of br.segs) { ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); }
          ctx.stroke();
        }
      }
      if (b.t < 0.12) {                                 // 落点白心闪
        ctx.globalAlpha = (1 - b.t / 0.12) * 0.9;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(b.x, b.y, 15 + (1 - b.t / 0.12) * 10, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore(); ctx.globalAlpha = 1;
    }
    for (const s of this._skulls) {                   // 黑白骨架在最上层闪（死体不在 mobs 里，单独走一层）
      const el = CONFIG.THUNDER_SKULL_T - s.t;
      if (this._skullPhaseOn(el)) this._drawSkullDoudou(ctx, s.x, s.y, s.scale, s.crown, el);
    }
    for (const b of this._hudieFx) {                  // 蝴蝶效应顶层演出：夜光蓝蝶飞落（2026-12-16 用户给发光蓝蝶参照图重画：前大后小两对翅+蓝芯白尖+恒定辉光，收拢薄翼光不灭；程序画零新素材）
      if (b.t < 0) continue;
      const p = Math.min(1, b.t / b.dur);
      const bx = b.x0 + (b.x1 - b.x0) * p + Math.sin(p * 9 + b.x0) * 5;                    // 扑棱左右小幅摆：真蝶飘忽感（2026-12-16 用户问「不规则还是直线」=直线改飘忽，纯表现层落点判定照旧）
      const by = b.y0 + (b.y1 - b.y0) * p - Math.sin(p * Math.PI) * 16 + Math.cos(p * 7 + b.x0) * 3;
      const wf = 0.3 + 0.7 * Math.abs(Math.sin(performance.now() / 26 + b.x0));   // 翅面开合系数：展开↔薄翼连续摆（参考图收拢帧薄成一线但光晕恒在）
      ctx.save();
      ctx.translate(bx, by);
      {   // 幽蓝辉光垫底（恒定，参照图那口夜光）
        const g = ctx.createRadialGradient(0, -3, 2, 0, -3, 20);
        g.addColorStop(0, 'rgba(90,180,255,0.42)');
        g.addColorStop(1, 'rgba(90,180,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, -3, 20, 0, Math.PI * 2); ctx.fill();
      }
      for (const s2 of [-1, 1]) {                     // 每侧两对翅：前翅大斜上、后翅小斜下，蓝芯渐深边
        const g1 = ctx.createLinearGradient(s2 * 10, -10, s2 * 3, 0);
        g1.addColorStop(0, '#9fe8ff'); g1.addColorStop(1, '#1e56c8');
        ctx.fillStyle = g1;
        ctx.beginPath();
        ctx.ellipse(s2 * 8 * wf, -5, 8.5 * wf + 1, 5.5, s2 * 0.5, 0, Math.PI * 2);
        ctx.fill();
        const g2 = ctx.createLinearGradient(s2 * 8, 6, s2 * 2, 2);
        g2.addColorStop(0, '#7cc8ff'); g2.addColorStop(1, '#17399e');
        ctx.fillStyle = g2;
        ctx.beginPath();
        ctx.ellipse(s2 * 6 * wf, 3.5, 6 * wf + 0.8, 4, s2 * -0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.85)';       // 翅面高光白点（参照图的碎光）
      ctx.beginPath(); ctx.ellipse(-6 * wf, -6, 1.6, 1.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(6 * wf, -6, 1.3, 0.9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#eaf7ff';                      // 身：细长白亮
      ctx.fillRect(-1.2, -9, 2.4, 15);
      ctx.strokeStyle = '#cfeeff'; ctx.lineWidth = 1; // 触角
      ctx.beginPath();
      ctx.moveTo(0, -9); ctx.lineTo(-3.5, -13);
      ctx.moveTo(0, -9); ctx.lineTo(3.5, -13);
      ctx.stroke();
      ctx.restore();
    }
    if (this._hookT > 0) {                              // 勾魂圈：站着不动的倒计时（满圈=掉1条命）
      const p = Math.min(1, this._hookT / 1.5);
      ctx.strokeStyle = p > 0.66 ? '#ff6b81' : '#c8a2ff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(this.px, this.py + 10, 16, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke();
    }
    // 飘字
    for (const f of this.floats) f.draw(ctx);
    ctx.restore();

    // 受伤红晕（不随震屏）
    if (this.bossIntro > 0) {                           // 妖王出场：黑幕压暗+立绘C位+名帖（先声夺人）
      const q = U.clamp(this.bossIntro / 2.0, 0, 1);
      ctx.fillStyle = `rgba(5,6,12,${(0.78 * q).toFixed(3)})`;
      ctx.fillRect(0, 0, W, CONFIG.LOGICAL_H);
      const boss0 = this.mobs.find(x => x.boss);
      if (boss0) {
        ctx.textAlign = 'center';
        const spr = Pixel.sprites[boss0.bossSlot] || Pixel.sprites[boss0.skin];
        if (spr) {                                      // 立绘 C 位：40 逻辑图×3.2≈128px 大图，脚下红光衬
          const gr = ctx.createRadialGradient(W / 2, 242, 10, W / 2, 242, 88);
          gr.addColorStop(0, `rgba(255,80,70,${(0.32 * (1 - q * 0.4)).toFixed(3)})`);
          gr.addColorStop(1, 'rgba(255,80,70,0)');
          ctx.fillStyle = gr; ctx.fillRect(W / 2 - 92, 152, 184, 180);
          Pixel.drawSprite(ctx, spr, W / 2, 242, 3.2);
        }
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = `rgba(255,150,120,${(0.4 + 0.6 * (1 - q)).toFixed(3)})`;
        ctx.fillText('—— 妖 王 出 阵 ——', W / 2, 332);
        ctx.font = 'bold 27px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = `rgba(255,236,240,${(0.45 + 0.55 * (1 - q)).toFixed(3)})`;
        ctx.fillText(boss0.bossName || '无名妖王', W / 2, 366);
        ctx.font = '11px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = 'rgba(200,162,255,0.8)';
        ctx.fillText(boss0.bossPhase === 2 ? '狂暴阶段 - 小心弹幕' : boss0.beauty ? '天狗不灭 - 仙女不伤' : '打倒它，这一关就过', W / 2, 388);
        ctx.textAlign = 'left';
      }
    }
    if (this.hurtFx > 0) {
      ctx.fillStyle = `rgba(255,60,80,${(0.22 * this.hurtFx).toFixed(3)})`;
      ctx.fillRect(0, this.mapY, W, this.MH);
    }
    if (this._hitDir && this.state === 'fight') {      // 受击方向指示（2026-12-19 阿澈第1轮）：主角四周朝凶手方向亮一道红弧，边淡边散开；时长 CONFIG.PLAYER.HIT_DIR_T
      const hd = this._hitDir, a = hd.a, rr = 34 + (1 - hd.t) * 10, [hx, hy] = this._heroPos(performance.now());
      ctx.save();
      ctx.translate(hx, hy);
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(255,70,95,${(0.95 * Math.min(1, hd.t * 1.8)).toFixed(3)})`;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, rr, a - 0.62, a + 0.62); ctx.stroke();
      ctx.strokeStyle = `rgba(255,226,140,${(0.9 * hd.t).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, rr, a - 0.3, a + 0.3); ctx.stroke();
      ctx.restore();
    }
    if (this._streak >= CONFIG.ROGUE.STREAK.showAt && this.state === 'fight') {   // 连斩计数：右上角顶栏正下方；每斩一只弹一下，窗口只剩最后一秒时闪（要断了，赶紧再斩）
      const SK = CONFIG.ROGUE.STREAK, st = this._streakStyle(this._streak), txt = `连斩 ×${this._streak}`;
      ctx.save();
      ctx.globalAlpha = this._streakT < 1 ? 0.45 + 0.55 * Math.abs(Math.sin(this._streakT * 14)) : 1;
      ctx.translate(W - 10, this.mapY + 20);
      const pop = 1 + 0.5 * this._streakPop;           // 出手那一下 1.5 倍缩回原大
      ctx.scale(pop, pop);
      ctx.font = `bold ${st.s}px "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 3; ctx.strokeStyle = this._streakPop > 0.6 ? '#ffffff' : 'rgba(0,0,0,0.75)';   // 弹的那一下描白边=「又斩到一只」
      ctx.strokeText(txt, 0, 0);
      ctx.fillStyle = st.c; ctx.fillText(txt, 0, 0);
      ctx.restore();
    }
    {   // 濒死红晕：血线三成以下持续脉动（过程感——危险是看得见的，不是突然力尽身陨）
      const rD = Rogue.run, mhD = Talents.maxHp(rD);
      if (this.state === 'fight' && rD.hp > 0 && rD.hp / mhD < 0.3) {
        const k = 1 - rD.hp / mhD / 0.3;              // 越接近死越浓
        const a = (0.10 + 0.09 * Math.sin(performance.now() / 220)) * (0.5 + k);
        ctx.fillStyle = `rgba(255,50,70,${a.toFixed(3)})`;
        ctx.fillRect(0, this.mapY, W, this.MH);
      }
    }

    // 横幅（超长关名自动两行居中+描边，防360宽竖屏左右裁字）
    if (this.banner) {
      const a = U.clamp(this.banner.t, 0, 1);
      const txt = this.banner.text || '';
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
      let lines = [txt];
      if (ctx.measureText(txt).width > W - 28) {
        const mid = Math.floor(txt.length / 2);
        let cut = -1, best = 999;
        for (let i = 3; i < txt.length - 3; i++) {
          if ('，： -—'.includes(txt[i]) && Math.abs(i - mid) < best) { best = Math.abs(i - mid); cut = i + 1; }
        }
        if (cut < 0) cut = mid;
        lines = [txt.slice(0, cut).trim(), txt.slice(cut).trim()];
      }
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = `rgba(10,12,22,${(0.85 * a).toFixed(3)})`;
      ctx.fillStyle = `rgba(255,107,129,${a.toFixed(3)})`;
      lines.forEach((ln, i) => {
        const ly = 292 + (i - (lines.length - 1) / 2) * 24;
        ctx.strokeText(ln, W / 2, ly, W - 24);
        ctx.fillText(ln, W / 2, ly, W - 24);
      });
      ctx.textAlign = 'left';
    }

    // 模式提示行：画在地图层之后（画早了会被地图底衬/贴图盖掉，震屏时也不例外）
    if (r.mode === 'lever') {
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#ff6b81';
      ctx.fillText(`收益结算 ×${Rogue.leverMult(r)}${r.contract ? ' - 已签「' + CONFIG.ROGUE.CONTRACTS[r.contract].name + '」' : ''}`, W - 10, 92);
      ctx.textAlign = 'left';
    }

    // ---- 底栏 ----
    ctx.fillStyle = '#12141f'; ctx.fillRect(0, this.mapY + this.MH, W, CONFIG.LOGICAL_H - this.mapY - this.MH);
    // 引爆全屏强闪光（盖在暗幕与烈焰之上、古风大字之下，刚炸瞬间暖白强闪→炽金余光，2026-12-09 用户拍）
    if (this._blastFlash > 0) {
      const fq = U.clamp(this._blastFlash / 0.42, 0, 1);
      ctx.save();
      ctx.fillStyle = `rgba(255,244,214,${(0.56 * fq * fq).toFixed(3)})`;
      ctx.fillRect(0, this.mapY, W, this.MH);
      const fg = ctx.createRadialGradient(this.px, this.py - 14, 10, this.px, this.py - 14, 175);
      fg.addColorStop(0, `rgba(255,252,230,${(0.88 * fq).toFixed(3)})`);
      fg.addColorStop(0.45, `rgba(255,140,45,${(0.48 * fq).toFixed(3)})`);
      fg.addColorStop(1, 'rgba(255,70,25,0)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, this.mapY, W, this.MH);
      ctx.restore();
    }
    // 古风楷体大字（定格时停砸落居中，霞鹜文楷+浓墨朱红双描边+白金炽橙渐变，2026-12-09 用户拍；台词按人物分流：散修/邪修「看好，这爆炸会很帅」/仙二代「仙生，易如反掌」）
    if (this._castTitleT > 0) {
      const castTxt = this._castTitleTxt || '看好，这爆炸会很帅';
      const el = 2.00 - this._castTitleT;
      const sc = el < 0.16 ? 1.75 - 0.75 * (1 - Math.pow(1 - el / 0.16, 3))
        : el < 0.24 ? 1 + 0.06 * Math.sin(((el - 0.16) / 0.08) * Math.PI) : 1;
      const al = el < 0.06 ? el / 0.06 : (this._castTitleT < 0.35 ? this._castTitleT / 0.35 : 1);
      const rise = this._castTitleT < 0.35 ? (1 - this._castTitleT / 0.35) * 14 : 0;
      const ty = this.mapY + 124 - rise;
      const titleFont = (typeof MenuUI !== 'undefined' && MenuUI.PAL && MenuUI.PAL.TITLE) || '"LXGW WenKai","KaiTi","SimSun",serif';
      ctx.save();
      ctx.globalAlpha = U.clamp(al, 0, 1);
      // 背后书法横带（左右渐隐暗红墨底 + 细金边线）
      const bg = ctx.createLinearGradient(0, ty, W, ty);
      bg.addColorStop(0, 'rgba(18,6,8,0)');
      bg.addColorStop(0.18, 'rgba(26,8,10,0.72)');
      bg.addColorStop(0.82, 'rgba(26,8,10,0.72)');
      bg.addColorStop(1, 'rgba(18,6,8,0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, ty - 27, W, 50);
      const lg = ctx.createLinearGradient(0, ty, W, ty);
      lg.addColorStop(0, 'rgba(255,210,100,0)');
      lg.addColorStop(0.22, 'rgba(255,210,100,0.78)');
      lg.addColorStop(0.78, 'rgba(255,210,100,0.78)');
      lg.addColorStop(1, 'rgba(255,210,100,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, ty - 27, W, 1.5);
      ctx.fillRect(0, ty + 22, W, 1.5);
      // 楷体大字本体
      ctx.translate(W / 2, ty);
      ctx.scale(sc, sc);
      ctx.font = `bold 30px ${titleFont}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(255,140,40,0.85)';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(14,4,6,0.94)';
      ctx.strokeText(castTxt, 0, 0);
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2.4; ctx.strokeStyle = '#8b1e16';
      ctx.strokeText(castTxt, 0, 0);
      const tg = ctx.createLinearGradient(0, -16, 0, 16);
      tg.addColorStop(0, '#fff9e6');
      tg.addColorStop(0.45, '#ffd86b');
      tg.addColorStop(1, '#ff7b2e');
      ctx.fillStyle = tg;
      ctx.fillText(castTxt, 0, 0);
      ctx.restore();
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
    }
    if (Main._dbg && !this.modal && this.state === 'fight') {   // 调试面板（2026-12-09 用户拍「增加个调试模式」）：仅 ?debug=layer=N 进的局显示
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'left';
      ctx.fillStyle = '#6f7590';
      ctx.fillText('调试 关' + this.cfg.layer + ' 波' + Rogue.run.wave + (Rogue.run.branch2 ? ' - ' + (CONFIG.BRANCH.FU_NAME.taoist[Rogue.run.branch2] || '') : ''), 8, 104);
      [['附火', 'dbg_fire'], ['附冰', 'dbg_ice'], ['附毒', 'dbg_poison'], ['附雷', 'dbg_thunder'], ['转职', 'dbg_branch']].forEach(([s, id], i) =>
        UI.button(ctx, 8, 110 + i * 24, 62, 20, s, { id, size: 10, color: '#3a3f5c' }));
      [['灵力满', 'dbg_shenli'], ['升级', 'dbg_lv'], ['清场', 'dbg_wipe'], ['回满', 'dbg_heal'], ['步就绪', 'dbg_dash']].forEach(([s, id], i) =>
        UI.button(ctx, 76, 110 + i * 24, 62, 20, s, { id, size: 10, color: '#3a3f5c' }));
    }
    if (Rogue.run._tutorial && !this.modal) {         // 教学关：四步清单挂左上，练成一项勾一项；跳过钮右上常驻（2026-12-08 用户拍「让玩家熟练四种操作，有跳过教学关卡的选项」）
      const T = Rogue.run._tut || {};
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'left';
      [
        ['轻点空地 - 走过去', T.tap],
        ['按住拖一下 - 走一段', T.drag],
        ['拖远一点松手 - 闪身步', T.roll],
        ['按住不动半秒 - 放技能', T.cast],
      ].forEach(([s, ok], i) => {
        ctx.fillStyle = ok ? '#7fce9e' : '#ffe66d';
        ctx.fillText((ok ? '✓ ' : '□ ') + s, 12, 138 + i * 20);   // y138 起：让开顶栏说明句（y110 一带，目检撞行改）
      });
      UI.button(ctx, W - 88, 84, 80, 28, '跳过教学', { id: 'tutSkip', size: 11, color: '#3a3f5c' });
    }
    UI.button(ctx, 8, 586, 80, 40, '装备', { id: 'eqBtn', size: 12 });   // 底栏直跳装备页（2026-12-03 用户拍「把挂机改成装备，再加个宝物」）
    UI.button(ctx, 96, 586, 80, 40, '宝物', { id: 'trBtn', size: 12 });   // 宝物页=宝物槽+心法+功法（2026-12-04 用户拍底栏四钮：装备/宝物/行囊/必杀技）
    UI.button(ctx, 184, 586, 80, 40, '行囊', { id: 'bagBtn', size: 12 });   // 行囊页=道具+使用
    {   // 必杀技钮（2026-12-02 用户令：钮名「灭杀」改「必杀」；12-04 四钮口径跟用户写法=必杀技）：奇石集满点亮（金色脉动），终关妖王不吃这套
      const rw = Rogue.run, ready = this.state === 'fight' && !this.bossWave &&
        (rw.stoneHave || 0) >= (rw.stoneNeed || 999);
      const pulse = ready && Math.floor(performance.now() / 260) % 2 === 0;
      UI.button(ctx, 272, 586, 80, 40, ready ? '必杀！' : `必杀技 ${rw.stoneHave || 0}/${rw.stoneNeed || 4}`, { id: 'ultBtn', enabled: ready, color: ready ? '#8a6a1f' : '#3a3f5c', size: ready ? 12 : 10, border: pulse ? '#ffe66d' : undefined });   // 灰钮脸上带奇石进度=点不动的理由（2026-12-03 老周第9轮：全程灰着不知道差多少）
    }
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#6f7590';
    ctx.fillText(this.state === 'clear' ? '点卡进下一关'
      : this.cfg.layer <= 2 ? (this.idle ? `挂机保命走位 - 伤害×${CONFIG.ROGUE.IDLE_DMG_MULT}`
                                          : '点击移动 - 拖曳闪身步 - 长按放技能 - 攻击全自动')
      : this.idle ? `挂机保命走位：伤害×${CONFIG.ROGUE.IDLE_DMG_MULT} - 拖曳闪身步即接管`
      : '点击移动 - 拖曳闪身步 - 长按放技能 - 攻击全自动', W / 2, 636);   // 2026-12-08 用户逐字定名「闪身步」+句式「点击移动/拖曳」
    ctx.textAlign = 'left';
    if (inDebt) {                                     // 透支整句：底栏上方常驻小牌（功德栏只挂红短标「透支」，黑带高度塞不下整句）；原来贴在栏内 y594，正好盖住必杀钮面（198,586,86,40），DU狗局灰钮糊成看不清的叠影（2026-12-03 老周盲测：操作员看成「永字钮」）→ 挪到栏顶上沿；2026-12-04 A拍：牌面带上利息规则（每波扣1条命，进场先亮牌）
      ctx.fillStyle = 'rgba(18,20,31,0.85)'; ctx.fillRect(50, 566, 296, 18);   // 牌面 12-05 加宽加高字：原来 9px 字挤在 186 宽里，老周两轮都说读不清（12px 那句微软雅黑实测宽 235.6，牌宽 252 两边各留 8 像素）；12-13 句首加「第6波起」后实测宽 278.7 装不下，牌往左加宽到 296（右沿 346 和字的位置不动，字右对齐、左边留 17）
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#ff6b81';
      ctx.fillText('透支 - 第6波起每波心魔反噬1条命 - 恢复道具不可用', 346, 580);   // 2026-12-13 用户拍：前 5 波免息（见 _debtInterest），牌面照实写「第6波起」——原先从第 1 波就挂着「每波…1条命」，跟实际扣的对不上；第16波起翻倍照旧不写进这句（浮字按实扣数报）
      ctx.textAlign = 'left';
    }

    // ---- 天降奇石 ----
    if (this.stone) {
      const st = this.stone, ST = CONFIG.ROGUE.STONE;
      if (st.phase === 'warn') {                      // 落点预告：金圈从大往小收拢（好事的预警也用同一套视觉语言）
        const p = Math.max(0, 1 - st.t / ST.warnT);
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.arc(st.x, st.y, 12 + 26 * p, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      } else {
        const blink = st.t > ST.liveT - 2 && Math.floor(st.t * 6) % 2 === 0;   // 剩两秒闪烁提醒
        ctx.globalAlpha = blink ? 0.35 : 1;
        const glow = ctx.createRadialGradient(st.x, st.y, 2, st.x, st.y, 26);
        glow.addColorStop(0, 'rgba(255,209,102,0.5)'); glow.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(st.x, st.y, 26, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd166';                    // 金字塔形奇石
        ctx.beginPath(); ctx.moveTo(st.x, st.y - 14); ctx.lineTo(st.x + 11, st.y); ctx.lineTo(st.x, st.y + 12); ctx.lineTo(st.x - 11, st.y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff2c8';
        ctx.beginPath(); ctx.moveTo(st.x, st.y - 7); ctx.lineTo(st.x + 5, st.y); ctx.lineTo(st.x, st.y + 6); ctx.lineTo(st.x - 5, st.y); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    for (const h of this._rotPuddles) {                 // 腐烂妖尸沼：烂泥滩（踩=2心/0.5s，特殊怪伤翻倍）
      const a = Math.min(1, h.t / 0.8);
      ctx.fillStyle = 'rgba(96,116,46,' + (0.5 * a) + ')';
      ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r, h.r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(58,74,26,' + (0.45 * a) + ')';
      ctx.beginPath(); ctx.ellipse(h.x - h.r * 0.2, h.y - 3, h.r * 0.6, h.r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(154,176,80,' + (0.7 * a) + ')'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r, h.r * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(190,214,120,' + (0.6 * a) + ')';
      for (const [bx, by, br] of [[-0.4, 0.1, 2.5], [0.3, -0.15, 1.8], [0.05, 0.25, 1.4]]) {
        ctx.beginPath(); ctx.arc(h.x + h.r * bx, h.y + h.r * by, br, 0, Math.PI * 2); ctx.fill();
      }
    }
    // ---- v9 关卡机制绘制：预警圈/毒沼/冲撞瞄线 ----
    for (const h of this.hazards) {
      if (h.t < h.tele) {                               // 预警：虚化光斑往里收（边缘渐隐不给像素线，用户令：别让人贴线卡距离）
        const p = h.t / h.tele;
        if (h.kind === 'meteor') {
          const R2 = h.r + 10;                          // 真实伤害半径（圈内+10都算中），虚化圈直接画准它
          const rr = R2 * (1.3 - 0.3 * p);
          const g = ctx.createRadialGradient(h.x, h.y, rr * 0.15, h.x, h.y, rr);
          g.addColorStop(0, 'rgba(255,107,129,0.20)');
          g.addColorStop(0.6, 'rgba(255,107,129,0.10)');
          g.addColorStop(1, 'rgba(255,107,129,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(h.x, h.y, rr, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,107,129,0.28)'; ctx.lineWidth = 6;   // 极淡粗描当呼吸边，无硬虚线
          ctx.beginPath(); ctx.arc(h.x, h.y, rr, 0, Math.PI * 2); ctx.stroke();
        } else if (h.kind === 'thunder') {            // 天打雷劈预警：紫白收拢圈（雷系色相=五雷紫染家族，跟陨石橙红一眼分清）
          const R2 = h.r + 10;
          const rr = R2 * (1.3 - 0.3 * p);
          const g = ctx.createRadialGradient(h.x, h.y, rr * 0.15, h.x, h.y, rr);
          g.addColorStop(0, 'rgba(200,162,255,0.22)');
          g.addColorStop(0.6, 'rgba(200,162,255,0.11)');
          g.addColorStop(1, 'rgba(200,162,255,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(h.x, h.y, rr, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(200,162,255,0.30)'; ctx.lineWidth = 6;   // 呼吸边=陨石同款结构
          ctx.beginPath(); ctx.arc(h.x, h.y, rr, 0, Math.PI * 2); ctx.stroke();
          if (h.t >= h.tele - 0.3 && Math.floor(h.t * 20) % 2 === 0) {   // 末0.3秒闪两下小雷叉：要落了
            ctx.strokeStyle = '#f0e6ff'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(h.x - 7, h.y - 10); ctx.lineTo(h.x + 6, h.y + 8); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(h.x + 6, h.y - 10); ctx.lineTo(h.x - 7, h.y + 8); ctx.stroke();
          }
        } else {
          ctx.strokeStyle = '#7de89a';
          ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
          ctx.beginPath(); ctx.arc(h.x, h.y, h.r * (1.6 - 0.6 * p), 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(125,232,154,0.10)';
          ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill();
        }
        if (h.kind === 'meteor' && h.t >= h.tele - 0.35) {   // 末0.35秒：陨石本体从画面上方砸下来（用户令补落石）
          const fp = (h.t - (h.tele - 0.35)) / 0.35;
          const top = this.mapY - 40;
          const ry = top + (h.y - top) * fp * fp;              // 平方=加速下坠
          ctx.strokeStyle = 'rgba(255,159,107,0.55)'; ctx.lineWidth = 3;   // 火尾
          ctx.beginPath(); ctx.moveTo(h.x, ry - 54 * (1 - fp) - 12); ctx.lineTo(h.x, ry - 8); ctx.stroke();
          ctx.fillStyle = '#4a3226';                                     // 陨石本体
          ctx.beginPath(); ctx.arc(h.x, ry, 9, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ff9f6b';                                     // 火头
          ctx.beginPath(); ctx.arc(h.x, ry + 3, 5, 0, Math.PI * 2); ctx.fill();
        }
      } else if (h.kind === 'poison' && h.live > 0) {
        ctx.fillStyle = 'rgba(125,232,154,0.16)';
        ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#7de89a'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.stroke();
      }
    }
    for (const m of this.mobs) {
      if (m._chPh === 'aim') {                          // 冲撞妖瞄线：它在告诉你它要冲哪
        const dx = this.px - m.x, dy = this.py - m.y, l = Math.hypot(dx, dy) || 1;
        ctx.strokeStyle = 'rgba(255,107,129,0.7)'; ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x + dx / l * 200, m.y + dy / l * 200); ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    if (this.modal) this._drawModal(ctx);

    // ---- 必杀技仙人切屏（2026-12-10 用户令「仙人立绘+仙人抚我顶，结发授长生」，时长跟技能切屏一样=2.00s）：0.16s 快进 + 稳停 + 0.32s 淡出，画在弹窗之上——清屏的击杀经验常当场升级弹心法，爽感画面不许被挡 ----
    if (this._wipeCutT > 0) {
      const art = this._xianCard();
      const T = 2.00, tt = T - this._wipeCutT;        // tt=已进行秒数
      const q = this._wipeCutT / T;
      ctx.save();
      ctx.globalAlpha = Math.min(1, tt / 0.16, this._wipeCutT / 0.32);   // 快进慢出
      const bh = 192, by = 200;
      ctx.fillStyle = '#0b0d16'; ctx.fillRect(0, by, CONFIG.LOGICAL_W, bh);
      if (art) ctx.drawImage(art, 0, by, CONFIG.LOGICAL_W, bh);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166'; ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
      ctx.fillText('天 降 奇 石', 250, by + 44);
      ctx.fillStyle = '#fff2c8'; ctx.font = 'bold 23px "Noto Serif SC","KaiTi","Microsoft YaHei",serif';
      ctx.fillText('仙人抚我顶', 250, by + 92);
      ctx.fillText('结发授长生', 250, by + 130);
      ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 2; ctx.strokeRect(3, by + 3, CONFIG.LOGICAL_W - 6, bh - 6);
      ctx.restore();
      ctx.textAlign = 'left';
    }

    // ---- 技能立绘切屏（2026-12-03 用户定「屏幕左下角横飞个立绘出来」；2026-12-09 用户拍：散修超英落地/仙二代败家躺车/邪修磕头动图）：长按放技能时小横条从左下角滑进停一拍再滑出，战斗不停不等；必杀切屏在场时让位 ----
    if (!(this._wipeCutT > 0) && this._skillCutT > 0) {
      const art = (Rogue.run.mode === 'lever' && Assets.modeArt.lever_kowtow) ? this._kowtowCard() : this._wipeArt(Rogue.run.cls, '_land');
      const T = 2.00, tt = T - this._skillCutT;         // tt=已进行秒数（0.22s 快滑入 + 1.46s 稳停 + 0.32s 滑出）
      const eo = t => 1 - Math.pow(1 - t, 3), ei = t => t * t * t;
      let sx, al = 1;
      if (tt < 0.22) { sx = -232 + eo(tt / 0.22) * 240; al = Math.min(1, tt / 0.07); }   // 从左外快滑入
      else if (tt < 1.68) sx = 8;                                                        // 稳停 1.46 秒看清动作与大字
      else { sx = 8 + ei((tt - 1.68) / 0.32) * 260; al = Math.max(0, 1 - (tt - 1.68) / 0.26); }   // 向右滑出
      const bw = 232, bh = 124, by = 424;
      ctx.save();
      ctx.globalAlpha = al * 0.95;
      if (art) ctx.drawImage(art, sx, by, bw, bh);
      ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 1.5;
      ctx.strokeRect(sx + 1, by + 1, bw - 2, bh - 2);
      ctx.restore();
    }
  }

  _drawDebut(ctx) {                                   // 新妖首见弹窗：立绘+一句机制
    const W = CONFIG.LOGICAL_W, M = this.modal;
    const w = 300, h = 250, x = (W - w) / 2, y = 190;
    ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#c8a2ff'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
    ctx.fillText('场上出现新的妖怪', W / 2, y + 34);
    const spr = Pixel.sprites[M.skin] || Pixel.sprites['mob_' + M.variant] || Pixel.sprites.mob_green;
    Pixel.drawSprite(ctx, spr, W / 2, y + 100, 2.4);
    ctx.font = 'bold 15px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
    ctx.fillText('【' + M.name + '】', W / 2, y + 158);
    ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
    ctx.fillText(M.hint, W / 2, y + 182, w - 30);
    UI.button(ctx, x + 80, y + h - 48, w - 160, 34, '知道了', { id: 'db_ok' });
    ctx.textAlign = 'left';
  }

  _drawModal(ctx) {
    const W = CONFIG.LOGICAL_W, M = this.modal;
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, CONFIG.LOGICAL_H);
    ctx.textAlign = 'center';
    if (M.kind === 'tutask') {                        // 教学关进门问（2026-12-08 用户拍）
      const w = 280, h = 176, x = (W - w) / 2, y = 200;
      UI.panel(ctx, x, y, w, h, { border: '#4a4166', corner: '#c8a2ff', color1: '#181c32' });
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      ctx.fillText('先过一遍教学关？', W / 2, y + 42);
      ctx.font = '13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8ccd8';
      ctx.fillText('不刷妖物，练熟四种操作', W / 2, y + 70);
      ctx.fillText('大概半分钟，随时能跳过', W / 2, y + 92);
      UI.button(ctx, x + 20, y + h - 46, 112, 34, '练一遍', { id: 'tutGo', color: '#1f6f43', border: '#7fce9e' });
      UI.button(ctx, x + w - 132, y + h - 46, 112, 34, '直接开打', { id: 'tutSkip', color: '#3a3f5c' });
      return;
    }
    if (M.kind === 'tip') {                           // 教学定格弹窗：一条一条出，点「确定」才走
      const rows = [];
      {   // 断行优先按「-」拆段（别把词拆断），超长段再硬切；先算行数再定框高，4行不压底钮
        const segs = (M.texts[0] || '').split(' - ');
        let cur = '';
        for (let s of segs) {
          while (s.length > 13) {           // 断行优先找空格（2026-11-27 怂恿tip逐字稿用空格不用·，别把「邪道人人如龙」拆断）；无空格退回硬切
            let cut = 13;
            const sp = s.lastIndexOf(' ', 13);
            if (sp > 3) cut = sp;
            rows.push(s.slice(0, cut));
            s = s.slice(cut);
            if (s[0] === ' ') s = s.slice(1);
          }
          if (cur && (cur + ' - ' + s).length > 13) { rows.push(cur); cur = s; }
          else cur = cur ? cur + ' - ' + s : s;
        }
        if (cur) rows.push(cur);
      }
      const w = 280, h = rows.length >= 4 ? 192 : 168, x = (W - w) / 2, y = 210;
      UI.panel(ctx, x, y, w, h, { border: '#4a4166', corner: '#c8a2ff', color1: '#181c32' });
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
      ctx.fillText('提示', W / 2, y + 34);
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      rows.slice(0, 4).forEach((rw, ln) => ctx.fillText(rw, W / 2, y + 64 + ln * 22));
      if (M.confirmBet) {                             // 转投DU狗二次确认（2026-12-03 用户拍「再询问一次」）：转DU狗=接约转档；不转了=留平民局接着打
        UI.button(ctx, x + 20, y + h - 46, 112, 34, '转邪修', { id: 'tipBetGo', color: '#7a4a2a', border: '#ff9f6b' });
        UI.button(ctx, x + w - 132, y + h - 46, 112, 34, '不转了', { id: 'tipBetNo', color: '#1f6f43', border: '#7fce9e' });
      } else if ((M.texts[0] || '').indexOf('修仙的钱我出了') >= 0) {   // 怂恿offer双钮：邪道人人如龙=接「钱我出了」的约转投读狗；我是正道的光=婉拒继续平民（2026-11-27 用户逐字亲点）
        UI.button(ctx, x + 20, y + h - 46, 112, 34, '开启邪修', { id: 'tipBet', color: '#7a4a2a', border: '#ff9f6b' });
        UI.button(ctx, x + w - 132, y + h - 46, 112, 34, '继续散修', { id: 'tipOk', color: '#1f6f43', border: '#7fce9e' });
      } else {
        UI.button(ctx, W / 2 - 60, y + h - 46, 120, 34, '确定', { id: 'tipOk', color: '#1f6f43', border: '#7fce9e' });
      }
    } else if (M.kind === 'branch1' || M.kind === 'branch2') {
      const is1 = M.kind === 'branch1';
      const r0 = Rogue.run;
      const opts = is1
        ? ['fu', 'gui'].map(k => ({ id: k, ...CONFIG.BRANCH.B1[k] }))
        : CONFIG.BRANCH.SCHOOLS[r0.branch1];
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      ctx.fillText(is1 ? '一 转 - 择 路' : '二 转 - 择 流 派', W / 2, 120);
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      ctx.fillText(is1 ? '十层悟道，路定终身' : '三十层大成，流派定生死', W / 2, 140);
      const n = opts.length, cw = n === 2 ? 136 : 104, gap = 10;
      const x0 = (W - (n * cw + (n - 1) * gap)) / 2;
      opts.forEach((o, i) => {
        const x = x0 + i * (cw + gap), y = 160, h = 270;
        UI.button(ctx, x, y, cw, h, ' ', { id: (is1 ? 'b1_' : 'b2_') + o.id, color: '#2b3050' });
        ctx.fillStyle = o.color; ctx.fillRect(x + 4, y + 4, cw - 8, 3);       // 流派色条
        ctx.font = `bold ${n === 2 ? 16 : 14}px "Microsoft YaHei", sans-serif`; ctx.fillStyle = '#fff';
        ctx.fillText(o.name, x + cw / 2, y + 32);
        // 新转职形象预览（2026-12-09 用户拍「转职都应该更换形象，让人明显感觉到变化和成就感」）：选之前就能一眼看见新装扮
        const art = Assets.modeArt && (Assets.modeArt[(r0.mode || 'normal') + '_' + o.id] || Assets.modeArt['normal_' + o.id]);
        if (art) {
          const boxH = 112, boxW = cw - 16, cx = x + cw / 2, cy = y + 98;
          const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, boxH * 0.5);
          rg.addColorStop(0, o.color + '44'); rg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx, cy, boxH * 0.5, 0, Math.PI * 2); ctx.fill();
          const iw = art.naturalWidth || art.width || 480, ih = art.naturalHeight || art.height || 640;
          const sc = Math.min(boxW / iw, boxH / ih);
          ctx.drawImage(art._bm || art, cx - iw * sc / 2, y + 42 + (boxH - ih * sc) / 2, iw * sc, ih * sc);
        }
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
        const dtext = (is1 ? CONFIG.BRANCH.B1[o.id].desc[r0.cls] : o.desc) || '';
        const lim = n === 2 ? 9 : 7;
        UI.chunk(dtext, lim).forEach((ln, li) => ctx.fillText(ln, x + cw / 2, y + 174 + li * 16));
        ctx.font = 'bold 11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = o.color;
        ctx.fillText('轻触转职', x + cw / 2, y + h - 14);
      });
    } else if (M.kind === 'talent') {
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      ctx.fillText('悟得心法 - 选一个', W / 2, 120);
      if (this.idle) {
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText('挂机已暂停 - 心法需你亲手定夺', W / 2, 140);
      }
      M.picks.forEach((t0, i) => {
        const t = Talents.tview(t0, Rogue.run);         // 成长天赋：显示当前阶段名/阶/描述
        const x = 24 + i * 106, y = 170, w = 100, h = 148;   // 卡片压矮且三张等高（2026-12-02 用户令）：按内容最多的成长卡定高，普通卡留白，底部对齐
        const tcv = t.tier !== undefined ? Talents.tierColor(t.tier) : '#ffe66d';   // 七彩档流动光效
        UI.button(ctx, x, y, w, h, ' ', { id: 'talent' + i, color: '#2b3050' });
        ctx.fillStyle = tcv; ctx.fillRect(x + 4, y + 4, w - 8, 3);       // 品阶色条（白绿蓝紫金红）
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = tcv;
        {   // 体系呈现槽1（批1-6）：阶名后缀「·」+系名单字（2.3 裁决：不用线名——线名是觉醒词）——「白阶·刃」「绿阶 ★·术」；抽卡瞬间=体系认知时刻
          const sysK = t0.id ? Talents.sysOf(t0.id) : null;
          if (t.tier !== undefined) ctx.fillText(Talents.TIERS[t.tier] + '阶' + (t0.growth ? ' ★' : '') + (sysK ? '·' + Talents.SYS[sysK].sys : ''), x + w / 2, y + 22);
        }
        ctx.font = 'bold 20px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff';
        ctx.fillText(t.cls ? `${Talents.CLS_TAG[t.cls]}·${t.name}` : t.name, x + w / 2, y + 52);
        ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
        const vals = Talents.cardText(t0, Rogue.run);   // 卡面说实话：只写选了之后的实际总量（2026-12-02 用户令：描述行与终关行冗余，退役）
        const wrap = (text, x0, y0, font, color) => {   // 定值/成长天赋的描述：约 7 字一行（数字/英文一整块不拆，2026-12-07 用户拍「修」；原逐字硬切「冷却 +30」「%」）
          ctx.font = font; ctx.fillStyle = color;
          UI.chunk(text, 7).forEach((t, i) => ctx.fillText(t, x0, y0 + i * 16));
        };
        if (t0.growth) {                                // 成长天赋：与普通固定天赋区分——当前阶段效果 + 标终形态（用户令 2026-12-02）
          wrap(t.desc, x + w / 2, y + 74, 'bold 12px "Microsoft YaHei", sans-serif', '#ffd166');
          ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
          ctx.fillText('终形态', x + w / 2, y + 108);
          wrap(t0.gvals[4], x + w / 2, y + 122, '10px "Microsoft YaHei", sans-serif', '#c8a2ff');   // 终形态值单独一行换行，不用 maxWidth 硬压（会挤成一条线）
        } else if (t0.vfix) {                           // 可叠定值卡（2026-12-10 拍板）：值行（选后总量，bold 14px 金，与 v 卡值行同位 y+80）+ desc 保留在下方灰字——机制语义「60%伤害」等在 desc 里，不能学 v 卡丢 desc
          ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
          ctx.fillText(vals ? vals[0] : t0.vfix(1), x + w / 2, y + 80);
          wrap(t.desc, x + w / 2, y + 98, '12px "Microsoft YaHei", sans-serif', '#a8b3d8');
        } else if (vals) {                              // 有数值的天赋：只画总量，不画描述
          ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
          ctx.fillText(vals[0], x + w / 2, y + 80);
        } else {                                        // 定值天赋（无数值函数）：描述就是全部信息
          wrap(t.desc, x + w / 2, y + 76, '12px "Microsoft YaHei", sans-serif', '#a8b3d8');
        }
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
        ctx.fillText('轻触选取', x + w / 2, y + h - 10);
      });
      if (M.fresh) {                                  // 头一手里有解锁保底的那张心法：卡片底下报一句（句子套用户给过的「已解锁新命格」，名词换成的；2026-12-02 用户「解锁都提示」）
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        ctx.fillText('已解锁新心法', W / 2, 344);
      } else if (M.picks.some(p => p.tier === 5)) {   // 红阶卡入窗小字（2026-12-10 拍板）：同手恰逢解锁提示行时让位不画——解锁承诺呈现优先，红卡本身已在窗口里可见
        ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff6b81';
        ctx.fillText('红阶心法：全池仅两张', W / 2, 344);
      }
    } else if (M.kind === 'event') {
      const w = 320, h = 300, x = (W - w) / 2, y = 160;
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#c8a2ff'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      ctx.fillText('奇遇 - ' + M.ev.title, W / 2, y + 36);
      const hintOff = this.idle ? 22 : 0;               // 提示占位：正文下移避让不重叠
      {                                                 // 情境标注：清房奇遇=刚清的这间房给的，不是下一扇门里的
        const tags = [];
        if (M.encounter) tags.push('这一波清完了');
        if (this.idle) tags.push('挂机已暂停 - 奇遇由你亲自抉择');
        if (tags.length) {
          ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
          ctx.fillText(tags.join(' - '), W / 2, y + 58);
        }
      }
      // 正文（自动换行）
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
      const body = M.ev.text;
      let line = '', ln = 0;
      for (const ch of body) {
        line += ch;
        if (line.length >= 19) { ctx.fillText(line, W / 2, y + 62 + hintOff + ln * 17); line = ''; ln++; }
      }
      if (line) ctx.fillText(line, W / 2, y + 62 + hintOff + ln * 17);
      if (M.resultText) {
        // 结果
        ctx.font = '13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8e6cf';
        line = ''; ln = 0;
        for (const ch of M.resultText) {
          line += ch;
          if (line.length >= 21) { ctx.fillText(line, W / 2, y + 150 + ln * 20); line = ''; ln++; }
        }
        if (line) ctx.fillText(line, W / 2, y + 150 + ln * 20);
        UI.button(ctx, x + 80, y + h - 56, w - 160, 38, '继 续', { id: 'ev_ok', color: '#1f6f43' });
      } else {
        // 抉择按钮 + 逃生舱（奇遇可以不选直接走：弹窗永不困死人）
        M.ev.choices.forEach((c, i) => {
          UI.button(ctx, x + 30, y + 148 + i * 46, w - 60, 38, c.label, { id: 'ev_ch' + i, size: 13 });
        });
        UI.button(ctx, x + 90, y + 148 + M.ev.choices.length * 46 + 12, w - 180, 28, '掉头离开', { id: 'ev_leave', size: 11, color: '#2b3050' });
      }
      ctx.textAlign = 'left';
    } else if (M.kind === 'gift') {                   // 读狗开局馈赠：宝物特写台（金框大字，看得清才记得住）
      const w = 320, h = 260, x = (W - w) / 2, y = 150;
      UI.panel(ctx, x, y, w, h, { border: '#9a8a4a', corner: '#ffd166', color1: '#181c32' });
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
      ctx.fillText('开局馈赠', W / 2, y + 40);
      const it = M.item;
      if (it) {
        ctx.font = 'bold 20px "Microsoft YaHei", sans-serif'; ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#e6eaf4';
        ctx.fillText(`【${it.name}】`, W / 2, y + 84);
        ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
        Equip.affixText(it).split('，').forEach((line, i) => ctx.fillText(line, W / 2, y + 118 + i * 20));
      }
      UI.button(ctx, x + 100, y + h - 56, w - 200, 38, '收下', { id: 'gift_ok', color: '#1f6f43', border: '#7fce9e' });
      ctx.textAlign = 'left';
    } else if (M.kind === 'awaken') {                 // 流派觉醒（批2）：金框特写台+单钮，骨架整抄 gift——三行各一条信息（弹窗三行规格）
      const w = 320, h = 244, x = (W - w) / 2, y = 156;
      const SY = Talents.SYS[M.line] || { sys: '?', awaken: '?', color: '#ffe66d', pass: '' };
      UI.panel(ctx, x, y, w, h, { border: '#9a8a4a', corner: '#ffd166', color1: '#181c32' });
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';   // 行1：金
      ctx.fillText('流派觉醒', W / 2, y + 42);
      ctx.font = 'bold 22px "Microsoft YaHei", sans-serif'; ctx.fillStyle = SY.color;    // 行2：系名·线名（线色）
      ctx.fillText(`${SY.sys}道·${SY.awaken}`, W / 2, y + 86);
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';        // 行3：被动一行白话（数字保留）
      UI.chunk(SY.pass, 17).slice(0, 3).forEach((ln, i) => ctx.fillText(ln, W / 2, y + 120 + i * 18));
      UI.button(ctx, x + 100, y + h - 56, w - 200, 38, '继续', { id: 'awaken_ok', color: '#1f6f43', border: '#7fce9e' });
      ctx.textAlign = 'left';
    } else if (M.kind === 'fuse') {                   // 七彩命格融合（彩蛋「普通人罢了」2026-12-11 用户拍）：大卡+动态霓虹流光边框+单钮
      const w = 320, h = 244, x = (W - w) / 2, y = 156;
      const r = Rogue.run;
      const hue = (performance.now() / 3) % 360;   // 流光转速：12→5→3（一圈1.08秒，2026-12-15 用户两连拍「命格卡加速」）
      UI.panel(ctx, x, y, w, h, { border: `hsl(${hue},85%,62%)`, corner: `hsl(${(hue + 60) % 360},85%,62%)`, color1: '#181c32' });
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = `hsl(${hue},85%,68%)`;   // 行1：七彩命·命格融合（霓虹色随帧转）
      ctx.fillText('神曲·BGM融合', W / 2, y + 42);
      ctx.font = 'bold 22px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff';                     // 行2：命格名（读卡名：2026-12-18 起不写死，改名自动跟；此前写死「普通人罢了」漏跟了用户改名「天命最高」）
      ctx.fillText(Origins.byId('putongren').name, W / 2, y + 86);
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';                       // 行3：当前阶效果一行（数字实时）
      const pn = CONFIG.PUTONG_BASE + Origins.pstage(r) * CONFIG.PUTONG_STAGE;
      UI.chunk(`每持有1张白阶心法，攻击+${pn}%`, 17).slice(0, 3).forEach((ln, i) => ctx.fillText(ln, W / 2, y + 120 + i * 18));
      UI.button(ctx, x + 100, y + h - 56, w - 200, 38, '继续', { id: 'fuse_ok', color: '#1f6f43', border: '#7fce9e' });
      ctx.textAlign = 'left';
    } else if (M.kind === 'contract') {               // 读狗过第1关：庄家摊牌三份契（用户定三选一，签了不反悔）
      const cs = this._contractList(Rogue.run), w = 340, h = 110 + cs.length * 82, x = (W - w) / 2, y = 128;   // 诀别诗两份契时面板同步收矮（110+n×82：三份=356 照旧）
      UI.panel(ctx, x, y, w, h, { border: '#9a4a5a', corner: '#ff8a9a', color1: '#181c32' });
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
      ctx.fillText(cs.length === 3 ? '摊主亮底 - 桌上三份契' : '摊主亮底 - 桌上两份契', W / 2, y + 30);
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa0b5';
      ctx.fillText(cs.length === 3 ? '签一份，这局不反悔' : '命只剩一条，押命的典当契不上桌', W / 2, y + 48);
      cs.forEach((k, i) => {
        const C = CONFIG.ROGUE.CONTRACTS[k], by = y + 62 + i * 82;
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        ctx.fillText(`【${C.name}】`, W / 2, by + 14);
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
        C.desc.forEach((t, j) => ctx.fillText(t, W / 2, by + 32 + j * 16, w - 24));
        UI.button(ctx, x + 110, by + 52, w - 220, 24, '签这份', { id: 'ct_' + i, size: 12 });
      });
      UI.button(ctx, x + 90, y + h - 34, w - 180, 24, '都不签', { id: 'ct_none', size: 11, color: '#2b3050' });
      ctx.textAlign = 'left';
    } else if (M.kind === 'waveask') {                // 结算界面（挑宝/押一把/命上桌，含读狗押局）→ room_table.js
      this._drawWaveAsk(ctx);
    } else if (M.kind === 'debut') {                  // 新妖首见：立绘+一句机制
      this._drawDebut(ctx);
    } else if (M.kind === 'chest') {
      const w = 300, h = M.equip ? 210 : 170, x = (W - w) / 2, y = 220;
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
      ctx.fillText(M.title || '开 箱', W / 2, y + 40);
      ctx.font = '13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
      ctx.fillText(`功德 +${M.merit} - 灵力 +${CONFIG.ROGUE.CHEST.shenli}`, W / 2, y + 72);
      if (M.equip) {
        ctx.fillStyle = Equip.TIER_COLOR[M.equip.tier];
        ctx.fillText(`还开出装备【${M.equip.name}】`, W / 2, y + 118);
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
        ctx.fillText(Equip.affixText(M.equip), W / 2, y + 138);
      }
      UI.button(ctx, x + 80, y + h - 52, w - 160, 36, M.equip ? '去装备' : '收下', { id: 'ch_ok' });
    } else if (M.kind === 'equip') {
      const it = M.item, w = 320, h = 300, x = (W - w) / 2, y = 170;
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = Equip.TIER_COLOR[it.tier]; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      ctx.fillText('捡到装备 - ' + Equip.SLOTS[it.slot], W / 2, y + 34);
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = Equip.TIER_COLOR[it.tier];
      ctx.fillText(`【${it.name}】`, W / 2, y + 62);
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
      Equip.affixText(it).split('，').forEach((line, i) => ctx.fillText(line, W / 2, y + 92 + i * 20));
      const cur = (Rogue.run.equip || {})[it.slot];
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText(cur ? `当前：${cur.name}` : '当前：这个位置空着', W / 2, y + h - 76);
      UI.button(ctx, x + 26, y + h - 98, w - 52, 36, '装 备', { id: 'eq_put', color: '#1f6f43' });
      UI.button(ctx, x + 90, y + h - 46, w - 180, 30, '放弃', { id: 'eq_drop', size: 12 });
      ctx.textAlign = 'left';
    } else if (M.kind === 'elite') {
      const w = 320, h = 230, x = (W - w) / 2, y = 200;
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#c8a2ff'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.textAlign = 'center';
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
      ctx.fillText('缚 妖 阵', W / 2, y + 40);
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
      ctx.fillText(`高阶消消乐（${M.note}）`, W / 2, y + 72);
      ctx.fillStyle = M.teach ? '#ffd166' : '#a8e6cf';
      ctx.fillText(`参阵胜：功德+${M.winMerit} 灵力+${M.winShenli}${M.teach ? ' - 首胜赠装备' : ''}`, W / 2, y + 96);
      ctx.fillStyle = '#8f96b3';
      ctx.fillText(`参阵败：功德 -${M.loseMerit}（HP 回满可再战）`, W / 2, y + 116);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`绕阵：功德 +${M.merit}`, W / 2, y + 140);
      if (this.idle) {
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText('挂机托管 - 自动绕阵', W / 2, y + 162);
      }
      UI.button(ctx, x + 26, y + h - 52, 130, 36, '参 阵', { id: 'el_fight', color: '#1f6f43' });
      UI.button(ctx, x + 164, y + h - 52, 130, 36, '绕 阵', { id: 'el_go', color: '#4a4480' });
      ctx.textAlign = 'left';
    } else if (M.kind === 'bossGate') {
      // 关底妖王过关面板（第 3/6 关，2026-12-02 用户令「补上妖王」）：伏诛一句 + 妖王遗宝 + 新解锁的命格（金字「已解锁新命格」+ 品阶色的名字 + 效果），「确定」进下一关
      const w = 320, x = (W - w) / 2, F = '"Microsoft YaHei", sans-serif';
      const cut = M.msg.indexOf('（');                // 「X伏诛！+N功德 +N灵力」做标题，「（图鉴已录「X」）」那段退成小字
      const main = cut >= 0 ? M.msg.slice(0, cut) : M.msg, note = cut >= 0 ? M.msg.slice(cut) : '';
      ctx.font = `11px ${F}`;
      const loot = UI.wrap(ctx, M.loot || '', w - 36).slice(0, 2);
      const o = M.unlockedId ? Origins.byId(M.unlockedId) : null;   // 解锁那刻掷定的那张新命格（Save.recordBoss）
      const tt = M.unlockedTalent ? Talents.byId(M.unlockedTalent) : null;   // 同一档掷定的那张新心法（2026-12-02 用户「解锁都提示」）
      ctx.font = `12px ${F}`;
      const desc = o ? UI.wrap(ctx, o.desc || '', w - 36).slice(0, 2) : [];
      const tdesc = tt ? UI.wrap(ctx, tt.desc || '', w - 36).slice(0, 2) : [];
      const block = d => 12 + 22 + 22 + d.length * 17;                // 一块解锁提示占的高：间距 + 金字一句 + 名字 + 效果行
      const h = 34 + 22 + (note ? 16 : 0) + loot.length * 15 + (o ? block(desc) : 0) + (tt ? block(tdesc) : 0) + 14 + 54;
      const y = Math.max(90, (CONFIG.LOGICAL_H - h) / 2 - 8);
      UI.panel(ctx, x, y, w, h, { border: '#2ecc71', corner: '#7de89a', color1: '#181c32' });
      ctx.textAlign = 'center';
      let cy = y + 34;
      ctx.font = `bold 17px ${F}`; ctx.fillStyle = '#2ecc71'; ctx.fillText(main, W / 2, cy, w - 36);
      cy += 22;
      if (note) { ctx.font = `11px ${F}`; ctx.fillStyle = '#8f96b3'; ctx.fillText(note, W / 2, cy, w - 36); cy += 16; }
      if (loot.length) { ctx.font = `11px ${F}`; ctx.fillStyle = '#a8b3d8'; for (const ln of loot) { ctx.fillText(ln, W / 2, cy); cy += 15; } }
      for (const [card, label, d2, name, color] of [
        [o, '已解锁新BGM', desc, o && o.name, o && (Origins.TIER_COLOR[o.tier] || '#fff')],
        [tt, '已解锁新心法', tdesc, tt && (tt.cls ? `${Talents.CLS_TAG[tt.cls]}·${tt.name}` : tt.name), tt && (Talents.TIER_COLOR[tt.tier] || '#fff')],
      ]) {                                            // 两块解锁提示：金字一句（「已解锁新命格」句子用户给；心法那句是同句换名词）+ 名字用自己的品阶色（用户令）+ 效果
        if (!card) continue;
        cy += 12;
        ctx.font = `bold 12px ${F}`; ctx.fillStyle = '#ffd166'; ctx.fillText(label, W / 2, cy); cy += 22;
        ctx.font = `bold 15px ${F}`; ctx.fillStyle = color; ctx.fillText(name, W / 2, cy, w - 36); cy += 22;
        ctx.font = `12px ${F}`; ctx.fillStyle = '#c9cede';
        for (const ln of d2) { ctx.fillText(ln, W / 2, cy); cy += 17; }
      }
      UI.button(ctx, x + w / 2 - 69, y + h - 54, 138, 38, '确定', { id: 'bg_ok', color: '#1f6f43', border: '#7fce9e' });   // 钮名沿用教学定格那颗「确定」，没另起文案
      ctx.textAlign = 'left';
    } else if (M.kind === 'layer') {
      const w = 320, h = 250, x = (W - w) / 2, y = 180;
      const r = Rogue.run;
      const gate = M.gate;
      const canRedraw = !gate && r.layer >= CONFIG.diffOf(r).redrawAt && !r.originRerolled;   // 闸口层不开放重玩（不能拿重玩躲买路钱）
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = gate ? '#ff6b81' : '#2ecc71'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.textAlign = 'center';
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = gate ? '#ff6b81' : '#2ecc71';
      ctx.fillText(gate ? `买路钱 ${gate.toll} - 山大王拦路` : `前往第 ${M.nextLayer} 层`, W / 2, y + 40);
      ctx.font = '13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
      ctx.fillText(M.msg, W / 2, y + 66);
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      if (gate) ctx.fillText(`功德 ${r.merit} - 骨签剩 ${r._pledgeLeft} 枚`, W / 2, y + 88);
      else ctx.fillText('HP 已回满 - 深入一层妖气+1，奖励倍率上浮', W / 2, y + 88);
      if (M.unlocked) {                                // 打过关底妖王新解锁一档：金字报一句（句子用户 2026-12-02 给「已解锁新命格」）；闸口那屏挤，顶掉头回过闸的吐槽那一行
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        ctx.fillText('已解锁新BGM', W / 2, y + (gate ? 106 : 124));
      }
      if (gate) {                                      // 庄家 lore：赌坊定律 + 头回过闸的吐槽
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a7a4a';
        if (!r._gateSeen) { r._gateSeen = true; if (!M.unlocked) ctx.fillText('我去，过层还要交钱？——不早说', W / 2, y + 106); }
        ctx.fillText('妖市定律之八：市场有时会奖励疯狂投机的人，', W / 2, y + 118);
        ctx.fillText('以鼓励他们在下一次出手时慷慨赴死', W / 2, y + 130);
      }
      if (M.bet) { ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff9f6b'; ctx.fillText('猜中了 - 本层收获已×2', W / 2, y + (gate ? 148 : 108)); }
      const bw = 138, bh = 38, bx1 = x + 16, bx2 = x + w - 16 - bw;
      if (gate) {
        UI.button(ctx, bx1, y + h - 108, bw, bh, `缴钱过闸`, { id: 'ly_go', enabled: r.mode === 'lever' || r.merit >= gate.toll, color: '#1f6f43' });   // 读狗赊账：欠着照样亮
        UI.button(ctx, bx2, y + h - 108, bw, bh, `以命抵半`, { id: 'ly_pledge', enabled: r._pledgeLeft > 0, color: '#6d4a2f', border: '#ff9f6b' });
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText('飞升是一种智慧', bx2 + bw / 2, y + h - 62);
        UI.button(ctx, bx1, y + h - 52, bw, bh, '见好就收', { id: 'ly_cash', color: '#4a4480' });
      } else {
        UI.button(ctx, bx1, y + h - 108, bw, bh, '深 入', { id: 'ly_go', color: '#1f6f43' });
        const betCost = CONFIG.ROGUE.LAYER_BET.base + CONFIG.ROGUE.LAYER_BET.per * M.nextLayer;
        UI.button(ctx, bx2, y + h - 108, bw, bh, `探下一层 - ${betCost}命`, { id: 'ly_bet', enabled: r.hp > betCost + 2, size: 12, color: '#6d4a2f', border: '#ff9f6b' });
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText((r.yaoqi || 0) >= 5 ? '小试怡情 - 入魔灰飞烟灭' : '别人恐惧我贪婪', bx1 + bw / 2, y + h - 62);
        ctx.fillText('修仙一辈子还在修仙，渡劫一把住天宫', bx2 + bw / 2, y + h - 62);
        UI.button(ctx, bx1, y + h - 52, bw, bh, '见好就收', { id: 'ly_cash', color: '#4a4480' });
        if (canRedraw) {
          const afford = Save.data.merit >= CONFIG.ROGUE.XIANG_REROLL_COST;
          UI.button(ctx, bx2, y + h - 52, bw, bh, '重玩-功德100', { id: 'ly_redraw', enabled: afford, size: 11, color: '#5a4326', border: '#d9b45a' });
        }
      }
      ctx.textAlign = 'left';
    } else if (M.kind === 'redraw') {
      // 命格重玩：重抽三选一（功德已扣，挂机不代点，玩家必须亲手挑）
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
      ctx.fillText('BGM重抽 - 三选一', W / 2, 130);
      M.picks.forEach((o, i) => {
        const x = 24 + i * 106, y = 160, w = 100, h = 210;
        const tc = Origins.TIER_COLOR[o.tier];
        UI.button(ctx, x, y, w, h, ' ', { id: 'rd' + i, invisible: true });
        UI.panel(ctx, x, y, w, h, { border: tc + 'aa', corner: tc, color1: '#181c32' });
        ctx.fillStyle = tc; ctx.fillRect(x + 9, y + 4, w - 18, 3);
        ctx.textAlign = 'center';
        if (Origins.TIERS[o.tier]) {                // 阶名只留七彩「神曲」（2026-12-18 用户拍，同开局卡）
          ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = tc;
          ctx.fillText(Origins.TIERS[o.tier], x + w / 2, y + 24);
        }
        const nm = (o.name || '').split('·');
        const tierLead = nm.length >= 2 && (Origins.TIERS[o.tier] || '').indexOf(nm[0]) === 0;
        ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = tc;   // 名字用自己的品阶色（2026-12-02 用户令）；阶词卡顶已有只画本名，压进卡宽（原样溢出卡框，2026-12-03 用户拍「字全在框外面不合适」）
        ctx.fillText(tierLead ? nm.slice(1).join('·') : o.name, x + w / 2, y + 54, 96);
        {                                             // 类别标（同开局卡：可融合/可成长/即战力一词一类，2026-12-15 用户拍）
          const cat = Origins.cat(o);
          ctx.font = '10px "Microsoft YaHei", sans-serif';
          ctx.fillStyle = cat === '可成长' ? '#ffd166' : cat === '可融合' ? '#e6eaf4' : '#6f7590';
          ctx.fillText(cat, x + w / 2, y + 72);
        }
        ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
        let line = '', ln = 0;
        const vd = Origins.view(o, Rogue.run).desc || '';   // 成长命格无 desc 字段（descs 分阶）——按当前阶段取文案，修绘制崩溃
        for (const ch of vd) {
          line += ch;
          if (line.length >= 7) { ctx.fillText(line, x + w / 2, y + 88 + ln * 18); line = ''; ln++; }
        }
        if (line) ctx.fillText(line, x + w / 2, y + 88 + ln * 18);
        if (o.note) {                                 // 命格注释（同开局卡：成长规则亮在卡上，2026-12-15 用户拍）
          ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
          UI.chunk(o.note, 10).forEach((t, i) => ctx.fillText(t, x + w / 2, y + 156 + i * 14));
        } else if (Origins.cat(o) === '可融合') {      // 白卡融合进度 X/6（同开局卡，2026-12-15 用户拍「顶多加个1/6的提示」）
          ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
          ctx.fillText(Origins.fuseHint(Rogue.run), x + w / 2, y + 156);
        }
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
        ctx.fillText('轻触更替', x + w / 2, y + h - 12);
      });
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText('挑一个换上 - 本局只能重抽一次', W / 2, 560);
    } else if (M.kind === 'bag') {
      const w = 320, h = 500, x = (W - w) / 2, y = 78;
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#8f9bd4'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.textAlign = 'center';
      const rr = Rogue.run;
      if (M.tab === 'equip') {                        // 装备页：四槽穿戴一览（武器/防具/饰品/面具；宝物槽另立宝物页，2026-12-04 用户拍底栏四钮拆分）
        ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
        ctx.fillText('- 身上装备 -', W / 2, y + 30);
        const eqs = Object.entries(rr.equip || {}).filter(([slot]) => slot !== 'treasure');
        if (!eqs.length) { ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590'; ctx.fillText('身上还没有装备 - 开箱捡到装备时问装不装', W / 2, y + 58); }
        eqs.forEach(([slot, it], i) => {
          const ry = y + 54 + i * 58;
          ctx.textAlign = 'left';
          ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#ffffff';
          ctx.fillText(`${Equip.SLOTS[it.slot] || it.slot} - ${it.name}`, x + 24, ry);
          ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
          UI.chunk(Equip.affixText(it), 19).slice(0, 2).forEach((t, li) => ctx.fillText(t, x + 24, ry + 17 + li * 15));   // 数字/英文一整块不拆（2026-12-07 用户拍「修」；原逐字硬切「攻」「击」）
          ctx.textAlign = 'center';
        });
      } else if (M.tab === 'treasure') {              // 宝物页：宝物槽+已悟心法+所修功法（12-04 四钮拆分：心法功法从行囊页挪来，行囊页只管道具）
        ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
        ctx.fillText('- 身上宝物 -', W / 2, y + 30);
        const tr = (rr.equip || {}).treasure;
        let tz = y + 54;
        if (tr) {
          ctx.textAlign = 'left';
          ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = Equip.TIER_COLOR[tr.tier] || '#ffffff';
          ctx.fillText(`${Equip.SLOTS[tr.slot] || tr.slot} - ${tr.name}`, x + 24, tz);
          ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
          UI.chunk(Equip.affixText(tr), 19).slice(0, 2).forEach((t, li) => ctx.fillText(t, x + 24, tz + 17 + li * 15));   // 数字/英文一整块不拆（2026-12-07 用户拍「修」）
          ctx.textAlign = 'center';
          tz += 46;
        } else {
          ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
          ctx.fillText('还没戴上宝物 - 妖王遗宝会自动换上', W / 2, y + 58);
          tz = y + 84;
        }
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
        ctx.fillText('- 已悟心法 -', W / 2, tz + 10);
        {   // 体系呈现槽2（批1-6）：体系计数并入头行右对齐（`- 已悟心法 -　火道2 盾道1`），不加行——觉醒置顶+满帽7行时再加行会把功法区顶出面板（面板 h=500）
          const segs = [];
          for (const k in Talents.SYS) { const n = Talents.sysCount(rr, k); if (n > 0) segs.push(Talents.SYS[k].sys + '道' + n); }
          if (segs.length) {
            ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590'; ctx.textAlign = 'right';
            const xRight = x + 320 - 24;
            const xMin = W / 2 + ctx.measureText('- 已悟心法 -').width / 2 + 8;   // 头行字右缘再留 8px 余量，计数从右往左排
            while (segs.length > 1 && xRight - ctx.measureText(segs.join(' ')).width < xMin) segs.pop();   // 满系放不下从队尾截（不挤头行）
            ctx.fillText(segs.join(' '), xRight, tz + 10);
          }
        }
        ctx.font = '12px "Microsoft YaHei", sans-serif';
        let junkN = 0;
        let raw;                                        // 垃圾行囊过滤（批1-5）：已悟心法 7 行帽滤掉垃圾卡，尾行报「另有杂学心法×N」——垃圾的入池/占位语义全不动，只改行囊绘制集合
        {   // 坏编号兜底：查不到的心法不画（否则画到一半断掉，连「合上」都画不出来，弹窗开着底栏也不响应=死屏）；7 条上限不动
          const allRaw = Object.entries(rr.talents).filter(([id]) => { const t = Talents.byId(+id); return t && !t.junk; });
          raw = allRaw.slice(0, 7);
          junkN = Object.entries(rr.talents).filter(([id]) => { const t = Talents.byId(+id); return t && t.junk; }).length;   // 垃圾数单独数：垃圾在 allRaw 已被滤掉，从滤后名单数超额恒为 0（超 7 张真卡还会误报成杂学）
        }
        const entries = [];
        for (const k in Talents.SYS) if (rr._awakened && rr._awakened[k]) entries.push({ aw: k });   // 觉醒置顶条目（批2）：「燎原（觉醒）」灰紫色——不入 run.talents、不占 7 行帽（随缘置顶先例同位）
        if (rr._tempTalent && Talents.byId(rr._tempTalent)) entries.push({ t: Talents.byId(rr._tempTalent), temp: true });   // 随缘临时心法置顶补一条（2026-12-10 拍板）：只画不入 rr.talents，本关有效（灰紫色，同随缘浮字色）
        raw.forEach(([id, n]) => entries.push({ t: Talents.byId(+id), n }));
        if (!entries.length) { ctx.fillStyle = '#6f7590'; ctx.fillText('尚未悟得任何心法', W / 2, tz + 32); }
        entries.forEach((e, i) => {
          const t = e.t, ry = tz + 32 + i * 19;
          const nameTxt = e.aw ? `${Talents.SYS[e.aw].awaken}（觉醒）` : e.temp ? `${t.name}（本关）` : `${t.name} ×${e.n}`;
          ctx.fillStyle = e.aw ? '#b7a4e0' : e.temp ? '#c8a2ff' : '#a8b3d8'; ctx.textAlign = 'left';
          ctx.fillText(nameTxt, x + 26, ry);
          // 右列数值（2026-12-10 拍板）：v/成长卡走「当前层数」口径（卡面 cardText 默认选后总量 count+1，直接复用会系统性超报一层——审读抓的口径坑，curMode=true 修正）；
          // vfix 卡走 vfix(当前层数)；纯定值卡不画（desc 已完整，避免同列两种口径混排）；觉醒置顶条目无卡体不画值列
          let val = null;
          if (!e.temp && !e.aw && t) {
            if (t.vfix) val = t.vfix(e.n);
            else if (t.growth) val = t.gvals[Talents.gstage(rr, t.id)];
            else if (t.v) { const ct = Talents.cardText(t, rr, true); val = ct ? ct[0] : null; }
          }
          if (val) {
            let txt = String(val);
            const avail = (x + 320 - 24) - (x + 26) - ctx.measureText(nameTxt).width - 8;   // 右缘内 - 名字宽 - 余量
            if (ctx.measureText(txt).width > avail) {                   // 放不下：截断加省略号（2026-12-10 拍板⑥降级序=截断值行）
              while (txt.length > 1 && ctx.measureText(txt + '…').width > avail) txt = txt.slice(0, -1);
              txt += '…';
            }
            ctx.fillStyle = '#8f96b3'; ctx.textAlign = 'right';
            ctx.fillText(txt, x + 320 - 24, ry);
          }
          ctx.textAlign = 'center';
        });
        let junkTail = 0;
        if (junkN > 0) {                                // 尾行（批1-5）：被滤掉的垃圾在心法区末尾报个数（「杂学」=词单15 拍板用词）
          ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590'; ctx.textAlign = 'left';
          ctx.fillText(`另有杂学心法×${junkN}`, x + 26, tz + 32 + entries.length * 19 + 2);
          junkTail = 18;
        }
        const gy = tz + 32 + Math.max(entries.length, 1) * 19 + 14 + junkTail;
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
        ctx.fillText('- 所修功法 -', W / 2, gy);
        ctx.font = '12px "Microsoft YaHei", sans-serif';
        const gfs = (rr.gongfa || []).filter(id => Events.GONGFA[id]).slice(0, 4);   // 坏编号兜底同心法
        if (!gfs.length) { ctx.fillStyle = '#6f7590'; ctx.fillText('尚未修习功法', W / 2, gy + 22); }
        gfs.forEach((id, i) => {
          const gs = Talents.gongfaSys(id);
          ctx.fillStyle = '#d8c8ff'; ctx.textAlign = 'left';
          ctx.fillText(`【${Events.GONGFA[id].name}${gs ? '·' + Talents.SYS[gs].sys : ''}】`, x + 26, gy + 22 + i * 18);   // 体系呈现槽3（批1-6）：功法名缀【借力打力·盾】——让合算口径的两区都能看见同系成员
          ctx.textAlign = 'center';
        });
      } else {                                        // 行囊页：道具+使用钮（12-04 从心法功法混排拆出，只管消耗品；2026-12-17 堆叠制=同类一格×N）
        const iy = y + 40, kinds = Events.kinds(rr);
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        ctx.fillText(`- 行囊 ${kinds.length}/${Events.bagCap(rr)} -`, W / 2, iy);
        ctx.font = '12px "Microsoft YaHei", sans-serif';
        if (!kinds.length) { ctx.fillStyle = '#6f7590'; ctx.fillText('空空如也', W / 2, iy + 26); }
        kinds.forEach((id, i) => {
          const it = Events.ITEMS[id];
          if (!it) return;                                // 坏编号兜底：查不到的道具不画
          const ry = iy + 24 + i * 44, n = rr.items[id] || 1;
          ctx.fillStyle = '#ffe8b0'; ctx.textAlign = 'left';
          ctx.fillText(n > 1 ? `${it.name} ×${n}` : it.name, x + 26, ry + 14);   // 堆叠制：一格多颗报数量
          ctx.fillStyle = '#8f9bd4';
          ctx.fillText(it.desc, x + 26, ry + 30);
          ctx.textAlign = 'center';
          const healLocked = (rr.merit || 0) < 0 && (id === 'huichun' || id === 'jinchuang' || id === 'dahuandan');   // 透支锁回血丹：钮直接灰掉不给点（2026-12-03 老周第9轮「那你还让我点？」）
          if (id !== 'hufu') UI.button(ctx, x + w - 82, ry, 60, 32, '使用', { id: 'use' + id, size: 12, color: '#1f6f43', grey: healLocked });   // 堆叠制钮带种类slug；透支锁回血丹：钮照旧灰着、点不出效果，但点得动——点一下让 Events.use 把「功德是负的…也没用」那句原话说出来（2026-12-05 用户令）
          else { ctx.fillStyle = '#6f7590'; ctx.fillText('自动触发', x + w - 52, ry + 20); ctx.textAlign = 'center'; }
        });
      }                                               // 行囊/宝物/装备三页收口
      UI.button(ctx, x + 12, y + h - 46, 72, 32, '装备', { id: 'bagTabEquip', size: 11, color: M.tab === 'equip' ? '#3d4770' : '#262a3e', border: M.tab === 'equip' ? '#8a94c8' : '#4a4f64' });   // 页签=查看口（2026-12-03）；底栏四钮直跳三页（2026-12-04）
      UI.button(ctx, x + 90, y + h - 46, 72, 32, '宝物', { id: 'bagTabTreasure', size: 11, color: M.tab === 'treasure' ? '#3d4770' : '#262a3e', border: M.tab === 'treasure' ? '#8a94c8' : '#4a4f64' });
      UI.button(ctx, x + 168, y + h - 46, 72, 32, '行囊', { id: 'bagTabItems', size: 11, color: (M.tab || 'items') === 'items' ? '#3d4770' : '#262a3e', border: (M.tab || 'items') === 'items' ? '#8a94c8' : '#4a4f64' });
      UI.button(ctx, x + 246, y + h - 46, 62, 32, '合上', { id: 'bagClose' });
      // 用道具的回话：钉在窗口上方的提示条（画在弹窗之后，不会被窗口盖住），2.6 秒自动消失
      if (M.msg && performance.now() < (M.msgUntil || 0)) {
        ctx.font = '13px "Microsoft YaHei", sans-serif';
        const tw = Math.min(ctx.measureText(M.msg).width + 26, W - 24), ty = 44;
        ctx.fillStyle = 'rgba(12,14,24,0.92)';
        rrPath(ctx, W / 2 - tw / 2, ty - 16, tw, 30, 8); ctx.fill();
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = '#ffe8b0'; ctx.textAlign = 'center';
        ctx.fillText(M.msg, W / 2, ty, W - 40);
      }
    }
    ctx.textAlign = 'left';
  }

  _heroPos(tNow) {                                     // 主角身上的锚点（行走弹跳 + 攻击前冲）：光焰底层在妖物之前画，主角在后面画，两处必须用同一个点
    const hop = this.moving ? -Math.abs(Math.sin(tNow / 90)) * 3.2 : 0;
    const lgk = this.lungeT > 0 ? this.lungeT / 0.16 : 0;
    return [this.px + this.lungeVX * lgk, this.py + this.lungeVY * lgk + hop];
  }

  // ---- 主角光焰：人形锯齿能量罩（2026-12-01 按用户超赛3美术单重写；2026-12-02 改「有色发光命格」并给后面留足加强空间）----
  // 贴合 Q 版人形剪影（头顶冲天尖冠→大头→双肩手臂→双腿收脚），峰谷锐角折线+向上勾卷火舌，彻底告别椭圆球罩与白雾糊人
  // d = 深浅（0 起手 → 1 满状态）：火舌根数、峰多尖谷多深、头顶拔高都跟着 d 走——起手少而钝，满状态才是原超赛3的 20 根利刺
  _auraSilhouette(cx, py0, sc, d, tN, phase) {
    const cy = py0 - 35;
    const K = Math.round(6 + 14 * d);                 // 火舌根数：起手 6 → 满状态 20（40 个峰谷顶点）
    const topBoost = 3 + 10.5 * d;                    // 头顶冲天拔高（towering flame crown，比例合身不过长）
    const ampP = 0.03 + 0.10 * d, wavP = 0.25 + 0.75 * d;          // 峰：起手钝，满状态锐
    const baseV = 0.975 - 0.075 * d, ampV = 0.012 + 0.028 * d;     // 谷：起手浅，满状态深
    const curlK = 0.2 + 0.8 * d;
    const pts = [];
    for (let i = 0; i < K * 2; i++) {
      const a = -Math.PI / 2 + (i / (K * 2)) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      // 人形贴身包络（按高度段分别收放：焰冠收尖→大头双肩→手臂袍身→双腿收窄）
      let rx;
      if (sa < -0.55) rx = 20 + (sa + 1) * 24;          // 头顶焰冠：上收尖但不成细竹笋
      else if (sa < -0.05) rx = 29 + Math.sin((sa + 0.55) * 5.0) * 3;   // 头与双肩
      else if (sa < 0.58) rx = 26 + Math.sin((sa + 0.05) * 3.8) * 3.2;  // 手臂与袍身
      else rx = 22 - (sa - 0.58) * 14;                  // 双腿向脚踝收拢
      const ry = sa < 0
        ? 40 + Math.pow(-sa, 2.0) * topBoost            // 上半段向上冲起
        : 36 - Math.pow(sa, 1.8) * 2;                   // 脚底贴地平收不坠地
      const isPeak = (i % 2) === 0;
      const wave1 = Math.abs(Math.sin(i * 1.9 + tN / 85 + phase));
      const wave2 = Math.abs(Math.sin(i * 3.1 - tN / 135 + phase * 1.7));
      const topW = sa < -0.35 ? 1 + (-sa - 0.35) * 0.40 : 1;
      const mult = isPeak
        ? 1 + ampP + (0.15 * wave1 + 0.09 * wave2) * topW * wavP
        : baseV + ampV * wave1;
      let x = cx + ca * rx * sc * mult;
      let y = cy + sa * ry * sc * mult;
      if (isPeak && sa < 0.72) {                        // 两侧与上部火舌尖向上勾卷（curling upwards）
        y -= (1 - Math.max(0, sa)) * (5.0 + 3.0 * wave1) * sc * curlK;
        x += ca * 2.2 * wave2 * sc * curlK;
      }
      if (y > py0 + 4) y = py0 + 4;                     // 脚底收齐不拖泥带水
      pts.push([x, y]);
    }
    return pts;
  }

  _tracePoly(ctx, pts, r) {                            // 闭合折线；r>0 时每个顶点用二次贝塞尔倒圆（半径不超过相邻边长的 46%，短边自动收小）
    const n = pts.length;
    if (!(r > 0)) {
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < n; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      return;
    }
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      const la = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
      const ra = Math.min(r, la * 0.46), rb = Math.min(r, lb * 0.46);
      const ax = p[0] + (a[0] - p[0]) / la * ra, ay = p[1] + (a[1] - p[1]) / la * ra;   // 进角点
      const bx = p[0] + (b[0] - p[0]) / lb * rb, by = p[1] + (b[1] - p[1]) / lb * rb;   // 出角点
      if (i === 0) ctx.moveTo(ax, ay); else ctx.lineTo(ax, ay);
      ctx.quadraticCurveTo(p[0], p[1], bx, by);
    }
    ctx.closePath();
  }

  // ---- 主角光焰（2026-12-02 用户令「做3」；同日二改「起手要浅、后面要有加强空间」）：原护身罡气火焰罩改成「有色发光命格」，常驻 ----
  // 颜色 = 命格与手里每张牌的品阶色「融」在一起（线性光混色：命格算 3 份、每层心法 1 份）——新拿一张牌 = 往原来的色块里融进它的颜色，
  //   0.9 秒内从旧色过渡到新色并轻亮一下，当场可见；成长命格/成长心法升阶，融进去的颜色也跟着变
  // 深浅 d = 心法层数 / 9（封顶 1）：颜色深浅、火舌根数与尖锐度、闪烁频率、气刃/闪电/火花道数、罩子大小全跟 d 走——
  //   起手浅淡、峰谷少而钝、闪得慢；满 9 层心法才到原超赛3的满状态（金档逐色对齐原金色）
  _tierRGB(tier, tN) {                                 // 品阶 → 基色 [r,g,b]（七彩档六色轮转）
    const T = [[230, 234, 244], [125, 232, 154], [106, 180, 240], [200, 162, 255], [255, 209, 102], [255, 107, 129]];
    if (tier !== 6) return T[tier] || T[0];
    const u = (tN / 5000) % 6, i = Math.floor(u), k = u - i, a = T[i], b = T[(i + 1) % 6];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }
  _lin(c) {                                             // sRGB → 线性光（在光的空间里混才是「融」，不是调颜料）
    const v = [];
    for (let i = 0; i < 3; i++) { const x = c[i] / 255; v.push(x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); }
    return v;
  }
  _srgb(v) {
    return v.map(x => { const y = x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(Math.max(0, x), 1 / 2.4) - 0.055; return Math.round(U.clamp(y, 0, 1) * 255); });
  }
  _mix(shares, tN) {                                    // shares = [[品阶, 份量], …] → 线性光加权平均
    const acc = [0, 0, 0]; let W = 0;
    for (const [tier, w] of shares) {
      if (!(w > 0)) continue;
      const c = this._lin(this._tierRGB(tier, tN));
      acc[0] += c[0] * w; acc[1] += c[1] * w; acc[2] += c[2] * w; W += w;
    }
    return { lin: acc.map(x => x / W) };
  }
  _hsl(rgb) {                                           // [r,g,b] → [色相(度), 饱和度, 亮度]
    const r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const l = (mx + mn) / 2, d = mx - mn;
    if (d < 1e-6) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, s, l];
  }
  _auraPal(rgb, d) {                                    // 混色 + 深浅 d → 整套焰色（外深→中明→内白热）
    const [h, s0] = this._hsl(rgb);
    const lp = (a, b, t) => a + (b - a) * t;
    const D = (lo, hi) => lo + (hi - lo) * d;           // 起手 lo → 满状态 hi
    const w = U.clamp((0.62 - s0) / 0.26, 0, 1);         // 原色越淡（白阶/浅混色），深色调越往上抬，不发灰
    const sd = 0.78 + 0.22 * d;                         // 饱和度也随深浅走：起手浅淡，但色相要认得出（原起手 0.62；2026-12-02 用户看真局「选了命格能量罩还是白的」——起手三层壳亮度 80/88/96% 太接近白，色融进去了却被亮度冲白，现降到 68/78/87%）
    const T = (dh, k, l0, l1, a0, a1) => `hsla(${Math.round((h + dh + 360) % 360)},${Math.round(Math.min(1, s0 * k * sd) * 100)}%,${Math.round(D(l0, l1) * 100)}%,${D(a0, a1).toFixed(3)})`;
    const dk = (dh, k, a0, a1) => T(dh, k, 0.68, lp(0.50, 0.70, w), a0, a1);                         // 深色调：外壳/气刃/气浪
    const md = (dh, k, hi, a0, a1) => T(dh, k, 0.78, lp(hi, Math.min(0.92, hi + 0.30), w), a0, a1);   // 中间调：中壳/轮廓/火舌条
    const br = (dh, k, hi, a0, a1) => T(dh, k, 0.87, hi + (1 - s0) * 0.05, a0, a1);                  // 亮调：内壳/描边/亮芯
    return {
      outer: dk(0, 1.25, .42, .72), line: dk(-12, 1.5, .55, 1), line2: br(8, 1.2, .65, .7, 1),
      mid: md(9, 1.15, .59, .58, .86), midLine: br(11, 1.1, .77, .8, 1), inner: br(13, 1, .90, .75, .92),
      blade: dk(-4, 1.3, .58, 1), bladeLine: dk(-15, 1.5, .5, 1), bladeCore: br(7, .9, .87, .8, 1),
      ground: dk(1, 1.3, .18, .26), groundLine: md(6, 1.2, .57, .4, .85),
      edge: md(7, 1.2, .58, .28, .62), edge2: br(10, 1, .92, .5, .82), strip: md(9, 1.1, .67, .22, .5),
      spark: br(11, 1, .83, .9, 1), partA: br(11, 1, .83, .6, 1), partB: dk(7, 1.3, .6, 1),
      outer0: dk(0, 1.25, 0, 0), mid0: md(9, 1.15, .59, 0, 0),   // 全透明版：渐变外缘化开用（慧光/光柱两案）
    };
  }

  // 牌面 → 光焰参数
  _auraBuild(r, tN) {
    const shares = [], cnt = {};
    const o = r.origin ? Origins.byId(r.origin) : null;
    shares.push([o ? (o.growth ? 1 + Origins.gstage(r, o.id) : o.tier) : 0, 8]);   // 命格算 8 份：命格定主色（原 3 份=头一张占 1/4，灰白阶心法一多，金色就被冲成白——2026-12-03 用户再问「选了金色命格罩子怎么是白的」）
    let nAll = 0;
    for (const [id, n] of Object.entries(r.talents || {})) {
      const t = Talents.byId(+id); if (!t) continue;
      const tt = t.growth ? 1 + Talents.gstage(r, t.id) : t.tier;                 // 成长心法按当前阶段算档
      nAll += n;
      if (tt > 0) cnt[tt] = (cnt[tt] || 0) + n;                                  // 凡阶灰白不给色相投票（只算深浅），不然金字照样被掺白
    }
    for (const k in cnt) shares.push([+k, cnt[k]]);
    const n = Object.values(cnt).reduce((a, b) => a + b, 0);
    const d = Math.min(1, nAll / 9);                   // 深浅：满 9 层心法到顶（凡阶也算修炼量，只是不抢色）
    let lin = this._mix(shares, tN).lin, pulse = 0;
    const fl = this._auraFlash;
    if (fl && tN < fl.t0 + fl.dur) {                   // 拿牌融色：从「还没这张牌」的颜色过渡到「有了这张牌」的颜色
      const k = U.clamp((tN - fl.t0) / fl.dur, 0, 1), e = k * k * (3 - 2 * k);
      if (fl.col) {                                    // 觉醒光焰（批2）：col=[r,g,b] 线色通道——整罩按线色闪 900ms 再淡回本命混色
        const lc = this._lin(fl.col), cur = this._mix(shares, tN).lin;
        lin = cur.map((x, i) => x + (lc[i] - x) * (1 - e));
        pulse = 1 - e;
      } else {
        const pre = this._mix(shares.map(s => s[0] === fl.tier ? [s[0], s[1] - 1] : s), tN).lin;
        lin = lin.map((x, i) => pre[i] + (x - pre[i]) * e);
        pulse = 1 - e;
      }
    }
    if (Origins.has(r, 'putongren')) {                 // 七彩·普通人罢了（2026-12-11 用户拍彩蛋）：霓虹流光——色相随时间转圈的动态彩虹罩
      const pal = [[255, 107, 129], [255, 209, 102], [125, 232, 154], [106, 180, 240], [200, 162, 255], [230, 234, 244]];
      const k = (tN * 0.55) % pal.length, i0 = Math.floor(k), fr = k - i0;   // 光罩转速减半 1.1→0.55（一圈5.5秒→10.9秒，2026-12-15 用户拍「再慢点，还是刺眼」）
      const c0 = pal[i0], c1 = pal[(i0 + 1) % pal.length];
      lin = this._lin([0, 1, 2].map(i => c0[i] + (c1[i] - c0[i]) * fr));
    }
    return { n, d, pulse, pal: this._auraPal(this._srgb(lin), d), tA: tN * (0.42 + 0.58 * d), grow: 0.92 + 0.08 * d };
  }

  // 底壳层（画在角色背后）：三阶赛璐璐高对比气焰壳 + 向外炸射的长锐气刃 + 脚底爆气压纹（道数/长度随深浅涨）
  _drawAuraBack(ctx, px0, py0, A, tN) {
    const st = Main.auraStyle || 'shield';            // 样式开关（Main.auraStyle，默认贴身能量罩；2026-12-02 三案对比，慧光试过「不如原来的」换回）：shield=贴身能量罩（在用）/ halo=身后慧光喷涌 / pillar=灵气光柱冲天（两案代码保留未删，日后当素材）
    if (st !== 'shield') return st === 'pillar' ? this._pillarBack(ctx, px0, py0, A, tN) : this._haloBack(ctx, px0, py0, A, tN);
    ctx.save();
    ctx.lineJoin = 'round';                             // 圆头接：描边不出尖角（2026-12-02 用户定「柔化棱角的星芒放射爆发」）
    const P = A.pal, grow = A.grow, d = A.d, tA = A.tA;
    const rr = (3.2 + 2.2 * d) * grow;                 // 倒圆半径：刺尖钝成圆头，不起锋利尖角，也不软成水滴

    // ① 脚底爆气气浪（贴地扁平齿纹，齿尖倒圆）
    const gN = 14, gp = [];
    for (let i = 0; i < gN; i++) {
      const a = (i / gN) * Math.PI * 2;
      const sp = (i % 2 === 0 ? 1.18 + 0.12 * Math.sin(tA / 80 + i) : 0.88);
      gp.push([px0 + Math.cos(a) * 26 * grow * sp, py0 + 1 + Math.sin(a) * 6 * sp]);
    }
    this._tracePoly(ctx, gp, 1.6);
    ctx.fillStyle = P.ground;
    ctx.fill();
    ctx.strokeStyle = P.groundLine; ctx.lineWidth = 1.5; ctx.stroke();

    // ② 向外爆发的长锐气刃（many long sharp energy blades bursting outward，明显探出壳外）：起手 4 束短而细 → 满状态 14 束
    const bladeN = Math.round(4 + 10 * d), lenK = 0.45 + 0.55 * d, wK = 0.6 + 0.4 * d;
    const cy = py0 - 35;
    for (let i = 0; i < bladeN; i++) {
      const a = -Math.PI * 1.15 + (i / (bladeN - 1)) * Math.PI * 1.30;
      const ca = Math.cos(a), sa = Math.sin(a);
      const pulse = 0.65 + 0.45 * Math.abs(Math.sin(tA / 68 + i * 1.67));
      const baseX = px0 + ca * 26 * grow, baseY = cy + sa * 40 * grow;
      // 气刃斜向外上方炸射（bursting outward + curling upwards）
      const dx = ca * 0.92, dy = sa - 0.42;
      const dl = Math.hypot(dx, dy) || 1;
      const ux = dx / dl, uy = dy / dl;
      const len = (21 + (i % 3) * 7 + 6 * d) * pulse * lenK;
      const w = (2.7 + (i % 2) * 1.2) * (0.85 + 0.2 * pulse) * wK;   // 根部加厚：刺要厚实，但仍是收尖的放射刺，不是圆棒
      const nx = -uy * w, ny = ux * w;
      const tipX = baseX + ux * len, tipY = baseY + uy * len;
      ctx.beginPath();
      ctx.moveTo(baseX + nx, baseY + ny);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(baseX - nx, baseY - ny);
      ctx.closePath();
      ctx.fillStyle = P.blade; ctx.fill();
      ctx.strokeStyle = P.blade; ctx.lineWidth = 1.7 + 0.9 * d; ctx.stroke();   // 同色圆头描边=只把刺尖钝成圆头（保留放射刺与迸发感，不出锋利尖角）
      ctx.strokeStyle = P.bladeLine; ctx.lineWidth = 0.8; ctx.stroke();
      // 内锐亮芯（高对比赛璐璐）
      ctx.beginPath();
      ctx.moveTo(baseX + nx * 0.45, baseY + ny * 0.45);
      ctx.lineTo(baseX + ux * len * 0.84, baseY + uy * len * 0.84);
      ctx.lineTo(baseX - nx * 0.45, baseY - ny * 0.45);
      ctx.closePath();
      ctx.fillStyle = P.bladeCore; ctx.fill();
    }

    // ③ 三阶赛璐璐人形气焰壳（外深→中明→内贴身白热强边光，画在角色后方=绝不糊人）
    const pOuter = this._auraSilhouette(px0, py0, 1.03 * grow, d, tA, 0);
    this._tracePoly(ctx, pOuter, rr);
    ctx.fillStyle = P.outer; ctx.fill();
    ctx.strokeStyle = P.line; ctx.lineWidth = 3.1; ctx.stroke();
    ctx.strokeStyle = P.line2; ctx.lineWidth = 1.5; ctx.stroke();

    const pMid = this._auraSilhouette(px0, py0, 0.89 * grow, d, tA, 2.1);
    this._tracePoly(ctx, pMid, rr);
    ctx.fillStyle = P.mid; ctx.fill();
    ctx.strokeStyle = P.midLine; ctx.lineWidth = 1.8; ctx.stroke();

    const pInner = this._auraSilhouette(px0, py0, 0.76 * grow, d, tA, 4.3);
    this._tracePoly(ctx, pInner, rr);
    ctx.fillStyle = P.inner; ctx.fill();

    // 拿牌融色时轻亮一下（随过渡余量淡出）
    if (A.pulse > 0.01) {
      ctx.globalAlpha = A.pulse * 0.55;
      this._tracePoly(ctx, pOuter, rr); ctx.fillStyle = P.mid; ctx.fill();
      this._tracePoly(ctx, pMid, rr); ctx.fillStyle = P.inner; ctx.fill();
      this._tracePoly(ctx, pInner, rr); ctx.fillStyle = '#ffffff'; ctx.fill();
    }

    ctx.restore();
  }

  // 前景层（画在角色前面）：极轻半透明边光壳（中间全透明不挡脸）+ 两侧前掠细火舌 + 狂暴蓝白闪电弧与电火花（道数/跳速随深浅涨）
  _drawAuraFront(ctx, px0, py0, A, tN) {
    if ((Main.auraStyle || 'shield') !== 'shield') { this._auraEmit(px0, py0, A, tN); return; }   // 慧光/光柱：前景只留升腾粒子；只有贴身能量罩才有前景层
    ctx.save();
    ctx.lineJoin = 'round';
    const P = A.pal, grow = A.grow, d = A.d, tA = A.tA;
    const cy = py0 - 35, rr = (3.2 + 2.2 * d) * grow;

    // ① 边缘半透明光轮廓（仅描边不遮脸，营造“被气焰壳包裹”的立体厚度感；线偏厚实、顶点倒圆）
    const pEdge = this._auraSilhouette(px0, py0, 0.98 * grow, d, tA, 0.7);
    this._tracePoly(ctx, pEdge, rr);
    ctx.strokeStyle = P.edge; ctx.lineWidth = 2.8; ctx.stroke();
    ctx.strokeStyle = P.edge2; ctx.lineWidth = 1.2; ctx.stroke();

    // ② 躯干外沿 4 缕向上卷曲的前景细长半透明焰条（贴外侧掠过，不遮脸与双脚）
    for (let k = 0; k < 4; k++) {
      const side = k % 2 === 0 ? -1 : 1;
      const phase = tA / 80 + k * 1.9;
      const sx = px0 + side * (18 + (k >> 1) * 7) * grow;
      const sy = py0 - 6 - (k >> 1) * 16;
      const h = (16 + 9 * Math.abs(Math.sin(phase))) * grow * (0.45 + 0.55 * d);
      const curl = side * (3.5 + 2.5 * Math.sin(phase * 1.3));
      ctx.beginPath();
      ctx.moveTo(sx - side * 1.8, sy);
      ctx.lineTo(sx + curl, sy - h);
      ctx.lineTo(sx + side * 1.8, sy - 3);
      ctx.closePath();
      ctx.fillStyle = P.strip; ctx.fill();
      ctx.strokeStyle = P.strip; ctx.lineWidth = 1.6; ctx.stroke();   // 同色圆头描边：焰条顶端钝圆、条身厚实
    }

    // ③ 标志性超赛3蓝白狂暴闪电弧（离散帧跳换，沿气焰边缘狂窜；起手 160ms 一跳，满状态 65ms）
    const tick = Math.floor(tA / (160 - 95 * d));
    const hash = (n) => {
      const v = Math.sin(n * 127.1 + tick * 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const boltN = 1 + Math.round(1.6 * d);              // 起手 1 道 → 满状态 3 道
    for (let b = 0; b < boltN; b++) {
      const a0 = -Math.PI * 0.95 + hash(b * 13 + 1) * Math.PI * 1.75;
      const span = (0.42 + hash(b * 13 + 2) * 0.58) * (hash(b * 13 + 3) < 0.5 ? 1 : -1);
      const segs = 5;
      const pts = [];
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const aa = a0 + span * u;
        const radX = (28 + (hash(b * 31 + s * 7) - 0.4) * 15) * grow;
        const radY = (42 + (hash(b * 31 + s * 7 + 3) - 0.4) * 18) * grow;
        let bx = px0 + Math.cos(aa) * radX;
        let by = cy + Math.sin(aa) * radY;
        if (by > py0 + 4) by = py0 + 4;
        pts.push([bx, by]);
      }
      // 电光青蓝外边 + 纯白锐芯（细锐凌厉）
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s][0], pts[s][1]);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.92)'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.strokeStyle = '#f5fdff'; ctx.lineWidth = 1.1; ctx.stroke();

      // 局部小分叉
      if (pts.length > 3 && hash(b * 19 + 5) < 0.72) {
        const m = pts[2];
        const fx = m[0] + (hash(b * 23 + 1) - 0.5) * 18;
        const fy = m[1] + (hash(b * 23 + 2) - 0.5) * 18;
        ctx.beginPath(); ctx.moveTo(m[0], m[1]); ctx.lineTo(fx, fy);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)'; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.85; ctx.stroke();
      }
    }

    // ④ 边缘噼啪电火花（crackling sparks along the edge；每三颗一颗带本档色）
    const spN = Math.round(2 + 5 * d);
    for (let i = 0; i < spN; i++) {
      const aa = hash(i * 17 + 9) * Math.PI * 2;
      const sx = px0 + Math.cos(aa) * (27 + hash(i * 17 + 10) * 14) * grow;
      const sy = Math.min(py0 + 2, cy + Math.sin(aa) * (40 + hash(i * 17 + 11) * 18) * grow);
      const r0 = 2.2 + hash(i * 17 + 12) * 2.4;
      ctx.strokeStyle = i % 3 === 0 ? P.spark : '#7dd3fc';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx - r0, sy); ctx.lineTo(sx + r0, sy);
      ctx.moveTo(sx, sy - r0); ctx.lineTo(sx, sy + r0);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - 0.8, sy - 0.8, 1.6, 1.6);
    }

    this._auraEmit(px0, py0, A, tN);                  // ⑤ 升腾粒子（三案共用）

    ctx.restore();
  }

  // 升腾粒子：本档色尖刺气刃 + 蓝白电火星（高对比、高速上窜；起手 120ms 一批 2 粒 → 满状态 50ms 一批 3 粒）
  _auraEmit(px0, py0, A, tN) {
    const P = A.pal, grow = A.grow, d = A.d, tA = A.tA;
    if (tA - (this._auraP || 0) > 120 - 70 * d) {
      this._auraP = tA;
      const cnt = d < 0.35 ? 2 : 3;
      for (let k = 0; k < cnt; k++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const isSpark = k === 2 && Math.random() < 0.55;
        this.parts.push({
          x: px0 + side * (14 + Math.random() * 18) * grow,
          y: py0 + 2 - Math.random() * 24,
          vx: side * (8 + Math.random() * 10),
          vy: -115 - Math.random() * 65,
          t: 0, dur: isSpark ? 0.32 : 0.48,
          color: isSpark ? (Math.random() < 0.5 ? '#7dd3fc' : '#ffffff') : (Math.random() < 0.4 ? P.partA : P.partB),
          size: isSpark ? 2.5 : (k === 0 ? 3.8 : 2.8),
          flame: true, spark: isSpark,
        });
      }
    }
  }

  // ---- 方案二：慧光喷涌（2026-12-02 用户提的对比案）：人物身后一张光盘 + 向外放射的光条（慢转、各自明灭）+ 头后光环，全画在人物背后 ----
  _haloBack(ctx, px0, py0, A, tN) {
    const P = A.pal, d = A.d, tA = A.tA, cy = py0 - 44;       // 光心在胸口偏上：光从人物背后往外喷
    const R = 24 + 34 * d;                                    // 光盘半径：起手一小团 → 满状态罩到整个人
    ctx.save();
    ctx.lineJoin = 'round';
    const ray = (i, N, long) => {                             // 一根放射光条：根埋在光心附近，尖端朝外，尖端倒圆、根部厚
      const a = tA / 9000 + (i / N) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), nx = -sa, ny = ca;
      const wave = 0.72 + 0.28 * Math.sin(tA / 520 + i * 1.7);
      let len = R * (long ? 1.30 + 0.30 * wave : 0.82 + 0.16 * wave);
      if (sa > 0.6) len *= 0.6;                               // 朝下的光条短一截，不拖到地底下
      const half = long ? 3.8 + 2.6 * d : 2.4 + 1.8 * d;
      const bx = px0 + ca * 10, by = cy + sa * 10, tx = px0 + ca * len, ty = Math.min(cy + sa * len, py0 + 2);
      this._tracePoly(ctx, [[bx + nx * half, by + ny * half], [tx, ty], [bx - nx * half, by - ny * half]], 1.6 + 1.6 * d);
      ctx.fillStyle = long ? P.outer : P.mid; ctx.globalAlpha = (long ? 0.6 : 0.45) + 0.4 * wave; ctx.fill();
      ctx.strokeStyle = long ? P.outer : P.mid; ctx.lineWidth = 1.4 + 1.8 * d; ctx.stroke();   // 同色圆头描边：尖端钝圆、光条厚实
      ctx.globalAlpha = 1;
    };
    // ① 长光条（画在光盘下面，探出光盘一大截，是「喷涌」的主力）
    const N = Math.round(10 + 16 * d);
    for (let i = 0; i < N; i += 2) ray(i, N, true);
    // ② 背后光盘：中心亮、外缘化开
    const g = ctx.createRadialGradient(px0, cy, 2, px0, cy, R);
    g.addColorStop(0, P.inner); g.addColorStop(0.45, P.mid); g.addColorStop(1, P.outer0);
    ctx.globalAlpha = 0.55 + 0.45 * d;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(px0, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    // ③ 短光条（压在光盘上面，半透明，和长光条交错）
    for (let i = 1; i < N; i += 2) ray(i, N, false);
    // ④ 头后光环：随深浅变粗变亮
    ctx.globalAlpha = 0.35 + 0.65 * d;
    ctx.beginPath(); ctx.arc(px0, py0 - 60, 14 + 8 * d, 0, Math.PI * 2);
    ctx.strokeStyle = P.midLine; ctx.lineWidth = 1.8 + 2.6 * d; ctx.stroke();
    ctx.globalAlpha = 1;
    // ⑤ 脚底光晕
    ctx.fillStyle = P.ground;
    ctx.beginPath(); ctx.ellipse(px0, py0, 22 + 14 * d, 5 + 3 * d, 0, 0, Math.PI * 2); ctx.fill();
    // 拿牌融色时轻亮一下
    if (A.pulse > 0.01) {
      ctx.globalAlpha = A.pulse * 0.5; ctx.fillStyle = P.inner;
      ctx.beginPath(); ctx.arc(px0, cy, R, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // ---- 方案三：灵气冲天（我加的对比案）：人物身后一道光柱从脚下往上喷涌，脚下最亮、往上收，顶端几股火舌往上舔，柱边竖向流光上窜 ----
  _pillarBack(ctx, px0, py0, A, tN) {
    const P = A.pal, d = A.d, tA = A.tA;
    const H = 46 + 96 * d;                                    // 柱高：起手齐肩 → 满状态冲出头顶一大截
    const W = 13 + 15 * d;                                    // 柱半宽（满状态比人物略宽，两侧露得出光）
    const edge = (u, ph) => W * (1 - 0.5 * u * u) * (0.84 + 0.16 * Math.sin(tA / 140 - u * 5 + ph));   // 柱边：越往上越收，随时间起伏
    const body = (k) => {                                     // 柱体轮廓（k=宽度倍数）
      const pts = [], segs = 6;
      for (let i = 0; i <= segs; i++) { const u = i / segs; pts.push([px0 - edge(u, 0) * k, py0 - u * H]); }
      for (let i = segs; i >= 0; i--) { const u = i / segs; pts.push([px0 + edge(u, 1.3) * k, py0 - u * H]); }
      return pts;
    };
    ctx.save();
    ctx.lineJoin = 'round';
    // ① 外层柔光：宽一圈的淡光柱，给「喷涌」衬底
    if (d > 0.05) {
      this._tracePoly(ctx, body(1.6), 3 + 2 * d);
      const g0 = ctx.createLinearGradient(0, py0, 0, py0 - H);
      g0.addColorStop(0, P.outer); g0.addColorStop(1, P.outer0);
      ctx.globalAlpha = 0.35 * d; ctx.fillStyle = g0; ctx.fill(); ctx.globalAlpha = 1;
    }
    // ② 柱体：左右边缘随时间轻轻起伏，越往上越收，顶上化开
    const pts = body(1);
    this._tracePoly(ctx, pts, 2 + 2 * d);
    const g = ctx.createLinearGradient(0, py0, 0, py0 - H);
    g.addColorStop(0, P.inner); g.addColorStop(0.35, P.mid); g.addColorStop(1, P.outer0);
    ctx.fillStyle = g; ctx.fill();
    // ③ 顶端火舌：3~6 股往上舔，尖端倒圆，左右摆动
    const tn = 3 + Math.round(3 * d);
    for (let i = 0; i < tn; i++) {
      const u = tn === 1 ? 0.5 : i / (tn - 1);
      const x0 = px0 + (u - 0.5) * W * 1.1;
      const wave = Math.sin(tA / 170 + i * 2.1);
      const len = (10 + 36 * d) * (0.7 + 0.3 * wave), half = 2.4 + 2.0 * d;
      const base = py0 - H + 12 - (1 - Math.abs(u - 0.5) * 2) * 8 * d;   // 中间的舌根略高
      this._tracePoly(ctx, [[x0 - half, base], [x0 + wave * 4 * d, base - len], [x0 + half, base]], 1.8 + 1.4 * d);
      ctx.fillStyle = P.mid; ctx.globalAlpha = 0.75 + 0.25 * wave; ctx.fill();
      ctx.strokeStyle = P.mid; ctx.lineWidth = 1.4 + 1.4 * d; ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = P.inner;
      ctx.beginPath(); ctx.ellipse(x0 + wave * 2 * d, base - len * 0.4, half * 0.55, len * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    }
    // ④ 脚下亮盘 + 地面光晕
    ctx.fillStyle = P.mid;
    ctx.beginPath(); ctx.ellipse(px0, py0 - 2, W * 0.95, 4 + 2.5 * d, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = P.ground;
    ctx.beginPath(); ctx.ellipse(px0, py0, 24 + 18 * d, 5 + 3 * d, 0, 0, Math.PI * 2); ctx.fill();
    // ⑤ 柱边竖向流光：细光条贴着柱边自下而上窜，越上越淡
    const sn = 2 + Math.round(4 * d);
    ctx.lineCap = 'round';
    for (let i = 0; i < sn; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const ph = ((tA / 900 + i * 0.37) % 1 + 1) % 1;          // 0→1 自下而上
      const x = px0 + side * (edge(ph, 0) + 2 + (i >> 1) * 3.5);
      ctx.globalAlpha = 0.9 * (1 - ph);
      ctx.strokeStyle = P.midLine; ctx.lineWidth = 1.5 + 1.2 * d;
      ctx.beginPath(); ctx.moveTo(x, py0 - ph * H); ctx.lineTo(x, py0 - ph * H + 9 + 16 * d); ctx.stroke();
    }
    // 拿牌融色时轻亮一下
    if (A.pulse > 0.01) {
      ctx.globalAlpha = A.pulse * 0.5; ctx.fillStyle = P.mid;
      this._tracePoly(ctx, pts, 2 + 2 * d); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

;
// ----- js/game/room_table.js -----
// ============================================================
// 结算界面与读狗押局（waveask 弹窗）：自 room.js 拆出（2026-11-27 整理批 B）
// 范围：挑宝带走 / 猜一把 / 直接买断 / 命上桌搏命局 / 品质提升 / 香火重抽——
//       普通档台面与读狗押局台面的全部交互(_waveAskClick)与绘制(_drawWaveAsk)
// 形式：RoomScene 类体在 room.js，本文件 Object.assign 原型续写；
//       加载顺序必须晚于 room.js（index.html 已排好，勿动）。
// 注意：v9 关间卡死系统（清场门牌）已随门牌一并清光（2026-11-28），
//       本文件的 modal.cards 牌局是全库唯一 card 系统。
// ============================================================
const TABLE_RULES = '台面规矩 - 揭盖猜大小，猜对了，宝物归你。不想猜，按标价直接买走。猜错了：宝物退回摊主，出的那条命不退，功德再扣20%（至少10）。一个结算界面只许赢一件。';   // 规矩教学记账键（tipSeen 按全文存档，改一字=人人重教一遍，勿轻动）
const LEVER_BET_FOLD = 'leverBetFold';              // 赌桌折叠记账键（2026-12-11 用户拍「三钮主面+赌桌折叠」）：tipsSeen 按键存档（非规矩那种按全文），键在=点过收起或离开过总台，此后总台赌桌默认收起；键不在=本存档头一回见总台，展开教一遍

Object.assign(RoomScene.prototype, {
  // ---------- 读狗押局（lever 台面牌局，拍板§三之二）：一切牌局按钮必须玩家手点，托管永不代点 ----------
  _cardDeal(kind, extra) {                            // 开一把：先掷输赢（默认五五开，翻倍邀局45%）再按输赢发两张不重复的牌——牌面永远和判定自洽
    let mine = U.randInt(1, 13), dl = U.randInt(1, 13);
    while (dl === mine) dl = U.randInt(1, 13);
    const rate = (extra && extra.winRate != null) ? extra.winRate : 0.5;
    const win = Math.random() < rate;
    if ((mine > dl) !== win) { const t = mine; mine = dl; dl = t; }
    return Object.assign({ kind, stage: 'deal', t: 0, win, mine, dl }, extra || {});
  },

  _cardTick(dt) {                                     // 翻牌节奏：牌背0.35s → 翻面比点0.5s → 出结果（结算在进 done 那一刻落账）
    const c = this.modal.cards;
    c.t += dt;
    if (c.stage === 'deal' && c.t >= 0.35) { c.stage = 'reveal'; c.t = 0; }
    else if (c.stage === 'reveal' && c.t >= 0.5) { c.stage = 'done'; this._cardResolve(c); }
  },

  _cardResolve(c) {
    const M = this.modal, r = Rogue.run;
    if (c.kind === 'item') {                          // 猜一把：赢=货到手；输=货退庄家+开局扣的1心照扣+本波功德-20%
      if (c.win) {
        M.stake = { item: c.item, raises: 0 };
        M.wonItem = true;                             // 同一结算界面只许赢一件（carry 槽只有一格）
        if (Origins.has(r, 'hongyun')) {              // 鸿运当头：奖励宝物×2——第二件同层另掷，两件当场生效，见好就收时二选一落袋
          M.stake.extra = Equip.roll(r.layer + 2, r);
          Equip.putOn(r, c.item);
          Equip.putOn(r, M.stake.extra);
          this.float('鸿运当头 - 宝物×2 当场生效', '#ffd166', 180, this.mapY + 144, 13);
        }
        Sfx.play('chest');
        this.float(`你的牌大 - 【${c.item.name}】到手`, '#ffd166', 180, this.mapY + 120, 13);
      } else {
        M.opts.splice(c.idx, 1);                      // 该件从台面消失（退回庄家）
        const pen = Math.max(10, Math.ceil(Math.max(0, CONFIG.meritEarned(r)) * 0.2));   // 已赚功德-20%（至少10）：规矩句写的「功德再扣20%」是玩家对自己已赚的20%——原先用|r.merit|×0.2，邪修-99999底盘下输了猜一把=当场扣约2万功德（12-15 高手机器人试玩前核实代码时发现，散修/仙二代 meritEarned=merit 行为不变）
        r.merit -= pen;
        Sfx.play('lose');
        this.float('输了 - 宝物退回，白扣1条命', '#ff6b81', 180, this.mapY + 120, 12);
        this.float(`摊主扣走功德 -${pen}`, '#ff9f6b', 180, this.mapY + 144, 12);
      }
    } else if (c.kind === 'raise') {                  // 加注抬阶：赢=品阶+1重掷词条；输=心白扣，货还在手（品阶不降）
      if (c.win) {
        M.stake.item = Equip.raiseTier(M.stake.item, r.layer);
        M.stake.raises++;
        if (Origins.has(r, 'hongyun')) Equip.putOn(r, M.stake.item);   // 鸿运当头：抬的是上身第一件，同步换装
        Sfx.play('levelup');
        this.float(`品质提升到${Equip.TIERS[Math.min(M.stake.item.tier, 4)]} - 【${M.stake.item.name}】`, '#c8a2ff', 180, this.mapY + 120, 13);
      } else {
        Sfx.play('lose');
        this.float('输了 - 白扣1条命，宝物还在', '#ff9f6b', 180, this.mapY + 120, 12);
      }
    } else if (c.kind === 'allin') {                  // 翻倍邀局（2026-12-01）：出一半命，赢翻倍且超出上限同步涨寿命上限，输扣半
      if (c.win) {
        const after = r.hp + 2 * c.N, mh = Talents.maxHp(r);
        if (after > mh) r.maxHpBonus += (after - mh);
        r.hp = after;
        Sfx.play('levelup');
        this.float(`翻倍邀局 - 赢 - +${c.N}条命`, '#ffe66d', 180, this.mapY + 120, 13);
      } else {
        Sfx.play('hurt');
        this.float(`翻倍邀局 - 输 - 支付${c.N}条命`, '#ff6b81', 180, this.mapY + 120, 13);
      }
    } else {                                          // 心上桌：赢变2N心（净+N），输归零（开局已扣N）
      if (c.win) { r.hp = Math.min(Talents.maxHp(r), r.hp + 2 * c.N); Sfx.play('heal'); this.float(`搏命局 - 赢 - +${c.N}条命`, '#7de89a', 180, this.mapY + 120, 12); }
      else { Sfx.play('hurt'); this.float(`搏命局 - 输 - 支付${c.N}条命`, '#ff6b81', 180, this.mapY + 120, 12); }
    }
  },

  _carryWrite(it) {                                   // 落袋=写入收手挑宝的 carry 槽（Save+localStorage 双写，沿用现有语义，下局开局自动上身）
    Save.data._carry = it;
    try { localStorage.setItem('zyz_carry', JSON.stringify(it)); } catch (e) { /* 隐身模式等写不进就算了 */ }
  },

  _leverTableClick(M, bid) {                          // 返回 true=已消费；被锁的钮点不到（置灰），这里再挡一道
    const r = Rogue.run;
    if (bid === 'wa_payoff') {                        // 功德两清（用户拍 2026-12-11）：本局已赚功德≥250 且本局未用过→此后每波透支利息不再扣（递增后的也归零）。即时结算档：当场扣功德当场生效（已赚口径=净功德减 -99999 底盘，2026-12-11 集成修正）
      const cost = CONFIG.ROGUE.LEVER_PAYOFF_COST;
      if (r._leverPayoff || CONFIG.meritEarned(r) < cost) return true;
      r.merit -= cost;
      r._leverPayoff = true;
      Sfx.play('chest');
      this.float(`功德两清 -${cost}`, '#ffd166', 180, this.mapY + 120, 13);
      this.float('两清 - 之后不再扣命', '#7de89a', 180, this.mapY + 144, 13);   // 成交浮字逐字（横线分隔，一行一条）
      return true;
    }
    if (bid.startsWith('stake_') || bid.startsWith('buy_')) {   // 猜一把 / 直接买断：同一台面只许赢一件，赢过/买过全灰
      const i = +bid.slice(bid.startsWith('stake_') ? 6 : 4);
      const it = M.opts[i];
      if (!it || M.cards || M.stake || M.wonItem) return true;
      if (bid.startsWith('stake_')) {                 // 猜一把：开局先扣1心
        if (r.hp < 2) return true;                    // 扣心底线：押完必须剩1心
        r.hp -= 1;
        M.cards = this._cardDeal('item', { item: it, idx: i });
        Sfx.play('event');
      } else {                                        // 直接买断：不开牌，付心直接落袋
        const cost = Equip.BUYOUT_HEARTS[Math.min(it.tier, Equip.BUYOUT_HEARTS.length - 1)];
        if (r.hp < cost + 1) return true;
        r.hp -= cost;
        M.opts.splice(i, 1);
        M.wonItem = true;
        this._carryWrite(it);
        Sfx.play('chest');
        this.float(`付${cost}条命 - 【${it.name}】到手`, '#ffd166', 180, this.mapY + 120, 12);
      }
      return true;
    }
    if (bid === 'allin_go') {                         // 翻倍邀局：DU狗非闸总台波（5/10/20/25）每台限一次，出一半命45%赢翻倍
      if (M.cards || M.stake || M.gate || ![5, 10, 20, 25].includes(r.wave) || r._allinWave === r.wave || r.hp < 4) return true;
      const N = Math.max(2, Math.floor(r.hp / 2));
      r.hp -= N;
      r._allinWave = r.wave;
      M.cards = this._cardDeal('allin', { N, winRate: 0.45 });
      Sfx.play('event');
      return true;
    }
    if (bid.startsWith('heart_')) {                   // 心上桌：三档注，每台最多三把，永远留1心
      const N = +bid.slice(6);
      if (M.cards || M.stake || M.tablePlays >= CONFIG.ROGUE.LEVER.TABLE_PLAY_MAX || r.hp < N + 1) return true;
      r.hp -= N;
      M.tablePlays++;
      M.cards = this._cardDeal('heart', { N });
      Sfx.play('event');
      return true;
    }
    if (bid === 'bagIt') {                            // 携宝转世重开（旧称见好就收，2026-12-03 用户拍改叫）：手货落袋（carry 槽），牌局台收场重开新局；鸿运当头先进二选一
      if (!M.stake || (M.cards && M.cards.stage !== 'done')) return true;
      if (M.stake.extra && !M.stake.picking) {
        M.stake.picking = true;
        return true;
      }
      this._carryWrite(M.stake.item);
      this.float(`携宝转世重开 - 【${M.stake.item.name}】下局上身`, '#ffd166', 180, this.mapY + 120, 12);
      Sfx.play('chest');
      M.stake = null; M.cards = null;
      return true;
    }
    if (bid === 'pickA' || bid === 'pickB') {         // 鸿运当头二选一：带走选中件，另一件局末消失（两件本局都已生效）
      if (!M.stake || !M.stake.extra) return true;
      const it = bid === 'pickA' ? M.stake.item : M.stake.extra;
      this._carryWrite(it);
      this.float(`携宝转世重开 - 【${it.name}】下局上身`, '#ffd166', 180, this.mapY + 120, 12);
      Sfx.play('chest');
      M.stake = null; M.cards = null;
      return true;
    }
    if (bid === 'raiseIt') {                          // 加注抬阶：再扣1心开一把，赢则品阶+1（最多连抬两次）
      if (!M.stake || M.stake.raises >= CONFIG.ROGUE.LEVER.RAISE_MAX || (M.cards && M.cards.stage !== 'done')) return true;
      if (r.hp < 2) return true;
      r.hp -= 1;
      M.cards = this._cardDeal('raise', {});
      Sfx.play('event');
      return true;
    }
    if (bid === 'cardDone') {                         // 知道了/继续：收牌局面（无手货时；有手货只走落袋/抬阶）
      if (M.stake || !M.cards || M.cards.stage !== 'done') return true;
      M.cards = null;
      return true;
    }
    return false;
  },

  // ---------- 读狗押局绘制（lever 总台专属；普通档台面在 draw() 原样不动） ----------
  _playCard(ctx, x, y, w, h, v, faceUp, tag) {        // 像素小牌：牌背织纹 / 牌面点数（A~K 四花色，红黑二色）
    ctx.fillStyle = faceUp ? '#f2ecd8' : '#3d4368';
    ctx.strokeStyle = '#8a7a4a'; ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, w, h); ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (!faceUp) {                                    // 牌背：内框+菱心
      ctx.strokeStyle = '#565f8c'; ctx.lineWidth = 1;
      ctx.strokeRect(x + 5.5, y + 5.5, w - 11, h - 11);
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y + 15); ctx.lineTo(x + w / 2 + 12, y + h / 2);
      ctx.lineTo(x + w / 2, y + h - 15); ctx.lineTo(x + w / 2 - 12, y + h / 2);
      ctx.closePath(); ctx.strokeStyle = '#d9b45a'; ctx.stroke();
    } else {
      const rank = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][v - 1];
      const suit = ['♠', '♥', '♣', '♦'][v % 4];
      ctx.fillStyle = (v % 4 === 1 || v % 4 === 3) ? '#c0392b' : '#232741';
      ctx.textAlign = 'left';
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.fillText(rank + suit, x + 5, y + 14);
      ctx.textAlign = 'center';
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
      ctx.fillText(rank + suit, x + w / 2, y + h / 2 + 18);
    }
    ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd'; ctx.textAlign = 'center';
    ctx.fillText(tag, x + w / 2, y + h + 12);
  },

  _drawLeverTable(ctx, M, r) {                        // 读狗总台：主面三件事（挑宝区/邪门·见好双钮/赌桌折叠钮）+ 闸口原位原样 + 赌桌五件收折叠（2026-12-11 用户拍「三钮主面+赌桌折叠」）
    const W = CONFIG.LOGICAL_W, w = 340, x = (W - w) / 2;
    const gate = M.gate;
    const canRedraw = !gate && !r.originRerolled && r.layer >= CONFIG.diffOf(r).redrawAt;
    const hasAllin = !gate && [5, 10, 20, 25].includes(r.wave);   // 翻倍邀局：DU狗非闸总台波出现（不挤闸波高度）
    const payoffOn = !r._leverPayoff && r.layer >= 6;             // 功德两清（用户拍 2026-12-11）：关6 起总台亮一次性档（用后档位消失；重开新局重置）——头一张能买的是波20 总台（关6=波16-18，波15 那张台还在关5）。
    // 不提前到每个总台：2026-12-11 曾提前（当时怕玩家活不到关6），12-13 撤回——电池里假人在第 3 波总台 8/8 局就买得起，买了整局利息为零，邪修的透支成了开头交 250 功德了事；前 5 波免息已经管了前期
    const lock = !!M.cards;                           // 牌局进行中（含手货收尾）：台面其余按钮全部置灰
    const n = Math.min(1, M.opts.length);             // 单项选择台（2026-12-09 用户拍「只亮一件」）：台面只摆一件货，其余不上桌
    const expanded = !Save.tipSeen(TABLE_RULES) || !!M.showRules;   // 没读过规矩=整版亮着教一遍（点「收起」才记账，2026-12-09 修首帧闪收）；读过=默认收起
    const betOpen = !Save.tipSeen(LEVER_BET_FOLD) || !!M.showBet;   // 赌桌折叠：本存档头一回见总台=展开教一遍；点过收起或离开过总台（leverBetFold 记账）=此后默认收起；M.showBet=本台手点展开（折叠钮永远可点，对齐规矩块「展开态永远画收起钮」前科）
    const hdr = expanded ? 116 : 56;
    const betH = betOpen ? 46 + (payoffOn ? 46 : 0) + (hasAllin ? 46 : 0) + 48 + (canRedraw ? 48 : 0) : 0;   // 赌桌五件（搏一把/两清/邀局/下波翻倍/重抽）只在展开态画，高度按折叠/展开两态各算各的——折叠态不留大白边、展开态不溢面板
    const h = hdr + n * 56 + betH + 58 + (gate ? 76 : 0) + 34 + 12;
    const y = Math.max(24, (CONFIG.LOGICAL_H - h) / 2 - 8);
    UI.panel(ctx, x, y, w, h, { border: gate && !M.gatePaid ? '#9a4a5a' : '#9a8a4a', corner: '#e8d9a0', color1: '#181c32' });
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
    const stgN = CONFIG.stageTitle(r.layer, r.mode);   // 结算界面标题带关名（2026-11-30；平民/DU狗分流）
    ctx.fillText(stgN && stgN.name ? `关${r.layer} ${stgN.name} - 第 ${r.wave} 波清完了` : `第 ${r.wave} 波清完了`, W / 2, y + 28);
    if (expanded) {
      UI.button(ctx, x + w - 58, y + 12, 46, 22, '收起', { id: 'wa_rules', size: 10, color: '#2b3050', border: '#9aa8dd' });   // 展开态永远给收起钮（首秀教学与手点展开共用；漏画=用户收不回去，2026-12-09 实机抓到）
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd';
      ctx.fillText('想明白修仙的意义吗？', W / 2, y + 48);
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';   // 押局规矩（2026-11-27 用户逐字拍板四行，原句未动只收进折叠）
      ctx.fillText('揭盖猜大小，猜对了，宝物归你。', W / 2, y + 66, w - 24);
      ctx.fillText('不想猜，按标价直接买走。', W / 2, y + 80, w - 24);
      ctx.fillText('猜错了：宝物退回摊主，出的那条命不退，功德再扣20%（至少10）。', W / 2, y + 94, w - 24);
      ctx.fillText('一个结算界面只许赢一件。', W / 2, y + 108, w - 24);
    } else {
      UI.button(ctx, x + w - 58, y + 12, 46, 22, '规矩', { id: 'wa_rules', size: 10, color: '#2b3050', border: '#9aa8dd' });   // 整版规矩收进这颗钮（词待用户过目）
    }
    let cy = y + hdr;
    if (M.opts.length) {                            // 挑宝区（单项选择，2026-12-09 用户拍「只亮一件不要就走出口」）：摊主只摆一件，猜/买二选一
      if (M._show == null) M._show = U.randInt(0, M.opts.length - 1);   // 摆哪件开局定死，不逐帧重掷
      const it = M.opts[M._show];
      const cost = Equip.BUYOUT_HEARTS[Math.min(it.tier, Equip.BUYOUT_HEARTS.length - 1)];
      ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#e6eaf4';
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.fillText(`${it.name} - ${Equip.SLOTS[it.slot] || it.slot}`, W / 2, cy + 12);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
      ctx.fillText(Equip.affixText(it), W / 2, cy + 27, w - 40);
      UI.button(ctx, x + 12, cy + 32, 150, 24, '猜一把 - 赢了白拿', { id: 'stake_' + M._show, size: 11, enabled: !lock && !M.wonItem && r.hp >= 2, color: '#7a4a2a', border: '#d9b45a' });
      UI.button(ctx, x + w - 162, cy + 32, 150, 24, `一口价 ${cost}条命`, { id: 'buy_' + M._show, size: 11, enabled: !lock && !M.wonItem && r.hp >= cost + 1, color: '#4a4480' });
      cy += 56;
    }
    if (betOpen) {                                    // 赌桌五件只在展开态画（2026-12-11 折叠拍）：相对顺序=原台面（搏一把→两清→邀局→下波翻倍→重抽，前三在此、后二在闸口后）
      {   // 搏一把（2026-12-09 用户拍「折成一颗」）：固定出1条命，赢翻倍输赔光，每个台面最多三把
        UI.button(ctx, x + 90, cy + 2, w - 180, 26, '搏一把 - 出1条命', { id: 'heart_1', size: 12, enabled: !lock && M.tablePlays < CONFIG.ROGUE.LEVER.TABLE_PLAY_MAX && r.hp >= 2, color: '#6d4a2f', border: '#ff9f6b' });
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText('赢翻倍，输赔光 - 每个结算界面最多三把', W / 2, cy + 38, w - 24);
        cy += 46;
      }
      if (payoffOn) {                                 // 功德两清（用户拍 2026-12-11）：一次性结清后续透支利息（递增后的也归零）——即时结算档，对齐「搏一把·出1条命」的 名称·代价 格式；功德不够照透支回血丹灰钮先例注一句
        const cost = CONFIG.ROGUE.LEVER_PAYOFF_COST;
        const afford = CONFIG.meritEarned(r) >= cost;   // 已赚口径（邪修净功德恒负=底盘人设，判定看本局赚的）
        UI.button(ctx, x + 90, cy + 2, w - 180, 26, `功德两清·功德${cost}`, { id: 'wa_payoff', size: 12, enabled: afford && !lock, color: '#5a4326', border: '#d9b45a' });
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = afford ? '#8f96b3' : '#6f7590';
        ctx.fillText(afford ? '之后每波不再扣命 - 本局一次' : '功德不够', W / 2, cy + 38, w - 24);
        cy += 46;
      }
      if (hasAllin) {                                 // 翻倍邀局：庄家特邀出一半命，45%翻倍（超上限照涨）
        const done = r._allinWave === r.wave;
        const halfN = Math.max(2, Math.floor(r.hp / 2));
        UI.button(ctx, x + 22, cy + 2, w - 44, 26, done ? '本波翻倍邀局已结' : `翻倍邀局 - 出一半命（${halfN}条）`, { id: 'allin_go', enabled: !lock && !done && r.hp >= 4, size: 11, color: '#7a2234', border: '#ff6b81' });
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff9f9f';
        ctx.fillText('赢翻倍，输扣半', W / 2, cy + 38, w - 24);
        cy += 46;
      }
    }
    UI.button(ctx, x + 12, cy + 4, 154, 34, '邪门外道', { id: 'wa_go', enabled: !(gate && !M.gatePaid) && !lock, color: '#1f6f43', border: '#7fce9e', size: 13 });
    UI.button(ctx, x + w - 166, cy + 4, 154, 34, '见好就收', { id: 'wa_cash', enabled: !lock, color: '#4a4480', size: 13 });
    ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
    ctx.fillText('妖气+1 - 奖励更多，也更危险', x + 89, cy + 50, 160);
    ctx.fillText(`带走40% - 最多${CONFIG.ROGUE.KEEP_CAP * Rogue.leverMult(Rogue.run)}`, x + w - 89, cy + 50, 160);
    cy += 58;
    if (gate) {                                     // 闸口区（读狗×3闸费照旧；牌局进行中同置灰）
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff6b81';
      ctx.fillText('此山是我开', W / 2, cy + 12);
      const pledgeCost = Math.max(1, Math.round(Talents.maxHp(r) * CONFIG.ROGUE.PLEDGE_PCT));
      const canPledge = !M.gatePaid && r._pledgeLeft > 0 && r.hp > pledgeCost + 1;   // 读狗总台：半价也赊账，功德深浅不论（普通档照旧查功德）
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9b291';
      ctx.fillText(`要打此路过，留下买路钱：${gate.toll} 功德。不够？欠着照样过。`, W / 2, cy + 26, w - 36);
      UI.button(ctx, x + 12, cy + 32, 154, 28, M.gatePaid ? '已交钱' : '交买路钱', { id: 'wa_pay', enabled: !M.gatePaid && !lock, color: '#1f6f43', size: 12 });
      UI.button(ctx, x + w - 166, cy + 32, 154, 28, '以命抵半', { id: 'wa_pledge', enabled: canPledge && !lock, color: '#6d4a2f', border: '#ff9f6b', size: 12 });
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      ctx.fillText('付出15%上限的命，买路钱减半。每局限两次。', W / 2, cy + 70, w - 36);
      cy += 76;
    }
    if (betOpen) {                                    // 赌桌折叠（2026-12-11 拍）：下波翻倍/功德重抽两件同样只在展开态画（位置照旧在闸口之后）
      const betOn = r._waveBet === r.wave + 1;        // 押注区：扣1心，下一波的波间保底×2（与普通档同款）
      UI.button(ctx, x + 90, cy + 2, w - 180, 28, betOn ? '已定下波翻倍' : '下波翻倍', { id: 'wa_bet', enabled: !lock && r.hp > 1 && !betOn, size: 12, color: '#6d4a2f', border: '#ff9f6b' });
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      ctx.fillText(betOn ? '已定 - 下一波奖励×2' : '扣1条命 - 下波奖励翻倍', W / 2, cy + 40, w - 36);
      cy += 48;
      if (canRedraw) {                                // 功德重抽：关≥6每局一次；闸波台禁用（与普通档同款）
        const afford = Save.data.merit >= CONFIG.ROGUE.XIANG_REROLL_COST;
        UI.button(ctx, x + 90, cy + 2, w - 180, 26, `功德重抽 - 余额${Math.floor(Save.data.merit)}`, { id: 'wa_redraw', enabled: afford && !lock, size: 12, color: '#5a4326', border: '#d9b45a' });
        ctx.fillText('花100功德 - 重抽开局BGM', W / 2, cy + 38, w - 36);
        cy += 48;
      }
    }
    UI.button(ctx, x + 40, cy + 2, w - 80, 26, betOpen ? '赌桌 ▾ 收起' : '赌桌 ▸ 搏一把/邀局/翻倍/两清/重抽', { id: 'wa_betfold', size: 10, color: '#2b3050', border: '#9aa8dd' });   // 赌桌折叠钮：永远注册可点（牌局锁也不置灰）；收起态一行小字报五件名目，展开态收起——词只「赌桌/收起」加五件缩名（2026-12-11 拍）
    if (M.cards) this._drawCardDuel(ctx, M, x, w, y + hdr, Math.max(n * 56 + 70, 214));   // 台面内嵌小牌局：牌背→翻面比点（进行中盖住挑宝/命上桌区）
    ctx.textAlign = 'left';
  },

  _drawLeverSmall(ctx, M, r) {                        // 读狗孤注小台：猜一把/直接买断（无心上桌；你甘心吗照旧深入），货件数沿用小台现状
    const W = CONFIG.LOGICAL_W, w = 320, x = (W - w) / 2;
    const lock = !!M.cards;                           // 牌局进行中（含手货收尾）：台面其余按钮全部置灰
    const n = Math.min(1, M.opts.length);             // 孤注小台同款单项选择（2026-12-09 用户拍）：只摆一件货
    const expanded = !Save.tipSeen(TABLE_RULES) || !!M.showRules;   // 同总台：点「收起」才记账
    const hdr = expanded ? 124 : 60;
    const h = hdr + n * 78 + 68, y = Math.max(50, (CONFIG.LOGICAL_H - h) / 2 - 14);
    UI.panel(ctx, x, y, w, h, { border: '#9a8a4a', corner: '#e8d9a0', color1: '#181c32' });
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
    ctx.fillText(`第 ${r.wave} 波清完了`, W / 2, y + (expanded ? 40 : 36));
    if (expanded) {
      UI.button(ctx, x + w - 58, y + 12, 46, 22, '收起', { id: 'wa_rules', size: 10, color: '#2b3050', border: '#9aa8dd' });   // 同总台：展开态永远给收起钮
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';   // 押局规矩（2026-11-27 用户逐字拍板四行，原句未动只收进折叠）
      ctx.fillText('揭盖猜大小，猜对了，宝物归你。', W / 2, y + 62, w - 24);
      ctx.fillText('不想猜，按标价直接买走。', W / 2, y + 76, w - 24);
      ctx.fillText('猜错了：宝物退回摊主，出的那条命不退，功德再扣20%（至少10）。', W / 2, y + 90, w - 24);
      ctx.fillText('一个结算界面只许赢一件。', W / 2, y + 104, w - 24);
    } else {
      UI.button(ctx, x + w - 58, y + 12, 46, 22, '规矩', { id: 'wa_rules', size: 10, color: '#2b3050', border: '#9aa8dd' });
    }
    if (M.opts.length) {                            // 单件挑宝（同总台）：摊主只摆一件
      if (M._show == null) M._show = U.randInt(0, M.opts.length - 1);
      const it = M.opts[M._show];
      const cost = Equip.BUYOUT_HEARTS[Math.min(it.tier, Equip.BUYOUT_HEARTS.length - 1)];
      const oy = y + hdr;
      ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#e6eaf4';
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.fillText(`${it.name} - ${Equip.SLOTS[it.slot] || it.slot}`, W / 2, oy + 13);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
      ctx.fillText(Equip.affixText(it), W / 2, oy + 31, w - 40);
      UI.button(ctx, x + 12, oy + 38, 144, 30, '猜一把 - 赢了白拿', { id: 'stake_' + M._show, size: 11, enabled: !lock && !M.wonItem && r.hp >= 2, color: '#7a4a2a', border: '#d9b45a' });
      UI.button(ctx, x + w - 156, oy + 38, 144, 30, `一口价 ${cost}条命`, { id: 'buy_' + M._show, size: 11, enabled: !lock && !M.wonItem && r.hp >= cost + 1, color: '#4a4480' });
    }
    UI.button(ctx, x + 70, y + hdr + n * 78 + 14, w - 140, 38, '你甘心吗', { id: 'wa_go', enabled: !lock, color: '#3d6a54', border: '#7fce9e', size: 12 });
    if (M.cards) this._drawCardDuel(ctx, M, x, w, y + hdr, Math.max(n * 78 + 18, 214));
    ctx.textAlign = 'left';
  },

  _drawCardDuel(ctx, M, x, w, top, oh) {              // 小牌局浮层（总台/孤注小台共用一套演出，不重写第二套）
    const c = M.cards;
    const ow = 300, ox = x + (w - ow) / 2, oy = top;
    UI.panel(ctx, ox, oy, ow, oh, { border: '#9a8a4a', corner: '#e8d9a0', color1: '#1b2036' });
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
    ctx.fillText(c.kind === 'item' ? '猜一把' : c.kind === 'raise' ? '品质提升一级' : c.kind === 'allin' ? '翻倍邀局' : '搏命局', ox + ow / 2, oy + 24);
    ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd';
    ctx.fillText(c.kind === 'heart' ? `出 ${c.N} 条命开一把` : c.kind === 'allin' ? `出一半命（${c.N}条）跟摊主猜大小` : c.kind === 'raise' ? '再开一把：赢，品质提升一级；输，白扣1条命' : c.item.name, ox + ow / 2, oy + 42);
    const cw = 56, ch = 72;
    this._playCard(ctx, ox + ow / 2 - cw - 12, oy + 52, cw, ch, c.mine, c.stage !== 'deal', '你');
    this._playCard(ctx, ox + ow / 2 + 12, oy + 52, cw, ch, c.dl, c.stage !== 'deal', '庄');
    if (c.stage === 'done') {
      let line = '', col = '#e6eaf4';
      if (c.kind === 'item') { line = c.win ? `你的牌大 - 【${c.item.name}】到手` : '输了 - 宝物退回，白扣1条命'; col = c.win ? '#ffd166' : '#ff6b81'; }
      else if (c.kind === 'raise') { line = c.win ? `品质提升到${Equip.TIERS[Math.min(M.stake.item.tier, 4)]} - 【${M.stake.item.name}】` : '输了 - 白扣1条命，宝物还在'; col = c.win ? '#c8a2ff' : '#ff9f6b'; }
      else if (c.kind === 'allin') { line = c.win ? `赢了 - +${c.N}条命（超上限照涨）` : `输了 - 支付${c.N}条命`; col = c.win ? '#ffe66d' : '#ff6b81'; }
      else { line = c.win ? `赢了 - +${c.N}条命` : `输了 - 支付${c.N}条命`; col = c.win ? '#7de89a' : '#ff6b81'; }
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = col;
      if (M.stake && M.stake.picking) { line = '两件都已生效，挑一件带走下局'; col = '#ffd166'; }   // 鸿运当头二选一：结果行改挑件提示
      ctx.fillText(line, ox + ow / 2, oy + 158);
      if (M.stake && M.stake.picking) {             // 鸿运当头二选一：两件都已上身，挑一件带走
        UI.button(ctx, ox + 14, oy + oh - 44, (ow - 42) / 2, 32, `带走「${M.stake.item.name.split('·').pop()}」`, { id: 'pickA', size: 11, color: '#1f6f43', border: '#7fce9e' });
        UI.button(ctx, ox + ow / 2 + 7, oy + oh - 44, (ow - 42) / 2, 32, `带走「${M.stake.extra.name.split('·').pop()}」`, { id: 'pickB', size: 11, color: '#1f6f43', border: '#7fce9e' });
      } else if (M.stake) {                         // 手货收尾：见好就收 / 加注抬阶（连抬两次后加注钮消失）
        if (M.stake.raises < CONFIG.ROGUE.LEVER.RAISE_MAX) {
          UI.button(ctx, ox + 14, oy + oh - 44, 130, 32, '携宝转世重开', { id: 'bagIt', size: 12, color: '#1f6f43', border: '#7fce9e' });
          UI.button(ctx, ox + ow - 144, oy + oh - 44, 130, 32, '出1条命-升品质', { id: 'raiseIt', size: 12, enabled: Rogue.run.hp >= 2, color: '#6d4a2f', border: '#ff9f6b' });
        } else {
          UI.button(ctx, ox + 60, oy + oh - 44, ow - 120, 32, '携宝转世重开', { id: 'bagIt', size: 12, color: '#1f6f43', border: '#7fce9e' });
        }
      } else {
        UI.button(ctx, ox + 60, oy + oh - 44, ow - 120, 32, (c.kind === 'heart' || c.kind === 'allin') ? '继续' : '知道了', { id: 'cardDone', size: 12 });
      }
    } else {
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText(c.stage === 'deal' ? '开匣…' : '揭盖…', ox + ow / 2, oy + 158);
    }
  },

  _waveAskClick(M, bid) {                            // 结算界面点击分发（自 room.js onClick waveask 分支拆出，行为原样；r/gate 原是外层与方法内局部量）
    const r = Rogue.run, gate = M.gate;
    if (bid === 'wa_rules') {                         // 台面规矩钮：开着（或首秀没记过账）→收起并记账；收着→展开
      if (M.showRules || !Save.tipSeen(TABLE_RULES)) { Save.markTip(TABLE_RULES); M.showRules = false; }
      else M.showRules = true;
      return;
    }
    if (bid === 'wa_betfold') {                       // 赌桌折叠钮（2026-12-11 拍「三钮主面+赌桌折叠」）：开着（或头一回没记过账）→收起并记账（leverBetFold 入 tipsSeen，此后默认收起）；收着→本台手点展开（存档标记不动=离开这台后下次仍默认收起）。判定/赌品逻辑零改动，纯台面开关
      if (M.showBet || !Save.tipSeen(LEVER_BET_FOLD)) { Save.markTip(LEVER_BET_FOLD); M.showBet = false; }
      else M.showBet = true;
      return;
    }
      if (r.mode === 'lever' && this._leverTableClick(M, bid)) return;   // 读狗押局：猜一把/买断/心上桌/落袋/抬阶（普通档没有这些钮，永不进这里）
      if (bid.startsWith('cd_')) {                    // 挑一件=收手：localStorage+会话双写（跨刷新存活），下局开局自动上身，上完即清
        const it = M.opts[+bid.slice(3)];
        if (it) {
          Save.data._carry = it;
          try { localStorage.setItem('zyz_carry', JSON.stringify(it)); } catch (e) { /* 隐身模式等写不进就算了 */ }
        }
        this.modal = null;
        Main.cashOut();
      } else if (bid === 'wa_go') {                   // 继续深入：妖气+1（闸波未过闸时按钮禁用，这里再挡一道）
        if (gate && !M.gatePaid) return;
        if (M.cards || M.stake) return;               // 读狗押局：手货未落袋/牌局未收前不许走（普通档恒空=无感）
        if (r.mode === 'lever' && M.full) Save.markTip(LEVER_BET_FOLD);   // 离开读狗总台=赌桌折叠记账（2026-12-11 拍「点过收起（或离开该总台）→置存档标记」：没点过收起的头回客走人也算教完一遍）
        r.yaoqi = Math.min(CONFIG.ROGUE.YAO_CAP, (r.yaoqi || 0) + 1);
        const mk = r.yaoqi >= 5 ? '警告无效' : r.yaoqi >= 4 ? '警告两次' : r.yaoqi >= 3 ? '警告一次' : r.yaoqi >= 2 ? '大的要来了' : null;   // 提示门槛适配最多深入8次（数值不变）
        if (mk && !r['_yaoMk' + r.yaoqi]) { r['_yaoMk' + r.yaoqi] = true; r._taunt = mk; }
        if (Origins.has(r, 'sancai') && r.merit > 0) {   // 禁忌·飞升（原禁忌·梭哈）：深入后功德散一半（每局最多5次；事件奇遇收益翻倍照旧）
          if (r._sancaiLeft == null) r._sancaiLeft = 5;
          if (r._sancaiLeft > 0) {
            r._sancaiLeft--;
            const half = Math.ceil(r.merit / 2);
            r.merit -= half;
            this.float(`${(Origins.byId('sancai') || {}).name || '禁忌·飞升'} - 功德散一半 -${half}`, '#ff6b81', 180, 320, 13);   // 名字跟着命格卡走（2026-12-05 盘梗时抓到：卡已改名「禁忌·飞升」，浮字还写「禁忌·梭哈」）
          }
        }
        this.modal = null;
        this._waveDrop();
      } else if (bid === 'wa_pay') {                  // 交钱过闸：闸口波专用，付清后本台上「继续深入」解锁（读狗功德不够=赊账欠更深）
        if (!gate || M.gatePaid || !Rogue.spendMerit(r, gate.toll, r.mode === 'lever')) return;
        M.gatePaid = true;
        this.float(r.mode === 'lever' ? `欠账过闸 -${gate.toll}（越欠越深，债主笑纳）` : `功德 -${gate.toll}，买条活路`, '#ffd166', 180, 300, 13);
      } else if (bid === 'wa_pledge') {               // 押命抵半：付一成半上限血，闸费对折（每局限2次）
        if (!gate || M.gatePaid || r._pledgeLeft <= 0) return;
        const cost = Math.max(1, Math.round(Talents.maxHp(r) * CONFIG.ROGUE.PLEDGE_PCT));
        const toll = Math.ceil(gate.toll / 2);
        if (r.hp <= cost + 1) { this.float('命不够抵的 - 见好就收吧', '#ff9f9f', 180, 300, 12); return; }
        if (r.mode !== 'lever' && r.merit < toll) { this.float('抵了命也凑不齐半价 - 见好就收吧', '#ff9f9f', 180, 300, 12); return; }   // 读狗半价也赊
        r.hp -= cost;
        r._pledgeLeft--;
        Rogue.spendMerit(r, toll, r.mode === 'lever');
        M.gatePaid = true;
        const cry = r._pledgeLeft === 0 ? '别人恐惧我贪婪 - 命-' + cost + ' 功德-' + toll + '，买路钱两清'
                                        : '飞升是一种智慧 - 命-' + cost + ' 功德-' + toll + '，买路钱两清';
        this.float(cry, '#ff9f6b', 180, 300, 13);
      } else if (bid === 'wa_bet') {                  // 下波翻倍：扣1心，下一波的波间保底×2（终关波30没有波间结算=不算兑现）
        const next = r.wave + 1;
        if (r._waveBet === next || r.hp <= 1) return;
        r.hp -= 1;
        r._waveBet = next;
        this.float(`下波翻倍 - 支付1条命 - 第${next}波奖励×2`, '#ff9f6b', 180, 300, 12);
      } else if (bid === 'wa_cash') {                 // 收手离场：带走净剩结算（挑宝区也可带走一件带给下一局）
        if (r.mode === 'lever' && M.full) Save.markTip(LEVER_BET_FOLD);   // 离开读狗总台=赌桌折叠记账（同 wa_go，2026-12-11 拍）
        this.modal = null;
        Main.cashOut();
      } else if (bid === 'wa_redraw') {               // 功德重抽：关≥6 且本局没用过；闸波台禁用（不能拿重玩躲买路钱）
        if (gate || r.originRerolled || r.layer < CONFIG.diffOf(r).redrawAt) return;
        if (r._rerollVoucher || Save.spendMerit(CONFIG.ROGUE.XIANG_REROLL_COST)) {   // 重抽券（2026-12-10 黑市批）：这局头一次重抽不扣功德——券是买下的货，用了就掉
          r._rerollVoucher = false;
          r.originRerolled = true;
          Sfx.play('event');
          this._waveModal = M;                        // 选完命格回总台继续挑（台面状态原样保留）
          this.modal = { kind: 'redraw', picks: Origins.draw3(r), waveBack: true };
        }
      }
  },

  _drawWaveAsk(ctx) {                                // 结算界面绘制（自 room.js _drawModal waveask 分支拆出，行为原样；M/W/r 原是 _drawModal 局部量）
    const M = this.modal, W = CONFIG.LOGICAL_W, r = Rogue.run;
      if (!M.full) {                                  // 孤注小台（每波开台的非总台波）：只挑宝不问深入，沿旧版台面
        if (r.mode === 'lever') {                     // 读狗孤注小台=押局（拍板①方案：复用总台牌局件；无心上桌、无收手钮，你甘心吗照旧）
          this._drawLeverSmall(ctx, M, r);
          return;
        }
        const n = M.opts.length;
        const cardH = 112;
        const w = 320, h = 88 + cardH + 68, x = (W - w) / 2, y = Math.max(50, (CONFIG.LOGICAL_H - h) / 2 - 14);
        UI.panel(ctx, x, y, w, h, { border: '#9a8a4a', corner: '#e8d9a0', color1: '#181c32' });
        ctx.textAlign = 'center';
        ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
        ctx.fillText('携宝转世重开', W / 2, y + 40);     // 大标题=收手屏（2026-11-28 用户拍「见好就收」；2026-12-03 改「携宝转世重开」——三轮盲测三连误读「点宝物=拿了还能继续」，改叫后语义自明）
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';   // 带走的后果用金字说清：句子用户逐字给（小台原是我自拟的一句，2026-12-02 换成和大台同一句原话；2026-12-03 用户改句）
        ctx.fillText(`第 ${r.wave} 波 - 选择宝物后会重开，宝物可携带至下一局`, W / 2, y + 62, w - 24);
        const cw = 96, gap = 8, x0 = x + (w - (n * cw + (n - 1) * gap)) / 2, cy0 = y + 80;
        M.opts.forEach((it, i) => {                   // 货摆台面：一件一卡一「选择」（钮名 2026-12-02 用户拍「带走直接改成选择」；2026-11-25 赵姐盲测：三件货叠三条带走它=眼晕）
          const cx0 = x0 + i * (cw + gap);
          UI.panel(ctx, cx0, cy0, cw, cardH, { border: (Equip.TIER_COLOR[it.tier] || '#e6eaf4') + 'aa', corner: Equip.TIER_COLOR[it.tier] || '#e6eaf4', color1: '#1b2036' });
          ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#e6eaf4';
          ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
          ctx.fillText(it.name, cx0 + cw / 2, cy0 + 20);
          ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
          ctx.fillText(Equip.SLOTS[it.slot] || it.slot, cx0 + cw / 2, cy0 + 34);
          ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
          UI.chunk(Equip.affixText(it), 9).slice(0, 2).forEach((t, li) => ctx.fillText(t, cx0 + cw / 2, cy0 + 50 + li * 13));   // 数字/英文一整块不拆（2026-12-07 用户拍「修」；原逐字硬切）
          UI.button(ctx, cx0 + 8, cy0 + cardH - 34, cw - 16, 26, '选择', { id: 'cd_' + i, size: 11, color: '#7a4a2a', border: '#d9b45a' });
        });
        UI.button(ctx, x + 70, y + 80 + cardH + 14, w - 140, 38, '你甘心吗', { id: 'wa_go', color: '#3d6a54', border: '#7fce9e', size: 12 });
        ctx.textAlign = 'left';
        return;
      }
      if (r.mode === 'lever') {                       // 读狗局总台=押局（拍板§三之二：挑宝区变牌局+心上桌）；普通档走下面原版台面一字不动
        this._drawLeverTable(ctx, M, r);
        return;
      }
      // ---- 总台四区：挑宝（一件一卡一「选择」，2026-11-25 赵姐盲测后排版优化）/ 去留 / 闸口（仅波9/15/21/27）/ 押注（+香火重抽） ----
      const gate = M.gate;
      const canRedraw = !gate && !r.originRerolled && r.layer >= CONFIG.diffOf(r).redrawAt;
      const n = M.opts.length, w = 340, x = (W - w) / 2;
      const cardH = 112;
      const h = 62 + cardH + 10 + 58 + (gate ? 76 : 0) + 48 + (canRedraw ? 48 : 0) + 12;
      const y = Math.max(24, (CONFIG.LOGICAL_H - h) / 2 - 8);
      UI.panel(ctx, x, y, w, h, { border: gate && !M.gatePaid ? '#9a4a5a' : '#9a8a4a', corner: '#e8d9a0', color1: '#181c32' });
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
      ctx.fillText('携宝转世重开', W / 2, y + 28);      // 大标题=收手屏（2026-11-28 用户拍「见好就收」：带走一件＝这局到头，标题明说；2026-12-03 改「携宝转世重开」——三轮盲测三连误读「点宝物=拿了还能继续」，改叫后语义自明）
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';   // 带走的后果用金字说清（2026-12-02 赵姐第 2 轮：点「带走」以为只是挑货，结果整局结账；第 1 轮同一处也误读）：句子用户逐字给；2026-12-03 用户改句「选择宝物后会重开」
      ctx.fillText(`第 ${r.wave} 波 - 选择宝物后会重开，宝物可携带至下一局`, W / 2, y + 48, w - 24);
      let cy = y + 58;
      const cw = 104, gap = 8, x0 = x + (w - (n * cw + (n - 1) * gap)) / 2;
      M.opts.forEach((it, i) => {                     // 挑宝区：一件一卡一「选择」，品阶色卡面
        const cx0 = x0 + i * (cw + gap);
        UI.panel(ctx, cx0, cy, cw, cardH, { border: (Equip.TIER_COLOR[it.tier] || '#e6eaf4') + 'aa', corner: Equip.TIER_COLOR[it.tier] || '#e6eaf4', color1: '#1b2036' });
        ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#e6eaf4';
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
        ctx.fillText(it.name, cx0 + cw / 2, cy + 20);
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
        ctx.fillText(Equip.SLOTS[it.slot] || it.slot, cx0 + cw / 2, cy + 34);
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
        UI.chunk(Equip.affixText(it), 10).slice(0, 2).forEach((t, li) => ctx.fillText(t, cx0 + cw / 2, cy + 50 + li * 13));   // 数字/英文一整块不拆（2026-12-07 用户拍「修」；原逐字硬切）
        UI.button(ctx, cx0 + 8, cy + cardH - 34, cw - 16, 26, '选择', { id: 'cd_' + i, size: 11, color: '#7a4a2a', border: '#d9b45a' });   // 钮名「带走」→「选择」（2026-12-02 用户拍；紫色「见好就收」照旧不动=不带宝物直接结账，与「携宝转世重开」是台面上并列的两个出口）
      });
      cy += cardH + 10;
      UI.button(ctx, x + 12, cy + 4, 154, 34, '继续深入', { id: 'wa_go', enabled: !(gate && !M.gatePaid), color: '#1f6f43', border: '#7fce9e', size: 13 });
      UI.button(ctx, x + w - 166, cy + 4, 154, 34, '见好就收', { id: 'wa_cash', color: '#4a4480', size: 13 });
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      ctx.fillText('妖气+1 - 奖励更多，也更危险', x + 89, cy + 50, 160);
      ctx.fillText(`带走40% - 最多${CONFIG.ROGUE.KEEP_CAP * Rogue.leverMult(Rogue.run)}`, x + w - 89, cy + 50, 160);
      cy += 58;
      if (gate) {                                     // 闸口区：付不起可押命抵半，再不行只能收手
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff6b81';
        ctx.fillText('此山是我开', W / 2, cy + 12);
        const pledgeCost = Math.max(1, Math.round(Talents.maxHp(r) * CONFIG.ROGUE.PLEDGE_PCT));
        const canPledge = !M.gatePaid && r._pledgeLeft > 0 && r.hp > pledgeCost + 1 && r.merit >= Math.ceil(gate.toll / 2);
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9b291';
        ctx.fillText(`要打此路过，留下买路钱：${gate.toll} 功德。`, W / 2, cy + 26, w - 36);
        UI.button(ctx, x + 12, cy + 32, 154, 28, M.gatePaid ? '已交钱' : '交买路钱', { id: 'wa_pay', enabled: !M.gatePaid && r.merit >= gate.toll, color: '#1f6f43', size: 12 });
        UI.button(ctx, x + w - 166, cy + 32, 154, 28, '以命抵半', { id: 'wa_pledge', enabled: canPledge, color: '#6d4a2f', border: '#ff9f6b', size: 12 });
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText('付出15%上限的命，买路钱减半。每局限两次。', W / 2, cy + 70, w - 36);
        cy += 76;
      }
      const betOn = r._waveBet === r.wave + 1;        // 押注区：扣1心，下一波的波间保底×2（终关波30不算兑现）
      UI.button(ctx, x + 90, cy + 2, w - 180, 28, betOn ? '已定下波翻倍' : '下波翻倍', { id: 'wa_bet', enabled: r.hp > 1 && !betOn, size: 12, color: '#6d4a2f', border: '#ff9f6b' });
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      ctx.fillText(betOn ? '已定 - 下一波奖励×2' : '扣1条命 - 下波奖励翻倍', W / 2, cy + 40, w - 36);
      cy += 48;
      if (canRedraw) {                                // 功德重抽：关≥6（波16起）每局一次；闸波台禁用（不能拿重玩躲买路钱）；按钮带余额（赵姐盲测：余额全程不可见→已上钮）
        const afford = Save.data.merit >= CONFIG.ROGUE.XIANG_REROLL_COST;
        UI.button(ctx, x + 90, cy + 2, w - 180, 26, `功德重抽 - 余额${Math.floor(Save.data.merit)}`, { id: 'wa_redraw', enabled: afford, size: 12, color: '#5a4326', border: '#d9b45a' });
        ctx.fillText('花100功德 - 重抽开局BGM', W / 2, cy + 38, w - 36);
      }
      ctx.textAlign = 'left';
  }
});


;
// ----- js/game/menu.js -----
// ============================================================
// 菜单界面：主菜单 / 选职业 / 结算（数据路由在 Main；参悟屏 2026-12-02 退役）
// 视觉：夜山月色共享背景 + 金匾式面板 + Q版矢量立绘
// ============================================================
const MenuUI = {
  // ---- 启动页设计令牌（Figma 规格 1080×1920 ÷3 = 逻辑 360×640；色板/字体一处改全局生效） ----
  PAL: {
    night: '#141A33', gold: '#FFD056', goldStroke: '#B88A28', cinnabar: '#9F2822',
    ivory: '#E8E2D2', tip: '#9298AF', moon: '#FFF3C2',
    mtMid: 'rgba(96,110,158,0.5)',   // K线山专用色（此前漏定义→canvas沿用月亮奶白，蜡烛亮得刺眼；12-04 底色融合批补上）
    SERIF: '"Noto Serif SC","Source Han Serif SC","STZhongsong","KaiTi","SimSun",serif',
    // 标题字体=霞鹜文楷 Medium（2026-12-07 用户拍「字体不够清晰，清晰好认」：马善政毛笔楷书三度反馈看不清，换楷体正楷笔画，
    // OFL 开源同零风险）：浏览器走 @font-face 全量（assets.js 已预热），wx 走 wx.loadFont 五字子集（垫片注入 __titleFont，
    // 子集再生成命令见 adapter.js），vm/失败回退马善政→衬线
    TITLE: (typeof window !== 'undefined' && window.__titleFont) || '"LXGW WenKai","MaShanZheng","Noto Serif SC","STZhongsong","KaiTi","SimSun",serif',
  },

  // 符箓异形路径：上缘两角内收（符纸裁边），下缘圆角
  _fuPath(ctx, x, y, w, h) {
    const cut = 4, r = 8;
    ctx.beginPath();
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + cut + 2);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + cut + 2);
    ctx.closePath();
  },

  // 弹性缓出（角色落位用）
  _elastic(p) {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    return Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * (2 * Math.PI / 3)) + 1;
  },

  // K线行情山：一整排真·蜡烛图剪影——实体高度就是涨跌幅度，收盘价连线即山脊
  // 大阳拉升 / 阴线回落 / 横盘十字 / 12% 概率断崖腰斩；几何惰性生成一次，整局不闪
  _kSky(ctx, baseY, hMin, hMax, col, cw, gap) {
    if (!this._klines) {
      const arr = [];
      const band = hMax - hMin;
      let price = hMin + Math.random() * band * 0.35;      // 开局低位
      let x = -6, i = 0, upRun = 0;
      const cliffAt = 4 + Math.floor(Math.random() * 5);   // 第5~9根必有一处断崖（跌是结构，不靠撞运气）
      while (x < 368) {
        const roll = Math.random();
        let delta;
        if (i === cliffAt) delta = -(price - hMin * 0.5) * (0.5 + Math.random() * 0.2);          // 断崖腰斩，必有
        else if (upRun >= 2 && roll < 0.75) { delta = -band * (0.12 + Math.random() * 0.18); upRun = 0; }   // 连阳两根必回调
        else if (roll < 0.5) { delta = band * (0.08 + Math.random() * 0.26); upRun++; }          // 大阳拉升
        else if (roll < 0.88) { delta = -band * (0.08 + Math.random() * 0.18); upRun = 0; }      // 阴线回落
        else delta = (Math.random() - 0.5) * band * 0.05;                                        // 横盘十字星
        const open = price;
        const close = Math.max(hMin, Math.min(hMax, open + delta));
        price = close;
        const hi = Math.max(open, close), lo = Math.min(open, close);
        const w = cw + Math.round(Math.random() * 5 - 2);
        arr.push({
          x, w,
          bodyTop: baseY - hi,
          bodyH: Math.max(4, hi - lo),
          closeY: baseY - close,                             // 收盘价：趋势线过这点
          wickHi: baseY - hi - Math.random() * 16 - 3,       // 上影：冲高回落
          wickLo: baseY - lo + Math.random() * 12 + 2,       // 下影：杀破低点
        });
        x += w + gap;
        i++;
      }
      this._klines = arr;
    }
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.6;
    for (const c of this._klines) {
      ctx.beginPath();
      ctx.moveTo(c.x + c.w / 2, c.wickHi); ctx.lineTo(c.x + c.w / 2, c.wickLo);
      ctx.stroke();
      ctx.fillRect(c.x, c.bodyTop, c.w, c.bodyH);
    }
    ctx.save();                                              // 收盘价趋势线：走势涨跌一眼可读
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    ctx.beginPath();
    this._klines.forEach((c, i) => i ? ctx.lineTo(c.x + c.w / 2, c.closeY) : ctx.moveTo(c.x + c.w / 2, c.closeY));
    ctx.stroke();
    ctx.restore();
  },

  // ---- 共享背景：夜空 / 星 / 月 / 三层远山 / 雾 / 地面 / 萤火虫 ----
  _bg(ctx) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H, t = performance.now(), P = this.PAL;
    // 夜空改连续渐变（12-04 底色融合批）：顶部最深、地平线微亮，不再整片一个死色
    const sky = ctx.createLinearGradient(0, 0, 0, 470);
    sky.addColorStop(0, '#101630');
    sky.addColorStop(0.75, '#182141');
    sky.addColorStop(1, '#1B2347');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, 470);
    // 星（惰性生成一次，低频闪烁不抢主体）
    if (!this._stars) this._stars = Array.from({ length: 46 }, () =>
      ({ x: Math.random() * W, y: Math.random() * 300, r: Math.random() * 1.2 + 0.4, tw: Math.random() * 6 }));
    ctx.fillStyle = '#dfe6ff';
    for (const s of this._stars) {
      ctx.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin(t / 1300 + s.tw));
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 月亮（#FFF3C2 · 70% · 柔光浮现）+ 云雾蒙版遮住下缘（与标题轻微穿插，不挡字）
    const mk = (this._lastScene === 'menu' && this._menuT0)
      ? U.clamp(((t - this._menuT0) / 1000 - 0.15) / 0.45, 0, 1) : 1;
    ctx.save();
    const mx = 308, my = 52;
    const mg = ctx.createRadialGradient(mx, my, 6, mx, my, 42);
    mg.addColorStop(0, 'rgba(255,243,194,0.5)'); mg.addColorStop(1, 'rgba(255,243,194,0)');
    ctx.globalAlpha = mk;
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, 42, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = mk * 0.7;
    ctx.fillStyle = P.moon; ctx.beginPath(); ctx.arc(mx, my, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(215,200,168,0.55)';
    ctx.beginPath(); ctx.arc(mx - 8, my - 7, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 7, my + 8, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = mk * 0.45;                       // 云雾横带：只擦月亮自己的下缘
    ctx.fillStyle = P.night;
    ctx.fillRect(mx - 28, my + 16, 60, 5); ctx.fillRect(mx - 20, my + 24, 46, 4);
    ctx.restore();
    // K线行情山：一条真·走势图，有涨有跌有断崖（赌徒眼里的远山）
    this._kSky(ctx, 470, 45, 265, P.mtMid, 22, 5);
    // 云雾蒙版改软雾带（12-04 底色融合批）：原来两条硬边横带=两道亮疤，改成一条渐入渐出
    const fog = ctx.createLinearGradient(0, 424, 0, 468);
    fog.addColorStop(0, 'rgba(160,180,230,0)');
    fog.addColorStop(0.5, 'rgba(160,180,230,0.07)');
    fog.addColorStop(1, 'rgba(160,180,230,0)');
    ctx.fillStyle = fog; ctx.fillRect(0, 424, W, 44);
    // 地面：从 420 起透明渐入（12-04 底色融合批）——原来 470 一条硬缝，现在山脚无缝长进地里
    const g = ctx.createLinearGradient(0, 420, 0, H);
    g.addColorStop(0, 'rgba(27,35,64,0)');
    g.addColorStop((470 - 420) / (H - 420), '#1B2340');
    g.addColorStop(1, '#10142a');
    ctx.fillStyle = g; ctx.fillRect(0, 420, W, H - 420);
    // 萤火虫（时间驱动的漂移光点）
    ctx.fillStyle = '#ffe66d';
    for (let i = 0; i < 6; i++) {
      const fx = 40 + i * 55 + Math.sin(t / 1300 + i * 2.1) * 22;
      const fy = 505 + Math.cos(t / 1700 + i * 1.7) * 26 + i * 6;
      ctx.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin(t / 700 + i));
      ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  },

  // 金匾标题（渐变字 + 柔光）
  _title(ctx, text, y, size = 42) {
    const W = CONFIG.LOGICAL_W;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = `bold ${size}px "Microsoft YaHei", sans-serif`;
    ctx.shadowColor = 'rgba(255,214,90,0.55)'; ctx.shadowBlur = 14;
    const g = ctx.createLinearGradient(0, y - size, 0, y + 4);
    g.addColorStop(0, '#ffe9a8'); g.addColorStop(0.55, '#ffd166'); g.addColorStop(1, '#d9922e');
    ctx.fillStyle = g;
    ctx.fillText(text, W / 2, y);
    ctx.restore();
  },

  // ---- 启动页（Figma 规格：背景淡入→月亮柔光→标题金光0.6s→按钮淡入脉动→角色弹性落位） ----
  drawMenu(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H, d = Save.data, t = performance.now(), P = this.PAL;
    if (this._lastScene !== 'menu') this._menuT0 = t;   // 载入序列从进屏那刻起播
    this._lastScene = 'menu';
    const et = (t - (this._menuT0 || t)) / 1000;
    const fin = (a, b) => U.clamp((et - a) / (b - a), 0, 1);
    const ls = v => { if ('letterSpacing' in ctx) ctx.letterSpacing = v; };
    this._bg(ctx);

    // 1_Title 标题组：金光渐显 0.6s（内阴影沉一层 + 外描 + 柔光）——12-04 用户供设计稿字样试过 logo 直贴/匾额挂件两案，
    // 「融合不了」用户拍回退原字体（加工脚本退役留档 scripts/make_title_logo.py，捡回 logo 案时再用）
    const tk = fin(0.3, 0.9);
    if (tk > 0) {
      ctx.save();
      ctx.globalAlpha = tk;
      ctx.textAlign = 'center';
      ctx.font = `bold 36px ${P.TITLE}`; ls('6px');
      // 12-07 用户拍标题改米白象牙（原金字描金三件套退役）：月光晕托底+暗米垫层+灰米描边，同夜空仍是高对比
      ctx.shadowColor = 'rgba(255,243,194,0.3)'; ctx.shadowBlur = 3;
      ctx.fillStyle = '#5E5844'; ctx.fillText('修 仙 不 一 样', W / 2, 101);
      ctx.fillStyle = P.ivory; ctx.fillText('修 仙 不 一 样', W / 2, 100);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#A89F87'; ctx.lineWidth = 1;
      ctx.strokeText('修 仙 不 一 样', W / 2, 100);
      ls('1px');
      ctx.font = `16px ${P.SERIF}`; ctx.fillStyle = P.ivory;
      ctx.fillText('速成修仙・十层大乘', W / 2, 128);
      ls('0px');
      ctx.restore();
    }

    // 2_PrimaryBtn 符箓主按钮改居中大钮（2026-12-03 用户拍「做大点放中间，方便玩家点」）：240×64 竖居中，
    // 创意=摇签问天：签筒搭钮沿轻晃+一支签弹出（12-04 用户拍骰子退役）+ 呼吸金晕托底 + 云符暗纹 + 流光每2.6s扫过 + 进屏弹性落位/悬停放大/按下缩小
    const bk = fin(0.5, 1.0);
    if (bk > 0) {
      ctx.save();
      ctx.globalAlpha = bk;
      const bx = 60, by = 300, bw = 240, bh = 64;
      const cx0 = bx + bw / 2, cy0 = by + bh / 2;
      const hov = this._mx != null && this._mx >= bx && this._mx <= bx + bw && this._my >= by && this._my <= by + bh;
      const press = this._press === 'start';
      const pulse = 0.5 + 0.5 * Math.sin(t / 1100);
      const grow = this._elastic(bk);
      const halo = ctx.createRadialGradient(cx0, cy0, 20, cx0, cy0, 150 * grow);
      halo.addColorStop(0, `rgba(255,208,86,${0.16 + 0.10 * pulse})`);
      halo.addColorStop(1, 'rgba(255,208,86,0)');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx0, cy0, 150 * grow, 0, Math.PI * 2); ctx.fill();
      const s = (press ? 0.95 : hov ? 1.05 : 1) * (0.6 + 0.4 * grow);
      ctx.translate(cx0, cy0); ctx.scale(s, s); ctx.translate(-cx0, -cy0);
      ctx.shadowColor = `rgba(255,208,86,${(press ? 0.14 : hov ? 0.42 : 0.26) + 0.16 * pulse})`;
      ctx.shadowBlur = press ? 3 : hov ? 14 + 5 * pulse : 8 + 4 * pulse;
      this._fuPath(ctx, bx, by, bw, bh);
      const bg = ctx.createLinearGradient(0, by, 0, by + bh);
      bg.addColorStop(0, shade(P.cinnabar, 16)); bg.addColorStop(0.5, P.cinnabar); bg.addColorStop(1, shade(P.cinnabar, -14));
      ctx.fillStyle = bg; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.save();                                      // 内部云符暗纹（透明度12%）+ 斜向流光扫过
      this._fuPath(ctx, bx, by, bw, bh); ctx.clip();
      ctx.strokeStyle = 'rgba(255,208,86,0.12)'; ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(bx + 42 + i * 74, by + bh / 2, 12 + i * 5, Math.PI * 0.15, Math.PI * 1.45);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(bx + 14, by + bh - 10);
      ctx.bezierCurveTo(bx + 88, by + 8, bx + 150, by + bh - 6, bx + bw - 14, by + 10);
      ctx.stroke();
      const sh = ((t / 2600) % 1) * (bw + 140) - 70;
      const sg = ctx.createLinearGradient(bx + sh - 26, 0, bx + sh + 26, 0);
      sg.addColorStop(0, 'rgba(255,240,200,0)'); sg.addColorStop(0.5, 'rgba(255,240,200,0.13)'); sg.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = sg; ctx.fillRect(bx + sh - 26, by - 6, 52, bh + 12);
      ctx.restore();
      this._fuPath(ctx, bx, by, bw, bh);
      ctx.strokeStyle = P.goldStroke; ctx.lineWidth = 1.6; ctx.stroke();
      UI.button(ctx, bx, by, bw, bh, ' ', { id: 'start', invisible: true });
      ctx.font = `bold 20px ${P.SERIF}`; ls('2px');
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFF8E8';
      ctx.fillText('那么，开修吧！', cx0, cy0 + 1);
      ls('0px');
      ctx.textBaseline = 'alphabetic';
      const qt = Pixel.sprites.prop_qiantong;          // 摇签问天：签筒搭钮沿轻晃
      const qian = Pixel.sprites.prop_qian;            // 弹出的那支签
      if (qt) {
        ctx.save();
        ctx.translate(cx0 - 58, by - 2); ctx.rotate(Math.sin(t / 380) * 0.14);
        Pixel.drawSprite(ctx, qt, 0, 0, 1.3, 0);
        ctx.restore();
      }
      if (qian) {
        ctx.save();
        ctx.translate(cx0 + 58, by - 1); ctx.rotate(Math.sin(t / 380 + 2.4) * -0.2);
        Pixel.drawSprite(ctx, qian, 0, 0, 1.05, 0);
        ctx.restore();
      }
      ctx.restore();
    }

    // 2.5 黑色星期市入口（2026-12-10 用户拍：店名黑市、入口钮「黑色星期市」=黑色星期五的梗）——跨局功德的花销口，跟总台「赌命」对着成一对：总台赌，黑市买
    const mk = fin(0.7, 1.15);
    if (mk > 0) {
      ctx.save();
      ctx.globalAlpha = mk;
      UI.button(ctx, 90, 388, 180, 34, '黑色星期市', { id: 'market', color: '#2a2440', border: '#d9b45a', size: 14 });
      ctx.restore();
    }

    // 3_Resource 香火条已下架（开屏更素净）；连点标题5次唤试炼场的工程彩蛋保留
    // 「继续上局」已退役（2026-11-25 用户定：没有从原进度继续玩的说法，每把都是新的；跨局只认收手宝物）
    UI.button(ctx, 84, 60, 192, 48, '', { id: 'devzone', invisible: true });
    if (d.dev)
      UI.button(ctx, 80, 200, 200, 30, '试炼场（调试）', { id: 'trial', color: '#5a4a2a', border: '#d9b45a', size: 12 });

    // 4_Character 角色组：背身柔金圆晕（从深蓝底里托出来）+ 脚下金晕 + 弹性落位 + 2.2s 呼吸浮动
    const ck = fin(0.6, 1.45);
    if (ck > 0) {
      const landY = 568, bob = Math.sin(t / 2200 * Math.PI * 2) * 2;
      const footY = landY - 140 * (1 - this._elastic(ck));
      const hg = ctx.createRadialGradient(180, landY - 55, 8, 180, landY - 55, 62);
      hg.addColorStop(0, 'rgba(255,208,86,0.13)'); hg.addColorStop(0.55, 'rgba(255,208,86,0.07)'); hg.addColorStop(1, 'rgba(255,208,86,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(180, landY - 55, 62, 0, Math.PI * 2); ctx.fill();
      const rg = ctx.createRadialGradient(180, landY - 8, 4, 180, landY - 8, 70);
      rg.addColorStop(0, 'rgba(255,208,86,0.18)'); rg.addColorStop(1, 'rgba(255,208,86,0)');
      ctx.save();                                      // 压成椭圆光晕铺在脚下
      ctx.translate(180, landY - 8); ctx.scale(1, 0.32); ctx.translate(-180, -(landY - 8));
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(180, landY - 8, 70, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // 主菜单亮相 = 潮玩散件一排（2026-12-01 用户拍：不放人物放道具；12-04 用户拍骰子/纸牌→葫芦/符纸、比特币→灵石修仙化，其余保留）
      const PROPS_ROW = [
        ['prop_fu', 54, 1.5, -0.14, -2], ['prop_gourd', 84, 1.25, 0, 2], ['prop_coin', 112, 1.4, 0, -1],
        ['prop_lingshi', 141, 1.3, 0.1, 2], ['prop_mahjong', 169, 1.45, 0, -2], ['prop_sticker', 196, 1.05, 0.14, 2],
        ['prop_sneaker', 225, 1.5, 0, -1], ['prop_knife', 256, 1.55, -0.12, 2],
        ['prop_soccer', 285, 1.25, 0.1, -2], ['prop_bball', 311, 1.25, 0, 1],
      ];
      for (const [key, px, sc, rot, dy] of PROPS_ROW) {
        const spr = Pixel.sprites[key];
        if (!spr) continue;
        ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = '#000';
        ctx.beginPath(); ctx.ellipse(px, landY + 2, 11 * sc, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        ctx.save();
        ctx.translate(px, footY + bob + dy);
        if (rot) ctx.rotate(rot);
        Pixel.drawSprite(ctx, spr, 0, 0, sc, 0);
        ctx.restore();
      }
    }

    // 5_Footer 底部次要信息（整体压暗不抢主体）：左下操作提示 + 右下音效钮（像素喇叭）
    const fk = fin(0.8, 1.2);
    if (fk > 0) {
      ctx.save();
      ctx.globalAlpha = fk;
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#7A8099';
      ctx.textAlign = 'left';
      ctx.fillText('点击移动 - 拖曳闪身步 - 长按放技能 - 攻击全自动', 16, 619);
      // 左上「斩妖录」入口已撤（2026-12-07 用户拍「左上角斩妖录 去掉」）：12-05 老周第10轮立的入口当日拆除；
      // 斩妖录屏代码保留 dormant（scene 'codex' 无入口不可达），录妖账 Codex.record 照记、数据不丢
      const sx = 291, sy = 601, sw = 53, sh = 18;
      ctx.fillStyle = 'rgba(30,40,68,0.6)';
      rrPath(ctx, sx, sy, sw, sh, 5); ctx.fill();
      ctx.fillStyle = '#AAB1C4';                       // 像素喇叭：发声箱 + 阶梯锥（Q版像素口风）
      ctx.fillRect(sx + 8, sy + 7, 2, 4);
      ctx.fillRect(sx + 10, sy + 6, 1, 6);
      ctx.fillRect(sx + 11, sy + 5, 2, 8);
      if (Sfx.enabled) {                               // 声波两粒：开着才有，关了只剩哑喇叭
        ctx.globalAlpha = fk * 0.8; ctx.fillRect(sx + 15, sy + 7, 1, 4);
        ctx.globalAlpha = fk * 0.45; ctx.fillRect(sx + 17, sy + 6, 1, 6);
        ctx.globalAlpha = fk;
      }
      ctx.font = '9px "Microsoft YaHei", sans-serif';
      ctx.fillText(`音效:${Sfx.enabled ? '开' : '关'}`, sx + 21, sy + 12.5);
      UI.button(ctx, sx, sy, sw, sh, '', { id: 'sfx', invisible: true });
      ctx.restore();
    }

    // 载入序列收尾：整屏压黑渐散（背景淡入）
    const vk = fin(0, 0.35);
    if (vk < 1) {
      ctx.fillStyle = `rgba(6,8,16,${(1 - vk).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
  },

  clickMenu(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    Sfx.play('click');
    if (bid === 'start') this.openDiff('taoist');     // 开读 → 押多大 → 命格 → 进本（道士单职业，择角页下架）
    else if (bid === 'market') Main.scene = 'market'; // 黑色星期市：跨局功德购物屏
    else if (bid === 'trial') this.openTrial();
    else if (bid === 'devzone') {                     // 连点5次（3秒内）唤出/收起试炼场
      const now = performance.now();
      if (!this._devTaps || now - this._devTaps.t > 3000) this._devTaps = { n: 0, t: now };
      if (++this._devTaps.n >= 5) { Save.data.dev = !Save.data.dev; this._devTaps = null; }
    }
    else if (bid === 'sfx') {
      Sfx.enabled = !Sfx.enabled;
      Save.data.sfx = Sfx.enabled;
    }
  },

  // ---- 黑色星期市（2026-12-10 用户拍）：跨局功德的花销口。词与价逐字过审——店名黑市/入口黑色星期市/生效口径「下局生效」/
  // 货名与说明五件全拍/余额不足句「功德不够」/买钮「买下」。总台是拿命去赌，这里拿功德明码标价地买，货只作用在下一局 ----
  MARKET_GOODS: [
    { id: 'incense', name: '香烛',   desc: '下局开局行囊添两张符丹', price: 100 },
    { id: 'mp',      name: '灵力香', desc: '下局开局灵力加10',      price: 80 },
    { id: 'reroll',  name: '重抽券', desc: '下局BGM可重抽一次',    price: 150 },
    { id: 'guard',   name: '保命符', desc: '第一次致命伤免死',      price: 500 },
    { id: 'gear',    name: '紫装保底', desc: '下局第一件补给必出紫以上', price: 800 },
    { id: 'lamp',    name: '长明灯', desc: '下局寿命上限加1 - 至多加到4', price: 1000, cap: 3 },   // 散修1心+3盏=4到顶；仙二代/邪修基础心早已过4，封顶条款天然不绑
  ],

  drawMarket(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H, t = performance.now();
    this._bg(ctx);
    this._title(ctx, '黑 市', 84, 34);
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.fillStyle = '#8f9bd4';
    ctx.fillText('下局生效', W / 2, 108);
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`功德 ${Save.data.merit}`, W - 18, 108);   // 副题同行右侧：原先 y44 跟月亮叠一起，金字打在米白上发虚（12-11 实机截图发现）
    let y = 124;
    for (const gd of this.MARKET_GOODS) {
      const n = Save.bmCount(gd.id);
      const afford = Save.data.merit >= gd.price;
      const full = gd.cap != null && n >= gd.cap;      // 囤够上限：钮灰死（长明灯至多加到4，买再多也吃不下）
      UI.panel(ctx, 20, y, 320, 62, { border: '#5a4a2a', corner: '#d9b45a', color1: '#151a30' });
      ctx.textAlign = 'left';
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
      ctx.fillText(gd.name + (n > 0 ? ` ×${n}` : ''), 36, y + 24);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
      ctx.fillText(gd.desc, 36, y + 44);
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'right';
      ctx.fillStyle = afford ? '#ffd166' : '#ff6b81';
      ctx.fillText(`功德 ${gd.price}`, 324, y + 24);
      UI.button(ctx, 248, y + 34, 80, 22, '买下', {
        id: 'bm_' + gd.id, size: 12, color: '#7a4a2a', border: '#d9b45a',
        enabled: !full, grey: !full && !afford,        // 买不起：画灰但点得动，点一下让「功德不够」说出口（透支回血丹同款惯例）
      });
      y += 70;
    }
    UI.button(ctx, 120, y + 14, 120, 38, '返回', { id: 'bm_back', color: '#2b3050', border: '#3a4166', size: 14 });
    if (this._bmMsgT != null && t - this._bmMsgT < 1500) {   // 拒买提示淡出
      ctx.globalAlpha = 1 - (t - this._bmMsgT) / 1500;
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center'; ctx.fillStyle = '#ff6b81';
      ctx.fillText(this._bmMsg, W / 2, H - 20);
      ctx.globalAlpha = 1;
    }
  },

  clickMarket(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    Sfx.play('click');
    if (bid === 'bm_back') { Main.scene = 'menu'; return; }
    if (!bid.startsWith('bm_')) return;
    const gd = this.MARKET_GOODS.find(g => bid === 'bm_' + g.id);
    if (!gd) return;
    if (gd.cap != null && Save.bmCount(gd.id) >= gd.cap) return;   // 灰死钮：不说话
    if (!Save.spendMerit(gd.price)) {
      this._bmMsg = '功德不够';
      this._bmMsgT = performance.now();
      return;
    }
    Save.addBM(gd.id, 1);
    Sfx.play('event');
  },

  // ---- 模式选择（择角页已下架，开局直进；v8 赌狗四档：氪佬/普通/网贷/杠杆） ----
  openDiff(cls) {
    this._diffCls = cls;
    this._adCls = cls;
    Main.scene = 'diff';
  },

  _goldLine(ctx, text, x, y, size = 18) {            // 金玉良言体（2026-12-03 用户拍「字体放大，镶金，象征金玉良言」）：暗金描边+亮金渐变填充
    ctx.textAlign = 'center';
    ctx.font = `bold ${size}px "Microsoft YaHei", sans-serif`;
    ctx.strokeStyle = 'rgba(96,66,18,0.9)'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    const g = ctx.createLinearGradient(0, y - size, 0, y + 4);
    g.addColorStop(0, '#ffe66d'); g.addColorStop(1, '#d9a441');
    ctx.fillStyle = g;
    ctx.fillText(text, x, y);
  },

  drawDiff(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, cls = this._diffCls || 'taoist';
    this._bg(ctx);
    this._title(ctx, '会 赢 的', 66, 26);
    ctx.textAlign = 'center';
    const keys = ['whale', 'normal', 'lever'];   // 卡奴退役（用户定：夹在中间鸡肋）
    const colors = { whale: '#ffd166', normal: '#7de89a', loan: '#ff9f6b', lever: '#ff6b81' };
    keys.forEach((k, i) => {
      const M = CONFIG.ROGUE.MODES[k];
      const y = 112 + i * 104, ac = colors[k];
      UI.button(ctx, 30, y, 300, 92, ' ', { id: 'mode_' + k, invisible: true });
      UI.panel(ctx, 30, y, 300, 92, { border: ac + 'aa', corner: ac, color1: '#181c32' });
      ctx.fillStyle = ac; ctx.fillRect(39, y + 4, 282, 3);
      const art = Assets.modeArt[k];   // 选人立绘（右栏 74×80，缺图自动跳过走纯文字卡）
      if (art) {
        const aw = art.width || art.naturalWidth || 768, ah = art.height || art.naturalHeight || 1024;
        const s = Math.min(74 / aw, 80 / ah), dw = aw * s, dh = ah * s;
        ctx.drawImage(art, 250 + (74 - dw) / 2, y + 8 + (80 - dh) / 2, dw, dh);
      }
      ctx.textAlign = 'left';
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = ac;
      ctx.fillText(M.name, 46, y + 32);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText(M.tag, 110, y + 32);
      const stars = M.note ? (M.note.match(/^\*+/) || [''])[0] : '';   // 注脚串首的星数=说明句尾的星号数（邪修一颗/仙二代两颗，2026-12-04 用户拍）
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
      const dLines = UI.chunk(M.desc + stars, 14);   // 数字/英文一整块不拆（2026-12-07 用户拍「修」；原逐字硬切）
      dLines.forEach((t, i) => ctx.fillText(t, 46, y + 56 + i * 18));
      const ln = dLines.length;
      if (M.note) {                                      // 注脚行：* 开局送高级宝物一件 / ** 开局送三件宝物（星数在串首，渲染原样照画）；散修卡的注脚挪到礼包钮右边（x46 会压钮，2026-12-10）
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#d9b45a';
        ctx.fillText(M.note, k === 'normal' ? 172 : 46, y + 56 + ln * 18);
      }
      ctx.textAlign = 'center';
      // 普通行附新手礼包入口：右栏让给立绘，按钮挪到左下（不压立绘不压注释行）
      if (k === 'normal')
        UI.button(ctx, 46, y + 62, 118, 26, '新手礼包开局', { id: 'mode_ad', size: 10, color: '#5a4326', border: '#d9b45a' });   // 改名（2026-12-18 阿澈第1轮：原「领新手礼包」被当成领奖/充值口，点了才发现是直接开局——名字里带「开局」先把预期对齐）
      ctx.textAlign = 'left';
    });
    this._goldLine(ctx, '别人恐惧我贪婪', W / 2, 560, 18);   // 金玉良言镶金（2026-12-03 用户拍；原 11px 灰字）
    ctx.textAlign = 'left';
  },

  clickDiff(x, y) {
    const bid = UI.hit(x, y);
    if (!bid || !bid.startsWith('mode_')) return;
    Sfx.play('click');
    if (bid === 'mode_ad') { Main.launchRun(this._diffCls, 'fanjian', 'normal', true); return; }   // 新手礼包直发（广告系统未实装，不演戏）：点按钮直接发
    const k = bid.slice(5);
    if (CONFIG.ROGUE.MODES[k]) Main.launchRun(this._diffCls, 'fanjian', k);
  },

  // ---- （假广告屏已退役 2026-11-25：广告系统未实装，新手礼包在押多大屏直接领取） ----

  // ---- 试炼场（调试）：直跳层数+预选转职，测流派效果；试炼局不落盘 ----
  openTrial() {
    this._trial = this._trial || { diff: 'fanjian', cls: 'taoist', layer: 10, b1: null, b2: null, idle: true };
    Main.scene = 'trial';
  },

  drawTrial(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, T = this._trial;
    this._bg(ctx);
    this._title(ctx, '试 炼 场', 60, 24);
    ctx.textAlign = 'center';
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a94c4';
    ctx.fillText('调试入口 - 直跳任意层 - 预选转职 - 功德与最高层不落盘', W / 2, 88);
    // 难度
    ['fanjian', 'xiuluo', 'diyuy'].forEach((k, i) => {
      const on = T.diff === k;
      UI.button(ctx, 24 + i * 100, 118, 100, 30, CONFIG.DIFFS[k].name,
        { id: 'td_' + k, size: 12, color: on ? '#2a4a3a' : '#22273f', border: on ? CONFIG.DIFFS[k].color : '#3a4166' });
    });
    // 职业（道士单职业）
    ['taoist'].forEach((k, i) => {
      const on = T.cls === k;
      UI.button(ctx, 24 + i * 100, 158, 100, 30, CONFIG.CLASSES[k].name,
        { id: 'tc_' + k, size: 12, color: on ? '#274060' : '#22273f', border: on ? '#6ab4f0' : '#3a4166' });
    });
    // 层数步进 + 快捷层
    [['tl_m10', '-10'], ['tl_m5', '-5'], ['tl_m1', '-1'], ['tl_p1', '+1'], ['tl_p5', '+5'], ['tl_p10', '+10']].forEach(([id, label], i) => {
      const x = i < 3 ? 24 + i * 46 : 208 + (i - 3) * 46;
      UI.button(ctx, x, 198, 44, 30, label, { id, size: 11, color: '#22273f', border: '#3a4166' });
    });
    UI.button(ctx, 162, 198, 44, 30, String(T.layer), { id: 'tl_show', enabled: false, size: 12, color: '#1a2a1e', border: '#7fce9e' });
    [1, 5, 10, 15, 20, 25, 30].forEach((n, i) => {
      UI.button(ctx, 24 + i * 48, 238, 44, 26, String(n), { id: 'tq_' + n, size: 11, color: '#1d2338', border: '#3a4166' });
    });
    // 一转
    [['none', '无转', '#565b74'], ['fu', '符修', '#ffd166'], ['gui', '鬼仙', '#9be8d8']].forEach(([k, label, c], i) => {
      const on = (T.b1 || 'none') === k;
      UI.button(ctx, 24 + i * 100, 276, 100, 30, label,
        { id: 'tb1_' + k, size: 12, color: on ? '#2a4a3a' : '#22273f', border: on ? c : '#3a4166' });
    });
    // 二转（随一转联动）
    if (T.b1) {
      const opts = [['none', '无转']].concat(CONFIG.BRANCH.SCHOOLS[T.b1].map(s => [s.id, s.name, s.color]));
      opts.forEach(([k, label, c], i) => {
        const on = (T.b2 || 'none') === k;
        UI.button(ctx, 24 + i * 82, 316, 78, 30, label,
          { id: 'tb2_' + k, size: 10, color: on ? '#2a4a3a' : '#22273f', border: on ? (c || '#6ab4f0') : '#3a4166' });
      });
    } else {
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText('二转流派：先选一转', W / 2, 336);
    }
    // 挂机 + 开战 + 返回
    UI.button(ctx, 24, 358, 110, 30, `挂机：${T.idle ? '开' : '关'}`,
      { id: 'tidle', size: 12, color: T.idle ? '#1f6f43' : '#22273f', border: '#7fce9e' });
    UI.button(ctx, 80, 404, 200, 48, '开 战', { id: 'tgo', color: '#3d6a54', border: '#7fce9e', size: 16 });
    UI.button(ctx, 130, 466, 100, 34, '返回', { id: 'tback', color: '#2b3050', border: '#3a4166' });
    ctx.textAlign = 'left';
  },

  clickTrial(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    Sfx.play('click');
    const T = this._trial;
    const top = () => CONFIG.DIFFS[T.diff].layers;
    if (bid.startsWith('td_') && CONFIG.DIFFS[bid.slice(3)]) { T.diff = bid.slice(3); T.layer = Math.min(T.layer, top()); }
    else if (bid.startsWith('tc_') && CONFIG.CLASSES[bid.slice(3)]) T.cls = bid.slice(3);
    else if (bid === 'tl_m10') T.layer = Math.max(1, T.layer - 10);
    else if (bid === 'tl_m5') T.layer = Math.max(1, T.layer - 5);
    else if (bid === 'tl_m1') T.layer = Math.max(1, T.layer - 1);
    else if (bid === 'tl_p1') T.layer = Math.min(top(), T.layer + 1);
    else if (bid === 'tl_p5') T.layer = Math.min(top(), T.layer + 5);
    else if (bid === 'tl_p10') T.layer = Math.min(top(), T.layer + 10);
    else if (bid.startsWith('tq_') && +bid.slice(3) <= top()) T.layer = +bid.slice(3);
    else if (bid.startsWith('tb1_')) { T.b1 = bid.slice(4) === 'none' ? null : bid.slice(4); T.b2 = null; }
    else if (bid.startsWith('tb2_')) T.b2 = bid.slice(4) === 'none' ? null : bid.slice(4);
    else if (bid === 'tidle') T.idle = !T.idle;
    else if (bid === 'tback') Main.scene = 'menu';
    else if (bid === 'tgo') { Sfx.play('event'); Main.launchTrial(T); }
  },

  // ---- 开局命格三选一（重开模拟器的赌博感入口；开局无重抽，防刷命格） ----
  openDraft() {
    const r = Rogue.run, picks = Origins.draw3(r);
    // 刚解锁的那一档：下一局开局必出一张（解锁了得让人看见）；氪佬/DU狗本就整档起手不必保底，试炼局不消耗这次保底
    const fresh = Save.data.unlocks.fresh, freshId = Save.data.unlocks.freshId;
    let unlocked = false, unlockedId = 0;               // 这局开局有没有吃到「刚解锁必出一张」的保底：三选一屏要报一句（句子用户 2026-12-02 给「已解锁新命格」）
    if (fresh && !r.trial && r.mode !== 'whale' && r.mode !== 'lever') {
      const mh = Talents.maxHp(r);
      const ok = o => o && o.tier === fresh && (!o.modes || o.modes.includes(r.mode)) && (!o.capCut || mh > o.capCut);
      const want = ok(Origins.byId(freshId)) ? Origins.byId(freshId) : null;   // 解锁那刻掷定的那张优先（过关面板报的就是它）；查无此卡/模式不合/上限不够扣 → 退回该档随机
      if (want && picks.includes(want)) { unlocked = true; unlockedId = want.id; }
      else {
        const bag = want ? [want] : Origins.DATA.filter(o => ok(o) && !picks.includes(o));
        if (bag.length) { const c = U.pick(bag); unlocked = true; unlockedId = c.id; picks.length ? picks[picks.length - 1] = c : picks.push(c); }
      }
      Save.data.unlocks.fresh = 0; Save.data.unlocks.freshId = 0; Save.saveUnlocks();   // 保底兑现过了才清；氪佬/DU狗局不碰它，留给下一局平民（2026-12-02 起：原先氪佬/DU狗开局也会把它清掉，报过的那张就出不来）
    }
    this._draft = { picks, unlocked, unlockedId };
  },

  drawDraft(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, D = this._draft;
    this._bg(ctx);
    this._title(ctx, '选择你的专属BGM提升战力', 66, 26);   // 2026-12-18 用户定稿加长版（当日先拍「选 择 你 的 B G M」后又给这句替换；原「命 格 天 定」；10 CJK+3 拉丁≈314px，360 宽居中放得下）
    ctx.textAlign = 'center';
    this._goldLine(ctx, '在我的BGM里没人能打败我', W / 2, 520, 18);   // 2026-12-18 用户亲出（原「十局九输？我即是那十分之一」）；镶金+卡区下方空白位置不动
    if (Rogue.run.mode === 'normal' && !Rogue.run.trial) {   // 卡池深浅（2026-12-19 阿澈第1轮）：三选一只抽得到已解锁的，这里报一句还锁着多少；仙二代/邪修整档挑卡不出
      const pc = Origins.poolCount('normal');
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a94c4';
      ctx.fillText(`已解锁 BGM ${pc.have}/${pc.all}`, W / 2, 98);
    }
    D.picks.forEach((o, i) => {
      const v = Origins.view(o, Rogue.run);           // 成长命格显示当前阶段（起手=绿）
      const x = 24 + i * 106, y = 118, w = 100, h = 250;
      const tc = Origins.TIER_COLOR[v.tier];
      UI.button(ctx, x, y, w, h, ' ', { id: 'origin' + i, invisible: true });
      UI.panel(ctx, x, y, w, h, { border: tc + 'aa', corner: tc, color1: '#181c32' });
      ctx.fillStyle = tc; ctx.fillRect(x + 9, y + 4, w - 18, 3);
      if (Origins.TIERS[v.tier]) {                  // 阶名只留七彩「神曲」（2026-12-18 用户拍「其他阶名不要了，直接看颜色」）；空档不画字，位置留着不动版式
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = tc;   // 阶名 10px→12px 加粗（2026-12-05 用户令「其他直接修」）
        ctx.fillText(Origins.TIERS[v.tier], x + w / 2, y + 25);
      }
      const nm = (v.name || '').split('·');
      const tierLead = nm.length >= 2 && (Origins.TIERS[v.tier] || '').indexOf(nm[0]) === 0;
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = tc;   // 名字用自己的品阶色（2026-12-02 用户令）；阶词卡顶已有，名字只画「·」后的本名并压进卡宽（原整行19px溢出卡框三连撞，2026-12-03 用户拍「字全在框外面不合适」）
      ctx.fillText(tierLead ? nm.slice(1).join('·') : v.name, x + w / 2, y + 54, 96);
      {                                               // 类别标（2026-12-15 用户拍「可融合/可成长/即战力」一词一类，原样上卡；★随波蜕变徽标退役由「可成长」顶替）
        const cat = Origins.cat(o);
        ctx.font = '10px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = cat === '可成长' ? '#ffd166' : cat === '可融合' ? '#e6eaf4' : '#6f7590';
        ctx.fillText(cat, x + w / 2, y + 76);
      }
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
      UI.chunk(v.desc, 7).forEach((t, i) => ctx.fillText(t, x + w / 2, y + 94 + i * 18));   // 数字/英文一整块不拆（2026-12-07 用户拍「修」；原逐字硬切「开局功德 +8」「0」）
      if (o.note) {                                   // 命格注释：成长规则开局就亮在卡上（2026-12-15 用户拍「成长型命格一开始注释」）
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        UI.chunk(o.note, 10).forEach((t, i) => ctx.fillText(t, x + w / 2, y + 170 + i * 14));
      } else if (Origins.cat(o) === '可融合') {        // 白卡融合进度 X/6（2026-12-15 用户拍「顶多加个1/6的提示」）：跟当前关走，关6融出七彩
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        ctx.fillText(Origins.fuseHint(Rogue.run), x + w / 2, y + 170);
      }
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText('轻触选定', x + w / 2, y + h - 12);
    });
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
    ctx.fillText('开局无重抽 - 第3波起台上见 - 关6起可花100功德重抽一次', W / 2, 400);   // 2026-12-06 用户逐字拍：原句「每清完一波，台上可花100功德重抽命格」两处不准（总台不是每波开；重抽是第 6 关起、一局一次），老周第 10 轮照着它等了六回波没见着台子
    if (D.unlocked) {                                  // 刚解锁的那一档这局开局必出一张（openDraft 记下）：金字报一句 + 那张命格的名字（品阶色）和效果（2026-12-02 用户令「打印出随机解锁的新命格和效果」）
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
      ctx.fillText('已解锁新BGM', W / 2, 440);      // 卡片底下的空地（灰字说明在 400、礼包行在 422，都别压着）；句子 2026-12-18 随 BGM 批换名词
      const uo = D.unlockedId && Origins.byId(D.unlockedId);
      if (uo) {
        ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = Origins.TIER_COLOR[uo.tier] || '#fff';
        ctx.fillText(uo.name, W / 2, 460, 320);
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
        ctx.fillText(uo.desc, W / 2, 477, 320);
      }
    }
    if (Rogue.run.adGift) {                          // 领了新手礼包：内容当场说一遍（进战斗后那条横幅排在开局提示后面，两轮盲测都没看见；2026-12-02 用户「可以说」）。句子沿用横幅原文，不另起文案
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
      ctx.fillText(`新手礼包已到账 - ${Rogue.run._adGiftItem || '装备'}已装备 - 妖物0.8倍`, W / 2, 422);
    }
    if ((Save.data._lossStreak || 0) >= 2) {          // 连败垂怜：天命照拂亮出来，别让保底白给
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
      ctx.fillText((Save.data._lossStreak || 0) >= 3
        ? '运气来了挡不住，别墅靠大海——这次妖商让你先赢（保底灵命）'
        : '时来运转 - 打多打少是个缘（三选一保底灵命）', W / 2, 384);
    }
    if (Rogue.run.mode === 'whale') {                 // 心魔誓言：仙二代自选减益换功德获取（2026-12-07 用户拍方案2；词逐条拍定【不入轮回】【百鬼夜行】【少一件】）——只此一屏可勾，选定命格那一刻随局上账，每局默认全不勾
      const V = this._vows || (this._vows = [false, false, false]);
      const VOW_DESC = ['这局不再复活', '妖物血量+50%', '开局三件带两件'];   // 钮下一行小字说明（2026-12-18 阿澈第1轮「三个自虐开关没说明不敢碰」：只看名字猜不出代价）
      ['不入轮回', '百鬼夜行', '少一件'].forEach((nm, i) => {
        UI.button(ctx, 20 + i * 108, 430, 100, 32, nm, { id: 'vow' + i, size: 12,
          color: V[i] ? '#3d4770' : '#262a3e', border: V[i] ? '#ffd166' : '#4a4f64' });   // 勾上金框（页签选中同款配色）
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = V[i] ? '#ffd166' : '#6f7590';
        ctx.fillText(VOW_DESC[i], 20 + i * 108 + 50, 430 + 46);
      });
      const gain = (V[0] ? 0.5 : 0) + (V[1] ? 0.25 : 0) + (V[2] ? 0.25 : 0);
      if (gain) {
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        ctx.fillText(`心魔誓言 - 本局功德获取 +${Math.round(gain * 100)}%`, W / 2, 498);   // 原y482被说明行占了，下移16
      }
    }
    ctx.textAlign = 'left';
  },

  clickDraft(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    Sfx.play('click');
    const D = this._draft;
    if (bid.startsWith('vow')) {                      // 心魔誓言勾选：轻触切换（2026-12-07 用户拍）
      const i = +bid.slice(3);
      const V = this._vows || (this._vows = [false, false, false]);
      V[i] = !V[i];
      return;
    }
    if (bid && bid.startsWith('origin') && D) {
      const o = D.picks[+bid.slice(6)];
      if (!o) return;
      Sfx.play('event');
      Origins.choose(Rogue.run, o.id);
      if (o.tier === 0) Rogue.run._taunt = '格局小了（凡命开局）';   // 选白命：毒奶一句
      Main.fillWhaleBag(Rogue.run);                 // 仙二代行囊塞满：launchRun 时上限还是 3 格，命格把上限扩到 4/6 格的话在这里补齐
      Main.applyHeartVows(Rogue.run, this._vows);   // 心魔誓言随局上账（不勾=无事发生；勾了这局不反悔）
      this._vows = null;                            // 用完即清：下一局 draft 默认全不勾
      Main.enterStage1();                    // 第一关入口：教学关问一次再进战斗房（2026-12-08 用户拍）
    }
  },

  // ---- 斩妖录：见过即录，死亦留痕（妖王立绘走素材三层链，缺图兜底矢量） ----
  drawCodex(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, d = Save.data;
    this._bg(ctx);
    this._title(ctx, '斩 妖 录', 60, 26);
    ctx.textAlign = 'center';
    ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd';
    ctx.fillText(`已录 ${d.codex.length} / ${Codex.DATA.length} —— 妖王见即录（小妖不入册）`, W / 2, 86);
    const perPage = 8;
    const page = this._codexPage || 0;
    Codex.DATA.slice(page * perPage, page * perPage + perPage).forEach((e, i) => {
      const x = 16 + (i % 2) * 168, y = 104 + Math.floor(i / 2) * 92, w = 160, h = 80;
      const un = Codex.has(e.id);
      UI.panel(ctx, x, y, w, h, {
        border: un ? '#7a6a3a' : '#3a3f58',
        corner: un ? '#c8a2ff' : '#555a70',
        color1: un ? '#181c32' : '#10122a',
      });
      if (un) {
        if (e.kind === 'boss') {
          const spr = Pixel.sprites[e.lihui] || Pixel.sprites.elite;
          Pixel.drawSprite(ctx, spr, x + w - 30, y + h - 8, 1.4);
        }
        const kc = { boss: '#ffd166', special: '#2ecc71' }[e.kind];
        ctx.textAlign = 'left';
        ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = kc;
        ctx.fillText(e.name, x + 12, y + 24);
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa0b5';
        const fl = e.flavor.length > 24 ? e.flavor.slice(0, 24) + '…' : e.flavor;
        ctx.fillText(fl.slice(0, 12), x + 12, y + 46, w - 24);
        ctx.fillText(fl.slice(12), x + 12, y + 62, w - 24);
        ctx.textAlign = 'center';
      } else {
        ctx.font = 'bold 20px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#3e4360';
        ctx.fillText('？？？', x + w / 2, y + 34);
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#555a70';
        ctx.fillText(e.hint, x + w / 2, y + 58, w - 16);
      }
    });
    const pages = Math.ceil(Codex.DATA.length / perPage);
    if (pages > 1) {
      UI.button(ctx, 56, 518, 76, 34, '‹ 上一页', { id: 'cdxPrev', enabled: page > 0, size: 12 });
      UI.button(ctx, 228, 518, 76, 34, '下一页 ›', { id: 'cdxNext', enabled: page < pages - 1, size: 12 });
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText(`${page + 1} / ${pages}`, W / 2, 540);
    }
    UI.button(ctx, 120, 566, 120, 38, '返回', { id: 'back', color: '#4a4480' });
    ctx.textAlign = 'left';
  },

  clickCodex(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    Sfx.play('click');
    if (bid === 'back') { Main.scene = 'menu'; return; }
    const pages = Math.ceil(Codex.DATA.length / 8);
    if (bid === 'cdxPrev') this._codexPage = Math.max(0, (this._codexPage || 0) - 1);
    else if (bid === 'cdxNext') this._codexPage = Math.min(pages - 1, (this._codexPage || 0) + 1);
  },

  // （参悟屏 2026-12-02 退役：命格/天赋改「打过关底妖王逐档解锁」，见 Save.tierOpen；功德只剩命格重抽一个用途）

  _heroSpr() {                                        // 阵亡过场主角：只有散修变白色阿飘（2026-12-09 用户拍「只有散修是变成阿飘的，其他两个不变」）；仙二代/邪修仍用本尊立绘 → 单位版 → 老道士豆丁兜底
    const m = Main._lastMode;
    const ghost = m === 'normal' && Assets.modeArt && Assets.modeArt.ghost;
    const key = ghost ? 'ghost' : m;
    const art = ghost || (m && Assets.modeArt && Assets.modeArt[m]);
    if (art) {
      this._heroSprM = this._heroSprM || {};
      if (!this._heroSprM[key]) {
        const iw = art.naturalWidth || art.width || 480, ih = art.naturalHeight || art.height || 640;
        const s = 76 / ih;                            // 逻辑高 76：飘过 1.9 倍画 ≈144px 存在感
        this._heroSprM[key] = Pixel.wrapSprite(art._bm || art, null, iw * s, ih * s);
      }
      return this._heroSprM[key];
    }
    return (m && Assets.modeUnit && Assets.modeUnit[m]) || Pixel.sprites['taoist'];
  },

  // ---- 结算（v8：帽式明账 + 赌狗梗行） ----
  // 平民谢幕：夜路路灯，慢慢走远——没有戏剧，就是走路回家
  _walkScene(ctx, t) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H;
    ctx.save();
    ctx.fillStyle = '#0a0d18'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 12; i++) {                    // 疏星
      ctx.fillStyle = 'rgba(200,210,240,0.22)';
      ctx.fillRect((i * 67) % (W - 16) + 8, (i * 43) % 140 + 10, 2, 2);
    }
    for (let i = 0; i < 9; i++) {                     // 远景楼影 + 零星亮窗（别人家的灯）
      const bh = 70 + (i * 37) % 100, bx = i * 42 - 6;
      ctx.fillStyle = '#10162a'; ctx.fillRect(bx, 468 - bh, 46, bh);
      ctx.fillStyle = 'rgba(255,214,102,0.25)';
      ctx.fillRect(bx + 10, 468 - bh + 14 + (i * 23) % Math.max(1, bh - 28), 8, 10);
    }
    const roadY = 468;                                // 人行道
    ctx.fillStyle = '#161c30'; ctx.fillRect(0, roadY, W, H - roadY);
    ctx.fillStyle = '#1d2440'; ctx.fillRect(0, roadY, W, 4);
    const off = 56 - (t / 1000 * 34) % 56;            // 砖缝向后滚＝人在走
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1;
    for (let x = -56 + off; x < W + 74; x += 56) {
      ctx.beginPath(); ctx.moveTo(x, roadY + 10); ctx.lineTo(x - 16, H); ctx.stroke();
    }
    const LX = 76;                                    // 一盏路灯：暖光锥罩住半条路
    ctx.fillStyle = '#232a48'; ctx.fillRect(LX - 2, roadY - 152, 4, 152);
    ctx.fillStyle = '#2c3454'; ctx.fillRect(LX - 12, roadY - 158, 24, 6);
    const lamp = ctx.createRadialGradient(LX, roadY - 152, 4, LX, roadY - 152, 200);
    lamp.addColorStop(0, 'rgba(255,214,102,0.15)'); lamp.addColorStop(1, 'rgba(255,214,102,0)');
    ctx.fillStyle = lamp;
    ctx.beginPath(); ctx.moveTo(LX, roadY - 152); ctx.lineTo(LX - 92, H); ctx.lineTo(LX + 92, H); ctx.fill();
    const wx = (t / 1000 * 34) % (W + 220) - 110;     // 白色阿飘缓缓飘向右方，出画再从左侧飘入
    const bob = Math.sin(t / 280) * 6;
    const footY = roadY + 118 + bob;                  // 离地悬空飘行，头顶光环完整让开结算面板下沿
    ctx.fillStyle = 'rgba(200,230,255,0.14)';         // 淡白魂雾微影
    ctx.beginPath(); ctx.ellipse(wx, roadY + 128, 22 - bob * 0.4, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.globalAlpha = 0.86 + 0.08 * Math.sin(t / 320);
    ctx.translate(wx, footY);
    ctx.rotate(Math.sin(t / 440) * 0.05);
    Pixel.drawSprite(ctx, this._heroSpr(), 0, 0, 1.9, 0);
    ctx.restore();
    const g = ctx.createLinearGradient(0, H - 140, 0, H);   // 底部渐黑：不见底
    g.addColorStop(0, 'rgba(6,8,16,0)'); g.addColorStop(1, 'rgba(6,8,16,0.96)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 140, W, 140);
    ctx.restore();
  },

  // 氪佬谢幕：金光天柱里戴着光环缓缓上浮，云往下掠——死了也是上天堂
  _heavenScene(ctx, t) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H;
    ctx.save();
    ctx.fillStyle = '#0a0d18'; ctx.fillRect(0, 0, W, H);
    const warm = ctx.createLinearGradient(0, 0, 0, H);   // 上暖下暗：天堂在上
    warm.addColorStop(0, 'rgba(255,209,102,0.30)');
    warm.addColorStop(0.5, 'rgba(255,209,102,0.10)');
    warm.addColorStop(1, 'rgba(6,8,16,0)');
    ctx.fillStyle = warm; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) {                        // 天光斜柱，缓缓摆
      const rx = 40 + i * 84 + Math.sin(t / 900 + i) * 10;
      ctx.fillStyle = 'rgba(255,214,120,0.07)';
      ctx.beginPath(); ctx.moveTo(rx, 0); ctx.lineTo(rx + 26, 0); ctx.lineTo(rx + 96, H); ctx.lineTo(rx + 56, H); ctx.fill();
    }
    for (let i = 0; i < 7; i++) {                        // 云往下掠=人在升（两层视差）
      const layer = i % 2, sp = layer ? 34 : 20;
      const cy = ((t / 1000 * sp + i * 167) % (H + 120)) - 60;
      const cx = 30 + (i * 71) % (W - 90);
      ctx.fillStyle = layer ? 'rgba(200,210,240,0.13)' : 'rgba(200,210,240,0.08)';
      ctx.beginPath(); ctx.ellipse(cx, cy, 44 - layer * 12, 12 - layer * 3, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 10; i++) {                       // 金屑上飘
      const py = H - ((t / 10 + i * 97) % (H + 60));
      const px = 24 + (i * 89) % (W - 48);
      ctx.fillStyle = 'rgba(255,214,102,0.4)';
      ctx.fillRect(px, py, 2, 2);
    }
    const spr = this._heroSpr();
    const cyc = (t / 10) % (H + 200);                    // 缓缓升天，出画即换下一个
    const y = H + 80 - cyc;
    const x = 180 + Math.sin(t / 500) * 10;
    ctx.save();
    ctx.globalAlpha = 0.88 + 0.08 * Math.sin(t / 300);
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t / 700) * 0.12);
    Pixel.drawSprite(ctx, spr, 0, 0, 1.9, 0);
    ctx.restore();
    if (!(Main._lastMode === 'normal' && Assets.modeArt && Assets.modeArt.ghost)) {   // 散修阿飘图自带光环；仙二代/邪修本尊立绘仍补画光环
      ctx.save();
      ctx.translate(x, y - 34);
      ctx.strokeStyle = 'rgba(255,214,102,0.75)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  },

  // 沉海谢幕（原卡奴场景，读狗复用）：星空下的水面，人缓缓下沉，气泡上冒，越沉越暗
  _seaScene(ctx, t) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H;
    ctx.save();
    ctx.fillStyle = '#0a0d18'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 14; i++) {                       // 岸上夜空的疏星
      ctx.fillStyle = 'rgba(200,210,240,0.25)';
      ctx.fillRect((i * 61) % (W - 20) + 10, (i * 47) % 130 + 8, 2, 2);
    }
    const WL = 190 + Math.sin(t / 800) * 6;              // 水面线（轻涌）
    const sea = ctx.createLinearGradient(0, WL, 0, H);
    sea.addColorStop(0, 'rgba(30,80,105,0.85)');
    sea.addColorStop(0.45, 'rgba(16,45,66,0.94)');
    sea.addColorStop(1, 'rgba(3,8,14,1)');
    ctx.fillStyle = sea; ctx.fillRect(0, WL, W, H - WL);
    ctx.strokeStyle = 'rgba(140,210,230,0.5)'; ctx.lineWidth = 2;   // 水面高光波
    ctx.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const wy = WL + Math.sin(x / 34 + t / 300) * 3;
      if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
    }
    ctx.stroke();
    for (let i = 0; i < 9; i++) {                        // 气泡上冒，出水就散
      const by = H - ((t / 9 + i * 143) % (H - WL + 80));
      const bx2 = 30 + (i * 67) % (W - 60) + Math.sin(t / 400 + i) * 4;
      if (by > WL + 12) {
        ctx.strokeStyle = 'rgba(190,230,240,0.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(bx2, by, 2 + (i % 3), 0, Math.PI * 2); ctx.stroke();
      }
    }
    const spr = this._heroSpr();
    const cyc = (t / 11) % (H + 160);                    // 无力下沉：苦海无涯
    const y = WL - 30 + cyc;
    const x = 180 + Math.sin(t / 650) * 8;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t / 600) * 0.2);
    Pixel.drawSprite(ctx, spr, 0, 0, 1.9, 0);
    ctx.restore();
    const g = ctx.createLinearGradient(0, H - 200, 0, H);  // 深处渐黑：不见底
    g.addColorStop(0, 'rgba(3,8,14,0)'); g.addColorStop(1, 'rgba(2,5,10,0.98)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 200, W, 200);
    ctx.restore();
  },
  // 读狗专属坠楼：天台那边静止站一会，自己走过去，踏空多走半步才坠——一次成行不循环，演完留空楼
  _leapScene(ctx, t) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H;
    ctx.save();
    ctx.fillStyle = '#0a0d18'; ctx.fillRect(0, 0, W, H);
    // 远景楼群剪影（几乎不动，垫层次）
    ctx.fillStyle = '#101524';
    [[0, 300, 60, 340], [66, 380, 44, 260], [252, 330, 52, 310], [310, 410, 50, 230]].forEach(([x, y, w2, h2]) => ctx.fillRect(x, y, w2, h2));
    // 两排近楼立面：窗往上滚=人在坠
    const spd = t / 1000 * 210;
    for (const bx of [14, 268]) {
      const bw = 78;
      ctx.fillStyle = '#141a2e'; ctx.fillRect(bx - 8, 0, bw + 16, H);
      const off = spd % 46;
      for (let fy = -46 + off; fy < H; fy += 46) {
        ctx.fillStyle = '#1c2440'; ctx.fillRect(bx, fy, bw, 32);
        for (let wx = 0; wx < 4; wx++) {
          const row = Math.floor((fy - off) / 46) + wx + (bx > 100 ? 1 : 0);
          ctx.fillStyle = (row * 7) % 5 === 0 ? 'rgba(255,214,102,0.5)' : 'rgba(90,100,140,0.22)';
          ctx.fillRect(bx + 8 + wx * 17, fy + 8, 11, 15);
        }
      }
    }
    // 天台：楼顶板 + 女儿墙 + 缺口边缘（画面顶端固定，风线掠过）
    ctx.fillStyle = '#232b4c'; ctx.fillRect(60, 62, 240, 12);          // 楼顶板
    ctx.fillStyle = '#2c3760'; ctx.fillRect(60, 50, 240, 14);          // 女儿墙
    ctx.fillStyle = '#3a4878'; ctx.fillRect(150, 48, 84, 3);           // 缺口边沿高光（一跃的位置）
    ctx.fillStyle = '#1a2138'; ctx.fillRect(150, 62, 84, 12);          // 缺口（矮一截，人从这里出去）
    ctx.strokeStyle = 'rgba(180,195,235,0.16)'; ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {                      // 风速线
      const lx = 40 + ((i * 53 + Math.floor(t / 90)) % (W - 80));
      const ly = (t / 3 + i * 137) % (H + 80) - 40;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + 46); ctx.stroke();
    }
    // 小人四幕：静止（1s）→ 走向缺口（1.5s）→ 踏空多走半步（0.35s）→ 坠（加速下落，越掉越小）；演完不再循环
    const t0 = t / 1000;
    const WALK0 = 1.0, WALK1 = 2.5, AIR1 = 2.85;
    let x = 128, y = 42, scale = 2.2, rot = 0;
    if (t0 < WALK0) {                                   // 第一幕：原地静止，只有衣袂在风里
      y = 42 + Math.sin(t / 300) * 0.8;
    } else if (t0 < WALK1) {                            // 第二幕：自己走过去，一步一颠
      const k = (t0 - WALK0) / (WALK1 - WALK0);
      x = 128 + (192 - 128) * k;
      y = 42 + Math.abs(Math.sin(t0 * 14)) * 2;
      rot = 0.05;
    } else if (t0 < AIR1) {                             // 第三幕：踏空——多走了半步才想起来没有地板
      const k = (t0 - WALK1) / (AIR1 - WALK1);
      x = 192 + 26 * k;
      y = 44 - 6 * Math.sin(k * Math.PI);
      rot = 0.05 + 0.05 * k;
    } else {                                            // 第四幕：坠，翻滚着远去
      const tt = t0 - AIR1;
      x = 218 + Math.sin(t0 * 6) * 10;
      y = 36 + 60 * tt + 300 * tt * tt;
      scale = Math.max(0.45, 2.2 - (y / H) * 1.6);
      rot = Math.min(0.55, tt * 0.5);
    }
    if (y <= H + 90) {                                  // 掉出画面就不再画人：只剩空楼和往上滚的窗
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      Pixel.drawSprite(ctx, this._heroSpr(), 0, 0, scale, 0);
      ctx.restore();
    }
    const g = ctx.createLinearGradient(0, H - 160, 0, H);   // 底部渐黑：不见底
    g.addColorStop(0, 'rgba(6,8,16,0)'); g.addColorStop(1, 'rgba(6,8,16,0.96)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 160, W, 160);
    ctx.restore();
  },

  drawSettle(ctx) {
    UI.begin();
    const S = Main.settle, W = CONFIG.LOGICAL_W;
    const falling = !S.win && !S.cashout;             // 力尽出局：各档谢幕演出按难度分流
    if (falling) {
      const md = Rogue.run ? Rogue.run.mode : null;
      if (!S._scT0) S._scT0 = performance.now();        // 演出时基钉在本局结算对象上：每死一次重演一遍
      const st = performance.now() - S._scT0;
      if (md === 'lever') {
        if ((Rogue.run.merit || 0) < -99) this._leapScene(ctx, st);     // 欠到底(<-99)才上天台：老跳楼演出
        else this._seaScene(ctx, st);                                   // 爬得到-99的（含功德转正上了岸）：沉苦海，还有机会游回来
      } else if (md === 'whale') this._heavenScene(ctx, st);            // 氪佬：死了也是上天堂
      else this._walkScene(ctx, st);                                    // 平民：夜路走路回家
    }
    ctx.fillStyle = `rgba(6,8,16,${falling ? 0.5 : 0.82})`; ctx.fillRect(0, 0, W, CONFIG.LOGICAL_H);
    const w = 300, x = (W - w) / 2, y = 120;
    const st = S.settle || {};
    // 梗行先攒好：面板要多高、梗行有没有富余，都得先知道账
    const flavor = [];
    if (S.win) {                                      // 终关妖王被击败的临终台词（2026-11-25 用户逐字拍板）
      flavor.push('妖王："斗帝？已经很久没人这么叫我了。"');
      flavor.push('伟大，无需多言');
    }
    if (S.cashout && S.layer < 5) flavor.push('妖商嘀咕：格局小了');
    if (!S.win && !S.retry && st.paid != null) {
      if (st.paid <= 10) flavor.push('这是一个从零到负数的故事');            // 拟股喵喵开场白：负债人生
      if (Rogue.run && Rogue.run._waveBet && !S.cashout) flavor.push('问你赢了输了——你说悟了');   // 收手屏标题已喊「悟了」，不再重复一遍（2026-12-10 修双现）
      // 战绩评级行（关灯吃面）+输家嘲讽三连已删（用户令：抢死亡大标题的注意力，多余）
    }
    const tal = (S.talents || []).filter(e => e && e.t);   // 坏编号兜底：查不到心法的条目不画，别让整屏画到一半断掉、按钮全没（2026-12-01 实测）
    const talEq = (S.equip || []).filter(e => e && e.it);
    const nTal = tal.length, nEq = talEq.length;
    const nMisc = (S.gongfa && S.gongfa.length ? 1 : 0) + (S.items && S.items.length ? 1 : 0) + (S.newCodex && S.newCodex.length ? 1 : 0) + (S.unlocked ? 2 : 0) + (S.unlockedTalent ? 2 : 0);   // 解锁那档占两行一块：金字一句 + 那张卡（命格一块、心法一块）
    const talH = nTal > 5 ? Math.ceil(nTal / 4) * 16 : nTal ? nTal * 17 : 15;   // 超过5条打包写×数字（用户定），否则屏幕装不下
    // 解锁预告 + 卡池深浅只对散修出（2026-12-19 阿澈第1轮：主留存钩子「打过关底妖王逐档解锁新BGM」第一小时够得到却没人知道有奖）：仙二代/邪修开局整档挑卡不看解锁（draw3），写了反而对不上
    const poolRun = !!Rogue.run && Rogue.run.mode === 'normal' && !Rogue.run.trial;
    const nextTier = poolRun ? Save.nextBossTier(Rogue.run) : null;
    const poolH = poolRun ? (nextTier ? 18 : 0) + 16 : 0;
    let contentH = (!S.retry && !S.win && !S.cashout && st.paid != null ? 21 : 42) + flavor.length * 18   // 只有纯死亡屏（无重打）是「倒在了」一行；重打屏还多一行「本局功德 +0」，要按两行算——原先按一行算，面板矮 21px，末尾的功法/行囊行被挤掉（2026-12-01 实测）     // 正账 + 梗行
      + 18 + talH                                                                    // 心法节
      + 18 + (nEq ? Math.min(nEq, 4) * 16 + (nEq > 4 ? 15 : 0) : 15)                 // 装备节
      + nMisc * 16
      + (S.death && S.killer ? 18 : 0)                                              // 凶手行占位（2026-12-18 阿澈第1轮，画在「倒在了」下面）
      + poolH;                                                                      // 解锁预告一行 + 卡池计数一行（排在清单最末：面板挤时先让位的是它们，不动原有内容）
    const h = Math.max(300, Math.min(400, 96 + contentH + 58));   // 面板随内容伸缩：空屏不空转，满屏截断兜底
    UI.panel(ctx, x, y, w, h, { border: S.win ? '#4a9a6a' : S.cashout ? '#9a8a4a' : '#9a4a5a', corner: S.win ? '#66cc88' : S.cashout ? '#e8d9a0' : '#ff8a9a' });
    ctx.textAlign = 'center';
    const md = !S.win && !S.cashout && Rogue.run ? CONFIG.ROGUE.MODES[Rogue.run.mode] : null;
    const seaTier = !!md && Rogue.run.mode === 'lever' && (Rogue.run.merit || 0) >= -99;   // 沉海档（爬得到-99，含转正上岸）：上岸梗池，天台档走老池（注意此处 md 是 MODES 对象不是模式名）
    const dl = md ? (S._dl || (S._dl = U.pick(seaTier && md.deathLinesSea ? md.deathLinesSea : md.deathLines || [md.deathLine]))) : null;   // 失败标题按档随机抽（沉海/天台两池分家），钉在本屏结算对象上（每帧重画不闪换）
    ctx.font = (dl || S.blownUp) ? 'bold 19px "Microsoft YaHei", sans-serif' : 'bold 26px "Microsoft YaHei", sans-serif';
    ctx.save();
    ctx.shadowColor = S.win ? 'rgba(46,204,113,0.5)' : S.cashout ? 'rgba(232,217,160,0.4)' : 'rgba(255,107,129,0.5)'; ctx.shadowBlur = 12;
    ctx.fillStyle = S.win ? '#2ecc71' : S.cashout ? '#e8d9a0' : '#ff6b81';
    const title = S.win ? '大的要来了' : S.cashout ? '问你赢了输了，你说悟了'
      : S.blownUp ? '爆仓了 - 剩余不够10条命'
      : dl || U.pick(['将结局逆转吧！', '输了不要紧，悟了就是赚了']);   // 兜底也上赌博梗，「力尽身陨」退役（用户点破）；爆仓线用自己的死题（杠杆书专属）
    const titleMaxW = w - 24;
    if (ctx.measureText(title).width <= titleMaxW) {
      ctx.fillText(title, W / 2, y + 46);
    } else {
      // 挽联一行放不下（DU狗「不是修仙害了你，是这个乱世害了你啊」17 字≈323px，面板只有 300）：按标点折成两行；折不成两行就横向压进面板
      const parts = title.match(/[^，、；。：？！]*[，、；。：？！]*/g).filter(Boolean);
      let l1 = '', l2 = '';
      for (const p of parts) { if (!l2 && ctx.measureText(l1 + p).width <= titleMaxW * 0.62) l1 += p; else l2 += p; }
      if (l1 && l2 && ctx.measureText(l2).width <= titleMaxW) { ctx.fillText(l1, W / 2, y + 34); ctx.fillText(l2, W / 2, y + 58); }
      else ctx.fillText(title, W / 2, y + 46, titleMaxW);
    }
    ctx.restore();
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    if (S.win) { ctx.fillStyle = '#ffe66d'; ctx.fillText('十局九输？你就是那十分之一', W / 2, y + 72); }   // 收手屏副标题「老实修炼，很枯燥吧？」已删（用户拍板：与怂恿弹窗「老实修仙」撞车，一张屏不重张大嘴）
    ctx.font = '13px "Microsoft YaHei", sans-serif';
    // 流式排版：内容从上往下排，按钮区让位——装不下先砍梗行、再截清单，宝物再多也不挤爆
    let cy = y + 96;
    const BOT = y + h - 58;                                            // 按钮区顶再留一口呼吸
    const F12 = '12px "Microsoft YaHei", sans-serif', F12B = 'bold 12px "Microsoft YaHei", sans-serif';
    const line = (t, color = '#c9cede', font = '13px "Microsoft YaHei", sans-serif', lh = 21) => {
      if (cy > BOT) return;                                            // 挤不下的行直接省略，绝不压到按钮上
      ctx.font = font; ctx.fillStyle = color;
      ctx.fillText(t, W / 2, cy, w - 24);
      cy += lh;
    };
    if (S.retry) {
      line('本局功德 +0');   // 两个按钮各干什么，按钮底下有小字，不在这里绕圈
    }
    else if (st.paid != null) {
      if (S.win) line(`终局大奖+${st.paid - st.base - st.keep} - 带走+${st.base + st.keep} → 功德+${st.paid}`);   // 头奖从实账取数（2026-12-10 修：写死150，邪修×3=450 屏面算术对不平）；存款并入功德（用户定）：账行只留两个数名，构成盘缠/四成不展示
      else if (S.cashout) line(`带走+${st.base + st.keep} → 功德+${st.paid}`);
    } else line(`本局功德 +${S.merit != null ? S.merit : 0}（已存）`);
    line(`${S.death ? '倒在了' : '走到了'}第 ${S.layer} 层 - 第 ${S.wave != null ? S.wave : '?'} 波 - Lv.${S.lv} - 斩妖 ${S.kills}`);   // 活着收手/通关不说「倒在」（盲测赵姐：我人没死怎么就倒了）
    if (S.death && S.killer) {                                        // 凶手上屏（2026-12-18 阿澈第1轮「两次死都不知道被谁碰」：掉命浮字秒死时被结算屏盖掉，这里补它够不到的场景）；行高已算进 contentH
      line(`碰死你的是：${S.killer}`, '#ff8a9a', F12B, 18);
    }
    // 梗行（上面已攒好）：给心法/装备两节留足位置，有富余才上，装不下从尾砍
    const reserve = 18 + talH + 18 + 18 + Math.min(nEq, 4) * 16 + 15;
    while (flavor.length && cy + reserve > BOT) flavor.pop();
    flavor.forEach(t => line(t, '#8a94c4', '13px "Microsoft YaHei", sans-serif', 18));
    // 本局心法：5条以内两列细排（名+词条）；超过5条直接「名×数字」打包，一行塞4个
    line('本局心法：', '#8a94c4', F12B, 18);
    if (nTal > 5) {
      for (let i = 0; i < nTal; i += 4) {
        line(tal.slice(i, i + 4).map(e => `${e.t.name}×${e.n}`).join('、'), '#a8b3d8', F12, 16);
      }
    } else if (nTal) {
      tal.forEach(e => {
        if (cy > BOT) return;
        ctx.font = F12; ctx.fillStyle = '#a8b3d8';
        ctx.fillText(`${e.t.name} ×${e.n}`, W / 2 - 64, cy, 104);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#6f7590';
        ctx.fillText(e.t.desc, x + 152, cy, w - 172);   // 词条列从名字格右缘(168)外起笔，留固定间隔（用户点破两列挤一起）
        ctx.textAlign = 'center';
        cy += 17;
      });
    } else line('（无）', '#6f7590', F12, 15);
    // 装备宝物（死时穿在身上的才算「获得的」）：一件一行，多则截断报数
    line('装备宝物：', '#ffd166', F12B, 18);
    if (talEq.length) {
      talEq.slice(0, 4).forEach(e => line(`${Equip.SLOTS[e.slot] || e.slot}·${e.it.name}`, '#ffd166', F12, 16));
      if (talEq.length > 4) line(`……等 ${talEq.length - 4} 件`, '#6f7590', F12, 15);
    } else line('（无）', '#6f7590', F12, 15);
    // 功法 / 剩余道具 / 新录图鉴：有位置就上
    if (S.gongfa && S.gongfa.length) {
      const g = S.gongfa.slice(0, 2).join('、') + (S.gongfa.length > 2 ? ` 等${S.gongfa.length}门` : '');
      line('功法：' + g, '#c8a2ff', F12, 16);
    }
    if (S.items && S.items.length) {
      line('行囊还剩：' + S.items.slice(0, 3).join('、') + (S.items.length > 3 ? ` 等${S.items.length}件` : ''), '#ffd166', F12, 16);
    }
    if (S.newCodex && S.newCodex.length) {            // 死亡即进展：本局新录图鉴
      const more = S.newCodex.length > 3 ? ` 等${S.newCodex.length}条` : '';
      line('新收进图鉴：' + S.newCodex.slice(0, 3).map(e => e.name).join('、') + more, '#c8a2ff', F12, 16);
    }
    if (S.unlocked) {                                  // 本局打过关底妖王新解锁一档（finishRun 带 unlocked）：金字一句（句子用户 2026-12-02 给）+ 掷定的那张卡（名字品阶色 + 效果，用户令）；心法同样一块（用户「解锁都提示」）
      line('已解锁新BGM', '#ffd166', F12B, 16);
      const uo = S.unlockedId && Origins.byId(S.unlockedId);
      if (uo && cy <= BOT) {
        UI.richLine(ctx, [{ text: uo.name + ' - ', color: Origins.TIER_COLOR[uo.tier] || '#fff', font: F12B }, { text: uo.desc, color: '#c9cede', font: F12 }], W / 2, cy, w - 24);
        cy += 16;
      }
    }
    if (S.unlockedTalent) {
      const ut = Talents.byId(S.unlockedTalent);
      line('已解锁新心法', '#ffd166', F12B, 16);    // 同句换名词
      if (ut && cy <= BOT) {
        UI.richLine(ctx, [{ text: (ut.cls ? `${Talents.CLS_TAG[ut.cls]}·${ut.name}` : ut.name) + ' - ', color: Talents.TIER_COLOR[ut.tier] || '#fff', font: F12B }, { text: ut.desc, color: '#c9cede', font: F12 }], W / 2, cy, w - 24);
        cy += 16;
      }
    }
    if (poolRun) {                                      // 解锁预告（下一档差哪个妖王）+ 卡池深浅（已解锁几张/共几张）：放在清单最末、按钮正上方——决定「再来一把」之前最后读到的一句
      if (nextTier) line(`打过第 ${nextTier[0]} 关妖王 - 解锁新BGM`, '#ffd166', F12B, 18);
      const pc = Origins.poolCount('normal');
      line(`已解锁 BGM ${pc.have}/${pc.all}`, '#8a94c4', F12, 16);
    }
    if (S.retry) {
      UI.button(ctx, x + 24, y + h - 46, 124, 36, '我命由我不由天', { id: 'retryRoom', color: '#1f6f43', border: '#7fce9e', size: 12 });
      UI.button(ctx, x + 156, y + h - 46, 124, 36, '认命', { id: 'toMenu', color: '#4a4480' });
    } else {
      UI.button(ctx, x + 80, y + h - 46, w - 160, 36, '返回山门', { id: 'toMenu', color: '#4a4480' });
    }
    ctx.textAlign = 'left';
  },

  clickSettle(x, y) {
    const bid = UI.hit(x, y);
    if (bid === 'retryRoom') Main.retryRoom();
    else if (bid === 'toMenu') {
      if (Main.settle && Main.settle.retry) Main.abandonRun();   // 首败未结算：返回前照常入账+清续玩档
      else Main.scene = 'menu';
    }
  },
};

;
// ----- js/game/main.js -----
// ============================================================
// 入口：画布缩放、输入路由、场景切换（v5 肉鸽版）
// 场景：menu → diff → trial → draft → room → settle / codex（class/battle 择角与消消战斗已退役，2026-11-27 清；参悟屏 2026-12-02 退役）
// ============================================================
const Main = {
  canvas: null, ctx: null,
  keys: {},
  scene: 'menu',                 // menu | diff | trial | draft | room | settle | codex
  room: null,
  settle: null,
  auraStyle: 'shield',          // 主角光焰样式（Main.auraStyle）：shield=贴身能量罩（在用；2026-12-02 三案对比，慧光试过「不如原来的」换回）/ halo=身后慧光喷涌 / pillar=灵气光柱冲天（两案代码保留未删，日后当素材）
  _pid: null, _pd: null, _pl: null, _swiped: false, _held: false,   // 手势：手指 / 起点 / 末点 / 滑动 / 长按已施法
  _last: 0, _lastFrameAt: 0,

  init() {
    Pixel.init();
    Assets.load();                            // assets/ 有 AI 素材则热替换，无则矢量兜底
    Save.load();
    Sfx.enabled = Save.data.sfx !== false;
    this.canvas = document.getElementById('game');
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 3));   // 手机高分屏按设备像素渲染（cap 3x 防 4K 拖帧），画面不再整屏拉糊
    this._dpr = dpr;
    this.canvas.width = CONFIG.LOGICAL_W * dpr;
    this.canvas.height = CONFIG.LOGICAL_H * dpr;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);           // 帧内所有绘制仍写 360×640 逻辑坐标，循环/场景零改动
    this.ctx.imageSmoothingEnabled = true;                  // 矢量立绘需要平滑缩放

    window.addEventListener('keydown', e => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      this.keys[k] = true;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
    });
    window.addEventListener('keyup', e => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      this.keys[k] = false;
    });
    // 窗口失焦清键：防 keyup 丢失导致 WASD/J 卡住（挂机被卡键永久接管）
    window.addEventListener('blur', () => { this.keys = {}; });

    const pt = e => {
      const r = this.canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * CONFIG.LOGICAL_W / r.width,
        y: (e.clientY - r.top) * CONFIG.LOGICAL_H / r.height,
      };
    };
    // 音频环境需等首次用户手势（浏览器自动播放策略）
    window.addEventListener('pointerdown', () => Sfx.ensure());
    window.addEventListener('keydown', () => Sfx.ensure());
    this.canvas.addEventListener('pointerdown', e => {
      this._kick();                                   // 主循环停摆时（窗口被遮挡 rAF 停发/后台定时器节流）先补一帧：点按要读新按钮表
      try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* 合成指针可忽略 */ }
      const { x, y } = pt(e);
      if (this.scene === 'room' && this.room) {
        // 手势自愈：旧手势丢了 pointerup（系统接管/合成事件丢帧/换 id 重按）会卡死全部输入——
        // 按压 2 秒内的异 id 才当作真多点触控忽略；超时或同 id 的重新按下=旧手势已死，直接重开
        if (this._pid != null && e.pointerId !== this._pid &&
            this._pd && performance.now() - this._pd.t < 2000) return;
        this._pid = e.pointerId;
        this._pd = { x, y, t: performance.now() };
        this._pl = null;
        this._swiped = false;
        this._held = false;
        // 底栏键按下即响应：濒死抢救开行囊不等人（弹窗开着时底栏不响应，防穿透顶掉弹窗）
        const bid = UI.hit(x, y);
        if (this._tapLocked()) return;                 // 刚切过屏：连点的尾巴不碰底栏（防「合上→又打开」）
        if (!this.room.modal && (bid === 'eqBtn' || bid === 'trBtn' || bid === 'bagBtn' || bid === 'ultBtn')) {
          this.room.onClick(x, y);
          this._held = true;                    // 松手不再当点按：防开→合二连
          return;
        }
        // 点屏接管移到 onTap/onSwipe/onHold 判定：点门/开包不再误关挂机，长按施技照常接管
      }
      else if (this.scene === 'menu') MenuUI._press = UI.hit(x, y);   // 按下态反馈：符箓主钮缩 0.97
    });
    // 手势状态兜底清理：pointercancel 时作废（真机系统手势/切后台会吞 pointerup）；pointerleave 不再清手势，长拖滑出窄画布外仍照常结算方向
    const clearGesture = () => { this._pid = null; this._pd = null; this._pl = null; this._swiped = false; this._held = false; MenuUI._press = null; };
    this.canvas.addEventListener('pointercancel', clearGesture);
    this.canvas.addEventListener('pointerleave', () => { MenuUI._mx = MenuUI._my = null; });
    const onMove = e => {
      const { x, y } = pt(e);
      if (this.scene === 'menu') { MenuUI._mx = x; MenuUI._my = y; }   // 悬浮跟踪：符箓主钮发光放大
      else if (this.scene === 'room' && this.room && this._pd && e.pointerId === this._pid) {
        this._pl = { x, y };   // 拖动=瞄准不挪窝（2026-12-08 用户拍「短距离是移动一段，长距离是翻滚」）：动作在松手那刻定夺，跟手摇杆退役
      }
    };
    this.canvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointermove', e => { if (this._pd && e.pointerId === this._pid) onMove(e); });
    const onUp = e => {
      const { x, y } = pt(e);
      const roomGesture = this.scene === 'room' && this.room && this._pd && e.pointerId === this._pid;
      const locked = this._tapLocked();                // 刚切过屏：这一下是连点的尾巴，不响应
      const snap = locked ? null : this._snapScreen();
      if (roomGesture) {
        if (!locked && !this._held) {                  // 长按施技过的松手不算（_held）；松手定夺：拖得远=翻滚（不看速度只看距离），短拖/没动=走到松手点
          const dx = x - this._pd.x, dy = y - this._pd.y;
          if (Math.hypot(dx, dy) >= CONFIG.PLAYER.ROLL_DIST) this.room.onSwipe(dx, dy);
          else {
            this.room.onTap(x, y);
            if (!UI.hit(x, y) && this.room.state === 'fight') {   // 点在空地才算练成（碰钮/弹窗里不算）；教学关前两步记账（2026-12-08）
              const r0 = Rogue.run;
              if (r0 && r0._tutorial && r0._tut) {
                if (Math.hypot(dx, dy) >= 8) r0._tut.drag = 1;
                else r0._tut.tap = 1;
              }
            }
          }
        }
        this._pid = null; this._pd = null; this._pl = null; this._swiped = false; this._held = false;
      }
      else if (locked) { MenuUI._press = null; }
      else if (this.scene === 'menu') { MenuUI._press = null; MenuUI.clickMenu(x, y); }
      else if (this.scene === 'market') MenuUI.clickMarket(x, y);
      else if (this.scene === 'diff') MenuUI.clickDiff(x, y);
      else if (this.scene === 'trial') MenuUI.clickTrial(x, y);
      else if (this.scene === 'draft') MenuUI.clickDraft(x, y);
      else if (this.scene === 'codex') MenuUI.clickCodex(x, y);
      else if (this.scene === 'settle') MenuUI.clickSettle(x, y);
      // 只有真被指针管道消费的 up 才盖 _lastPtrUp：手势校验没过的 up（丢手势/换 id）不能压住 click 兜底，
      // 否则两条管道全哑（试玩「单点必死、乱点偶尔过」的另一条腿）
      if (this.scene !== 'room' || roomGesture) {
        this._lastPtrUp = performance.now();
        this._kick();                                 // 补一帧：点按结果立刻上屏（主循环停摆时屏幕不再钉死在旧帧）
        if (snap) this._lockIfScreenChanged(snap);    // 这一下让屏幕变了 → 立刻锁点，吃掉连点的第二下
      }
    };
    this.canvas.addEventListener('pointerup', onUp);
    window.addEventListener('pointerup', e => { if (this._pd && e.pointerId === this._pid) onUp(e); });
    // click 兜底管道：部分合成环境/个别 WebView 只发 click 不发配对指针事件（或 pointerId 对不上），
    // room 分支会因 _pd/pointerId 校验被吞。600ms 内出现过真指针抬起的不重复处理。
    this.canvas.addEventListener('click', e => {
      const { x, y } = pt(e);
      this._kick();                                   // 纯 click 环境（无配对指针事件）同样先补一帧再命中
      if (performance.now() - (this._lastPtrUp || 0) < 600) return;
      if (this._tapLocked()) return;
      const snap = this._snapScreen();
      if (this.scene === 'room' && this.room) { this.room.onTap(x, y); this._lockIfScreenChanged(snap); return; }
      if (this.scene === 'menu') MenuUI.clickMenu(x, y);
      else if (this.scene === 'market') MenuUI.clickMarket(x, y);
      else if (this.scene === 'diff') MenuUI.clickDiff(x, y);
      else if (this.scene === 'trial') MenuUI.clickTrial(x, y);
      else if (this.scene === 'draft') MenuUI.clickDraft(x, y);
      else if (this.scene === 'settle') MenuUI.clickSettle(x, y);
      this._lockIfScreenChanged(snap);
    });

    this._resize();
    window.addEventListener('resize', () => this._resize());
    // 「继续上局」已退役（2026-11-25 用户定：每把都是新的，跨局只认收手宝物）——刷新/关页兜底存档随之撤销；
    // midrun 仅存内存，服务局内「首死重打」（死亡屏按钮），局终了/新开局作废
    // 调试钩子：?debug=layer=N[&diff=xiuluo][&idle=0] 直跳第 N 层（99 层挂机验收用）。
    // 指纹闸（2026-12-09 用户拍「调试模式只有你看效果能用，连我都不能进，只认你的指纹」）：
    // 必须带 &k=<密钥> 才生效，密钥只在测试自动化里用、不进玩家面；裸 ?debug 一律不认
    const dbgParams = new URLSearchParams(location.search);
    const dbg = dbgParams.get('debug');
    if (dbg && dbg.startsWith('layer') && dbgParams.get('k') === 'e25e282d1b31') {
      const n = Math.max(1, +dbg.split('=')[1] || 5);
      const df = dbgParams.get('diff');
      this._dbgDiff = df && CONFIG.DIFFS[df] ? df : undefined;   // 调试难度档（缺省凡间）
      this._skipDraft = true;                  // 调试直跳：不进命格抽卡（99 层挂机验收用）
      this._dbg = true;                        // 调试模式：战斗房左上出调试面板（2026-12-09 用户拍「增加个调试模式」）
      this.launchRun('taoist', this._dbgDiff, 'normal');   // mode 显式传 normal：谢幕演出靠 _lastMode 取本局人物（漏传=undefined 落旧道士兜底，2026-12-09 抓到）
      this.startNextLayer(n);
      if (this.room) this.room.idle = dbgParams.get('idle') !== '0';   // 默认照旧开挂机托管；&idle=0 关掉（手势/手感/特效验收要亲手操控）
    }
    this._armRaf();
    // 兜底：标签页隐藏时 rAF 会整帧暂停，用定时器补驱动（可见时自动闲置）
    setInterval(() => {
      if (performance.now() - this._lastFrameAt > 200) this._loop(performance.now());
    }, 50);
  },

  _resize() {
    const s = Math.min(window.innerWidth / CONFIG.LOGICAL_W, window.innerHeight / CONFIG.LOGICAL_H);
    this.canvas.style.width = `${CONFIG.LOGICAL_W * s}px`;
    this.canvas.style.height = `${CONFIG.LOGICAL_H * s}px`;
  },

  // 输入驱动补帧：窗口被遮挡时 Chrome 停发 rAF（可见态遮挡检测）、后台标签页把定时器节流到 1s~1次/分钟，
  // 主循环停摆期间画布与 UI.btns 钉在旧帧，而指针事件照常送达——点按读旧按钮表+结果不上屏＝「弹窗按钮点不动」。
  // 手势前后各补一帧（循环正常时 _lastFrameAt 新鲜，这里直接跳过，零开销）：读新按钮表 + 结果立刻画出来。
  _kick() {
    if (performance.now() - this._lastFrameAt > 200) this._loop(performance.now());
  },

  // 长按施技（2026-12-03 用户定「长按 0.45s 不动：放职业技能」）：每帧查按压时长，0.45s 到点即放。
  // 必须挂主循环不能挂 pointermove——桌面鼠标按住不动一个 move 事件都不发，挂事件上鼠标永远放不出。
  // v9-A 起房间侧 onHold/蓄力金圈/立绘切屏全套在而入口线一直没接（盲测做不了长按手势，十轮未暴露）。
  _holdTick() {
    if (this._held || !this._pd || this.scene !== 'room' || !this.room) return;
    if (this.room.state !== 'fight' || this.room.modal) return;
    if (performance.now() - this._pd.t < 450) return;
    const drift = this._pl ? Math.hypot(this._pl.x - this._pd.x, this._pl.y - this._pd.y) : 0;
    if (drift >= 20) return;                        // 与蓄力金圈/拖动引导线同一切分（<20px=原地蓄力，≥20px=拖动瞄准不抢技能）
    this._held = true;                              // 施法完成：松手不再当点按（防施完原地多走一步）
    this.room.onHold(this._pd.x, this._pd.y);
  },

  // 帧回调只许排一条：后台/遮挡期间 rAF 停发，定时器和 _kick 补调的 _loop 若每次都再排一条，
  // 回前台时全部同帧触发、各自再排——游戏从此每帧跑 N 遍且永不收敛（2026-12-01 实测：隐藏 8 秒=永久 8 遍）
  _armRaf() {
    if (this._rafPending) return;
    this._rafPending = true;
    requestAnimationFrame(tt => this._loop(tt, true));
  },

  // 切屏防连点（2026-12-01 实测：双击「开始」第二下落在氪佬卡上直接开局；双击人物卡第二下替玩家选中张命格；
  // 躲怪的连点尾巴还会落在死亡结算的按钮上）。指针管道原先没有任何间隔闸。
  // 做法：屏幕一变（换场景 / 开关弹窗），不管是什么原因变的，之后 TAP_LOCK_MS 内的点按一律不理；
  // 战斗里不切屏的点按（走位连点、连放技能）不受影响
  TAP_LOCK_MS: 400,
  _snapScreen() { return { scene: this.scene, modal: this.scene === 'room' && this.room ? this.room.modal : null }; },
  _tapLocked() { return performance.now() < (this._tapLockUntil || 0); },
  _watchScreen() {                                  // 每帧查一次：死亡出结算、弹窗自己弹出来这类非点按造成的切屏也要锁
    const now = this._snapScreen(), prev = this._screenSeen;
    this._screenSeen = now;
    if (prev && (now.scene !== prev.scene || now.modal !== prev.modal)) this._tapLockUntil = performance.now() + this.TAP_LOCK_MS;
  },
  _lockIfScreenChanged(before) {                    // 点按处理器里同步查：连点的第二下在下一帧画出来之前就可能到
    const now = this._snapScreen();
    if (now.scene !== before.scene || now.modal !== before.modal) {
      this._screenSeen = now;
      this._tapLockUntil = performance.now() + this.TAP_LOCK_MS;
    }
  },

  // ---- Run 流转 ----
  launchRun(cls, diff, mode, ad) {
    this._lastMode = mode;                         // 结算谢幕演出（走路回家/升天/苦海/坠楼）取本局人物用
    Rogue.startRun(cls, diff, mode);
    const r = Rogue.run;
    if (ad) {                                      // 新手礼包直发（2026-11-25 用户令：广告系统未实装不演戏）：功德+丹符+妖物0.8倍+随机装备一件
      r.mobMult = (r.mobMult || 1) * 0.8;
      r.adGift = true;
      Rogue.gainMerit(r, CONFIG.ROGUE.AD_GIFT.merit);
      Events.add(r, 'huichun'); Events.add(r, 'hufu');   // 堆叠制：直接进格（2026-12-17 用户拍「堆叠吧」）
      const gift = Equip.roll(3, r);               // 随机装备宝物一件，开局直接上身
      if (!r.equip[gift.slot]) Equip.putOn(r, gift);   // putOn 顺带入护盾耐久池（12-04 装备盾改耐久）
      else Events.add(r, 'huichun');               // 槽位竟被占（命格礼物路径）：折一颗回春丹
      r._adGiftItem = gift.name;
    }
    if (mode === 'whale') {                        // 仙二代：开局三连抽（随机槽位不重复，自动装备）；第一件固定抽到宝物槽为止（2026-12-06 用户拍「最省事」：「宝物」页只列第五槽，三件全随机时四成的局面宝物页开局是空的——老周第10轮「啥都没有？说好的开局送三件宝物呢？」；现在宝物页必有东西，选人卡那句不用改）
      const slots = new Set();
      for (let i = 0; i < 3; i++) {
        let eq, tries = 0;
        if (i === 0) do { eq = Equip.roll(12, r); } while (eq.slot !== 'treasure' && ++tries < 400);   // 五选一，平均抽 5 次
        else do { eq = Equip.roll(12, r); } while (slots.has(eq.slot) && ++tries < 40);
        slots.add(eq.slot);
        Equip.putOn(r, eq);
        if (i === 2) r._whaleThird = eq;           // 心魔誓言【少一件】褪的就是这件（宝物槽第一件必留；誓言在 draft 屏勾、此刻还不知道，选定命格时来褪——applyHeartVows）
      }
      this.fillWhaleBag(r);                        // 行囊塞满（2026-12-09 用户拍「行囊满到道具塞满数量都是最大值」）：开局丹符顶格
    }
    if (mode === 'loan') {                         // 卡奴：开局一件低端宝物（凡品/良品，自动装备）
      let eq, tries = 0;
      do { eq = Equip.roll(1, r); } while (eq.tier > 1 && ++tries < 30);
      Equip.putOn(r, eq);
    }
    if (mode === 'lever') {                        // 读狗：开局一件高级宝物（上品起步，自动装备，进房报到）+ 行囊塞一颗洗髓丹（透支局用时折功德，想搏一条心的留着看）
      r._leverGift = true;
      let eq, tries = 0;
      do { eq = Equip.roll(12, r); } while ((eq.tier < 3 || eq.slot !== 'treasure') && ++tries < 600);   // 固定是宝物槽的高级宝物（2026-12-06 用户拍「最省事」，同上：选人卡写「开局送高级宝物一件」）；高级且宝物槽一次约 2%，平均抽 40 多次
      Equip.putOn(r, eq);
      r._leverGiftItem = eq;                       // 特写台用：进房时上台面亮相
      Events.add(r, 'xisuidan');
    }
    if (Save.data._carry || localStorage.getItem('zyz_carry')) {   // 上局收手挑的宝：本局开局自动上身（只保留一次，用完即清）
      let carry = Save.data._carry;
      if (!carry) { try { carry = JSON.parse(localStorage.getItem('zyz_carry') || 'null'); } catch (e) { carry = null; } }
      if (carry && carry.slot) {
        Equip.migrate(carry);                    // 旧存档hpFlat词缀折护盾耐久（12-04 装备不能给寿命，52寿命→9层口径见 equip.migrate）
        Equip.putOn(r, carry);
        Save.data._carry = null;
        localStorage.removeItem('zyz_carry');
        r._carried = true;
      }
    }
    const bm = Save.takeBM();                      // 黑市货下局生效（2026-12-10 用户拍「黑色星期市」）：开局一次性吃掉整袋——灵力/行囊当场补，寿命上限挂账重算，券和符留给局内触发
    if (bm.lamp) {
      r.maxHpBonus = (r.maxHpBonus || 0) + Math.min(bm.lamp, 3);   // 长明灯至多加到4：散修1心+3盏封顶（仙二代/邪修基础心10/20，封顶条款天然不绑）
      r.hp = Talents.maxHp(r);
    }
    if (bm.mp) r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 10 * bm.mp);
    if (bm.incense) {
      const pool = ['jinchuang', 'huichun', 'jinzhongfu', 'dahuandan'];
      for (let i = 0; i < 2 * bm.incense; i++) {
        if (!Events.add(r, U.pick(pool))) break;   // 堆叠制：同类直接叠格（买十颗金疮药=一格×10）；只有新种类且格满才落下，没吃进的货不退钱（买前看包）
      }
    }
    if (bm.reroll) r._rerollVoucher = true;        // 重抽券：这局头一次命格重抽不扣功德（见 room_table wa_redraw）
    if (bm.guard) r._guardCharm = bm.guard;        // 保命符：致命伤免死（见 room.js _hurtPlayer 尾段；【不入轮回】誓言语境下不触发）
    if (bm.gear) r._purpleFirst = true;            // 紫装保底：这局头一件补给必出紫以上（见 room.js _waveDrop 补给分支）
    if (this._skipDraft) {                    // 调试挂机验收路径跳过命格抽卡
      this._skipDraft = false;
      this.startRoom('combat');
      return;
    }
    MenuUI.openDraft();                       // 命格三选一（重开模拟器的赌博感入口）
    this.scene = 'draft';
  },

  // 试炼场：调试直开（跳过命格，预选转职，按层配级；试炼局结算不落盘）
  launchTrial(t) {
    Rogue.startRun(t.cls, t.diff);
    const r = Rogue.run;
    r.trial = true;
    if (t.b1) { r.branch1 = t.b1; if (t.b2) r.branch2 = t.b2; }
    r.lv = Math.max(1, Math.min(30, Math.round(t.layer * 0.6)));   // 按层配级，不然高层一碰就碎
    r.hp = Talents.maxHp(r);
    this.startNextLayer(U.clamp(Math.round(t.layer), 1, CONFIG.diffOf(r).layers));
    if (this.room) this.room.idle = !!t.idle;
  },

  // 第一关唯一入口（选完命格走这）：教学关问一次，练过/跳过记账，回头客直接开打（2026-12-08 用户拍）
  enterStage1() {
    if (Save.tutorialSeen()) { this.startRoom('combat'); return; }
    const r = Rogue.run;
    r._tutorial = { shenli0: Math.max(r.shenli, CONFIG.ROGUE.SKILL_SHENLI) };   // 练习施法的灵力出门前补回
    r.shenli = Math.max(r.shenli, CONFIG.ROGUE.SKILL_SHENLI);                   // 保底够练一发
    r._tut = {};                                 // 四步账：tap/drag/roll/cast
    this.startRoom('tutorial');
  },
  exitTutorial() {
    const r = Rogue.run;
    if (!r || !r._tutorial) return;
    r.shenli = r._tutorial.shenli0;
    r._tutorial = null; r._tut = null;
    Save.markTutorial();
    this.startRoom('combat');
  },

  startRoom(type, door) {
    const cfg = Rogue.enterRoom(type, door);
    this.saveMidrun(cfg);                          // 房间开打前落盘（快照先于奖励，续玩重放恰好一次）
    const prev = this.room;
    this.room = new RoomScene(cfg);
    if (prev) {
      this.room.idle = prev.idle;          // 挂机托管跨房延续
      this.room._bgShown = prev._bgShown != null ? prev._bgShown : prev.stage;   // 换景幕跨房接续：新房先亮旧景，关号变了 update 起压黑换幕（跨关重建房间也走渐变）
    }
    this.scene = 'room';
    if (cfg.layer === 1 && Rogue.run.adGift) {     // 新手礼包到账通知（2026-12-15 开局宣言退役用户拍「开局宣言不要了」：首房横幅只亮关名，到账通知排队跟在关名后面，不再顶掉）
      this.room.queueBanner({ text: `新手礼包已到账 - ${Rogue.run._adGiftItem || '装备'}已装备 - 妖物0.8倍`, t: 3 });
    }
  },

  // ---- 局内存档：房间为粒度的 run 快照（刷新不丢局，重进重打当前房） ----
  saveMidrun(roomCfg) {
    const r = Rogue.run;
    if (!r || r.trial) return;                     // 试炼局不落盘
    // 剥掉事件对象再深拷：choices[].fx 是函数，JSON 序列化会静默丢掉，续玩后选项全废——只存 evId，续玩按 id 回灌
    const roomClone = roomCfg
      ? JSON.parse(JSON.stringify(roomCfg, (k, v) => (k === 'ev' ? undefined : v)))
      : null;
    if (roomClone && roomClone.evId == null && roomCfg && roomCfg.ev) roomClone.evId = roomCfg.ev.id;
    Save.data.midrun = {
      v: 9,                                        // 快照版本：v9 赌桌总台字段（押波注 _waveBet 等）不入旧档，续玩作废不跨版崩溃
      cls: r.cls, diff: r.diff, layer: r.layer,
      run: JSON.parse(JSON.stringify(r)),          // 深拷贝定格：房内奖励不随 flush 渗进快照
      room: roomClone,                             // 房间配置也定格：精英标记等运行时改动不许渗进快照
                                                    // null = 房已清（开门中）；layerend 标记 = 层末弹窗待确认
      idle: this.room ? !!this.room.idle : false,  // 断线前的挂机状态一并记下：续玩原样恢复（老周备忘7）
      ts: Date.now(),
    };
    Save.flush();
  },

  resumeRun() {
    const m = Save.data.midrun;
    if (!m || !m.run || m.v !== 9) { Save.data.midrun = null; Save.flush(); return; }   // 旧版快照（v8 赌桌层时代）作废重开
    const r0 = JSON.parse(JSON.stringify(m.run));             // 深拷贝恢复：重打期间的改动绝不能原地脏写快照本体（否则氪佬二次复活保留刷出的经验/功德/消耗品）
    const room0 = m.room ? JSON.parse(JSON.stringify(m.room)) : null;
    if (!CONFIG.DIFFS[r0.diff]) r0.diff = 'fanjian';          // 旧档/异常档兜底
    if (r0.yaoqi == null) r0.yaoqi = 0;                       // v8 字段兜底（防手改档缺字段）
    if (r0._pledgeLeft == null) r0._pledgeLeft = CONFIG.ROGUE.PLEDGE_MAX;
    if (r0._waveBet == null) r0._waveBet = 0;                 // v9 押波注字段守卫（防手改档缺字段）
    Rogue.run = r0;
    this.room = room0
      ? room0.type === 'layerend'
        ? new RoomScene({ type: 'combat', layer: r0.layer })  // 层末弹窗期退出：重开弹窗，奖励快照里没发过
        : room0.type === 'doors'
          ? new RoomScene({ type: 'combat', layer: r0.layer })// 旧门牌态快照：门系统已清，当普通战斗房续打
          : new RoomScene(room0)
      : new RoomScene({ type: 'combat', layer: r0.layer });
    this.room.idle = !!(m.idle);                   // 断线前的挂机状态原样恢复（断线回连不重置节奏）
    this.scene = 'room';
  },

  // 收手：层末主动结算离场——台面上「见好就收」（不带宝物）/「携宝转世重开」（点宝物，旧称见好就收，2026-12-03 用户拍改叫）两个出口共用这条结算，也是「付不起=到头」的终点站
  cashOut() {
    const res = Rogue.finishRun('cashout');
    this.settle = { ...res, cashout: true };
    this.scene = 'settle';
  },

  startNextLayer(layer) {
    {   // 杠杆书爆仓线（用户定固定10条）：关末手里不够10颗心——当场强平出局，不进下一关、不享首死仁慈
      const r0 = Rogue.run;
      if (r0 && r0.contract === 'leverage' && r0.hp < CONFIG.ROGUE.CONTRACTS.leverage.keepHp) {
        const res = Rogue.finishRun('death');
        this.settle = { ...res, death: true, blownUp: true };
        this.scene = 'settle';
        return;
      }
    }
    {   // 关底妖王闸（2026-12-02 用户令「补上妖王」）：从第 3/6 关跨到下一关（只认关号+1；奇遇跳层跨过去的不算），这一关还没打过妖王的话，
        // 先进妖王房——打完过关面板点「确定」会再调本函数，那时 _bossBeat 已记上，放行进下一关
      const r0 = Rogue.run, from = r0 && r0.layer;
      if (from != null && layer === from + 1 && !(r0._bossBeat && r0._bossBeat[from]) && Rogue.bossGate(from)) { this.startRoom('boss'); return; }
    }
    Rogue._enterLayer(layer);
    if (Rogue.waveStage(Rogue.run.wave) !== layer) Rogue.run.wave = (layer - 1) * 3 + 1;   // 跳关/直跳/试炼场波号对齐到目标关第1波（正常跨关波号已对齐，不改）
    {   // 平民过了第一关：怂恿重开读狗（用户令）——福利都是真的：origins两红一金起手+开局上品宝物自动装备
      const r = Rogue.run;
      if (r.mode === 'normal' && !r.trial && !r._recruitShown && layer >= 2) {   // 试炼场（调试）不弹怂恿
        r._recruitShown = true;
        r._recruitTips = ['老实修仙，很枯燥吧？ 你修仙的钱我出了， 进邪修模式， 额外送一首金色BGM！'];   // 空格=断行点（弹窗按空格排 4 行）；仅放怂恿本身；转投说明只在玩家点「开启邪修」后弹（2026-12-03 修：原先排第二条，点「不碰理财产品」反而弹出来）；量词一个→一首+名词随 2026-12-18 BGM 批
      }
    }
    {   // 读狗过了第一关：庄家摊牌三份契三选一（用户定：过一关再弹，信息量不压新手）
      const r = Rogue.run;
      if (r.mode === 'lever' && !r.contract && !r._contractShown && layer >= 2) {
        r._contractShown = true;
        r._contractPending = true;
      }
    }
    this.startRoom('combat');
    if (this.room && Rogue.run._waveBet === Rogue.run.wave)
      this.room.banner = { text: '会赢的（翻倍局）', t: 2.5 };   // 押波注命中横幅（跨关进房；同关推波由 room._waveNext 喊；2026-12-10 统一叫法并避开命格名「逆天改命」）
    this._maybeFuse(Rogue.run, layer);
  },

  // 七彩彩蛋（2026-12-11 用户拍「普通人罢了」）：全程白阶心法+白命格，熬到关6层首融合出全游戏唯一七彩命（动态霓虹流光+随波成长）
  _maybeFuse(r, layer) {
    if (!r || r.trial || r._putongFused || layer < CONFIG.PUTONG_LAYER) return false;
    if (!r._pureWhite || (Origins.byId(r.origin) || {}).tier !== 0) return false;
    r._putongFused = true;
    r.origin2 = 'putongren';
    if (this.room) {
      this.room._fuseBack = this.room.state === 'fight' ? 'fight' : this.room.state;
      this.room.state = 'fuse';
      this.room.modal = { kind: 'fuse' };
      this.room.float('BGM融合 - ' + Origins.byId('putongren').name, '#ffffff', 180, 240, 14);   // 读卡名不写死（2026-12-18：此前写死「普通人罢了」漏跟了用户改名「天命最高」）
    }
    return true;
  },

  // 奇遇跳层：直达目标层（落地2秒无敌缓冲，高处妖物依然致命）
  jumpToLayer(n) {
    const top = Rogue.run ? CONFIG.diffOf(Rogue.run).layers : CONFIG.ROGUE.LAYERS;
    n = U.clamp(Math.round(n), 1, top);
    this.startNextLayer(n);
    if (this.room) {
      this.room.invuln = 2;
      this.room.banner = { text: `妖风送客 - 抵达第 ${n} 层`, t: 2.5 };
    }
  },

  fillWhaleBag(r) {                                  // 仙二代行囊塞满（2026-12-09 用户拍；2026-12-17 堆叠制：金疮药×3叠一格顶原三格+回春/罡气/大还各一颗）；launchRun 与选命格各调一次=必须幂等：已有的种类不重塞，格满不再添新种类（扩容命格[背包4类/弱水三千6类]选定时这里自动补缺）
    if (!r || r.mode !== 'whale') return;
    Events.bagNorm(r);
    const loadout = { jinchuang: 3, huichun: 1, jinzhongfu: 1, dahuandan: 1 };
    for (const id in loadout) {
      if (r.items[id]) continue;                     // 已有种类不重塞（幂等）
      if (Events.kinds(r).length >= Events.bagCap(r)) break;
      r.items[id] = loadout[id];
    }
  },

  applyHeartVows(r, vows) {                          // 心魔誓言（2026-12-07 用户拍：仙二代自选减益换功德获取——方案2）：命格选定那一刻上账，这局不反悔；调试跳关不经过 draft=无誓言；散修/邪修不勾不生效
    if (!r || r.mode !== 'whale' || !vows || !vows.some(v => v)) return;
    r._vow = { norevive: !!vows[0], mobs: !!vows[1], drop: !!vows[2] };
    if (r._vow.mobs) r.mobMult = (r.mobMult || 1) * 1.5;   // 【百鬼夜行】妖物抗打 +50%：血轴跟着模式倍率同一条管道（妖王 room.js 同读 mobMult）
    if (r._vow.drop && r._whaleThird) delete r.equip[r._whaleThird.slot];   // 【少一件】开局三件带两件：褪掉的不退耐久池（同「换装不退耐久」现行口径）
    r._whaleThird = null;
    const gain = (r._vow.norevive ? 0.5 : 0) + (r._vow.mobs ? 0.25 : 0) + (r._vow.drop ? 0.25 : 0);
    if (gain) r._vowGain = 1 + gain;               // 奖励乘区：+50%/+25%/+25%（gainMerit 统一收支口 + 波间保底/奇遇/拾遗直入账处各自乘）
  },

  onRunDeath() {
    const r = Rogue.run;
    const vowed = !!(r._vow && r._vow.norevive);   // 心魔誓言【不入轮回】：仙二代自封复活（2026-12-07 用户拍）——原地复活与首败重打两道闸都封，倒了直接终局结算
    if (r.mode === 'whale' && !r.trial && !vowed) {          // 仙二代特权：无限复活（层数心法照常攒，就是死不了）
      // 原地复活（2026-12-05 用户拍，老周第 10 轮待拍板①）：不再走 retryRoom——那是「首死重打」的路，会把本波攒的击杀/经验/心法
      // 整份回滚到波初，一条命打不完一波的玩家就永远卡在这一波（实机傀儡 75 秒死 3 次、离线 5 个种子全卡第 3 关，老周 26 分钟「又回档了？」）。
      // 现在：命回满、2 秒无敌，本波进度原样留着；教学提示和馈赠弹窗也不再跟着重放
      const revives = (r._whaleRevives || 0) + 1;
      r._whaleRevives = revives;
      r.hp = Talents.maxHp(r);
      if (this.room) {
        this.room.state = 'fight';                 // 调用方 room._hurtPlayer 已置 'dead'，原地拉回来
        this.room.invuln = 2;
        const lines = ['氪是一种智慧', '仙二代的世界没有失败', '赢了成仙，输了成精', '又复活了？这就是钞能力'];
        this.room.banner = { text: `复活第${revives}次 - ${lines[Math.min(revives - 1, lines.length - 1)]}`, t: 2.5 };
      }
      return;
    }
    r._deaths = (r._deaths || 0) + 1;
    if (!vowed && r._deaths === 1 && !r.trial) {               // 本局首死仁慈：不结算——保留续玩档，可原地重打本房（【不入轮回】的局连这道闸也没有：绿钮就是另一场复活）
      this.settle = {
        death: true, retry: true, layer: r.layer, wave: r.wave, lv: r.lv, kills: r.kills, merit: 0,
        killer: this.room && this.room._lastKiller || null,   // 碰死你的妖上结算屏（2026-12-18 阿澈第1轮：两次死都不知道被谁碰）
        equip: Rogue.equipList(r),
        origin: r.origin ? Origins.byId(r.origin) : null,   // 首败屏照 finishRun 如实列命格/功法/行囊（原先硬编码置空，功法与行囊两行不显示，2026-12-01 实测）
        newCodex: [],                                      // 图鉴新录留到真结算时再取，这里不提前取空
        gongfa: (r.gongfa || []).filter(id => Events.GONGFA[id]).map(id => Events.GONGFA[id].name),   // 坏编号兜底同 finishRun
        items: Events.kinds(r).map(id => Events.ITEMS[id].name + ((r.items[id] || 1) > 1 ? '×' + r.items[id] : '')),   // 堆叠制：按种类列+颗数
        talents: Object.entries(r.talents).filter(([id]) => Talents.byId(+id)).map(([id, n]) => ({ t: Talents.byId(+id), n })),   // 首败屏也如实列心法（盲测赵姐：明明挑了却写「无」，账本睁眼瞎）
      };
      this.scene = 'settle';
      return;
    }
    const res = Rogue.finishRun('death');
    this.settle = { ...res, death: true, killer: this.room && this.room._lastKiller || null };   // 凶手同行（2026-12-18 阿澈第1轮）
    this.scene = 'settle';
  },

  // 首败重打：恢复到本波开打前（midrun 快照，每波开打前落盘），HP 回满——是重开本波，不是继续，也不回退到关头
  retryRoom() {
    if (!Save.data.midrun) return this.abandonRun();
    const deaths = Rogue.run ? (Rogue.run._deaths || 0) : 0;   // 死亡数不随快照回滚（用户令封无限卡：快照里 _deaths=0，重打后再死会重新算首死）
    this.resumeRun();
    Rogue.run._deaths = Math.max(Rogue.run._deaths || 0, deaths);
    Rogue.run.hp = Talents.maxHp(Rogue.run);        // 重打按文案回满
  },

  // 首败放弃：按死亡结算（功德入账、续玩档作废）回山门
  abandonRun() {
    const res = Rogue.finishRun('death');
    this.settle = { ...res, death: true, killer: this.room && this.room._lastKiller || null };   // 凶手同行（2026-12-18 阿澈第1轮）
    this.scene = 'menu';
  },

  onRunWin() {
    const res = Rogue.finishRun('win');
    this.settle = { ...res, win: true };
    this.scene = 'settle';
  },

  // ---- 主循环 ----
  _loop(t, fromRaf) {
    this._lastFrameAt = performance.now();
    if (fromRaf) this._rafPending = false;         // 排队的那条已到位；定时器补帧时它还在排队，不能再排
    this._armRaf();                                // 先排下一帧：单帧异常不会杀死循环
    this._watchScreen();
    this._holdTick();
    const dt = U.clamp((t - this._last) / 1000, 0, 0.05);
    this._last = t;
    FX.update(dt);
    const ctx = this.ctx;
    ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);   // 每帧重置基准变换：任何一处 save/rotate 泄漏只歪一帧，下帧自愈（不再整屏永久斜掉）
    try {
      if (this.scene === 'menu') MenuUI.drawMenu(ctx);
      else if (this.scene === 'market') MenuUI.drawMarket(ctx);
      else if (this.scene === 'diff') MenuUI.drawDiff(ctx);
      else if (this.scene === 'trial') MenuUI.drawTrial(ctx);
      else if (this.scene === 'draft') MenuUI.drawDraft(ctx);
      else if (this.scene === 'codex') MenuUI.drawCodex(ctx);
      else if (this.scene === 'settle') MenuUI.drawSettle(ctx);
      else if (this.scene === 'room') { this.room.update(dt); this.room.draw(ctx); }
    } catch (e) { window.__lastErr = e; }
  },
};

window.addEventListener('DOMContentLoaded', () => Main.init());


;
// ===== 引导：游戏入口监听 DOMContentLoaded（main.js 末行），这里补发 =====
window.dispatchEvent({ type: 'DOMContentLoaded' });
