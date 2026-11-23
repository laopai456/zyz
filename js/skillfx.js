// ============================================================
// SkillFx —— 技能特效雏形框架 v1（每条特效独立设计，互不共用编排）
//   · 游戏逻辑只调 SkillFx.play(id, room, args)；调特效不碰逻辑，改特效不碰逻辑。
//   · 每个条目自带配色/构图注释，想重做某一条只改那一条。
//   · 素材槽（换素材流水线接口）：Pixel.sprites['fx_<id>'] 若存在则优先贴图，
//     程序绘制自动让位——出正式美术时不需要改任何游戏代码。
//   · 底层画笔仍是 room 的 _lineFx/_ringFx/_spark/_slipFx/_fireFx/_thunderFx/…，
//     条目只负责「怎么编排」。
// ============================================================
const SkillFx = {
  DEF: {},
  reg(id, name, cast) { this.DEF[id] = { id, name, cast }; },
  play(id, room, a) {
    const d = this.DEF[id];
    if (!d || !room) return;
    const spr = typeof Pixel !== 'undefined' && Pixel.sprites && Pixel.sprites['fx_' + id];   // 素材槽：有专属贴图就走贴图
    if (spr) { room.parts.push({ spriteFx: true, spr, x: (a && a.x) || room.px, y: (a && a.y) || room.py, t: 0, dur: 0.32 }); return; }
    try { d.cast(room, a || {}); } catch (e) { /* 特效永不打断战斗 */ }
  },
  has(id) { return !!this.DEF[id]; },

  // ---------------- 流派色板（换色层）：转职以后符纸/尾焰/落点/环一眼认系 ----------------
  // slip=符纸本体 stroke=符纸描边 trail=拖尾 glow=光晕/起手光；gold=未转职默认金符
  TINT: {
    gold:   { slip: '#ffe66d', stroke: '#c8920f', trail: '#ffe66d', glow: '#ffd166' },   // 一转符修（无二转）
    longhu: { slip: '#ff9d5c', stroke: '#b34d1c', trail: '#ffb74d', glow: '#ff7043' },   // 龙虎：火橙
    tianshi:{ slip: '#c8a2ff', stroke: '#7a5ab0', trail: '#e0d0ff', glow: '#c8a2ff' },   // 天师：雷紫（普攻直雷无符，此板用于环/浮字）
    beiming:{ slip: '#7db8f0', stroke: '#3a6ea8', trail: '#a8d8ff', glow: '#6ab4f0' },   // 北冥：冰蓝
    gui:    { slip: '#9be8d8', stroke: '#4a9a8f', trail: '#c8fff2', glow: '#9be8d8' },   // 鬼仙：青魂
  },
  tintKey(r) { return r.branch1 === 'gui' ? 'gui' : (this.TINT[r.branch2] ? r.branch2 : 'gold'); },
};

// ---------------- 普攻（四形态 + 掌击落点） ----------------

// 剑客普攻：白主剑气线 + 冰蓝副线 + 刀身旋转残影（攻击动画层自带 _drawBlade，这里补出手线）
SkillFx.reg('atk_swordsman', '剑客普攻', (room, a) => {
  const m = a.m;
  room._lineFx(room.px, room.py - 14, m.x, m.y - 12, '#e6edf2', 0.16);
  room._lineFx(room.px + 6, room.py - 10, m.x - 4, m.y - 8, '#cfe0ff', 0.12);
  room._swingFx(a.aim);
});

// 道士普攻：一张黄符弧线飞出（朱砂味）
SkillFx.reg('atk_taoist', '道士普攻', (room, a) => {
  room._slipFx(room.px, room.py - 16, a.m.x, a.m.y - 12, 10, SkillFx.tintKey(Rogue.run));   // 符纸随流派换色（火橙/冰蓝/金）
});

// 天师普攻：不掷符，天雷直落（雷白紫）
SkillFx.reg('atk_tianshi', '天师普攻', (room, a) => {
  room._thunderFx(a.m);
});

// 和尚普攻：金掌风扇（无刀身）+ 起手双冲击环（金×奶白）
SkillFx.reg('atk_monk', '和尚普攻', (room, a) => {
  room._palmFx(a.aim);
  room._ringFx(room.px, room.py - 14, '#ffe66d', 26, 0.22, '#fff3c4');
});

// 掌击落点：小金环扣在怪头上
SkillFx.reg('atk_monk_hit', '掌击落点', (room, a) => {
  room._ringFx(a.m.x, a.m.y - 12, '#ffe66d', 18, 0.2, '#fff3c4');
});

// ---------------- 职业技能 ----------------

// 破风斩：青蓝主线贯串 + 天蓝副线 + 8 粒冷色火花（直线三刀的「快」）
SkillFx.reg('skill_swordsman', '破风斩', (room, a) => {
  const m = a.m, c = a.color || '#3fa7c4';
  room._lineFx(room.px, room.py - 14, m.x, m.y - 12, c, 0.22);
  room._lineFx(room.px - 6, room.py - 8, m.x + 5, m.y - 6, '#8fd8ea', 0.18);
  room._spark(m.x, m.y - 12, c, 8, 60);
});

