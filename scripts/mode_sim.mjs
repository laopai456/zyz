// ============================================================
// 三模式离线量测：node vm 里跑 wx/game.js（js/ 的单文件构建），散修/仙二代/邪修各打 30 波
// 量：每波讨伐数/用时/同屏密度/挨打来源与条数/妖物属性；顺带当 30 波 × 3 模式的异常扫描
// 玩家=站桩不走的假人（攻击全自动，怪自己贴上来）：
//   immortal=打不死（量节奏与挨手，能走完全程）  natural=真打（散修一碰即死、仙二代无限复活、邪修 20 条命自然耗尽）
// 用法：node scripts/mode_sim.mjs [seed=7] [quick]
// 前提：wx/game.js 是 js/ 的最新构建（落后了先 node scripts/build-wx.mjs）
// ============================================================
import { readFileSync } from 'fs';
import { join } from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const bundle = readFileSync(join(ROOT, 'wx', 'game.js'), 'utf8');
const seed = +(process.argv[2] || 7);
const quick = process.argv.includes('quick');

// ---- 计数器与假 2D 上下文（与 wx_smoke.mjs 同款） ----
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
    createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }),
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
await new Promise(r => setTimeout(r, 2500));       // 等 init + 素材异步加载

const ev = code => vm.runInContext(code, ctx, { timeout: 120000 });
const topLevel = [...new Set([...bundle.matchAll(/^(?:const|let|var|class|function)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]))];   // 各文件顶层声明的名字（脚本级 const/class 不挂在 window 上，得按名字取）

// ---- 停掉自带循环，改成手动泵帧（每帧 50ms=游戏 dt 上限） ----
ev('Main._armRaf = function () {};');
await new Promise(r => setTimeout(r, 200));
const framesAtStop = stats.frames;
await new Promise(r => setTimeout(r, 120));
if (stats.frames !== framesAtStop) { console.error('✗ 自带循环没停住'); process.exit(1); }

