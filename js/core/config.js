// ============================================================
// 数值默认表 v5 —— 国风肉鸽跑图 + 消消精英房
// 设计文档未定的数值全部集中在这里，改这里即可调参
// ============================================================
const CONFIG = {
  LOGICAL_W: 360,          // 逻辑分辨率（竖屏手机比例）
  LOGICAL_H: 640,
  SAVE_KEY: 'pixel-arpg-save-v2',

  // ---------------- 地牢房间 ----------------
  ROOM: {
    TILE: 40,
    COLS: 9, ROWS: 12,     // 单屏房间 360x480（y 96..576）
    DECOR: 4,              // 每房间装饰（树/石）数量，带碰撞
  },

  // ---------------- 难度分档（v8 赌桌版：单模式 10 层快进快出；修罗/地狱保留键位防旧档崩溃，不再开放） ----------------
  DIFFS: {
    fanjian: {
      name: '入局', color: '#7de89a', layers: 10, branch2: 6, redrawAt: 6,   // 二转=打完第五层进第六层弹（用户定 2026-11-27；活值在此，BRANCH.L2 未接线）
      bossAt: [3, 6],                              // 妖王层位次（用户定 2026-11-27：3层地头蛇魔/6层海嘴子魔/10层终极赢家；10关以后的安排未提及前不设）
      desc: '十层大乘 - 速成修仙',
      curve: { hp: 1.12, atk: 1.07, speedCap: 16, purpleAt: 5, goldAt: 9,
               combat: [2, 2, 6], quota: [3, 0.35, 6], wave: [4, 6, 9], elite: [99],
               spawnCap: 5, spawnInt: [2.4, 1.0], chestAt: 2, starterChest: 1, eliteAt: 99, eliteTeach: 0,
               waveStart: 3, behav: [2, 4, 6], bands: 4, per: 3,
               spec2: { infect: 5, stone: 7, hook: 8, rot: 9, curse: 10 } },   // 五新怪进池层位（2026-11-30 用户拍：按关铺满10关，前面出过的混合出；场上特殊模式≤4家）
    },
    xiuluo: {
      name: '修罗', color: '#ffd166', layers: 60, branch2: 30, redrawAt: 20,
      desc: '原版节奏 - 60层终关',
      curve: { hp: 1.12, atk: 1.07, speedCap: 25, purpleAt: 21, goldAt: 45,
               combat: [4, 7, 15], quota: [7, 0.35, 24], wave: [10, 25, 45], elite: [30, 48],
               spawnCap: 7, spawnInt: [2.4, 0.9], chestAt: 15, eliteAt: 15, behav: [6, 12, 27], bands: 6, per: 10,
               spec2: { infect: 9, stone: 15, hook: 19, rot: 23, curse: 27 } },
    },
    diyuy: {
      name: '地狱', color: '#ff6b81', layers: 100, branch2: 30, redrawAt: 20,
      desc: '旧版全难度 - 100层终关',
      curve: { hp: 1.15, atk: 1.08, speedCap: 30, purpleAt: 21, goldAt: 51,
               combat: [4, 9, 15], quota: [8, 0.35, 28], wave: [10, 25, 45], elite: [25, 60],
               spawnCap: 7, spawnInt: [2.4, 0.9], chestAt: 15, eliteAt: 15, behav: [10, 20, 45], bands: 9, per: 11,
               spec2: { infect: 14, stone: 22, hook: 28, rot: 34, curse: 40 } },
    },
  },
  // 当前 run 的难度档（无 run 时兜底地狱档——仅菜单期数值展示会用到）
  diffOf: function (r) { return CONFIG.DIFFS[r && r.diff] || CONFIG.DIFFS.diyuy; },

  // ---------------- 肉鸽 Run ----------------
  ROGUE: {
    LAYERS: 100,             // （已被难度分档 DIFFS 取代，仅旧引用兜底）地狱档100层：5的倍数层出妖王，100为终极
    BOSS_EVERY: 5,
    // 妖王名册（layer 字段=旧难度档 5/10/…/95 位次，修罗/地狱未开；凡间入局不走此字段——按 DIFFS.fanjian.bossAt=[3,6] 出 1/2 号位，10 层终极=赢家镜像）
    // 1/2 号位已换春典原创立绘：地头蛇魔/海嘴子魔（2026-11-27）
    // 终关妖王=玩家自己的镜像，名叫「赢家」（波30/第10关）：不取 名册立绘，用职业精灵放大一号 + final×1.3；名册仅 1-9 关演出与旧难度档（修罗/地狱）使用
    BOSS_LIST: [
      { layer: 5,  slot: 'bosscq_ditoushe', name: '地头蛇魔', lihui: 'bosscq_ditoushe' },
      { layer: 10, slot: 'bosscq_haizuizi', name: '海嘴子魔', lihui: 'bosscq_haizuizi' },
      { layer: 15, slot: 'boss_15', name: '赤焰山猫', lihui: '3000' },
      { layer: 20, slot: 'boss_20', name: '赤尾狐妖', lihui: '2002' },
      { layer: 25, slot: 'boss_25', name: '金瞳鼠妖', lihui: '4000' },
      { layer: 30, slot: 'boss_30', name: '藏钱松精', lihui: '4002' },
      { layer: 35, slot: 'boss_35', name: '幽灯鬼火', lihui: '5000' },
      { layer: 40, slot: 'boss_40', name: '苍狼妖将', lihui: '5003' },
      { layer: 45, slot: 'boss_45', name: '夜行刀客', lihui: '2015' },
      { layer: 50, slot: 'boss_50', name: '玄鼠盗帅', lihui: '5002' },
      { layer: 55, slot: 'boss_55', name: '朱羽翼卫', lihui: '4003' },
      { layer: 60, slot: 'boss_60', name: '锤妖小圣', lihui: '5011' },
      { layer: 65, slot: 'boss_65', name: '赤蟹妖姬', lihui: '5012' },
      { layer: 70, slot: 'boss_70', name: '白骨巫姬', lihui: '5014' },
      { layer: 75, slot: 'boss_75', name: '望月仙子', lihui: '4023' },
      { layer: 80, slot: 'boss_80', name: '幽冥妖姬', lihui: '5021' },
      { layer: 85, slot: 'boss_85', name: '金甲天官', lihui: '5022' },
      { layer: 90, slot: 'boss_90', name: '九尾黑狐', lihui: '2021_skin3' },
      { layer: 95, slot: 'boss_95', name: '金身天王', lihui: '4031_skin1' },
      { layer: 100, slot: 'boss_99', name: '堕天魔王', lihui: '4022_skin1', final: true },
    ],
    // 层构成与难度系数（v5 的三层手调表由 CONFIG.layerCfg(n) 公式取代）
    // 妖物变体（复用史莱姆 AI 改参数；behavior 挂新行为）
    MOBS: {
      green:  { hp: 24, atk: 5, speed: 45, scale: 1.3, drop: 1, atkInt: 1.5, range: 24 },
      red:    { hp: 17, atk: 4, speed: 72, scale: 1.15, drop: 1, atkInt: 1.3, range: 24 },
      purple: { hp: 19, atk: 6, speed: 36, scale: 1.3, drop: 1, atkInt: 2.2, range: 24,
                ranged: { keepDist: 110, bulletSpeed: 120, interval: 2.4 } },   // 水鱼精(吐弹妖)：远程吐弹保持距离——距离长/攻速慢（2026-11-30 用户拍），红名特殊怪；变种走bz档全方位加强
      gold:   { hp: 60, atk: 8, speed: 27, scale: 1.5, drop: 3, atkInt: 1.8, range: 26 },
      bomb:     { hp: 14, atk: 7, speed: 82, scale: 1.1, drop: 1, atkInt: 1.0, range: 24, behavior: 'bomb' },      // 自爆妖：贴身点火0.7s爆炸
      split:    { hp: 30, atk: 5, speed: 55, scale: 1.5, drop: 1, atkInt: 1.4, range: 24, behavior: 'split' },     // 分裂妖：死亡裂成两只
      shielder: { hp: 34, atk: 5, speed: 50, scale: 1.35, drop: 2, atkInt: 1.6, range: 24, behavior: 'shielder' }, // 盾卫：周期给同伴上妖盾
      summoner: { hp: 22, atk: 6, speed: 42, scale: 1.25, drop: 2, atkInt: 2.0, range: 24, behavior: 'summoner' }, // 唤妖师：读条唤小妖
      freezer:  { hp: 20, atk: 1, speed: 58, scale: 1.2, drop: 1, atkInt: 2.4, range: 26, behavior: 'freezer' },   // 冰霜妖：咬中冻玩家1.2s
      charger:  { hp: 30, atk: 1, speed: 40, scale: 1.45, drop: 2, atkInt: 2.5, range: 30, behavior: 'charger' },  // 冲撞妖：瞄线0.6s后直线冲
      stone:    { hp: 26, atk: 5, speed: 48, scale: 1.35, drop: 2, atkInt: 1.9, range: 26, behavior: 'stone' },   // 石化妖：咬中石化0.5秒移不动（2026-11-30新；石化词缀退役效果归它）
      infect:   { hp: 28, atk: 5, speed: 46, scale: 1.4, drop: 2, atkInt: 1.9, range: 24, behavior: 'infect' },  // 感染妖：把别的怪同化成同类，全场合围（2026-11-30新）
      hook:     { hp: 24, atk: 5, speed: 54, scale: 1.25, drop: 2, atkInt: 1.8, range: 24, behavior: 'hook' },   // 勾魂妖：它在场别站桩，原地不动1.5秒掉命（2026-11-30新）
      rot:      { hp: 46, atk: 6, speed: 28, scale: 1.65, drop: 3, atkInt: 2.2, range: 26, behavior: 'rot' },    // 腐烂妖：死了烂成一滩尸沼4秒别踩（2026-11-30新）
      curse:    { hp: 20, atk: 4, speed: 60, scale: 1.15, drop: 3, atkInt: 1.6, range: 24, behavior: 'curse' },  // 诅咒妖：杀它中一条限时诅咒8秒（2026-11-30新）
    },
    // 妖物皮肤池（2026-11-27 春典全家福：十变体各双皮轮换=本体+异色变体；再扩池走新记号变体）
    MOB_SKINS: {
      green:  ['mobcq_tutiaozi', 'mobcq_tutiaozi_d'],
      red:    ['mobcq_shouma', 'mobcq_shouma_d'],
      purple: ['mobcq_shuiyu', 'mobcq_shuiyu_d'],
      gold:   ['mobcq_feiyang', 'mobcq_feiyang_d'],
      bomb:     ['mobcq_feie', 'mobcq_feie_d'],
      freezer:  ['mobcq_que', 'mobcq_que_d'],
      charger:  ['mobcq_ma', 'mobcq_ma_d'],
      split:    ['mobcq_feng', 'mobcq_feng_d'],
      shielder: ['mobcq_jiaque', 'mobcq_jiaque_d'],
      summoner: ['mobcq_yan', 'mobcq_yan_d'],
    },
    // 妖/精/怪/魔=四档强度（用户定 2026-11-27：后缀即军衔，血/攻/速/防阶梯；魔=妖王级走 BOSS 体系不在此表）
    MOB_TIER: {
      guai: { name: '怪', hpMult: 1,    atkMult: 1,    speedMult: 1,    def: 0    },
      jing: { name: '精', hpMult: 1.18, atkMult: 1.12, speedMult: 1.06, def: 0.08 },
      yao:  { name: '妖', hpMult: 1.38, atkMult: 1.25, speedMult: 1.12, def: 0.15 },
      bz:   { name: '变种', hpMult: 2.07, atkMult: 1.88, speedMult: 1.68, def: 0.23, fxBoost: 1.5 },   // 变种档=妖档×1.5（2026-11-29 用户定：变种起码比本体强1.5倍，怪级起步退役）；fxBoost=特效轴倍率
    },
    // 皮肤→名字/档位：变种一律怪级起步、名字带「变种」前缀（用户定：变种起码是怪级别，显示变种XX怪）
    SKIN_META: {
      mobcq_tutiaozi:   { name: '土条子妖',     tier: 'yao' },
      mobcq_shouma:     { name: '瘦马妖',       tier: 'yao' },
      mobcq_feng:       { name: '蜂妖',         tier: 'yao' },
      mobcq_ma:         { name: '麻妖',         tier: 'yao' },
      mobcq_yan:        { name: '燕妖',         tier: 'yao' },
      mobcq_que:        { name: '鹊妖',         tier: 'yao' },
      mobcq_shuiyu:     { name: '水鱼精',       tier: 'jing' },
      mobcq_feie:       { name: '飞蛾精',       tier: 'jing' },
      mobcq_jiaque:     { name: '家雀儿怪',     tier: 'guai' },
      mobcq_feiyang:    { name: '肥羊怪',       tier: 'guai' },
      mobcq_tutiaozi_d: { name: '变种土条子怪', tier: 'bz' },
      mobcq_shouma_d:   { name: '变种瘦马怪',   tier: 'bz' },
      mobcq_feng_d:     { name: '变种蜂怪',     tier: 'bz' },
      mobcq_ma_d:       { name: '变种麻怪',     tier: 'bz' },
      mobcq_yan_d:      { name: '变种燕怪',     tier: 'bz' },
      mobcq_que_d:      { name: '变种鹊怪',     tier: 'bz' },
      mobcq_shuiyu_d:   { name: '变种水鱼怪',   tier: 'bz' },
      mobcq_feie_d:     { name: '变种飞蛾怪',   tier: 'bz' },
      mobcq_jiaque_d:   { name: '变种家雀儿怪', tier: 'bz' },
      mobcq_feiyang_d:  { name: '变种肥羊怪',   tier: 'bz' },
    },
    // 词缀妖（v9.1 每关铺一种新buff怪：词条附身普通妖；名字用用户拍板词——高速/高攻/高防/高血/减速/石化）
    MOB_AFFIX: {
      swift:   { name: '高速', speedMult: 1.5, color: '#6ab4f0' },
      furious: { name: '高攻', atkMult: 1.7, color: '#ff6b81' },
      chill:   { name: '减速', color: '#7fd0e8' },                       // 命中：玩家减速（移速×0.6，1.6秒）
      tough:   { name: '高防', cut: 0.55, color: '#b0b6c8' },            // 承伤×0.55
      vital:   { name: '高血', hpMult: 2.2, color: '#7de89a' },
    },
    AFFIX_AT_STAGE: { 2: 'swift', 5: 'furious', 6: 'chill', 8: 'tough', 9: 'vital' },   // 解锁关→新词缀（石化词缀2026-11-30退役：效果归石化妖，关10腾空）

    // 地牢背景层段：按难度档分段换景（凡间3段/10层 · 修罗6段/10层 · 地狱9段/11层）
    // （2026-12-03 起退居兜底：十关每关一换走 STAGE_BG_FILE 下行线，段位表只在缺图时垫背）
    BG_BAND_FILE: { 1: 'bg_05' },   // 第1段换废庙乱葬岗（用户定：开场就要坟地废庙感，原城市街景退役）
    // 十关换景下行线（2026-12-03 用户拍「DU狗一步步走向地狱深渊，背景越来越神话阴暗」：每关一换，三模式共用；
    // 走位：地面坟场→大牢→牢笼→鬼门→阴土→妖窟→阴池→深渊→黄泉道→登基台。关9=AI新图黄泉道，缺图暂垫鬼门铜门）
    STAGE_BG_FILE: {
      1: 'bg_05',   // 试手气   - 乱葬岗哨（开场坟地感，用户定，不动）
      2: 'bg_01',   // 开门红   - 东厂狱址（赢第一把就被「请」进大牢）
      3: 'bg_04',   // 手气不好 - 金甲牢笼（关起来打）
      4: 'bg_03',   // 输红眼   - 鬼门铜门（鬼门关，中线过门闯阴间）
      5: 'bg_07',   // 翻本     - 尸眠洞（踏进阴土）
      6: 'bg_06',   // 套牢     - 噬魂妖窟（套牢之地；关6妖王海嘴子魔同场）
      7: 'bg_08',   // 借贷     - 幽莲池（借的是阴债）
      8: 'bg_02',   // 孤注一掷 - 浮尸渊（渊=深渊本体，往渊里跳）
      9: 'bg_10',   // 最后一舞 - 黄泉道（AI补图；缺图自动垫浮尸渊前的旧段位）
      10: 'bg_09',  // 我不是DU神，谁是？- 妖皇登基台（走到台前，坐上去的才是DU神）
    },
    bgBand: function (layer, diffKey) {
      const D = CONFIG.DIFFS[diffKey] || CONFIG.DIFFS.diyuy;
      return Math.min(D.curve.bands, Math.max(1, Math.ceil(layer / D.curve.per)));
    },
    ELITE_AFFIX: { statMult: 1.8, scaleMult: 1.3, dropMult: 3, chance: 0.3 },
    MINIBOSS: { statMult: 3, scaleMult: 1.5,
                reward: [{ merit: 40, shenli: 2 }, { merit: 60, shenli: 3 }] },
    BOSS: { hp: 320, atk: 15, speed: 40, scale: 2.4,
            summonHpPct: 0.2, summonCount: 2, summonCap: 4,
            reward: { merit: 16, shenli: 5 }, clearBonus: 150,
            // 三套路+二阶段：弹幕环 / 蓄力冲锋 / 召唤阵；50%血线狂暴提速提速加频
            patCd1: 4.5, patCd2: 3.0, ringBullets: 12, ringBullets2: 18,
            bulletSpeed: 115, chargeSpeed: 380, chargeTime: 0.42,
            windupRing: 0.8, windupCharge: 0.7, windupSummon: 0.9 },
    MOBS_PER_ROOM: [3, 5],   // (已废弃，被讨伐配额制取代，留作兼容)
    XP_PER_KILL: 8, MERIT_PER_KILL: 1, SHENLI_PER_KILL: 1, SHENLI_CAP: 20, SHENLI_CAP_PER_LV: 2,
    SKILL_SHENLI: 10,                     // 技能一次吃灵力（2026-12-03 用户定「一次10灵力」：手动长按=周身爆一圈必收，自动放也收；CD只管自动放的节奏，灵力不够=哑火）
    SKILL_KILL_SHENLI_CAP: 5,             // 单次技能击杀回灵上限（2026-12-09 用户拍：防邪修怪海一波技能回满灵力无限连放）——帽阶梯四态见 Talents.skillKillCap
    // ---- 心法体系批（2026-12-11 拍板落地）：邪修经济钩子常量 + 后期利息递增 ----
    DEBT_INTEREST_BASE: 1,                // 透支利息：波 1-15 每波 1 条命（现状口径原样）
    DEBT_INTEREST_LATE: 2,                // 波 16 起每波 2 条命（2026-12-11 用户拍：后期利息递增对冲两清——只动透支利息这一道，典当契/借据不动）
    DEBT_INTEREST_LATE_WAVE: 16,
    LEVER_PAYOFF_COST: 250,               // 功德两清：关6 起总台一次性档的功德价（≈剩余约 12 波利息的功德定价；此后每波透支利息不再扣，本局一次，重开新局重置）
    FREE_INTEREST_KILLS: 15,              // 连杀免息（批3钩子a，lever 常驻全局判定）：开波 15 秒内杀满 15 只→当场冲销当波利息（免息按当波利息全额冲）
    FREE_INTEREST_SECS: 15,
    XIANGQING_RATE: 100,                  // 香火情（批3新卡86）：透支利息改扣功德，100功德抵1条命（功德不足照扣，默认自动）
    ELITE_WIN: { merit: 25, shenli: 3 },               // （缚妖阵已退役，字段留作兼容）
    ELITE_LOSE_PENALTY: 20,
    ELITE_TEACH: { bonusMerit: 45, bonusShenli: 3 },
    AMBUSH: { count: 3, merit: 6 },
    CHEST: { meritMin: 6, meritMax: 14, shenli: 2 },
    DRAFT_TIER_W: [50, 25, 12, 8, 3.5, 1.5],  // 命格六档权重（凡/灵/玄/异/仙/禁忌）
    TALENT_TIER_W: [40, 24, 16, 10, 6, 4, 1.2],    // 天赋七档权重（白/绿/蓝/紫/金/红/七彩）——七彩仅读狗/氪佬入池
    XIANG_RATE: 5,               // 跨局功德：挂机托管每分钟累积（2026-12-01 用户拍：香火退役并账，键名留旧防调用点漂移）
    XIANG_REROLL_COST: 100,      // 功德兑换一次命格重抽的价钱
    IDLE_DMG_MULT: 0.7,          // 挂机托管伤害折损（手动操作全额，鼓励动手）

    // ---------------- v8 赌桌层（v9.6 改波键：闸口/押注一律以 r.wave 为键） ----------------
    TOLL_WAVES: [9, 15, 21, 27], // 闸口波：清完这几波想继续，先交买路钱（波9/15/21/27=关3/5/7/9末）
    TOLL: [30, 60, 120, 220],    // 第 k 道闸的基础价（读狗局×3=90/180/360/660，由 leverMult 放大）
    LAYER_BET: { base: 8, per: 2 },       // 押层注价 8+2×层 → 下层收获×2（仅旧层流弹窗兜底引用，波流押注走1心口径）
    PLEDGE_PCT: 0.15, PLEDGE_MAX: 2,      // 押血抵半：付一成半上限血，闸费对折，每局2次
    YAO_PER: 0.1, YAO_CAP: 20,            // 妖气：每深入一次 +1，奖励倍率 +0.1（帽×3）
    LEVER: { STAKES: [1, 2, 4], RAISE_MAX: 2, TABLE_PLAY_MAX: 3 },   // 读狗押局：心上桌三档注（心）、加注最多连抬两次、每个台子心上桌最多三把
    CASH_OUT_BASE: [0, 30, 50, 70, 100, 130, 160, 200, 240, 280, 400],   // 收手奖·按走到第几关（L10=通关基准，与头奖150合计≈570）
    KEEP_RATE: 0.4, KEEP_CAP: 120,        // 局内净剩只带走四成、封顶120（治经济爆炸）
    DEATH_RATE: 0.5,                      // 死亡：整式再对半（收手永远优于暴毙）
    CLUES: {                              // 门牌线索——赌狗直话，不搞文艺腔
      luck: '稳赚不赔', risk: '富贵险中求', jump: '跳关，道爷，我成啦！',
      guai: '妖　谭',
    },

    // ---------------- 模式（选职业后选，妖物强度与收益各不同） ----------------
    MODES: {
      normal: { name: '散修', mobMult: 1,  spawnMult: 1,   tag: '中等', hearts: 1,  desc: '飞升是一种智慧', deathLine: '她说：你是个好人' },
      whale:  { name: '仙二代', mobMult: 3, spawnMult: 0.7, mobSpd: 0.75, fieldN: 5, tag: '简单', hearts: 10, waveFull: true,
                ramp: { hp: [1.5, 1.8, 2.5, 3] },   // 开局降血（2026-12-17 用户「仙二代开局变种怪打起来太慢没体验」：变种=本体×2.07+军衔减伤23%，再叠全量3倍血=关1一刀21+刀磨死；关1-2 血×1.5/1.8、关3 ×2.5、关4起回到全量3，末位沿用=邪修 ramp 同机制）
                desc: '误闯仙家', note: '** 开局送三件宝物 - 行囊塞满丹符', deathLine: '不过是些许风霜罢了' },   // 每波重置满命（2026-11-30 用户拍）；fieldN=同屏下限显式化（2026-12-04 修「layer≤2压3」条款误伤后各模式都走自家字段）；note=选人卡注脚两颗星（2026-12-04 用户拍；开局三连抽=三件自动上身，无品阶保底所以不写「高级」；2026-12-06 用户拍「最省事」：三件里固定一件落在宝物槽，「宝物」页开局不空；2026-12-09 用户拍「写」：行囊塞满随 fillWhaleBag 上线补进卡面）
      lever:  { name: '邪修', mobMult: 2, spawnMult: 2.1, quotaGrowth: 1.05, mobSpd: 1.4, atkIntMult: 0.6, fieldN: 16, capAdd: 12, xpMult: 0.35, tag: '地狱', rewardMult: 3, hearts: 24, empty: true, startMerit: -99999, atkMult: 2.5,
                ramp: { mobSpd: [0.75, 0.78, 1.0, 1.2, 1.4], atkInt: [3.0, 2.8, 1.6, 1.0, 0.6], tokens: [2, 2, 4, 6, 0], hp: [1.2, 1.2, 2], special: [0, 0.2, null] },   // 邪修逐关曲线（CONFIG.layerRamp 按关取，末位一直沿用）：mobSpd=怪速倍率（关1-2 红妖 54-56，慢过主角 75，会走位就甩得开）/atkInt=咬人间隔倍率（越大咬得越稀，头一口的迟疑同乘）/tokens=围攻上限（同时贴身咬的普通怪只数，其余围而不打；0=不限）/hp=怪血倍率（关1-2 脆：站桩两刀、动手一刀一个；关3起回到 ×2）/special=刷怪时特殊怪的占比（关2 通用池原本一半是一口两条的自爆/分裂，压到两成；null=照旧池内等概率）
                desc: '老实修仙，很枯燥吧？', note: '* 开局送高级宝物一件', deathLine: '天宫风好大，我好冷', deathLines: ['天宫风好大，我好冷', '不是修仙害了你，是这个乱世害了你啊。', '事到如今，最对不起的就是家人'], deathLinesSea: ['今天炼体，明天渡劫', '赢了位列仙班，输了地府上班'] },   // 三模式人设（2026-12-04 用户两拍：怪「移动快/血量少/讨伐多/蜂拥而至/攻击频次高」=风浪越大鱼越贵；2026-12-09 用户拍：xpMult 0.35 防怪海50级搬空牌库，前轻后重关1=10渐进到16+，借寿每波封顶2条）；2026-12-12 用户令「1-2关看起来很难很疯狂，但能过，后面再拉难度」→ 拆开「看着疯」和「真咬人」：上面的 mobSpd/atkIntMult/fieldN/capAdd/spawnMult 改回 12-04 全量值（=第5关起的口径，末位沿用），前4关走 ramp：同屏怪照旧铺满、讨伐数不削（看着疯），怪慢过主角+咬得稀+围攻上限（打得过）；命池 20→24 实心、前5波透支免息沿用 12-11 批；血×2/配额1.05^波/利息递增/丹药锁死不动。注：spawnMult 只进讨伐配额公式，不管同屏数量（12-11 批把它当「蜂拥」削是标错了，已改回）
    },
    CONTRACTS: {                          // 读狗桌上的三份契（用户定：过第一关才弹三选一，签了这局不反悔；普通模式不碰）
      pawn:     { name: '典当契', meritGain: 200, itemTier: 2, waveHpCost: 1, desc: ['当场拿200功德，送一件上品宝物', '代价：每波开始还1条命（最后一条不收，借寿补得回来）'] },
      loan:     { name: '借据', meritGain: 400, itemTier: 3, maxHpNow: 5, maxHpPerLayer: 1, desc: ['当场拿400功德，送一件极品宝物', '代价：寿命上限立刻-5，每过一关再-1（上限没了吸不回来）'] },
      leverage: { name: '倍功书', itemTier: 2, meritMult: 1.5, keepHp: 10, desc: ['功德奖励再×1.5，送一件上品宝物', '代价：每关末手里得留够10条命，不够就渡劫失败出局'] },
    },
    STONE: { chance: 0.75, delayMin: 2, delayMax: 4, warnT: 0.8, liveT: 6, pickR: 60, waitAfter: 2, min: 3, max: 4 },   // 天降奇石：每波75%掉一颗（预警0.8s→落地停6s→走近自动拾取），集满3~4颗（每轮重掷；2026-12-15 用户拍「3-4颗就能发动」，原3~6——乱战里捡石头费劲，先保证必杀开得出去）灭杀技就绪，手点清屏+立绘切屏，清屏后停2秒再进下一波；pickR 26→60（2026-12-03 用户拍「走近奇石自动拾取」——26=必须踩上去，老周盲测两回6秒内没摸到，还把金圈当危险圈不敢近身）
    STREAK: { window: 5, showAt: 2, milestones: [10, 20, 30, 50, 75, 100, 150, 200] },   // 连斩计数（2026-12-19 阿澈第1轮「普攻无打击停顿，刷怪大部分时间是焦虑不是爽」——顿帧/音效/火星本来都在，是没被看见）：纯表现不碰任何数值；window=距上一杀超过几秒算断（弹窗定格期间不走表），showAt=连到几只才上屏，milestones=连到这几个数在主角头顶喊一声
    BAG_STACK: 99,                        // 行囊堆叠制每类上限（2026-12-17 用户拍「堆叠吧」——「99补给」执念落地：同类叠一格，用一颗少一颗；格子数=种类上限照旧 3/4/6）
    AD_GIFT: { merit: 120 },              // 新手礼包（直发，广告系统未实装）：功德+回春丹+护身符+妖物0.8倍+随机装备一件
    // ---------------- v9 十关机制表：每关教一种风险——难度来自机制不来自数值 ----------------
    // note=关机关提示（陨石/毒沼这类地形机关专用）；妖怪教学归首见弹窗一家=图鉴+机制，一句话提示退役（2026-12-01 用户拍）
    // 关名退役（2026-12-15 用户拍「开局宣言不要了，关名用副标题，原来的关名也扔了」）：旧关名（试手气/开门红…）与开局宣言同日退役，邪修横幅只亮 tag 一句
    STAGES: {
      1:  { tag: '这次不一样，大的要来了', force: ['green', 'red'] },   // 关1新句（2026-12-15 用户逐字拍）；第 1 关先不出自爆妖（2026-12-09 用户拍：给散修起手熟悉走位/闪身步/长按技能；自爆妖按 behav[0]=2 从第 2 关进池并走首秀保底）
      2:  { tag: '赢才是最恐怖的', note: '陨石雨 - 地上先出圈后掉石，请躲避', hazard: { kind: 'meteor', int: 1.4, tele: 0.9, r: 34 } },
      3:  { tag: '你就是怕我好起来', force: ['freezer', 'green', 'red'] },
      4:  { tag: '张张嘴，摇摇头', force: ['charger', 'red', 'green'] },
      6:  { tag: '你只是怕了', note: '毒沼 - 地上发绿光的别踩', hazard: { kind: 'poison', int: 2.4, tele: 1.0, r: 46, dur: 6 } },
      5:  { tag: '仙代危机', force: ['infect', 'green', 'red', 'purple'] },
      7:  { tag: '听君一席话，多打十年工', force: ['stone', 'split', 'green'] },
      8:  { tag: '有靠山就没问题', force: ['hook', 'summoner', 'shielder', 'green'] },
      9:  { tag: '赢了成仙，输了成精', note: '陨石又来了 - 地上烂泥滩别踩', hazard: { kind: 'meteor', int: 1.8, tele: 0.9, r: 30 }, force: ['freezer', 'rot', 'red'] },
      10: { tag: '我不是斗帝，谁是？' },                 // 终关收尾梗从旧关名平移（关名退役时保住这一句；不要就说一声撤）
    },
    // 散仙专属十关名（2026-12-01 用户逐字拍定；）
    STAGE_NAMES_NORMAL: {
      1: '她和别人不一样',
      2: '她只是慢热',
      3: '她不是吊着我',
      4: '她真的很懂我',
      5: '她有自己的难处',
      6: '女孩子腼腆是对的',
      7: '她那个血型不爱回消息',
      8: '她心里有我',
      9: '我有自己的节奏',
      10: '我没招了',
    },
    // 仙二代专属十关名（2026-12-01 用户逐字拍定；）
    STAGE_NAMES_WHALE: {
      1: '我们不一样',
      2: '我避他锋芒？',
      3: '我想要，我得到',
      4: '渡劫只是见我的门槛',
      5: '重铸仙门荣光，我义不容辞',
      6: '我对修仙没有兴趣',
      7: '我的起点，你的终点',
      8: '前途，很贵吗',
      9: '能走到这一步，很辛苦吧',
      10: '我能走到今天，全靠我自己',
    },
  },

  // ---------------- 命格攻击系数（顶层！命格侧代码读 CONFIG.X——JIUSHI 曾错放 ROGUE 块内致真实页面读 undefined=NaN，f7a3cfd 带出的雷 2026-12-11 修） ----------------
  JIUSHI_RATE: 0.05,                    // 九世好人（金命格，2026-12-11 用户拍「九世好人，攻击力等于功德」）：每100已赚功德攻击+5%（口径=CONFIG.meritEarned 与两清/香火情同款）
  DANGCHU_ATK: 0.03,                    // 丹固醇（红命格，2026-12-15 用户拍健美梗「不断嗑药增加属性」）：每嗑一颗道具永久+3%攻击，可叠加
  JUEBIESHI_RATES: [0.05, 0.03, 0.02],  // 诀别诗（邪修专属金命，2026-12-17 用户拍「做成衰减」）：多余寿命折攻阶梯=关1-3/关4-6/关7起，末位=下限钉死。sim真值探针(scripts/juebieshi_probe.mjs三种子)验过：开局+115%只把保护关绿妖压到一刀、关10妖王70→46刀、关7起绿妖回2刀不蒸发
  JUEBIESHI_FADE: [4, 7],               // 诀别诗降档关位：进第4关/第7关各淡一档（浮字各教一次；与 RATES 三档一一对应）
  DANGCHU_BITE: 5,                      // 丹固醇代价（类固醇副作用）：每嗑满5颗，寿命上限-1
  // ---- 七彩彩蛋「普通人罢了」（2026-12-11 用户拍）：全程白阶心法+白命格熬到关6层首融合，动态霓虹流光+可成长 ----
  PUTONG_LAYER: 6,                      // 融合触发层：关6层首（纯白熬到关6=考验彩心；邪修开局命格两红一金天然无法触发）
  PUTONG_BASE: 6,                       // 每持有1张白阶心法，攻击+6%（2026-12-15 用户拍「实际作用太弱了点」翻倍：3→6，改回=3）
  PUTONG_STAGE: 2,                      // 每成长阶再+2%（同上翻倍：1→2，改回=1）
  PUTONG_GROWTH: [4, 10, 18, 26],       // 成长四道坎（同命格成长管线波数）
  // ---- 天打雷劈（红命格，2026-12-15 用户拍「天打雷劈+黑白骨架」；常数必须在顶层——JIUSHI 错位雷防复发） ----
  THUNDER_BASE: 4,                      // 每波雷数起步（卡面原话「每波天降4道天雷」）
  THUNDER_PER_MERIT: 100,               // 每100已赚功德 +1道（卡面注释原话）
  THUNDER_CAP: 6,                       // 成长封顶：最多 4+6=10 道/波
  THUNDER_GRACE: 3,                     // 每波开始宽限秒（妖怯场3秒同款节奏，头3秒不劈）
  THUNDER_INT: 6,                       // 出雷间隔秒（×0.85~1.15 抖动=陨石机关同款）
  THUNDER_TELE: 0.8,                    // 预警秒（陨石0.9同族，雷快一拍）
  THUNDER_R: 32,                        // 伤害半径（陨石34/30取中；圈内+10都算中，同陨石口径）
  THUNDER_PCT: 0.06,                    // 特殊/精英/妖王每口=6%最大寿命（刮骨2%/口同族口径）
  THUNDER_BITE_CAP: 3,                  // 波内每只最多吃3口（封顶18%：雷海磨不死王，最后一刀留玩家）
  THUNDER_SKULL_T: 0.4,                 // 黑白骨架闪烁时长（亮80/灭60/亮100/灭60/亮80ms；初版0.25秒用户实测看不清，加长）

  // ---- 蝴蝶效应（金命格，2026-12-16 用户亲出「杀一只同类全灭」；2026-12-17 改口径=在场同名全灭不影响刷新；常数顶层——JIUSHI 错位雷防复发位） ----
  BUTTERFLY_QUOTA: 2,                   // 连锁死每只算2只讨伐配额（用户拍「讨伐数X2统计」）
  BUTTERFLY_GAP: 0.15,                  // 蝴蝶逐只起飞间隔秒（蝴蝶钟；12-17 子弹时间批从0.2收：慢动作里错峰×2倍感知，0.15=实感0.3秒一只）
  BUTTERFLY_FLIGHT: 0.45,               // 每只蝴蝶飞行时长秒（蝴蝶钟；12-16 用户两连拍从0.22两度放慢，12-17 子弹时间批保持——实感时长=÷SLOW_F=0.9秒）
  BUTTERFLY_SLOWMO: 0.25,               // 子弹时间：蝴蝶在飞=全场时间×0.25（2026-12-17 用户拍「为了表现效果让整个画面慢速」；飞完下一帧自动回原速）
  BUTTERFLY_SLOW_F: 0.5,                // 蝴蝶自身时间倍率（世界0.25蝴蝶0.5=比慢世界快一档，主角感）

  // ---------------- 攻击形式九件（2026-12-11 拍板，全邪修专属 modes:['lever']；数值=初稿，全程可调） ----------------
  // 全是条件型被动（命中/低血/贴身才触发），无自动决策；斩杀入财道 tids、罡风入命道 tids，余七件独立不进任何 SYS 线。
  // 半径/垂距等内部几何值不上屏（文案红线：卡面只写词单拍定值），这里集中挂以便电池调参。
  ATTACK_FORMS: {
    BRAND_N: 3,               // 烙印：印满3层炸一圈（词单4「印满3层炸一圈」，不写延迟）
    BRAND_RAD: 60,            // 烙印爆炸圈半径（内部几何，不上屏）
    BRAND_MULT: 1.5,          // 烙印爆炸每只吃1.5倍攻（词单「1.5倍攻」）；爆炸=玩家来源，圈内清印（含被炸到的）
    COMBO_STEP: 0.10,         // 连击：每刀+10%×连击数（词单「每刀+10%最多5层」）
    COMBO_CAP: 5,             // 连击最多叠5层（同目标第6刀起不再涨；换目标重数）
    DUPU_T: 3,                // 以毒攻毒：毒3秒（复用 m.poison，蚀骨蛊同状态）
    DUPU_DPS: 0.3,            // 以毒攻毒：毒每秒0.3×当前攻（取整；词单「毒每秒掉血」）
    DUPU_BONUS: 1.2,          // 以毒攻毒：对带毒的妖伤害+20%（普攻主刀/技能直接命中两处乘）
    JQ_MULT: 0.4,             // 剑气：贯穿线上妖吃40%（词单「40%」）
    JQ_PERP: 22,              // 剑气垂距（内部几何，不上屏）
    SP_MULT: 0.3,             // 顺劈：扇内妖吃30%×层数（词单「30%」）
    SP_HALF_ANGLE: Math.PI / 4,  // 顺劈：前方约90°扇形（半角45°），半径=普攻范围
    GW_MULT: 0.5,             // 罡风：每秒0.5倍攻（词单「0.5倍攻」）；tick 不叠烙印（拍板）
    GW_RAD: 60,               // 罡风周身半径（内部几何，不上屏）
    GW_SEC: 1,                // 罡风每秒一跳
    EXEC_HP: 0.2,             // 斩杀：寿命低于20%（词单「寿命低于20%」）；妖王（variant 'boss'）与守关精英（miniboss）不吃，普攻主刀独占
    EXEC_MERIT: 1.3,          // 斩杀功德+30%（该次击杀乘区；旗标一次性消费，连锁击杀不吃）
    GG_PCT: 0.02,             // 刮骨：攻击附带妖寿命上限2%的伤害（三处：普攻主刀/技能直接命中/烙印爆炸；妖王/守关全额——拍板不减半）
  },

  // ---------------- 职业（道士单职业：择角页已下架，剑客/和尚残留 2026-11-27 清） ----------------
  CLASSES: {
    taoist:    { name: '道士', atkBase: 9,  atkRange: 110, skill: { name: '撒火符', mult: 1.2, cd: 6, radius: 80 } },
  },
  PLAYER: { NAME: '贾见无', SPEED: 75, RANGE: 36, ATK_INT: 0.9, HEARTS: 5, DASH_CD: 3.5, DASH_CD_WHALE: 2.0, DASH_CD_LV_MULT: 0.95, DASH_CD_MIN: 1.2, DASH_CD_WHALE_MIN: 0.8, DASH_IFRAME: 0.45, SKILL_IFRAME: 1.40, ROLL_DIST: 85, HIT_DIR_T: 0.45 },   // HIT_DIR_T=受击方向红弧亮几秒（2026-12-19 阿澈第1轮「两次死都不知道被谁从哪个方向碰的」：朝凶手方向亮一道红弧，地形机关没有凶手不出弧）；闪身步（2026-12-08 用户定名）：散修/邪修冷却 3.5s 起手（仙二代 2.0s），每级 ×0.95 缩短（保底 1.2s / 0.8s）；拖过 85px 引导线变金、松手即出，短拖走去松手点；放技能给 SKILL_IFRAME 1.40s 无敌（0.95s 定格时停 + 0.45s 收招保护）   // NAME=主角名（用户定 2026-11-30，前名王大海退役；职业名「道士」另存 CLASSES，命格「道士限定」标签在用，勿混）

  // ---------------- 转职树（2026-11-27 调：一转=打完第二层进第三层路口弹、蛇王毕业考；二转=打完第五层进第六层路口弹、虎王毕业考（用户定）；两转与读狗三契错层不叠，构筑在终关前成型） ----------------
  BRANCH: {
    L1: 3, L2: 6,
    B1: {
      fu:  { name: '符修', color: '#ffd166',
             desc: { taoist: '符纳火雷冰，二转择符道流派' } },
      gui: { name: '鬼仙', color: '#9be8d8',
             desc: { taoist: '身后幽灵帮你撕咬妖物' } },
    },
    // 二转流派（按系；fu 流派修饰符：mult=技能倍率加成 / crit=暴击率 / freeze=定身秒 / spread=灼杀蔓延）
    SCHOOLS: {
      fu: [
        { id: 'longhu',  name: '火符·龙虎', color: '#ff7043', desc: '符击点燃，灼杀蔓延火势', mult: 0, crit: 0, freeze: 0, spread: true },
        { id: 'tianshi', name: '雷符·天师', color: '#c8a2ff', desc: '落雷直伤+30%，暴击20%双倍', mult: 0.3, crit: 0.2, freeze: 0, spread: false },
        { id: 'beiming', name: '冰符·北冥', color: '#6ab4f0', desc: '冰符命中冰冻，更容易受到暴击伤害', mult: -0.2, crit: 0, freeze: 1.5, spread: false },
      ],
      gui: [
        { id: 'jiangshi', name: '僵尸道长', color: '#8fd18f', desc: '僵尸仆从越打越多', },
        { id: 'zhiren',   name: '纸匠', color: '#e8d9a0', desc: '定时产生自爆纸人', },
        { id: 'yanggui',  name: '养鬼人', color: '#9be8d8', desc: '身后幽灵越大，战力越高', },
      ],
    },
    // 符修二转技能名（职业×流派）
    FU_NAME: {
      taoist:    { longhu: '龙虎火符', tianshi: '五雷正法', beiming: '玄冰符' },
    },
    // 鬼仙技能名 / 鬼仆名（职业×流派）
    GUI_SKILL: { none: '召灵', jiangshi: '召尸令', zhiren: '撒纸人', yanggui: '放鬼' },
    GUI_MINION: {
      taoist:    { none: '鬼仆', jiangshi: '僵尸', zhiren: '纸人', yanggui: '冤魂' },
    },
    // 符修普攻元素（二转后普攻带流派效果）
    FU_HIT: { longhu: { ignite: true }, tianshi: { crit: 0.15 }, beiming: { chill: 0.72 } },
  },

  // ---------------- 消消精英房（缚妖阵 v8 退役，battle/board 已删；只留活着的灼烧参数） ----------------
  BATTLE: {
    BURN_TURNS: 3,           // 灼烧持续（天赋余烬→4）——1心制战斗房仍在用
  },

  GEM_COLORS: ['#e74c3c', '#2f80c9', '#2ecc71', '#f1c40f', '#c957e6'],   // 蓝压深/紫提亮拉开色差（每色另有独立纹样兜底）
};

