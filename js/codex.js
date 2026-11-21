// ============================================================
// 妖谭图鉴：遇到即录（妖王击杀 / 怪谈抉择 / 通关），死亦留痕
// 条目三类：妖王 20（BOSS_LIST 自动生成）+ 怪谈 6 + 特殊 1
// 已解锁卡片配妖王立绘（assets 三层链，缺素材兜底 elite 矢量）
// ============================================================
const Codex = {
  // ---- 怪谈条目（flavor=已录怪谈体文案；hint=未解锁谜语） ----
  GUAITAN: {
    guai_qiang:  { name: '墙中磨牙声',   flavor: '那一夜之后，你总觉得墙壁比原来薄了一层。',
                   hint: '客舍的墙夜里有动静' },
    guai_zhiren: { name: '纸人递信',     flavor: '信上只有一句：见字如晤，勿念。',
                   hint: '山道上有人替你捎信' },
    guai_jing:   { name: '镜面多了一人', flavor: '后来你再照镜子，镜中人先眨了眨眼。',
                   hint: '荒宅的镜子不诚实' },
    guai_deng:   { name: '雾夜引路灯',   flavor: '灯从不回头，你也没问它照的是哪条归途。',
                   hint: '雾里有灯不回头' },
    guai_yu:     { name: '雨夜叩门',     flavor: '门开了，门外只有雨。雨停后，门又响了一声。',
                   hint: '破庙的门夜里自己响' },
    guai_yuan:   { name: '怨戏台',       flavor: '锣鼓停时，戏子朝你坐的方向空空一拜。',
                   hint: '荒村的戏台没散场' },
  },
  SPECIAL: {
    win_final: { name: '妖尽天明', flavor: '终关妖王授首。山下的雾，散了。',
                 hint: '通关的见证' },
  },
  // 妖王怪谈体文案（slot → 一句话）
  BOSS_FLAVOR: {
    boss_05: '它冻住的从来不是山道，是路过的人心里那点热乎气。',
    boss_10: '藤蔓缠人的姿势，温柔得像谁在替你掖被角。',
    boss_15: '山民说它烧了半座庙。庙祝说，猫只是把香火借走了。',
    boss_20: '它那尾赤色拖过的地方，第二年春天草都不长。',
    boss_25: '粮仓空了，地面上却一个洞都没有——粮去了哪儿，只有金瞳知道。',
    boss_30: '老松攒了三百年的铜钱，全埋在它自己的影子底下。',
    boss_35: '那盏灯一直亮着。没人记得是谁点的，也没人敢去吹。',
    boss_40: '狼群夜行的规矩：头狼回头看一眼，队尾的就得替它守夜。',
    boss_45: '没人见过他的脸。见过的，都成了刀下没名字的鬼。',
    boss_50: '县衙丢的官印在它窝里，窝里还收着一封没敢送出的降书。',
    boss_55: '朱红羽翼落下来的地方，那天之后影子都是烫的。',
    boss_60: '锤子比人高，脾气比锤子高。它敲过的山头都矮了三分。',
    boss_65: '溪底的鹅卵石被夹得整整齐齐，像一场没办完的婚礼。',
    boss_70: '她数骨头的声音很轻。数到你名字那晚，别应声。',
    boss_75: '月圆那晚她最温柔。可惜见过的人，都留在那个晚上了。',
    boss_80: '她笑起来的样子，和画里那位送嫁的娘娘一模一样。',
    boss_85: '金甲下的身子早已空了，天官的威仪还端得一丝不苟。',
    boss_90: '九条尾巴各有各的心事，第八条一直盯着你看。',
    boss_95: '香客们拜了它一百年。它只求有人替它把眼睛闭上。',
    boss_99: '传说它堕下来的那天，天上少了一颗星，地上多了一百层妖境。',
  },

  DATA: [],            // build() 时组装
  _runNew: null,       // 本局新录（结算屏展示用）

  build() {
    this.DATA = [];
    for (const b of CONFIG.ROGUE.BOSS_LIST)
      this.DATA.push({
        id: b.slot, kind: 'boss', name: b.name, lihui: b.slot, layer: b.layer,
        flavor: this.BOSS_FLAVOR[b.slot] || '山道深处，无人说得清它的来历。',
        hint: `第 ${b.layer} 层的妖王`,
      });
    for (const [id, g] of Object.entries(this.GUAITAN))
      this.DATA.push({ id, kind: 'guai', name: g.name, flavor: g.flavor, hint: g.hint });
    for (const [id, s] of Object.entries(this.SPECIAL))
      this.DATA.push({ id, kind: 'special', name: s.name, flavor: s.flavor, hint: s.hint });
  },

  byId(id) { return this.DATA.find(e => e.id === id); },
  has(id) { return Save.data.codex.includes(id); },

  // 解锁：新录返回 true（供浮字/结算提示）；已有返回 false
  unlock(id) {
    if (!this.byId(id) || this.has(id)) return false;
    Save.data.codex.push(id);
    Save.flush();
    if (this._runNew) this._runNew.push(this.byId(id));
    return true;
  },

  // 局内新录跟踪（Rogue.startRun → finishRun 生命周期）
  beginRun() { this._runNew = []; },
  drainNew() { const n = this._runNew || []; this._runNew = null; return n; },
};
Codex.build();
