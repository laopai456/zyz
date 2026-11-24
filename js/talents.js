// ============================================================
// 天赋系统：六档品阶（白/绿/蓝/紫/金/红）× 深度曲线
// 设计：品阶与层数反向挂钩——
//   白阶前期废物、越接近终关指数爆发越猛（最强后期）；绿阶最后1/5发力次之；
//   蓝/紫趋平；金/红基础值高但缓降。
//   曲线以难度档总层数 H（凡间30/修罗60/地狱100）为地平线归一化，
//   H=100 时与旧 100 层曲线逐点一致。
//   （随机事件直接跳高层会被层数属性碾压——低阶构筑跳不了层）
// 三选一按品阶加权抽，开局无重抽；重玩唯一途径见过层弹窗
// ============================================================
const Talents = {
  TIERS: ['白', '绿', '蓝', '紫', '金', '红'],
  TIER_COLOR: ['#e6eaf4', '#7de89a', '#6ab4f0', '#c8a2ff', '#ffd166', '#ff6b81'],

  DATA: [
    // ---- 白阶（tier0）：基础战斗层数，随层指数爆发 ----
    // v = 卡面真数值函数（入参为深度倍率）：卡面显示本层/终关实际值，不再写死满层 promises
    { id: 1,  name: '利刃',     desc: 'ATK 提升·随层爆发',               tier: 0, max: 3, unlock: 0,
      v: s => `ATK+${(10 * s).toFixed(1)}%` },
    { id: 2,  name: '迅捷',     desc: '攻速提升·随层爆发',               tier: 0, max: 3, unlock: 0,
      v: s => `攻速+${(6 * s).toFixed(1)}%` },
    { id: 3,  name: '强体',     desc: '心上限 +1（可叠）',           tier: 0, max: 3, unlock: 0,
      v: s => `心+${Math.max(1, Math.round(s))}` },
    { id: 10, name: '溅射',     desc: '普攻溅射周围妖物',                tier: 0, max: 2, unlock: 0,
      v: s => `溅射${Math.round(15 * s)}%` },
    { id: 19, name: '连刃',     desc: '普攻10%/层概率追击一段',          tier: 0, max: 2, unlock: 0 },
    // ---- 绿阶（tier1）：24层起发力 ----
    { id: 4,  name: '疾风步',   desc: '移速提升·后期爆发',             tier: 1, max: 2, unlock: 0,
      v: s => `移速+${(10 * s).toFixed(1)}%` },
    { id: 5,  name: '吸血',     desc: '击杀回血·随层增长',             tier: 1, max: 3, unlock: 0,
      v: s => `击杀回${Math.round(4 * s)}血` },
    { id: 14, name: '灵力贪食', desc: '每层开始多得灵力',              tier: 1, max: 2, unlock: 0,
      v: s => `每层+${Math.round(2 * s)}灵力` },
    { id: 15, name: '贪狼',     desc: '击杀功德 +20%/层',              tier: 1, max: 2, unlock: 0 },
    { id: 18, name: '灵掠',     desc: '击杀30%/层概率+1灵力',          tier: 1, max: 2, unlock: 0 },
    // ---- 蓝阶（tier2）：平缓成长 ----
    { id: 6,  name: '磨刀',     desc: '精英房消消刀数减少',              tier: 2, max: 2, unlock: 0, eliteOnly: true,
      v: s => `刀数−${Math.round(3 * s)}` },
    { id: 11, name: '铁骨',     desc: '受到伤害减少',                    tier: 2, max: 2, unlock: 0,
      v: s => `受伤−${Math.round(10 * s)}%` },
    { id: 13, name: '稳手',     desc: '同心祈祷更易Perfect',             tier: 2, max: 1, unlock: 0, eliteOnly: true,
      v: s => `误差+${Math.round(3 * s)}px` },
    { id: 16, name: '药匣',     desc: '回春丹回复 +30%',                 tier: 2, max: 1, unlock: 0 },
    { id: 17, name: '妖骨',     desc: '气血<30% 时受伤 -25%',            tier: 2, max: 1, unlock: 0 },
    // ---- 紫阶（tier3）：全程恒定 ----
    { id: 7,  name: '连斩',     desc: '消消连锁加成 +1刀 → +2刀',        tier: 3, max: 1, unlock: 0, eliteOnly: true },
    { id: 9,  name: '血怒',     desc: 'HP<50% 时伤害 +15%',              tier: 3, max: 1, unlock: 0 },
    { id: 20, name: '荆棘',     desc: '受击反伤 2点/层',                 tier: 3, max: 2, unlock: 60 },
    // ---- 金阶（tier4）：前期强，缓降 ----
    { id: 12, name: '余烬',     desc: '灼烧持续更久',                    tier: 4, max: 1, unlock: 60,
      v: s => `灼烧+${Math.floor(s)}回合` },
    { id: 21, name: '杀阵',     desc: '击杀后1.5秒移速+15%',             tier: 4, max: 1, unlock: 60 },
    { id: 22, name: '拾荒',     desc: '宝箱功德 +50%/层',                tier: 4, max: 2, unlock: 80 },
    // ---- 红阶（tier5）：基础值最高，收益递减，100层最难赢 ----
    { id: 8,  name: '大招大师', desc: '精英房大招次数增加',              tier: 5, max: 2, unlock: 0, eliteOnly: true,
      v: s => `大招+${Math.floor(s)}次` },
    { id: 23, name: '破军',     desc: 'ATK大幅提升·前猛后缓',            tier: 5, max: 2, unlock: 0,
      v: s => `ATK+${(25 * s).toFixed(1)}%` },
    // ---- 职业本命线（cls 限定：仅该职业三选一入池；一色一条，深度曲线与共用池同构） ----
    // 剑客·斩杀线：普攻处决残血，斩杀线随白阶后期爆发
    { id: 24, name: '断金', desc: '普攻处决残血妖物',       tier: 0, max: 2, unlock: 0, cls: 'swordsman',
      v: s => `斩杀线${(10 + 6 * s).toFixed(1)}%` },
    { id: 25, name: '逐风', desc: '击杀后短时攻速提升',     tier: 1, max: 2, unlock: 0, cls: 'swordsman',
      v: s => `攻速+${Math.round(25 * s)}%` },
    { id: 26, name: '破绽', desc: '连打同怪伤害递增',       tier: 2, max: 2, unlock: 0, cls: 'swordsman',
      v: s => `连打+${Math.round(20 * s)}%` },
    { id: 27, name: '燕返', desc: '滑砍冷却 -20%',          tier: 3, max: 1, unlock: 60, cls: 'swordsman' },
    { id: 28, name: '剑气', desc: '滑砍放剑气波·远距50%伤', tier: 4, max: 1, unlock: 60, cls: 'swordsman' },
    { id: 29, name: '枭首', desc: '可斩精英·斩杀回5%气血',  tier: 5, max: 2, unlock: 0, cls: 'swordsman' },
    // 道士·玄冰线：符击减速控场 + 灼烧火伤（冰火双符）
    { id: 30, name: '凝霜', desc: '符击减速妖物1.5秒',      tier: 0, max: 2, unlock: 0, cls: 'taoist',
      v: s => `减速${Math.round((1 - Math.max(0.35, 0.75 - 0.08 * s)) * 100)}%` },
    { id: 31, name: '燃魂', desc: '灼烧跳伤提升',           tier: 1, max: 2, unlock: 0, cls: 'taoist',
      v: s => `灼伤+${Math.round(30 * s)}%` },
    { id: 32, name: '朱砂', desc: '灼烧持续更久',           tier: 2, max: 2, unlock: 0, cls: 'taoist',
      v: s => `灼烧+${s.toFixed(1)}秒` },
    { id: 33, name: '五雷', desc: '撒火符20%落雷+1×攻',     tier: 3, max: 1, unlock: 60, cls: 'taoist' },
    { id: 34, name: '焰灵', desc: '灼杀爆炸波及周身',       tier: 4, max: 1, unlock: 80, cls: 'taoist' },
    { id: 35, name: '天师', desc: '灼烧可多层叠加',         tier: 5, max: 2, unlock: 0, cls: 'taoist',
      v: s => `叠${1 + Math.floor(s)}层` },
    // 和尚·叠盾线：念咒积金钟罩，盾越叠越厚
    { id: 36, name: '金钟', desc: '念咒得护盾·随层增厚',    tier: 0, max: 2, unlock: 0, cls: 'monk',
      v: s => `盾${Math.round(5 + 3 * s)}%血` },
    { id: 37, name: '叠嶂', desc: '护盾上限提升',           tier: 1, max: 2, unlock: 0, cls: 'monk',
      v: s => `盾上限+${Math.round(8 * s)}%` },
    { id: 38, name: '慈悲', desc: '念咒范围增大',           tier: 2, max: 2, unlock: 0, cls: 'monk',
      v: s => `半径+${Math.round(10 * s)}` },
    { id: 39, name: '伏魔', desc: '念咒伤害 +20%',             tier: 3, max: 1, unlock: 60, cls: 'monk' },
    { id: 40, name: '舍利', desc: '濒血念咒伤害×1.5',           tier: 4, max: 1, unlock: 80, cls: 'monk' },
    { id: 41, name: '明王', desc: '盾满溢出化为回血',           tier: 5, max: 2, unlock: 0, cls: 'monk' },
    // ---- 转职系天赋（branch 限定：一转后入池，系内三流派共用） ----
    { id: 42, name: '敕令', desc: '技能伤害 +20%',             tier: 3, max: 1, unlock: 0, branch: 'fu' },
    { id: 43, name: '符胆', desc: '技能范围+25%·剑客攻距+12',  tier: 4, max: 1, unlock: 0, branch: 'fu' },
    { id: 44, name: '万法归一', desc: '技能冷却 -25%',         tier: 5, max: 1, unlock: 0, branch: 'fu' },
    { id: 45, name: '祭炼', desc: '鬼仆伤害 +30%',             tier: 3, max: 1, unlock: 0, branch: 'gui' },
    { id: 46, name: '尸变', desc: '鬼仆气血 +60%',             tier: 4, max: 1, unlock: 0, branch: 'gui' },
    { id: 47, name: '役鬼通神', desc: '鬼仆上限 +1',           tier: 5, max: 1, unlock: 0, branch: 'gui' },
  ],
  CLS_TAG: { swordsman: '剑', taoist: '符', monk: '禅' },
  FILLER: { id: 0, name: '香火缘', desc: '功德 +30', max: 99 },

  byId(id) { return this.DATA.find(t => t.id === id); },

  // ---- 卡面真数值：本层/终关实际收益（无 v 的天赋为定值，desc 即实值不骗人） ----
  cardText(t, run) {
    if (!t.v || !run) return null;
    const H = this.horizon(run);
    const cur = t.v(this.depth(t, run.layer || 1, H));
    const fin = t.v(this.depth(t, H, H));
    return cur === fin ? [cur] : [cur, fin];
  },

  // ---- 深度曲线：层数 n × 难度地平线 H 时的品阶倍率（设计核心；H 缺省按地狱100） ----
  depth(t, layer, H) {
    const n = layer || 1, h = H || 100;
    switch (t.tier) {
      case 0: return 0.35 + Math.pow(n / (0.9 * h), 2) * 1.44;   // 白：L1≈0.35 → 终关≈2.13（前期不寒酸，后期爆发不变）
      case 1: return 0.5 + Math.max(0, n - 0.8 * h) / (0.2 * h) * 0.9;   // 绿：0.5 → 最后1/5冲1.4
      case 2: return 0.8 + n / (2.5 * h);                          // 蓝：L1 0.8 → 终关1.2
      case 3: return 1.0;                                          // 紫：恒定
      case 4: return Math.max(0.4, 1.3 - n / (2.5 * h));           // 金：L1 1.30 → 终关0.9
      default: return Math.max(0.3, 1.6 - n / h);                  // 红：L1 1.59 → 终关0.6
    }
  },
  // 难度地平线：本 run 所属档的总层数（深度曲线归一化用）
  horizon(run) { return CONFIG.diffOf(run).layers; },
  // 层数×深度：天赋实际强度 = 每层基础 × stack()
  stack(run, id) {
    const t = this.byId(id);
    return this.count(run, id) * this.depth(t, run.layer, this.horizon(run));
  },

  count(run, id) { return run.talents[id] || 0; },
  add(run, id) {
    if (id === 0) { run.merit += 30; return; }
    run.talents[id] = (run.talents[id] || 0) + 1;
  },

  // 三选一：按品阶加权抽（同次不重复；未达上限的已解锁天赋入池，职业本命/系天赋按限定过滤；不足用香火缘填充）
  draw3(run) {
    const pool = this.DATA.filter(t =>
      Save.data.unlockedTalents.includes(t.id) && this.count(run, t.id) < t.max &&
      (!t.cls || t.cls === run.cls) && (!t.branch || t.branch === run.branch1) &&
      (!t.eliteOnly || run.layer >= CONFIG.diffOf(run).curve.eliteAt));   // 盘面/精英房专属天赋按档 eliteAt 前不进池（一场就废的陷阱 pick）
    const picks = [];
    const bag = pool.slice();
    while (picks.length < 3 && bag.length) {
      const ws = bag.map(t => CONFIG.ROGUE.TALENT_TIER_W[t.tier]);
      let x = Math.random() * ws.reduce((a, b) => a + b, 0), idx = 0;
      for (let i = 0; i < bag.length; i++) { x -= ws[i]; if (x <= 0) { idx = i; break; } }
      picks.push(bag.splice(idx, 1)[0]);
    }
    // 开局保底：本局第一手必含一条本职业本命线（构筑身份从第一手开始，不是第5层）
    if (!Object.keys(run.talents).length && !picks.some(p => p.cls === run.cls)) {
      const cp = this.DATA.filter(t => t.cls === run.cls &&
        Save.data.unlockedTalents.includes(t.id) && this.count(run, t.id) < t.max);
      if (cp.length) picks.length ? picks[picks.length - 1] = U.pick(cp) : picks.push(U.pick(cp));
    }
    // 转职保底：转职后三选一必含一条本系天赋（有得选时）——转职要"看得见"
    if (run.branch1 && !picks.some(p => p.branch === run.branch1)) {
      const bp = this.DATA.filter(t => t.branch === run.branch1 &&
        Save.data.unlockedTalents.includes(t.id) && this.count(run, t.id) < t.max);
      if (bp.length) picks.length ? picks[picks.length - 1] = U.pick(bp) : picks.push(U.pick(bp));
    }
    while (picks.length < 3) picks.push(this.FILLER);
    return picks;
  },

  // ---- 属性/战斗修饰统一出口（room/battle 均从这里取；装备词缀与开局命格在此并入） ----
  atkMult(run)      { return (1 + 0.10 * this.stack(run, 1)) * (Events.has(run, 'chiyang') ? 1.12 : 1) * (1 + (Equip.stats(run).atkPct || 0) / 100) * Origins.atkMult(run); },
  atkIntMult(run)   {
    const cut = Math.min(0.7, 0.06 * this.stack(run, 2));
    return (1 - cut) * (1 + (Equip.stats(run).atkIntPct || 0) / 100);
  },
  speedMult(run)    {
    let m = (1 + 0.10 * this.stack(run, 4)) * (Events.has(run, 'yufeng') ? 1.15 : 1) * (1 + (Equip.stats(run).speedPct || 0) / 100) * Origins.speedMult(run);
    if (run.mode === 'loan') m *= 1 + CONFIG.ROGUE.LOAN.speedPct / 100;   // 网贷：贷款买的脚力
    if (this.count(run, 21) > 0 && run._slaughterT && performance.now() - run._slaughterT < 1500) m *= 1.15;   // 杀阵
    if (this.count(run, 25) > 0 && run._zhuFengT && performance.now() - run._zhuFengT < 1500) m *= 1 + 0.25 * this.stack(run, 25);   // 逐风：击杀后1.5秒
    m *= 1 - (Equip.stats(run).yaoSpeed || 0) / 100;             // 妖铸反噬：移速-%
    return m;
  },
  vampHeal(run)     { return Math.round(4 * this.stack(run, 5)) + (Equip.stats(run).vamp || 0) + Origins.vamp(run); },
  eliteSlashCut(run){ return 3 * this.stack(run, 6); },
  cascadeBonus(run) { return 1 + this.count(run, 7); },
  ultAddUses(run)   { return Math.floor(this.stack(run, 8)); },
  bloodRage(run)    { return this.count(run, 9) > 0; },
  splashMult(run)   { const c = this.count(run, 10); return c > 0 ? (0.15 + 0.15 * (c - 1)) * this.depth(this.byId(10), run.layer, this.horizon(run)) : 0; },
  damageCut(run)    {
    let cut = (1 - 0.10 * this.stack(run, 11)) * (1 - (Equip.stats(run).cutPct || 0) / 100) * Origins.cutMult(run);
    cut *= 1 + (Equip.stats(run).yaoRecv || 0) / 100;            // 妖铸反噬：受伤+%
    if (this.count(run, 17) > 0 && run.hp < this.maxHp(run) * 0.3) cut *= 0.75;   // 妖骨：濒危减伤
    return Math.max(0.3, cut);
  },
  burnTurns(run)    { return CONFIG.BATTLE.BURN_TURNS + Math.floor(this.stack(run, 12)); },
  priestErrBonus(run){ return 3 * this.stack(run, 13); },
  layerShenli(run)  { return Math.max(0, Math.round(2 * this.stack(run, 14))) + Origins.layerShenli(run); },
  cdMult(run)       { return (Events.has(run, 'jianxin') ? 0.7 : 1) * (1 - (Equip.stats(run).cdPct || 0) / 100) * Origins.cdMult(run) * (1 + (Equip.stats(run).yaoCd || 0) / 100); },   // 剑心通明/剑冢悟剑；妖铸反噬冷却+%
  thorn(run)        { return 2 * this.count(run, 20); },

  // ---- 职业本命线钩子（cls 限定天赋的战斗出口；room 各手势/技能处取用） ----
  exeLine(run)      { return this.count(run, 24) > 0 ? 0.10 + 0.06 * this.stack(run, 24) : 0; },   // 断金：斩杀线
  focusRamp(run, n) { return n >= 3 ? 1 + 0.20 * this.stack(run, 26) : 1; },        // 破绽：连打同怪3刀起
  chillMult(run)    { return this.count(run, 30) > 0 ? Math.max(0.35, 1 - 0.25 - 0.08 * this.stack(run, 30)) : 1; },   // 凝霜：减速后移速倍率
  chantRadius(run)  { return 10 * this.stack(run, 38); },                   // 慈悲

  // 拾取即时生效的部分（其余在战斗中按需读取）
  onPick(run, id) {
    const mhBefore = this.maxHp(run);
    this.add(run, id);
    if (id === 3) {                                   // 强体：只补上限差值（血是押注本金，白送回满口已封）
      const gain = this.maxHp(run) - mhBefore;
      if (gain > 0) run.hp = Math.min(this.maxHp(run), run.hp + gain);
    }
  },
  maxHp(run) {
    const eq = Equip.stats(run);
    return Math.round((heroMaxHp(run.lv) + run.maxHpBonus + this.stack(run, 3) + (Events.has(run, 'jingang') ? 2 : 0) + (eq.hpFlat || 0) + Origins.hpFlat(run)) * (1 - (eq.yaoMaxHpCut || 0) / 100));   // v9：单位=心；强体+1心/层，金刚+2心
  },
  atk(run) {
    let a = heroAtk(run.cls, run.lv) * this.atkMult(run);
    if (this.bloodRage(run) && run.hp < this.maxHp(run) * 0.5) a *= 1.15;
    a *= 1 + 0.25 * this.stack(run, 23);              // 破军（红）：基础值高，随深度衰减
    if (run.mode === 'loan') a *= 1 + CONFIG.ROGUE.LOAN.atkPct / 100;   // 网贷：贷款买的力气
    return Math.round(a);
  },
};