// 关名统一入口：散修/仙二代各走专属十关名表；邪修只亮副题一句（2026-12-15 用户拍「关名用副标题，原来的关名也扔了」：tag 挪进 name 槽，横幅/结算两个口自动跟着变）
CONFIG.stageTitle = function (layer, mode) {
  const md = mode || (typeof Rogue !== 'undefined' && Rogue.run && Rogue.run.mode);
  if (md === 'normal' || md === 'whale') {
    const tbl = md === 'whale' ? CONFIG.ROGUE.STAGE_NAMES_WHALE : CONFIG.ROGUE.STAGE_NAMES_NORMAL;
    const nm = tbl && tbl[layer];
    if (nm) return { name: nm, tag: '' };
  }
  const stg = CONFIG.ROGUE.STAGES && CONFIG.ROGUE.STAGES[layer];
  return stg && stg.tag ? { name: stg.tag, tag: '' } : null;
};

// 派生数值：maxHP / 当前ATK / 升级需求
function heroMaxHp(lv) { return CONFIG.PLAYER.HEARTS; }   // 旧基准（5心）；v9.5 起局面心数走 MODES[].hearts（按难度分化）
function heroAtk(cls, lv) { return CONFIG.CLASSES[cls].atkBase + 2 * (lv - 1); }
function xpNeed(lv) { return lv === 1 ? 20 : 10 + 8 * (lv - 1); }   // 首级门槛=5杀：首房节拍「杀满5→开门→选心法」