ev(`
(function () {
  var DT = 50;
  window.__sim = { now: Main._last, S: null };
  // 时钟钉死（2026-12-12）：游戏里一批计时直接读 performance.now()（破甲窗口/舍招加分窗/诅咒/免控窗/行囊连点锁/连杀免息/杀阵计时）。
  // 沙箱里它原是真实墙钟，而泵帧是快进的（现实 1 秒≈游戏 80 秒）：3 秒的窗口被拉成 4 分钟、350 毫秒的行囊锁拉成 30 秒，
  // 长短还看当次机器跑得多快——同一个种子跑两遍结果都不一样，逐局对比做不了。接到模拟时基上（真机墙钟≈游戏时基，这才是对的口径），同种子=同一局
  performance.now = function () { return window.__sim.now; };
  var P = RoomScene.prototype;
  // ---- 包装：挨手 / 死亡 / 技能 ----
  var oHurt = Rogue.hurtPlayer;
  Rogue.hurtPlayer = function (n) {
    var S = window.__sim.S;
    S.hits.push({ t: window.__sim.now, w: this.run.wave, n: n, hp: this.run.hp });
    if (S.policy === 'immortal') return false;
    return oHurt.call(this, n);
  };
  var oHP = P._hurtPlayer;
  P._hurtPlayer = function (atk, src, force) {
    var S = window.__sim.S, before = S.hits.length, k;
    if (src) k = src.boss ? '妖王' : src.behavior || (src.variant === 'purple' ? '水鱼精' : src.variant === 'infect' ? '被同化体' : ({ green: '绿妖', red: '红妖', gold: '金妖' }[src.variant] || ('怪:' + src.variant)));
    else if (force) k = (this.floats.length && /勾魂/.test(this.floats[this.floats.length - 1].text)) ? '勾魂站桩' : '尸沼';
    else k = '地形机关';
    if (src && (src.elite || src.buff)) k += (src.elite ? '(精英' : '(') + (src.buff ? '词缀:' + src.buff : '') + ')';
    var wasInv = this.invuln > 0;
    var res = oHP.call(this, atk, src, force);
    if (!wasInv && S.hits.length > before) { var h = S.hits[S.hits.length - 1]; h.k = k; h.force = force || 0; h.hold = this.holdT > 0 ? 1 : 0; }
    return res;
  };
  var oDeath = Main.onRunDeath;
  Main.onRunDeath = function () {
    var S = window.__sim.S; S.deaths++;
    if (S.policy === 'immortal') { Rogue.run.hp = Talents.maxHp(Rogue.run); Main.room.state = 'fight'; Main.room.invuln = 2; return; }
    return oDeath.call(Main);
  };
  var oCast = P._castSkill;
  P._castSkill = function () { window.__sim.S.casts++; return oCast.apply(this, arguments); };

  function click(ids) {
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i], b = null;
      if (id.charAt(0) === '~') { var pre = id.slice(1); b = UI.btns.find(function (x) { return x.en && String(x.id).indexOf(pre) === 0; }); }
      else b = UI.btns.find(function (x) { return x.en && x.id === id; });
      if (b) { Main.room.onClick(b.x + b.w / 2, b.y + b.h / 2); return b.id; }
    }
    return null;
  }
  window.__sim.click = click;
  function autoModal(rm) {
    var M = rm.modal; if (!M) return;
    var S = window.__sim.S, K = M.kind, id = null;
    if (K === 'tip') id = ['tipOk'];
    else if (K === 'debut') id = ['db_ok'];
    else if (K === 'talent') id = ['~talent'];
    else if (K === 'gift') id = ['gift_ok'];
    else if (K === 'awaken') id = ['awaken_ok'];   // 流派觉醒（心法体系批 2026-12-11）：单钮「继续」——假人自动点掉，别卡台
    else if (K === 'contract') id = [S.contract || 'ct_none'];
    else if (K === 'event') id = M.resultText ? ['ev_ok'] : ['~ev_ch', 'ev_leave'];
    else if (K === 'equip') id = [(Equip.score(M.item) > Equip.score((Rogue.run.equip || {})[M.item.slot])) ? 'eq_put' : 'eq_drop'];
    else if (K === 'chest') id = ['ch_ok'];
    else if (K === 'waveask') {   // 赌桌折叠适配（2026-12-11 批）：读狗总台赌品钮（搏一把/邀局/两清/下波翻倍/重抽）折叠态不上台——目标钮缺席且搏一把/下波翻倍也不在（=台确在折叠态，不是条件不满足的展开台）时点一下 wa_betfold 展开（每台只试一次防两态来回拨；钮画了但置灰不算缺席=不拨）
      var ask = S.ask || 'wa_go';
      var isBet = ask === 'heart_1' || ask === 'allin_go' || ask === 'wa_payoff' || ask === 'wa_bet' || ask === 'wa_redraw';
      if (M.gate && !M.gatePaid) id = ['wa_pay', 'wa_cash'];
      else if (isBet && Rogue.run.mode === 'lever' && M.full && !UI.btns.some(function (x) { return x.id === ask; })
        && !UI.btns.some(function (x) { return x.id === 'heart_1' || x.id === 'wa_bet'; }) && !M._foldTried) {
        M._foldTried = true; id = ['wa_betfold'];
      } else id = [ask];
    }
    else if (K === 'bossGate') id = ['bg_ok'];
    else if (K === 'branch1') id = [S.b1 || 'b1_fu'];
    else if (K === 'branch2') id = [S.b2 || 'b2_tianshi'];
    else if (K === 'layer') id = ['ly_go'];
    else if (K === 'redraw') id = ['~rd'];
    else if (K === 'bag') id = ['bagClose'];
    if (!id) { S.unknown = S.unknown || []; if (S.unknown.indexOf(K) < 0) S.unknown.push(K); return; }
    var done = click(id);
    if (done) S.clicks.push({ t: window.__sim.now, w: Rogue.run.wave, k: K, id: done, name: M.ev ? (M.ev.name || M.ev.id || '') : (K === 'talent' && M.picks[+String(done).slice(6)] ? M.picks[+String(done).slice(6)].name : ''), toll: M.gate ? M.gate.toll : undefined });
  }
  function segKey(rm, r) { return r.wave + '|' + (rm.cfg && rm.cfg.type) + '|' + (rm.bossWave ? 'B' : ''); }
  function frame(rm, r) {
    var S = window.__sim.S;
    if (rm && r) {
      var k = segKey(rm, r);
      if (!S.cur || S.cur.key !== k) {
        S.cur = { key: k, wave: r.wave, stage: r.layer, type: rm.cfg && rm.cfg.type, boss: !!rm.bossWave, t0: window.__sim.now, t1: window.__sim.now,
          quota: rm.quota, k0: r.kills, maxOn: 0, sumOn: 0, n: 0, hp0: r.hp, mh0: Talents.maxHp(r), samples: [] };
        S.segs.push(S.cur); S.lastProgress = window.__sim.now;
      }
      var c = S.cur;
      c.t1 = window.__sim.now;
      var hasBoss = false;                                    // 妖王本尊单独计时：出阵（场上头一回见到 boss）→ 倒地（场上没 boss 了）
      for (var bi = 0; bi < rm.mobs.length; bi++) if (rm.mobs[bi].boss) { hasBoss = true; if (!c.bossT0) { c.bossT0 = window.__sim.now; c.bossMax = rm.mobs[bi].maxHp; c.atkAtBoss = Talents.atk(r); c.lvAtBoss = r.lv; } break; }
      if (c.bossT0 && !c.bossT1 && !hasBoss) c.bossT1 = window.__sim.now; c.maxOn = Math.max(c.maxOn, rm.mobs.length); c.sumOn += rm.mobs.length; c.n++; c.kills = r.kills - c.k0; c.hp1 = r.hp; c.lv = r.lv;
      for (var i = 0; i < rm.mobs.length; i++) {
        var m = rm.mobs[i], sk = m.variant + '|' + (m.behavior || '') + '|' + (m.elite ? 1 : 0) + '|' + (m.buff || '') + '|' + (m.boss ? 1 : 0) + '|' + (m.skin || '');
        if (!S.seen[sk] && c.samples.length < 14) { S.seen[sk] = 1; c.samples.push({ v: m.variant, b: m.behavior || '', e: !!m.elite, bf: m.buff || '', boss: !!m.boss, hp: m.maxHp, spd: Math.round(m.speed), ai: +m.atkInt.toFixed(2), name: m.name || '' }); }
      }
      for (var j = 0; j < rm.floats.length; j++) { var tx = rm.floats[j].text; if (tx && !S.texts[tx]) S.texts[tx] = r.wave; }
      if (rm.banner && rm.banner.text && !S.texts['【横幅】' + rm.banner.text]) S.texts['【横幅】' + rm.banner.text] = r.wave;
      if (r.kills !== S.lastKills) { S.lastKills = r.kills; S.lastProgress = window.__sim.now; }
    }
  }
  function dump(rm, r) {
    return { wave: r && r.wave, layer: r && r.layer, state: rm && rm.state, modal: rm && rm.modal && rm.modal.kind, quota: rm && rm.quota, kills: rm && rm.roomKills,
      hp: r && r.hp, lv: r && r.lv, atk: r && Talents.atk(r), runKills: r && r.kills, idle: rm && rm.idle,
      mobs: rm ? rm.mobs.map(function (m) { return { v: m.variant, b: m.behavior || '', hp: m.hp, max: m.maxHp, boss: !!m.boss, d: Math.round(Math.hypot(m.x - rm.px, m.y - rm.py)), ag: !!m.aggroed }; }) : [],
      talents: r ? Object.keys(r.talents).map(function (id) { var t = Talents.byId(+id); return (t ? t.name : id) + 'x' + r.talents[id]; }).join('/') : '', hitstop: rm && rm.hitstop, grace: rm && rm._graceT,
      btns: UI.btns.map(function (b) { return b.id + (b.en ? '' : '(x)'); }).join(','),
      lastTexts: rm ? rm.floats.slice(-8).map(function (f) { return f.text; }) : [] };
  }
  window.__sim.dump = dump;
  // 台子开关 leak：每局开跑前拍一张全局状态快照，跟上一局开跑前的比，把跨局残留的项列出来（找「批量跑到后面，同一个种子跟单跑对不上」的根因；默认不开）
  window.__sim.leaks = null;
  window.__sim.snap = function () {
    var out = {}, seen = [window, Math, JSON];
    function walk(o, p, d) {
      if (!o || (typeof o !== 'object' && typeof o !== 'function') || seen.indexOf(o) >= 0) return;
      seen.push(o);
      var ks; try { ks = Object.getOwnPropertyNames(o); } catch (e) { return; }
      for (var i = 0; i < ks.length; i++) {
        var k = ks[i]; if (k === 'prototype' || k === 'constructor' || k === '__proto__' || k === '__sim' || k === 'GameGlobal' || k === 'window' || k === 'globalThis' || k === 'wx' || k === 'console' || k === 'top' || k === 'parent' || k === 'self') continue;
        var v; try { v = o[k]; } catch (e) { continue; }
        var q = p ? p + '.' + k : k, t = typeof v;
        if (t === 'number' || t === 'boolean' || v === null) out[q] = v;
        else if (t === 'string') out[q] = v.length > 48 ? v.slice(0, 48) + '…' : v;
        else if (d < 3) walk(v, q, d + 1);
      }
    }
    var names = ${JSON.stringify(topLevel)} || [];
    for (var n = 0; n < names.length; n++) { var g; try { g = (0, eval)(names[n]); } catch (e) { continue; } walk(g, names[n], 0); }
    var prev = window.__sim.snapPrev, diff = {};
    if (prev) { for (var a in out) if (!(a in prev)) diff[a] = '(新增)' + out[a]; else if (prev[a] !== out[a]) diff[a] = prev[a] + ' → ' + out[a]; for (var b in prev) if (!(b in out)) diff[b] = '(消失)'; }
    window.__sim.snapPrev = out;
    return diff;
  };
  window.__sim.start = function (mode, policy, opts) {
    opts = opts || {};
    if (window.__sim.leak) { var lk = window.__sim.snap(); window.__sim.leaks = window.__sim.leaks || []; window.__sim.leaks.push(lk); }
    Math.random = (function (s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })((window.__sim.seedBase || ${seed}) >>> 0);
    var S = { policy: policy, mode: mode, hits: [], segs: [], clicks: [], texts: {}, deaths: 0, casts: 0, stopReason: null, cur: null, seen: {}, unknown: [],
      lastProgress: 0, lastKills: 0, t0: window.__sim.now, contract: opts.contract, ask: opts.ask, b1: opts.b1, b2: opts.b2, seek: !!opts.seek };
    window.__sim.S = S;
    if (window.__sim.ov) { var mdOv = CONFIG.ROGUE.MODES[mode]; for (var ok in window.__sim.ov) mdOv[ok] = window.__sim.ov[ok]; }   // 台子开关 ov={...}：开跑前覆盖本模式的难度旋钮（不用改 config 重建就能扫参；默认没有=原样）
    Rogue.run = null; Main.room = null; Main.scene = 'menu'; Main.settle = null; Main._modeCried = false; Main._screenSeen = undefined; window.__lastErr = null;
    // 每局都当全新玩家（2026-12-12 修）：Save.fresh() 会把 localStorage 里的跨局永久账读回来（命格解锁档位+保底队列/教学已读/跨局功德/黑市货/斩妖录），
    // 原先只换 Save.data 不清账本——批量跑到第 2 局起全是「带着前面各局遗产的老玩家」且越滚越富：同一个种子跟单跑对不上，过关率被遗产带着偏高。开跑前全清
    try { localStorage.clear(); } catch (e) {}   // 整个清空、不列键名：账本现有七本（解锁/斩妖录/教学关/教学提示/跨局功德/黑市/携宝转世 zyz_carry），以后加账本也不漏
    Save.data = Save.fresh();
    Main._skipDraft = true;
    Main.launchRun('taoist', 'fanjian', mode, opts.ad);
    S.lastProgress = window.__sim.now; S.lastKills = 0;
    return Main.scene;
  };
  window.__sim.pump = function (frames) {
    var S = window.__sim.S;
    for (var i = 0; i < frames; i++) {
      window.__sim.now += DT;
      Main._loop(window.__sim.now);
      var rm = Main.room, r = Rogue.run;
      if (window.__sim.ramp && r) { var rp = window.__sim.ramp; for (var rk in rp) { var ra = rp[rk]; r[rk] = ra[Math.max(0, Math.min(r.layer - 1, ra.length - 1))]; } }   // 台子开关 ramp={键:[关1,关2,...]}：按当前关数改写 run 上的旋钮（怪是刷出来时取值的，等价于逐关曲线；末位一直沿用）
      if (window.__sim.stopLayer && r && r.layer > window.__sim.stopLayer && Main.scene === 'room' && rm) { S.stopReason = 'stopLayer'; break; }   // 台子开关 stopLayer=N：进了第 N+1 关就停（只量前几关时省时间）
      if (window.__sim.useIdle && rm && rm.state === 'fight' && !rm.idle) rm.idle = true;   // 台子开关 idle：用游戏里残留的托管逻辑打（找怪/保命走位/自动放技能/伤害七折）。注意：2026-12-04 起玩家界面上没有挂机入口，正式游戏里开不了它——这个开关只配当调试工具，跑出来的数不代表任何真实玩家，别拿它评估难度（2026-12-12 用户当场指出）
      if (S.seek && !window.__sim.useIdle && rm && r && Main.scene === 'room' && rm.state === 'fight' && !rm.modal) {
        // 找怪：离玩家 130 像素外的怪只在原地闲逛、不主动凑上来（进圈才咬），真人会自己走过去——朝最近的怪走（走游戏自己的点地走路通道 walkTo），贴到 85 像素内站定输出
        var best = null, bd = 1e9;
        for (var q = 0; q < rm.mobs.length; q++) { var m = rm.mobs[q]; if (m.hp <= 0) continue; var dd = Math.hypot(m.x - rm.px, m.y - rm.py); if (dd < bd) { bd = dd; best = m; } }
        if (best && bd > 85) rm.walkTo = { x: best.x, y: best.y }; else rm.walkTo = null;
        if (window.__sim.kite) {   // 台子开关 kite：会走位的玩家——有咬过自己的怪贴进 70 像素就朝它们重心的反方向后撤 120 像素（伤害全额、不放技能、不用闪身步；真人至少是这个水平）
          var nAg = 0, kx = 0, ky = 0, nd = 1e9;
          for (var q2 = 0; q2 < rm.mobs.length; q2++) { var m2 = rm.mobs[q2]; if (m2.hp <= 0 || !m2.aggroed) continue; var dd2 = Math.hypot(m2.x - rm.px, m2.y - rm.py); if (dd2 < 90) { nAg++; kx += m2.x; ky += m2.y; } nd = Math.min(nd, dd2); }
          if (nAg && nd < 70) { var vx = rm.px - kx / nAg, vy = rm.py - ky / nAg, vl = Math.hypot(vx, vy) || 1; rm.walkTo = rm.clampPoint(rm.px + vx / vl * 120, rm.py + vy / vl * 120); }
        }
      }
      if (S.policy === 'immortal' && r && rm && Main.scene === 'room' && rm.state !== 'dead') r.hp = Math.max(r.hp, Talents.maxHp(r));
      frame(rm, r);
      var err = window.__lastErr;
      if (err) { S.stopReason = 'exception'; S.err = String(err && err.stack || err); break; }
      if (Main.scene !== 'room' || !rm || !r) { S.stopReason = 'end:' + Main.scene + (Main.settle ? (Main.settle.win ? ':win' : Main.settle.cashout ? ':cashout' : Main.settle.retry ? ':death-retry' : ':death') : ''); break; }
      if (window.__sim.now - S.lastProgress > 240000) { S.stopReason = 'stuck'; S.stuck = dump(rm, r); break; }
      if (window.__sim.now - S.t0 > 3600000) { S.stopReason = 'timecap'; break; }
      autoModal(rm);
    }
    return S.stopReason;
  };
  // 静态数值：各模式 × 关头，真实走 _mobStats
  window.__sim.statics = function () {
    var out = {};
    ['normal', 'whale', 'lever'].forEach(function (mode) {
      Rogue.startRun('taoist', 'fanjian', mode);
      if (mode === 'normal') Rogue.run.mobMult *= 0.8;          // 新手礼包：妖物 0.8 倍
      var o = { quotas: [], caps: [], mobs: {} };
      for (var w = 1; w <= 30; w++) o.quotas.push(Rogue.waveQuota(w, Rogue.waveStage(w)));
      [1, 5, 10].forEach(function (L) {
        Rogue.run.wave = (L - 1) * 3 + 1;
        var rm = new RoomScene({ type: 'combat', layer: L, mobs: [] });
        var C = CONFIG.layerCfg(L), md = CONFIG.ROGUE.MODES[mode] || {};
        var capBase = C.spawnCap + Math.floor((Rogue.run.wave - 1) / 5) + (md.capAdd || 0), cap = capBase;
        if (L <= 2 && mode !== 'lever') cap = Math.min(capBase, 4);
        if (mode === 'normal') cap = L <= 3 ? Math.min(capBase, 5) : Math.max(cap, 8);
        var floorN = mode === 'normal' ? (L <= 3 ? Math.min(C.spawnCap, 5) : 8) : (md.fieldN || C.spawnCap);
        var row = { cap: cap, floorN: floorN, waveSize: C.waveSize, pool: C.mobPool.join(','), stats: {} };
        C.mobPool.forEach(function (v) {
          var s = rm._mobStats(v, L);
          row.stats[v] = { hp: s.maxHp, spd: Math.round(s.speed), atkInt: +s.atkInt.toFixed(2), ranged: s.ranged ? 1 : 0 };
        });
        o.mobs[L] = row;
        rm.mobs.length = 0;
      });
      o.hearts = Rogue.run.hp; o.atk = Talents.atk(Rogue.run); o.mobMult = Rogue.run.mobMult;
      out[mode] = o;
    });
    return out;
  };
})();
`);

