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
      mobMult: CONFIG.ROGUE.MODES[mode].mobMult || 1,   // 妖物强度倍率（看广告0.8/氪佬0.5/网贷2/杠杆10）
      hp: CONFIG.ROGUE.MODES[mode].hearts, maxHpBonus: 0,   // 心数按难度分化；读狗20实心=血=赌桌唯一的钱（关末不回满）
      merit: CONFIG.ROGUE.MODES[mode].startMerit || 0, shenli: 0,   // 读狗欠债-99999进场（还不清）；底层规则：功德为负=透支=回血道具锁死；氪佬每帧钳制恒不为负
      origin: null,                              // 开局命格（天定抽取，不可选）
      origin2: null,                             // 连锁命格（天命垂青类）
      originRerolled: false,                     // 命格重玩：过20层一次机会
      wave: 1,                                   // 单图30波：当前波数（关=ceil(波/3)，第30波=终关妖王）
      talents: {},
      gongfa: [], items: [], seenEvents: [],     // 功法 / 道具(3格) / 已见事件
      equip: {},                                 // 装备五槽 {weapon,armor,accessory,mask,treasure}
      pendingJump: null,                         // 奇遇跳层目标（room 结算用）
      layer: 1, kills: 0, pendingPicks: 0,
      layerState: null, doors: [],
      ambushMerit: 0, _tidieLayer: 0,            // 禁忌·替死：本层已发动标记
      shield: 0,                                 // 金钟罩：和尚念咒叠盾（先吃盾再掉血）
      yaoqi: 0,                                  // 妖气：层末选「深入」+1，奖励倍率 +0.1/层（贪欲温度计）
      _pledgeLeft: CONFIG.ROGUE.PLEDGE_MAX,      // 押血抵半：每局限用次数
      _layerBet: 0,                              // 押层注：目标层号（该层结算 ×2）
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
  // 每波讨伐配额：平民基准每3波+1（波1-3=5 → 氪佬×1.5=8/卡奴5/读狗×0.6=3 … 波28-29=13），波与波之间肉眼可见地涨；
  // 数量再按各自难度系数（spawnMult）调整——氪佬怪多五成/读狗少而凶；祸福相依：事收益翻倍的代价是每波多杀一只
  waveQuota(wave) {
    const md = CONFIG.ROGUE.MODES[this.run && this.run.mode];
    const base = (4 + Math.ceil(wave / 3)) * ((md && md.spawnMult) || 1);
    const firstOfLayer = (wave - 1) % 3 === 0 && Origins.has(this.run, 'shunfeng') ? 2 : 0;   // 顺风局：每层第一波少杀2只
    return Math.max(1, Math.round(base) - firstOfLayer + (Origins.has(this.run, 'huofu') ? 1 : 0));
  },
  waveSpeedMult(wave) { return 1 + 0.02 * (wave - 1); },   // 波次提速：平民基准每波+2%（波30≈1.6倍），全难度同一条线（难度差走 mobMult 属性差）

  _enterLayer(layer) {
    const r = this.run;
    r.layer = layer;
    r.layerState = { remaining: this._layerCounts(layer), combatCleared: 0, eliteUsed: false };
    r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + Talents.layerShenli(r));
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
    r.doors = [];                                   // 每层第一房固定战斗房
  },

  // 清房后掷两扇门（v8：descriptor 门牌——类型明、线索半明、险级星；宝箱守宝/妖穴/奇遇内容掷门时拍死）
  rollDoors() {
    const ls = this.run.layerState;
    const C0 = CONFIG.layerCfg(this.run.layer);
    const avail = [];
    for (const t of ['combat', 'event', 'chest']) if (ls.remaining[t] > 0) avail.push(t);
    if (!avail.length)                               // 只剩层末：妖王层出妖王单门；普通层直接过层
      return C0.isBossLayer ? [this._doorSign('boss')] : [];
    for (let i = avail.length - 1; i > 0; i--) { const j = U.randInt(0, i); [avail[i], avail[j]] = [avail[j], avail[i]]; }
    const doors = avail.slice(0, 2);
    if (!doors.includes('combat') && avail.includes('combat')) doors[doors.length - 1] = 'combat';
    return doors.map(t => this._doorSign(t));
  },

  // 门牌 descriptor：只存纯 JSON（事件只带 id——saveMidrun 深拷会丢对象里的函数，进房按 id 回灌）
  _doorSign(type) {
    const r = this.run, R = CONFIG.ROGUE, CL = R.CLUES, C0 = CONFIG.layerCfg(r.layer);
    if (type === 'boss') return { type, label: '妖王', clue: '庄家在此', risk: 3 };
    if (type === 'combat') return { type, label: '讨伐', clue: `讨伐×${C0.killQuota}`, risk: C0.killQuota >= 8 ? 2 : 1 };
    if (type === 'chest') {
      const gchance = Math.min(R.GUARD.cap, R.GUARD.base + R.GUARD.per * (r.yaoqi || 0));
      if (Math.random() < R.LAIR_CHANCE) {           // 掷成妖穴：押血赌箱×2
        const cost = 1;                               // v9：妖穴押血=押 1 颗心（赢=双倍箱）
        return { type: 'lair', label: '妖穴', clue: `${CL.lair} · 押${cost}血`, risk: 3, stake: cost };
      }
      const guard = Origins.has(r, 'cangbao') || Math.random() < gchance;   // 藏宝鼠：口口宝箱必有守宝妖（牌面照写概率）
      return { type: 'chest', label: '宝箱', clue: `藏宝${R.CHEST.meritMin}~${R.CHEST.meritMax}` + (guard ? ` · 守宝${Math.round(gchance * 10)}成` : ''), risk: guard ? 2 : 1, guard };
    }
    if (type === 'event') {
      const ev = Events.random(r);
      const cat = ev.cat || (ev.guai ? 'guai' : 'luck');
      return { type: 'event', label: cat === 'guai' ? '妖谭' : '奇遇', clue: CL[cat] || CL.luck, risk: cat === 'risk' ? 2 : 1, evId: ev.id };
    }
    return { type, label: '战斗', clue: '', risk: 1 };
  },

  enterRoom(type, door) {
    const r = this.run, ls = r.layerState;
    ls.remaining[type === 'lair' ? 'chest' : type]--;    // 妖穴占用宝箱槽位（不新增层构成，防 NaN 卡层）
    if (type === 'combat') ls.combatCleared++;
    r.doors = [];
    const C = CONFIG.layerCfg(r.layer);

    if (type === 'combat') {
      // 讨伐配额房：cfg 带配额，首波先进场（序章首波只来1-2只），后续波由 room 按 spawnInt 补
      const mobs = this.spawnWave(r.layer, Math.min(C.waveStart || C.waveSize, C.waveSize, C.killQuota, C.spawnCap));
      // 新行为首秀保底：解锁层首间战斗房必出1只新妖（池子对了也可能连几房看不见）
      const b = C.behav;
      if (b && ls.combatCleared === 1) {
        const debut = b[0] === r.layer ? 'bomb' : b[1] === r.layer ? 'shielder' : b[2] === r.layer ? 'summoner' : null;
        if (debut && !mobs.some(m => m.variant === debut) && mobs.length)
          mobs[U.randInt(0, mobs.length - 1)] = { variant: debut, skin: this._skin(debut), debut: true };
      }
      return { type, layer: r.layer, quota: C.killQuota, mobs };
    }
    if (type === 'boss') {
      if (!C.isBossLayer) {                          // 普通层终点：无名守关妖
        const variant = U.pick(C.mobPool);
        return { type: 'boss', layer: r.layer, mobs: [{ variant, skin: this._skin(variant), elite: false, miniboss: true }] };
      }
      // 妖王层：5/10/…/95 按名册出妖王，100 为终极
      const idx = Math.min(CONFIG.ROGUE.BOSS_LIST.length, Math.max(1, Math.round(r.layer / CONFIG.ROGUE.BOSS_EVERY)));
      return { type: 'boss', layer: r.layer, mobs: [], boss: true, bossIdx: idx };
    }
    if (type === 'event') {
      // 事件掷门时已拍死（descriptor 带 ev.id）：进门按 id 回灌完整对象，刷新续档不重摇（磨牙声不会变药圃）
      const ev = door && door.evId ? Events.byId(door.evId) : Events.random(r);
      return { type: 'event', layer: r.layer, ev, evId: ev.id };
    }
    if (type === 'chest') return { type: 'chest', layer: r.layer, guard: !!(door && door.guard) };
    if (type === 'lair') {                           // 妖穴：门口先押血（签字的账），精英守箱，胜=箱×2
      const variant = U.pick(C.mobPool);
      const paid = this.stakeHp(r, (door && door.stake) || 0);
      return { type: 'lair', layer: r.layer, mobs: [{ variant, skin: this._skin(variant), elite: true, miniboss: true, lair: true }], paid };
    }
    return { type: 'combat', layer: r.layer, mobs: [{ variant: 'green', elite: false }] };
  },

  // 妖物随机皮肤（行为组池里抽；池缺失/素材未接则 undefined → 矢量兜底）
  _skin(variant) {
    const pool = CONFIG.ROGUE.MOB_SKINS[variant];
    return pool && pool.length ? U.pick(pool) : undefined;
  },

  // 生成一批妖物（波次刷怪共用）：变体按层池抽；精英由房间定额指派（防随机掉包感）
  spawnWave(layer, n) {
    const C = CONFIG.layerCfg(layer);
    const list = [];
    for (let i = 0; i < n; i++) {
      const variant = U.pick(C.mobPool);
      list.push({ variant, skin: this._skin(variant) });
    }
    return list;
  },

  // 精英房消消配置（应用天赋修饰）+ 英雄快照
  eliteSetup() {
    const r = this.run;
    // 三套手调关卡按难度总层数三等分映射（凡间1-10壹/11-20贰/21-30叁；直接 LEVELS[layer-1] 在 15+ 层越界必崩）
    const H = CONFIG.diffOf(r).layers;
    const base = CONFIG.BATTLE.LEVELS[Math.min(CONFIG.BATTLE.LEVELS.length - 1, Math.floor((r.layer - 1) * 3 / H))];
    const cfg = {
      ...base,
      slashes: Math.max(5, base.slashes - Talents.eliteSlashCut(r)),
      cascadeBonus: Talents.cascadeBonus(r),
      burnTurns: Talents.burnTurns(r),
      priestErrBonus: Talents.priestErrBonus(r),
      ultUses: base.ultUses + Talents.ultAddUses(r),
      eliteRoom: true,
    };
    const hero = { cls: r.cls, hp: r.hp, maxHp: Talents.maxHp(r), divine: r.shenli };
    return { cfg, hero };
  },

  // 精英房结算（由 battle 的 onEnd 回调驱动）：胜利奖励随层缩放，永远压过绕阵（否则理性玩家必绕）
  eliteEnd(result, hero) {
    const r = this.run, DL = CONFIG.diffOf(r);
    const teach = r.layer === (DL.curve.eliteTeach || -1);
    r.shenli = hero.divine;                          // 灵力消耗带回
    r.hp = Talents.maxHp(r);                         // 无论胜败回满
    if (result === 'win') {
      const firstTeach = teach && !r._teachDone;
      r.merit += CONFIG.ROGUE.ELITE_WIN.merit + r.layer * 6 +
        (firstTeach ? CONFIG.ROGUE.ELITE_TEACH.bonusMerit : 0);
      r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + CONFIG.ROGUE.ELITE_WIN.shenli +
        (firstTeach ? CONFIG.ROGUE.ELITE_TEACH.bonusShenli : 0));
      if (firstTeach) {                              // 教学首胜：赠一件装备（保底良品以上，首胜大奖不掉价）
        r._teachDone = true;
        let eq = Equip.roll(r.layer + 4), tries = 0;
        while (eq.tier < 1 && ++tries < 10) eq = Equip.roll(r.layer + 4);
        r._teachEquip = eq;
      }
    } else {
      r.merit = Math.max(0, r.merit - CONFIG.ROGUE.ELITE_LOSE_PENALTY);
    }
  },

  // ---- v8 赌桌出口（功德统一走收支口；押血是玩家签字的账，不走护盾/替死链） ----
  leverMult(r) { return r.mode === 'lever' ? (CONFIG.ROGUE.MODES.lever.rewardMult || 3) : 1; },
  gainMerit(r, n) { r.merit += Math.max(0, Math.round(n * this.leverMult(r))); },
  spendMerit(r, n) {
    n = Math.round(n);
    if (r.merit < n) return false;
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
  // 闸口：清完这几层想进下一层，先交买路钱（付不起可押血抵半，再不行只能收山=到头）；杠杆档闸费同倍放大
  gateFor(r) {
    const gi = CONFIG.ROGUE.TOLL_LAYERS.indexOf(r.layer);
    return gi >= 0 ? { index: gi, toll: Math.round(CONFIG.ROGUE.TOLL[gi] * this.leverMult(r)) } : null;
  },

  gainKill(reward = {}) {
    const r = this.run;
    r.kills++;
    this.gainXp(r.layer <= 2 ? Math.round(CONFIG.ROGUE.XP_PER_KILL / 2) : CONFIG.ROGUE.XP_PER_KILL);   // 序章升级减半：首房1-2次心法，不搞弹窗游行
    const gm = (1 + (Equip.stats(r).gainPct || 0) / 100) * Origins.gainMult(r)
      * (1 + 0.2 * Talents.count(r, 15))                          // 贪狼：击杀功德+20%/层
      * (Talents.count(r, 51) ? [1.05, 1.12, 1.22, 1.35, 1.5][Talents.gstage(r, 51)] : 1)   // 聚财（成长）
      * (1 - (Equip.stats(r).yaoGain || 0) / 100);                // 妖咒反噬：功德-%
    r.merit += Math.round((reward.merit ?? CONFIG.ROGUE.MERIT_PER_KILL) * gm);
    if (Origins.has(r, 'kongshou')) r.merit += 1;               // 空手：波间不掉补给，卖力气的钱
    let sl = (reward.shenli ?? CONFIG.ROGUE.SHENLI_PER_KILL);
    sl = Math.max(0, sl - (Equip.stats(r).yaoShenli || 0));    // 妖咒反噬：每杀灵力-
    if (Events.has(r, 'xueji')) sl *= 0.5;                    // 血祭：灵力获取减半（换击杀回血）
    if (Math.random() < 0.3 * Talents.count(r, 18)) sl += 1;   // 灵掠：30%概率+1灵力
    r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + sl);
    if (Talents.count(r, 21) > 0) r._slaughterT = performance.now();   // 杀阵计时起点
    if (r.branch1 === 'gui') r._guiSouls = (r._guiSouls || 0) + 1;     // 养鬼：击杀积魂
    if (Talents.vampHeal(r) > 0) r.hp = Math.min(Talents.maxHp(r), r.hp + Talents.vampHeal(r));
  },

  gainXp(n) {
    const r = this.run;
    r.xp += n;
    while (r.xp >= xpNeed(r.lv)) {
      r.xp -= xpNeed(r.lv);
      const before = Talents.maxHp(r);
      r.lv++;
      const gain = Talents.maxHp(r) - before;
      if (gain > 0) r.hp = Math.min(Talents.maxHp(r), r.hp + gain);   // 升级补上限差值：上限成长不稀释当前血条
      r.pendingPicks++;                              // 大额奶量仍留给命格/事件/吸血
    }
  },

  hurtPlayer(n) {
    const r = this.run;
    let dmg = Math.max(1, Math.round(n * Talents.damageCut(r)));
    if (Events.has(r, 'guixi')) dmg = Math.max(1, Math.round(dmg * 0.75));   // 龟息功
    if (Events.has(r, 'chiyang')) dmg += 2;                                  // 赤阳功反噬
    this._absorbed = 0;
    if (r.shield > 0 && dmg > 0) {                 // 金钟罩：先吃盾再掉血
      const ab = Math.min(r.shield, dmg);
      r.shield -= ab; dmg -= ab; this._absorbed = ab;
      if (dmg <= 0) return false;                  // 盾全挡：一滴不掉
    }
    r.hp = Math.max(0, r.hp - dmg);
    if (r.hp <= 0 && Origins.has(r, 'tidie') && r._tidieLayer !== r.layer) { // 禁忌·替死：每层一次免死
      r._tidieLayer = r.layer;
      r.hp = Math.max(1, Math.round(Talents.maxHp(r) * 0.3));
    }
    return r.hp <= 0;                                // true = 死亡
  },

  openChest(mult = 1) {
    const r = this.run, C = CONFIG.ROGUE.CHEST;
    if (Origins.has(r, 'cangbao')) mult *= 2;                 // 藏宝鼠：守宝妖看着的箱子永远是双份
    const merit = Math.round(U.randInt(C.meritMin, C.meritMax) * mult * (1 + 0.5 * Talents.count(r, 22)));   // 拾荒
    this.gainMerit(r, merit);
    r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + C.shenli);
    return { merit: Math.round(merit * this.leverMult(r)) };
  },

  // ---- 层与结算 ----
  // 普通层平定结算：回满 + 层末奖励（4×妖气倍率，押层注命中则×2）
  layerEnd() {
    const r = this.run;
    r.hp = Talents.maxHp(r);
    let mult = this.yaoMult(r);
    let bet = false;
    if (r._layerBet === r.layer) { mult *= 2; r._layerBet = 0; bet = true; }   // 上层末押的注，这层兑现
    const merit = Math.round(4 * mult);
    this.gainMerit(r, merit);
    const shenli = 2 + Math.floor((r.yaoqi || 0) / 5);
    r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + shenli);
    return { nextLayer: r.layer + 1, gate: this.gateFor(r), bet, msg: `第${r.layer}层平定！+${merit}功德 +${shenli}灵力` };
  },

  onBossCleared() {
    const r = this.run, C = CONFIG.layerCfg(r.layer);
    r.hp = Talents.maxHp(r);
    if (!C.isBossLayer) {                            // 防御分支：普通层终点小额奖励
      const merit = Math.round(4 * this.yaoMult(r));
      const shenli = 2;
      this.gainMerit(r, merit);
      r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + shenli);
      return { nextLayer: r.layer + 1, gate: this.gateFor(r), msg: `守关妖伏诛！+${merit}功德 +${shenli}灵力` };
    }
    let mult = this.yaoMult(r);
    let bet = false;
    if (r._layerBet === r.layer) { mult *= 2; r._layerBet = 0; bet = true; }
    const rew = {
      merit: Math.round(CONFIG.ROGUE.BOSS.reward.merit * mult),
      shenli: CONFIG.ROGUE.BOSS.reward.shenli + Math.floor((r.yaoqi || 0) / 5),
    };
    const DL = CONFIG.diffOf(r);
    if (r.layer >= DL.layers) {                      // 终极妖王 → 通关（终关固定压轴：堕天魔王，对得起头奖局）
      this.gainMerit(r, Math.round(rew.merit * (Origins.has(r, 'shoulu') ? 1.5 : 1)));   // 守路：撑到终关，妖王奖励+50%
      const fb = CONFIG.ROGUE.BOSS_LIST[CONFIG.ROGUE.BOSS_LIST.length - 1];
      Codex.unlock(fb.slot);
      Codex.unlock('win_final');
      return { win: true, bet, msg: `${fb.name}授首！+${rew.merit}功德` };
    }
    this.gainMerit(r, rew.merit);
    r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + rew.shenli);
    const boss = CONFIG.ROGUE.BOSS_LIST[Math.max(0, Math.round(r.layer / CONFIG.ROGUE.BOSS_EVERY) - 1)];
    const rec = boss && Codex.unlock(boss.slot);     // 遇到即录：图鉴死亡亦留痕
    return {
      nextLayer: r.layer + 1, gate: this.gateFor(r), bet,
      msg: `${boss ? boss.name : '妖王'}伏诛！+${rew.merit}功德 +${rew.shenli}灵力` +
           (rec ? `（图鉴已录「${boss.name}」）` : ''),
    };
  },

  // ---- v8 结算帽：入账 = 收山奖(按走到第几层) + min(净剩×0.4, 120)；死亡整式对半；通关加头奖；杠杆档全式×3 ----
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
      Save.addMerit(settle.paid);
      Save.recordLayer(win ? CONFIG.diffOf(r).layers : r.layer);
      if (exit === 'death') Save.data._lossStreak = (Save.data._lossStreak || 0) + 1;   // 跨局连败垂怜计数（收山/通关清零）
      else Save.data._lossStreak = 0;
      Save.flush();
    }
    return {
      win, exit, settle,
      layer: r.layer, wave: r.wave, lv: r.lv, kills: r.kills,
      equip: this.equipList(r),
      origin: r.origin ? Origins.byId(r.origin) : null,
      newCodex: Codex.drainNew(),                  // 本局新录图鉴（结算屏展示）
      talents: Object.entries(r.talents).map(([id, n]) => ({ t: Talents.byId(+id), n })),
      gongfa: (r.gongfa || []).map(id => Events.GONGFA[id].name),
      items: (r.items || []).map(id => Events.ITEMS[id].name),
    };
  },
};
