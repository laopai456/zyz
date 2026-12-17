// ============================================================
// 随机事件系统（文字游戏式）：事件池 / 功法 / 道具
// 事件 = title + text + choices[]，choice.fx(r) 返回结果文字
// 功法 = Run 内被动叠加；道具 = 背包 3 格，可在战斗中使用
// ============================================================
const Events = {
  // ---- 功法 ----
  GONGFA: {
    tuna:    { name: '吐纳诀',   desc: '每进一场新战斗回15%寿命' },
    chiyang: { name: '赤阳功',   desc: '攻击+12%，但每次挨打多扣2条命' },
    guixi:   { name: '龟息功',   desc: '悟得时护盾+3层' },
    yufeng:  { name: '御风步',   desc: '移动速度+15%' },
    jingang: { name: '金刚体',   desc: '寿命上限+2' },
    jianxin: { name: '剑心通明', desc: '技能冷却-30%' },
    // ---- 奇功·规则改写（拿到之后打法就变了） ----
    jianmang: { name: '剑芒',   desc: '普攻弹射最近另一妖50%伤害', qj: true },
    lianzhu:  { name: '连珠',   desc: '每第3次普攻必定暴击', qj: true },
    jiali:    { name: '借力打力', desc: '荆棘反伤×3并减速攻击者', qj: true },
    shixue:   { name: '噬血',   desc: '普攻命中借寿2点', qj: true },
    yushuang: { name: '余霜',   desc: '技能命中后下一普攻+50%', qj: true },
    dizhen:   { name: '震地',   desc: '暴击附带0.8秒眩晕', qj: true },
    guihuo:   { name: '鬼火',   desc: '灼杀爆火，炸一片还会蔓延', qj: true },   // 原句「波及60px」（px=开发黑话不上屏，2026-12-03 老周第9轮词单改白话）
    hansui:   { name: '寒髓',   desc: '被减速的妖物受伤+25%', qj: true },
    bingpo:   { name: '冰爆',   desc: '定身结束时爆炸。伤害是攻击的80%', qj: true },
    shezhao:  { name: '摄魂',   desc: '击杀后1.5秒内伤害+20%', qj: true },
    jinzhao:  { name: '金身残照', desc: '护盾存在时普攻+20%', qj: true },
    yaochao:  { name: '妖潮',   desc: '这一关里每杀一妖伤害+3%（上限45%）', qj: true },
    // ---- 奇功·双刃（强上限+明确代价，残卷所载） ----
    ranxue:   { name: '燃血诀', desc: '伤害+30%；每秒流失1%寿命', shuang: true },
    pofu:     { name: '破釜',   desc: '满寿命时伤害+50%；掉寿命即失效', shuang: true },
    gudu:     { name: '搏命',   desc: '寿命低于40%伤害+30%；寿命高于70%护盾禁用', shuang: true },   // 受伤+%是空代价（1心制），2026-11-27改护盾禁用
    xueji:    { name: '血祭',   desc: '击杀回 10 条命；灵力获取减半', shuang: true },
    xunlei:   { name: '迅雷罡', desc: '攻速+35%；伤害-20%', shuang: true },
    huangquan:{ name: '黄泉逆行', desc: '寿命低于20%伤害+50%；寿命高于80%伤害-50%', shuang: true },   // 受伤两段是空代价（1心制），2026-11-27改健康虚弱双向真实
    sanwei:   { name: '三昧真火', desc: '技能范围+40%；技能冷却+30%', shuang: true },
    // wuxiang 伏魔无相 已退役（2026-11-27）：钩子全在和尚死分支里，道士没有念咒回血，整条是空头卡——随斩妖行残留一并清
  },
  has(r, id) { return (r.gongfa || []).includes(id); },
  learn(r, id) { if (!this.has(r, id)) r.gongfa.push(id); },

  // 随机悟一门未学功法；全学完则折功德
  randGongfa(r) {
    const missing = Object.keys(this.GONGFA).filter(id => !this.has(r, id));
    if (!missing.length) { r.merit += Math.round(15 * Talents.evMult(r)); return '你已尽悟诸法，化为功德 +15。'; }
    const id = U.pick(missing);
    this.learn(r, id);
    if (id === 'guixi') r.shield = Math.min(Talents.shieldCap(r), (r.shield || 0) + 3);   // 龟息功：悟得即罩体（1心制护盾批）
    return `你悟得【${this.GONGFA[id].name}】—— ${this.GONGFA[id].desc}。`;
  },

  // 随机硬修一门双刃奇功（残卷：强上限+明确代价）
  randShuang(r) {
    const pool = Object.keys(this.GONGFA).filter(id => this.GONGFA[id].shuang && !this.has(r, id));
    if (!pool.length) { r.merit += Math.round(15 * Talents.evMult(r)); return '残卷功法已尽修，化为功德 +15。'; }
    const id = U.pick(pool);
    this.learn(r, id);
    return `你硬修下【${this.GONGFA[id].name}】—— ${this.GONGFA[id].desc}。（对咯，就这么修）`;
  },

  // ---- 道具（w=随机池权重，缺省1；清心/天雷/迷魂三件战斗现场结算在 room.js，use 只管纯 run 结算） ----
  ITEMS: {
    huichun:    { name: '回春丹', desc: '寿命上限 +1，多 1 条命', w: 3 },
    hufu:       { name: '护身符', desc: '致命伤免死，回30%寿命（自动）', w: 2 },
    yaodan:     { name: '妖丹',   desc: '使用：功德+25', w: 2 },
    linglu:     { name: '灵露',   desc: '使用：灵力+5', w: 3 },
    jinchuang:  { name: '金疮药', desc: '保底加1条命 - 上限超5条加30%', w: 2 },
    dahuandan:  { name: '大还丹', desc: '回满寿命', w: 1 },
    gaoxiang:   { name: '高香',   desc: '使用：功德+60', w: 1 },
    lingye:     { name: '灵液',   desc: '使用：灵力+8', w: 2 },
    anshenxiang:{ name: '安神香', desc: '使用：妖气-2（倍率回落）', w: 2 },
    jinzhongfu: { name: '罡气符', desc: '使用：护盾+2（通常挡两次受击）', w: 2 },   // 2026-11-30 用户拍：金钟罩族改名护身罡气
    qingxinfu:  { name: '清心符', desc: '使用：解冰冻-石化-减速，1.5秒内免控', w: 2 },
    tianleifu:  { name: '天雷符', desc: '使用：天雷洗地，全场妖物受3×攻伤害', w: 1 },
    xisuidan:   { name: '洗髓丹', desc: '使用：寿命上限+1（本局）', w: 1 },
    zhuxingjiu: { name: '壮行酒', desc: '使用：本波伤害+25%', w: 2 },
    shenxingfu: { name: '神行符', desc: '使用：本关移速+20%', w: 2 },
    mihunxiang: { name: '迷魂香', desc: '使用：全场妖物减速4秒（妖王减半）', w: 2 },
  },
  bagCap(r) { return Origins.bagCap(r); },                 // 行囊阔绰命格 → 4 格（堆叠制里=可放几种）
  // ---- 堆叠制行囊（2026-12-17 用户拍「堆叠吧」）：r.items = {种类:颗数}，每类上限 CONFIG.ROGUE.BAG_STACK=99——「用了就没了」的格子制退役；bagNorm 把旧数组/外厂直塞一律归一 ----
  bagNorm(r) {
    if (Array.isArray(r.items)) { const o = {}; r.items.forEach(id => { if (id && this.ITEMS[id]) o[id] = (o[id] || 0) + 1; }); r.items = o; }
    if (!r.items) r.items = {};
    return r.items;
  },
  count(r, id) { return this.bagNorm(r)[id] || 0; },
  kinds(r) { const o = this.bagNorm(r); return Object.keys(o).filter(id => this.ITEMS[id] && o[id] > 0); },   // 插入序=捡到序
  add(r, id, n = 1) {
    const o = this.bagNorm(r);
    if (!o[id] && this.kinds(r).length >= this.bagCap(r)) return false;   // 新种类且格满=没处放（折功德走外层 randItem）
    o[id] = Math.min(CONFIG.ROGUE.BAG_STACK, (o[id] || 0) + n);
    return true;
  },
  take(r, id) {                                            // 无效果消耗一颗（护身符/房间侧先例）
    const o = this.bagNorm(r);
    if (!o[id]) return false;
    if (--o[id] <= 0) delete o[id];
    return true;
  },
  randItem(r, text) {                       // 得随机道具（按 w 加权）；满则折功德
    const pool = [];
    Object.keys(this.ITEMS).forEach(k => { for (let i = 0, n = this.ITEMS[k].w || 1; i < n; i++) pool.push(k); });
    const id = U.pick(pool);
    if (this.add(r, id)) return `${text}得【${this.ITEMS[id].name}】。`;
    const fold = Origins.has(r, 'tanpiao') ? 5 : 10;   // 貔貅：满囊折功德只有+5（desc承诺接线，2026-11-29 用户批）
    const gain = Math.round(fold * Talents.evMult(r));
    r.merit += gain;
    return `${text}行囊已满，折成功德 +${gain}。`;
  },
  use(r, id) {
    this.bagNorm(r);
    if (!r.items[id]) return null;
    let text = '';
    const debt = r.merit < 0;                            // 底层设定：功德为负=透支状态=回血道具锁死（任何模式适用；读狗开局欠400，还清自动解锁）
    const noHeal = () => `功德是负的，身体透支着，${this.ITEMS[id].name}也没用。`;   // 拒用句里丹名跟着手里的丹走（2026-12-05 用户令「其他直接修」：回春丹那句原样不变，金疮药/大还丹原先也说「回春丹也没用」）
    if (id === 'huichun') {
      if (debt) return noHeal();
      const extra = (Origins.has(r, 'yaoxiang') ? 1 : 0) + Talents.count(r, 16);  // 药力浑厚多补1条（2026-12-03 用户拍）+ 药匣多补1条/层（2026-12-10 用户拍 B 案接线，原「+30%」一命制没处安放）；满血时顶不进的部分照孤注邀局「超上限照涨」先例顶进上限
      const mh0 = Talents.maxHp(r), hp0 = r.hp;
      r.maxHpBonus += 1;                                 // 2026-12-03 用户拍「甲」：回血改实打实加命（原「回50%寿命」满血时白吃还谎报，1命人物永无用武之地）
      const after = hp0 + 1 + extra, mh1 = Talents.maxHp(r);
      if (after > mh1) r.maxHpBonus += after - mh1;
      r.hp = Math.min(Talents.maxHp(r), after);
      text = `回春化雾，寿命上限 +${Talents.maxHp(r) - mh0}，多 ${r.hp - hp0} 条命。`;   // 数永远按实际涨的报，不谎报
    } else if (id === 'yaodan') {
      r.merit += Math.round(25 * Talents.evMult(r));
      text = '药力化开，功德 +25。';
    } else if (id === 'linglu') {
      r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 5);
      text = '灵露入腹，灵力 +5。';
    } else if (id === 'jinchuang') {
      if (debt) return noHeal();
      const mh = Talents.maxHp(r), yx = Origins.has(r, 'yaoxiang') ? 1.5 : 1;   // 仙·药香：效力 +50%
      const heal = mh > 5 ? Math.max(1, Math.round(mh * 0.3 * yx)) : Math.max(1, Math.round(yx));   // 保底加1条命；寿命上限超5条改按30%回（6~7上限=2条，2026-12-08 用户拍）
      r.hp = Math.min(mh, r.hp + heal);
      text = `金疮药下肚，补${heal}条命。`;
    } else if (id === 'dahuandan') {
      if (debt) return noHeal();
      r.hp = Talents.maxHp(r);
      text = '大还丹入腹，寿命全满。';
    } else if (id === 'gaoxiang') {
      r.merit += Math.round(60 * Talents.evMult(r));
      text = '高香一炷，功德 +60。';
    } else if (id === 'lingye') {
      r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 8);
      text = '灵液入腹，灵力 +8。';
    } else if (id === 'anshenxiang') {
      r.yaoqi = Math.max(0, (r.yaoqi || 0) - 2);
      text = '安神香一点，妖气 -2（收益倍率回落）。';
    } else if (id === 'jinzhongfu') {
      r.shield = Math.min(Talents.shieldCap(r), (r.shield || 0) + 2);   // 盾顶=寿命上限一半（2026-11-27 用户拍3）
      text = '护身罡气护体，护盾 +2。';
    } else if (id === 'xisuidan') {
      r.maxHpBonus += 1;
      r.hp = Math.min(Talents.maxHp(r), r.hp + 1);       // 照升级先例补一颗当前心
      text = '洗髓伐毛，寿命上限 +1（本局）。';
    } else if (id === 'zhuxingjiu') {
      r._zhuxingWave = r.wave;                           // 本波有效，跨波自动失效（等值比较，无清理点）
      text = '酒壮怂人胆，本波伤害 +25%。';
    } else if (id === 'shenxingfu') {
      r._shenxingLayer = r.layer;                        // 本关有效，跨关自动失效
      text = '神行上路，本关移速 +20%。';
    } else return null;                                  // 清心/天雷/迷魂在 room.js 战斗现场结算
    if (--r.items[id] <= 0) delete r.items[id];          // 堆叠制：用一颗少一颗，嗑完整堆才空格
    if (Origins.has(r, 'taotie')) r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 1);   // 饕餮：吃什么都顺一口灵力
    return text;
  },

  // ---- 事件池 ----
  POOL: [
    {
      id: 'spring', title: '山涧灵泉',
      text: '林间小潭泛着微光，寒气沁人，潭底似有灵砂闪动。',
      choices: [
        { label: '捧水喝', fx: r => {
          const mh = Talents.maxHp(r), h = Math.round(mh * U.randInt(25, 40) / 100);
          r.hp = Math.min(mh, r.hp + h);
          return `清泉入腹，补${h}条命。`;
        } },
        { label: '灌壶水带走', fx: r => {
          if (Events.add(r, 'huichun')) return '你灌满水壶，凝成一枚【回春丹】。';
          r.merit += Math.round(30 * Talents.evMult(r));
          return '水壶已满，你收了潭边灵砂，功德 +30。';
        } },
      ],
    },
    {
      id: 'stele', title: '无名残碑',
      text: '半截石碑立在荒草间，碑文古朴，隐有剑意流转。',
      choices: [
        { label: '参悟碑文', fx: r => Events.randGongfa(r) },
        { label: '拓印卖钱', fx: r => { r.merit += Math.round(12 * Talents.evMult(r)); return '拓片卖给了收购的先生，功德 +12。'; } },
      ],
    },
    {
      id: 'elder', title: '云游老道',
      text: '一位老道坐在青石上打盹，葫芦里酒香四溢。',
      choices: [
        { label: '上前听道', fx: r => Events.randGongfa(r) },
        { label: '花功德买丹', fx: r => {
          if (r.merit < 10) return '功德不足，老道笑着摆了摆手。';
          r.merit -= 10;
          Events.add(r, 'huichun');
          Events.add(r, 'linglu');
          return '老道赠你【回春丹】与【灵露】。';
        } },
      ],
    },
    {
      id: 'merchant', title: '行脚妖商',
      text: '戴着斗笠的妖商挑着担子，口中念念有词："买丹咯——同行都是恩人，巴不得别人赚！"',
      choices: [
        { label: '花8功德买丹', fx: r => {
          if (r.merit < 8) return '功德不够，妖商把担子挑走了。';
          r.merit -= 8;
          let text = Events.randItem(r, '一手交钱一手交货，');
          if (Origins.has(r, 'sanjia')) text += Events.randItem(r, '老主顾还送一件——');   // 货比三家：买一送一
          return text;
        } },
        { label: '掀了它的摊子', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.2);
          r.hp = Math.max(1, r.hp - hurt);
          return Events.randItem(r, '妖物反噬咬了你一口（-' + hurt + '条命），但');
        } },
      ],
    },
    {
      id: 'graves', title: '荒山义冢',
      text: '累累坟茔间纸钱飘舞，似有低声呜咽。',
      choices: [
        { label: '焚香祭拜', fx: r => {
          r.merit += Math.round(8 * Talents.evMult(r));
          const mh = Talents.maxHp(r), h = Math.round(mh * 0.15);
          r.hp = Math.min(mh, r.hp + h);
          return `亡者安息，功德 +8，补${h}条命。`;
        } },
        { label: '搜寻遗物', fx: r => {
          if (Math.random() < 0.6) return Events.randItem(r, '你从旧棺中翻出一物，');
          r.merit += Math.round(4 * Talents.evMult(r));
          return '只有几枚铜钱，功德 +4。';
        } },
      ],
    },
    {
      id: 'brokensword', title: '崖前断剑',
      text: '半截断剑插在崖边石缝里，剑身刻着"不平"二字。',
      choices: [
        { label: '参悟剑意', fx: r => Events.randGongfa(r) },
        { label: '熔了卖钱', fx: r => { r.merit += Math.round(15 * Talents.evMult(r)); return '好钢！铁匠出的价不低，功德 +15。'; } },
      ],
    },
    {
      id: 'bell', title: '林中古钟',
      text: '一口铜钟半埋在藤蔓里，钟声能传出十里。',
      choices: [
        { label: '撞钟三响', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 3);
          r.merit += Math.round(4 * Talents.evMult(r));
          return '钟声涤荡心神，灵力 +3，功德 +4。';
        } },
        { label: '钟下默祷', fx: r => {
          const mh = Talents.maxHp(r), h = Math.round(mh * 0.2);
          r.hp = Math.min(mh, r.hp + h);
          return `心神安宁，补${h}条命。`;
        } },
      ],
    },
    {
      id: 'child', title: '迷路孩童',
      text: '一个孩子蹲在岔路口抽泣，说是与家人走散了。',
      choices: [
        { label: '送他回家', fx: r => {
          r.merit += Math.round(8 * Talents.evMult(r));
          Events.add(r, 'huichun');
          return `孩子家人千恩万谢，功德 +8，还赠了枚【回春丹】。`;
        } },
        { label: '径直走过', fx: r => {
          r.merit = Math.max(0, r.merit - 2);
          return '哭声在身后渐渐远去，你心中难安，功德 -2。';
        } },
      ],
    },
    {
      id: 'herb', title: '崖壁药圃',
      text: '崖壁上有人开垦的药圃，大小药株齐齐整整——守园的似乎不在。',
      choices: [
        { label: '只采小株', fx: r => {
          Events.add(r, 'huichun');
          return '你摘了株熟透的，得【回春丹】。';
        } },
        { label: '连大株拔走', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.15);
          r.hp = Math.max(1, r.hp - hurt);
          Events.add(r, 'huichun');
          Events.add(r, 'huichun');
          return `归途中被看园的妖鹊啄伤（-${hurt}条命），但得【回春丹】×2。`;
        } },
      ],
    },
    {
      id: 'cave', title: '妖穴洞口',
      text: '山壁上有个黑黢黢的洞口，隐约透出宝光，也透出腥风。',
      choices: [
        { label: '摸进去', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 4);
          r.merit += Math.round(10 * Talents.evMult(r));
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.1);
          r.hp = Math.max(1, r.hp - hurt);
          return `洞底有妖兽巢穴遗落的宝物：灵力 +4，功德 +10（-${hurt}条命）。`;
        } },
        { label: '绕开走', fx: r => '腥风太重，你掩鼻绕行。' },
      ],
    },
    {
      id: 'moon', title: '溪中月影',
      text: '夜色下溪水映着圆月，波光如练，四下寂静。',
      choices: [
        { label: '静坐悟道', fx: r => Events.randGongfa(r) },
        { label: '捧水洗伤口', fx: r => {
          const mh = Talents.maxHp(r), h = Math.round(mh * 0.25);
          r.hp = Math.min(mh, r.hp + h);
          return `月光似有凉意，补${h}条命。`;
        } },
      ],
    },
    {
      id: 'altar', title: '荒村香案',
      text: '破败村庄里只剩一座香案，供品竟还新鲜。',
      choices: [
        { label: '上香祈福（6功德）', fx: r => {
          if (r.merit < 6) return '功德不足，香炉冷冷清清。';
          r.merit -= 6;
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 5);
          return '香烟笔直上升，灵力 +5。';
        } },
        { label: '拿走供品', fx: r => {
          r.merit += Math.round(12 * Talents.evMult(r));
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.15);
          r.hp = Math.max(1, r.hp - hurt);
          return `供品值些钱，功德 +12——夜里却辗转难眠（-${hurt}条命）。`;
        } },
      ],
    },
    {
      id: 'crane', title: '仙鹤载客',
      text: '一只白鹤落在面前，俯身展翅，似邀你同游云海。远处的妖气浓得化不开。',
      choices: [
        { label: '稳飞几层', fx: r => {
          const n = U.randInt(1, 2);
          r.pendingJump = Math.max(1, r.layer + n);
          return `仙鹤振翅，青云直上——第 ${r.layer + n} 层在望！`;
        } },
        { label: '搏命远飞', fx: r => {
          if (Math.random() < 0.3) {
            const back = U.randInt(2, 3);
            r.pendingJump = Math.max(1, r.layer - back);
            return `妖风骤起，鹤鸣哀厉——你直坠 ${back} 层！`;
          }
          const up = U.randInt(3, 6);
          r.pendingJump = Math.min(CONFIG.diffOf(r).layers, r.layer + up);
          return `风雷相送，扶摇直上 ${up} 层——高处的妖，一下就能打死你！`;
        } },
      ],
    },
    {
      id: 'rift', title: '时空乱流',
      text: '脚下裂开一圈银色漩涡，吸力疯狂，不知通向何方。',
      choices: [
        { label: '听天由命', fx: r => {
          const delta = U.randInt(-3, 3);
          r.pendingJump = Math.max(1, Math.min(CONFIG.diffOf(r).layers, r.layer + delta));
          return `天旋地转——落地时已是第 ${r.pendingJump} 层。`;
        } },
        { label: '死死抓住地面', fx: r => {
          r.merit += Math.round(4 * Talents.evMult(r));
          return '漩涡散去，你惊出一身冷汗，功德 +4。';
        } },
      ],
    },
    {
      id: 'valley', title: '崖底幽谷', cond: r => r.layer >= 5,
      text: '一步踏空，你顺着崖缝滚进浓雾弥漫的谷底——似有宝光闪动，只是谷口高不可攀。',
      choices: [
        { label: '谷底寻宝再攀回', fx: r => {
          const back = U.randInt(1, 3);
          r.pendingJump = Math.max(1, r.layer - back);
          return Equip.gainOrMerit(r, r.layer, `谷底藏有前人遗物：`) + ` 你攀藤而上，回到第 ${r.pendingJump} 层。`;
        } },
        { label: '咬牙攀回原层', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.2);
          r.hp = Math.max(1, r.hp - hurt);
          return `指尖磨破，攀回崖顶（-${hurt}条命）。`;
        } },
      ],
    },
    {
      id: 'jade', title: '玉简传讯', cond: r => r.layer >= 3,
      text: '一枚玉简破空而至，悬在眼前刻下涟漪般的符纹，似乎记着一条登天梯的路。',
      choices: [
        { label: '照着玉简走一遭', fx: r => {
          if (Math.random() < 0.4) {
            const back = U.randInt(1, 2);
            r.pendingJump = Math.max(1, r.layer - back);
            return `符纹崩碎，气流反卷——你被卷回了 ${back} 层！`;
          }
          const up = U.randInt(2, 5);
          r.pendingJump = Math.min(CONFIG.diffOf(r).layers, r.layer + up);
          return `玉简引路，瞬息千里——直上 ${up} 层！`;
        } },
        { label: '收起玉简慢慢琢磨', fx: r => {
          r.merit += Math.round(8 * Talents.evMult(r));
          return '符纹入脑，隐隐有成，功德 +8。';
        } },
      ],
    },
    {
      id: 'canjuan', title: '残卷奇功', cond: r => r.layer >= 3,
      text: '崖壁裂缝里塞着半卷功法，字迹狂乱，页边批满朱砂小字："爽则爽矣，伤身伤神。"读罢只觉字字在理——听君一席话，多打十年工。',
      choices: [
        { label: '照着硬修（奇功带代价）', fx: r => Events.randShuang(r) },
        { label: '烧了取暖', fx: r => { r.merit += Math.round(8 * Talents.evMult(r)); return '火光一闪，纸灰打着旋落下。功德 +8。'; } },
      ],
    },
    {
      id: 'blood_stone', cat: 'risk', cond: r => r.layer >= 3, title: '血契石像',
      text: '荒径尽头立着一尊裂口石像，底座刻着两个凹槽：一个盛血，一个盛钱。',
      choices: [
        { label: '刻血换宝（-20%寿命）', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.2);
          r.hp = Math.max(1, r.hp - hurt);
          return Equip.gainOrMerit(r, r.layer, `血渗进石纹，凹槽里吐出一物（-${hurt}条命）：`);
        } },
        { label: '焚香还愿（-10功德，回30%寿命）', fx: r => {
          if (r.merit < 10) return '功德不足，石像闭目不理。';
          r.merit -= 10;
          const mh = Talents.maxHp(r), h = Math.round(mh * 0.3);
          r.hp = Math.min(mh, r.hp + h);
          return `石像睁眼，血槽泛光，补${h}条命。`;
        } },
      ],
    },
    {
      id: 'dice_yao', cat: 'risk', cond: r => r.layer >= 4, title: '猜匣妖摊',
      text: '山洞里支着张匣子摊，独眼妖商拍着木匣：「客官，猜一把？吃喝玩乐都是赔，只有猜匣有来回。」',
      choices: [
        { label: '我掏一包辣条 - 8功德（五五开）', fx: r => {
          if (r.merit < 8) return '本钱都不够，妖商斜眼看你。';
          if (Math.random() < 0.5) { r.merit += Math.round(14 * Talents.evMult(r)); return '匣盖揭开——开的是你猜的图案！功德 +14。'; }
          r.merit -= 8;
          return '匣盖揭开——妖商笑出了声。功德 -8。';
        } },
        { label: '出20功德猜一把 - 30%胜', fx: r => {
          if (r.merit < 20) return '妖商掂了掂你的钱袋：「不够格。」';
          if (Math.random() < 0.3) { r.merit += Math.round(50 * Talents.evMult(r)); return '大满贯！满桌妖物都静了。功德 +50。'; }
          r.merit -= 20;
          return '妖商收钱的手比你的眼睛还快。功德 -20。';
        } },
        { label: '不玩', fx: r => '你转身就走，身后飘来一声「怂」。妖商放下助人情结，尊重你的命运。' },
      ],
    },
    {
      id: 'lamp_elder', cat: 'luck', cond: r => r.layer >= 3, title: '灯油老人',
      text: '路边坐着个打盹的老人，脚边一盏油灯，火苗随山风忽明忽暗——像某种行情。',
      choices: [
        { label: '添灯油（-6功德，妖气-2）', fx: r => {
          if (r.merit < 6) return '老人抬了抬眼皮：「灯油，也涨价喽。」';
          r.merit -= 6;
          r.yaoqi = Math.max(0, (r.yaoqi || 0) - 2);
          return '灯苗窜高，又稳稳落下。你身上的贪气淡了些，妖气 -2（背着宝物的妖变少、奖励倍率回落）。［反转术式］';
        } },
        { label: '借火歇脚', fx: r => {
          const mh = Talents.maxHp(r), h = Math.round(mh * 0.1);
          r.hp = Math.min(mh, r.hp + h);
          return `老人往旁边挪了挪。火光烘着肩膀，补${h}条命。`;
        } },
      ],
    },
    {
      id: 'night_bazaar', cat: 'luck', title: '鬼市地摊',
      text: '深夜的山坳里亮着一排灯笼，摊主个个低着头，钱袋都摆在摊面最显眼的地方。',
      choices: [
        { label: '花功德换东西（-15功德）', fx: r => {
          if (r.merit < 15) return '摊主们头也不抬，你连价都问不动。';
          r.merit -= 15;
          return Equip.gainOrMerit(r, r.layer, '钱货两讫，灯笼下递来一件：');
        } },
        { label: '只逛不买', fx: r => '看了三家，什么都没买。有个摊主悄悄冲你点了点头。' },
      ],
    },
    {
      id: 'ferry', cat: 'jump', title: '渡口船夫',
      text: '河边泊着一条乌篷船，船夫披蓑戴笠：「过河还是赶路？我这船，快。」',
      choices: [
        { label: '付12功德，渡你一程', fx: r => {
          if (r.merit < 12) return '船夫摇摇头，把篙插回了水里。';
          r.merit -= 12;
          r.pendingJump = Math.min(CONFIG.diffOf(r).layers, r.layer + 1);
          return '船到岸时你多走了一关。回头，船已经进了雾里。';
        } },
        { label: '沿堤走', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 2);
          return '堤上风大，吹得人清醒。灵力 +2。';
        } },
      ],
    },
    {
      id: 'scarecrow', title: '田中稻草人',
      text: '山坳里一小片田，田中稻草人穿着件真人的衣裳，袖口还在随风摆。',
      choices: [
        { label: '鞠躬还礼', fx: r => {
          r.merit += Math.round(8 * Talents.evMult(r));
          return '衣摆无风自动，像朝你还了一礼。功德 +8。';
        } },
        { label: '剥衣卖钱', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.max(1, Math.round(mh * 0.1));
          r.hp = Math.max(1, r.hp - hurt);
          r.merit += Math.round(15 * Talents.evMult(r));
          return `衣裳到手，田里所有稻草人的头一齐转了过来。功德 +15，-${hurt}条命。`;
        } },
      ],
    },
    {
      id: 'post_station', title: '荒驿站',
      text: '荒废的驿站里灶膛居然是热的，柜台上压着半锭碎银和一行字：「替我看灶，别问为什么。」',
      choices: [
        { label: '替他看一夜灶', fx: r => {
          const mh = Talents.maxHp(r), h = Math.max(1, Math.round(mh * 0.15));
          r.hp = Math.min(mh, r.hp + h);
          r.merit += Math.round(6 * Talents.evMult(r));
          return `灶火烘了一夜，睡得出奇踏实。补${h}条命，功德 +6。`;
        } },
        { label: '翻柜台账本', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 4);
          return '账本记的全是过路人没敢问的事。灵力 +4。';
        } },
      ],
    },
    {
      id: 'mountain_imp', title: '山魈搬家',
      text: '一只矮小山魈扛着包袱赶路，见了你也不躲，只把包袱往身后藏了藏。',
      choices: [
        { label: '帮它扛一程', fx: r => {
          r.merit += Math.round(10 * Talents.evMult(r));
          return '它冲你咧嘴一笑，功德 +10。' + Events.randItem(r, '临别从包袱里摸出一件谢礼，');
        } },
        { label: '抢它的包袱', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.max(1, Math.round(mh * 0.1));
          r.hp = Math.max(1, r.hp - hurt);
          return `山魈哭得像漏了气的风箱，包袱倒是沉（-${hurt}条命）。` + Events.randItem(r, '翻到底有一件，');
        } },
      ],
    },
    {
      id: 'hanging_coffin', cond: r => r.layer >= 4, title: '悬棺栈道',
      text: '峭壁上一排悬棺，木桩朽了大半，栈道窄得只容侧身。',
      choices: [
        { label: '贴壁过，不动它们', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 3);
          return '棺缝里漏下来的风，比山风凉得多。灵力 +3。';
        } },
        { label: '撬开一口', fx: r => {
          if (Math.random() < 0.6) return Events.randItem(r, '棺中物保存完好，');
          r.merit += Math.round(4 * Talents.evMult(r));
          return '棺里空空，只有一层薄灰和半枚铜钱。功德 +4。';
        } },
      ],
    },
    {
      id: 'shadow_play', cond: r => r.layer >= 3, title: '皮影戏班',
      text: '幕布后有光影晃动，皮影演的是明日的你——被围、被咬、力尽。',
      choices: [
        { label: '赏12功德，请他们改改戏本', fx: r => {
          if (r.merit < 12) return '幕布后传来一声叹息，戏照演。';
          r.merit -= 12;
          return '幕后的手顿了顿，皮影转身拱手，戏文换了折。' + Events.randGongfa(r);
        } },
        { label: '转身不看', fx: r => '没看见，就当不会发生。' },
      ],
    },
    {
      id: 'herb_witch', title: '药妇的秤',
      text: '路旁卖药的老妇支着一杆小秤：「称称？我这秤，称得出你缺什么。」',
      choices: [
        { label: '买一束药草（-6功德）', fx: r => {
          if (r.merit < 6) return '老妇把秤一收：「没钱就别病。」';
          r.merit -= 6;
          if (Events.add(r, 'jinchuang')) return '老妇递来一束捆好的药草，正是【金疮药】。';
          r.merit += 6;
          return '行囊塞不下，老妇又把药收了回去，功德还你。';
        } },
        { label: '让她称一称', fx: r => {
          if (Math.random() < 0.5) {
            const mh = Talents.maxHp(r), h = Math.max(1, Math.round(mh * 0.25));
            r.hp = Math.min(mh, r.hp + h);
            return `秤杆稳稳落下。她说：「虚的。」药汤一碗下肚，补${h}条命。`;
          }
          return '秤杆翘了翘，她说：「你缺的不是药。」';
        } },
      ],
    },
    {
      id: 'thunder_wood', cat: 'risk', cond: r => r.layer >= 3, title: '雷击木',
      text: '一棵老树被雷劈开半边，焦黑的枝干里嵌着几颗发亮的果子。',
      choices: [
        { label: '捡雷果吃', fx: r => {
          const mh = Talents.maxHp(r);
          if (Math.random() < 0.5) {
            r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 5);
            return '雷气入腹，窍穴通明。灵力 +5。';
          }
          const hurt = Math.max(1, Math.round(mh * 0.05));
          r.hp = Math.max(1, r.hp - hurt);
          return `雷气还在果子里炸开（-${hurt}条命）。嘴里却泛起一丝回甘。`;
        } },
        { label: '削片焦木佩身', fx: r => Equip.gainOrMerit(r, r.layer, '焦木削成一片小牌，贴身戴上——') },
      ],
    },
    {
      id: 'old_well', cat: 'risk', title: '古井',
      text: '井台上绳痕深陷，井底隐约有水光，扔块石头下去，回声比预期慢半拍。',
      choices: [
        { label: '投5功德许愿', fx: r => {
          if (r.merit < 5) return '井底连回声都懒得给你。';
          r.merit -= 5;
          if (Math.random() < 0.5) return Events.randItem(r, '井水晃了晃，浮上来一件，');
          return '井水晃了晃，算是收下了。';
        } },
        { label: '捞井底的铜钱', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.max(1, Math.round(mh * 0.1));
          r.hp = Math.max(1, r.hp - hurt);
          r.merit += Math.round(10 * Talents.evMult(r));
          return `铜钱是沾了水的凉（-${hurt}条命）。功德 +10。`;
        } },
      ],
    },
    {
      id: 'night_watch', title: '守夜人',
      text: '山口的哨棚里坐着个打盹的守夜人，火盆只剩一点红。',
      choices: [
        { label: '替他添把火', fx: r => {
          r.merit += Math.round(8 * Talents.evMult(r));
          return '他没醒，火苗替他点了点头。功德 +8。';
        } },
        { label: '问他借近路', fx: r => {
          r.yaoqi = Math.min(CONFIG.ROGUE.YAO_CAP, (r.yaoqi || 0) + 1);
          r.merit += Math.round(20 * Talents.evMult(r));
          return '路是近了，你把不该惊动的东西也惊动了。功德 +20，妖气 +1（奖励倍率上浮）。';
        } },
      ],
    },
    {
      id: 'beggar_poet', title: '乞诗翁',
      text: '桥洞下坐着个衣衫褴褛的老者，正拿树枝在泥地上写诗，写了又抹，抹了又写。',
      choices: [
        { label: '蹲下读完', fx: r => {
          r.merit += Math.round(8 * Talents.evMult(r));
          return '最后一句被雨水泡烂了，你替他补上了。功德 +8。';
        } },
        { label: '舍10功德', fx: r => {
          if (r.merit < 10) {
            r.merit += Math.round(4 * Talents.evMult(r));
            return '老者笑笑：「那你听完就走吧，也是缘。」功德 +4。';
          }
          r.merit -= 10;
          return '老者从袖子里摸出个纸包——' + Events.randItem(r, '打开一看，');
        } },
      ],
    },
    {
      id: 'dangxin', title: '妖市当铺 - 当本源',
      text: '柜后的老妖咧着嘴：「本源也能当。代价嘛——嘿嘿，当出去的，可就长不回来了。」',
      cond: r => r.mode === 'lever' || r.mode === 'whale',   // 赌狗/氪佬限定（平民心太少，扣不起）
      choices: [
        { label: '当两条本源', fx: r => {
          r.maxHpBonus -= 2;
          r.hp = Math.min(r.hp, Talents.maxHp(r));
          r.merit += Math.round(180 * Talents.evMult(r));
          return '两条本源进了柜台，当票飘进钱袋。寿命上限 -2——长不回来了，功德 +180。';
        } },
        { label: '捂着胸口走人', fx: r => '你捂着胸口出去。老妖在背后笑：「还会回来的。」' },
      ],
    },
    {
      id: 'xuechou', title: '桌角骨签',
      text: '摊主收摊，桌角落下一支骨签没人收。签身刻着小字：「按指为誓，一命换一物。」',
      cond: r => r.mode === 'lever' || r.mode === 'whale',
      choices: [
        { label: '按指接签', fx: r => {
          r.maxHpBonus -= 1;
          r.hp = Math.min(r.hp, Talents.maxHp(r));
          r.stoneHave = (r.stoneHave || 0) + 2;   // 不给宝物：随机宝物可能带hpFlat词缀净赚心上限，白嫖洞（实测+15）——改奇石充能，血换灭杀爆发
          return '指腹一按，小字亮起，一颗温热的奇石滚了出来。（寿命上限 -1，长不回来；奇石 +2）';
        } },
        { label: '不碰它', fx: r => '骨签上的小字好像在笑。你没接。' },
      ],
    },
    {
      id: 'rengxin', title: '没人认领的赌注',
      text: '摊主一拍惊堂木：「前头客人押了枚丹药，三局没回来赎——按规矩，归你了。」',
      choices: [
        { label: '收下', fx: r => {
          r.maxHpBonus += 1;
          r.hp = Math.min(Talents.maxHp(r), r.hp + 1);   // 照洗髓丹先例补一颗当前心
          return '丹药下肚，寿命上限 +1，多 1 条命。';
        } },
        { label: '不接，来路不明', fx: r => '你没接。摊主把丹药收回匣子，接着开下一局。' },
      ],
    },
    {
      id: 'zhuanggu', title: '壮骨汤',
      text: '后厨老妖守着一锅浓汤：「喝了它，骨头扛打。」',
      choices: [
        { label: '喝一碗（灵力 -4）', fx: r => {
          if (r.shenli < 4) return '灵力不够，汤再香也只能咽口水。';
          r.shenli -= 4;
          r.maxHpBonus += 1;
          r.hp = Math.min(Talents.maxHp(r), r.hp + 1);
          return '汤入喉，骨头发暖。寿命上限 +1。';
        } },
        { label: '不喝', fx: r => '老妖撇撇嘴：「不喝拉倒，别挡着锅。」' },
      ],
    },
    {
      id: 'xuedangpu', title: '血当铺',
      text: '暗巷口挂着盏血红灯笼，掌柜敲着算盘：「活命也能典当。存我三条命，先拿走一大笔功德——后头遇上了，还能凭票来赎压箱底的货。」',
      cond: r => !r._pawnTag && r.hp >= 4,
      choices: [
        { label: '当3条命换功德', fx: r => {
          if (r.hp < 4) return '命不够当的（至少留 1 条命），掌柜把算盘拨回去。';
          r.hp -= 3;
          r._pawnTag = true;
          const gain = Math.round(240 * Talents.evMult(r));
          r.merit += gain;
          return `3 条命存进柜台，换来功德 +${gain} 和一张血红当票。掌柜笑眯眯：「后头碰上了，凭票来赎好货。」`;
        } },
        { label: '留着命走人', fx: r => '你把命攥紧走开。掌柜在灯笼下摇摇头：「有急用再来。」' },
      ],
    },
    {
      id: 'xuedangpu_redeem', title: '血当铺 - 凭票赎物',
      text: '那盏血红灯笼又出现在转角。掌柜从柜底托出个沉甸甸的红匣：「当票还在？拿 5 条命来，匣里的压箱底宝物归你。」',
      cond: r => !!r._pawnTag,
      choices: [
        { label: '付5条命赎宝物', fx: r => {
          if (r.hp < 6) return '命不够赎的（要留 1 条命），掌柜把红匣扣上了。';
          r.hp -= 5;
          r._pawnTag = false;
          const eq = Equip.roll(r.layer + 5, r);
          Equip.putOn(r, eq);
          return `当票化灰，5 条命换回【${eq.name}】（已装备）。` + Events.randItem(r, '掌柜顺手又塞给你一件零碎——');
        } },
        { label: '撕票不赎', fx: r => {
          r._pawnTag = false;
          return '你把当票撕成两半。掌柜笑笑：「也好，先前那三条命就归店里了。」';
        } },
      ],
    },
    {
      id: 'gouhun_duya', title: '勾魂猜灯',
      text: '路边鬼灯下支着张小桌，勾魂小鬼提着灯笼：「拿 2 条命比灯苗——赢，我多贴你 3 条命；输，连本带利扣 4 条。你这辈子，有没有为修仙拼过命？」',
      cond: r => r.hp >= 5,
      choices: [
        { label: '拿2条命比灯苗', fx: r => {
          if (r.hp < 5) return '本钱不够，小鬼摆手赶你走。';
          if (Math.random() < 0.45) {
            const after = r.hp + 3, mh = Talents.maxHp(r);
            if (after > mh) r.maxHpBonus += (after - mh);
            r.hp = after;
            return '灯苗窜得更高，你赢了！小鬼骂骂咧咧，你还是回了 3 条命。';
          }
          const lost = Math.min(r.hp - 1, 4);
          r.hp -= lost;
          return `灯苗矮了一截！小鬼一把抓走 ${lost} 条命，提灯溜了。`;
        } },
        { label: '不碰这局', fx: r => '你绕过鬼灯走开。小鬼在后头撇嘴：「胆小鬼。」' },
      ],
    },
  ],


  // ---- 妖谭池（v9 回归）：随机触发的志怪小事件，纯风味小收益，抉择照旧玩家亲手点 ----
  GUAIPool: [
    {
      id: 'guai_qiang', guai: true, title: '墙中磨牙声',
      text: '投宿的客舍里，墙壁深处传来细密的磨牙声，不紧不慢，像是有什么东西整夜没睡。',
      choices: [
        { label: '贴耳去听', fx: r => '声音沉进墙里，你却记住了一种奇异的韵律。' + Events.randGongfa(r) },
        { label: '蒙头睡去', fx: r => {
          const mh = Talents.maxHp(r), h = Math.min(1, Math.round(mh * 0.15));
          r.hp = Math.min(mh, r.hp + h);
          return `磨牙声竟成了摇篮曲，你睡得出奇安稳，回了一条命。`;
        } },
      ],
    },
    {
      id: 'guai_zhiren', guai: true, title: '纸人递信',
      text: '山道转角立着个纸人，双手捧着封信，信封上端端正正写着你的名字。',
      choices: [
        { label: '收下信', fx: r => { r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 4); return '信里只有一片干荷叶，清香入腹，灵力 +4。'; } },
        { label: '烧掉它', fx: r => { r.merit += Math.round(15 * Talents.evMult(r)); return '纸人化作青烟，烟里掉出一小锭银子，功德 +15。'; } },
      ],
    },
    {
      id: 'guai_jing', guai: true, title: '镜面多了一人',
      text: '荒宅玄关的铜镜蒙着灰。镜里的你身后，还站着另一个你，笑容和你一模一样。',
      choices: [
        { label: '回头对视', fx: r => { r.merit += Math.round(18 * Talents.evMult(r)); return '你与镜中人对视良久，它先败下阵去。这份镇定折成功德 +18。'; } },
        { label: '带走铜镜', fx: r => '铜镜入行囊的一瞬轻得反常。' + Events.randItem(r, '镜底夹层里藏着一件好东西——') },
      ],
    },
    {
      id: 'guai_deng', guai: true, title: '雾夜引路灯',
      text: '浓雾里飘着一盏白灯笼，不紧不慢在前方引路，从来不肯回头。',
      choices: [
        { label: '跟灯走一段', fx: r => {
          const n = U.randInt(1, 2);
          r.pendingJump = Math.min(CONFIG.diffOf(r).layers, r.layer + n);
          return `灯在岔路口停了停，替你多照出 ${n} 关好路。回头时灯已不见。`;
        } },
        { label: '让灯先走', fx: r => {
          const mh = Talents.maxHp(r);
          r.hp = Math.min(mh, r.hp + 1);
          return '你侧身让路，雾气忽然散开一角，月色入怀，回了一条命。';
        } },
      ],
    },
    {
      id: 'guai_yu', guai: true, title: '雨夜叩门',
      text: '破庙漏雨的夜里，门外传来叩门声，三下一停，天亮也不歇。',
      choices: [
        { label: '起身开门', fx: r => '门外无人，只有雨。你却在这场雨里听懂了些什么。' + Events.randGongfa(r) },
        { label: '蒙被数到天亮', fx: r => { r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 3); return '数到第九百九十七下，敲门声停了。心神竟前所未有地安定，灵力 +3。'; } },
      ],
    },
    {
      id: 'guai_yuan', guai: true, title: '怨戏台',
      text: '荒村戏台的锣鼓自己响了起来，台上戏子水袖翻飞，唱的竟是你今日进山的遭遇。',
      choices: [
        { label: '打赏叫好', fx: r => { r.merit += Math.round(15 * Talents.evMult(r)); return '你掷出一串铜钱。戏子朝你端端正正一拜，锣鼓声歇，功德 +15。'; } },
        { label: '听完这折戏', fx: r => { Events.add(r, 'huichun'); r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 3); return '戏到动人处你落下泪来。散场时手里多了枚【回春丹】，灵力 +3。'; } },
      ],
    },
    {
      id: 'guai_wedding', guai: true, title: '百鬼娶亲',
      text: '山道上忽然亮起一长串红灯笼，唢呐声由远及近——迎亲的队伍没有一个人有脚。',
      choices: [
        { label: '退到道旁让路', fx: r => {
          r.merit += Math.round(12 * Talents.evMult(r));
          return '轿帘掀开一角，冲你抛了颗喜糖。沾了喜气，功德 +12。';
        } },
        { label: '混进队伍讨喜酒', fx: r => Events.randItem(r, '喜酒入喉是温的。队伍散进雾里，你手里多出个红纸包，') },
      ],
    },
    {
      id: 'guai_ink', guai: true, title: '砚中画像',
      text: '荒学塾的砚台里，残墨自己洇开，画出了你的侧脸——比真实的你多了一道疤。',
      choices: [
        { label: '问它为何多画', fx: r => {
          r.merit += Math.round(10 * Talents.evMult(r));
          return '墨迹顿了顿，在画角题了两个字：防身。功德 +10。';
        } },
        { label: '把画收进怀里', fx: r => '墨像入怀的重量，像多背了一个人的命。' + Events.randGongfa(r) },
      ],
    },
    {
      id: 'guai_wellread', guai: true, title: '井底读书声',
      text: '半夜路过枯井，井底传来朗朗读书声，一句一顿，像在等人应和。',
      choices: [
        { label: '应了下半句', fx: r => '井底静了片刻，飘上来一句：「孺子可教。」' + Events.randGongfa(r) },
        { label: '拱手道别', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 3);
          return '读书声停了，井水映出一轮好月。灵力 +3。';
        } },
      ],
    },
    {
      id: 'guai_bridge', guai: true, title: '回头桥',
      text: '一座独木桥横在雾里，桥头木牌歪歪扭扭：「过桥莫回头。」',
      choices: [
        { label: '径直走过去', fx: r => {
          r.merit += Math.round(12 * Talents.evMult(r));
          return '身后脚步声跟了一路，落桥那刻全散了。功德 +12。';
        } },
        { label: '偏要回头', fx: r => {
          r.hp = Math.min(Talents.maxHp(r), r.hp + 1);
          return '你回头看见的，是自己来时的路。眼泪掉下去，胸口却热了。回了一条命。';
        } },
      ],
    },
    {
      id: 'guai_frost', guai: true, title: '霜花成字',
      text: '破屋的窗棂上，霜花一夜之间结成了字，笔画端正，是个「归」字。',
      choices: [
        { label: '照着描一遍', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 4);
          return '指尖过处霜花微融，一股暖意顺笔入了心神。灵力 +4。';
        } },
        { label: '呵气化开它', fx: r => {
          r.merit += Math.round(8 * Talents.evMult(r));
          return '霜字化成水痕，像谁替你叹了口气。功德 +8。';
        } },
      ],
    },
    {
      id: 'guai_watchman', guai: true, title: '哑更夫',
      text: '打更的梆子声在巷口响，更夫的嘴却一张一合不出声——他敲的不是更，是口信。',
      choices: [
        { label: '替他喊一嗓子', fx: r => {
          r.merit += Math.round(10 * Talents.evMult(r));
          return '你喊了声「天干物燥」，更夫深深一揖，梆子声轻快了。功德 +10。';
        } },
        { label: '陪他走一更', fx: r => {
          r.hp = Math.min(Talents.maxHp(r), r.hp + 1);
          return '一更走完，梆子声里你的脚步稳了很多。回了一条命。';
        } },
      ],
    },
    {
      id: 'guai_paper_bridge', guai: true, title: '铺满纸钱的桥',
      text: '桥面撒满纸钱，桥头石墩上搁着个缺口碗，碗沿磨得发亮——过桥的都放一枚。',
      choices: [
        { label: '放一枚铜钱（-8功德）', fx: r => {
          if (r.merit < 8) {
            r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 2);
            return '你摸了摸口袋，桥下的水声替你叹了口气。灵力 +2。';
          }
          r.merit -= 8;
          r.hp = Math.min(Talents.maxHp(r), r.hp + 1);
          return '走过桥，脚步轻得不像自己。回了一条命。';
        } },
        { label: '蹚水绕过去', fx: r => {
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 2);
          return '鞋袜全湿，好在没惊动什么。灵力 +2。';
        } },
      ],
    },
    {
      id: 'guai_monkey', guai: true, title: '知祸福的白猴',
      text: '白猴守着一面「知祸福」幡，爪里攥把竹签，见了你就把签筒往你面前推了推。',
      choices: [
        { label: '抽一签（-5功德）', fx: r => {
          if (r.merit < 5) return '白猴把签筒收了回去，撇了撇嘴。';
          r.merit -= 5;
          if (Math.random() < 0.6) return Events.randGongfa(r);
          r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 4);
          return '签文都写着好话，猴子的笑也像真笑。灵力 +4。';
        } },
        { label: '只看不抽', fx: r => {
          r.merit += Math.round(4 * Talents.evMult(r));
          return '白猴百无聊赖，翻了个跟斗给你看。功德 +4。';
        } },
      ],
    },
    {
      id: 'guai_incense', guai: true, title: '树荫里的一炷香',
      text: '大槐树下立着座无名香炉，香灰新旧层叠。树影在地上画了个圈，圈里凉快得很。',
      choices: [
        { label: '续一炷香（-6功德）', fx: r => {
          if (r.merit < 6) return '香炉是旧的，你的口袋也是。';
          r.merit -= 6;
          r.yaoqi = Math.max(0, (r.yaoqi || 0) - 1);
          return '树影圈里坐了片刻，身上的贪气淡了。妖气 -1（奖励倍率回落）。';
        } },
        { label: '圈外歇脚', fx: r => {
          const mh = Talents.maxHp(r), h = Math.max(1, Math.round(mh * 0.1));
          r.hp = Math.min(mh, r.hp + h);
          return `圈外也有荫，只是没那么凉快。补${h}条命。`;
        } },
      ],
    },
    {
      id: 'guai_shadow', guai: true, title: '长出一截的影子',
      text: '灯下你的影子比外人多出一截，多出的那截在朝你摆手。',
      choices: [
        { label: '当没看见', fx: r => {
          r.merit -= 8;
          return '影子安静下来。你觉得兜里轻了，摸出来的铜钱少了几枚。功德 -8。';
        } },
        { label: '回头问它要什么（-10功德）', fx: r => {
          if (r.merit < 10) return '影子摆了摆手，像在说算了。';
          r.merit -= 10;
          return Events.randItem(r, '影子指了指你身后。你把带不动的行李留下，它递上来——');
        } },
      ],
    },
  ],

  // 门牌分类（v8：赌狗直话线索用）——luck 稳赚不赔 / risk 富贵险中求 / jump 跳层
  CAT: {
    spring: 'luck', stele: 'luck', elder: 'luck', bell: 'luck', child: 'luck',
    moon: 'luck', graves: 'luck', brokensword: 'luck', lamp_elder: 'luck',
    merchant: 'risk', herb: 'risk', cave: 'risk', altar: 'risk', canjuan: 'risk',
    blood_stone: 'risk', dice_yao: 'risk',
    crane: 'jump', rift: 'jump', valley: 'jump', jade: 'jump',
  },

  // 按 id 回灌完整事件对象（descriptor 快照只存 id：JSON 深拷会丢 choices[].fx 函数）
  byId(id) {
    return this.POOL.find(e => e.id === id) || this.GUAIPool.find(e => e.id === id) || null;
  },

  random(r) {
    r.seenEvents = r.seenEvents || [];
    const ok = e => (!e.cond || e.cond(r)) && !r.seenEvents.includes(e.id);
    const normal = this.POOL.filter(ok);
    const guai = this.GUAIPool.filter(ok);          // 妖谭池：15% 权重随机触发（v9 回归）
    const src = (guai.length && Math.random() < 0.15) ? guai
              : (normal.length ? normal : this.POOL.filter(e => !e.cond || e.cond(r)));
    const ev = U.pick(src);
    if (!ev.cat) ev.cat = this.CAT[ev.id] || 'luck'; // 门牌线索分类（赌狗直话）
    r.seenEvents.push(ev.id);
    return ev;
  },

  randomGuai(r) {                                     // 怪谈独抽：30波波间掉落用（见过的跳过，池尽回普通池）
    r.seenEvents = r.seenEvents || [];
    const unseen = this.GUAIPool.filter(e => !r.seenEvents.includes(e.id));
    return unseen.length ? U.pick(unseen) : this.random(r);
  },

  choose(r, ev, idx) {
    const text = ev.choices[idx].fx(r);
    if (Origins.has(r, 'jianduo')) { const g = Math.round(5 * Talents.evMult(r)); r.merit += g; return `${text}（见多识广，功德 +${g}）`; }   // 见多识广：事事长见识
    return text;
  },
};
