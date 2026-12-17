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
      mobMult: CONFIG.ROGUE.MODES[mode].mobMult || 1,   // 妖物血量轴（仙二代3血厚/邪修4血薄×刀补2.5——2026-12-04 三模式人设）
      mobSpd: CONFIG.ROGUE.MODES[mode].mobSpd || 1,     // 妖物移速轴（仙二代0.75慢/邪修1.4快/散修1正常——2026-12-04 用户拍三模式人设）（邪修前4关走 CONFIG.ROGUE.MODES.lever.ramp 逐关爬到这个值）
      atkIntMult: CONFIG.ROGUE.MODES[mode].atkIntMult || 1,   // 妖物攻频轴（邪修×0.6咬得更勤——2026-12-04 用户拍「攻击频次高」）（邪修前4关走 ramp 逐关收到这个值）
      hp: CONFIG.ROGUE.MODES[mode].hearts, maxHpBonus: 0,   // 心数按难度分化；读狗20实心=血=赌桌唯一的钱（关末不回满）
      merit: CONFIG.ROGUE.MODES[mode].startMerit || 0, shenli: CONFIG.ROGUE.SKILL_SHENLI, contract: null,   // 开局送10灵力=进场就能放一发技能（2026-12-03 用户拍「开局送」），之后杀妖回；读狗欠债-99999进场（还不清）；契：过第1关三选一（典当契/借据/杠杆书）；底层规则：功德为负=透支=回血道具锁死；氪佬每帧钳制恒不为负
      origin: null,                              // 开局命格（天定抽取，不可选）
      origin2: null,                             // 连锁命格（天命垂青类）
      originRerolled: false,                     // 命格重玩：过20层一次机会
      wave: 1,                                   // 单图30波：当前波数（关=ceil(波/3)，第30波=终关妖王）
      stoneHave: 0,                              // 天降奇石：已收集数（每波随机掉，走过去摸）
      stoneNeed: U.randInt(CONFIG.ROGUE.STONE.min, CONFIG.ROGUE.STONE.max),   // 本轮集满所需（3~4随机，清屏后重掷；2026-12-15 用户拍「3-4颗就能发动」，原3~6）
      talents: {},
      gongfa: [], items: {}, seenEvents: [],     // 功法 / 道具（堆叠制{种类:颗数}，2026-12-17 用户拍「堆叠」）/ 已见事件
      equip: {},                                 // 装备五槽 {weapon,armor,accessory,mask,treasure}
      pendingJump: null,                         // 奇遇跳层目标（room 结算用）
      layer: 1, kills: 0, pendingPicks: 0,
      layerState: null,
      ambushMerit: 0, _tidieLayer: 0,            // 禁忌·替死：本层已发动标记
      shield: 0,                                 // 护身罡气：先吃盾再掉命（词条/罡气符给的护盾，1层=挡1条命）
      yaoqi: 0,                                  // 妖气：总台选「继续深入」+1，波间保底倍率 +0.1/点（贪欲温度计）
      _pledgeLeft: CONFIG.ROGUE.PLEDGE_MAX,      // 押血抵半：每局限用次数
      _waveBet: 0,                               // 押波注：目标波号（该波波间保底 ×2；终关波30不算兑现）
      _sancaiLeft: 5,                            // 禁忌·梭哈：总台深入后功德散一半，每局最多5次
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
  // 每波讨伐配额：平民基准每3波+1（波1=5 → 波28-29=13），波与波之间肉眼可见地涨；再乘 spawnMult 与 quotaGrowth——
  // 卡奴/读狗配额几何级抬升（2026-11-25 用户令「压迫感不够足」）：卡奴×1.025^波（波30≈29只）、读狗1.15底×1.045^波（波30≈58只；2026-12-04 用户拍A+B从1.03底/36只加压）；氪佬/平民不挂生长恒定；祸福相依：事收益翻倍的代价是每波多杀一只
  waveQuota(wave, layer) {
    const md = CONFIG.ROGUE.MODES[this.run && this.run.mode];
    const base = (4 + Math.ceil(wave / 3)) * ((md && md.spawnMult) || 1) * (md && md.quotaGrowth ? Math.pow(md.quotaGrowth, wave - 1) : 1);
    const firstOfLayer = (wave - 1) % 3 === 0 && Origins.has(this.run, 'shunfeng') ? 2 : 0;   // 顺风局：每层第一波少杀2只
    let q = Math.max(1, Math.round(base) - firstOfLayer + (Origins.has(this.run, 'huofu') ? 1 : 0));
    if (layer && this.run && this.run.mode === 'normal' && layer <= 3) q = Math.max(2, Math.round(q * 0.8));   // 平民前三关减压（2026-12-03 用户拍「稍微小心一点不会死」）：杀满开门的配额 -20%，关4起恢复
    return q;
  },
  waveSpeedMult(wave) { return 1 + 0.03 * (wave - 1); },   // 波次提速：每波+3%（波30≈1.87倍；2026-12-03 用户拍「后期整体加压」从+2%加陡，前期波数小几乎无感，难度差照旧走 mobMult 属性差）
  waveHpMult(wave) { return Math.pow(1.035, wave - 1); },   // 波次血量：每波×1.035（波30≈2.7倍；2026-12-03 用户拍「后期整体加压」从×1.025加陡）；隐藏曲线不上屏（2026-11-29 用户拍）

  shenliCap(r) {
    const lv = (r && r.lv) || 1;
    return CONFIG.ROGUE.SHENLI_CAP + Math.max(0, lv - 1) * (CONFIG.ROGUE.SHENLI_CAP_PER_LV || 0)   // 初始 20，每升 1 级灵力上限 +2（2026-12-09 用户拍）
      + 12 * ((r && Talents.count(r, 80)) || 0);   // 灵海（批2新卡80）：灵力上限+12/层——「攒的容器」
  },

  _enterLayer(layer) {
    const r = this.run;
    r.layer = layer;
    r.layerState = { remaining: this._layerCounts(layer), combatCleared: 0, eliteUsed: false };
    r.shenli = Math.min(this.shenliCap(r), r.shenli + Talents.layerShenli(r));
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
  },


  enterRoom(type, door) {
    const r = this.run, ls = r.layerState;
    if (type === 'tutorial') return { type: 'tutorial', layer: r.layer, quota: 0, mobs: [] };   // 教学关：不刷怪不动账（2026-12-08 用户拍「第一关前练四种操作」），波数/房间余额都不碰
    ls.remaining[type]--;
    if (type === 'combat') ls.combatCleared++;
    const C = CONFIG.layerCfg(r.layer);

    if (type === 'combat') {
      // 讨伐配额房：cfg 带配额，首波先进场（序章首波只来1-2只），后续波由 room 按 spawnInt 补
      const mobs = this.spawnWave(r.layer, Math.min(C.waveStart || C.waveSize, C.waveSize, C.killQuota, C.spawnCap));
      // 新行为首秀保底：解锁层首间战斗房必出1只新妖（池子对了也可能连几房看不见）
      const b = C.behav;
      if (b && ls.combatCleared === 1) {
        const debut = b[0] === r.layer ? 'bomb' : b[1] === r.layer ? 'shielder' : b[2] === r.layer ? 'summoner' : null;
        if (debut && !mobs.some(m => m.variant === debut) && mobs.length)
          mobs[U.randInt(0, mobs.length - 1)] = { variant: debut, skin: this._skin(debut, r.mode === 'normal' && r.layer <= 3), debut: true };   // 首秀保底同吃变种限流（不然保底那只能绕过每波3只的口子）
      }
      return { type, layer: r.layer, quota: C.killQuota, mobs };
    }
    if (type === 'boss') {
      if (!C.isBossLayer) {                          // 普通层终点：无名守关妖
        const variant = U.pick(C.mobPool);
        return { type: 'boss', layer: r.layer, mobs: [{ variant, skin: this._skin(variant), elite: false, miniboss: true }] };
      }
      // 妖王层：凡间按 bossAt 位次取名册（3层蛇/6层虎/10层终极赢家），旧难度档照 5/10/…/95 节奏
      const at = CONFIG.DIFFS[r.diff] && CONFIG.DIFFS[r.diff].bossAt;
      const idx = at
        ? Math.min(CONFIG.ROGUE.BOSS_LIST.length, at.indexOf(r.layer) >= 0 ? at.indexOf(r.layer) + 1 : at.length + 1)
        : Math.min(CONFIG.ROGUE.BOSS_LIST.length, Math.max(1, Math.round(r.layer / CONFIG.ROGUE.BOSS_EVERY)));
      return { type: 'boss', layer: r.layer, mobs: [], boss: true, bossIdx: idx };
    }
    if (type === 'event') {
      // 事件掷门时已拍死（descriptor 带 ev.id）：进门按 id 回灌完整对象，刷新续档不重摇（磨牙声不会变药圃）
      const ev = door && door.evId ? Events.byId(door.evId) : Events.random(r);
      return { type: 'event', layer: r.layer, ev, evId: ev.id };
    }
    if (type === 'chest') return { type: 'chest', layer: r.layer };
    return { type: 'combat', layer: r.layer, mobs: [{ variant: 'green', elite: false }] };
  },

  // 妖物随机皮肤（行为组池里抽；池缺失/素材未接则 undefined → 矢量兜底）；noVar=只要本体皮（变种限流用）
  _skin(variant, noVar) {
    const pool = CONFIG.ROGUE.MOB_SKINS[variant];
    if (!pool || !pool.length) return undefined;
    if (noVar) {
      const base = pool.filter(s => !String(s).endsWith('_d'));
      if (base.length) return U.pick(base);
    }
    return U.pick(pool);
  },

  // 生成一批妖物（波次刷怪共用）：变体按层池抽；精英由房间定额指派（防随机掉包感）
  spawnWave(layer, n, modes) {
    const C = CONFIG.layerCfg(layer);
    const pool = modes ? C.mobPool.filter(v => {                     // 场上特殊模式≤4家（用户令）：模式集外的特殊怪不出
      const b = CONFIG.ROGUE.MOBS[v] && CONFIG.ROGUE.MOBS[v].behavior;
      return !b || modes.indexOf(v) >= 0;
    }) : C.mobPool;                                                  // 蝴蝶效应绝迹过滤退役（2026-12-17 用户改口径「不影响再次刷新出该类怪物」）
    const vCap = this.run && (this.run.mode === 'normal' || this.run.mode === 'whale') && layer <= 3 ? 3 : 99;   // 平民/仙二代前三关变种限流（2026-12-03 用户拍「变种怪前三关最多每波出三个。血量太厚了影响平衡」；2026-12-17 用户「仙二代开局变种打起来太慢」同享：控量+开局降血双管——bz 档单价不动，超额的直接褪回本体皮）
    const spShare = this.run ? CONFIG.layerRamp(CONFIG.ROGUE.MODES[this.run.mode], 'special', layer, null) : null;   // 邪修前两关特殊怪占比（2026-12-12「看着疯但能过」批）：spawnWave 原是池内等概率，关2 通用池「绿/红/自爆/分裂」一半是一口两条的特殊怪——散修一波杀四五只不显，邪修一波十五六只就是七八只；曲线给了 special 就按占比先分特殊/普通再各抽各的（没给=原样等概率，别的模式别的关零影响）
    const spList = spShare != null ? pool.filter(v => CONFIG.ROGUE.MOBS[v] && CONFIG.ROGUE.MOBS[v].behavior) : null, nmList = spList ? pool.filter(v => !spList.includes(v)) : null;
    const list = [];
    let vN = 0;
    for (let i = 0; i < n; i++) {
      const variant = spList ? ((spList.length && Math.random() < spShare) ? U.pick(spList) : U.pick(nmList.length ? nmList : spList)) : U.pick(pool);
      const skin = this._skin(variant, vN >= vCap);
      if (skin && String(skin).endsWith('_d')) vN++;
      list.push({ variant, skin });
    }
    return list;
  },

  // ---- v8 赌桌出口（功德统一走收支口；押血是玩家签字的账，不走护盾/替死链） ----
  leverMult(r) { return r.mode === 'lever' ? (CONFIG.ROGUE.MODES.lever.rewardMult || 3) : 1; },
  gainMerit(r, n) { r.merit += Math.max(0, Math.round(n * this.leverMult(r) * (r.contract === 'leverage' ? CONFIG.ROGUE.CONTRACTS.leverage.meritMult : 1) * (r._vowGain || 1))); },   // 杠杆书：功德奖励再×1.5（用户定）；心魔誓言【不入轮回】等：本局功德获取 +X%（2026-12-07 用户拍）
  spendMerit(r, n, allowDebt) {                       // allowDebt=读狗闸口赊账专用：不够也扣，欠得更深（用户拍板「庄家巴不得你欠更多」）
    n = Math.round(n);
    if (!allowDebt && r.merit < n) return false;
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
  // 闸口：清完这几波想继续深入，先交买路钱（付不起可押血抵半，再不行只能收手=到头）；波键读 TOLL_WAVES，杠杆档闸费同倍放大
  gateFor(r) {
    const gi = CONFIG.ROGUE.TOLL_WAVES.indexOf(r.wave);
    return gi >= 0 ? { index: gi, wave: r.wave, toll: Math.round(CONFIG.ROGUE.TOLL[gi] * this.leverMult(r)) } : null;
  },

  // 天命所归（金阶心法 63）：只在最后一关生效——妖王只剩 1 滴血（2026-12-05 用户拍「天命所归只有最后一关生效，BOSS 一滴血强制，牌面不揭晓」：
  // 卡面照旧「天道亲女儿，妖物绕行」，不说明、不揭晓；前面九关选了它等于没效果，这是设计）
  tianmingOneHp(r, layer) {
    return !!r && layer >= CONFIG.diffOf(r).layers && Talents.count(r, 63) > 0;
  },

  // ---- 终关妖王=玩家自己的镜像，名叫「赢家」（拍板 M1/M2） ----
  // 同职业精灵放大一号（玩家1.3 → 妖王2.0），血量乘区在 rogue 侧按人物补上（旧路径 bossIdx 兜底吃不到）
  spawnMirrorBoss(r) {
    const B = CONFIG.ROGUE.BOSS, C = CONFIG.layerCfg(r.layer), mm = r.mobMult || 1;
    // 终关血量按人物加压（2026-12-05 用户令「终关妖王偏弱，可以处理就处理掉」；离线不死傀儡实测：散修 4.9 秒倒、邪修 1.7 秒倒、仙二代 56 秒本来就够）——
    // 目标是不死傀儡也得打 20 秒上下：散修 ×6（实量 ×4 只到 13.5 秒，再提一档）、邪修 ×15、仙二代不动。带「天命所归」时妖王 1 滴血，不吃这条
    const FINAL_HP = { normal: 7.8, whale: 1.3, lever: 19.5 };
    const hp = Math.round(B.hp * C.hpMult * 0.6 * (FINAL_HP[r.mode] || 1.3) * mm * (Origins.has(r, 'yaoluan') ? 0.8 : 1));   // 妖乱：妖王血-20%
    const beauty = r.mode === 'normal';   // 散修终关=仙女+天狗群（2026-12-09 用户拍「boss是个美女…身边围绕大量狗召唤物」+「boss应该叫仙女」）
    const xianzu = r.mode === 'whale';    // 仙二代终关=跪在专机上的自己：荆棘冠冕+枷锁缠身+白客机+背后祖辈荣光，名叫「仙族」（2026-12-09 用户拍「不得自由」+「脚下是飞机」）
    const winner = r.mode === 'lever';    // 邪修终关=功成名就的自己：西装革履举钞票扇意气风发，名叫「赢家」（2026-12-09 用户拍「功成名就西装革履」）
    return {
      variant: 'boss', boss: true, mirror: true, beauty,
      bossName: beauty ? '仙女' : xianzu ? '仙族' : '赢家',
      bossSlot: beauty ? 'boss_yingjia' : xianzu ? 'boss_xianzu' : 'boss_winner',   // 三家全走专属立绘（bossSlot=精灵键，room 绘制直接取 Pixel.sprites[slot]）
      hp, maxHp: hp,
      atk: Math.round(B.atk * C.atkMult * 1.3 * mm),
      speed: (B.speed + C.speedAdd) * this.waveSpeedMult(r.wave),
      scale: 2.4, drop: 0, atkInt: 1.8, range: 30,   // 三家专属立绘统一 40px 逻辑位 × 2.4 妖王块头
      ranged: null, shootT: 0, x: 0, y: 0, flash: 0, atkTimer: 1, wanderT: 0, tx: 0, ty: 0,
      home: null, summonStage: 0, miniboss: false, affix: null,
      bossPhase: 1, pat: null, patCd: 2.5, charge: null,
    };
  },

  gainKill(reward = {}) {
    const r = this.run;
    r.kills++;
    const xpMult = (CONFIG.ROGUE.MODES[r.mode] && CONFIG.ROGUE.MODES[r.mode].xpMult) || 1;               // 邪修怪海经验折算（×0.35，2026-12-09 用户拍：通关落回 ~25 级，逼出长远构筑取舍；不再叠吃序章减半免得前两关 1 经验/杀饿死在 Lv.1）
    const baseXp = (r.layer <= 2 && r.mode !== 'lever') ? Math.round(CONFIG.ROGUE.XP_PER_KILL / 2) : CONFIG.ROGUE.XP_PER_KILL;
    const xpGain = Math.max(1, Math.round(baseXp * xpMult));
    this.gainXp(xpGain);
    if (reward) reward.xp = xpGain;
    const exec = r._execKill === true;                // 斩杀（攻击形式批39·财道，2026-12-11 拍板）：房间侧普攻处决落旗标，这里一次性消费=只罩这一刀（_killMob 内部连锁击杀赶不上下一次 gainKill 就读不到旗标）
    r._execKill = false;
    const gm = (1 + (Equip.stats(r).gainPct || 0) / 100) * Origins.gainMult(r)
      * (1 + 0.2 * Talents.count(r, 15))                          // 贪狼：击杀功德+20%/层
      * (Talents.count(r, 51) ? [1.05, 1.12, 1.22, 1.35, 1.5][Talents.gstage(r, 51)] : 1)   // 聚财（成长）
      * ((r._awakened && r._awakened.cai && r._caiHitWave !== r.wave) ? 1.6 : 1)   // 招财（财道觉醒，批3）：每波开始「斩妖功德+60%」持续到本波首次挨打（_caiHitWave 在 room._hurtPlayer 落账，_waveBanner 每波复位；2026-12-11 拍板：招财1156s/向死1202s 慢侧超带=剂量不足，50→60）
      * (exec ? CONFIG.ATTACK_FORMS.EXEC_MERIT : 1)               // 斩杀功德+30%（该次击杀独享）
      * (1 - (Equip.stats(r).yaoGain || 0) / 100);                // 妖咒反噬：功德-%
    const before = r.merit;
    this.gainMerit(r, (reward.merit ?? CONFIG.ROGUE.MERIT_PER_KILL) * gm);   // 击杀功德走统一收支口：读狗×3 全局生效
    if (reward.merit != null) reward.merit = r.merit - before;               // 击杀浮字按实入账显示
    if (Origins.has(r, 'kongshou')) r.merit += 1;               // 空手：波间不掉补给，卖力气的钱
    let sl = (reward.shenli ?? CONFIG.ROGUE.SHENLI_PER_KILL);
    sl = Math.max(0, sl - (Equip.stats(r).yaoShenli || 0));    // 妖咒反噬：每杀灵力-
    const slBase = sl;                                        // 聚灵「不偷渡」判据的基线（鲸吞加入后 sl 会被新卡抬高，语义保持原样）
    sl += Talents.count(r, 81);                               // 鲸吞（批2新卡81）：击杀回灵+1/层（血祭减半照吃，口径顺——加在减半之前）
    if (Events.has(r, 'xueji')) sl *= 0.5;                    // 血祭：灵力获取减半（换击杀回血）
    if (slBase > 0 && Math.random() < 0.3 * Talents.count(r, 18)) sl += 1;   // 聚灵：30%概率+1灵力（技能回灵达上限 sl=0 时不偷渡；基线取鲸吞加入前）
    r.shenli = Math.min(this.shenliCap(r), r.shenli + sl);
    if (Talents.count(r, 21) > 0) r._slaughterT = performance.now();   // 杀阵计时起点
    if (r.branch1 === 'gui') r._guiSouls = (r._guiSouls || 0) + 1;     // 鬼仆积魂：击杀攒魂（养鬼天赋另加成伤害）
    const vh = Talents.vampHeal(r);
    if (vh > 0) {
      if (r.mode === 'lever' || r.merit < 0) {                // 邪修/透支：借寿每波封顶回2条（每杀若干只回1条），彻底断掉怪海永动满血（2026-12-09 用户拍）
        if (r._vampWaved !== r.wave) { r._vampWaved = r.wave; r._vampWaveGot = 0; r._vampKills = 0; }
        if ((r._vampWaveGot || 0) < 2) {
          r._vampKills = (r._vampKills || 0) + 1;
          const need = Math.max(5, 12 - Math.min(7, Math.floor(vh / 2)));
          if (r._vampKills >= need) {
            r._vampKills = 0;
            if (r.hp < Talents.maxHp(r)) { r.hp = Math.min(Talents.maxHp(r), r.hp + 1); r._vampWaveGot++; }
          }
        }
      } else {
        r.hp = Math.min(Talents.maxHp(r), r.hp + vh);
      }
    }
  },

  gainXp(n) {
    const r = this.run;
    r.xp += n;
    while (r.xp >= xpNeed(r.lv)) {
      r.xp -= xpNeed(r.lv);
      const before = Talents.maxHp(r);
      const slCapBefore = this.shenliCap(r);
      r.lv++;
      const gain = Talents.maxHp(r) - before;
      if (gain > 0) r.hp = Math.min(Talents.maxHp(r), r.hp + gain);   // 升级补上限差值：上限成长不稀释当前血条
      const slGain = this.shenliCap(r) - slCapBefore;
      if (slGain > 0) r.shenli = Math.min(this.shenliCap(r), r.shenli + slGain);   // 升级加灵力上限并顺手补进差值（2026-12-09 用户拍）
      r.pendingPicks++;                              // 大额奶量仍留给命格/事件/吸血
    }
  },

  hurtPlayer(n) {
    const r = this.run;
    let dmg = Math.max(1, Math.round(n));                                    // 1心制：减伤乘区已退役（乘完也被max(1)兜回1），来多少算多少
    if (Events.has(r, 'chiyang')) dmg += 2;                                  // 赤阳功反噬
    this._absorbed = 0;
    if (r.shield > 0 && dmg > 0) {                 // 护身罡气：先吃盾再掉血
      const ab = Math.min(r.shield, dmg);
      r.shield -= ab; dmg -= ab; this._absorbed = ab;
      if (dmg <= 0) return false;                  // 盾全挡：一滴不掉
    }
    r.hp = Math.max(0, r.hp - dmg);
    if (r.hp <= 0 && Origins.has(r, 'tidie') && r._tidieLayer !== r.layer) { // 禁忌·替死：每层一次免死
      r._tidieLayer = r.layer;
      r.hp = Math.max(1, Math.round(Talents.maxHp(r) * 0.3));
      this._tidieFired = true;                        // 房间侧读这面旗飘浮字（rogue 无房间引用，同 _absorbed 旗标先例；2026-12-11 试玩挂账：静默免死玩家不知被救过）
    }
    return r.hp <= 0;                                // true = 死亡
  },

  openChest(mult = 1) {
    const r = this.run, C = CONFIG.ROGUE.CHEST;
    if (Origins.has(r, 'cangbao')) mult *= 2;                 // 藏宝鼠：守宝妖看着的箱子永远是双份
    const merit = Math.round(U.randInt(C.meritMin, C.meritMax) * mult * (1 + 0.5 * Talents.count(r, 22)));   // 拾荒
    this.gainMerit(r, merit);
    r.shenli = Math.min(this.shenliCap(r), r.shenli + C.shenli);
    return { merit: Math.round(merit * this.leverMult(r)) };
  },

  // ---- 关底妖王（2026-12-02 用户令「补上妖王」）：凡间 bossAt=[3,6] 这两关打完、跨到下一关之前先过关底妖王 ----
  // （此前波流里只有波 30 终关赢家，第 3/6 关的妖王代码在、入口没接——紫/金两档真局里解不了）。第 10 关妖王=终关赢家走波 30，不在此列
  bossGate(layer) {
    const D = CONFIG.diffOf(this.run), at = D.bossAt || [];
    return !!this.run && layer < D.layers && at.includes(layer);
  },
  bossInfo(layer) {                                  // 关底位次 → 名册条目（第 1 位地头蛇魔 / 第 2 位海嘴子魔）；不是关底返回 null
    const at = CONFIG.diffOf(this.run).bossAt || [], i = at.indexOf(layer);
    return i >= 0 ? (CONFIG.ROGUE.BOSS_LIST[i] || null) : null;
  },

  // ---- 层与结算 ----
  onBossCleared() {
    const r = this.run, C = CONFIG.layerCfg(r.layer);
    if (!CONFIG.ROGUE.MODES[r.mode].empty) r.hp = Talents.maxHp(r);   // 打赢妖王寿命回满（DU狗照旧「寿命回不来」：命是它赌桌上唯一的钱）
    r._bossBeat = r._bossBeat || {}; r._bossBeat[r.layer] = true;      // 记一笔打过：过关面板「确定」后 startNextLayer 凭这个放行，不会连环再弹一只
    if (!C.isBossLayer) {                            // 防御分支：普通层终点小额奖励
      const merit = Math.round(4 * this.yaoMult(r));
      const shenli = 2;
      this.gainMerit(r, merit);
      r.shenli = Math.min(this.shenliCap(r), r.shenli + shenli);
      return { nextLayer: r.layer + 1, gate: this.gateFor(r), msg: `守关妖伏诛！+${merit}功德 +${shenli}灵力` };
    }
    const mult = this.yaoMult(r);                    // 终关波30不兑现押注（押波注只在波间保底结算，删旧终关×2判定）
    const rew = {
      merit: Math.round(CONFIG.ROGUE.BOSS.reward.merit * mult),
      shenli: CONFIG.ROGUE.BOSS.reward.shenli + Math.floor((r.yaoqi || 0) / 5),
    };
    const DL = CONFIG.diffOf(r);
    {   // 永久解锁（2026-12-02 用户令）：打过关底妖王，紫/金/红逐档解锁；试炼局不算
      const tier = r.trial ? 0 : Save.recordBoss(r.layer, r);
      if (tier) {                                    // 过关面板/结算屏据此报「新解锁」+ 那张掷定的新命格、新心法（用户令「打印出随机解锁的新命格和效果」「解锁都提示」）
        r._unlockedTier = tier;
        r._unlockedId = Save.data.unlocks.freshId || 0;
        r._unlockedTalent = Save.data.unlocks.freshTalent || 0;
      }
    }
    if (r.layer >= DL.layers) {                      // 终关妖王=玩家镜像「赢家」→ 通关（图鉴解锁「赢家」，旧三名退役）
      this.gainMerit(r, Math.round(rew.merit * (Origins.has(r, 'shoulu') ? 1.5 : 1)));   // 守路：撑到终关，妖王奖励+50%
      Codex.unlock('win_final');
      return { win: true, bet: false, msg: `${r.mode === 'normal' ? '仙女' : r.mode === 'whale' ? '仙族' : '赢家'}授首！+${rew.merit}功德`, unlocked: r._unlockedTier || 0, unlockedId: r._unlockedId || 0, unlockedTalent: r._unlockedTalent || 0 };   // 终关妖王名随人物（2026-12-09 用户拍：散修仙女/仙二代仙族/邪修赢家）
    }
    const m0 = r.merit;
    this.gainMerit(r, rew.merit);                     // 走统一收支口（读狗×3、杠杆书×1.5 在里面乘）
    const got = r.merit - m0;                         // 面板报实入账的数（原先写基数 16，读狗实际到手 48，对不上）
    r.shenli = Math.min(this.shenliCap(r), r.shenli + rew.shenli);
    const boss = this.bossInfo(r.layer);             // 按 bossAt 位次查名册（原先按「层号÷5」算，第 6 关会查成第 1 位地头蛇魔）
    const rec = boss && Codex.unlock(boss.slot);     // 遇到即录：图鉴死亡亦留痕
    return {
      nextLayer: r.layer + 1, gate: this.gateFor(r), bet: false,
      msg: `${boss ? boss.name : '妖王'}伏诛！+${got}功德 +${rew.shenli}灵力` +
           (rec ? `（图鉴已录「${boss.name}」）` : ''),
      unlocked: r._unlockedTier || 0,
      unlockedId: r._unlockedId || 0,
      unlockedTalent: r._unlockedTalent || 0,
    };
  },

  // ---- v8 结算帽：入账 = 收手奖(按走到第几关) + min(净剩×0.4, 120)；死亡整式对半；通关加头奖；杠杆档全式×3 ----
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
      if (exit !== 'death') Save.addMerit(settle.paid);   // 死亡不入账（用户定：香火只进收手/通关的钱——想拿钱就活着收手）
      Save.recordLayer(win ? CONFIG.diffOf(r).layers : r.layer);
      if (exit === 'death') Save.data._lossStreak = (Save.data._lossStreak || 0) + 1;   // 跨局连败垂怜计数（收手/通关清零）
      else Save.data._lossStreak = 0;
      Save.flush();
    }
    return {
      win, exit, settle,
      layer: r.layer, wave: r.wave, lv: r.lv, kills: r.kills,
      equip: this.equipList(r),
      origin: r.origin ? Origins.byId(r.origin) : null,
      newCodex: Codex.drainNew(),                  // 本局新录图鉴（结算屏展示）
      unlocked: r._unlockedTier || 0,              // 本局打过关底妖王新解锁的档位（结算屏报「新解锁」用；没有=0）
      unlockedId: r._unlockedId || 0,             // 解锁那刻掷定的那张命格（结算屏报名字+效果用；没有=0）
      unlockedTalent: r._unlockedTalent || 0,       // 解锁那刻掷定的那张心法（同上）
      // 坏编号兜底：表里查不到的心法/功法/道具直接跳过——结算屏按这些条目逐行取名字，一个查不到的编号会让整屏画到一半断掉、按钮全没（2026-12-01 实测）
      talents: Object.entries(r.talents).filter(([id]) => Talents.byId(+id)).map(([id, n]) => ({ t: Talents.byId(+id), n })),
      gongfa: (r.gongfa || []).filter(id => Events.GONGFA[id]).map(id => Events.GONGFA[id].name),
      items: Events.kinds(r).map(id => Events.ITEMS[id].name + ((r.items[id] || 1) > 1 ? '×' + r.items[id] : '')),   // 堆叠制：按种类列+颗数（2026-12-17 用户拍「堆叠吧」）
    };
  },
};
