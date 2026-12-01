// ============================================================
// 无存档模式（v8.1）：一局一清，不读不写 localStorage
// 元数据（功德/解锁）只在本次会话内存里活着，刷新即清
// 跨局功德一本账（2026-12-01 用户拍：香火退役）：局末折算+挂机累积都进 data.merit，
//   命格重抽（关6起每局一次·100）是唯一消费口——「活着收手拿钱→下局重抽」闭环
// ============================================================
const Save = {
  data: null,

  // 基础天赋池 + 三职业本命线免参悟档（白绿蓝/红；紫金本命仍需功德参悟）
  BASE_TALENTS: [1, 2, 3, 4, 5, 6, 7, 8, 24, 25, 26, 29, 30, 31, 32, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 75],   // 75=命硬（七彩）：免解锁，靠模式门只进读狗/氪佬池

  fresh() {
    return {
      ver: 3, merit: 0, bestLayer: 0, sfx: true,
      unlockedTalents: this.BASE_TALENTS.slice(),
      unlockedOrigins: [], codex: [], metVariants: [],   // 已弹过首见弹窗的变种（会话级：无存档模式刷新后会再教）
      _lossStreak: 0,                            // 跨局连败计数（连败垂怜用；收手/通关清零）
      midrun: null,                              // 局内快照（仅内存：首死重打用；刷新/关页即丢——2026-11-25 用户定「每把都是新的」，跨局只认收手宝物）
    };
  },

  load() {
    this.data = this.fresh();                        // 无存档：每次进来都是干净的一局
    return true;
  },

  addMerit(n) { this.data.merit = Math.max(0, this.data.merit + n); },   // 跨局功德入账（局末折算/挂机累积共用）
  spendMerit(n) {                                     // 跨局功德消费（命格重抽）：不够返回 false 不扣
    if (this.data.merit < n) return false;
    this.data.merit -= n;
    return true;
  },

  flush() {
    // 无存档模式：元数据不落盘，midrun 也不出内存（「继续上局」已退役，2026-11-25 每把都是新的）
  },

  reset() {
    try { localStorage.removeItem(CONFIG.SAVE_KEY); localStorage.removeItem('pixel-arpg-save-v1'); } catch (e) { }
    this.data = this.fresh();
    this.flush();
  },

  recordLayer(layer) { if (layer > this.data.bestLayer) { this.data.bestLayer = layer; this.flush(); } },
};
