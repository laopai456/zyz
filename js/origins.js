// ============================================================
// 开局命格：每次开 run 抽三选一（六档品阶加权），整局生效
// 凡命(白)/灵命(绿)/玄命(蓝)/异命(紫)/仙命(金)/禁忌命(红)
// 玄命以上需功德在参悟屏解锁
// 效果出口供 Talents / Events / Rogue 组合
// ============================================================
const Origins = {
  TIERS: ['凡命', '灵命', '玄命', '异命', '仙命', '禁忌命'],
  TIER_COLOR: ['#e6eaf4', '#7de89a', '#6ab4f0', '#c8a2ff', '#ffd166', '#ff6b81'],

  DATA: [
    // ---- 凡命（白） ----
    { id: 'fuze',    name: '福缘深厚', tier: 0, desc: '开局功德 +80' },
    { id: 'jianbu',  name: '轻身健步', tier: 0, desc: '移动速度 +8%' },
    { id: 'yaodao',  name: '行囊阔绰', tier: 0, desc: '行囊扩至四格（能多存一件）' },
    // ---- 灵命（绿） ----
    { id: 'xuewang', name: '气血旺盛', tier: 1, desc: '气血上限 +30' },
    { id: 'jingli',  name: '精神饱满', tier: 1, desc: '每层开始 +2 灵力' },
    // ---- 玄命（蓝） ----
    { id: 'tiegu',   name: '铁骨凡胎', tier: 2, desc: '受到伤害 -8%' },
    { id: 'jianzhong', name: '剑冢悟剑', tier: 2, desc: '技能冷却 -10%' },
    // ---- 异命（紫） ----
    { id: 'tiansha', name: '天煞孤星', tier: 3, desc: '攻击 +12%，受伤 +8%', unlock: 300 },
    { id: 'buzhui',  name: '不堕轮回', tier: 3, desc: '每层开始回复 15% 气血', unlock: 300 },
    // ---- 仙命（金） ----
    { id: 'shashen', name: '煞气护体', tier: 4, desc: '击杀回复 +6 气血', unlock: 800 },
    { id: 'gongde',  name: '功德金身', tier: 4, desc: '击杀功德获取 +20%', unlock: 800 },
    // ---- 禁忌命（红） ----
    { id: 'tidie',   name: '禁忌·替死', tier: 5, desc: '致命伤免死回30%气血（每层一次）', unlock: 1500 },
  ],

  byId(id) { return this.DATA.find(o => o.id === id); },
  has(r, id) { return !!r && r.origin === id; },
  unlocked(o) { return !o.unlock || Save.data.unlockedOrigins.includes(o.id); },

  // ---- 修饰出口（Talents / room 各钩子从这里取；无命格时全是零影响） ----
  atkMult(r)    { return this.has(r, 'tiansha') ? 1.12 : 1; },
  cutMult(r)    { return this.has(r, 'tiegu') ? 0.92 : this.has(r, 'tiansha') ? 1.08 : 1; },
  speedMult(r)  { return this.has(r, 'jianbu') ? 1.08 : 1; },
  hpFlat(r)     { return this.has(r, 'xuewang') ? 30 : 0; },
  vamp(r)       { return this.has(r, 'shashen') ? 6 : 0; },
  layerShenli(r){ return this.has(r, 'jingli') ? 2 : 0; },
  cdMult(r)     { return this.has(r, 'jianzhong') ? 0.9 : 1; },
  gainMult(r)   { return this.has(r, 'gongde') ? 1.2 : 1; },
  bagCap(r)     { return this.has(r, 'yaodao') ? 4 : 3; },

  // 层开始钩子（不堕轮回回血），由 Rogue._enterLayer 调
  onLayerStart(r) {
    if (this.has(r, 'buzhui')) {
      const mh = Talents.maxHp(r);
      r.hp = Math.min(mh, r.hp + Math.round(mh * 0.15));
    }
  },

  // 三选一：按品阶加权无放回抽 3（玄命以上只在参悟解锁后入池；开局无重抽，重玩唯一途径见过层弹窗）
  draw3(r) {
    const W = CONFIG.ROGUE.DRAFT_TIER_W;
    const bag = this.DATA.filter(o => this.unlocked(o));
    const picks = [];
    while (picks.length < 3 && bag.length) {
      const ws = bag.map(o => W[o.tier]);
      let t = Math.random() * ws.reduce((a, b) => a + b, 0), idx = 0;
      for (let i = 0; i < bag.length; i++) { t -= ws[i]; if (t <= 0) { idx = i; break; } }
      picks.push(bag.splice(idx, 1)[0]);
    }
    // 连败垂怜：跨局连败≥2，三选一保底一张灵命以上（天命照拂，断死亡螺旋）
    if ((Save.data._lossStreak || 0) >= 2 && picks.length && !picks.some(o => o.tier >= 1)) {
      const better = bag.filter(o => o.tier >= 1);
      if (better.length) picks[picks.length - 1] = U.pick(better);
    }
    return picks;
  },

  // 选定命格（立时生效的部分在此结算）
  choose(r, id) {
    r.origin = id;
    if (id === 'fuze') r.merit += 80;
    r.hp = Talents.maxHp(r);                       // 天命落定即满血开局（命格加成计入上限）
    if (!(r.items || []).includes('huichun')) {    // 师门赠丹：序章给一次濒死自救（何时用=玩家的决策）
      r.items = r.items || [];
      r.items.push('huichun');
      r._pillGiven = true;
    }
  },
};
