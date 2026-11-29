// ============================================================
// 无存档模式（v8.1）：一局一清，不读不写 localStorage
// 元数据（功德/香火/解锁）只在本次会话内存里活着，刷新即清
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
      daily: { date: '', amount: 0 },            // 今日香火：挂机累积，午夜清零
      _lossStreak: 0,                            // 跨局连败计数（连败垂怜用；收手/通关清零）
      midrun: null,                              // 局内快照（仅内存：首死重打用；刷新/关页即丢——2026-11-25 用户定「每把都是新的」，跨局只认收手宝物）
    };
  },

  load() {
    this.data = this.fresh();                        // 无存档：每次进来都是干净的一局
    return true;
  },

  // ---- 今日香火：跨日清零（在 drawMenu/累积/消费处惰性检查，跨日才落盘） ----
  _todayStr() {
    const t = new Date();
    return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate();
  },
  rolloverDaily(d = this.data) {
    if (!d || !d.daily) return false;
    const today = this._todayStr();
    if (d.daily.date !== today) { d.daily.date = today; d.daily.amount = 0; this.flush(); return true; }
    return false;
  },
  gainDaily(n) {                        // 挂机累积；落盘节流 10s，避免逐帧写 localStorage
    this.rolloverDaily();
    this.data.daily.amount += n;
    const now = Date.now();
    if (!this._dailyFlushAt || now - this._dailyFlushAt > 10000) { this._dailyFlushAt = now; this.flush(); }
  },
  spendDaily(n) {
    this.rolloverDaily();
    if (this.data.daily.amount < n) return false;
    this.data.daily.amount -= n;
    this.flush();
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

  addMerit(n) { this.data.merit = Math.max(0, this.data.merit + n); this.flush(); },
  recordLayer(layer) { if (layer > this.data.bestLayer) { this.data.bestLayer = layer; this.flush(); } },
};
