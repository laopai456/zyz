// ============================================================
// 入口：画布缩放、输入路由、场景切换（v5 肉鸽版）
// 场景：menu → class → draft → room ↔ battle → settle / enlighten / codex
// ============================================================
const Main = {
  canvas: null, ctx: null,
  keys: {},
  scene: 'menu',                 // menu | class | room | battle | enlighten | settle
  room: null, battle: null, battleCfg: null,
  settle: null,
  _pid: null, _pd: null, _pl: null, _swiped: false, _held: false,   // 手势：手指 / 起点 / 末点 / 滑动 / 长按已施法
  _last: 0, _lastFrameAt: 0,

  init() {
    Pixel.init();
    Assets.load();                            // assets/ 有 AI 素材则热替换，无则矢量兜底
    Save.load();
    Sfx.enabled = Save.data.sfx !== false;
    this.canvas = document.getElementById('game');
    this.canvas.width = CONFIG.LOGICAL_W;
    this.canvas.height = CONFIG.LOGICAL_H;
    this.ctx = this.canvas.getContext('2d');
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
      try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* 合成指针可忽略 */ }
      const { x, y } = pt(e);
      if (this.scene === 'battle') this.battle.onDown(x, y);
      else if (this.scene === 'room' && this.room) {
        if (this._pid != null) return;                      // 已有手指在屏：忽略多点触控
        this._pid = e.pointerId;
        this._pd = { x, y, t: performance.now() };
        this._pl = null;
        this._swiped = false;
        this._held = false;
        if (this.room.idle && !UI.hit(x, y)) this.room.idle = false;   // 点屏即接管（按钮除外，长按施法不哑火）
      }
    });
    this.canvas.addEventListener('pointermove', e => {
      const { x, y } = pt(e);
      if (this.scene === 'battle') this.battle.onMove(x, y);
      else if (this.scene === 'room' && this.room && this._pd && e.pointerId === this._pid) {
        if (Math.hypot(x - this._pd.x, y - this._pd.y) > 14) this._swiped = true;   // 位移超阈值算滑动
        this._pl = { x, y };
      }
    });
    this.canvas.addEventListener('pointerup', e => {
      const { x, y } = pt(e);
      if (this.scene === 'battle') this.battle.onUp(x, y);
      else if (this.scene === 'room' && this.room && this._pd && e.pointerId === this._pid) {
        if (this._swiped && this._pl) this.room.onSwipe(this._pl.x - this._pd.x, this._pl.y - this._pd.y);
        else if (!this._held) this.room.onTap(x, y);        // 长按已施法：松手不算点按
        this._pid = null; this._pd = null; this._pl = null; this._swiped = false; this._held = false;
      }
      else if (this.scene === 'menu') MenuUI.clickMenu(x, y);
      else if (this.scene === 'class') MenuUI.clickClass(x, y);
      else if (this.scene === 'diff') MenuUI.clickDiff(x, y);
      else if (this.scene === 'trial') MenuUI.clickTrial(x, y);
      else if (this.scene === 'draft') MenuUI.clickDraft(x, y);
      else if (this.scene === 'codex') MenuUI.clickCodex(x, y);
      else if (this.scene === 'enlighten') MenuUI.clickEnlighten(x, y);
      else if (this.scene === 'settle') MenuUI.clickSettle(x, y);
    });

    this._resize();
    window.addEventListener('resize', () => this._resize());
    // 刷新/关页兜底存档：战斗中途退出按「重打当前房」续玩（层末/转职弹窗不覆盖——快照仍是奖励发放前的房间）
    window.addEventListener('beforeunload', () => {
      if (this.scene !== 'room' || !this.room || !this.room.cfg || !Rogue.run) return;
      if (['layer', 'branch', 'dead'].includes(this.room.state)) return;
      this.saveMidrun(this.room.cfg);
    });
    // 调试钩子：?debug=layer=N[&diff=xiuluo] 直跳第 N 层并开启挂机（99 层挂机验收用）
    const dbg = new URLSearchParams(location.search).get('debug');
    if (dbg && dbg.startsWith('layer')) {
      const n = Math.max(1, +dbg.split('=')[1] || 5);
      const df = new URLSearchParams(location.search).get('diff');
      this._dbgDiff = df && CONFIG.DIFFS[df] ? df : undefined;   // 调试难度档（缺省凡间）
      this._skipDraft = true;                  // 调试直跳：不进命格抽卡（99 层挂机验收用）
      this.launchRun('swordsman', this._dbgDiff);
      this.startNextLayer(n);
      if (this.room) this.room.idle = true;
    }
    requestAnimationFrame(t => this._loop(t));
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

  // ---- Run 流转 ----
  launchRun(cls, diff) {
    Rogue.startRun(cls, diff);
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

  startRoom(type) {
    const cfg = Rogue.enterRoom(type);
    this.saveMidrun(cfg);                          // 房间开打前落盘（快照先于奖励，续玩重放恰好一次）
    const prev = this.room;
    this.room = new RoomScene(cfg);
    if (prev) this.room.idle = prev.idle;          // 挂机托管跨房延续（99层挂机不断档）
    this.scene = 'room';
  },

  onDoorEnter(type) {
    if (type === 'elite') this.startRoom('elite'); // 缚妖阵先进抉择弹窗（参阵/绕阵），参阵才入对弈
    else this.startRoom(type);
  },

  // ---- 局内存档：房间为粒度的 run 快照（刷新不丢局，重进重打当前房） ----
  saveMidrun(roomCfg) {
    const r = Rogue.run;
    if (!r || r.trial) return;                     // 试炼局不落盘
    Save.data.midrun = {
      cls: r.cls, diff: r.diff, layer: r.layer,
      run: JSON.parse(JSON.stringify(r)),          // 深拷贝定格：房内奖励不随 flush 渗进快照
      room: roomCfg ? JSON.parse(JSON.stringify(roomCfg)) : null,   // 房间配置也定格：精英标记等运行时改动不许渗进快照
                                                    // null = 房已清（开门中）；layerend 标记 = 层末弹窗待确认
      ts: Date.now(),
    };
    Save.flush();
  },

  resumeRun() {
    const m = Save.data.midrun;
    if (!m || !m.run) { Save.data.midrun = null; Save.flush(); return; }
    if (!CONFIG.DIFFS[m.run.diff]) m.run.diff = 'fanjian';   // 旧档/异常档兜底
    Rogue.run = m.run;
    this.room = m.room
      ? new RoomScene(m.room.type === 'layerend'
          ? { type: 'combat', layer: m.run.layer, doors: [] }   // 层末弹窗期退出：重开弹窗，奖励快照里没发过
          : m.room)
      : new RoomScene({ type: 'combat', layer: m.run.layer, doors: Rogue.rollDoors() });
    this.room.idle = false;                        // 续玩从手动开始，挂机由玩家再开
    this.scene = 'room';
  },

  startElite() {
    const { cfg, hero } = Rogue.eliteSetup();
    const r = Rogue.run, teach = r.layer === (CONFIG.diffOf(r).curve.eliteTeach || -1);
    const first = teach && !r._teachDone;
    const winMerit = CONFIG.ROGUE.ELITE_WIN.merit + r.layer * 6 + (first ? CONFIG.ROGUE.ELITE_TEACH.bonusMerit : 0);
    const winShenli = CONFIG.ROGUE.ELITE_WIN.shenli + (first ? CONFIG.ROGUE.ELITE_TEACH.bonusShenli : 0);
    cfg.rewardText = `+${winMerit}功德 +${winShenli}灵力${first ? ' · 首胜赠装备' : ''}`;
    this.battleCfg = cfg;
    this.battle = new BattleScene(cfg, hero, {
      onEnd: result => Rogue.eliteEnd(result, this.battle.hero),
      onExit: result => this._eliteExit(result),
    });
    this.scene = 'battle';
  },

  _eliteExit(result) {
    if (result === 'retry') {                 // 再战：HP 已回满，灵力已耗不退
      const r = Rogue.run;
      const hero = { cls: r.cls, hp: Talents.maxHp(r), maxHp: Talents.maxHp(r), divine: r.shenli };
      this.battle = new BattleScene(this.battleCfg, hero, {
        onEnd: result2 => Rogue.eliteEnd(result2, this.battle.hero),
        onExit: result2 => this._eliteExit(result2),
      });
      this.scene = 'battle';
      return;
    }
    // 离开（胜/负均可）：精英房已消耗，直接开门
    const prev = this.room;
    this.room = new RoomScene({ type: 'combat', layer: Rogue.run.layer, doors: Rogue.rollDoors() });
    if (Rogue.run._teachEquip) {                     // 教学首胜赠装：门已开好，弹窗只收装备
      this.room.modal = { kind: 'equip', item: Rogue.run._teachEquip, _keepDoors: true };
      Rogue.run._teachEquip = null;
    }
    if (prev) this.room.idle = prev.idle;
    this.scene = 'room';
  },

  startNextLayer(layer) {
    Rogue._enterLayer(layer);
    this.startRoom('combat');
  },

  // 奇遇跳层：直达目标层（落地2秒无敌缓冲，高处妖物依然致命）
  jumpToLayer(n) {
    const top = Rogue.run ? CONFIG.diffOf(Rogue.run).layers : CONFIG.ROGUE.LAYERS;
    n = U.clamp(Math.round(n), 1, top);
    this.startNextLayer(n);
    if (this.room) {
      this.room.invuln = 2;
      this.room.banner = { text: `妖风送客 · 抵达第 ${n} 层`, t: 2.5 };
    }
  },

  onRunDeath() {
    const r = Rogue.run;
    r._deaths = (r._deaths || 0) + 1;
    if (r._deaths === 1 && !r.trial) {               // 本局首死仁慈：不结算——保留续玩档，可原地重打本房
      this.settle = {
        death: true, retry: true, layer: r.layer, lv: r.lv, kills: r.kills, merit: 0,
        origin: null, newCodex: [], talents: [], gongfa: [], items: [],
      };
      this.scene = 'settle';
      return;
    }
    const res = Rogue.finishRun();
    this.settle = { ...res, death: true };
    this.scene = 'settle';
  },

  // 首败重打：恢复到本房开打前（midrun 快照），HP 回满
  retryRoom() {
    if (!Save.data.midrun) return this.abandonRun();
    this.resumeRun();
    Rogue.run.hp = Talents.maxHp(Rogue.run);        // 重打按文案回满（一般只触发首房，快照本就是满血；这里兜住扩用）
  },

  // 首败放弃：正常结算（功德入账、续玩档作废）回山门
  abandonRun() {
    const res = Rogue.finishRun();
    this.settle = { ...res, death: true };
    this.scene = 'menu';
  },

  onRunWin() {
    const res = Rogue.finishRun();
    this.settle = { ...res, win: true };
    this.scene = 'settle';
  },

  // ---- 主循环 ----
  _loop(t) {
    this._lastFrameAt = performance.now();
    requestAnimationFrame(tt => this._loop(tt));   // 先排下一帧：单帧异常不会杀死循环
    const dt = U.clamp((t - this._last) / 1000, 0, 0.05);
    this._last = t;
    FX.update(dt);
    const ctx = this.ctx;
    try {
      if (this.scene === 'menu') MenuUI.drawMenu(ctx);
      else if (this.scene === 'class') MenuUI.drawClass(ctx);
      else if (this.scene === 'diff') MenuUI.drawDiff(ctx);
      else if (this.scene === 'trial') MenuUI.drawTrial(ctx);
      else if (this.scene === 'draft') MenuUI.drawDraft(ctx);
      else if (this.scene === 'codex') MenuUI.drawCodex(ctx);
      else if (this.scene === 'enlighten') MenuUI.drawEnlighten(ctx);
      else if (this.scene === 'settle') MenuUI.drawSettle(ctx);
      else if (this.scene === 'room') { this.room.update(dt); this.room.draw(ctx); }
      else { this.battle.update(dt); this.battle.draw(ctx); }
    } catch (e) { window.__lastErr = e; }
  },
};

window.addEventListener('DOMContentLoaded', () => Main.init());