// ---- 跑 ----
function run(mode, policy, opts) {
  const scene = ev(`window.__sim.start(${JSON.stringify(mode)}, ${JSON.stringify(policy)}, ${JSON.stringify(opts)})`);
  if (scene !== 'room') throw new Error('没进战斗房: ' + scene);
  let reason = null;
  while (!reason) reason = ev('window.__sim.pump(400)');       // 每回 20 秒游戏时间
  return JSON.parse(ev(`(function(){ var S = window.__sim.S; return JSON.stringify({ policy: S.policy, mode: S.mode, hits: S.hits, segs: S.segs, clicks: S.clicks, texts: S.texts, deaths: S.deaths, casts: S.casts, stopReason: S.stopReason, err: S.err, stuck: S.stuck, unknown: S.unknown, simT: window.__sim.now - S.t0 }); })()`));
}
const fmt1 = x => (Math.round(x * 10) / 10);
function summarize(S) {
  return S.segs.map(sg => {
    const hits = S.hits.filter(h => h.t >= sg.t0 && h.t <= sg.t1);
    const by = {};
    for (const h of hits) { const k = (h.k || '未知') + (h.hold ? '(石化中翻倍)' : ''); by[k] = by[k] || [0, 0, new Set()]; by[k][0]++; by[k][1] += h.n; by[k][2].add(h.n); }
    const hearts = hits.reduce((a, h) => a + h.n, 0), dur = (sg.t1 - sg.t0) / 1000;
    return { wave: sg.wave, stage: sg.stage, boss: !!sg.boss, type: sg.boss ? '终关妖王' : sg.type === 'boss' ? '关底妖王房' : '战斗', quota: sg.quota, kills: sg.kills, dur, avgOn: sg.n ? sg.sumOn / sg.n : 0, maxOn: sg.maxOn, hits: hits.length, hearts,
      byTxt: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v[0] + '次/' + v[1] + '条' + (v[2].size > 1 ? '(每击' + [...v[2]].sort() + ')' : '')])),
      hp0: sg.hp0, hp1: sg.hp1, mh0: sg.mh0, lv: sg.lv, secPerKill: sg.kills ? dur / sg.kills : null,
      bossDur: sg.bossT0 && sg.bossT1 ? fmt1((sg.bossT1 - sg.bossT0) / 1000) : null, bossMax: sg.bossMax || null, atkAtBoss: sg.atkAtBoss || null, lvAtBoss: sg.lvAtBoss || null };
  });
}
function oneLine(S, segs) {
  const last = segs[segs.length - 1] || {};
  const hearts = S.hits.reduce((a, h) => a + h.n, 0);
  return `${S.stopReason} | 最深 关${last.stage || '-'}波${last.wave || '-'} | 游戏时长 ${fmt1(S.simT / 1000)}s | 死亡${S.deaths} | 挨打${S.hits.length}次/${hearts}条 | 技能${S.casts}次`;
}

