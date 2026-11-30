// ============================================================
// 开局命格：每次开 run 抽三选一（六档品阶加权），整局生效
// 凡命(白)/灵命(绿)/玄命(蓝)/异命(紫)/仙命(金)/禁忌命(红)
// 玄命以上需功德在参悟屏解锁
// 效果出口供 Talents / Events / Rogue 组合
// ============================================================
const Origins = {
  TIERS: ['凡命', '灵命', '玄命', '异命', '仙命', '禁忌命'],
  TIER_COLOR: ['#e6eaf4', '#7de89a', '#6ab4f0', '#c8a2ff', '#ffd166', '#ff6b81'],
  SHIGU_DPS: [2, 4, 8, 14, 24],                     // 蚀骨蛊五阶：每秒蚀毒伤害（对 thresholds 4/10/18/26）
  XJ_KILLS: [8, 6, 5, 4, 3],                        // 血晶五阶：每杀X只护盾+1层（波末清空，2026-11-30 用户拍）

  DATA: [
    // ---- 凡命（白） ----
    { id: 'fuze',    name: '福缘深厚', tier: 0, desc: '开局功德 +80' },
    { id: 'jianbu',  name: '轻身健步', tier: 0, desc: '移动速度 +8%' },
    { id: 'yaodao',  name: '行囊阔绰', tier: 0, desc: '行囊扩至四格（能多存一件）' },
    // ---- 灵命（绿） ----
    { id: 'xuewang', name: '气血旺盛', tier: 1, desc: '寿命上限 +1' },
    { id: 'jingli',  name: '精神饱满', tier: 1, desc: '每层开始 +2 灵力' },
    // ---- 玄命（蓝） ----
    { id: 'tiegu',   name: '铁骨凡胎', tier: 2, desc: '每波开始，护盾+1层' },
    { id: 'jianzhong', name: '剑冢悟剑', tier: 2, desc: '技能冷却 -10%' },
    // ---- 异命（紫） ----
    { id: 'tiansha', name: '天煞孤星', tier: 3, desc: '攻击 +12%，寿命上限 -1', unlock: 300, capCut: 1 },
    { id: 'buzhui',  name: '不堕轮回', tier: 3, desc: '每层开始回 15% 寿命', unlock: 300 },
    // ---- 仙命（金） ----
    { id: 'shashen', name: '煞气护体', tier: 4, desc: '击杀回复 +6 条命', unlock: 800 },
    { id: 'gongde',  name: '功德金身', tier: 4, desc: '击杀功德获取 +20%', unlock: 800 },
    { id: 'xianlin', name: '仙人指路', tier: 4, desc: '移速 +15%，技能冷却 -15%', unlock: 800 },
    // ---- 禁忌命（红） ----
    { id: 'tidie',   name: '禁忌·替死', tier: 5, desc: '致命伤免死回 30% 的寿命（每层一次）', unlock: 1500 },
    { id: 'duoshe',  name: '夺舍重修', tier: 5, desc: '攻击 +25%，寿命上限 -2', unlock: 1500, capCut: 2 },
    { id: 'nitian',  name: '逆天改命', tier: 5, desc: '寿命上限 +2，开局功德 +200', unlock: 1500 },
    { id: 'buhua',   name: '不坏金身', tier: 4, desc: '受控时长减半，每中一次控回 1 灵力', unlock: 800 },
    // ---- v9.1 反制/遭遇流批（命格管「你会遇到什么」，天赋管「遇到之后榨多少」） ----
    { id: 'shigu',   name: '蚀骨蛊', tier: 1, growth: true,
      names: ['蚀骨蛊', '蚀髓蛊', '蚀魂蛊', '万蛊图', '禁忌·万蛊'],
      descs: ['命中附蚀毒：每秒掉血 2', '命中附蚀毒：每秒掉血 4', '命中附蚀毒：每秒掉血 8', '命中附蚀毒：每秒掉血 14', '命中附蚀毒：每秒掉血 24'],
      thresholds: [4, 10, 18, 26] },
    { id: 'weiya',   name: '威压', tier: 2, desc: '煞气压场：全场妖物移速 -10%' },
    { id: 'tianyan', name: '天眼通', tier: 0, desc: '每波清完，先知道下一波掉什么' },
    { id: 'caixing', name: '财星照命', tier: 0, desc: '掉落偏财：补给和奇遇变多，空手变少' },
    { id: 'huofu',   name: '祸福相依', tier: 2, desc: '遇上的事收益翻倍，但每波要多杀一只' },
    { id: 'pojun',   name: '破军星', tier: 3, desc: '攻击无视一切减伤：高防、精英硬化、妖盾全失效', unlock: 300 },
    { id: 'cangbao', name: '藏宝鼠', tier: 3, desc: '每口宝箱都有守宝妖看着，但打开永远是双份', unlock: 300 },
    { id: 'budexian', name: '不得闲', tier: 5, desc: '波波有事发生，就是每件事都打对折', unlock: 1500 },
    { id: 'sangdan', name: '丧胆', tier: 5, desc: '你被控的瞬间，控你的妖也被定身1秒', unlock: 1500 },
    // ---- 成长命格（绿起步，随波蜕变；越往后越慢：4/10/18/26 波四道坎，金→红最难破） ----
    { id: 'xuejingG', name: '血晶', tier: 1, growth: true,
      names: ['血晶', '血玉', '血珀', '血河图', '禁忌·血河'],
      descs: ['每杀8只护盾+1层（波末清空）', '每杀6只护盾+1层（波末清空）', '每杀5只护盾+1层（波末清空）', '每杀4只护盾+1层（波末清空）', '每杀3只护盾+1层（波末清空）'],   // 旧「击杀回复N条命」=旧血量制残留+超模，2026-11-30 用户拍改护盾
      thresholds: [4, 10, 18, 26] },
    { id: 'potongG', name: '破铜', tier: 1, growth: true,
      names: ['破铜', '铜精', '铜魂', '金铁图', '禁忌·金铁'],
      descs: ['攻击 +3%', '攻击 +7%', '攻击 +12%', '攻击 +18%', '攻击 +28%'],
      thresholds: [4, 10, 18, 26] },
    { id: 'fuzhongG', name: '福种', tier: 1, growth: true,
      names: ['福种', '福苗', '福树', '福缘图', '禁忌·福运'],
      descs: ['功德获取 +5%', '功德获取 +12%', '功德获取 +20%', '功德获取 +30%', '功德获取 +45%'],
      thresholds: [4, 10, 18, 26] },
    { id: 'jiyingG', name: '疾影', tier: 1, growth: true,
      names: ['疾影', '疾风', '疾雷', '罡风图', '禁忌·罡风'],
      descs: ['移动速度 +4%', '移动速度 +8%', '移动速度 +13%', '移动速度 +19%', '移动速度 +26%'],
      thresholds: [4, 10, 18, 26] },
    // ---- v9.4 规则命格批：禁忌管「你要付什么代价」，金命管「世界给你什么方便」——条条挂活钩，鸡肋与苛刻自便 ----
    { id: 'taozhai',    name: '禁忌·招灾', tier: 5, desc: '每波妖物都带词缀，功德获取 +40%', unlock: 1500 },
    { id: 'xueqi',      name: '禁忌·卖命', tier: 5, desc: '翻滚无敌帧翻倍，翻滚冷却 +60%', unlock: 1500 },
    { id: 'yaoluan',    name: '禁忌·捅妖窝', tier: 5, desc: '精英出没翻倍，终关妖王血 -20%', unlock: 1500 },
    { id: 'sancai',     name: '禁忌·梭哈', tier: 5, desc: '结算界面上继续深入，功德散一半；事件奇遇收益翻倍', unlock: 1500 },
    { id: 'kongshou',   name: '禁忌·苦修', tier: 5, desc: '不再掉补给，击杀功德 +1', unlock: 1500 },
    { id: 'tanpiao',    name: '禁忌·貔貅', tier: 5, desc: '行囊扩至六格；装满后再捡的道具折成功德，只 +5', unlock: 1500 },
    { id: 'guzhu',      name: '禁忌·手痒', tier: 5, desc: '每波都能收手，但结算界面只有两件挑', unlock: 1500 },
    { id: 'ximing',     name: '禁忌·怕死', tier: 5, desc: '翻滚冷却 -40%，挨打后无敌帧减半', unlock: 1500 },
    { id: 'huyufu',     name: '玉符随行', tier: 4, desc: '开局行囊自带一枚护身符', unlock: 800 },
    { id: 'shunfeng',   name: '旗开得胜', tier: 4, desc: '每层第一波少杀 2 只，层末灵力 +1', unlock: 800 },
    { id: 'shuangtiao', name: '挑花眼', tier: 4, desc: '收手挑宝变四选一', unlock: 800 },
    { id: 'zhaocaijin', name: '开箱有喜', tier: 4, desc: '补给功德翻倍，附带装备品质更高', unlock: 800 },
    { id: 'jubao',      name: '聚宝盆', tier: 4, desc: '奇遇功德翻倍', unlock: 800 },
    { id: 'yaoxiang',   name: '药力浑厚', tier: 4, desc: '行囊里的回春丹效力 +50%', unlock: 800 },
    { id: 'sanjia',     name: '回头客', tier: 4, desc: '妖商心情好，买丹送一颗', unlock: 800 },
    { id: 'jianduo',    name: '长见识', tier: 4, desc: '每件事处理完，功德 +5', unlock: 800 },
    { id: 'touzhu',     name: '灵台清明', tier: 4, desc: '每层开始灵力 +3', unlock: 800 },
    { id: 'xueer',      name: '悟性过人', tier: 4, desc: '升级三选一变四选一', unlock: 800 },
    { id: 'shiyi',      name: '路上捡钱', tier: 4, desc: '空手也有拾获：无事波折功德 +8', unlock: 800 },
    { id: 'yingming',   name: '命硬', tier: 4, desc: '挨打后无敌更久（连招容错）', unlock: 800 },
    { id: 'qinggong',   name: '轻功', tier: 4, desc: '翻滚滑得更远（+30%）', unlock: 800 },
    { id: 'qianzhuang', name: '落袋为安', tier: 4, desc: '见好就收多带10%', unlock: 800 },
    { id: 'yaotanmi',   name: '妖谭常客', tier: 4, desc: '怪谈更容易找上门', unlock: 800 },
    { id: 'shuangdan',  name: '师门厚礼', tier: 4, desc: '开局师门多给一颗回春丹', unlock: 800 },
    { id: 'wendang',    name: '先礼后兵', tier: 4, desc: '每层第一波不出精英', unlock: 800 },
    { id: 'taotie',     name: '饕餮', tier: 4, desc: '服食任何道具，附带灵力 +1', unlock: 800 },
    { id: 'chiyi',      name: '妖怯场', tier: 4, desc: '每波开头三秒，妖物慢半拍', unlock: 800 },
    { id: 'shoulu',     name: '熬出头', tier: 4, desc: '撑到终关，妖王奖励 +50%', unlock: 800 },
    // ---- v9.6.1 金红档大规则批（2026-11-27 用户挑号 5/6/7/8 落地；1~4 号未选作废） ----
    { id: 'hongyun', name: '禁忌·鸿运当头', tier: 5, desc: '奖励宝物×2：押一把赢到手两件，当场生效；收手时挑一件带走', unlock: 1500, modes: ['lever'] },
    { id: 'yiya',    name: '禁忌·以牙还牙', tier: 5, desc: '挨打的瞬间反震一圈：身边小妖跟着挨一刀，杀一片', unlock: 1500 },
    { id: 'duoshi',  name: '仙命·妖口夺食', tier: 4, desc: '带词缀的妖，死了必掉一颗奇石', unlock: 800 },
    { id: 'duoyi',   name: '仙命·多一件', tier: 4, desc: '每波清完的结算界面，永远多摆一件宝物', unlock: 800 },
  ],

  byId(id) { return this.DATA.find(o => o.id === id); },
  has(r, id) { return !!r && (r.origin === id || r.origin2 === id); },
  unlocked(o) { return !o.unlock || Save.data.unlockedOrigins.includes(o.id); },

  // 成长命格：当前阶段（0=绿 … 4=红），由已过波数对阈值数出来
  gstage(r, id) {
    const o = this.byId(id);
    if (!o || !o.growth) return 0;
    let s = 0;
    for (const t of o.thresholds) if (r && r.wave >= t) s++;
    return s;
  },
  // 抽卡/展示用视图：成长命格返回当前阶段的 name/tier/desc
  view(o, r) {
    if (!o.growth) return o;
    const s = this.gstage(r, o.id);
    return { name: o.names[s], tier: 1 + s, desc: o.descs[s], growth: true, stage: s };
  },

  // ---- 修饰出口（Talents / room 各钩子从这里取；无命格时全是零影响） ----
  atkMult(r)    {
    if (this.has(r, 'potongG')) return [1.03, 1.07, 1.12, 1.18, 1.28][this.gstage(r, 'potongG')];
    return this.has(r, 'tiansha') ? 1.12 : this.has(r, 'duoshe') ? 1.25 : 1;
  },
  cutMult(r)    { return 1; },   // 受伤加减成退役（1心制下乘区恒空，2026-11-27 词条整批转护盾）；占位防旧引用
  speedMult(r)  {
    if (this.has(r, 'jiyingG')) return [1.04, 1.08, 1.13, 1.19, 1.26][this.gstage(r, 'jiyingG')];
    return this.has(r, 'jianbu') ? 1.08 : this.has(r, 'xianlin') ? 1.15 : 1;
  },
  hpFlat(r)     { let n = 0; if (this.has(r, 'xuewang')) n += 1; if (this.has(r, 'nitian')) n += 2; if (this.has(r, 'tiansha')) n -= 1; if (this.has(r, 'duoshe')) n -= 2; return n; },   // 天煞-1/夺舍-2（1心制下受伤+%是空代价，2026-11-27改真代价）
  vamp(r)       {
    if (this.has(r, 'xuejingG')) return [2, 4, 8, 14, 24][this.gstage(r, 'xuejingG')];
    return this.has(r, 'shashen') ? 6 : 0;
  },
  layerShenli(r){ return (this.has(r, 'jingli') ? 2 : 0) + (this.has(r, 'touzhu') ? 3 : 0); },
  cdMult(r)     { return this.has(r, 'jianzhong') ? 0.9 : this.has(r, 'xianlin') ? 0.85 : 1; },
  gainMult(r)   {
    let g = 1;
    if (this.has(r, 'fuzhongG')) g *= [1.05, 1.12, 1.2, 1.3, 1.45][this.gstage(r, 'fuzhongG')];
    if (this.has(r, 'gongde')) g *= 1.2;
    if (this.has(r, 'taozhai')) g *= 1.4;                    // 讨债：词缀必带的辛苦钱
    return g;
  },
  bagCap(r)     { return this.has(r, 'tanpiao') ? 6 : this.has(r, 'yaodao') ? 4 : 3; },

  // 层开始钩子（不堕轮回回血），由 Rogue._enterLayer 调
  onLayerStart(r) {
    if (this.has(r, 'buzhui')) {
      const mh = Talents.maxHp(r);
      r.hp = Math.min(mh, r.hp + Math.round(mh * 0.15));
    }
  },

  // 三选一：按品阶加权无放回抽 3（玄命以上只在参悟解锁后入池；开局无重抽，重玩唯一途径见过层弹窗）
  // 难度起手分化：氪佬三金起手 / 读狗两红一金起手（难度自带的不看参悟解锁）；平民纯随机
  draw3(r) {
    const W = CONFIG.ROGUE.DRAFT_TIER_W;
    const mode = r && r.mode;
    const okM = o => !o.modes || o.modes.includes(mode);   // 模式限定命格（鸿运当头=读狗专属）：不匹配的不进池（天赋侧命硬 L183 同款规矩）
    const mh = r ? Talents.maxHp(r) : 99;                  // 当前寿命上限：上限不够扣的卡不上桌（用户拍A 2026-11-27：平民1命时天煞/夺舍的扣上限被max(1)兜底=空代价白送）
    const okCap = o => !o.capCut || mh > o.capCut;
    if (mode === 'whale' || mode === 'lever') {
      const tier = mode === 'whale' ? 4 : 5;
      const picks = this.DATA.filter(o => o.tier === tier && okM(o) && okCap(o)).sort(() => Math.random() - 0.5).slice(0, mode === 'lever' ? 2 : 3);
      if (mode === 'lever') {                        // 读狗：红池就3张，三红=局局同款——两红保底+一金凑变化（红池扩容后再回三红）
        const golds = this.DATA.filter(o => o.tier === 4 && okM(o) && okCap(o)).sort(() => Math.random() - 0.5);
        if (golds.length) picks.push(golds[0]);
      }
      for (let i = picks.length; i < 3; i++) {       // 池子不足时往高档补位（防御性）
        const rest = this.DATA.filter(o => !picks.includes(o) && okM(o) && okCap(o)).sort((a, b) => b.tier - a.tier);
        if (!rest.length) break;
        picks.push(rest[0]);
      }
      return picks;
    }
    const bag = this.DATA.filter(o => this.unlocked(o) && okM(o) && okCap(o));
    const picks = [];
    const rest = bag.filter(o => !picks.includes(o));
    while (picks.length < 3 && rest.length) {
      const ws = rest.map(o => W[o.tier]);
      let t = Math.random() * ws.reduce((a, b) => a + b, 0), idx = 0;
      for (let i = 0; i < rest.length; i++) { t -= ws[i]; if (t <= 0) { idx = i; break; } }
      picks.push(rest.splice(idx, 1)[0]);
    }
    // 连败垂怜：跨局连败≥2，三选一保底一张灵命以上（天命照拂，断死亡螺旋）
    if ((Save.data._lossStreak || 0) >= 2 && picks.length && !picks.some(o => o.tier >= 1)) {
      const better = rest.filter(o => o.tier >= 1);
      if (better.length) picks[picks.length - 1] = U.pick(better);
    }
    return picks;
  },

  // 选定命格（立时生效的部分在此结算）
  choose(r, id) {
    r.origin = id;
    if (id === 'fuze') r.merit += 80;
    if (id === 'nitian') r.merit += 200;
    r.hp = Talents.maxHp(r);                     // 天命落定满血开局（读狗20实心拍板：空心设定退役——旧 empty→0心 是漏改的残留）
    if (!(r.items || []).includes('huichun')) {    // 师门赠丹：序章给一次濒死自救（何时用=玩家的决策）
      r.items = r.items || [];
      r.items.push('huichun');
      r._pillGiven = true;
    }
    if (this.has(r, 'huyufu') && !(r.items || []).includes('hufu')) r.items.push('hufu');   // 护身玉符：开局一枚护身符
    if (this.has(r, 'shuangdan')) r.items.push('huichun');                                   // 双丹：师门多给一颗
  },
};
