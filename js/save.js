// ============================================================
// 无存档模式（v8.1）：一局一清，不读不写 localStorage
// 元数据（功德/香火/解锁）只在本次会话内存里活着，刷新即清
// ============================================================
const Save = {
  data: null,

  // 基础天赋池 + 三职业本命线免参悟档（白绿蓝/红；紫金本命仍需功德参悟）
  BASE_TALENTS: [1, 2, 3, 4, 5, 6, 7, 8, 24, 25, 26, 29, 30, 31, 32, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47],

  fresh() {
    return {
      ver: 3, merit: 0, bestLayer: 0, sfx: true,
      unlockedTalents: this.BASE_TALENTS.slice(),
      unlockedOrigins: [], codex: [],
      daily: { date: '', amount: 0 },            // 今日香火：挂机累积，午夜清零
      _lossStreak: 0,                            // 跨局连败计数（连败垂怜用；收手/通关清零）
      midrun: null,                              // 局内存档（继续上局；局终了/新开局作废）
    };
  },

  load() {
    this.data = this.fresh();                        // 无存档：每次进来都是干净的一局
    this._restoreMidrun();                           // 续玩快照跨刷新存活（仅 sessionStorage；关标签页即清，单局制不变）
    return true;
  },

  // ---- 续玩快照镜像（sessionStorage）：元数据照旧不落盘，只有 midrun 跨刷新存活 ----
  _restoreMidrun() {
    try {
      const raw = sessionStorage.getItem(CONFIG.SAVE_KEY + ':midrun');
      if (raw) this.data.midrun = JSON.parse(raw) || null;
    } catch (e) { /* 损坏/写不进（隐身模式）就当作没有 */ }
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
    // 无存档模式：元数据不落盘；只把续玩快照镜像到 sessionStorage（新开局/局终了置 null 时同步清掉）
    try {
      const m = this.data && this.data.midrun;
      if (m) sessionStorage.setItem(CONFIG.SAVE_KEY + ':midrun', JSON.stringify(m));
      else sessionStorage.removeItem(CONFIG.SAVE_KEY + ':midrun');
    } catch (e) { /* 隐身模式等写不进就算了 */ }
  },

  reset() {
    try { localStorage.removeItem(CONFIG.SAVE_KEY); localStorage.removeItem('pixel-arpg-save-v1'); } catch (e) { }
    this.data = this.fresh();
    this.flush();
  },

  addMerit(n) { this.data.merit = Math.max(0, this.data.merit + n); this.flush(); },
  recordLayer(layer) { if (layer > this.data.bestLayer) { this.data.bestLayer = layer; this.flush(); } },
};
