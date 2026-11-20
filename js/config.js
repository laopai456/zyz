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

  // ---------------- 肉鸽 Run ----------------
  ROGUE: {
    LAYERS: 100,             // 挂机100层：5的倍数层出妖王（专属立绘），100为终极妖王
    BOSS_EVERY: 5,
    // 妖王名册（解包立绘占位，可经「换素材」口令逐个替换；layer=5*(序号)，99为终极）
    BOSS_LIST: [
      { layer: 5,  slot: 'boss_05', name: '冰魄小妖', lihui: '1003' },
      { layer: 10, slot: 'boss_10', name: '青木妖藤', lihui: '1015' },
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
    // 妖物变体（复用史莱姆 AI 改参数）
    MOBS: {
      green:  { hp: 30, atk: 5, speed: 45, scale: 1.3, drop: 1, atkInt: 1.5, range: 24 },
      red:    { hp: 21, atk: 4, speed: 72, scale: 1.15, drop: 1, atkInt: 1.3, range: 24 },
      purple: { hp: 24, atk: 6, speed: 36, scale: 1.3, drop: 1, atkInt: 2.2, range: 24,
                ranged: { keepDist: 90, bulletSpeed: 120, interval: 2.0 } },
      gold:   { hp: 75, atk: 8, speed: 27, scale: 1.5, drop: 3, atkInt: 1.8, range: 26 },
    },
    // 妖物皮肤池（解包 Q版妖物，行为复用四种 slimeType，出怪时按 variant 随机换皮）
    MOB_SKINS: {
      green:  ['mobsk_tree', 'mobsk_mist', 'mobsk_mummy'],
      red:    ['mobsk_wolf', 'mobsk_redbat', 'mobsk_rat'],
      purple: ['mobsk_drop', 'mobsk_oneeye', 'mobsk_wraith'],
      gold:   ['mobsk_skull', 'mobsk_scarab', 'mobsk_warlock'],
    },
    // 地牢背景层段：约每11层换一套场景（1-11层第1段 … 89-100层第9段）
    BG_BANDS: 9,
    bgBand: function (layer) {
      return Math.min(this.BG_BANDS, Math.max(1, Math.ceil(layer / 11)));
    },
    ELITE_AFFIX: { statMult: 1.8, scaleMult: 1.3, dropMult: 3, chance: 0.3 },
    MINIBOSS: { statMult: 3, scaleMult: 1.5,
                reward: [{ merit: 40, shenli: 2 }, { merit: 60, shenli: 3 }] },
    BOSS: { hp: 320, atk: 15, speed: 40, scale: 2.4,
            summonHpPct: 0.2, summonCount: 2, summonCap: 4,
            reward: { merit: 120, shenli: 5 }, clearBonus: 100 },
    MOBS_PER_ROOM: [3, 5],   // (已废弃，被讨伐配额制取代，留作兼容)
    XP_PER_KILL: 8, MERIT_PER_KILL: 3, SHENLI_PER_KILL: 1, SHENLI_CAP: 20,
    ELITE_WIN: { merit: 25, shenli: 3 },
    ELITE_LOSE_PENALTY: 20,
    AMBUSH: { count: 3, merit: 20 },
    CHEST: { meritMin: 40, meritMax: 80, shenli: 2, healChance: 0.2 },
  },

  // ---------------- 国风三职业（战斗房技能） ----------------
  CLASSES: {
    swordsman: { name: '剑客', atkBase: 12, skill: { name: '破风斩', mult: 2.5, cd: 5 } },
    taoist:    { name: '道士', atkBase: 9,  skill: { name: '撒火符', mult: 1.2, cd: 6, radius: 80 } },
    monk:      { name: '和尚', atkBase: 8,  skill: { name: '佛法回春', healPct: 0.25, cd: 8, hpGate: 0.7 } },
  },
  PLAYER: { SPEED: 75, RANGE: 36, ATK_INT: 0.9 },

  // ---------------- 消消棋盘 ----------------
  BOARD: { COLS: 7, ROWS: 7, COLORS: 5, CELL: 44 },

  // ---------------- 消消精英房（逐层） ----------------
  BATTLE: {
    CASCADE_BONUS: 1,        // 每次连锁下落再消 额外+1刀（天赋连斩→2）
    BURN_TURNS: 3,           // 灼烧持续（天赋余烬→4）
    SLASH_FIXED: 3,          // 剑客剑痕固定3刀
    // 层1/层2 基础配置；层3 由 rogue 派生
    LEVELS: [
      { id: 1, name: '精英房·缚妖阵（壹）', slashes: 20, dmgPerTurn: 5,
        locks: 0, ultUses: 3, ultCost: 1, monsterScale: 2.2, monsterSprite: 'mob_green' },
      { id: 2, name: '精英房·缚妖阵（贰）', slashes: 45, dmgPerTurn: 10,
        locks: 3, ultUses: 3, ultCost: 2, monsterScale: 2.6, monsterSprite: 'elite' },
      { id: 3, name: '精英房·缚妖阵（叁）', slashes: 60, dmgPerTurn: 13,
        locks: 4, ultUses: 3, ultCost: 2, monsterScale: 2.8, monsterSprite: 'elite' },
    ],
    // 和尚同心祈祷
    PRIEST: {
      SHRINK_SEC: 1.4, COLLAPSE_SEC: 0.45,
      RADIUS_START: 90, RADIUS_TARGET: 14,
      ERR_PERFECT: 5, ERR_GOOD: 10, ERR_BAD: 18,
      MOVE_MISS: 16, UNLOCK_RADIUS: 2,
      DMG: { perfect: 5, good: 3, bad: 1, miss: 0 },
    },
    // 道士咏唱灼烧
    MAGE: {
      SWEEP_SEC: 1.6, PERFECT_HALF: 0.06, GOOD_HALF: 0.16,
      DMG: { perfect: 2, good: 2, bad: 1 },
    },
    ULT_LABEL: {
      swordsman: '王不留行·划线', monk: '同心祈祷·长按', taoist: '咏唱灼烧·读条',
    },
  },

  GEM_COLORS: ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6'],
};

