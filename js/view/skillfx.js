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
    longhu: { slip: '#ff5c4d', stroke: '#b3221c', trail: '#ff8a7a', glow: '#e8302a' },   // 龙虎：正红符纸（2026-12-01 用户拍）
    tianshi:{ slip: '#c8a2ff', stroke: '#7a5ab0', trail: '#e0d0ff', glow: '#c8a2ff' },   // 天师：雷紫（普攻直雷无符，此板用于环/浮字）
    beiming:{ slip: '#7db8f0', stroke: '#3a6ea8', trail: '#a8d8ff', glow: '#6ab4f0' },   // 北冥：冰蓝
    gui:    { slip: '#9be8d8', stroke: '#4a9a8f', trail: '#c8fff2', glow: '#9be8d8' },   // 鬼仙：青魂
  },
  tintKey(r) { return r.branch1 === 'gui' ? 'gui' : (this.TINT[r.branch2] ? r.branch2 : 'gold'); },
};

// ---------------- 普攻 ----------------

// 道士普攻：发射原点严格锁法器——氪佬=枪口 / 平民=指尖（2026-12-01 用户拍：不从角色周身撒）
// 氪佬=枪口脉冲扇形爆发五张美钞（出膛猛冲带拖影→末段减速翻面摇摆坠落，扇形扩散轨迹交叉）；
// DU狗=单骰弹出（原样）；平民/符修=指尖三符扇形脉冲（符纸随流派换色：金/正红/雷紫/冰蓝）
SkillFx.reg('atk_taoist', '道士普攻', (room, a) => {
  const r = Rogue.run;
  const tk = SkillFx.tintKey(r);
  const face = room.face || 1;
  const ox = room.px + face * 13, oy = room.py - 24;   // 发射原点：氪佬枪口 / 平民指尖
  if (r.mode === 'whale' && !r.branch1) {
    // 钞票枪漫天乱飞（2026-12-09 用户拍「不要抛物线，要漫天无序飞舞像钞票枪喷出去」）：
    // 13 张美钞从枪口爆喷，落点大范围散布、弧线正负乱掺（负弧=先向上飘再落）、各自翻面摇摆——不再齐射
    for (let i = 0; i < 13; i++) {
      const tx = a.m.x + (Math.random() - 0.5) * 175;   // 目标前后左右 ±87px 撒开
      const ty = a.m.y - 12 + (Math.random() - 0.5) * 95;
      const arc = (Math.random() - 0.35) * 48;          // 弧线乱掺
      room._slipFx(ox, oy, tx, ty, arc, tk);
    }
    return;
  }
  if (r.mode === 'lever' && !r.branch1) {
    room._slipFx(ox, oy, a.m.x, a.m.y - 12, 3, tk);
    return;
  }
  for (const [dx, arc] of [[-12, 12], [0, 9], [12, 12]])
    room._slipFx(ox, oy, a.m.x + dx, a.m.y - 12, arc, tk);
});

// 天师普攻：不掷符，天雷直落（雷白紫）
SkillFx.reg('atk_tianshi', '天师普攻', (room, a) => {
  room._thunderFx(a.m);
});

// ---------------- 技能 ----------------

// 撒火符：六张符纸指尖脉冲扇形齐飞 + 双蓄力环缓缓涨满（定格 0.55 秒）——爆环火圈在引爆帧 _skillDetonate 出
SkillFx.reg('skill_taoist', '撒火符', (room, a) => {
  const { cx, cy, rad, branch2 } = a;
  const tk = SkillFx.tintKey(Rogue.run);
  const face = room.face || 1;
  const ox = room.px + face * 13, oy = room.py - 24;   // 原点锁指尖（同普攻）
  for (let i = 0; i < 6; i++) room._slipFx(ox, oy, cx, cy, 8 + i * 5, tk);
  room._ringFx(cx, cy - 10, branch2 === 'beiming' ? '#6ab4f0' : '#ff7043', rad, 0.90);
  room._ringFx(cx, cy - 10, '#fff3c4', rad * 0.55, 0.78);
});

// 五雷正法：落点白闪双圈蓄力 + 火星四散（定格 0.95 秒）——天雷在引爆帧 _skillDetonate 砸落
SkillFx.reg('skill_taoist_tianshi', '五雷正法', (room, a) => {
  room._ringFx(a.cx, a.cy - 10, '#f0e6ff', 60, 0.90);
  room._ringFx(a.cx, a.cy - 10, '#c8a2ff', 34, 0.78);
  room._spark(a.cx, a.cy - 12, '#e8d9ff', 10, 60);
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
SkillFx.reg('sig_shield', '护身罡气', (room) => {   // 2026-11-30 金钟罩→护身罡气（用户拍）
  room._ringFx(room.px, room.py - 12, '#6ab4f0', 30, 0.3, '#cfe8ff');
  room._ringFx(room.px, room.py - 12, '#cfe8ff', 18, 0.22);
});

// 护身符碎裂：金环炸开 + 14 粒金火花（免死的一次性）
SkillFx.reg('sig_hufu', '护身符碎裂', (room) => {
  room._ringFx(room.px, room.py - 10, '#ffe66d', 60, 0.4);
  room._spark(room.px, room.py - 14, '#ffe66d', 14, 70);
});

// ---------------- 平民转职新形态（2026-12-01 用户拍设计） ----------------

// 铜钱剑（符修近身收残）：金弧斩线落点 + 金火星 + 铜钱色小环（「收！」）
SkillFx.reg('fu_coinsword', '铜钱剑收残', (room, a) => {
  const m = a.m;
  room._lineFx(room.px, room.py - 18, m.x, m.y - 12, '#ffd166', 0.14);
  room._spark(m.x, m.y - 14, '#ffd166', 10, 85);
  room._ringFx(m.x, m.y - 12, '#f2cf6e', 26, 0.22);
});

// 自爆纸人（纸匠）：纸白爆裂 + 双纸环（贴身即炸）
SkillFx.reg('paper_boom', '自爆纸人', (room, a) => {
  const n = a.n;
  room._spark(n.x, n.y - 10, '#e8d9a0', 16, 95);
  room._ringFx(n.x, n.y - 10, '#e8d9a0', 62, 0.3, '#f4f6fb');
  room.shake = Math.max(room.shake || 0, 3);
});