// 撒火符：六张符纸扇形齐飞 + 火圈收拢 + 流派色环（火橙/冰蓝）
SkillFx.reg('skill_taoist', '撒火符', (room, a) => {
  const { cx, cy, rad, branch2 } = a;
  const tk = SkillFx.tintKey(Rogue.run);
  for (let i = 0; i < 6; i++) room._slipFx(room.px, room.py - 16, cx, cy, 8 + i * 5, tk);
  room._fireFx(cx, cy, rad);
  room._ringFx(cx, cy - 10, branch2 === 'beiming' ? '#6ab4f0' : '#ff7043', rad, 0.32);
});

// 五雷正法：落点白闪圈 + 天雷直落（无符无火，纯雷场）
SkillFx.reg('skill_taoist_tianshi', '五雷正法', (room, a) => {
  room._ringFx(a.cx, a.cy - 10, '#f0e6ff', 34, 0.2);
  room._thunderFx({ x: a.cx, y: a.cy });
});

// 金刚念咒：双层金环（外金内奶白）+ 16 粒金火花（「佛光荡开」）
SkillFx.reg('skill_monk', '金刚念咒', (room, a) => {
  room._ringFx(room.px, room.py - 10, '#ffe66d', a.rad, 0.42, '#fff3c4');
  room._ringFx(room.px, room.py - 10, '#fff8dd', a.rad * 0.7, 0.3, '#ffe66d');
  room._spark(room.px, room.py - 16, '#ffe66d', 16, 65);
});

// ---------------- 鬼仙三流派（各自独立签名） ----------------

// 召灵（鬼仙通用）：三缕紫白魂线自地升起 + 青环 + 魂火（「从地里唤」）
SkillFx.reg('gui_none', '召灵', (room) => {
  room._ringFx(room.px, room.py - 10, '#9be8d8', 40, 0.4);
  room._spark(room.px, room.py - 14, '#9be8d8', 8, 60);
  for (let i = 0; i < 3; i++) room._lineFx(room.px - 14 + i * 14, room.py + 6, room.px - 8 + i * 12, room.py - 44, '#c8a2ff', 0.26);
});

// 召尸令：一张土黄符咒贴地飞出 + 尸土环（「入土唤尸」）
SkillFx.reg('gui_jiangshi', '召尸令', (room) => {
  room._slipFx(room.px, room.py - 16, room.px, room.py + 20, 4, 'gui');
  room._ringFx(room.px, room.py + 6, '#b8a06a', 34, 0.4, '#7d6b45');
  room._spark(room.px, room.py + 4, '#b8a06a', 6, 40);
});

// 撒纸人：三张白纸片斜飞散开 + 纸白环（「纸片蜂群」）
SkillFx.reg('gui_zhiren', '撒纸人', (room) => {
  for (let i = 0; i < 3; i++) room._slipFx(room.px - 10 + i * 10, room.py - 10, room.px - 26 + i * 26, room.py - 40 + (i % 2) * 14, 14, 'gui');
  room._ringFx(room.px, room.py - 12, '#e8d9a0', 30, 0.35);
});

// 放鬼：四缕青蓝魂弧从四周汇入英雄体内 + 深蓝环（「泄魂放鬼」）
SkillFx.reg('gui_yanggui', '放鬼', (room) => {
  const px = room.px, py = room.py;
  for (const [dx, dy] of [[-34, -20], [34, -20], [-30, 16], [30, 16]])
    room._slipFx(px + dx, py + dy, px, py - 14, 6, 'gui');
  room._ringFx(px, py - 10, '#4a90d9', 36, 0.4, '#9be8d8');
});

// ---------------- 二转流派命中签名 ----------------

// 龙虎爆燃：火圈爆燃 + 橙色爆环 + 火星 6（火势蔓延的「爆」）
SkillFx.reg('school_longhu', '龙虎爆燃', (room, a) => {
  room._fireFx(a.m.x, a.m.y, 28);
  room._ringFx(a.m.x, a.m.y - 10, '#ff7043', 40, 0.3, '#ffb74d');
  room._spark(a.m.x, a.m.y - 12, '#ff7043', 6, 55);
});

// 天师落雷：双段天雷（雷白紫）
SkillFx.reg('school_tianshi', '天师落雷', (room, a) => {
  room._thunderFx(a.m);
});

// 北冥霜环：冰蓝双环（定身的「霜」）
SkillFx.reg('school_beiming', '北冥霜环', (room, a) => {
  room._ringFx(a.m.x, a.m.y - 10, '#6ab4f0', 42, 0.3, '#a8d8ff');
});

// ---------------- 命格视觉签名 ----------------

// 金钟罩吸伤：冰蓝双层小环扣在英雄身上（盾在吃刀）
SkillFx.reg('sig_shield', '金钟罩', (room) => {
  room._ringFx(room.px, room.py - 12, '#6ab4f0', 30, 0.3, '#cfe8ff');
  room._ringFx(room.px, room.py - 12, '#cfe8ff', 18, 0.22);
});

// 护身符碎裂：金环炸开 + 14 粒金火花（免死的一次性）
SkillFx.reg('sig_hufu', '护身符碎裂', (room) => {
  room._ringFx(room.px, room.py - 10, '#ffe66d', 60, 0.4);
  room._spark(room.px, room.py - 14, '#ffe66d', 14, 70);
});