// 派生数值：maxHP / 当前ATK / 升级需求
function heroMaxHp(lv) { return 60 + 10 * (lv - 1); }
function heroAtk(cls, lv) { return CONFIG.CLASSES[cls].atkBase + 2 * (lv - 1); }
function xpNeed(lv) { return 10 + 8 * (lv - 1); }

// 挂机100层：层曲线公式（妖物指数成长，玩家靠等级+心法+参悟 meta 追）
// 墙设计在 20-40 层：逼玩家用「死亡→功德参悟→永久变强」循环爬塔
CONFIG.layerCfg = function (n) {
  const boss = n % CONFIG.ROGUE.BOSS_EVERY === 0 || n >= CONFIG.ROGUE.LAYERS;
  return {
    hpMult: Math.pow(1.15, n - 1),                       // 妖物血量 ×1.15/层
    atkMult: Math.pow(1.08, n - 1),                      // 妖物攻击 ×1.08/层
    speedAdd: Math.min(30, (n - 1) * 0.6),               // 妖物提速有上限
    mobPool: n >= 51 ? ['green', 'red', 'purple', 'gold']
           : n >= 21 ? ['green', 'red', 'purple']
                     : ['green', 'red'],
    eliteChance: n >= 2 ? Math.min(0.35, 0.08 + n * 0.006) : 0,
    combatRooms: Math.min(9, 4 + Math.floor((n - 1) / 15)),
    eventRooms: 1,
    chestRooms: n >= 15 ? 1 : 0,
    eliteRooms: n >= 15 ? 1 : 0,                         // 缚妖阵（消消乐占位）15层起回池
    bossRooms: boss ? 1 : 0,
    isBossLayer: boss,
    rewardMult: 1 + 0.1 * (n - 1),                       // 杀怪/妖王奖励随层放大
    // ---- 讨伐配额制：战斗房要杀满配额才开门，怪按波次持续补 ----
    killQuota: Math.min(28, 8 + Math.floor(n * 0.35) + (n % 5)),  // 每房讨伐数（随层涨，封顶28）
    waveSize: 3 + (n >= 10 ? 1 : 0) + (n >= 25 ? 1 : 0) + (n >= 45 ? 1 : 0), // 每波只数 3→6
    spawnCap: 7,                                          // 同屏并发上限（性能+压迫感平衡）
    spawnInt: Math.max(0.9, 2.4 - n * 0.02),              // 补波间隔秒（越深层越快）
  };
};

// 消消乐（缚妖阵）难度公式预留：玩法后续设计，入口见 rogue/room 的 elite 占位房
CONFIG.eliteCfg = function (n) {
  return {
    slashes: 20 + n * 2,                     // 总刀数随层
    dmgPerTurn: 5 + Math.floor(n / 2),       // 每回合反噬
    locks: Math.min(8, Math.floor(n / 8)),   // 锁定符文数
    ultUses: 3,
    note: '消消乐规则设计中',
  };
};