// ---- 台子开关（2026-12-12 邪修逐关曲线用；全部默认关闭=原行为不变）：ov={...} / ramp={键:[...]} / stopLayer=N / count=N / table / brief ----
const argJson = name => { const a = process.argv.find(x => x.startsWith(name + '=')); if (!a) return null; try { return JSON.parse(a.slice(name.length + 1)); } catch (e) { throw new Error(name + ' 不是合法 JSON: ' + e.message); } };
const OV = argJson('ov'), RAMP = argJson('ramp');
const STOP_LAYER = +(process.argv.find(a => a.startsWith('stopLayer=')) || '').slice(10) || 0;
const COUNT = +(process.argv.find(a => a.startsWith('count=')) || '').slice(6) || 0;
const TABLE = process.argv.includes('table'), BRIEF = process.argv.includes('brief');
if (process.argv.includes('idle')) ev(`window.__sim.useIdle = true;`);
if (process.argv.includes('idle')) console.log('[提醒] idle 开关跑的是玩家开不了的托管逻辑（2026-12-04 起无挂机入口）——结果只当调试用，不代表任何真实玩家');
if (process.argv.includes('kite')) ev(`window.__sim.kite = true;`);
const LEAK = process.argv.includes('leak');
if (LEAK) ev(`window.__sim.leak = true;`);
if (OV) ev(`window.__sim.ov = ${JSON.stringify(OV)};`);
if (RAMP) ev(`window.__sim.ramp = ${JSON.stringify(RAMP)};`);
if (STOP_LAYER) ev(`window.__sim.stopLayer = ${STOP_LAYER};`);

