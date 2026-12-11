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
  window.__sim.start = function (mode, policy, opts) {
    opts = opts || {};
    Math.random = (function (s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })((window.__sim.seedBase || ${seed}) >>> 0);
    var S = { policy: policy, mode: mode, hits: [], segs: [], clicks: [], texts: {}, deaths: 0, casts: 0, stopReason: null, cur: null, seen: {}, unknown: [],
      lastProgress: 0, lastKills: 0, t0: window.__sim.now, contract: opts.contract, ask: opts.ask, b1: opts.b1, b2: opts.b2, seek: !!opts.seek };
    window.__sim.S = S;
    Rogue.run = null; Main.room = null; Main.scene = 'menu'; Main.settle = null; Main._modeCried = false; Main._screenSeen = undefined; window.__lastErr = null;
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
      if (S.seek && rm && r && Main.scene === 'room' && rm.state === 'fight' && !rm.modal) {
        // 找怪：离玩家 130 像素外的怪只在原地闲逛、不主动凑上来（进圈才咬），真人会自己走过去——朝最近的怪走（走游戏自己的点地走路通道 walkTo），贴到 85 像素内站定输出
        var best = null, bd = 1e9;
        for (var q = 0; q < rm.mobs.length; q++) { var m = rm.mobs[q]; if (m.hp <= 0) continue; var dd = Math.hypot(m.x - rm.px, m.y - rm.py); if (dd < bd) { bd = dd; best = m; } }
        if (best && bd > 85) rm.walkTo = { x: best.x, y: best.y }; else rm.walkTo = null;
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

const t1 = Date.now();
const statics = JSON.parse(ev('(function(){ return JSON.stringify(window.__sim.statics()); })()'));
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
for (const [mode, policy, opts, n, detail] of usePlans) {
  const tag = `${mode}:${policy}${opts.seek ? '+找怪' : '+站桩'}`;
  console.log(`\n==== ${tag}  （${n} 个随机种子）====`);
  out[tag] = [];
  for (let k = 0; k < n; k++) {
    const sd = seed + k;
    ev(`window.__sim.seedBase = ${sd};`);
    const S = run(mode, policy, opts);
    const segs = summarize(S);
    out[tag].push({ seed: sd, S, segs });
    console.log(`  [种子${sd}] ${oneLine(S, segs)}${S.unknown && S.unknown.length ? `  【没处理的弹窗: ${S.unknown.join(',')}】` : ''}`);
    if (S.err) console.log('    异常: ' + S.err);
    if (S.stuck) console.log('    卡住现场: ' + JSON.stringify(S.stuck));
    if (!detail || k > 0) continue;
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
}
console.log(`\n[计时] 离线量测总耗时 ${((Date.now() - t1) / 1000).toFixed(1)}s`);
if (!quick) {
  const { writeFileSync } = await import('fs');
  writeFileSync(join(ROOT, 'out', 'mode_sim_last.json'), JSON.stringify(out, null, 1));
  console.log('[out] 明细已写 out/mode_sim_last.json');
}
process.exit(0);
