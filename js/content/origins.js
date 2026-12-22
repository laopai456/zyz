// ============================================================
// 开局命格：每次开 run 抽三选一（六档品阶加权），整局生效
// 凡命(白)/灵命(绿)/玄命(蓝)/异命(紫)/仙命(金)/禁忌命(红)
// 白绿蓝开局全有；紫/金/红打过关底妖王逐档解锁，解锁是永久的（2026-12-02 用户令，参悟屏退役；见 Save.tierOpen）
// 2026-12-02 用户拍「命格按建议改」：紫金红从多到少——紫 4→21 / 金 26→14 / 红 15→10（金降紫 17 条、红降金 5 条；名单见 2026-12-02 汇报）。心法那边的「余烬」没动（用户只说了命格）
// 效果出口供 Talents / Events / Rogue 组合
// ============================================================
const Origins = {
  TIERS: ['', '', '', '', '', '', '神曲'],   // 阶名退役（2026-12-18 用户拍「只保留七彩神曲，其他阶名都不要了，直接看颜色」）：空档卡顶不画字，认档全走卡框颜色；数组占位必须留着（卡顶绘制/蜕变横幅按档位取字，神曲留档七彩）
  TIER_COLOR: ['#e6eaf4', '#7de89a', '#6ab4f0', '#c8a2ff', '#ffd166', '#ff6b81', '#ffffff'],   // 七彩命静态兜底白——实际卡面/光焰走霓虹流光（色相随时间转圈）
  SHIGU_DPS: [2, 4, 8, 14, 24],                     // 蚀骨蛊五阶：每秒蚀毒伤害（对 thresholds 4/10/18/26）
  XJ_KILLS: [8, 6, 5, 4, 3],                        // 血晶五阶：每杀X只护盾+1层（波末清空，2026-11-30 用户拍）

  DATA: [
    // ---- 凡命（白）=融合饲料：卡下注释只画融合进度 X/6（2026-12-15 用户拍「顶多加个1/6的提示」选活进度；句子版「全程白阶心法-关6融合七彩命」被毙） ----
    { id: 'fuze',    name: '恭喜发财', tier: 0, desc: '开局功德 +80' },
    { id: 'jianbu',  name: '像风一样', tier: 0, desc: '移动速度 +8%' },
    { id: 'yaodao',  name: '你的背包', tier: 0, desc: '行囊扩至四格' },
    // ---- 灵命（绿） ----
    { id: 'xuewang', name: '身体健康', tier: 1, desc: '寿命上限 +1' },
    { id: 'jingli',  name: '面具', tier: 1, desc: '每层开始 +2 灵力' },
    // ---- 玄命（蓝） ----
    { id: 'tiegu',   name: '难念的经', tier: 2, desc: '每波开始，护盾+1层' },
    { id: 'jianzhong', name: '踏山河', tier: 2, desc: '技能冷却 -10%' },
    // ---- 异命（紫） ----
    { id: 'tiansha', name: '孤独患者', tier: 3, desc: '攻击 +12%，寿命上限 -1', capCut: 1 },
    { id: 'buzhui',  name: '年轮', tier: 3, desc: '每层开始回 15% 寿命' },
    { id: 'shilai',  name: '魔鬼邂逅', tier: 3, desc: '奇石自动飞向你' },   // 2026-12-15 用户拍「自动吸取奇石」：12-15 高手机器人报告「乱战里奇石基本捡不到、必杀开不出去」——紫命=节奏型，把必杀的供给从看运气变成稳定送到手（名字「石来运转」是词单，待用户过目）；12-15 压简 3行→1行
    // ---- 仙命（金） ----
    { id: 'jiushi',  name: '刀剑如梦', tier: 4, gmerit: true, desc: '每100功德，攻击+5%' },   // 2026-12-11 用户拍「攻击力等于功德」：换算口径+5%/百（已赚口径=CONFIG.meritEarned，邪修负底盘不挡路；三模式通用；花功德即掉攻，钱包即武力）；gmerit=功德成长标记→卡标「可成长」
    { id: 'shashen', name: '我没那种命', tier: 4, desc: '击杀回6条命' },
    { id: 'gongde',  name: '乱世巨星', tier: 3, desc: '击杀功德获取 +20%' },
    { id: 'xianlin', name: '借过一下', tier: 3, desc: '移速 +15%，技能冷却 -15%' },
    { id: 'hudie', name: '蝴蝶效应', tier: 4, desc: '杀一只，在场同类全灭' },   // 2026-12-16 用户亲出整张卡（名字+金色+机制）；2026-12-17 用户改口径「在场的所有同名怪全灭，不影响再次刷新出该类怪物」=绝迹机制退役，desc 同步去掉「本局绝迹」；连锁按同名家族算一家（皮底名，_d 变种皮同家；唤妖师帮手穿燕妖皮=燕妖家、感染同化体=infect 家——账本类≠玩家眼里同类的坑）；圈外只留妖王/守关妖（精英照触发照被扫；杀妖王守关浮字教一次）；连锁死算2只讨伐不结账（天雷收账口径+用户拍「讨伐数X2统计」）；雷劈不算亲手斩；BUTTERFLY_* 顶层常数
    { id: 'juebieshi', name: '诀别诗', tier: 4, modes: ['lever'], desc: '寿命锁定 1，多余寿命折算成攻击。' },   // 2026-12-17 用户亲拍机制+文案（原话「寿命锁定 1 ，多余寿命折算成攻击。」逐字收，只去了逗号前多余空格）；衰减阶梯5/3/2%挂顶层CONFIG.JUEBIESHI_RATES（sim真值探针定）；锁上限走 Talents.maxHp 包装（折算读 maxHpRaw-1：捡命涨攻、借据/丹固醇削上限也削攻，一个公式）；透支反噬「打死不收」与赌桌五件「永远留1心」守卫现成兜底=赌桌经济冻结是牌面代价；典当契押命在1心局变免费白送→摊牌滤除（room._contractList）
    // ---- 禁忌命（红） ----
    { id: 'tidie',   name: '向天再借五百年', tier: 5, desc: '每层免死，回 30% 寿命' },
    { id: 'duoshe',  name: '男儿当自强', tier: 5, desc: '攻击 +25%，寿命上限 -2', capCut: 2 },
    { id: 'nitian',  name: '沧海一声笑', tier: 5, desc: '寿命上限 +2，开局功德 +200' },
    { id: 'buhua',   name: '铁血丹心', tier: 4, desc: '受控时长减半，每中一次控回 1 灵力' },
    // ---- v9.1 反制/遭遇流批（命格管「你会遇到什么」，天赋管「遇到之后榨多少」） ----
    { id: 'shigu',   name: '蚀骨蛊', tier: 1, growth: true,
      names: ['蚀骨蛊', '蚀髓蛊', '蚀魂蛊', '万蛊图', '万蛊'],
      descs: ['命中附蚀毒：每秒掉血 2', '命中附蚀毒：每秒掉血 4', '命中附蚀毒：每秒掉血 8', '命中附蚀毒：每秒掉血 14', '命中附蚀毒：每秒掉血 24'],
      thresholds: [4, 10, 18, 26] },
    { id: 'weiya',   name: '剑魂', tier: 2, desc: '煞气压场：全场妖物移速 -10%' },
    { id: 'tianyan', name: '明年今日', tier: 0, desc: '每波清完，先知道下一波掉什么' },
    { id: 'caixing', name: '天外来物', tier: 0, desc: '补给和奇遇变多，无事变少' },
    { id: 'huofu',   name: '爱拼才会赢', tier: 2, desc: '遇上的事收益翻倍，但每波要多杀一只' },   // 2026-12-15 用户拍换：原「裙下之臣」字面撞微信审核低俗词库
    { id: 'pojun',   name: '枪火', tier: 3, desc: '无视一切减伤' },
    { id: 'cangbao', name: '炼金术', tier: 3, desc: '每口宝箱打开永远是双份' },
    { id: 'budexian', name: '凡人歌', tier: 5, desc: '波波有事发生，就是每件事都打对折' },
    { id: 'sangdan', name: '孤勇者', tier: 4, desc: '你被控的瞬间，控你的妖也被定身1秒' },
    // ---- 成长命格（绿起步，随波蜕变；越往后越慢：4/10/18/26 波四道坎，金→红最难破） ----
    { id: 'xuejingG', name: '血晶', tier: 1, growth: true,
      names: ['血晶', '血玉', '血珀', '血河图', '认真的血'],
      descs: ['每杀8只护盾+1层（波末清空）', '每杀6只护盾+1层（波末清空）', '每杀5只护盾+1层（波末清空）', '每杀4只护盾+1层（波末清空）', '每杀3只护盾+1层（波末清空）'],   // 旧「击杀回复N条命」=旧血量制残留+超模，2026-11-30 用户拍改护盾
      thresholds: [4, 10, 18, 26] },
    { id: 'potongG', name: '破铜', tier: 1, growth: true,
      names: ['破铜', '铜精', '铜魂', '金铁图', '金钟罩铁布衫'],
      descs: ['攻击 +3%', '攻击 +7%', '攻击 +12%', '攻击 +18%', '攻击 +28%'],
      thresholds: [4, 10, 18, 26] },
    { id: 'fuzhongG', name: '福种', tier: 1, growth: true,
      names: ['福种', '福苗', '福树', '福缘图', '十面埋福'],
      descs: ['功德获取 +5%', '功德获取 +12%', '功德获取 +20%', '功德获取 +30%', '功德获取 +45%'],
      thresholds: [4, 10, 18, 26] },
    { id: 'jiyingG', name: '疾影', tier: 1, growth: true,
      names: ['疾影', '疾风', '疾雷', '罡风图', '面对疾风吧'],
      descs: ['移动速度 +4%', '移动速度 +8%', '移动速度 +13%', '移动速度 +19%', '移动速度 +26%'],
      thresholds: [4, 10, 18, 26] },
    // ---- v9.4 规则命格批：禁忌管「你要付什么代价」，金命管「世界给你什么方便」——条条挂活钩，鸡肋与苛刻自便 ----
    { id: 'taozhai',    name: '命硬', tier: 5, desc: '每波有突变妖物 - 击杀功德+40%' },   // 2026-12-15 压简批：「词缀」=开发词玩家没见过，伞词用户拍「突变妖物」；「必有+逗号」会把 9 单位行画成 108px 超框、8 字直排又劈出孤儿字，松成「每波有」正好两行干净落框
    { id: 'xueqi',      name: '小人国', tier: 5, desc: '闪身步无敌翻倍，冷却+60%' },
    { id: 'yaoluan',    name: '神啊救救我吧', tier: 5, desc: '精英出没翻倍，终关妖王血 -20%' },
    { id: 'sancai',     name: '尸变', tier: 5, desc: '结算后继续闯关 - 功德减半，奇遇翻倍' },
    { id: 'kongshou',   name: '无人之境', tier: 4, desc: '不再掉补给，击杀功德 +1' },
    { id: 'tanpiao',    name: '弱水三千', tier: 4, desc: '行囊扩至六格；装满后再捡的道具折成功德，只 +5' },
    { id: 'guzhu',      name: '指纹', tier: 4, desc: '每波都能收手，但只有两件挑' },
    { id: 'ximing',     name: '罗生门', tier: 4, desc: '挨打后无敌减半，闪身步冷却-40%' },   // 12-17 用户拍「仙命·」前缀去掉（六张金命全抹，卡池一个格式）；2026-12-15 压简批：两句换序避开逗号跟英文块拼行   // 2026-12-15 压简批：原句第一行「闪身步冷却 -40%，」画出来约103px超卡框（用户实拍），两句换序避开逗号跟英文块拼行；只丢「时间」两字
    { id: 'huyufu',     name: '防不胜防', tier: 3, desc: '开局行囊自带一枚护身符' },
    { id: 'shunfeng',   name: '天下无双', tier: 3, desc: '每层第一波少杀 2 只，层末灵力 +1' },
    { id: 'shuangtiao', name: '大开眼界', tier: 4, desc: '收手挑宝变四选一' },
    { id: 'zhaocaijin', name: '无条件', tier: 4, desc: '补给功德翻倍，附带装备品质更高' },
    { id: 'jubao',      name: '好运来', tier: 3, desc: '奇遇功德翻倍' },
    { id: 'yaoxiang',   name: '阿司匹林', tier: 3, desc: '行囊里的回春丹多补 1 条命，金疮药效力 +50%' },
    { id: 'sanjia',     name: '阴天快乐', tier: 3, desc: '妖商心情好，买丹再送一件道具' },
    { id: 'jianduo',    name: '想自由', tier: 3, desc: '每件事处理完，功德 +5' },
    { id: 'touzhu',     name: '残酷月光', tier: 3, desc: '每层开始灵力 +3' },
    { id: 'xueer',      name: '悟性过人', tier: 4, desc: '升级三选一变四选一' },
    { id: 'shiyi',      name: '够钟', tier: 3, desc: '碰上无事，也补 8 功德' },
    { id: 'yingming',   name: '打回原形', tier: 3, desc: '挨打后无敌更久' },
    { id: 'qinggong',   name: '下山', tier: 3, desc: '闪身步滑得更远（+30%）' },
    { id: 'qianzhuang', name: '体面', tier: 3, desc: '见好就收多带10%' },
    { id: 'yaotanmi',   name: '说谎', tier: 3, desc: '怪谈更容易找上门' },
    { id: 'shuangdan',  name: '你瞒我瞒', tier: 3, desc: '开局多给一颗回春丹' },
    { id: 'wendang',    name: '人来人往', tier: 3, desc: '每层第一波不出精英' },
    { id: 'taotie',     name: '人非草木', tier: 3, desc: '服食任何道具，附带灵力 +1' },
    { id: 'chiyi',      name: '于心有愧', tier: 4, desc: '每波开头三秒，妖物减移速' },
    { id: 'shoulu',     name: '生命树', tier: 4, desc: '撑到终关，妖王奖励 +50%' },   // 2026-12-15 用户拍换：原「一丝不挂」字面撞微信审核低俗词库（歌名身份不救字面扫描）
    // ---- v9.6.1 金红档大规则批（2026-11-27 用户挑号 5/6/7/8 落地；1~4 号未选作废） ----
    { id: 'hongyun', name: '知足', tier: 5, desc: '猜赢拿两件 - 收手挑一件', modes: ['lever'] },
    { id: 'yiya',    name: '天后', tier: 5, desc: '反弹伤害' },
    { id: 'duoshi',  name: '小幸运', tier: 4, desc: '突变妖物死后，必掉一颗奇石' },   // 2026-12-15 压简批：「词缀」=开发词玩家没见过（场上飘字叫高速妖/高攻妖），伞词用户拍「突变妖物」；12-17 用户拍「仙命·」前缀去掉
    { id: 'duoyi',   name: '特别的人', tier: 4, desc: '每波清完，结算多一件宝物' },   // 12-17 用户拍「仙命·」前缀去掉
    // ---- 12-15 奇石/嗑药梗批（2026-12-15 用户逐条拍：「红豆」「每次放必杀掉1条命」「丹固醇」） ----
    { id: 'hongdou', name: '红豆', tier: 5, desc: '必杀只需一颗奇石 - 每次放必杀掉1条命' },   // 一颗红豆放必杀，代价=折寿1条（最后一条不收，照典当契先例）；开局掷的3~4作废、重掷也恒1（choose/_castWipe 两处收口）
    { id: 'dangchu', name: '小尖尖', tier: 5, gmerit: true, desc: '吃道具攻击永久+3%，嗑满5颗，寿命上限-1' },   // 行囊里吃进肚子的才数（被拒的透支锁丹不算）；+3%/颗挂 Origins.atkMult，扣上限挂 Talents.maxHp（DANGCHU_ATK/DANGCHU_BITE 顶层常数）；gmerit=吃丹成长→卡标「可成长」（豁免「只和功德」：吃丹=健美梗本体，用户逐字拍过的机制）；12-15 压简 4行→3行，数字机制一字不动
    { id: 'tianglei', name: '惊雷', tier: 5, gmerit: true, note: '每100功德，多一道雷', desc: '每波天降4道天雷 - 劈妖当场劈死，劈你掉1条命' },   // 2026-12-15 用户拍「天打雷劈+黑白骨架」：天雷不分敌我=红阶「你要付什么代价」；雷数跟已赚功德实时走（九世好人同款钱包张力，花功德雷变少）；吃实伤的妖闪黑白骨架豆丁（用户点名的卡通电击效果）；雷劈死的妖算配额不算斩妖=功德/经验/灵力/连杀全不结（THUNDER_* 顶层常数）；gmerit=功德成长→卡标「可成长」
    // ---- 七彩命（全游戏唯一，永不入抽卡池：纯白彩蛋融合专属——全程白阶心法+白命格熬到关6层首融合，2026-12-11 用户拍「普通人罢了·动态霓虹流光·可成长」）----
    { id: 'putongren', name: '天命最高', tier: 6, gmerit: true, desc: '每持有1张白阶心法，攻击+6%',   // 卡面实时数走 CONFIG.PUTONG_BASE/STAGE（融合弹窗按当前阶算），desc 只对齐基准值（2026-12-15 用户拍翻倍 3→6）
      modes: ['normal', 'whale'] },   // 邪修开局命格两红一金=天然融不出，彩蛋归散修/仙二代
  ],

  byId(id) { return this.DATA.find(o => o.id === id); },
  has(r, id) { return !!r && (r.origin === id || r.origin2 === id); },
  unlocked(o) { return Save.tierOpen(o.tier); },
  // 卡池深浅（纯提示，2026-12-19 阿澈第1轮：主留存钩子「打过关底妖王逐档解锁」第一小时够不到，也没人知道后面还有多少）：这个模式抽得到的卡里已解锁几张/共几张；七彩不算（永不入池）
  poolCount(mode) {
    const all = this.DATA.filter(o => o.tier < 6 && (!o.modes || o.modes.includes(mode)));
    return { have: all.filter(o => this.unlocked(o)).length, all: all.length };
  },
  // 三类标（2026-12-15 用户拍「命格：可融合，可成长，或者即战力这样的区分提示」）：一词一类，原样上卡
  cat(o) {
    if (o.growth || o.gmerit) return '可成长';   // 五绿波数蜕变 + 功德/吃丹成长（九世/天雷/丹固醇/七彩）
    if (o.tier === 0) return '可融合';           // 白命格=七彩饲料（普通人罢了纯白融合线）
    return '即战力';                             // 选定立刻生效，恒定不成长
  },
  // 白卡融合进度（2026-12-15 用户拍「顶多加个1/6的提示」选活进度）：当前第几关/6，进关涨一格，关6层首融出七彩
  fuseHint(r) { return '融合 ' + Math.min(6, Math.max(1, (r && r.layer) || 1)) + '/6'; },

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
    let m = this.has(r, 'potongG') ? [1.03, 1.07, 1.12, 1.18, 1.28][this.gstage(r, 'potongG')]
      : this.has(r, 'tiansha') ? 1.12 : this.has(r, 'duoshe') ? 1.25 : 1;
    if (this.has(r, 'jiushi')) m *= 1 + Math.max(0, CONFIG.meritEarned(r)) / 100 * CONFIG.JIUSHI_RATE;   // 九世好人（2026-12-11 用户拍）：攻击随已赚功德涨（实时跟钱包走：赚功德涨攻、花功德掉攻）
    if (this.has(r, 'dangchu')) m *= 1 + (r._dangchu || 0) * CONFIG.DANGCHU_ATK;   // 丹固醇（2026-12-15 用户拍健美梗）：嗑下的每一颗都长在身上
    if (this.has(r, 'juebieshi')) m *= 1 + CONFIG.juebieshiRate(r.layer) * Math.max(0, Talents.maxHpRaw(r) - 1);   // 诀别诗：折算读实时「上限-1」——强体/金刚/命硬捡了涨攻，借据/丹固醇副作用削上限也削攻（九世/丹固醇同款乘法链旁挂；阶梯率随关走=「诗越念越淡」）
    if (this.has(r, 'putongren')) {                // 七彩·普通人罢了（2026-12-11 用户拍彩蛋）：白即是力——每张白阶心法攻击+（3%+成长阶1%），白卡越多越强
      let wn = 0;
      for (const id in (r.talents || {})) { const t = Talents.byId(+id); if (t && t.tier === 0) wn += 1; }
      m *= 1 + wn * (CONFIG.PUTONG_BASE + this.pstage(r) * CONFIG.PUTONG_STAGE) / 100;
    }
    return m;
  },
  pstage(r) {                                        // 普通人罢了成长阶（0~4）：随波数过坎（4/10/18/26，同命格成长管线）
    let s = 0;
    for (const t of CONFIG.PUTONG_GROWTH) if (r && r.wave >= t) s++;
    return s;
  },
  cutMult(r)    { return 1; },   // 受伤加减成退役（1心制下乘区恒空，2026-11-27 词条整批转护盾）；占位防旧引用
  speedMult(r)  {
    if (this.has(r, 'jiyingG')) return [1.04, 1.08, 1.13, 1.19, 1.26][this.gstage(r, 'jiyingG')];
    return this.has(r, 'jianbu') ? 1.08 : this.has(r, 'xianlin') ? 1.15 : 1;
  },
  hpFlat(r)     { let n = 0; if (this.has(r, 'xuewang')) n += 1; if (this.has(r, 'nitian')) n += 2; if (this.has(r, 'tiansha')) n -= 1; if (this.has(r, 'duoshe')) n -= 2; return n; },   // 天煞-1/夺舍-2（1心制下受伤+%是空代价，2026-11-27改真代价）
  vamp(r)       {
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
  thunderCount(r) { return CONFIG.THUNDER_BASE + Math.min(CONFIG.THUNDER_CAP, Math.floor(Math.max(0, CONFIG.meritEarned(r)) / CONFIG.THUNDER_PER_MERIT)); },   // 天打雷劈：每波雷数（已赚口径实时跟钱包=九世好人同款；赚功德雷变多、花功德雷变少）

  // 层开始钩子（不堕轮回回血），由 Rogue._enterLayer 调
  onLayerStart(r) {
    if (this.has(r, 'buzhui')) {
      const mh = Talents.maxHp(r);
      r.hp = Math.min(mh, r.hp + Math.round(mh * 0.15));
    }
  },

  // 三选一：按品阶加权无放回抽 3（紫/金/红打过对应关底妖王才入池；开局无重抽，重玩唯一途径见过层弹窗）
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
    const bag = this.DATA.filter(o => o.tier < 6 && this.unlocked(o) && okM(o) && okCap(o));   // tier6 七彩永不入池（普通人罢了=纯白融合专属）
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
    r._pureWhite = this.byId(id).tier === 0;     // 纯白彩蛋口径（2026-12-11）：开局命格白=纯白在册；重抽命格走这里自动重算
    if (id === 'fuze') r.merit += 80;
    if (id === 'nitian') r.merit += 200;
    if (id === 'hongdou') r.stoneNeed = 1;       // 红豆：开局掷的3~4作废，必杀只需一颗（重掷口径在 room._castWipe 同步）
    r.hp = Talents.maxHp(r);                     // 天命落定满血开局（读狗20实心拍板：空心设定退役——旧 empty→0心 是漏改的残留）
    if (!(r.items && r.items.huichun)) {           // 师门赠丹：序章给一次濒死自救（何时用=玩家的决策）；堆叠制下双丹直接叠成 ×2
      Events.bagNorm(r);
      r.items.huichun = (r.items.huichun || 0) + 1;
      r._pillGiven = true;
    }
    if (this.has(r, 'huyufu') && !r.items.hufu) r.items.hufu = 1;                            // 护身玉符：开局一枚护身符
    if (this.has(r, 'shuangdan')) { r.items.huichun = (r.items.huichun || 0) + 1; }          // 双丹：师门多给一颗（叠进同一格）
  },
};
