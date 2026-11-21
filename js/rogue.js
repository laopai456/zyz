// ============================================================
// 肉鸽 Run 状态机：层/房间流转、门选择、精英房配置、事件、结算
// ============================================================
const Rogue = {
  run: null,

  startRun(cls, diff) {
    this.run = {
      cls, lv: 1, xp: 0,
      diff: diff || 'fanjian',                   // 难度档（凡间30/修罗60/地狱100，菜单选难度入口传入）
      hp: heroMaxHp(1), maxHpBonus: 0,
      merit: 0, shenli: 0,
      origin: null,                              // 开局命格（天定抽取，不可选）
      originRerolled: false,                     // 命格重玩：过20层一次机会
      talents: {},
      gongfa: [], items: [], seenEvents: [],     // 功法 / 道具(3格) / 已见事件
      equip: {},                                 // 装备五槽 {weapon,armor,accessory,mask,treasure}
      pendingJump: null,                         // 奇遇跳层目标（room 结算用）
      layer: 1, kills: 0, pendingPicks: 0,
      layerState: null, doors: [],
      ambushMerit: 0, _tidieLayer: 0,            // 禁忌·替死：本层已发动标记
      shield: 0,                                 // 金钟罩：和尚念咒叠盾（先吃盾再掉血）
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

  _enterLayer(layer) {
    const r = this.run;
    r.layer = layer;
    r.layerState = { remaining: this._layerCounts(layer), combatCleared: 0, eliteUsed: false };
    r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + Talents.layerShenli(r));
    Origins.onLayerStart(r);                        // 不堕轮回：进新层回血
    r.doors = [];                                   // 每层第一房固定战斗房
  },

  // 清房后掷两扇门（BOSS 为层终点单门；教学层缚妖阵强制唯一门；缚妖阵 15 层起回池）
  rollDoors() {
    const ls = this.run.layerState;
    const C0 = CONFIG.layerCfg(this.run.layer);
    if (ls.remaining.elite > 0 && this.run.layer === C0.eliteTeach)
      return ['elite'];                              // 教学缚妖阵：必出，不许被随机藏掉
    const avail = [];
    for (const t of ['combat', 'event', 'chest']) if (ls.remaining[t] > 0) avail.push(t);
    if (ls.remaining.elite > 0) avail.push('elite');
    if (!avail.length)                               // 只剩层末：妖王层出妖王单门；普通层直接过层（无守关妖房）
      return CONFIG.layerCfg(this.run.layer).isBossLayer ? ['boss'] : [];
    for (let i = avail.length - 1; i > 0; i--) { const j = U.randInt(0, i); [avail[i], avail[j]] = [avail[j], avail[i]]; }
    const doors = avail.slice(0, 2);
    if (!doors.includes('combat') && avail.includes('combat')) doors[doors.length - 1] = 'combat';
    return doors;
  },

  enterRoom(type) {
    const r = this.run, ls = r.layerState;
    ls.remaining[type]--;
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
      return { type: 'event', layer: r.layer };
    }
    if (type === 'chest') return { type: 'chest', layer: r.layer };
    if (type === 'elite') return { type: 'elite', layer: r.layer };   // 缚妖阵占位房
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

  gainKill(reward = {}) {
    const r = this.run;
    r.kills++;
    this.gainXp(r.layer <= 2 ? Math.round(CONFIG.ROGUE.XP_PER_KILL / 2) : CONFIG.ROGUE.XP_PER_KILL);   // 序章升级减半：首房1-2次心法，不搞弹窗游行
    const gm = (1 + (Equip.stats(r).gainPct || 0) / 100) * Origins.gainMult(r)
      * (1 + 0.2 * Talents.count(r, 15))                          // 贪狼：击杀功德+20%/层
      * (1 - (Equip.stats(r).yaoGain || 0) / 100);                // 妖铸反噬：功德-%
    r.merit += Math.round((reward.merit ?? CONFIG.ROGUE.MERIT_PER_KILL) * gm);
    let sl = (reward.shenli ?? CONFIG.ROGUE.SHENLI_PER_KILL);
    sl = Math.max(0, sl - (Equip.stats(r).yaoShenli || 0));    // 妖铸反噬：每杀灵力-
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

  openChest() {
    const r = this.run, C = CONFIG.ROGUE.CHEST;
    const merit = Math.round(U.randInt(C.meritMin, C.meritMax) * (1 + 0.5 * Talents.count(r, 22)));   // 拾荒
    r.merit += merit;
    r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + C.shenli);
    const heal = Math.random() < C.healChance;
    if (heal) r.hp = Talents.maxHp(r);
    return { merit, heal };
  },

  // ---- 层与结算 ----
  // 普通层平定结算：回满 + 层末奖励（原守关妖房结算并入过层弹窗）
  layerEnd() {
    const r = this.run, C = CONFIG.layerCfg(r.layer);
    r.hp = Talents.maxHp(r);
    const merit = Math.round(CONFIG.ROGUE.MINIBOSS.reward[0].merit * C.rewardMult);
    const shenli = CONFIG.ROGUE.MINIBOSS.reward[0].shenli + Math.floor(C.rewardMult / 2);
    r.merit += merit;
    r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + shenli);
    return { nextLayer: r.layer + 1, msg: `第${r.layer}层平定！+${merit}功德 +${shenli}灵力` };
  },

  onBossCleared() {
    const r = this.run, C = CONFIG.layerCfg(r.layer);
    r.hp = Talents.maxHp(r);
    if (!C.isBossLayer) {                            // 普通层终点守关妖：小额奖励
      const merit = Math.round(CONFIG.ROGUE.MINIBOSS.reward[0].merit * C.rewardMult);
      const shenli = CONFIG.ROGUE.MINIBOSS.reward[0].shenli + Math.floor(C.rewardMult / 2);
      r.merit += merit;
      r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + shenli);
      return { nextLayer: r.layer + 1, msg: `守关妖伏诛！+${merit}功德 +${shenli}灵力` };
    }
    const rew = {
      merit: Math.round(CONFIG.ROGUE.BOSS.reward.merit * C.rewardMult),
      shenli: CONFIG.ROGUE.BOSS.reward.shenli + Math.floor(C.rewardMult),
    };
    const DL = CONFIG.diffOf(r);
    if (r.layer >= DL.layers) {                      // 本档终极妖王 → 通关
      r.merit += rew.merit;
      const fb = CONFIG.ROGUE.BOSS_LIST[Math.min(CONFIG.ROGUE.BOSS_LIST.length, Math.max(1, Math.round(r.layer / CONFIG.ROGUE.BOSS_EVERY))) - 1];
      Codex.unlock(fb ? fb.slot : 'boss_99');        // 遇到即录：各档终关妖王各归各格
      Codex.unlock('win_final');
      return { win: true, msg: `${fb ? fb.name : '妖王'}授首！+${rew.merit}功德` };
    }
    r.merit += rew.merit;
    r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + rew.shenli);
    const boss = CONFIG.ROGUE.BOSS_LIST[Math.max(0, Math.round(r.layer / CONFIG.ROGUE.BOSS_EVERY) - 1)];
    const rec = boss && Codex.unlock(boss.slot);     // 遇到即录：妖谭死亡亦留痕
    return {
      nextLayer: r.layer + 1,
      msg: `${boss ? boss.name : '妖王'}伏诛！+${rew.merit}功德 +${rew.shenli}灵力` +
           (rec ? `（妖谭已录「${boss.name}」）` : ''),
    };
  },

  finishRun() {
    const r = this.run;
    const win = r.won === true;
    if (!r.trial) {                                  // 试炼局：功德/最高层不落盘（图鉴照录）
      Save.data.midrun = null;                       // 局终了：续玩档作废
      if (win) Save.addMerit(CONFIG.ROGUE.BOSS.clearBonus);
      Save.addMerit(r.merit);
      Save.recordLayer(win ? CONFIG.diffOf(r).layers : r.layer);
    }
    return {
      win, merit: r.merit + (win ? CONFIG.ROGUE.BOSS.clearBonus : 0),
      layer: r.layer, lv: r.lv, kills: r.kills,
      origin: r.origin ? Origins.byId(r.origin) : null,
      newCodex: Codex.drainNew(),                  // 本局新录图鉴（结算屏展示）
      talents: Object.entries(r.talents).map(([id, n]) => ({ t: Talents.byId(+id), n })),
      gongfa: (r.gongfa || []).map(id => Events.GONGFA[id].name),
      items: (r.items || []).map(id => Events.ITEMS[id].name),
    };
  },
};
