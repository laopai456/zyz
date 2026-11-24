// ============================================================
// 装备系统 v7：五槽（武器/防具/饰品/面具/宝物）· 品阶随掉落层缩放
// 词缀复用 Talents 战斗钩子；同槽替换制；战力值统一出口
// ============================================================
const Equip = {
  SLOTS: {
    weapon:    '武器', armor: '防具', accessory: '饰品', mask: '面具', treasure: '宝物',
  },
  TIERS: ['凡品', '良品', '上品', '极品', '仙品'],
  TIER_COLOR: ['#9aa0b5', '#7fd4e8', '#7de89a', '#c8a2ff', '#ffd166'],

  // 词缀池（fmt 用于面板显示；数值随品阶与掉落层缩放）
  AFFIX: {
    atkPct:    { name: '攻击', fmt: v => `攻击 +${v}%` },
    hpFlat:    { name: '气血', fmt: v => `气血 +${v}` },
    speedPct:  { name: '移速', fmt: v => `移速 +${v}%` },
    cutPct:    { name: '受伤', fmt: v => `受伤 -${v}%` },
    cdPct:     { name: '冷却', fmt: v => `技能冷却 -${v}%` },
    atkIntPct: { name: '攻速', fmt: v => `攻速 +${v}%` },
    gainPct:   { name: '功德', fmt: v => `功德获取 +${v}%` },
    vamp:      { name: '吸血', fmt: v => `击杀回血 +${v}` },
    ccRes:     { name: '抗性', fmt: v => `受控时长 -${v}%` },
  },
  SLOT_POOL: {
    weapon:    ['atkPct', 'atkIntPct', 'vamp'],
    armor:     ['hpFlat', 'cutPct', 'ccRes'],
    accessory: ['atkPct', 'speedPct', 'ccRes'],
    mask:      ['cdPct', 'atkPct', 'atkIntPct'],
    treasure:  ['gainPct', 'speedPct', 'ccRes'],
  },
  // 各词缀基值（品阶和层数在此基础上放大）
  BASE: { atkPct: 7, hpFlat: 15, speedPct: 5, cutPct: 4, cdPct: 4, atkIntPct: 5, gainPct: 10, vamp: 2, ccRes: 10 },
  // 妖铸：妖物血淬炼的强词条+反噬（极品/仙品掉落概率附加）——拿到它要掂量代价
  YAOZHU: [
    { curse: 'yaoRecv',     bonus: 'atkPct',    cname: '妖血淬刃', cfmt: v => `妖铸反噬：受伤 +${v}%` },
    { curse: 'yaoMaxHpCut', bonus: 'atkPct',    cname: '蚀骨',     cfmt: v => `妖铸反噬：气血上限 -${v}%` },
    { curse: 'yaoSpeed',    bonus: 'atkIntPct', cname: '沉重',     cfmt: v => `妖铸反噬：移速 -${v}%` },
    { curse: 'yaoCd',       bonus: 'atkPct',    cname: '滞涩',     cfmt: v => `妖铸反噬：技能冷却 +${v}%` },
    { curse: 'yaoGain',     bonus: 'gainPct',   cname: '妖债',     cfmt: v => `妖铸反噬：功德获取 -${v}%` },
    { curse: 'yaoShenli',   bonus: 'vamp',      cname: '噬灵',     cfmt: v => `妖铸反噬：每杀灵力 -${v}` },
  ],
  // 命名素材
  NAMES: {
    weapon:    ['青锋剑', '赤霞刀', '寒月枪', '裂山锏', '听雨剑'],
    armor:     ['玄龟甲', '云锦袍', '铁蓑衣', '蟒纹靠', '月白衫'],
    accessory: ['灵玉环', '护心镜', '赤绳结', '碧霞佩', '铃铛'],
    mask:      ['傩戏面', '狐面', '夜枭面', '笑罗刹', '鬼趣面'],
    treasure:  ['聚宝囊', '紫金葫', '山河图', '渡厄珠', '乾坤袋'],
  },

  // 品阶掷取：层数把高品质概率逐步抬高
  rollTier(layer) {
    const adv = Math.min(40, layer * 0.8);
    const w = [
      Math.max(8, 55 - adv),
      25 + adv * 0.30,
      12 + adv * 0.35,
      6 + adv * 0.20,
      2 + adv * 0.15,
    ];
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; }
    return 0;
  },

  // 掉落一件装备（品阶/词缀值随掉落层缩放；极品+25%概率妖铸附加）
  roll(layer) {
    const tier = this.rollTier(layer);
    const slot = U.pick(Object.keys(this.SLOTS));
    const pool = this.SLOT_POOL[slot];
    const nAff = 1 + (tier >= 2 ? 1 : 0) + (tier >= 4 ? 1 : 0);   // 上品2词条、仙品3词条
    const picks = pool.slice(0, nAff);
    const layerK = 1 + 0.03 * (Math.min(layer, 60) - 1);           // 60层后不再膨胀
    const affixes = {};
    picks.forEach(k => {
      affixes[k] = Math.round(this.BASE[k] * (1 + 0.4 * tier) * layerK);
    });
    let yaozhu = null;
    if (tier >= 3 && Math.random() < 0.25) {
      const y = U.pick(this.YAOZHU);
      const bv = Math.round(this.BASE[y.bonus] * (1 + 0.4 * tier) * layerK * 1.8);   // 强词条：1.8倍
      affixes[y.bonus] = (affixes[y.bonus] || 0) + bv;
      yaozhu = { curse: y.curse, val: 8 + 2 * tier, name: y.cname };
    }
    const name = `${this.TIERS[tier]}·${yaozhu ? '妖铸·' : ''}${U.pick(this.NAMES[slot])}`;
    return { slot, tier, name, affixes, yaozhu };
  },

  // 同槽战力粗评分（自动换装与对比用）
  score(item) {
    if (!item) return -1;
    const a = item.affixes;
    return (a.atkPct || 0) * 3 + (a.hpFlat || 0) * 0.5 + (a.speedPct || 0) * 1.5 +
           (a.cutPct || 0) * 2 + (a.cdPct || 0) * 2 + (a.atkIntPct || 0) * 1.5 +
           (a.gainPct || 0) * 1 + (a.vamp || 0) * 2 + (item.yaozhu ? 6 : 0);
  },

  // 穿戴（同槽替换，返回被换下的旧件或 null）
  putOn(run, item) {
    run.equip = run.equip || {};
    const old = run.equip[item.slot] || null;
    run.equip[item.slot] = item;
    return old;
  },

  // 五槽词缀汇总（Talents 各钩子从这里取；妖铸反噬值也在此并入）
  stats(run) {
    const out = {};
    for (const item of Object.values(run.equip || {})) {
      if (item.yaozhu) out[item.yaozhu.curse] = (out[item.yaozhu.curse] || 0) + item.yaozhu.val;
      for (const [k, v] of Object.entries(item.affixes || {}))
        out[k] = (out[k] || 0) + v;
    }
    return out;
  },

  // 战力值（HUD 显示用）
  power(run) {
    return Math.round(Talents.atk(run) * 2.5 + Talents.maxHp(run) * 0.6);
  },

  // 掉落结算：比当前槽位强则自动穿上，否则折功德（返回结果文字）
  gainOrMerit(r, layer, text = '') {
    const item = this.roll(layer);
    const cur = (r.equip || {})[item.slot];
    if (!cur || this.score(item) > this.score(cur)) {
      this.putOn(r, item);
      return `${text}拾获【${item.name}】并装备（${this.affixText(item)}）。`;
    }
    const m = 8 * (item.tier + 1);
    r.merit += m;
    return `${text}拾获【${item.name}】，同槽已有更强者，折作功德 +${m}。`;
  },

  affixText(item) {
    const parts = Object.entries(item.affixes)
      .map(([k, v]) => this.AFFIX[k].fmt(v));
    if (item.yaozhu) {
      const y = this.YAOZHU.find(x => x.curse === item.yaozhu.curse);
      if (y) parts.push(y.cfmt(item.yaozhu.val));
    }
    return parts.join('，');
  },
};