// 透支利息当波应扣量（只动透支这一道；2026-12-11 用户拍：后期利息递增对冲两清）——波 1-15 每波 1 条命，波 16 起每波 2 条
CONFIG.debtInterest = function (wave) {
  return (wave >= CONFIG.ROGUE.DEBT_INTEREST_LATE_WAVE ? CONFIG.ROGUE.DEBT_INTEREST_LATE : CONFIG.ROGUE.DEBT_INTEREST_BASE);
};

// 本局已赚功德=净功德减开局底盘（2026-12-11 集成修正：邪修 startMerit -99999「还不清」人设照旧上 HUD，但两清 250 / 香火情 100 这类「花功德」判定按已赚口径——净功德恒 -9.5 万会让两条功德钩子永远灰=死码）
CONFIG.meritEarned = function (r) {
  return r.merit - ((CONFIG.ROGUE.MODES[r.mode] || {}).startMerit || 0);
};

// 诀别诗阶梯率：关1-3=5%/关4-6=3%/关7起=2%（档位跟 JUEBIESHI_FADE 关位走，改关位两处自动同步）
CONFIG.juebieshiRate = function (n) { return CONFIG.JUEBIESHI_RATES[n < CONFIG.JUEBIESHI_FADE[0] ? 0 : n < CONFIG.JUEBIESHI_FADE[1] ? 1 : 2]; };


