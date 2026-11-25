// ============================================================
// 随机事件系统（文字游戏式）：事件池 / 功法 / 道具
// 事件 = title + text + choices[]，choice.fx(r) 返回结果文字
// 功法 = Run 内被动叠加；道具 = 背包 3 格，可在战斗中使用
// ============================================================
const Events = {
  // ---- 功法 ----
  GONGFA: {
    tuna:    { name: '吐纳诀',   desc: '每进入新房间回复15%气血' },
    chiyang: { name: '赤阳功',   desc: '攻击+12%，每次受伤额外+2' },
    guixi:   { name: '龟息功',   desc: '受到的伤害-25%' },
    yufeng:  { name: '御风步',   desc: '移动速度+15%' },
    jingang: { name: '金刚体',   desc: '气血上限+40' },
    jianxin: { name: '剑心通明', desc: '技能冷却-30%' },
    // ---- 奇功·规则改写（拿到之后打法就变了） ----
    jianmang: { name: '剑芒',   desc: '普攻弹射最近另一妖50%伤害', qj: true },
    lianzhu:  { name: '连珠',   desc: '每第3次普攻必定暴击', qj: true },
    jiali:    { name: '借力打力', desc: '荆棘反伤×3并减速攻击者', qj: true },
    shixue:   { name: '噬血',   desc: '普攻命中吸血2点', qj: true },
    yushuang: { name: '余霜',   desc: '技能命中后下一普攻+50%', qj: true },
    dizhen:   { name: '震地',   desc: '暴击附带0.8秒眩晕', qj: true },
    guihuo:   { name: '鬼火',   desc: '灼杀爆火，波及60px并延烧', qj: true },
    hansui:   { name: '寒髓',   desc: '被减速的妖物受伤+25%', qj: true },
    bingpo:   { name: '冰爆',   desc: '定身破碎时炸一圈（0.8×攻）', qj: true },
    shezhao:  { name: '摄魂',   desc: '击杀后1.5秒内伤害+20%', qj: true },
    jinzhao:  { name: '金身残照', desc: '护盾存在时普攻+20%', qj: true },
    yaochao:  { name: '妖潮',   desc: '本房每杀一妖伤害+3%（上限45%）', qj: true },
    // ---- 奇功·双刃（强上限+明确代价，残卷所载） ----
    ranxue:   { name: '燃血诀', desc: '伤害+30%；每秒流失1%上限气血', shuang: true },
    pofu:     { name: '破釜',   desc: '满血时伤害+50%；掉血即失效', shuang: true },
    gudu:     { name: '搏命',   desc: '血<40%伤害+30%；血>70%受伤+50%', shuang: true },
    xueji:    { name: '血祭',   desc: '击杀回10气血；灵力获取减半', shuang: true },
    xunlei:   { name: '迅雷罡', desc: '攻速+35%；伤害-20%', shuang: true },
    huangquan:{ name: '黄泉逆行', desc: '血<20%受伤减半且伤害+50%；血>80%受伤+20%', shuang: true },
    sanwei:   { name: '三昧真火', desc: '技能范围+40%；技能冷却+30%', shuang: true },
    wuxiang:  { name: '伏魔无相', desc: '念咒伤害×1.5；念咒不再回血', shuang: true },
  },
  has(r, id) { return (r.gongfa || []).includes(id); },
  learn(r, id) { if (!this.has(r, id)) r.gongfa.push(id); },

  // 随机悟一门未学功法；全学完则折功德
  randGongfa(r) {
    const missing = Object.keys(this.GONGFA).filter(id => !this.has(r, id));
    if (!missing.length) { r.merit += Math.round(15 * Talents.evMult(r)); return '你已尽悟诸法，化为功德 +15。'; }
    const id = U.pick(missing);
    this.learn(r, id);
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
    huichun:    { name: '回春丹', desc: '回复50%气血', w: 3 },
    hufu:       { name: '护身符', desc: '致命伤免死并回30%（自动）', w: 2 },
    yaodan:     { name: '妖丹',   desc: '使用：功德+25', w: 2 },
    linglu:     { name: '灵露',   desc: '使用：灵力+5', w: 3 },
    jinchuang:  { name: '金疮药', desc: '回复30%气血（至少1点）', w: 2 },
    dahuandan:  { name: '大还丹', desc: '回复全部气血', w: 1 },
    gaoxiang:   { name: '高香',   desc: '使用：功德+60', w: 1 },
    lingye:     { name: '灵液',   desc: '使用：灵力+8', w: 2 },
    anshenxiang:{ name: '安神香', desc: '使用：妖气-2（倍率回落）', w: 2 },
    jinzhongfu: { name: '金钟符', desc: '使用：护盾+2（通常挡两次受击）', w: 2 },
    qingxinfu:  { name: '清心符', desc: '使用：解冰冻·石化·减速，1.5秒内免控', w: 2 },
    tianleifu:  { name: '天雷符', desc: '使用：天雷洗地，全场妖物受3×攻伤害', w: 1 },
    xisuidan:   { name: '洗髓丹', desc: '使用：心上限+1（本局）', w: 1 },
    zhuxingjiu: { name: '壮行酒', desc: '使用：本波伤害+25%', w: 2 },
    shenxingfu: { name: '神行符', desc: '使用：本关移速+20%', w: 2 },
    mihunxiang: { name: '迷魂香', desc: '使用：全场妖物减速4秒（妖王减半）', w: 2 },
  },
  bagCap(r) { return Origins.bagCap(r); },                 // 行囊阔绰命格 → 4 格
  add(r, id) {
    if (r.items.length >= this.bagCap(r)) return false;
    r.items.push(id);
    return true;
  },
  randItem(r, text) {                       // 得随机道具（按 w 加权）；满则折功德
    const pool = [];
    Object.keys(this.ITEMS).forEach(k => { for (let i = 0, n = this.ITEMS[k].w || 1; i < n; i++) pool.push(k); });
    const id = U.pick(pool);
    if (this.add(r, id)) return `${text}得【${this.ITEMS[id].name}】。`;
    r.merit += Math.round(10 * Talents.evMult(r));
    return `${text}行囊已满，折作功德 +10。`;
  },
  use(r, id) {
    const i = r.items.indexOf(id);
    if (i < 0) return null;
    let text = '';
    const hollow = CONFIG.ROGUE.MODES[r.mode].empty;     // 读狗杠杆透支：心是窟窿，回血/加心上限的都折功德
    if (id === 'huichun') {
      if (hollow) { r.merit += Math.round(15 * Talents.evMult(r)); r.items.splice(i, 1); return '空心回不了血，化成功德 +15。'; }
      const mh = Talents.maxHp(r), heal = Math.max(1, Math.round(mh * 0.5 * (1 + 0.3 * Talents.count(r, 16)) * (Origins.has(r, 'yaoxiang') ? 1.5 : 1)));   // 药匣 + 仙·药香
      r.hp = Math.min(mh, r.hp + heal);
      text = `回春化雾，气血 +${heal}。`;
    } else if (id === 'yaodan') {
      r.merit += Math.round(25 * Talents.evMult(r));
      text = '药力化开，功德 +25。';
    } else if (id === 'linglu') {
      r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + 5);
      text = '灵露入腹，灵力 +5。';
    } else if (id === 'jinchuang') {
      if (hollow) { r.merit += Math.round(10 * Talents.evMult(r)); r.items.splice(i, 1); return '空心回不了血，化成功德 +10。'; }
      const mh = Talents.maxHp(r), heal = Math.max(1, Math.round(mh * 0.3 * (Origins.has(r, 'yaoxiang') ? 1.5 : 1)));   // 仙·药香
      r.hp = Math.min(mh, r.hp + heal);
      text = `金疮药止血，气血 +${heal}。`;
    } else if (id === 'dahuandan') {
      if (hollow) { r.merit += Math.round(15 * Talents.evMult(r)); r.items.splice(i, 1); return '空心回不了血，化成功德 +15。'; }
      r.hp = Talents.maxHp(r);
      text = '大还丹入腹，气血全满。';
    } else if (id === 'gaoxiang') {
      r.merit += Math.round(60 * Talents.evMult(r));
      text = '高香一炷，功德 +60。';
    } else if (id === 'lingye') {
      r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + 8);
      text = '灵液入腹，灵力 +8。';
    } else if (id === 'anshenxiang') {
      r.yaoqi = Math.max(0, (r.yaoqi || 0) - 2);
      text = '安神香一点，妖气 -2（收益倍率回落）。';
    } else if (id === 'jinzhongfu') {
      r.shield += 2;
      text = '金钟罩体，护盾 +2。';
    } else if (id === 'xisuidan') {
      if (hollow) { r.merit += Math.round(15 * Talents.evMult(r)); r.items.splice(i, 1); return '透支之躯洗不动髓，化成功德 +15。'; }
      r.maxHpBonus += 1;
      r.hp = Math.min(Talents.maxHp(r), r.hp + 1);       // 照升级先例补一颗当前心
      text = '洗髓伐毛，心上限 +1（本局）。';
    } else if (id === 'zhuxingjiu') {
      r._zhuxingWave = r.wave;                           // 本波有效，跨波自动失效（等值比较，无清理点）
      text = '酒壮怂人胆，本波伤害 +25%。';
    } else if (id === 'shenxingfu') {
      r._shenxingLayer = r.layer;                        // 本关有效，跨关自动失效
      text = '神行上路，本关移速 +20%。';
    } else return null;                                  // 清心/天雷/迷魂在 room.js 战斗现场结算
    r.items.splice(i, 1);
    if (Origins.has(r, 'taotie')) r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + 1);   // 饕餮：吃什么都顺一口灵力
    return text;
  },

  // ---- 事件池 ----
  POOL: [
    {
      id: 'spring', title: '山涧灵泉',
      text: '林间小潭泛着微光，寒气沁人，潭底似有灵砂闪动。',
      choices: [
        { label: '掬水饮下', fx: r => {
          const mh = Talents.maxHp(r), h = Math.round(mh * U.randInt(25, 40) / 100);
          r.hp = Math.min(mh, r.hp + h);
          return `清泉入腹，气血 +${h}。`;
        } },
        { label: '汲水携行', fx: r => {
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
        { label: '以功德求丹', fx: r => {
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
          return Events.randItem(r, '妖物反噬咬了你一口（气血 -' + hurt + '），但') ;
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
          return `亡者安息，功德 +8，气血 +${h}。`;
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
          r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + 3);
          r.merit += Math.round(4 * Talents.evMult(r));
          return '钟声涤荡心神，灵力 +3，功德 +4。';
        } },
        { label: '钟下默祷', fx: r => {
          const mh = Talents.maxHp(r), h = Math.round(mh * 0.2);
          r.hp = Math.min(mh, r.hp + h);
          return `心神安宁，气血 +${h}。`;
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
          return `归途中被守园妖鹊啄伤（气血 -${hurt}），但得【回春丹】×2。`;
        } },
      ],
    },
    {
      id: 'cave', title: '妖穴洞口',
      text: '山壁上有个黑黢黢的洞口，隐约透出宝光，也透出腥风。',
      choices: [
        { label: '摸进去', fx: r => {
          r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + 4);
          r.merit += Math.round(10 * Talents.evMult(r));
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.1);
          r.hp = Math.max(1, r.hp - hurt);
          return `洞底有妖兽巢穴遗落的宝物：灵力 +4，功德 +10（气血 -${hurt}）。`;
        } },
        { label: '绕开走', fx: r => '腥风太重，你掩鼻绕行。' },
      ],
    },
    {
      id: 'moon', title: '溪中月影',
      text: '夜色下溪水映着圆月，波光如练，四下寂静。',
      choices: [
        { label: '静坐悟道', fx: r => Events.randGongfa(r) },
        { label: '掬水洗伤', fx: r => {
          const mh = Talents.maxHp(r), h = Math.round(mh * 0.25);
          r.hp = Math.min(mh, r.hp + h);
          return `月光似有凉意，气血 +${h}。`;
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
          r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + 5);
          return '香烟笔直上升，灵力 +5。';
        } },
        { label: '拿走供品', fx: r => {
          r.merit += Math.round(12 * Talents.evMult(r));
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.15);
          r.hp = Math.max(1, r.hp - hurt);
          return `供品值些钱，功德 +12——夜里却辗转难眠（气血 -${hurt}）。`;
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
          return `风雷相送，扶摇直上 ${up} 层——高处妖物可是一击毙命！`;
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
          return `指尖磨血，攀回崖顶（气血 -${hurt}）。`;
        } },
      ],
    },
    {
      id: 'jade', title: '玉简传讯', cond: r => r.layer >= 3,
      text: '一枚玉简破空而至，悬在眼前刻下涟漪般的符纹，似乎记着一条登天梯的路。',
      choices: [
        { label: '按图御行', fx: r => {
          if (Math.random() < 0.4) {
            const back = U.randInt(1, 2);
            r.pendingJump = Math.max(1, r.layer - back);
            return `符纹崩碎，气流反卷——你被卷回了 ${back} 层！`;
          }
          const up = U.randInt(2, 5);
          r.pendingJump = Math.min(CONFIG.diffOf(r).layers, r.layer + up);
          return `玉简引路，瞬息千里——直上 ${up} 层！`;
        } },
        { label: '收起玉简慢慢参详', fx: r => {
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
        { label: '刻血换宝（-2成血）', fx: r => {
          const mh = Talents.maxHp(r), hurt = Math.round(mh * 0.2);
          r.hp = Math.max(1, r.hp - hurt);
          return Equip.gainOrMerit(r, r.layer, `血渗进石纹，凹槽里吐出一物（气血 -${hurt}）：`);
        } },
        { label: '焚香还愿（-10功德，回三成血）', fx: r => {
          if (r.merit < 10) return '功德不足，石像闭目不理。';
          r.merit -= 10;
          const mh = Talents.maxHp(r), h = Math.round(mh * 0.3);
          r.hp = Math.min(mh, r.hp + h);
          return `石像睁眼，血槽泛光，气血 +${h}。`;
        } },
      ],
    },
    {
      id: 'dice_yao', cat: 'risk', cond: r => r.layer >= 4, title: '押坊妖骰',
      text: '山洞里支着张骰桌，独眼妖荷官摇着骰盅：「客官，玩一把？吃喝玩乐都是赔，只有押注有来回。」',
      choices: [
        { label: '我押一包辣条 · 8功德（五五开）', fx: r => {
          if (r.merit < 8) return '押金都不够，荷官斜眼看你。';
          if (Math.random() < 0.5) { r.merit += Math.round(14 * Talents.evMult(r)); return '骰子停住——开的是你的点数！功德 +14。'; }
          r.merit -= 8;
          return '骰子停住——荷官笑出了声。功德 -8。';
        } },
        { label: '押20功德 · 三成胜', fx: r => {
          if (r.merit < 20) return '荷官掂了掂你的钱袋：「不够格。」';
          if (Math.random() < 0.3) { r.merit += Math.round(50 * Talents.evMult(r)); return '豹！满桌妖物都静了。功德 +50。'; }
          r.merit -= 20;
          return '荷官收钱的手比你的眼睛还快。功德 -20。';
        } },
        { label: '不玩', fx: r => '你转身就走，身后飘来一声「怂」。庄家放下助人情结，尊重你的命运。' },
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
          return '灯苗窜高，又稳稳落下。你身上的贪气淡了些，妖气 -2（守宝妖变少、奖励倍率回落）。［反转术式］';
        } },
        { label: '借火歇脚', fx: r => {
          const mh = Talents.maxHp(r), h = Math.round(mh * 0.1);
          r.hp = Math.min(mh, r.hp + h);
          return `老人往旁边挪了挪。火光烘着肩膀，气血 +${h}。`;
        } },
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
          return `磨牙声竟成了摇篮曲，你睡得出奇安稳，回了一颗心。`;
        } },
      ],
    },
    {
      id: 'guai_zhiren', guai: true, title: '纸人递信',
      text: '山道转角立着个纸人，双手捧着封信，信封上端端正正写着你的名字。',
      choices: [
        { label: '收下信', fx: r => { r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + 4); return '信里只有一片干荷叶，清香入腹，灵力 +4。'; } },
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
          return '你侧身让路，雾气忽然散开一角，月色入怀，回了一颗心。';
        } },
      ],
    },
    {
      id: 'guai_yu', guai: true, title: '雨夜叩门',
      text: '破庙漏雨的夜里，门外传来叩门声，三下一停，天亮也不歇。',
      choices: [
        { label: '起身开门', fx: r => '门外无人，只有雨。你却在这场雨里听懂了些什么。' + Events.randGongfa(r) },
        { label: '蒙被数到天亮', fx: r => { r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + 3); return '数到第九百九十七下，敲门声停了。心神竟前所未有地安定，灵力 +3。'; } },
      ],
    },
    {
      id: 'guai_yuan', guai: true, title: '怨戏台',
      text: '荒村戏台的锣鼓自己响了起来，台上戏子水袖翻飞，唱的竟是你今日进山的遭遇。',
      choices: [
        { label: '打赏叫好', fx: r => { r.merit += Math.round(15 * Talents.evMult(r)); return '你掷出一串铜钱。戏子朝你端端正正一拜，锣鼓声歇，功德 +15。'; } },
        { label: '听完这折戏', fx: r => { Events.add(r, 'huichun'); r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + 3); return '戏到动人处你落下泪来。散场时手里多了枚【回春丹】，灵力 +3。'; } },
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
