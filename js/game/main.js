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
