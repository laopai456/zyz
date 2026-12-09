// ============================================================
// 微信小游戏垫片（平台唯一入口代码）
// 把浏览器环境映射到 wx.*：DOM/Image/Audio/fetch/localStorage/
// Pointer 事件/满屏适配。由 scripts/build-wx.mjs 拼接在 game.js
// 最前，后续 18 个游戏文件在同一文件作用域内运行，浏览器语义不变。
// 设计约束：游戏源码 js/ 零改动（浏览器版继续服务本地测试）。
//
// 满屏适配原理：小游戏主画布永远满屏，缓冲区直接拉伸会变形。
// 这里把真实缓冲设为屏幕像素，拦截 ctx.setTransform（游戏每帧
// 在 main.js 重置基准变换，拦截点唯一）乘上信箱式适配矩阵；
// getBoundingClientRect 返回有效区矩形，游戏的坐标换算原样成立。
// ============================================================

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
// 但游戏代码硬路径是 .webp（assets.js:81-98）——这里就地改读包内同名 .png
function __aliasSrc(v) {
  let p = String(v).split('?')[0];
  if (/\.webp$/i.test(p)) p = p.replace(/\.webp$/i, '.png');
  return p;
}

function Image() {
  const img = wx.createImage();
  // 找到底层 src 属性（访问器或可写值属性都接），包一层剥查询串+别名。
  // 真机的原生 Image 未必给可扒的存取器——只认 desc.set 的旧写法在真机上静默失效，
  // 图片全按「路径?时间戳」找不到（2026-12-07 真机首预览「显示不对」根因之一；构建期已把
  // bundle 里的 ？v= 与 .webp 一并清掉，这里属兜底，管住运行时拼出来的其它路径）。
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
