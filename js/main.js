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
      this._kick();                                   // 主循环停摆时（窗口被遮挡 rAF 停发/后台定时器节流）先补一帧：点按要读新按钮表
      try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* 合成指针可忽略 */ }
      const { x, y } = pt(e);
      if (this.scene === 'battle') this.battle.onDown(x, y);
      else if (this.scene === 'room' && this.room) {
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
        if (!this.room.modal && (bid === 'bagBtn' || bid === 'idleBtn' || bid === 'ultBtn')) {
          this.room.onClick(x, y);
          this._held = true;                    // 松手不再当点按：防开→合二连
          return;
        }
        // 点屏接管移到 onTap/onSwipe/onHold 判定：点门/开包不再误关挂机，长按施技照常接管
      }
      else if (this.scene === 'menu') MenuUI._press = UI.hit(x, y);   // 按下态反馈：符箓主钮缩 0.97
    });
    // 手势状态兜底清理：pointercancel/离开画布时手势必须作废（真机系统手势/切后台会吞 pointerup）
    const clearGesture = () => { this._pid = null; this._pd = null; this._pl = null; this._swiped = false; this._held = false; MenuUI._press = null; };
    this.canvas.addEventListener('pointercancel', clearGesture);
    this.canvas.addEventListener('pointerleave', e => { if (this._pid === e.pointerId) clearGesture(); MenuUI._mx = MenuUI._my = null; });
    this.canvas.addEventListener('pointermove', e => {
      const { x, y } = pt(e);
      if (this.scene === 'battle') this.battle.onMove(x, y);
      else if (this.scene === 'menu') { MenuUI._mx = x; MenuUI._my = y; }   // 悬浮跟踪：符箓主钮发光放大
      else if (this.scene === 'room' && this.room && this._pd && e.pointerId === this._pid) {
        const dd = Math.hypot(x - this._pd.x, y - this._pd.y);
        if (!this._swiped && dd > 70 && performance.now() - this._pd.t < 350) {   // 快滑=翻滚冲刺：350ms 内拉出 70px
          this._swiped = true;
          this.room.onSwipe(x - this._pd.x, y - this._pd.y);
        } else if (dd > 14) this._swiped = true;   // 慢拖=移动（不算点按）
        this._pl = { x, y };
        if (!this.room.modal && this.room.state === 'fight' && !this.room.idle && dd > 14)
          this.room.walkTo = this.room.clampPoint(x, y);   // 拖动摇杆：持续走向手指（攻击全自动，走位就是全部操作）
      }
    });
    this.canvas.addEventListener('pointerup', e => {
      const { x, y } = pt(e);
      const roomGesture = this.scene === 'room' && this.room && this._pd && e.pointerId === this._pid;
      if (this.scene === 'battle') this.battle.onUp(x, y);
      else if (roomGesture) {
        if (!this._held) {                                  // 翻滚已在滑动中触发：松手只补点按
          if (!this._swiped) this.room.onTap(x, y);
        }
        this._pid = null; this._pd = null; this._pl = null; this._swiped = false; this._held = false;
      }
      else if (this.scene === 'menu') { MenuUI._press = null; MenuUI.clickMenu(x, y); }
      else if (this.scene === 'class') MenuUI.clickClass(x, y);
      else if (this.scene === 'diff') MenuUI.clickDiff(x, y);
      else if (this.scene === 'trial') MenuUI.clickTrial(x, y);
      else if (this.scene === 'draft') MenuUI.clickDraft(x, y);
      else if (this.scene === 'codex') MenuUI.clickCodex(x, y);
      else if (this.scene === 'enlighten') MenuUI.clickEnlighten(x, y);
      else if (this.scene === 'settle') MenuUI.clickSettle(x, y);
      // 只有真被指针管道消费的 up 才盖 _lastPtrUp：手势校验没过的 up（丢手势/换 id）不能压住 click 兜底，
      // 否则两条管道全哑（试玩「单点必死、乱点偶尔过」的另一条腿）
      if (this.scene !== 'room' || roomGesture) {
        this._lastPtrUp = performance.now();
        this._kick();                                 // 补一帧：点按结果立刻上屏（主循环停摆时屏幕不再钉死在旧帧）
      }
    });
    // click 兜底管道：部分合成环境/个别 WebView 只发 click 不发配对指针事件（或 pointerId 对不上），
    // room 分支会因 _pd/pointerId 校验被吞。600ms 内出现过真指针抬起的不重复处理。
    this.canvas.addEventListener('click', e => {
      const { x, y } = pt(e);
      this._kick();                                   // 纯 click 环境（无配对指针事件）同样先补一帧再命中
      if (performance.now() - (this._lastPtrUp || 0) < 600) return;
      if (this.scene === 'room' && this.room) { this.room.onTap(x, y); return; }
      if (this.scene === 'menu') MenuUI.clickMenu(x, y);
      else if (this.scene === 'class') MenuUI.clickClass(x, y);
      else if (this.scene === 'diff') MenuUI.clickDiff(x, y);
      else if (this.scene === 'trial') MenuUI.clickTrial(x, y);
      else if (this.scene === 'draft') MenuUI.clickDraft(x, y);
      else if (this.scene === 'settle') MenuUI.clickSettle(x, y);
    });

    this._resize();
    window.addEventListener('resize', () => this._resize());
    // 「继续上局」已退役（2026-11-25 用户定：每把都是新的，跨局只认收手宝物）——刷新/关页兜底存档随之撤销；
    // midrun 仅存内存，服务局内「首死重打」（死亡屏按钮），局终了/新开局作废
    // 调试钩子：?debug=layer=N[&diff=xiuluo] 直跳第 N 层并开启挂机（99 层挂机验收用）
    const dbg = new URLSearchParams(location.search).get('debug');
    if (dbg && dbg.startsWith('layer')) {
      const n = Math.max(1, +dbg.split('=')[1] || 5);
      const df = new URLSearchParams(location.search).get('diff');
      this._dbgDiff = df && CONFIG.DIFFS[df] ? df : undefined;   // 调试难度档（缺省凡间）
      this._skipDraft = true;                  // 调试直跳：不进命格抽卡（99 层挂机验收用）
      this.launchRun('taoist', this._dbgDiff);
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

  // 输入驱动补帧：窗口被遮挡时 Chrome 停发 rAF（可见态遮挡检测）、后台标签页把定时器节流到 1s~1次/分钟，
  // 主循环停摆期间画布与 UI.btns 钉在旧帧，而指针事件照常送达——点按读旧按钮表+结果不上屏＝「弹窗按钮点不动」。
  // 手势前后各补一帧（循环正常时 _lastFrameAt 新鲜，这里直接跳过，零开销）：读新按钮表 + 结果立刻画出来。
  _kick() {
    if (performance.now() - this._lastFrameAt > 200) this._loop(performance.now());
  },

  // ---- Run 流转 ----
  launchRun(cls, diff, mode, ad) {
    Rogue.startRun(cls, diff, mode);
    const r = Rogue.run;
    if (ad) {                                      // 新手礼包直发（2026-11-25 用户令：广告系统未实装不演戏）：功德+丹符+妖物0.8倍+随机装备一件
      r.mobMult = (r.mobMult || 1) * 0.8;
      r.adGift = true;
      Rogue.gainMerit(r, CONFIG.ROGUE.AD_GIFT.merit);
      r.items.push('huichun', 'hufu');
      const gift = Equip.roll(3);                  // 随机装备宝物一件，开局直接上身
      if (!r.equip[gift.slot]) r.equip[gift.slot] = gift;
      else r.items.push('huichun');                // 槽位竟被占（命格礼物路径）：折一颗回春丹
      r._adGiftItem = gift.name;
    }
    if (mode === 'whale') {                        // 氪佬：开局三连抽（随机槽位不重复，自动装备）
      const slots = new Set();
      for (let i = 0; i < 3; i++) {
        let eq, tries = 0;
        do { eq = Equip.roll(12); } while (slots.has(eq.slot) && ++tries < 40);
        slots.add(eq.slot);
        Equip.putOn(r, eq);
      }
    }
    if (mode === 'loan') {                         // 卡奴：开局一件低端宝物（凡品/良品，自动装备）
      let eq, tries = 0;
      do { eq = Equip.roll(1); } while (eq.tier > 1 && ++tries < 30);
      Equip.putOn(r, eq);
    }
    if (mode === 'lever') {                        // 读狗：开局一件高级宝物（上品起步，自动装备，进房报到）+ 行囊塞一颗洗髓丹（透支局用时折功德，想搏一条心的留着看）
      r._leverGift = true;
      let eq, tries = 0;
      do { eq = Equip.roll(12); } while (eq.tier < 3 && ++tries < 30);
      Equip.putOn(r, eq);
      r._leverGiftItem = eq;                       // 特写台用：进房时上台面亮相
      Events.add(r, 'xisuidan');
    }    if (Save.data._carry || localStorage.getItem('zyz_carry')) {   // 上局收手挑的宝：本局开局自动上身（只保留一次，用完即清）
      let carry = Save.data._carry;
      if (!carry) { try { carry = JSON.parse(localStorage.getItem('zyz_carry') || 'null'); } catch (e) { carry = null; } }
      if (carry && carry.slot) {
        Equip.putOn(r, carry);
        Save.data._carry = null;
        localStorage.removeItem('zyz_carry');
        r._carried = true;
      }
    }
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

  startRoom(type, door) {
    const cfg = Rogue.enterRoom(type, door);
    this.saveMidrun(cfg);                          // 房间开打前落盘（快照先于奖励，续玩重放恰好一次）
    const prev = this.room;
    this.room = new RoomScene(cfg);
    if (prev) this.room.idle = prev.idle;          // 挂机托管跨房延续
    this.scene = 'room';
    if (cfg.layer === 1 && !this._modeCried) {     // 模式开局宣言（首房喊一遍，规则先亮牌）
      this._modeCried = true;
      const cry = {
        whale: '氪是一种智慧 · 无限复活已到账',
        loan: '贷款武圣 · 升舱的钱我来出，功德先花命来还',
        lever: '给我一个杠杆，我能撬动妖王',
      }[Rogue.run.mode];
      if (cry) this.room.banner = { text: cry, t: 2.5 };
      else if (Rogue.run.adGift) this.room.banner = { text: `新手礼包已到账 · ${Rogue.run._adGiftItem || '装备'}已上身 · 妖物0.8倍`, t: 3 };
    }
  },

  onDoorEnter(d) {
    const type = typeof d === 'string' ? d : d.type;             // 门牌 descriptor（旧调用传字符串也兼容）
    this.startRoom(type, typeof d === 'object' ? d : null);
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
    if (!CONFIG.DIFFS[m.run.diff]) m.run.diff = 'fanjian';   // 旧档/异常档兜底
    const r0 = m.run;
    if (r0.yaoqi == null) r0.yaoqi = 0;                      // v8 字段兜底（防手改档缺字段）
    if (r0._pledgeLeft == null) r0._pledgeLeft = CONFIG.ROGUE.PLEDGE_MAX;
    if (r0._waveBet == null) r0._waveBet = 0;                // v9 押波注字段守卫（防手改档缺字段）
    Rogue.run = m.run;
    this.room = m.room
      ? m.room.type === 'layerend'
        ? new RoomScene({ type: 'combat', layer: m.run.layer, doors: [] })   // 层末弹窗期退出：重开弹窗，奖励快照里没发过
        : m.room.type === 'doors'
          ? new RoomScene({ type: 'combat', layer: m.run.layer, doors: m.room.doors })   // 开门态退出：门按快照原样重建（刷新不重掷——门牌永远不失信）
          : new RoomScene(m.room)
      : new RoomScene({ type: 'combat', layer: m.run.layer, doors: Rogue.rollDoors() });
    this.room.idle = !!(m.idle);                   // 断线前的挂机状态原样恢复（断线回连不重置节奏）
    this.scene = 'room';
  },

  // 收手：层末主动结算离场——「见好就收」的体面出口，也是「付不起=到头」的终点站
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
    Rogue._enterLayer(layer);
    {   // 平民过了第一关：怂恿重开读狗（用户令）——福利都是真的：origins两红一金起手+开局上品宝物自动装备
      const r = Rogue.run;
      if (r.mode === 'normal' && !r._recruitShown && layer >= 2) {
        r._recruitShown = true;
        r._recruitTips = ['老实修仙，很枯燥吧？ · 想搏一把？重开选读狗', '读狗：风浪越大鱼越贵 · 开局送高级天赋（两红一金） · 开局送上品宝物一件'];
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
      this.room.banner = { text: '会赢的（押注局）', t: 2.5 };   // 押波注命中横幅（跨关进房；同关推波由 room._waveNext 喊）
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
    if (r.mode === 'whale' && !r.trial) {          // 氪佬特权：无限复活（层数心法照常攒，就是死不了）
      r._whaleRevives = (r._whaleRevives || 0) + 1;
      this.retryRoom();
      if (this.room) {
        this.room.invuln = 2;
        const lines = ['氪是一种智慧', '氪佬的世界没有失败', '赢了会所嫩模，输了会所嫩模', '又复活了？这就是钞能力'];
        this.room.banner = { text: `复活第${r._whaleRevives}次 · ${lines[Math.min(r._whaleRevives - 1, lines.length - 1)]}`, t: 2.5 };
      }
      return;
    }
    r._deaths = (r._deaths || 0) + 1;
    if (r._deaths === 1 && !r.trial) {               // 本局首死仁慈：不结算——保留续玩档，可原地重打本房
      this.settle = {
        death: true, retry: true, layer: r.layer, wave: r.wave, lv: r.lv, kills: r.kills, merit: 0,
        equip: Rogue.equipList(r),
        origin: null, newCodex: [], gongfa: [], items: [],
        talents: Object.entries(r.talents).map(([id, n]) => ({ t: Talents.byId(+id), n })),   // 首败屏也如实列心法（盲测赵姐：明明挑了却写「无」，账本睁眼瞎）
      };
      this.scene = 'settle';
      return;
    }
    const res = Rogue.finishRun('death');
    this.settle = { ...res, death: true };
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
    this.settle = { ...res, death: true };
    this.scene = 'menu';
  },

  onRunWin() {
    const res = Rogue.finishRun('win');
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