const t1 = Date.now();
const statics = JSON.parse(ev('(function(){ return JSON.stringify(window.__sim.statics()); })()'));
if (!BRIEF) {
console.log('\n==== 静态数值（真实走 waveQuota / _mobStats） ====');
for (const mode of ['normal', 'whale', 'lever']) {
  const o = statics[mode], pick = w => o.quotas[w - 1];
  console.log(`${mode}: 开局攻=${o.atk} 血倍=${o.mobMult} | 讨伐配额 波1/3/5/10/15/20/25/29 = ${[1, 3, 5, 10, 15, 20, 25, 29].map(pick).join('/')} | 30波合计=${o.quotas.reduce((a, b) => a + b, 0)}`);
  for (const L of [1, 5, 10]) {
    const m = o.mobs[L], g = m.stats.green, r0 = m.stats.red;
    console.log(`   关${L}: 同屏上限=${m.cap} 下限=${m.floorN} 每窝=${m.waveSize} | 绿妖 血${g.hp} 速${g.spd} 攻击间隔${g.atkInt} | 红妖 血${r0.hp} 速${r0.spd} | 特殊: ${Object.entries(m.stats).filter(([v]) => !['green', 'red', 'purple', 'gold'].includes(v)).map(([v, s]) => `${v}(血${s.hp}/速${s.spd}/隔${s.atkInt})`).join(' ')}`);
  }
}
console.log('逐波配额 散修|仙二代|邪修:');
for (let w = 1; w <= 30; w++) console.log(`  波${String(w).padStart(2)} 关${Math.ceil(w / 3)}: ${statics.normal.quotas[w - 1]} | ${statics.whale.quotas[w - 1]} | ${statics.lever.quotas[w - 1]}`);
}
if (OV || RAMP || STOP_LAYER) console.log(`[台子] ov=${JSON.stringify(OV)} ramp=${JSON.stringify(RAMP)} stopLayer=${STOP_LAYER || '-'}`);

