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
