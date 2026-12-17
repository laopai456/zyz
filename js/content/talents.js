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
  TIERS: ['白', '绿', '蓝', '紫', '金', '红', '七彩'],
  TIER_COLOR: ['#e6eaf4', '#7de89a', '#6ab4f0', '#c8a2ff', '#ffd166', '#ff6b81'],
  tierColor(tier) {                                // 七彩档流动光效：色相循环（每帧重画自带动画）；其余档静态
    if (tier === 6) return `hsl(${Math.floor(performance.now() / 12) % 360},85%,62%)`;
    return this.TIER_COLOR[tier] || '#ffe66d';
  },

  DATA: [
    // ---- 白阶（tier0）：基础战斗层数，随层指数爆发 ----
    // v = 卡面真数值函数（入参为深度倍率）：卡面显示本层/终关实际值，不再写死满层 promises
    { id: 1,  name: '利刃',     desc: '攻击提升-随层爆发',               tier: 0, max: 3,
      v: s => `攻击+${Math.round(10 * s)}%` },
    { id: 2,  name: '迅捷',     desc: '攻速提升-随层爆发',               tier: 0, max: 3,
      v: s => `攻速+${Math.round(6 * s)}%` },
    { id: 3,  name: '强体',     desc: '寿命上限 +1（可叠）',           tier: 0, max: 3,
      v: s => `寿命上限+${Math.max(1, Math.round(s))}` },
    { id: 10, name: '溅射',     desc: '普攻溅射周围妖物',                tier: 0, max: 2,
      v: s => `溅射${Math.round(15 * s)}%` },
    { id: 19, name: '连刃',     desc: '普攻有概率追击一段（60%伤害）',          tier: 0, max: 2,
      vfix: n => `追击+${Math.round(10 * n)}%` },
    // ---- 绿阶（tier1）：24层起发力 ----
    { id: 4,  name: '疾风步',   desc: '移速提升-后期爆发',             tier: 1, max: 2,
      v: s => `移速+${Math.round(10 * s)}%` },
    { id: 5,  name: '借寿',     desc: '击杀借寿-随层增长',             tier: 1, max: 3,
      v: s => `击杀回${Math.round(4 * s)}条命` },
    { id: 14, name: '灵力充沛', desc: '每层开始多得灵力',              tier: 1, max: 2,
      v: s => `每层+${Math.round(2 * s)}灵力` },
    { id: 15, name: '贪狼',     desc: '斩妖时生效',                    tier: 1, max: 2,
      vfix: n => `击杀功德+${Math.round(20 * n)}%` },
    { id: 18, name: '聚灵',     desc: '斩妖有概率+1灵力',              tier: 1, max: 2,
      vfix: n => `回灵概率+${Math.round(30 * n)}%` },
    // ---- 成长天赋（★ 随波蜕变：4/10/18/26 波四道坎，越往后越慢——和成长命格同管线） ----
    { id: 48, name: '狂刀', desc: '攻击随波蜕变', tier: 1, max: 1, growth: true,
      gnames: ['狂刀', '狂刀·二重', '狂刀·三重', '狂刀·极意', '禁忌·狂刀'],
      gvals: ['攻击 +3%', '攻击 +7%', '攻击 +13%', '攻击 +20%', '攻击 +30%'],
      gthresholds: [4, 10, 18, 26] },
    { id: 49, name: '铁壁', desc: '每波开始护盾回层-随波蜕变', tier: 1, max: 1, growth: true,
      gnames: ['铁壁', '铁壁·二重', '铁壁·三重', '铁壁·极意', '禁忌·铁壁'],
      gvals: ['每波开始，护盾+1层', '每波开始，护盾+1层', '每波开始，护盾+2层', '每波开始，护盾+2层', '每波开始，护盾+3层'],
      gthresholds: [4, 10, 18, 26] },
    { id: 50, name: '剑冢', desc: '冷却随波蜕变', tier: 1, max: 1, growth: true,
      gnames: ['剑冢', '剑冢·二重', '剑冢·三重', '剑冢·极意', '禁忌·剑冢'],
      gvals: ['冷却 -3%', '冷却 -8%', '冷却 -14%', '冷却 -21%', '冷却 -30%'],
      gthresholds: [4, 10, 18, 26] },
    { id: 51, name: '聚财', desc: '击杀功德随波蜕变', tier: 1, max: 1, growth: true,
      gnames: ['聚财', '聚财·二重', '聚财·三重', '聚财·极意', '禁忌·聚财'],
      gvals: ['击杀功德 +5%', '击杀功德 +12%', '击杀功德 +22%', '击杀功德 +35%', '击杀功德 +50%'],
      gthresholds: [4, 10, 18, 26] },
    { id: 52, name: '影足', desc: '移速随波蜕变', tier: 1, max: 1, growth: true,
      gnames: ['影足', '影足·二重', '影足·三重', '影足·极意', '禁忌·影足'],
      gvals: ['移速 +3%', '移速 +8%', '移速 +14%', '移速 +20%', '移速 +28%'],
      gthresholds: [4, 10, 18, 26] },
    { id: 53, name: '心火', desc: '寿命上限随波生长', tier: 1, max: 1, growth: true,
      gnames: ['心火', '心火·二重', '心火·三重', '心火·极意', '禁忌·心火'],
      gvals: ['寿命上限 +1', '寿命上限 +2', '寿命上限 +3', '寿命上限 +4', '寿命上限 +5'],   // 拿到手就 +1，之后每长一阶再 +1（2026-12-02 用户定；原首阶写「蓄势（寿命 +0）」，赵姐两轮盲测都看不懂是加了还是没加）
      gthresholds: [4, 10, 18, 26] },
    // ---- 蓝阶（tier2）：平缓成长 ----
    { id: 11, name: '铁骨',     desc: '每波开始，护盾+1层（可叠）',      tier: 2, max: 2 },
    { id: 13, name: '稳手',     desc: '清完一波时生效',                 tier: 2, max: 2,
      vfix: n => `波间奖励+${Math.round(30 * n)}%` },
    { id: 16, name: '药匣',     desc: '回春丹多补 1 条命',                 tier: 2, max: 1 },
    { id: 17, name: '妖骨',     desc: '寿命低于30%，每波开始护盾+2层',      tier: 2, max: 1 },
    // ---- 紫阶（tier3）：全程恒定 ----
    { id: 7,  name: '连斩',     desc: '击杀功德 +1',                     tier: 3, max: 1 },
    { id: 9,  name: '血怒',     desc: '寿命低于50%时伤害 +15%',              tier: 3, max: 1 },
    { id: 20, name: '荆棘',     desc: '挨打时刺伤攻击你的妖',                 tier: 3, max: 2,
      vfix: n => `反伤+${2 * n}点` },
    { id: 12, name: '余烬',     desc: '事件收益 +20%',                   tier: 3, max: 1 },   // 金降紫（2026-12-02 用户拍「余烬降」；心法共用池 紫 5/金 4/红 1）
    // ---- 金阶（tier4）：前期强，缓降 ----
    { id: 21, name: '杀阵',     desc: '击杀后1.5秒移速+15%',             tier: 4, max: 1 },
    { id: 22, name: '拾荒',     desc: '开宝箱时生效',                  tier: 4, max: 2,
      vfix: n => `宝箱功德+${Math.round(50 * n)}%` },
    // ---- 红阶（tier5）：基础值最高，收益递减，100层最难赢 ----
    { id: 23, name: '破军',     desc: '攻击大幅提升-前猛后缓',            tier: 5, max: 2,
      v: s => `攻击+${Math.round(25 * s)}%` },
    // ---- 职业本命线（cls 限定：仅该职业三选一入池；一色一条，深度曲线与共用池同构） ----
    // 道士·玄冰线：符击减速控场 + 灼烧火伤（冰火双符）
    { id: 30, name: '凝霜', desc: '符击减速妖物1.5秒',      tier: 0, max: 2, cls: 'taoist',
      v: s => `减速${Math.round((1 - Math.max(0.35, 0.75 - 0.08 * s)) * 100)}%` },
    { id: 31, name: '燃魂', desc: '灼烧跳伤提升',           tier: 1, max: 2, cls: 'taoist',
      v: s => `灼伤+${Math.round(30 * s)}%` },
    { id: 32, name: '朱砂', desc: '灼烧持续更久',           tier: 2, max: 2, cls: 'taoist',
      v: s => `灼烧+${(Math.round(s * 10) / 10).toFixed(1)}秒` },
    { id: 33, name: '五雷', desc: '撒火符20%落雷+1×攻',     tier: 3, max: 1, cls: 'taoist' },
    { id: 34, name: '焰灵', desc: '灼杀爆炸波及周身',       tier: 4, max: 1, cls: 'taoist' },
    { id: 35, name: '天师', desc: '灼烧可多层叠加',         tier: 5, max: 2, cls: 'taoist',
      v: s => `叠${1 + Math.floor(s)}层` },
    { id: 36, name: '凝气', desc: '符击减速更久',           tier: 1, max: 2, cls: 'taoist',
      vfix: n => `减速+${(Math.round(4 * n * 10) / 10).toFixed(1)}秒` },   // 心法体系批（2026-12-11）：救冰道「可见不可达」——新 id 不受 30-35 红线约束；生效点 room._chill，见到即止判据随批扩到 36
    // ---- 垃圾卡（赌感稀释：明弱/画饼/双刃。平民池 1/3 概率刷出——垃圾越多，金卡越香，读狗三红越诱人） ----
    { id: 60, name: '小功德', desc: '功德 +8', tier: 0, max: 99, junk: 'weak' },
    { id: 61, name: '磨刀', desc: '攻击 +1%', tier: 0, max: 99, junk: 'weak' },
    { id: 62, name: '小憩', desc: '灵力 +3', tier: 0, max: 99, junk: 'weak' },
    { id: 63, name: '天命所归', desc: '天道亲女儿，妖物绕行', tier: 4, max: 99, junk: 'pie' },   // 画饼：金阶卡面；实发=最后一关的妖王只剩 1 滴血（2026-12-05 用户拍「只有最后一关生效，BOSS 一滴血强制，牌面不揭晓」——卡面这句不动，生效点 Rogue.tianmingOneHp）
    { id: 64, name: '功德圆满', desc: '功德如山 - +88', tier: 4, max: 99, junk: 'pie' },         // 画饼：实发+8
    { id: 65, name: '富甲一方', desc: '财源滚滚来', tier: 4, max: 99, junk: 'pie' },             // 画饼：实发+3
    { id: 66, name: '豁出去', desc: '攻击 +40%，寿命只剩 1 条命', tier: 3, max: 99, junk: 'edge' },
    { id: 67, name: '破釜沉舟', desc: '攻击 +25%，寿命上限 -3', tier: 3, max: 99, junk: 'edge', capCut: 3 },
    { id: 68, name: '借东风', desc: '移速 +30%，冷却 +30%', tier: 3, max: 99, junk: 'edge' },
    // ---- 反制系（v9.1 词缀妖控场压力的对策位） ----
    { id: 70, name: '净符', desc: '受控时长减半（叠2次减75%，最低25%）', tier: 0, max: 2 },
    { id: 71, name: '金身', desc: '每波第一次受控无效', tier: 4, max: 1 },
    { id: 72, name: '破甲', desc: '高防妖的减伤对你失效', tier: 3, max: 1 },
    { id: 73, name: '虚弱符', desc: '命中的妖移速 -15%，叠3层', tier: 1, max: 1 },
    // ---- 动态系（每关随机激活一条未拥有天赋，本关有效） ----
    { id: 74, name: '随缘', desc: '每关随机激活一条心法（白绿蓝里挑一，本关有效）', tier: 4, max: 1 },
    { id: 75, name: '命硬', desc: '寿命上限 +3/层（邪修、仙二代限定）', tier: 6, max: 2, modes: ['lever', 'whale'],
      v: s => `寿命上限+${Math.round(3 * s)}` },   // 七彩首条：命是赌本，氪佬吃复活的肉盾盘
    // ---- 转职系天赋（branch 限定：一转后入池，系内三流派共用） ----
    { id: 42, name: '敕令', desc: '技能伤害 +20%',             tier: 3, max: 1, branch: 'fu' },
    { id: 43, name: '符阵', desc: '技能范围+25%',             tier: 4, max: 1, branch: 'fu' },
    { id: 44, name: '万法归一', desc: '技能冷却 -25%',         tier: 5, max: 1, branch: 'fu' },
    { id: 45, name: '养鬼', desc: '鬼仆伤害 +30%',             tier: 3, max: 1, branch: 'gui' },
    { id: 46, name: '尸变', desc: '鬼仆抗打 +60%',             tier: 4, max: 1, branch: 'gui' },
    { id: 47, name: '役鬼通神', desc: '鬼仆上限 +1',           tier: 5, max: 1, branch: 'gui' },
    // ---- 心法体系批新卡（2026-12-11 拍板，批2 技能线 4 张 + 批3 扩线 3 张；id 无冲突；36-41/76-79 段位已由攻击形式九件批启用（见下段），红阶 0 张=「全池仅两张」不破）----
    // 票权同池口径 ~10%（88/879.2，审读修正）：每 10 张真实卡 1 件新体系件，能感知不刷屏
    { id: 80, name: '灵海', desc: '灵力上限提升',           tier: 3, max: 2,
      vfix: n => `灵力上限+${12 * n}` },                   // 挂载点 Rogue.shenliCap：+12/层（选后总量+24）
    { id: 81, name: '鲸吞', desc: '斩妖时生效',             tier: 2, max: 2,
      vfix: n => `击杀回灵+${n}` },                        // 挂载点 Rogue.gainKill：击杀回灵+1/层（血祭减半照吃，口径顺）
    { id: 82, name: '满溢', desc: '单次技能杀妖回得更多',    tier: 4, max: 1,
      vfix: () => `技能杀妖回灵上限+5` },                  // 相对写法（2.1 裁决：写+5不写「提升至10」）；挂载点 room._skillSlLeft=Talents.skillKillCap
    { id: 83, name: '符爆', desc: '撒火符可暴击（双倍伤害）', tier: 3, max: 1,
      vfix: n => `技能暴击+${15 * n}%` },                  // 挂载点 room._skillDetonate _rollCrit：(S.crit||0)+0.15×count(83)；2026-12-11 拍板：技能线满配快侧超带 20→15
    { id: 84, name: '凛冬', desc: '对减速或冻结的妖伤害+20%', tier: 3, max: 1 },   // 冰线体系件（挂 SYS.bing 计数；不带 cls=不入符系本命「见到即止」口径，那条线按拍板只到 36）——挂载点 room._dealDamage 新乘区（与寒髓 1.25 独立叠乘）
    { id: 85, name: '雷枢', desc: '落雷伤害+50%',           tier: 2, max: 1 },   // 雷线体系件（挂 SYS.lei 计数，同上不带 cls）——挂载点 room._skillDetonate 五雷落雷 ×1.5
    { id: 86, name: '香火情', desc: '透支利息改扣功德 - 100功德抵1条命', tier: 3, max: 1, modes: ['lever'] },   // 财·邪修（批3钩子b 唯一载体，招财觉醒不重复送=双门去一）；挂载点 room._debtInterest
    // ---- 攻击形式九件（2026-12-11 拍板全落，成稿 out/攻击形式选型-讨论稿.md §4/§7；全部邪修专属，香火情 86 同款门槛；红阶 0 张不破）----
    // 常数全挂 CONFIG.ATTACK_FORMS；斩杀入财道、罡风入命道（两线第一次有攻击身份），余七件独立不进任何 SYS 线、不参与觉醒计数；
    // 卡面值行照 §7 词单逐字落（3层印/1.5倍攻/寿命上限2%/寿命低于20%/0.5倍攻/40%/30%/每刀+10%最多5层/毒每秒掉血）
    { id: 76, name: '烙印', desc: '命中烙1层印，印满3层炸一圈1.5倍攻', tier: 3, max: 1, modes: ['lever'] },   // 挂载点 room._brandHit（普攻主刀/技能直接命中两处叠印；罡风/毒 tick 不叠——拍板）
    { id: 77, name: '连击', desc: '连着打同一只妖，伤害逐刀提升', tier: 0, max: 2, modes: ['lever'],
      vfix: n => `每刀+${Math.round(10 * n)}%最多5层` },              // 挂载点 room._attackMob 主刀乘区（房上 _comboRef/_comboN，换目标重数）
    { id: 78, name: '以毒攻毒', desc: '普攻附带毒素（3秒每秒掉血）- 对带毒的妖伤害+20%', tier: 3, max: 1, modes: ['lever'] },   // 挂载点 room._attackMob 附毒 + 主刀/_skillDetonate 两处 +20% 乘区
    { id: 79, name: '剑气', desc: '普攻贯穿目标身后一条线，线上妖吃40%', tier: 2, max: 1, modes: ['lever'] },   // 挂载点 room._jianqi（垂距与身后判据在 CONFIG.ATTACK_FORMS）
    { id: 37, name: '顺劈', desc: '普攻劈前方扇形，扇内妖吃30%', tier: 0, max: 2, modes: ['lever'],
      vfix: n => `扇内妖吃${Math.round(30 * n)}%` },                  // 挂载点 room._shunpi（前方约90°扇形，半径=普攻范围）
    { id: 38, name: '罡风', desc: '周身妖每秒受0.5倍攻', tier: 3, max: 1, modes: ['lever'] },   // 命·邪修（命线第一次有攻击身份）；挂载点 room._gangwindTick（每秒 tick 正常走 _dealDamage 击杀链）
    { id: 39, name: '斩杀', desc: '普攻直接斩杀寿命低于20%的妖，斩杀功德+30%', tier: 3, max: 1, modes: ['lever'] },   // 财·邪修（财线第一次有攻击身份）；挂载点 room._tryExec（妖王/守关精英不吃）+ Rogue.gainKill 功德乘区
    { id: 40, name: '刮骨', desc: '攻击附带妖寿命上限2%的伤害', tier: 2, max: 1, modes: ['lever'] },   // 挂载点 room._guaguHit（普攻主刀/技能直接命中/烙印爆炸三处；妖王守关全额——拍板不减半）
    { id: 41, name: '破盾', desc: '攻击无视妖盾直扣本体', tier: 0, max: 1, modes: ['lever'] },   // 挂载点 room._dealDamage 妖盾减伤闸（带盾妖 shieldT>0 时不再对半）
  ],
  CLS_TAG: { taoist: '符' },
  FILLER: { id: 0, name: '香火缘', desc: '功德 +30', max: 99 },

  // ---- 体系 SYS 总表（批1-6 合流版：两套 API 归一，同时供卡面缀/行囊计数/觉醒判定三处用，审读§1.6）----
  // 计数口径=心法+功法+转职流派按「种类」合算（利刃×3=1件）；n=觉醒门槛（刃道单例外 4——11 件心法，N=3 会人人第 2-3 手觉醒；雷 2；余线 3，讨论稿 5.2 唯一被动清单）
  // 线名只出现在觉醒弹窗/浮字/行囊置顶三处；卡面缀用 sys 单字（2.3 裁决：不用线名，「万法」与卡「万法归一」同族）；鬼线整批随批4 可砍不上表
  SYS: {
    huo: { sys: '火', name: '火道', awaken: '燎原', color: '#ff7043', n: 3,
      tids: [31, 32, 34, 35], gongfa: ['guihuo'], branch: ['longhu'],
      pass: '烧死的妖爆炸0.6倍攻（持焰灵0.9倍、范围更大）；延烧点燃不重置灼烧时长' },
    bing: { sys: '冰', name: '冰道', awaken: '冰葬', color: '#6ab4f0', n: 3,
      tids: [30, 36, 84], gongfa: ['hansui', 'bingpo', 'dizhen'], branch: ['beiming'],
      pass: '冻结或定身中的妖被杀时碎裂：炸0.8倍攻，命中的妖减速60%持续1.5秒' },
    lei: { sys: '雷', name: '雷道', awaken: '雷链', color: '#c8a2ff', n: 2,
      tids: [33, 85], gongfa: ['lianzhu'], branch: ['tianshi'],
      pass: '五雷落雷向最近的妖弹跳，弹跳伤害为落雷的60%，最多弹3跳' },
    ren: { sys: '刃', name: '刃道', awaken: '剑意', color: '#e6eaf4', n: 4,
      tids: [1, 2, 10, 19, 9, 23, 48, 50, 21, 72], gongfa: ['jianmang'], branch: [],
      pass: '溅射、追击、剑芒互为触发源：被溅射过的妖本波追击率+50%，追击触发溅射，剑芒弹射目标同吃溅射标记' },
    shu: { sys: '术', name: '术道', awaken: '法力洪流', color: '#ffd166', n: 3,
      tids: [14, 18, 42, 43, 44, 80, 81, 82, 83], gongfa: ['jianxin', 'yushuang', 'sanwei'], branch: [],
      pass: '技能杀妖回灵上限×2（乘当前值）；觉醒当场返还10灵力' },
    dun: { sys: '盾', name: '盾道', awaken: '以盾为刃', color: '#7de89a', n: 3,
      tids: [20, 11, 17, 49], gongfa: ['jinzhao', 'jiali', 'guixi'], branch: [],
      pass: '护盾存在时技能伤害+20%；反伤改走伤害结算链（可暴击、可点燃）；盾破瞬间炸一圈（1倍攻）' },
    cai: { sys: '财', name: '财道', awaken: '招财', color: '#ffe66d', n: 3,
      tids: [15, 51, 22, 12, 7, 13, 86, 39], gongfa: [], branch: [],   // 攻击形式批（2026-12-11 拍板）：斩杀 39 入财道=财线第一次有攻击身份
      pass: '每波开始斩妖功德+60%，持续到本波首次挨打' },
    ming: { sys: '命', name: '命道', awaken: '向死而生', color: '#ff6b81', n: 3,
      tids: [3, 5, 53, 16, 75, 38], gongfa: ['tuna', 'shixue', 'xueji'], branch: [],   // 攻击形式批：罡风 38 入命道=命线第一次有攻击身份（低血+25%乘区吃得到 tick）
      pass: '寿命低于30%时伤害+25%、每波开始护盾+2' },
  },
  _sysMap: null, _gSysMap: null,
  sysOf(id) {                                          // 卡 id → 线 key（卡面阶名缀用）
    if (!this._sysMap) {
      this._sysMap = {};
      for (const k in this.SYS) for (const tid of this.SYS[k].tids) this._sysMap[tid] = k;
    }
    return this._sysMap[id] || null;
  },
  gongfaSys(key) {                                     // 功法 key → 线 key（功法名缀用）
    if (!this._gSysMap) {
      this._gSysMap = {};
      for (const k in this.SYS) for (const g of this.SYS[k].gongfa) this._gSysMap[g] = k;
    }
    return this._gSysMap[key] || null;
  },
  sysCount(run, key) {                                 // 读数函数：种类合算（心法+功法+转职流派，利刃×3=1件）；随缘临时心法计入（count 口径）
    const S = this.SYS[key];
    if (!S || !run) return 0;
    let n = 0;
    for (const id of S.tids) if (this.count(run, id) > 0) n++;
    for (const g of S.gongfa) if (Events.has(run, g)) n++;
    for (const b of S.branch) if (run.branch1 === 'fu' && run.branch2 === b) n++;
    return n;
  },
  // 帽阶梯（讨论稿 2.1 四态）：5（现底盘）→ +2（术道觉醒前台阶：持有术道系件即抬，5→7）→ +5（新卡满溢，相对写法）→ ×2（法力洪流觉醒，乘当前值）
  // 帽本身永不废除（2026-12-09 用户拍防怪海永动闸）；取值点 room._skillDetonate（原 room.js:1466）
  skillKillCap(run) {
    const lit = this.sysCount(run, 'shu') >= 1;
    const awake = !!(run._awakened && run._awakened.shu);
    return (CONFIG.ROGUE.SKILL_KILL_SHENLI_CAP + (lit ? 2 : 0) + 5 * this.count(run, 82)) * (awake ? 2 : 1);
  },
  _sysCheck(run) {                                     // 觉醒判定挂 onPick 后（批2）：达标→置缓存+入队，房间台空时弹窗（台空消费在 room.update）
    for (const k in this.SYS) {
      const S = this.SYS[k];
      if (!S.n) continue;                              // 门槛 0=只计数不成形（本表现无此线，留作开关）
      if (run._awakened && run._awakened[k]) continue;
      if (this.sysCount(run, k) >= S.n) {
        run._awakened = run._awakened || {};
        run._awakened[k] = true;
        run._awakenQ = run._awakenQ || [];
        run._awakenQ.push(k);                          // 局内一次性事件不落盘，每局重新养
      }
    }
  },

  byId(id) { return this.DATA.find(t => t.id === id); },

  // 成长天赋：当前阶段（0=绿…4=红），由已过波数对阈值数出来（和成长命格同一套坎：4/10/18/26）
  gstage(r, id) {
    const t = this.byId(id);
    if (!t || !t.growth) return 0;
    let s = 0;
    for (const th of t.gthresholds) if (r && r.wave >= th) s++;
    return s;
  },
  // 抽卡/展示视图：成长天赋返回当前阶段的 name/tier/desc
  tview(t, r) {
    if (!t.growth) return t;
    const s = this.gstage(r, t.id);
    return { ...t, tier: 1 + s, name: t.gnames[s], desc: t.gvals[s] };
  },

  // ---- 卡面真数值：本层/终关实际收益（无 v/vfix 的天赋为定值，desc 即实值不骗人） ----
  // 显示的是「选了之后」的总量（当前层数+1），和实际生效的 stack() 同一个公式——
  // 原先只传每层倍率，利刃叠到第3层卡面仍写第1层的数，玩家会严重低估叠加价值（2026-12-02 实测）
  // vfix（2026-12-10 拍板）：可叠定值卡的平级钩子，入参 n=选后总层数（与 v 的 count+1 同语义），不走深度曲线，
  //   值=各自公式自贡献（荆棘不含铁蒺藜、贪狼不含装备命格乘区、稳手不含心魔誓言——词单14「仅天赋自贡献」）；
  //   curMode=行囊查询的「当前层数」口径（卡面默认选后总量 count+1，行囊直接复用会系统性超报一层——2026-12-10 审读口径坑）
  cardText(t, run, curMode) {
    if (!run) return null;
    if (t.vfix) return [t.vfix(this.count(run, t.id) + 1)];
    if (!t.v) return null;
    const H = this.horizon(run);
    const n = this.count(run, t.id) + (curMode ? 0 : 1);   // 拿后总层数：卡面说总量，不说增量
    const cur = t.v(this.depth(t, run.layer || 1, H) * n);
    const fin = t.v(this.depth(t, H, H) * n);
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
      case 6: return 1.0;                                          // 七彩：恒定（心数要可预期，不随层漂）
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

  count(run, id) { return (run.talents[id] || 0) + (run._tempTalent === id ? 1 : 0); },   // 随缘：临时天赋计入生效数
  add(run, id) {
    if (id === 0) { run.merit += 30; return; }
    run.talents[id] = (run.talents[id] || 0) + 1;
  },

  // 三选一：按品阶加权抽（同次不重复；未达上限的已解锁天赋入池，职业本命/系天赋按限定过滤；不足用香火缘填充）
  // 档位开门（2026-12-02 用户令，命格同一把尺）：白绿蓝开局全有，紫/金/红打过关底妖王逐档解锁（Save.tierOpen）——
  //   原先查的是手写名单 BASE_TALENTS，名单写定后新加的 26 张心法（成长心法/破军/净符/铁骨…）一张都进不了池
  // 垃圾稀释：第 2/3 张有 1/3 概率刷垃圾卡（明弱/画饼/双刃）——垃圾越多金卡越香，读狗三红越诱人；
  //   首手免垃圾（2026-12-10 拍板）：第一手是学习密度最高的一手，整手不掷垃圾（学而不厌的补抽第 4 卡同属首手、同免）
  draw3(run) {
    const pool = this.DATA.filter(t =>
      (t.junk || t.branch || Save.tierOpen(t.tier)) && this.count(run, t.id) < t.max &&   // 转职系天赋只认转职、不设档位门（转职本身就是要让人看见的奖励）
      (!t.cls || t.cls === run.cls) && (!t.branch || t.branch === run.branch1) &&
      (!t.eliteOnly || run.layer >= CONFIG.diffOf(run).curve.eliteAt) &&
      (!t.modes || t.modes.includes(run.mode)) &&   // 模式限定天赋：七彩命硬只进读狗/氪佬池
      (!t.capCut || this.maxHp(run) > t.capCut));   // 上限不够扣不上桌（用户拍A 2026-11-27）：破釜沉舟-3在寿命上限≤3时=空代价，不进池（含垃圾稀释路径，同一pool）
    const firstHand = !Object.keys(run.talents).length;   // 首手判据=一条心法都还没拿（首手内连升/学而不厌的后续 draw3 同判）
    const fuFirst = !run.trial && firstHand && !Save.data.unlocks.fuFirstHandDone;   // 存档首局豁免窗口：本命硬保底保留现状一次（教学锚点最需要的地方），过后落盘置真走新规
    const picks = [];
    let guard = 0;
    while (picks.length < 3 && pool.length && guard++ < 12) {
      if (picks.length > 0 && !firstHand && Math.random() < 0.33) {   // 垃圾稀释（首张保底位不出垃圾；首手整手免——2026-12-10 拍板）
        const junk = pool.filter(t => t.junk);
        if (junk.length) { picks.push(U.pick(junk)); continue; }
      }
      const bag = pool.filter(t => !t.junk && !picks.includes(t));
      if (!bag.length) break;
      const ws = bag.map(t => CONFIG.ROGUE.TALENT_TIER_W[t.tier]);
      let x = Math.random() * ws.reduce((a, b) => a + b, 0), idx = 0;
      for (let i = 0; i < bag.length; i++) { x -= ws[i]; if (x <= 0) { idx = i; break; } }
      picks.push(bag.splice(idx, 1)[0]);
    }
    // 刚解锁那一档掷定的心法（2026-12-02 用户「解锁都提示」）：三选一必出它，放在首张位——
    // 垃圾稀释只碰第 2/3 张、本命线保底换的是末张，都碰不到它；试炼局不消耗这次保底。
    // 同局连破两档不再互相覆盖（2026-12-10 拍板⑪）：掷定全进 freshQ 队列，逐手逐张兑现（任一手都吃，每张都弹「已解锁新心法」）；
    // 队列空了退回旧 freshTalent 单值字段且保持现状语义（只在首手兑，旧档兼容）；消费即清，语义与现状「清存档+置 _freshTalentShown」一致
    const uq = Save.data.unlocks;
    const qTop = (uq.freshQ && uq.freshQ.length) ? uq.freshQ[0] : 0;
    const ftId = qTop || (firstHand ? uq.freshTalent : 0);
    const ft = !run.trial && ftId ? this.byId(ftId) : null;
    if (ft && pool.includes(ft)) {
      const i = picks.indexOf(ft);
      if (i < 0) picks[0] = ft; else if (i > 0) { picks[i] = picks[0]; picks[0] = ft; }
      if (qTop) { uq.freshQ.shift(); if (!uq.freshQ.length) uq.freshTalent = 0; }   // 队尾吃空顺手清镜像字段，防旧字段二次兑现
      else uq.freshTalent = 0;
      Save.saveUnlocks();                                       // 兑现过了才清
      run._freshTalentShown = ft.id;                            // 弹窗据此报一句「已解锁新心法」（room.update 建弹窗时取走）
    }
    // 开局保底本命线（2026-12-10 拍板改「见到即止」）：
    //   首手只在存档首局豁免窗口内保留现状硬塞（教学锚点），freshTalent 在场的手让位（解锁必见到优先，拍板去重⑨）；
    //   其余首手不硬塞；第二手起本局还没见过符系卡面（_fuSeen）才末槽补一条，见到即止（一局至多兑现一次）；
    //   兜底：六符全满 cp 为空=落空不补偿（与现状保底语义一致）
    let fuSlot = -1;                                            // 本命补抽占的槽位（防与转职保底互踩，见下）
    if (firstHand) {
      if (fuFirst && !ft && !picks.some(p => p.cls === run.cls)) {
        const cp = this.DATA.filter(t => t.cls === run.cls &&
          Save.tierOpen(t.tier) && this.count(run, t.id) < t.max);
        if (cp.length) picks.length ? picks[picks.length - 1] = U.pick(cp) : picks.push(U.pick(cp));
      }
    } else if (!run._fuSeen && !picks.some(p => p.cls === run.cls)) {
      const cp = this.DATA.filter(t => t.cls === run.cls &&
        Save.tierOpen(t.tier) && this.count(run, t.id) < t.max);
      if (cp.length) {
        if (picks.length) { fuSlot = picks.length - 1; picks[fuSlot] = U.pick(cp); }
        else { picks.push(U.pick(cp)); fuSlot = 0; }
      }
    }
    // 转职保底：转职后三选一必含一条本系天赋（有得选时）——转职要"看得见"。
    //   落位互踩防护（2026-12-10 拍板⑩：转职保底本身不改案，只别踩坏本命保底）：默认末槽（现状语义）；
    //   fu 补抽刚占的槽让位（退一位）；本命「见到即止」还没兑现的手（_fuSeen 未立）不把在场符卡刷掉；
    //   都退无可退就追加一条（后面 FILLER 只补空位，不会覆盖）
    if (run.branch1 && !picks.some(p => p.branch === run.branch1)) {
      const bp = this.DATA.filter(t => t.branch === run.branch1 && this.count(run, t.id) < t.max);
      if (bp.length) {
        const cands = [];
        if (picks.length) cands.push(picks.length - 1);
        if (picks.length > 1) cands.push(picks.length - 2);
        cands.push(picks.length);                     // 追加位
        let slot = -2;
        for (const s of cands) {
          if (s === fuSlot) continue;                 // fu 刚落的槽：换位
          if (s < picks.length && !run._fuSeen && picks[s].cls === run.cls) continue;   // 符卡在场且保底未兑现：别刷掉
          slot = s; break;
        }
        if (slot >= 0 && slot < picks.length) picks[slot] = U.pick(bp);
        else picks.push(U.pick(bp));
      }
    }
    while (picks.length < 3) picks.push(this.FILLER);
    // 「见到」口径=卡面曝光即算（2026-12-10 拍板⑬）：picks 里出现任一符系卡（id30-36：自然出现/freshTalent/本命补抽都算；36=凝气随批3 扩进口径，
    // 否则「见到即止」对凝气失效=本命保底多空转——案甲§8 落地细节）就记已见，不要求选中
    if (!run._fuSeen && picks.some(p => p.id >= 30 && p.id <= 36)) run._fuSeen = true;
    // 存档首局豁免只此一次：首手组完即置真落盘，下一个存档局的首手起走「见到即止」新规
    if (fuFirst) { Save.data.unlocks.fuFirstHandDone = 1; Save.saveUnlocks(); }
    return picks;
  },

  // ---- 属性/战斗修饰统一出口（room/battle 均从这里取；装备词缀与开局命格在此并入） ----
  atkMult(run)      {
    let m = (1 + 0.10 * this.stack(run, 1)) * (Events.has(run, 'chiyang') ? 1.12 : 1) * (1 + (Equip.stats(run).atkPct || 0) / 100) * Origins.atkMult(run);
    if (this.count(run, 61)) m *= 1.01;                         // 磨刀（垃圾）
    if (this.count(run, 66)) m *= 1.4;                          // 押上全部（双刃）
    if (this.count(run, 67)) m *= 1.25;                         // 破釜沉舟（双刃）
    if (this.count(run, 48)) m *= [1.03, 1.07, 1.13, 1.2, 1.3][this.gstage(run, 48)];   // 狂刀（成长）
    return m;
  },
  atkIntMult(run)   {
    const cut = Math.min(0.7, 0.06 * this.stack(run, 2));
    return (1 - cut) * (1 + (Equip.stats(run).atkIntPct || 0) / 100);
  },
  speedMult(run)    {
    let m = (1 + 0.10 * this.stack(run, 4)) * (Events.has(run, 'yufeng') ? 1.15 : 1) * (1 + (Equip.stats(run).speedPct || 0) / 100) * Origins.speedMult(run);
    if (this.count(run, 21) > 0 && run._slaughterT && performance.now() - run._slaughterT < 1500) m *= 1.15;   // 杀阵
    if (run._shenxingLayer === run.layer) m *= 1.2;              // 神行符：本关+20%，跨关自动失效
    m *= 1 - (Equip.stats(run).yaoSpeed || 0) / 100;             // 妖咒反噬：移速-%
    if (this.count(run, 52)) m *= [1.03, 1.08, 1.14, 1.2, 1.28][this.gstage(run, 52)];   // 影足（成长）——疾影已并入 Origins.speedMult，不再二次相乘（2026-12-10 修平方）
    if (this.count(run, 68)) m *= 1.3;                          // 借东风（双刃）
    return m;
  },
  vampHeal(run)     { return Math.round(4 * this.stack(run, 5)) + (Equip.stats(run).vamp || 0) + Origins.vamp(run); },
  eliteSlashCut(run){ return 0; },                                // 磨刀已退役（消消下架），槽位保留防旧引用
  cascadeBonus(run) { return 1 + this.count(run, 7); },
  ultAddUses(run)   { return 0; },                                // 大招大师已退役（精英房下架）
  bloodRage(run)    { return this.count(run, 9) > 0; },
  splashMult(run)   { const c = this.count(run, 10); return c > 0 ? (0.15 + 0.15 * (c - 1)) * this.depth(this.byId(10), run.layer, this.horizon(run)) : 0; },
  burnTurns(run)    { return CONFIG.BATTLE.BURN_TURNS + Math.floor(this.stack(run, 12)); },
  priestErrBonus(run){ return 3 * this.stack(run, 13); },
  layerShenli(run)  { return Math.max(0, Math.round(2 * this.stack(run, 14))) + Origins.layerShenli(run) + (Equip.stats(run).trLayerShenli || 0); },   // 尾段=宝物·长命锁（2026-12-09 一物一效）
  cdMult(run)       {
    let m = (Events.has(run, 'jianxin') ? 0.7 : 1) * (1 - (Equip.stats(run).cdPct || 0) / 100) * Origins.cdMult(run) * (1 + (Equip.stats(run).yaoCd || 0) / 100);   // 剑心通明/剑冢悟剑；妖咒反噬冷却+%
    if (this.count(run, 50)) m *= [0.97, 0.92, 0.86, 0.79, 0.7][this.gstage(run, 50)];   // 剑冢（成长）
    if (this.count(run, 68)) m *= 1.3;                          // 借东风（双刃反噬）
    return m;
  },
  thorn(run)        { return 2 * this.count(run, 20) + (Equip.stats(run).trThorn || 0); },   // 尾段=宝物·铁蒺藜（2026-12-09）
  evMult(r) {                                                     // 余烬（借壳）+20%/层；祸福相依×2、不得闲×0.5（事件系收益乘区）
    let m = 1 + 0.2 * this.count(r, 12);
    if (Origins.has(r, 'huofu')) m *= 2;
    if (Origins.has(r, 'budexian')) m *= 0.5;
    if (Origins.has(r, 'sancai')) m *= 2;                         // 散财：散掉一半身家，换事事翻倍
    if (Origins.has(r, 'fuzhongG')) m *= [1.05, 1.12, 1.2, 1.3, 1.45][Origins.gstage(r, 'fuzhongG')];   // 福种（成长命格）：功德获取 +% 随蜕变放大
    return m;
  },

  // ---- 反制系（词缀妖控场的对策位） ----
  // 受控时长乘区：净符0.5^n × 装备抗性 × 命格不坏金身0.5，下限0.25（永远留一点控）
  ccCutMult(run) {
    let m = Math.pow(0.5, this.count(run, 70)) * (1 - (Equip.stats(run).ccRes || 0) / 100);
    if (Origins.has(run, 'buhua')) m *= 0.5;
    return Math.max(0.25, Math.min(1, m));
  },
  goldenStance(run) { return this.count(run, 71) > 0; },        // 金身：每波第一次受控无效
  armorPierce(run)  { return this.count(run, 72) > 0; },        // 破甲：无视高防减伤
  weakOnHit(run)    { return this.count(run, 73) > 0; },        // 虚弱符：命中减速叠层
  tempOn(run)       { return this.count(run, 74) > 0; },        // 随缘：每关随机激活一条天赋

  // ---- 护盾（2026-11-27 用户拍：减伤类词条在1心制下全空，整批转护盾；1层盾=挡1条命） ----
  shieldCap(run)    { return Math.floor(this.maxHp(run) / 2); },   // 盾顶=寿命上限一半（用户拍3）
  waveShield(run)   {                                              // 每波开始回盾量（用户拍1B）
    let n = 0;
    if (Origins.has(run, 'tiegu')) n += 1;                         // 命格·铁骨凡胎
    if (this.count(run, 11)) n += this.count(run, 11);             // 天赋·铁骨：+1层/层
    if (this.count(run, 17) > 0 && run.hp < this.maxHp(run) * 0.3) n += 2;   // 天赋·妖骨：寿命<30% +2层
    if (run._awakened && run._awakened.ming && run.hp < this.maxHp(run) * 0.3) n += 2;   // 向死而生（命道觉醒，批3）：寿命<30% 每波开始护盾+2（阈值族对齐妖骨 30%）
    if (this.count(run, 49)) n += [1, 1, 2, 2, 3][this.gstage(run, 49)];     // 天赋·铁壁（成长）
    n += (Equip.stats(run).trWaveShield || 0);                     // 宝物·舍利子（2026-12-09 一物一效）
    return n;
  },

  // ---- 职业本命线钩子（cls 限定天赋的战斗出口；room 各手势/技能处取用） ----
  chillMult(run)    { return this.count(run, 30) > 0 ? Math.max(0.35, 1 - 0.25 - 0.08 * this.stack(run, 30)) : 1; },   // 凝霜：减速后移速倍率

  // 拾取即时生效的部分（其余在战斗中按需读取）
  onPick(run, id) {
    const tPick = this.byId(id);
    if (run._pureWhite && tPick && tPick.tier > 0) run._pureWhite = false;   // 纯白彩蛋口径（2026-12-11 拍）：选到非白阶心法当场破功；垃圾卡 tier0=算白不破
    const mhBefore = this.maxHp(run);
    this.add(run, id);
    if (id === 3 || id === 75 || id === 53) {         // 强体/命硬/心火：只补上限差值（血是押注本金，白送回满口已封）；心火拿到手当场多命（2026-12-02 用户拍「加」：卡面写 +几就当场多几条命，之后蜕变照旧只涨上限）
      const gain = this.maxHp(run) - mhBefore;
      if (gain > 0) run.hp = Math.min(this.maxHp(run), run.hp + gain);
    }
    if (id === 60) run.merit += 8;                    // 小功德（垃圾·明弱）
    if (id === 62) run.shenli = Math.min(Rogue.shenliCap(run), run.shenli + 3);   // 小憩（垃圾·明弱）
    if (id === 64) run.merit += 8;                    // 功德圆满（画饼：卡面写88，实发8）
    if (id === 65) run.merit += 3;                    // 富甲一方（画饼：实发3）
    if (id === 66) run.hp = 1;                        // 押上全部（双刃）：梭哈到只剩1心
    if (id === 67) run.hp = Math.min(run.hp, this.maxHp(run));   // 破釜沉舟（双刃）：上限-3跟着掉命，不白送
    this._sysCheck(run);                              // 觉醒判定挂 onPick 后（批2）：达标→置缓存+入队（房间台空时弹窗；卸卡不存在=无需撤销）
  },
  maxHp(run) {
    return Origins.has(run, 'juebieshi') ? 1 : this.maxHpRaw(run);   // 诀别诗（2026-12-17）：上限锁1——多余心只进折算不进血条；破釜沉舟上限闸/回血/妖王回满/升级补心全被这道钳到1，各处自动不用改
  },
  maxHpRaw(run) {
    const eq = Equip.stats(run);
    const loanCut = run.contract === 'loan' ? CONFIG.ROGUE.CONTRACTS.loan.maxHpNow + Math.max(0, run.layer - 2) * CONFIG.ROGUE.CONTRACTS.loan.maxHpPerLayer : 0;   // 借据：签时-5上限，进第N关再-(N-2)（用户定：上限没了借寿借不回来）
    const dangchuCut = Math.floor((run._dangchu || 0) / CONFIG.DANGCHU_BITE);   // 丹固醇：每嗑满5颗上限-1（类固醇副作用，2026-12-15 用户拍）
    return Math.max(1, Math.round((CONFIG.ROGUE.MODES[run.mode].hearts + run.maxHpBonus + (this.count(run, 3) ? Math.max(1, Math.round(this.stack(run, 3))) : 0) + (Events.has(run, 'jingang') ? 2 : 0) + Origins.hpFlat(run) + (this.count(run, 53) ? this.gstage(run, 53) + 1 : 0) + 3 * this.stack(run, 75) - loanCut - dangchuCut - 3 * this.count(run, 67)) * (1 - (eq.yaoMaxHpCut || 0) / 100)));   // v9.5：基础心=难度分化；强体+1心/层，金刚+2心，心火（成长）拿到手+1心、随波再+心（2026-12-02 用户定，原首阶+0），命硬+3心/层（七彩·读狗氪佬限定）；破釜沉舟-3（1心制下受伤+%是空代价，2026-11-27改真代价）；下限1；强体选过至少算 +1（2026-12-02 用户令修：凡间第1-2关选第一张，卡面写寿命+1、上限实际 10→10——乘出来的数不到半条被四舍五入吃掉；现在和卡面 cardText 同一个公式 Math.max(1, round(stack))）；eq.hpFlat 退役（12-04 用户拍「装备不能给寿命」，装备盾改耐久掉了不回）
  },
  atk(run) {
    let a = heroAtk(run.cls, run.lv) * this.atkMult(run);   // 破铜已并入 Origins.atkMult（2026-12-10 修平方乘算：卡面+28%就是+28%，不再二次相乘）
    if (this.bloodRage(run) && run.hp < this.maxHp(run) * 0.5) a *= 1.15;
    a *= 1 + 0.25 * this.stack(run, 23);              // 破军（红）：基础值高，随深度衰减
    const md = CONFIG.ROGUE.MODES[run.mode];
    if (md && md.atkMult) a *= md.atkMult;            // 档位刀补（读狗2.5×：妖物2×血，刀跟着翻，技能/斩杀全 inherit——2026-12-04 血墙从15×降到2×）
    if (run._zhuxingWave === run.wave) a *= 1.25;     // 壮行酒：本波+25%，跨波自动失效
    return Math.round(a);
  },
};
