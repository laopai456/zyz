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
  // 读狗押局「直接买断」价表（按品阶，心结算；拍板：凡品1/良品2/上品4/极品8，仙品拍板表未列按同倍延伸）
  BUYOUT_HEARTS: [1, 2, 4, 8, 16],

  // 词缀池（fmt 用于面板显示；数值随品阶与掉落层缩放）
  // 12-04 用户拍「装备不能给寿命，只能加护盾层数，层数掉了无法恢复跟耐久一样」：hpFlat 词缀退役，
  // cutPct 从「每波回盾」改「护盾耐久」（一次性层数，掉了不回，随装备上身入池）
  AFFIX: {
    atkPct:    { name: '攻击', fmt: v => `攻击 +${v}%` },
    speedPct:  { name: '移速', fmt: v => `移速 +${v}%` },
    cutPct:    { name: '护盾耐久', fmt: v => `护盾耐久 +${Equip.shieldLayers(v)}层` },   // 1心制下受伤-%是空词条，2026-11-27转护盾（键名留旧防存档迁移）；2026-12-04 每波回盾改耐久盾
    cdPct:     { name: '冷却', fmt: v => `技能冷却 -${v}%` },
    atkIntPct: { name: '攻速', fmt: v => `攻速 +${v}%` },
    gainPct:   { name: '功德', fmt: v => `击杀功德获取 +${v}%` },
    vamp:      { name: '借寿', fmt: v => `击杀借寿 +${v}` },
    ccRes:     { name: '抗性', fmt: v => `受控时长 -${v}%` },
    // 宝物谱四键（2026-12-09 一物一效）：卡面句沿用天赋卡现役措辞（每层+N灵力/受击反伤/每波回盾），不新造词
    trWaveShield: { name: '回盾',  fmt: v => `每波回盾 +${v}层` },
    trLayerShenli:{ name: '层灵',  fmt: v => `每层+${v}灵力` },
    trThorn:      { name: '反伤',  fmt: v => `受击反伤 +${v}` },
    trDashCd:     { name: '步冷',  fmt: v => `闪身步冷却 -${v}%` },
  },
  SLOT_POOL: {
    weapon:    ['atkPct', 'atkIntPct', 'vamp'],
    armor:     ['cutPct', 'ccRes', 'speedPct'],   // hpFlat 退役（12-04），第三词条补移速（拿不准：备选=2词条防具）
    accessory: ['atkPct', 'speedPct', 'ccRes'],
    mask:      ['cdPct', 'atkPct', 'atkIntPct'],
    treasure:  ['gainPct', 'speedPct', 'ccRes'],   // 旧档词条宝物抬阶/评分还在用（2026-12-09 宝物改谱后 roll 不再走这里）
  },
  // 各词缀基值（品阶和层数在此基础上放大）
  BASE: { atkPct: 7, speedPct: 5, cutPct: 10, cdPct: 4, atkIntPct: 5, gainPct: 10, vamp: 2, ccRes: 10 },   // cutPct 4→10：耐久盾是一次性池子，基数放大

  // 宝物谱（2026-12-09 用户拍「宝物=一物一效功能件」设计案落地）：宝物槽不再掷随机词条，掉进宝物槽的从这张谱抽一件本局没拿过的。
  // 数据形状照旧（{slot,tier,name,affixes 单键单值}+谱号 tKey），stats()/宝物页/押局/旧档全走老路，零迁移。
  // 数值口径（审读#6/#7）：百分比件只随品阶放大 round(基数×(1+0.4×品阶))，不吃层系数（防仙品×7.2 通胀）；
  // 层数/灵力/反伤整数件按阶平表（防乘区把「+1层」吹成「+3层」、盾耐久超盾顶白给）。
  // 仙品档≈现役仙品单词条×1.5；玉如意攻速基数对齐武器池 5（宝物不压武器一头）。
  TREASURE: [
    { key: 'gainPct',       name: '聚宝囊', vals: [20, 28, 36, 44, 52] },   // 功德获取
    // 借寿（vamp）不得入谱（2026-12-09 sim 实证：邪修开局保底极/仙谱件，摇到借寿=每杀回 7~8 条命，3/8 种子打穿关10；
    // 旧世界借寿只活在武器池且评分压不过攻击词条、来得很晚，这道闸不许拆）——名额换缩地符（机动力防御向，锚点 room.js _dashCdCalc）
    { key: 'trDashCd',      name: '缩地符', vals: [20, 28, 36, 44, 52] },   // 闪身步冷却（_dashCdCalc 尾部消费）
    { key: 'speedPct',      name: '山河图', vals: [10, 14, 18, 22, 26] },   // 移速
    { key: 'ccRes',         name: '渡厄珠', vals: [20, 28, 36, 44, 52] },   // 受控时长（消费端 ccCutMult 已有 0.25 下限）
    { key: 'cutPct',        name: '乾坤袋', vals: [12, 16, 20, 28, 36] },   // 护盾耐久 raw（÷4=层数：+3/+4/+5/+7/+9 层平阶）
    { key: 'trWaveShield',  name: '舍利子', vals: [1, 1, 2, 2, 3] },        // 每波回盾（Talents.waveShield 尾部消费）
    { key: 'trLayerShenli', name: '长命锁', vals: [2, 3, 3, 4, 5] },        // 每层灵力（Talents.layerShenli 尾部消费）
    { key: 'cdPct',         name: '木鱼',   vals: [10, 14, 18, 22, 26] },   // 技能冷却
    { key: 'atkIntPct',     name: '玉如意', vals: [5, 7, 9, 11, 13] },      // 攻速
    { key: 'trThorn',       name: '铁蒺藜', vals: [2, 3, 4, 5, 6] },        // 受击反伤（Talents.thorn 尾部消费）
  ],

  // 护盾耐久：raw 值折层数（卡面/入池同一公式）
  shieldLayers(v) {
    return Math.max(1, Math.round((v || 0) / 4));
  },
  // 妖咒：妖物血淬炼的强词条+代价（极品/仙品掉落概率附加）——拿到它要掂量代价
  YAOZHU: [
    { curse: 'yaoRecv',     bonus: 'atkPct',    cname: '重伤', cfmt: () => `重伤：护盾禁用` },   // 1心制下受伤+%是空代价，2026-11-27改护盾禁用
    { curse: 'yaoMaxHpCut', bonus: 'atkPct',    cname: '虚弱', cfmt: v => `虚弱：寿命上限 -${v}%` },
    { curse: 'yaoSpeed',    bonus: 'atkIntPct', cname: '迟缓', cfmt: v => `迟缓：移速 -${v}%` },
    { curse: 'yaoCd',       bonus: 'atkPct',    cname: '硬直', cfmt: v => `硬直：技能冷却 +${v}%` },
    { curse: 'yaoGain',     bonus: 'gainPct',   cname: '厄运', cfmt: v => `厄运：击杀功德获取 -${v}%` },
    { curse: 'yaoShenli',   bonus: 'vamp',      cname: '贪婪', cfmt: v => `贪婪：每杀灵力 -${v}` },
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

  // 掉落一件装备（品阶/词缀值随掉落层缩放；极品+25%概率妖咒附加；宝物槽走谱不走词条）
  roll(layer, r) {
    const tier = this.rollTier(layer);
    const slot = U.pick(Object.keys(this.SLOTS));
    if (slot === 'treasure') return this.rollTreasure(tier, r);   // 宝物=一物一效（2026-12-09），妖咒随词条一并退役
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
    const name = `${this.TIERS[tier]}·${yaozhu ? '妖咒·' : ''}${U.pick(this.NAMES[slot])}`;
    return { slot, tier, name, affixes, yaozhu };
  },

  // 抽一件谱上宝物：本局没拿过的优先（r 不传=不排重，离线模拟等老签名兼容）；谱见齐后全谱重抽允许复得。
  // 记账不在 roll（开局送件的重掷循环会烧谱，2026-12-09 审读#2）：上身 putOn / 折功德 gainOrMerit 两处才算「见过」。
  rollTreasure(tier, r) {
    const seen = (r && r._trSeen) || [];
    let pool = this.TREASURE.filter(t => !seen.includes(t.key));
    if (!pool.length) pool = this.TREASURE;
    const t = U.pick(pool);
    return { slot: 'treasure', tier, tKey: t.key, name: `${this.TIERS[tier]}·${t.name}`, affixes: { [t.key]: t.vals[tier] } };
  },

  // 同槽战力粗评分（自动换装与对比用）
  score(item) {
    if (!item) return -1;
    if (item.tKey) return 20 + item.tier * 8;   // 谱件按品阶单标尺：效果随品阶单调，mode_sim/挂机自动装同吃这把尺（2026-12-09）
    const a = item.affixes;
    return (a.atkPct || 0) * 3 + (a.speedPct || 0) * 1.5 +
           (a.cutPct || 0) * 2 + (a.cdPct || 0) * 2 + (a.atkIntPct || 0) * 1.5 +
           (a.gainPct || 0) * 1 + (a.vamp || 0) * 2 + (a.ccRes || 0) * 1 + (item.yaozhu ? 6 : 0);   // ccRes 原先漏计，顺手补上
  },

  // 穿戴（同槽替换，返回被换下的旧件或 null）；护盾耐久词缀当场入池——12-04 用户拍「层数掉了无法恢复跟耐久一样」：
  // 耐久池本局只出不进（换装不退已入池层数，旧件没吸收完的部分视作赠出），上身立刻挂到当前盾上
  putOn(run, item) {
    run.equip = run.equip || {};
    const old = run.equip[item.slot] || null;
    run.equip[item.slot] = item;
    if (item.tKey) (run._trSeen = run._trSeen || []).push(item.tKey);   // 谱件上身即记「见过」——开局/押局/馈赠/转世五条产宝路全过这里（2026-12-09）
    const v = (item.affixes || {}).cutPct || 0;
    if (v > 0) {
      const layers = this.shieldLayers(v);
      run._eqShieldLeft = (run._eqShieldLeft || 0) + layers;
      run.shield = Math.min(Talents.shieldCap(run), (run.shield || 0) + layers);
    }
    return old;
  },

  // 旧存档迁移：hpFlat(寿命上限)词缀退役（12-04 用户拍「装备不能给寿命」）——按 6:1 折成护盾耐久（cutPct 4点=1层：52寿命→9层）
  migrate(item) {
    const a = item && item.affixes;
    if (a && a.hpFlat) {
      a.cutPct = (a.cutPct || 0) + Math.max(1, Math.round(a.hpFlat / 6)) * 4;
      delete a.hpFlat;
    }
    return item;
  },

  // 五槽词缀汇总（Talents 各钩子从这里取；妖咒反噬值也在此并入）
  stats(run) {
    const out = {};
    for (const item of Object.values(run.equip || {})) {
      if (item.yaozhu) out[item.yaozhu.curse] = (out[item.yaozhu.curse] || 0) + item.yaozhu.val;
      for (const [k, v] of Object.entries(item.affixes || {}))
        out[k] = (out[k] || 0) + v;
    }
    const hx = run && run._hex;                         // 诅咒妖限时诅咒（8秒）：与穿戴妖咒同一通道，六处消费者自动生效
    if (hx && hx.until > performance.now()) out[hx.key] = (out[hx.key] || 0) + hx.val;
    return out;
  },

  // 装备每波回盾已退役（12-04 用户拍：装备盾改耐久，掉了不回）——每波回盾只剩命格/天赋侧 Talents.waveShield

  // 战力值（HUD 显示用）
  power(run) {
    return Math.round(Talents.atk(run) * 2.5 + Talents.maxHp(run) * 0.6);
  },

  // 掉落结算：比当前槽位强则自动穿上，否则折功德（返回结果文字）；谱件只有「同件升阶」才自动换——不同宝物各是各的被动，
  // 替谁留谁不替玩家做主（2026-12-09）；折功德也算「见过」，防谱见齐前同一件反复掉（审读#11）
  gainOrMerit(r, layer, text = '') {
    const item = this.roll(layer, r);
    const cur = (r.equip || {})[item.slot];
    const isTr = item.slot === 'treasure';
    const up = isTr
      ? (cur
        ? (cur.tKey
          ? (cur.tKey === item.tKey && item.tier > cur.tier)
          : this.score(item) > this.score(cur))               // 旧档词条宝物在位：照旧评分比，赢得过就换
        : true)
      : (!cur || this.score(item) > this.score(cur));
    if (up) {
      this.putOn(r, item);
      return `${text}捡到【${item.name}】并装备（${this.affixText(item)}）。`;
    }
    const m = 8 * (item.tier + 1);
    r.merit += m;
    if (item.tKey) (r._trSeen = r._trSeen || []).push(item.tKey);
    const sameT = isTr && cur && cur.tKey === item.tKey;
    return `${text}捡到【${item.name}】，${sameT ? '身上已有这件宝物' : '身上已经有更好的了'}，折成功德 +${m}。`;
  },

  // 读狗押局「加注抬阶」：品阶+1 重掷词条（槽位与名号不动；词条按新品阶同 roll 口径重掷，含妖咒掷取）
  raiseTier(item, layer) {
    if (item.tKey) {   // 谱件抬阶：同一件变大（品阶+1 按谱表取值），不重掷不出咒（2026-12-09 一物一效）
      const t = this.TREASURE.find(x => x.key === item.tKey);
      const tier = Math.min(this.TIERS.length - 1, item.tier + 1);
      if (t) return { slot: item.slot, tier, tKey: item.tKey, name: `${this.TIERS[tier]}·${t.name}`, affixes: { [item.tKey]: t.vals[tier] } };
    }
    const tier = Math.min(this.TIERS.length - 1, item.tier + 1);
    const pool = this.SLOT_POOL[item.slot];
    const nAff = 1 + (tier >= 2 ? 1 : 0) + (tier >= 4 ? 1 : 0);   // 上品2词条、仙品3词条（同 roll）
    const layerK = 1 + 0.03 * (Math.min(layer, 60) - 1);
    const affixes = {};
    pool.slice(0, nAff).forEach(k => {
      affixes[k] = Math.round(this.BASE[k] * (1 + 0.4 * tier) * layerK);
    });
    let yaozhu = null;
    if (tier >= 3 && Math.random() < 0.25) {
      const y = U.pick(this.YAOZHU);
      const bv = Math.round(this.BASE[y.bonus] * (1 + 0.4 * tier) * layerK * 1.8);   // 强词条：1.8倍（同 roll）
      affixes[y.bonus] = (affixes[y.bonus] || 0) + bv;
      yaozhu = { curse: y.curse, val: 8 + 2 * tier, name: y.cname };
    }
    const base = item.name.split('·').pop();     // 「极品·妖咒·青锋剑」→「青锋剑」：抬阶不换名号
    return { slot: item.slot, tier, name: `${this.TIERS[tier]}·${yaozhu ? '妖咒·' : ''}${base}`, affixes, yaozhu };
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