// 方案：[模式, 策略, 选项, 种子数, 是否打逐波明细]
//   immortal=打不死的假人（量节奏与挨手）  natural=真打（散修一碰即死、仙二代无限复活、邪修 20 条命自然耗尽）
const plans = quick
  ? [['normal', 'immortal', { ad: true, seek: true }, 1, true]]
  : [
      ['normal', 'immortal', { ad: true, seek: true }, 2, true],
      ['whale', 'immortal', { seek: true }, 2, true],      // 仙二代打不死：量纯节奏（不被死亡重开搅乱）
      ['whale', 'natural', { seek: true }, 5, true],
      ['lever', 'immortal', { seek: true }, 2, true],
      ['normal', 'natural', { ad: true, seek: true }, 8, true],
      ['lever', 'natural', { seek: true }, 8, true],
      ['normal', 'natural', { ad: true }, 5, false],      // 纯站桩不找怪：散修一碰即死，量「站着多久挨第一下」
    ];
const only = (process.argv.find(a => a.startsWith('only=')) || '').slice(5);   // only=whale 只跑名字里带 whale 的方案
const usePlans = only ? plans.filter(p => (p[0] + ':' + p[1] + (p[2].seek ? '+找怪' : '+站桩')).includes(only)) : plans;
const out = {};
for (const [mode, policy, opts0, n0, detail0] of usePlans) {
  const n = COUNT || n0, detail = COUNT ? false : detail0;   // count=N：换种子数（换了就不打逐波明细，只出汇总）
  const opts = opts0;
  const tag = `${mode}:${policy}${opts.seek ? '+找怪' : '+站桩'}`;   // 标题按方案的假人写；idle/kite 开关另起标注（别让人把挂机局的数读成找怪站桩）
  console.log(`\n==== ${tag}  （${n} 个随机种子）====${process.argv.includes('idle') ? '  [挂机AI：游戏自带托管在打]' : ''}${process.argv.includes('kite') ? '  [走位：会后撤的玩家]' : ''}`);
  out[tag] = [];
  const layerAgg = {};                                   // table 用：逐关累加（到达种子数/战斗波数/挨打/掉命/同屏/妖王房）
  for (let k = 0; k < n; k++) {
    const sd = seed + k;
    ev(`window.__sim.seedBase = ${sd};`);
    const S = run(mode, policy, opts);
    const segs = summarize(S);
    out[tag].push({ seed: sd, S, segs });
    console.log(`  [种子${sd}] ${oneLine(S, segs)}${S.unknown && S.unknown.length ? `  【没处理的弹窗: ${S.unknown.join(',')}】` : ''}`);
    if (LEAK) { const lk = JSON.parse(ev('JSON.stringify(window.__sim.leaks.pop())')); for (const k of Object.keys(lk)) if (/^(__realCtx|__ctxProxy|UI\.btns|Sfx\.|MobLook\.|Pixel\.)/.test(k)) delete lk[k]; console.log('    开跑前残留(跟上一局开跑前比，已滤画面层；上一局留下的 Save.data/Rogue.run/Main.room 属正常，start 里会换新的): ' + (Object.keys(lk).length ? JSON.stringify(lk) : '无')); }
    if (S.err) console.log('    异常: ' + S.err);
    if (S.stuck) console.log('    卡住现场: ' + JSON.stringify(S.stuck));
    if (TABLE) {
      for (const sg of segs) {
        const a = layerAgg[sg.stage] || (layerAgg[sg.stage] = { reach: 0, waves: 0, hits: 0, hearts: 0, dur: 0, onSum: 0, onN: 0, maxOn: 0, bossHits: 0, bossN: 0, bossHearts: 0, lv: 0, lvN: 0 });
        if (sg.type === 'boss' || sg.boss) { a.bossHits += sg.hits; a.bossHearts += sg.hearts; a.bossN++; } else { a.waves++; a.hits += sg.hits; a.hearts += sg.hearts; a.dur += sg.dur; a.onSum += sg.avgOn; a.onN++; a.maxOn = Math.max(a.maxOn, sg.maxOn); a.lv += sg.lv; a.lvN++; }
      }
    }
  }
  if (TABLE) {
    for (const { segs } of out[tag]) { const hitL = new Set(); for (const sg of segs) { if (!hitL.has(sg.stage)) { hitL.add(sg.stage); layerAgg[sg.stage].reach++; } } }   // 到达=走到这一关的种子数（每个种子各数一次）
    console.log(`  ---- 逐关表（${policy}${process.argv.includes('idle') ? '·挂机AI' : '·找怪站桩'}，挨打/掉命按战斗波均值；到达=走到这一关的种子数）----`);
    console.log('  关  到达  波数  挨打/波  掉命/波  同屏均  峰值  秒/波  等级  妖王房挨打(间数)');
    for (const L of Object.keys(layerAgg).map(Number).sort((a, b) => a - b)) {
      const a = layerAgg[L], f = x => (Math.round(x * 10) / 10).toString();
      console.log(`  ${String(L).padStart(2)}  ${String(a.reach).padStart(3)}/${n}  ${String(a.waves).padStart(3)}   ${f(a.waves ? a.hits / a.waves : 0).padStart(6)}   ${f(a.waves ? a.hearts / a.waves : 0).padStart(6)}    ${f(a.onN ? a.onSum / a.onN : 0).padStart(5)}  ${String(a.maxOn).padStart(3)}  ${f(a.waves ? a.dur / a.waves : 0).padStart(5)}  ${f(a.lvN ? a.lv / a.lvN : 0).padStart(4)}   ${a.bossN ? f(a.bossHits / a.bossN) + '(' + a.bossN + ')' : '-'}`);
    }
  }
  if (!detail) continue;
  const { S, segs } = out[tag][0];                   // 逐波明细只打第一个种子（同原行为）
  for (const sg of segs)
    console.log(`    波${String(sg.wave).padStart(2)} 关${sg.stage} ${sg.type} 配额${sg.quota} 杀${sg.kills} 用时${fmt1(sg.dur)}s (${sg.secPerKill ? fmt1(sg.secPerKill) + 's/只' : '-'}) 同屏均${fmt1(sg.avgOn)} 峰${sg.maxOn} 挨${sg.hits}次/${sg.hearts}条 命${sg.hp0}→${sg.hp1}/${sg.mh0} Lv${sg.lv}${sg.boss || sg.type === 'boss' ? ` 〔妖王本尊${sg.bossDur}s·血${sg.bossMax}·傀儡攻${sg.atkAtBoss}·Lv${sg.lvAtBoss}〕` : ''} | ${Object.entries(sg.byTxt).map(([k, v]) => k + '=' + v).join(' ')}`);
  const clicks = {};
  for (const c of S.clicks) { clicks[c.k] = clicks[c.k] || {}; clicks[c.k][c.id] = (clicks[c.k][c.id] || 0) + 1; }
  console.log('    弹窗点击: ' + Object.entries(clicks).map(([k, v]) => k + '{' + Object.entries(v).map(([i, nn]) => i + '×' + nn).join(' ') + '}').join(' '));
  const evNames = [...new Set(S.clicks.filter(c => c.k === 'event').map(c => c.name).filter(Boolean))];
  if (evNames.length) console.log('    遇到的事件: ' + evNames.join(' / '));
  const tl = S.clicks.filter(c => c.k === 'talent').map(c => c.name);
  if (tl.length) console.log('    心法(都拿第一张): ' + tl.join(' → '));
  const tolls = S.clicks.filter(c => c.toll != null).map(c => '波' + c.w + ':' + c.toll);
  if (tolls.length) console.log('    闸口买路钱: ' + tolls.join(' '));
}
console.log(`\n[计时] 离线量测总耗时 ${((Date.now() - t1) / 1000).toFixed(1)}s`);
if (!quick) {
  const { writeFileSync } = await import('fs');
  writeFileSync(join(ROOT, 'out', 'mode_sim_last.json'), JSON.stringify(out, null, 1));
  console.log('[out] 明细已写 out/mode_sim_last.json');
}
process.exit(0);