// 层曲线公式：按 run 的难度档取参（凡间平缓/墙在25-30 · 修罗原版节奏 · 地狱旧版指数墙）
CONFIG.layerCfg = function (n, diffKey) {
  const D = CONFIG.DIFFS[diffKey || (typeof Rogue !== 'undefined' && Rogue.run && Rogue.run.diff)] || CONFIG.DIFFS.diyuy;
  const C = D.curve;
  const boss = (D.bossAt ? D.bossAt.indexOf(n) >= 0 : n % CONFIG.ROGUE.BOSS_EVERY === 0) || n >= D.layers;
  return {
    hpMult: Math.pow(C.hp, n - 1),                       // 妖物血量指数（凡间×15/修罗×800/地狱×12万@顶）
    atkMult: Math.pow(C.atk, n - 1),                     // 妖物攻击指数
    speedAdd: Math.min(C.speedCap, (n - 1) * 0.6),       // 妖物提速有上限
    mobPool: (CONFIG.ROGUE.STAGES && CONFIG.ROGUE.STAGES[n] && CONFIG.ROGUE.STAGES[n].force) ||
             (n >= C.goldAt ? ['green', 'red', 'purple', 'gold']
             : n >= C.purpleAt ? ['green', 'red', 'purple']
                               : ['green', 'red']
              ).concat(n >= (C.behav ? C.behav[0] : 12) ? ['bomb', 'split'] : [],
                       n >= (C.behav ? C.behav[1] : 20) ? ['shielder'] : [],
                       n >= (C.behav ? C.behav[2] : 28) ? ['summoner'] : [],
                       n >= (C.spec2 ? C.spec2.infect : 999) ? ['infect'] : [],   // 五新特殊怪进池（2026-11-30）
                       n >= (C.spec2 ? C.spec2.stone : 999) ? ['stone'] : [],
                       n >= (C.spec2 ? C.spec2.hook : 999) ? ['hook'] : [],
                       n >= (C.spec2 ? C.spec2.rot : 999) ? ['rot'] : [],
                       n >= (C.spec2 ? C.spec2.curse : 999) ? ['curse'] : []),
    eliteChance: n >= 2 ? Math.min(0.35, 0.08 + n * 0.006) : 0,
    combatRooms: Math.min(C.combat[1], C.combat[0] + Math.floor((n - 1) / C.combat[2])),
    eventRooms: 1,
    chestRooms: (n >= C.chestAt || (C.starterChest && n === 1)) ? 1 : 0,   // 凡间首层加一口「新手藏宝」：装备系统第2分钟就亮相（10层起回常态）
    eliteRooms: (n >= C.eliteAt || n === C.eliteTeach) ? 1 : 0,   // 缚妖阵：按档回池；凡间第2层固定一场做教学
    bossRooms: boss ? 1 : 0,
    isBossLayer: boss,
    rewardMult: 1 + 0.1 * (n - 1),                       // 杀怪/妖王奖励随层放大
    // ---- 讨伐配额制：一波定胜负（3~6只杀满开门）；spawnMult 按模式分化数量（仙二代×0.7少/邪修×1.9多——2026-12-04 三模式人设） ----
    killQuota: (() => {
      const md = typeof Rogue !== 'undefined' && Rogue.run && CONFIG.ROGUE.MODES[Rogue.run.mode];
      return Math.max(1, Math.round((md && md.spawnMult || 1) * Math.min(C.quota[2], C.quota[0] + Math.floor(n * C.quota[1]))));
    })(),
    waveSize: 3 + C.wave.filter(t => n >= t).length,     // 每波只数按档阈值递增
    spawnCap: C.spawnCap,                                // 同屏并发上限（性能+压迫感平衡）
    spawnInt: Math.max(C.spawnInt[1], C.spawnInt[0] - n * 0.02),   // 补波间隔秒（越深层越快）
    waveStart: C.waveStart || C.waveSize,                // 首波只数（序章1-2只，缺省同 waveSize）
    eliteTeach: C.eliteTeach,                            // 教学缚妖阵层（凡间第2层，缺省无）
    behav: C.behav,                                      // 新行为解锁层 [炸弹分裂, 盾卫, 唤妖]（首秀保底用）
  };
};

// 逐关曲线取值（2026-12-12 邪修「前2关看着疯但能过」批）：md.ramp[key] = [关1, 关2, ...]，末位一直沿用；没配曲线的模式/键原样返回 fallback
CONFIG.layerRamp = function (md, key, layer, fallback) {
  const a = md && md.ramp && md.ramp[key];
  return Array.isArray(a) && a.length ? a[Math.max(0, Math.min((layer || 1) - 1, a.length - 1))] : fallback;
};

// 消消乐（缚妖阵）难度公式预留：玩法后续设计，入口见 rogue/room 的 elite 占位房
CONFIG.eliteCfg = function (n) {
  return {
    slashes: 20 + n * 2,                     // 总刀数随层
    dmgPerTurn: 5 + Math.floor(n / 2),       // 每回合反噬
    locks: Math.min(8, Math.floor(n / 8)),   // 锁定符文数
    ultUses: 3,
    note: '拖动换块 - 连锁斩妖',
  };
};
