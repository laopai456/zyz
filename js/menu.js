// ============================================================
// 菜单界面：主菜单 / 选职业 / 参悟 / 结算（数据路由在 Main）
// 视觉：夜山月色共享背景 + 金匾式面板 + Q版矢量立绘
// ============================================================
const MenuUI = {
  // ---- 共享背景：夜空 / 星 / 月 / 远山 / 雾 / 地面 / 萤火虫 ----
  _bg(ctx) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H, t = performance.now();
    let g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#10142a'); g.addColorStop(0.55, '#1a2142'); g.addColorStop(1, '#2a3160');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 星（惰性生成一次，闪烁）
    if (!this._stars) this._stars = Array.from({ length: 46 }, () =>
      ({ x: Math.random() * W, y: Math.random() * 300, r: Math.random() * 1.2 + 0.4, tw: Math.random() * 6 }));
    ctx.fillStyle = '#dfe6ff';
    for (const s of this._stars) {
      ctx.globalAlpha = 0.3 + 0.45 * Math.abs(Math.sin(t / 900 + s.tw));
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 月亮 + 光晕 + 月面阴影
    g = ctx.createRadialGradient(292, 96, 8, 292, 96, 64);
    g.addColorStop(0, 'rgba(255,240,200,0.5)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(292, 96, 64, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f7ecc8'; ctx.beginPath(); ctx.arc(292, 96, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(215,200,168,0.55)';
    ctx.beginPath(); ctx.arc(285, 89, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(299, 103, 3, 0, Math.PI * 2); ctx.fill();
    // 远山两层
    ctx.fillStyle = '#232a52';
    ctx.beginPath(); ctx.moveTo(0, 400); ctx.lineTo(70, 285); ctx.lineTo(150, 395);
    ctx.lineTo(230, 270); ctx.lineTo(310, 390); ctx.lineTo(360, 330);
    ctx.lineTo(360, 430); ctx.lineTo(0, 430); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2c3566';
    ctx.beginPath(); ctx.moveTo(0, 455); ctx.lineTo(90, 350); ctx.lineTo(190, 452);
    ctx.lineTo(280, 365); ctx.lineTo(360, 440);
    ctx.lineTo(360, 472); ctx.lineTo(0, 472); ctx.closePath(); ctx.fill();
    // 雾带
    ctx.fillStyle = 'rgba(140,160,220,0.08)';
    ctx.fillRect(0, 420, W, 14); ctx.fillRect(0, 448, W, 10);
    // 地面
    g = ctx.createLinearGradient(0, 470, 0, H);
    g.addColorStop(0, '#1c2444'); g.addColorStop(1, '#12162c');
    ctx.fillStyle = g; ctx.fillRect(0, 470, W, H - 470);
    // 萤火虫（时间驱动的漂移光点）
    ctx.fillStyle = '#ffe66d';
    for (let i = 0; i < 6; i++) {
      const fx = 40 + i * 55 + Math.sin(t / 1300 + i * 2.1) * 22;
      const fy = 505 + Math.cos(t / 1700 + i * 1.7) * 26 + i * 6;
      ctx.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin(t / 700 + i));
      ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  },

  // 金匾标题（渐变字 + 柔光）
  _title(ctx, text, y, size = 42) {
    const W = CONFIG.LOGICAL_W;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = `bold ${size}px "Microsoft YaHei", sans-serif`;
    ctx.shadowColor = 'rgba(255,214,90,0.55)'; ctx.shadowBlur = 14;
    const g = ctx.createLinearGradient(0, y - size, 0, y + 4);
    g.addColorStop(0, '#ffe9a8'); g.addColorStop(0.55, '#ffd166'); g.addColorStop(1, '#d9922e');
    ctx.fillStyle = g;
    ctx.fillText(text, W / 2, y);
    ctx.restore();
  },

  // ---- 主菜单 ----
  drawMenu(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, d = Save.data, t = performance.now();
    this._bg(ctx);
    this._title(ctx, 'FX 默 示 录', 112);
    ctx.textAlign = 'center';
    ctx.font = '13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd';
    ctx.fillText('读博修仙 · 快进快出 · 十层定输赢', W / 2, 142);
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a7a4a';
    ctx.fillText('老实修炼，很枯燥吧？', W / 2, 160);
    ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6a5a3a';
    ctx.fillText('不上桌，就是押了自己会输。', W / 2, 176);

    // 三位立绘立于月下山道（轻微起伏呼吸）
    const ids = ['swordsman', 'taoist', 'monk'];
    ids.forEach((id, i) => {
      const x = 76 + i * 104, bob = Math.sin(t / 650 + i * 1.15) * 2.2;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(x, 566, 30, 7, 0, 0, Math.PI * 2); ctx.fill();
      Pixel.drawSprite(ctx, Pixel.sprites[id], x, 564 + bob, 2.55, 0);
    });

    UI.button(ctx, 80, 196, 200, 46, '那么，开读吧！', { id: 'start', color: '#3d6a54', border: '#7fce9e' });
    if (d.dev)                                        // 试炼场是工程开关：连点香火行5次唤出（对生人不露工程味）
      UI.button(ctx, 80, 254, 200, 34, '试炼场（调试）', { id: 'trial', color: '#5a4a2a', border: '#d9b45a', size: 12 });
    Save.rolloverDaily();
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#d9b45a';
    ctx.fillText(`今日香火：${Math.floor(d.daily.amount)} · 挂机累积 · 刷新即清`, W / 2, 322);
    UI.button(ctx, 130, 312, 100, 20, '', { id: 'devzone', invisible: true });   // 连点5次唤出/收起试炼场
    ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
    ctx.textAlign = 'left';
    ctx.fillText('点怪追打 · 长按施技 · 点屏接管挂机', 14, 622);   // 左对齐避开右下音效键
    ctx.textAlign = 'center';
    UI.button(ctx, 250, 592, 100, 36, `音效：${Sfx.enabled ? '开' : '关'}`, { id: 'sfx', size: 11, color: '#2b3050' });
    ctx.textAlign = 'left';
  },

  clickMenu(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    Sfx.play('click');
    if (bid === 'start') Main.scene = 'class';        // 开读 → 选职业 → 押多大 → 命格 → 进本
    else if (bid === 'trial') this.openTrial();
    else if (bid === 'devzone') {                     // 连点5次（3秒内）唤出/收起试炼场
      const now = performance.now();
      if (!this._devTaps || now - this._devTaps.t > 3000) this._devTaps = { n: 0, t: now };
      if (++this._devTaps.n >= 5) { Save.data.dev = !Save.data.dev; this._devTaps = null; }
    }
    else if (bid === 'sfx') {
      Sfx.enabled = !Sfx.enabled;
      Save.data.sfx = Sfx.enabled;
    }
  },

  // ---- 选职业 ----
  drawClass(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W;
    this._bg(ctx);
    this._title(ctx, '择一角色 · 踏入妖境', 62, 21);
    ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#9aa8dd';
    ctx.fillText('点怪追打 · 长按施技 · 挂机代打杂活 · 下注决策必须你亲手点', W / 2, 86);

    const desc = {
      swordsman: ['剑气双线 · 近战稳定', '长按：破风斩直线三刀', '大招：王不留行'],
      taoist: ['符击减速 · 灼烧跳伤', '长按：指尖撒火符AOE', '大招：咏唱灼烧'],
      monk: ['念咒叠盾+AOE回血', '长按：金刚念咒', '大招：同心祈祷'],
    };
    const ids = ['swordsman', 'taoist', 'monk'];
    const accents = { swordsman: '#3fa7c4', taoist: '#e8b23a', monk: '#e8952f' };
    ids.forEach((id, i) => {
      const x = 14 + i * 114, y = 108, w = 102, h = 330;
      const ac = accents[id];
      UI.button(ctx, x, y, w, h, ' ', { id, size: 1, invisible: true });
      UI.panel(ctx, x, y, w, h, { border: ac + '88', corner: ac });
      ctx.textAlign = 'center';
      // 立绘半身像（圆角裁切 + 职业色描边）
      ctx.save();
      rrPath(ctx, x + 9, y + 12, w - 18, 86, 8); ctx.clip();
      const face = Pixel.portraits[id];
      if (face) ctx.drawImage(face, x + 9, y + 12, w - 18, 86);
      ctx.restore();
      rrPath(ctx, x + 9.5, y + 12.5, w - 19, 85, 8);
      ctx.strokeStyle = ac; ctx.lineWidth = 1.2; ctx.stroke();
      // 职业顶饰条
      ctx.fillStyle = ac; ctx.fillRect(x + 9, y + 4, w - 18, 3);
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(CONFIG.CLASSES[id].name, x + w / 2, y + 122);
      ctx.fillStyle = ac + 'aa'; ctx.fillRect(x + w / 2 - 16, y + 128, 32, 2);
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#b9c0dd';
      desc[id].forEach((line, j) => ctx.fillText(line, x + w / 2, y + 154 + j * 20, w - 6));
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = ac;
      ctx.fillText('点此出战', x + w / 2, y + h - 12);
    });
    ctx.textAlign = 'left';
  },

  clickClass(x, y) {
    const bid = UI.hit(x, y);
    if (bid && CONFIG.CLASSES[bid]) this.openDiff(bid);   // 选完职业先押多大：难度四档选完才开局
  },

  // ---- 模式选择（选职业后进；v8 赌狗四档：氪佬/普通/网贷/杠杆） ----
  openDiff(cls) {
    this._diffCls = cls;
    this._adCls = cls;
    Main.scene = 'diff';
  },

  drawDiff(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, cls = this._diffCls || 'swordsman';
    this._bg(ctx);
    this._title(ctx, '押 多 大', 66, 26);
    ctx.textAlign = 'center';
    ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd';
    ctx.fillText(`${CONFIG.CLASSES[cls].name} · 妖物强度与收益随模式变`, W / 2, 92);
    const keys = ['whale', 'normal', 'loan', 'lever'];
    const colors = { whale: '#ffd166', normal: '#7de89a', loan: '#ff9f6b', lever: '#ff6b81' };
    keys.forEach((k, i) => {
      const M = CONFIG.ROGUE.MODES[k];
      const y = 112 + i * 104, ac = colors[k];
      UI.button(ctx, 30, y, 300, 92, ' ', { id: 'mode_' + k, invisible: true });
      UI.panel(ctx, 30, y, 300, 92, { border: ac + 'aa', corner: ac, color1: '#181c32' });
      ctx.fillStyle = ac; ctx.fillRect(39, y + 4, 282, 3);
      ctx.textAlign = 'left';
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = ac;
      ctx.fillText(M.name, 46, y + 32);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText(M.tag, 110, y + 32);
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
      let line = '', ln = 0;
      for (const ch of M.desc) {
        line += ch;
        if (line.length >= 17) { ctx.fillText(line, 46, y + 56 + ln * 18); line = ''; ln++; }
      }
      if (line) ctx.fillText(line, 46, y + 56 + ln * 18);
      ctx.textAlign = 'center';
      // 普通行附广告入口：看广告领新手礼包（假广告位，先玩梗）
      if (k === 'normal')
        UI.button(ctx, 212, y + 50, 104, 30, '看广告领礼包', { id: 'mode_ad', size: 10, color: '#5a4326', border: '#d9b45a' });
      ctx.textAlign = 'left';
    });
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
    ctx.textAlign = 'center';
    ctx.fillText('氪佬死不了 · 杠杆一步踏空全没 · 网贷的利息是血', W / 2, 560);
    ctx.textAlign = 'left';
  },

  clickDiff(x, y) {
    const bid = UI.hit(x, y);
    if (!bid || !bid.startsWith('mode_')) return;
    Sfx.play('click');
    if (bid === 'mode_ad') { Main.scene = 'ad'; return; }   // 假广告屏：看完领礼包开局
    const k = bid.slice(5);
    if (CONFIG.ROGUE.MODES[k]) Main.launchRun(this._diffCls, 'fanjian', k);
  },

  // ---- 假广告屏（后续可换真广告SDK）：看完发新手礼包开局 ----
  AD_MEMES: [
    { t: '升舱的钱我来出', b: '兄弟，把你的手机给我——这是你的备用金，随用随取，别被没有礼貌的人笑话。' },
    { t: '财商课 · 梭哈是一种智慧', b: '常识硬伤越猎奇，学员进群越快。今晚八点，首席分析师为你拆解妖市K线。' },
    { t: '上岸吧 · 心意钱', b: '留卡号，心意钱，打多打少是个缘。输光了？老哥们在的。' },
    { t: '解石直播 · 一刀穷一刀富', b: '老实修炼，很枯燥吧？切开这块，今晚喜提帝王绿——最后三单！' },
  ],
  drawAd(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W;
    ctx.fillStyle = '#0b0d16'; ctx.fillRect(0, 0, W, CONFIG.LOGICAL_H);
    if (!this._adCard) {
      this._adCard = U.pick(this.AD_MEMES);
      this._adUntil = performance.now() + 3000;
      this._adFrom = performance.now();
    }
    const w = 320, h = 380, x = (W - w) / 2, y = 110;
    UI.panel(ctx, x, y, w, h, { border: '#d9b45aaa', corner: '#d9b45a', color1: '#241f14' });
    ctx.textAlign = 'center';
    ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a7f72';
    ctx.fillText('广告 · 善意引导', W / 2, y + 24);
    ctx.font = 'bold 22px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
    ctx.fillText(this._adCard.t, W / 2, y + 80);
    ctx.font = '13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
    let line = '', ln = 0;
    for (const ch of this._adCard.b) {
      line += ch;
      if (line.length >= 15) { ctx.fillText(line, W / 2, y + 130 + ln * 22); line = ''; ln++; }
    }
    if (line) ctx.fillText(line, W / 2, y + 130 + ln * 22);
    ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#7de89a';
    ctx.fillText('看完领取：新手礼包 + 妖物0.8倍', W / 2, y + h - 96);
    const left = Math.max(0, Math.ceil((this._adUntil - performance.now()) / 1000));
    UI.button(ctx, x + 70, y + h - 66, w - 140, 40, `跳过广告（${left}s）`, { id: 'ad_skip', size: 13, color: '#2b3050' });
    if (performance.now() >= this._adUntil) this._adDone();     // 倒计时走完自动领取
    ctx.textAlign = 'left';
  },
  clickAd(x, y) {
    const bid = UI.hit(x, y);
    if (bid === 'ad_skip') this._adDone();
  },
  _adDone() {
    this._adCard = null;
    Main.launchRun(this._adCls, 'fanjian', 'normal', true);
  },

  // ---- 试炼场（调试）：直跳层数+预选转职，测流派效果；试炼局不落盘 ----
  openTrial() {
    this._trial = this._trial || { diff: 'fanjian', cls: 'swordsman', layer: 10, b1: null, b2: null, idle: true };
    Main.scene = 'trial';
  },

  drawTrial(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, T = this._trial;
    this._bg(ctx);
    this._title(ctx, '试 炼 场', 60, 24);
    ctx.textAlign = 'center';
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a94c4';
    ctx.fillText('调试入口 · 直跳任意层 · 预选转职 · 功德与最高层不落盘', W / 2, 88);
    // 难度
    ['fanjian', 'xiuluo', 'diyuy'].forEach((k, i) => {
      const on = T.diff === k;
      UI.button(ctx, 24 + i * 100, 118, 100, 30, CONFIG.DIFFS[k].name,
        { id: 'td_' + k, size: 12, color: on ? '#2a4a3a' : '#22273f', border: on ? CONFIG.DIFFS[k].color : '#3a4166' });
    });
    // 职业
    ['swordsman', 'taoist', 'monk'].forEach((k, i) => {
      const on = T.cls === k;
      UI.button(ctx, 24 + i * 100, 158, 100, 30, CONFIG.CLASSES[k].name,
        { id: 'tc_' + k, size: 12, color: on ? '#274060' : '#22273f', border: on ? '#6ab4f0' : '#3a4166' });
    });
    // 层数步进 + 快捷层
    [['tl_m10', '-10'], ['tl_m5', '-5'], ['tl_m1', '-1'], ['tl_p1', '+1'], ['tl_p5', '+5'], ['tl_p10', '+10']].forEach(([id, label], i) => {
      const x = i < 3 ? 24 + i * 46 : 208 + (i - 3) * 46;
      UI.button(ctx, x, 198, 44, 30, label, { id, size: 11, color: '#22273f', border: '#3a4166' });
    });
    UI.button(ctx, 162, 198, 44, 30, String(T.layer), { id: 'tl_show', enabled: false, size: 12, color: '#1a2a1e', border: '#7fce9e' });
    [1, 5, 10, 15, 20, 25, 30].forEach((n, i) => {
      UI.button(ctx, 24 + i * 48, 238, 44, 26, String(n), { id: 'tq_' + n, size: 11, color: '#1d2338', border: '#3a4166' });
    });
    // 一转
    [['none', '无转', '#565b74'], ['fu', '符修', '#ffd166'], ['gui', '鬼仙', '#9be8d8']].forEach(([k, label, c], i) => {
      const on = (T.b1 || 'none') === k;
      UI.button(ctx, 24 + i * 100, 276, 100, 30, label,
        { id: 'tb1_' + k, size: 12, color: on ? '#2a4a3a' : '#22273f', border: on ? c : '#3a4166' });
    });
    // 二转（随一转联动）
    if (T.b1) {
      const opts = [['none', '无转']].concat(CONFIG.BRANCH.SCHOOLS[T.b1].map(s => [s.id, s.name, s.color]));
      opts.forEach(([k, label, c], i) => {
        const on = (T.b2 || 'none') === k;
        UI.button(ctx, 24 + i * 82, 316, 78, 30, label,
          { id: 'tb2_' + k, size: 10, color: on ? '#2a4a3a' : '#22273f', border: on ? (c || '#6ab4f0') : '#3a4166' });
      });
    } else {
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText('二转流派：先选一转', W / 2, 336);
    }
    // 挂机 + 开战 + 返回
    UI.button(ctx, 24, 358, 110, 30, `挂机：${T.idle ? '开' : '关'}`,
      { id: 'tidle', size: 12, color: T.idle ? '#1f6f43' : '#22273f', border: '#7fce9e' });
    UI.button(ctx, 80, 404, 200, 48, '开 战', { id: 'tgo', color: '#3d6a54', border: '#7fce9e', size: 16 });
    UI.button(ctx, 130, 466, 100, 34, '返回', { id: 'tback', color: '#2b3050', border: '#3a4166' });
    ctx.textAlign = 'left';
  },

  clickTrial(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    Sfx.play('click');
    const T = this._trial;
    const top = () => CONFIG.DIFFS[T.diff].layers;
    if (bid.startsWith('td_') && CONFIG.DIFFS[bid.slice(3)]) { T.diff = bid.slice(3); T.layer = Math.min(T.layer, top()); }
    else if (bid.startsWith('tc_') && CONFIG.CLASSES[bid.slice(3)]) T.cls = bid.slice(3);
    else if (bid === 'tl_m10') T.layer = Math.max(1, T.layer - 10);
    else if (bid === 'tl_m5') T.layer = Math.max(1, T.layer - 5);
    else if (bid === 'tl_m1') T.layer = Math.max(1, T.layer - 1);
    else if (bid === 'tl_p1') T.layer = Math.min(top(), T.layer + 1);
    else if (bid === 'tl_p5') T.layer = Math.min(top(), T.layer + 5);
    else if (bid === 'tl_p10') T.layer = Math.min(top(), T.layer + 10);
    else if (bid.startsWith('tq_') && +bid.slice(3) <= top()) T.layer = +bid.slice(3);
    else if (bid.startsWith('tb1_')) { T.b1 = bid.slice(4) === 'none' ? null : bid.slice(4); T.b2 = null; }
    else if (bid.startsWith('tb2_')) T.b2 = bid.slice(4) === 'none' ? null : bid.slice(4);
    else if (bid === 'tidle') T.idle = !T.idle;
    else if (bid === 'tback') Main.scene = 'menu';
    else if (bid === 'tgo') { Sfx.play('event'); Main.launchTrial(T); }
  },

  // ---- 开局命格三选一（重开模拟器的赌博感入口；开局无重抽，防刷命格） ----
  openDraft() {
    this._draft = { picks: Origins.draw3(Rogue.run) };
  },

  drawDraft(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, D = this._draft;
    this._bg(ctx);
    this._title(ctx, '命 格 天 定', 66, 26);
    ctx.textAlign = 'center';
    ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd';
    ctx.fillText(`${CONFIG.CLASSES[Rogue.run.cls].name} · 十局九输？我即是那十分之一`, W / 2, 92);
    D.picks.forEach((o, i) => {
      const x = 24 + i * 106, y = 118, w = 100, h = 250;
      const tc = Origins.TIER_COLOR[o.tier];
      UI.button(ctx, x, y, w, h, ' ', { id: 'origin' + i, invisible: true });
      UI.panel(ctx, x, y, w, h, { border: tc + 'aa', corner: tc, color1: '#181c32' });
      ctx.fillStyle = tc; ctx.fillRect(x + 9, y + 4, w - 18, 3);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = tc;
      ctx.fillText(Origins.TIERS[o.tier], x + w / 2, y + 24);
      ctx.font = 'bold 19px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(o.name, x + w / 2, y + 58);
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
      let line = '', ln = 0;
      for (const ch of o.desc) {
        line += ch;
        if (line.length >= 7) { ctx.fillText(line, x + w / 2, y + 94 + ln * 18); line = ''; ln++; }
      }
      if (line) ctx.fillText(line, x + w / 2, y + 94 + ln * 18);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText('轻触选定', x + w / 2, y + h - 12);
    });
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
    ctx.fillText('开局无重抽 · 过程中可重玩一次（香火100）', W / 2, 400);
    if ((Save.data._lossStreak || 0) >= 2) {          // 连败垂怜：天命照拂亮出来，别让保底白给
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
      ctx.fillText((Save.data._lossStreak || 0) >= 3
        ? '足球反向买，别墅靠大海——这次庄家让你先赢（保底灵命）'
        : '心意钱已到账 · 打多打少是个缘（三选一保底灵命）', W / 2, 384);
    }
    ctx.textAlign = 'left';
  },

  clickDraft(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    Sfx.play('click');
    const D = this._draft;
    if (bid && bid.startsWith('origin') && D) {
      const o = D.picks[+bid.slice(6)];
      if (!o) return;
      Sfx.play('event');
      Origins.choose(Rogue.run, o.id);
      if (o.tier === 0) Rogue.run._taunt = '格局小了（凡命开局）';   // 选白命：毒奶一句
      Main.startRoom('combat');               // 每层第一房固定战斗房
    }
  },

  // ---- 斩妖录：见过即录，死亦留痕（妖王立绘走素材三层链，缺图兜底矢量） ----
  drawCodex(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, d = Save.data;
    this._bg(ctx);
    this._title(ctx, '斩 妖 录', 60, 26);
    ctx.textAlign = 'center';
    ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd';
    ctx.fillText(`已录 ${d.codex.length} / ${Codex.DATA.length} —— 妖王见即录（小妖不入册）`, W / 2, 86);
    const perPage = 8;
    const page = this._codexPage || 0;
    Codex.DATA.slice(page * perPage, page * perPage + perPage).forEach((e, i) => {
      const x = 16 + (i % 2) * 168, y = 104 + Math.floor(i / 2) * 92, w = 160, h = 80;
      const un = Codex.has(e.id);
      UI.panel(ctx, x, y, w, h, {
        border: un ? '#7a6a3a' : '#3a3f58',
        corner: un ? '#c8a2ff' : '#555a70',
        color1: un ? '#181c32' : '#10122a',
      });
      if (un) {
        if (e.kind === 'boss') {
          const spr = Pixel.sprites[e.lihui] || Pixel.sprites.elite;
          Pixel.drawSprite(ctx, spr, x + w - 30, y + h - 8, 1.4);
        }
        const kc = { boss: '#ffd166', special: '#2ecc71' }[e.kind];
        ctx.textAlign = 'left';
        ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = kc;
        ctx.fillText(e.name, x + 12, y + 24);
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa0b5';
        const fl = e.flavor.length > 24 ? e.flavor.slice(0, 24) + '…' : e.flavor;
        ctx.fillText(fl.slice(0, 12), x + 12, y + 46, w - 24);
        ctx.fillText(fl.slice(12), x + 12, y + 62, w - 24);
        ctx.textAlign = 'center';
      } else {
        ctx.font = 'bold 20px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#3e4360';
        ctx.fillText('？？？', x + w / 2, y + 34);
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#555a70';
        ctx.fillText(e.hint, x + w / 2, y + 58, w - 16);
      }
    });
    const pages = Math.ceil(Codex.DATA.length / perPage);
    if (pages > 1) {
      UI.button(ctx, 56, 518, 76, 34, '‹ 上一页', { id: 'cdxPrev', enabled: page > 0, size: 12 });
      UI.button(ctx, 228, 518, 76, 34, '下一页 ›', { id: 'cdxNext', enabled: page < pages - 1, size: 12 });
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText(`${page + 1} / ${pages}`, W / 2, 540);
    }
    UI.button(ctx, 120, 566, 120, 38, '返回', { id: 'back', color: '#4a4480' });
    ctx.textAlign = 'left';
  },

  clickCodex(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    Sfx.play('click');
    if (bid === 'back') { Main.scene = 'menu'; return; }
    const pages = Math.ceil(Codex.DATA.length / 8);
    if (bid === 'cdxPrev') this._codexPage = Math.max(0, (this._codexPage || 0) - 1);
    else if (bid === 'cdxNext') this._codexPage = Math.min(pages - 1, (this._codexPage || 0) + 1);
  },

  // ---- 参悟 ----
  drawEnlighten(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, d = Save.data;
    this._bg(ctx);
    this._title(ctx, '参 悟', 54, 24);
    ctx.textAlign = 'center';
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd';
    ctx.fillText(`功德 ${d.merit} —— 解锁即入池：命格走开局三选一 · 天赋走局中心法抽取`, W / 2, 78);
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a7a4a';
    ctx.fillText('读博了 · 你永远赚不到认知以外的钱，所以要参悟', W / 2, 94);

    // 天赋与命格合并参悟（共用功德；命格卡带档位色角标）
    const unlockables = [
      ...Talents.DATA.filter(t => t.unlock > 0),
      ...Origins.DATA.filter(o => o.unlock > 0),
    ];
    unlockables.forEach((t, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      // 紧凑双列：15 张卡（8行）也必须全部落在返回键之上（原 76 行距挤出屏幕）
      const x = 16 + col * 168, y = 82 + row * 58, w = 160, h = 52;
      const isOrigin = !!t.tier;
      const owned = isOrigin ? d.unlockedOrigins.includes(t.id) : d.unlockedTalents.includes(t.id);
      const afford = d.merit >= t.unlock;
      UI.button(ctx, x, y, w, h, ' ', { id: 'unl' + t.id, invisible: true });   // 全卡可点：没买的点一下也给出反馈（原来禁用态点了没反应像卡死了）
      UI.panel(ctx, x, y, w, h, {
        border: owned ? '#3a8a5a88' : afford ? '#7a6a3a' : '#3a3f58',
        corner: owned ? '#66cc88' : afford ? (isOrigin ? Origins.TIER_COLOR[t.tier] : '#d9b45a') : '#555a70',
        color1: '#181c32',
      });
      ctx.textAlign = 'left';
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = owned ? '#2ecc71' : afford ? '#fff' : '#555a70';
      ctx.fillText(t.cls ? `${Talents.CLS_TAG[t.cls]}·${t.name}` : t.name, x + 12, y + 15);
      if (t.cls && isOrigin) {                           // 职业限定+档位双角标合并一行（原两标同 y 叠画）
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = Origins.TIER_COLOR[t.tier];
        ctx.fillText(Origins.TIERS[t.tier] + '·' + CONFIG.CLASSES[t.cls].name + '限定', x + w - 12, y + 15, 96);
      } else if (t.cls) {                                // 本命线：职业角标
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a94c8';
        ctx.fillText(CONFIG.CLASSES[t.cls].name + '限定', x + w - 12, y + 15, 70);
      } else if (isOrigin) {
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = Origins.TIER_COLOR[t.tier];
        ctx.fillText(Origins.TIERS[t.tier] + '命格', x + w - 60, y + 15, 50);
      }
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa0b5';
      ctx.fillText(t.desc, x + 12, y + 29, w - 24);
      ctx.font = '10px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = owned ? '#2ecc71' : '#ffd166';
      ctx.fillText(owned ? '已参悟' : `${t.unlock} 功德`, x + 12, y + 44);
      ctx.textAlign = 'center';
    });

    UI.button(ctx, 120, 552, 120, 40, '返回', { id: 'back', color: '#4a4480' });
    if (this._toastUntil && performance.now() < this._toastUntil) {   // 参悟反馈条：买了/没买上都有一句话
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
      ctx.fillText(this._toastText || '', W / 2, 544);
    }
    ctx.textAlign = 'left';
  },

  clickEnlighten(x, y) {
    const bid = UI.hit(x, y);
    if (bid === 'back') { Main.scene = 'menu'; return; }
    if (bid && bid.startsWith('unl')) {
      const rid = bid.slice(3);
      const d = Save.data;
      const t = Talents.byId(+rid);
      const o = t ? null : Origins.byId(rid);
      const item = t || o;
      if (!item) return;
      const owned = t ? d.unlockedTalents.includes(t.id) : d.unlockedOrigins.includes(o.id);
      if (owned) { this._toast('已在池中 · 下局随机出现'); return; }
      if (d.merit < item.unlock) { this._toast(`功德不足：还差 ${item.unlock - d.merit}（攒够即入池）`); return; }
      d.merit -= item.unlock;
      if (t) d.unlockedTalents.push(t.id); else d.unlockedOrigins.push(o.id);
      Save.flush();
      this._toast(`${item.name} 已入池 · ${t ? '局中心法随机出现' : '开局三选一随机出现'}（认知以内，稳了）`);   // 回答「我攒的东西什么时候生效」
    }
  },

  _toast(text) {                                      // 参悟屏反馈条（2.5秒）
    this._toastText = text;
    this._toastUntil = performance.now() + 2500;
  },

  // ---- 结算（v8：帽式明账 + 赌狗梗行） ----
  drawSettle(ctx) {
    UI.begin();
    const S = Main.settle, W = CONFIG.LOGICAL_W;
    ctx.fillStyle = 'rgba(6,8,16,0.82)'; ctx.fillRect(0, 0, W, CONFIG.LOGICAL_H);
    const w = 300, h = 380, x = (W - w) / 2, y = 120;
    UI.panel(ctx, x, y, w, h, { border: S.win ? '#4a9a6a' : S.cashout ? '#9a8a4a' : '#9a4a5a', corner: S.win ? '#66cc88' : S.cashout ? '#e8d9a0' : '#ff8a9a' });
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
    ctx.save();
    ctx.shadowColor = S.win ? 'rgba(46,204,113,0.5)' : S.cashout ? 'rgba(232,217,160,0.4)' : 'rgba(255,107,129,0.5)'; ctx.shadowBlur = 12;
    ctx.fillStyle = S.win ? '#2ecc71' : S.cashout ? '#e8d9a0' : '#ff6b81';
    ctx.fillText(S.win ? '斩 妖 成 功' : S.cashout ? '见 好 就 收' : '力 尽 身 陨', W / 2, y + 46);
    ctx.restore();
    // 梗行：赌狗黑话只管调味，账目在下面面向老实人
    const st = S.settle || {};
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    const streak = Save.data._lossStreak || 0;
    if (S.retry) { ctx.fillStyle = '#7de89a'; ctx.fillText('新手保护期 · 庄家放水首死不收', W / 2, y + 72); }
    else if (S.cashout) { ctx.fillStyle = '#e8d9a0'; ctx.fillText('老实修炼，很枯燥吧？', W / 2, y + 72); }
    else if (!S.win) {
      ctx.fillStyle = '#ff8a9a';
      const dline = Rogue.run && Rogue.run.mode === 'loan' ? '事到如今，最对不起的就是家人'
        : Rogue.run && Rogue.run.mode === 'lever' ? '多空双杀——怎么选都输'
        : streak >= 2 ? '天台排队 · 请按顺序，不要插队' : '天台已满，请排队';
      ctx.fillText(dline, W / 2, y + 72);
    } else { ctx.fillStyle = '#ffe66d'; ctx.fillText('十局九输？你就是那十分之一', W / 2, y + 72); }
    ctx.font = '13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
    const lines = [];
    if (S.retry) lines.push('本局功德 +0（重打此房后照常结算）');
    else if (st.paid != null) {
      if (S.win) lines.push(`头奖+150 · 收山奖+${st.base} · 净剩+${st.keep} → 共 ${st.paid}`);
      else if (S.cashout) lines.push(`收山奖+${st.base} · 净剩带走+${st.keep} → 共 ${st.paid}`);
      else lines.push(`应收 ${st.base + st.keep} · 力尽折半 → 入账 ${st.paid}`);
    } else lines.push(`本局功德 +${S.merit != null ? S.merit : 0}（已入账）`);
    lines.push(`倒在了第 ${S.layer} 层 · Lv.${S.lv} · 斩妖 ${S.kills}`);
    if (!S.win && !S.retry && st.paid != null) {
      if (st.paid <= 10) lines.push('这是一个从零到负数的故事');            // 拟股喵喵开场白：负债人生
      else if (st.paid < 80) lines.push('本局战绩：关灯吃面');
      if (S.layer <= 3) lines.push('谁家孩子天天哭，哪个上桌天天输');
      else if (S.layer <= 5) lines.push('不是妖物害了你，是这乱世害了你啊');
      else if (S.layer <= 6) lines.push('事到如今，最对不起的就是家人……');
      if (Rogue.run && Rogue.run._layerBet) lines.push('问你赢了输了——你说悟了');
    }
    if (S.cashout && S.layer < 5) lines.push('庄家嘀咕：格局小了');
    if (S.win) lines.push('伟大，无需多言');
    lines.push('本局心法：');
    lines.forEach((t, i) => ctx.fillText(t, W / 2, y + 96 + i * 22));
    if (S.talents.length) {
      ctx.font = '12px "Microsoft YaHei", sans-serif';
      S.talents.slice(0, 5).forEach((e, i) => {
        ctx.fillStyle = '#a8b3d8';
        ctx.fillText(`${e.t.name} ×${e.n}`, W / 2 - 60, y + 200 + i * 19);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#6f7590';
        ctx.fillText(e.t.desc, x + 120, y + 200 + i * 19);
        ctx.textAlign = 'center';
      });
    } else {
      ctx.fillStyle = '#6f7590'; ctx.fillText('（无）', W / 2, y + 200);
    }
    // 功法 / 剩余道具
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    if (S.gongfa && S.gongfa.length) {
      ctx.fillStyle = '#c8a2ff';
      ctx.fillText('功法：' + S.gongfa.join('、'), W / 2, y + 296, w - 20);
    }
    if (S.items && S.items.length) {
      ctx.fillStyle = '#ffd166';
      ctx.fillText('行囊余：' + S.items.join('、'), W / 2, y + 310, w - 20);
    }
    if (S.newCodex && S.newCodex.length) {            // 死亡即进展：本局新录图鉴
      ctx.fillStyle = '#c8a2ff';
      const more = S.newCodex.length > 3 ? ` 等${S.newCodex.length}条` : '';
      ctx.fillText('图鉴新录：' + S.newCodex.slice(0, 3).map(e => e.name).join('、') + more, W / 2, y + 324, w - 20);
    }
    if (S.retry) {
      UI.button(ctx, x + 24, y + h - 46, 124, 36, '重打此房', { id: 'retryRoom', color: '#1f6f43', border: '#7fce9e' });
      UI.button(ctx, x + 156, y + h - 46, 124, 36, '返回山门', { id: 'toMenu', color: '#4a4480' });
    } else {
      UI.button(ctx, x + 80, y + h - 46, w - 160, 36, '返回山门', { id: 'toMenu', color: '#4a4480' });
    }
    ctx.textAlign = 'left';
  },

  clickSettle(x, y) {
    const bid = UI.hit(x, y);
    if (bid === 'retryRoom') Main.retryRoom();
    else if (bid === 'toMenu') {
      if (Main.settle && Main.settle.retry) Main.abandonRun();   // 首败未结算：返回前照常入账+清续玩档
      else Main.scene = 'menu';
    }
  },
};
