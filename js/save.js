// ============================================================
// 存档 v3：持久化 Meta（功德 / 参悟进度 / 最高层 / 命格解锁 / 妖谭图鉴）
// v2 → v3 原地迁移：补 unlockedOrigins / codex 字段，功德与层数不动
// Run 内状态不持久化（退出即作废）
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
      midrun: null,                              // 局内存档（继续上局；局终了/新开局作废）
    };
  },

  load() {
    try {
      const raw = localStorage.getItem(CONFIG.SAVE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && (d.ver === 2 || d.ver === 3)) {
          if (d.ver === 2) { d.ver = 3; d.unlockedOrigins = []; d.codex = []; }  // v2 → v3
          d.merit = Math.max(0, d.merit | 0);
          d.bestLayer = Math.max(0, d.bestLayer | 0);
          if (d.sfx === undefined) d.sfx = true;
          if (!Array.isArray(d.unlockedTalents) || !d.unlockedTalents.length) d.unlockedTalents = this.BASE_TALENTS.slice();
          else for (const id of this.BASE_TALENTS) if (!d.unlockedTalents.includes(id)) d.unlockedTalents.push(id);   // 旧档回填本命线免参悟档
          if (!Array.isArray(d.unlockedOrigins)) d.unlockedOrigins = [];
          if (!Array.isArray(d.codex)) d.codex = [];
          if (!d.daily || typeof d.daily.amount !== 'number') d.daily = { date: '', amount: 0 };
          if (d.midrun && (!d.midrun.run || !d.midrun.run.cls)) d.midrun = null;   // 续玩档完整性校验
          this.data = d;
          this.rolloverDaily();
          this.flush();
          return true;
        }
      }
      // 旧档（v1 或无法识别）：金币 ×10 折算功德
      let merit = 0, bestLayer = 0;
      try {
        const old = JSON.parse(localStorage.getItem('pixel-arpg-save-v1') || 'null');
        if (old && typeof old.gold === 'number') {
          merit += old.gold * 10;
          bestLayer = old.unlocked >= 2 ? 1 : 0;
        }
      } catch (e) { /* 忽略旧档 */ }
      this.data = { ver: 3, merit, bestLayer, sfx: true, unlockedTalents: this.BASE_TALENTS.slice(), unlockedOrigins: [], codex: [], daily: { date: '', amount: 0 }, midrun: null };
      this.flush();
      return true;
    } catch (e) {
      this.data = this.fresh();
      return true;
    }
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
    try { localStorage.setItem(CONFIG.SAVE_KEY, JSON.stringify(this.data)); } catch (e) { /* 隐私模式忽略 */ }
  },

  reset() {
    try { localStorage.removeItem(CONFIG.SAVE_KEY); localStorage.removeItem('pixel-arpg-save-v1'); } catch (e) { }
    this.data = this.fresh();
    this.flush();
  },

  addMerit(n) { this.data.merit = Math.max(0, this.data.merit + n); this.flush(); },
  recordLayer(layer) { if (layer > this.data.bestLayer) { this.data.bestLayer = layer; this.flush(); } },
};
