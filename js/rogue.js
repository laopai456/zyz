// ============================================================
// 肉鸽 Run 状态机：层/房间流转、门选择、精英房配置、事件、结算
// ============================================================
const Rogue = {
  run: null,

  startRun(cls) {
    this.run = {
      cls, lv: 1, xp: 0,
      hp: heroMaxHp(1), maxHpBonus: 0,
      merit: 0, shenli: 0,
      talents: {},
      gongfa: [], items: [], seenEvents: [],     // 功法 / 道具(3格) / 已见事件
      equip: {},                                 // 装备五槽 {weapon,armor,accessory,mask,treasure}
      pendingJump: null,                         // 奇遇跳层目标（room 结算用）
      layer: 1, kills: 0, pendingPicks: 0,
      layerState: null, doors: [],
      ambushMerit: 0,
    };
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
    r.doors = [];                                   // 每层第一房固定战斗房
  },

  // 清房后掷两扇门（BOSS 为层终点单门；缚妖阵 15 层起回池，玩法为占位面板）
  rollDoors() {
    const ls = this.run.layerState;
    const avail = [];
    for (const t of ['combat', 'event', 'chest']) if (ls.remaining[t] > 0) avail.push(t);
    if (ls.remaining.elite > 0) avail.push('elite');
    if (!avail.length) return ['boss'];             // 只剩 BOSS：单门终点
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
      // 讨伐配额房：cfg 带配额，首波先进场，后续波由 room 按 spawnInt 补
      return { type, layer: r.layer, quota: C.killQuota,
               mobs: this.spawnWave(r.layer, Math.min(C.waveSize, C.killQuota, C.spawnCap)) };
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

  // 生成一批妖物（波次刷怪共用）：变体按层池抽，皮肤/精英随出随掷
  spawnWave(layer, n) {
    const C = CONFIG.layerCfg(layer);
    const list = [];
    for (let i = 0; i < n; i++) {
      const variant = U.pick(C.mobPool);
      list.push({ variant, skin: this._skin(variant), elite: Math.random() < C.eliteChance });
    }
    return list;
  },

  // 精英房消消配置（应用天赋修饰）+ 英雄快照
  eliteSetup() {
    const r = this.run;
    const base = CONFIG.BATTLE.LEVELS[r.layer - 1];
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

  // 精英房结算（由 battle 的 onEnd 回调驱动）
  eliteEnd(result, hero) {
    const r = this.run;
    r.shenli = hero.divine;                          // 灵力消耗带回
    r.hp = Talents.maxHp(r);                         // 无论胜败回满
    if (result === 'win') {
      r.merit += CONFIG.ROGUE.ELITE_WIN.merit;
      r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + CONFIG.ROGUE.ELITE_WIN.shenli);
    } else {
      r.merit = Math.max(0, r.merit - CONFIG.ROGUE.ELITE_LOSE_PENALTY);
    }
  },

  gainKill(reward = {}) {
    const r = this.run;
    r.kills++;
    this.gainXp(CONFIG.ROGUE.XP_PER_KILL);
    const gm = 1 + (Equip.stats(r).gainPct || 0) / 100;             // 宝物槽：功德获取加成
    r.merit += Math.round((reward.merit ?? CONFIG.ROGUE.MERIT_PER_KILL) * gm);
    r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + (reward.shenli ?? CONFIG.ROGUE.SHENLI_PER_KILL));
    if (Talents.vampHeal(r) > 0) r.hp = Math.min(Talents.maxHp(r), r.hp + Talents.vampHeal(r));
  },

  gainXp(n) {
    const r = this.run;
    r.xp += n;
    while (r.xp >= xpNeed(r.lv)) {
      r.xp -= xpNeed(r.lv);
      r.lv++;
      r.hp = Talents.maxHp(r);                       // 升级回满
      r.pendingPicks++;
    }
  },

  hurtPlayer(n) {
    const r = this.run;
    let dmg = Math.max(1, Math.round(n * Talents.damageCut(r)));
    if (Events.has(r, 'guixi')) dmg = Math.max(1, Math.round(dmg * 0.75));   // 龟息功
    if (Events.has(r, 'chiyang')) dmg += 2;                                  // 赤阳功反噬
    r.hp = Math.max(0, r.hp - dmg);
    return r.hp <= 0;                                // true = 死亡
  },

  openChest() {
    const r = this.run, C = CONFIG.ROGUE.CHEST;
    const merit = U.randInt(C.meritMin, C.meritMax);
    r.merit += merit;
    r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + C.shenli);
    const heal = Math.random() < C.healChance;
    if (heal) r.hp = Talents.maxHp(r);
    return { merit, heal };
  },

  // ---- 层与结算 ----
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
    if (r.layer >= CONFIG.ROGUE.LAYERS) {            // 100 层终极妖王 → 通关
      r.merit += rew.merit;
      return { win: true, msg: `第${r.layer}层妖王授首！+${rew.merit}功德` };
    }
    r.merit += rew.merit;
    r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + rew.shenli);
    const boss = CONFIG.ROGUE.BOSS_LIST[Math.max(0, Math.round(r.layer / CONFIG.ROGUE.BOSS_EVERY) - 1)];
    return { nextLayer: r.layer + 1, msg: `${boss ? boss.name : '妖王'}伏诛！+${rew.merit}功德 +${rew.shenli}灵力` };
  },

  finishRun() {
    const r = this.run;
    const win = r.won === true;
    if (win) Save.addMerit(CONFIG.ROGUE.BOSS.clearBonus);
    Save.addMerit(r.merit);
    Save.recordLayer(win ? CONFIG.ROGUE.LAYERS : r.layer);
    return {
      win, merit: r.merit + (win ? CONFIG.ROGUE.BOSS.clearBonus : 0),
      layer: r.layer, lv: r.lv, kills: r.kills,
      talents: Object.entries(r.talents).map(([id, n]) => ({ t: Talents.byId(+id), n })),
      gongfa: (r.gongfa || []).map(id => Events.GONGFA[id].name),
      items: (r.items || []).map(id => Events.ITEMS[id].name),
    };
  },
};
