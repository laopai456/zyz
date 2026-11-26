// ============================================================
// 菜单界面：主菜单 / 选职业 / 参悟 / 结算（数据路由在 Main）
// 视觉：夜山月色共享背景 + 金匾式面板 + Q版矢量立绘
// ============================================================
const MenuUI = {
  // ---- 启动页设计令牌（Figma 规格 1080×1920 ÷3 = 逻辑 360×640；色板/字体一处改全局生效） ----
  PAL: {
    night: '#141A33', gold: '#FFD056', goldStroke: '#B88A28', cinnabar: '#9F2822',
    ivory: '#E8E2D2', tip: '#9298AF', moon: '#FFF3C2',
    mtFar: '#202B4D', mtMid: '#2A385F', mtNear: '#1A2342',
    SERIF: '"Noto Serif SC","Source Han Serif SC","STZhongsong","KaiTi","SimSun",serif',
  },

  // 符箓异形路径：上缘两角内收（符纸裁边），下缘圆角
  _fuPath(ctx, x, y, w, h) {
    const cut = 4, r = 8;
    ctx.beginPath();
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + cut + 2);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + cut + 2);
    ctx.closePath();
  },

  // 弹性缓出（角色落位用）
  _elastic(p) {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    return Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * (2 * Math.PI / 3)) + 1;
  },

  // K线行情山：一整排真·蜡烛图剪影——实体高度就是涨跌幅度，收盘价连线即山脊
  // 大阳拉升 / 阴线回落 / 横盘十字 / 12% 概率断崖腰斩；几何惰性生成一次，整局不闪
  _kSky(ctx, baseY, hMin, hMax, col, cw, gap) {
    if (!this._klines) {
      const arr = [];
      const band = hMax - hMin;
      let price = hMin + Math.random() * band * 0.35;      // 开局低位
      let x = -6, i = 0, upRun = 0;
      const cliffAt = 4 + Math.floor(Math.random() * 5);   // 第5~9根必有一处断崖（跌是结构，不靠撞运气）
      while (x < 368) {
        const roll = Math.random();
        let delta;
        if (i === cliffAt) delta = -(price - hMin * 0.5) * (0.5 + Math.random() * 0.2);          // 断崖腰斩，必有
        else if (upRun >= 2 && roll < 0.75) { delta = -band * (0.12 + Math.random() * 0.18); upRun = 0; }   // 连阳两根必回调
        else if (roll < 0.5) { delta = band * (0.08 + Math.random() * 0.26); upRun++; }          // 大阳拉升
        else if (roll < 0.88) { delta = -band * (0.08 + Math.random() * 0.18); upRun = 0; }      // 阴线回落
        else delta = (Math.random() - 0.5) * band * 0.05;                                        // 横盘十字星
        const open = price;
        const close = Math.max(hMin, Math.min(hMax, open + delta));
        price = close;
        const hi = Math.max(open, close), lo = Math.min(open, close);
        const w = cw + Math.round(Math.random() * 5 - 2);
        arr.push({
          x, w,
          bodyTop: baseY - hi,
          bodyH: Math.max(4, hi - lo),
          closeY: baseY - close,                             // 收盘价：趋势线过这点
          wickHi: baseY - hi - Math.random() * 16 - 3,       // 上影：冲高回落
          wickLo: baseY - lo + Math.random() * 12 + 2,       // 下影：杀破低点
        });
        x += w + gap;
        i++;
      }
      this._klines = arr;
    }
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.6;
    for (const c of this._klines) {
      ctx.beginPath();
      ctx.moveTo(c.x + c.w / 2, c.wickHi); ctx.lineTo(c.x + c.w / 2, c.wickLo);
      ctx.stroke();
      ctx.fillRect(c.x, c.bodyTop, c.w, c.bodyH);
    }
    ctx.save();                                              // 收盘价趋势线：走势涨跌一眼可读
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    ctx.beginPath();
    this._klines.forEach((c, i) => i ? ctx.lineTo(c.x + c.w / 2, c.closeY) : ctx.moveTo(c.x + c.w / 2, c.closeY));
    ctx.stroke();
    ctx.restore();
  },

  // ---- 共享背景：夜空 / 星 / 月 / 三层远山 / 雾 / 地面 / 萤火虫 ----
  _bg(ctx) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H, t = performance.now(), P = this.PAL;
    ctx.fillStyle = P.night; ctx.fillRect(0, 0, W, H);
    // 星（惰性生成一次，低频闪烁不抢主体）
    if (!this._stars) this._stars = Array.from({ length: 46 }, () =>
      ({ x: Math.random() * W, y: Math.random() * 300, r: Math.random() * 1.2 + 0.4, tw: Math.random() * 6 }));
    ctx.fillStyle = '#dfe6ff';
    for (const s of this._stars) {
      ctx.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin(t / 1300 + s.tw));
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 月亮（#FFF3C2 · 70% · 柔光浮现）+ 云雾蒙版遮住下缘（与标题轻微穿插，不挡字）
    const mk = (this._lastScene === 'menu' && this._menuT0)
      ? U.clamp(((t - this._menuT0) / 1000 - 0.15) / 0.45, 0, 1) : 1;
    ctx.save();
    const mx = 308, my = 52;
    const mg = ctx.createRadialGradient(mx, my, 6, mx, my, 42);
    mg.addColorStop(0, 'rgba(255,243,194,0.5)'); mg.addColorStop(1, 'rgba(255,243,194,0)');
    ctx.globalAlpha = mk;
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, 42, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = mk * 0.7;
    ctx.fillStyle = P.moon; ctx.beginPath(); ctx.arc(mx, my, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(215,200,168,0.55)';
    ctx.beginPath(); ctx.arc(mx - 8, my - 7, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 7, my + 8, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = mk * 0.45;                       // 云雾横带：只擦月亮自己的下缘
    ctx.fillStyle = P.night;
    ctx.fillRect(mx - 28, my + 16, 60, 5); ctx.fillRect(mx - 20, my + 24, 46, 4);
    ctx.restore();
    // K线行情山：一条真·走势图，有涨有跌有断崖（赌徒眼里的远山）
    this._kSky(ctx, 470, 45, 265, P.mtMid, 22, 5);
    // 云雾蒙版（半透明横带压在山脚）
    ctx.fillStyle = 'rgba(160,180,230,0.07)';
    ctx.fillRect(0, 430, W, 12); ctx.fillRect(0, 452, W, 9);
    // 地面
    const g = ctx.createLinearGradient(0, 470, 0, H);
    g.addColorStop(0, '#1B2340'); g.addColorStop(1, '#10142a');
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

  // ---- 启动页（Figma 规格：背景淡入→月亮柔光→标题金光0.6s→按钮淡入脉动→角色弹性落位） ----
  drawMenu(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H, d = Save.data, t = performance.now(), P = this.PAL;
    if (this._lastScene !== 'menu') this._menuT0 = t;   // 载入序列从进屏那刻起播
    this._lastScene = 'menu';
    const et = (t - (this._menuT0 || t)) / 1000;
    const fin = (a, b) => U.clamp((et - a) / (b - a), 0, 1);
    const ls = v => { if ('letterSpacing' in ctx) ctx.letterSpacing = v; };
    this._bg(ctx);

    // 1_Title 标题组：金光渐显 0.6s（内阴影沉一层 + 外描 + 柔光）
    const tk = fin(0.3, 0.9);
    if (tk > 0) {
      ctx.save();
      ctx.globalAlpha = tk;
      ctx.textAlign = 'center';
      ctx.font = `bold 32px ${P.SERIF}`; ls('4px');
      ctx.shadowColor = 'rgba(255,208,86,0.35)'; ctx.shadowBlur = 3;
      ctx.fillStyle = '#7B5810'; ctx.fillText('FX 默 示 录', W / 2, 101);
      ctx.fillStyle = P.gold; ctx.fillText('FX 默 示 录', W / 2, 100);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = P.goldStroke; ctx.lineWidth = 0.8;
      ctx.strokeText('FX 默 示 录', W / 2, 100);
      ls('1px');
      ctx.font = `13px ${P.SERIF}`; ctx.fillStyle = P.ivory;
      ctx.fillText('读博修仙・快进快出・十层定输赢', W / 2, 126);
      ls('0px');
      ctx.restore();
    }

    // 2_PrimaryBtn 符箓主按钮：朱砂底 + 金描边 + 云符暗纹12% + 呼吸微光（悬浮放大/按下缩0.97）
    const bk = fin(0.5, 1.0);
    if (bk > 0) {
      ctx.save();
      ctx.globalAlpha = bk;
      const bx = 84, by = 146, bw = 192, bh = 38;
      const hov = this._mx != null && this._mx >= bx && this._mx <= bx + bw && this._my >= by && this._my <= by + bh;
      const press = this._press === 'start';
      const pulse = 0.5 + 0.5 * Math.sin(t / 1100);
      ctx.shadowColor = `rgba(255,208,86,${(press ? 0.14 : hov ? 0.38 : 0.22) + 0.18 * pulse * (press ? 0.5 : 1)})`;
      ctx.shadowBlur = press ? 2 + 2 * pulse : hov ? 8 + 4 * pulse : 4 + 3 * pulse;
      const s = press ? 0.97 : 1;                      // 点击态轻微缩小
      ctx.translate(bx + bw / 2, by + bh / 2); ctx.scale(s, s); ctx.translate(-(bx + bw / 2), -(by + bh / 2));
      this._fuPath(ctx, bx, by, bw, bh);
      const bg = ctx.createLinearGradient(0, by, 0, by + bh);
      bg.addColorStop(0, shade(P.cinnabar, 16)); bg.addColorStop(0.5, P.cinnabar); bg.addColorStop(1, shade(P.cinnabar, -14));
      ctx.fillStyle = bg; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.save();                                      // 内部云符暗纹（透明度12%）
      this._fuPath(ctx, bx, by, bw, bh); ctx.clip();
      ctx.strokeStyle = 'rgba(255,208,86,0.12)'; ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(bx + 34 + i * 60, by + bh / 2, 10 + i * 4, Math.PI * 0.15, Math.PI * 1.45);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(bx + 12, by + bh - 8);
      ctx.bezierCurveTo(bx + 70, by + 6, bx + 120, by + bh - 4, bx + bw - 12, by + 8);
      ctx.stroke();
      ctx.restore();
      this._fuPath(ctx, bx, by, bw, bh);
      ctx.strokeStyle = P.goldStroke; ctx.lineWidth = 1.3; ctx.stroke();
      UI.button(ctx, bx, by, bw, bh, ' ', { id: 'start', invisible: true });
      ctx.font = `bold 14px ${P.SERIF}`; ls('2px');
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFF8E8';
      ctx.fillText('那么，开读吧！', bx + bw / 2, by + bh / 2 + 1);
      ls('0px');
      ctx.textBaseline = 'alphabetic';
      ctx.restore();
    }

    // 3_Resource 香火条已下架（开屏更素净）；连点标题5次唤试炼场的工程彩蛋保留
    // 「继续上局」已退役（2026-11-25 用户定：没有从原进度继续玩的说法，每把都是新的；跨局只认收手宝物）
    UI.button(ctx, 84, 60, 192, 48, '', { id: 'devzone', invisible: true });
    if (d.dev)
      UI.button(ctx, 80, 200, 200, 30, '试炼场（调试）', { id: 'trial', color: '#5a4a2a', border: '#d9b45a', size: 12 });

    // 4_Character 角色组：背身柔金圆晕（从深蓝底里托出来）+ 脚下金晕 + 弹性落位 + 2.2s 呼吸浮动
    const ck = fin(0.6, 1.45);
    if (ck > 0) {
      const landY = 568, bob = Math.sin(t / 2200 * Math.PI * 2) * 2;
      const footY = landY - 140 * (1 - this._elastic(ck));
      const hg = ctx.createRadialGradient(180, landY - 55, 8, 180, landY - 55, 62);
      hg.addColorStop(0, 'rgba(255,208,86,0.13)'); hg.addColorStop(0.55, 'rgba(255,208,86,0.07)'); hg.addColorStop(1, 'rgba(255,208,86,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(180, landY - 55, 62, 0, Math.PI * 2); ctx.fill();
      const rg = ctx.createRadialGradient(180, landY - 8, 4, 180, landY - 8, 70);
      rg.addColorStop(0, 'rgba(255,208,86,0.18)'); rg.addColorStop(1, 'rgba(255,208,86,0)');
      ctx.save();                                      // 压成椭圆光晕铺在脚下
      ctx.translate(180, landY - 8); ctx.scale(1, 0.32); ctx.translate(-180, -(landY - 8));
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(180, landY - 8, 70, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(180, landY + 2, 26, 6, 0, 0, Math.PI * 2); ctx.fill();
      Pixel.drawSprite(ctx, Pixel.sprites['taoist'], 180, footY + bob, 2.7, 0);
    }

    // 5_Footer 底部次要信息（整体压暗不抢主体）：左下操作提示 + 右下音效钮（像素喇叭）
    const fk = fin(0.8, 1.2);
    if (fk > 0) {
      ctx.save();
      ctx.globalAlpha = fk;
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#7A8099';
      ctx.textAlign = 'left';
      ctx.fillText('拖动走位 · 快滑翻滚 · 攻击全自动', 16, 619);
      const sx = 291, sy = 601, sw = 53, sh = 18;
      ctx.fillStyle = 'rgba(30,40,68,0.6)';
      rrPath(ctx, sx, sy, sw, sh, 5); ctx.fill();
      ctx.fillStyle = '#AAB1C4';                       // 像素喇叭：发声箱 + 阶梯锥（Q版像素口风）
      ctx.fillRect(sx + 8, sy + 7, 2, 4);
      ctx.fillRect(sx + 10, sy + 6, 1, 6);
      ctx.fillRect(sx + 11, sy + 5, 2, 8);
      if (Sfx.enabled) {                               // 声波两粒：开着才有，关了只剩哑喇叭
        ctx.globalAlpha = fk * 0.8; ctx.fillRect(sx + 15, sy + 7, 1, 4);
        ctx.globalAlpha = fk * 0.45; ctx.fillRect(sx + 17, sy + 6, 1, 6);
        ctx.globalAlpha = fk;
      }
      ctx.font = '9px "Microsoft YaHei", sans-serif';
      ctx.fillText(`音效:${Sfx.enabled ? '开' : '关'}`, sx + 21, sy + 12.5);
      UI.button(ctx, sx, sy, sw, sh, '', { id: 'sfx', invisible: true });
      ctx.restore();
    }

    // 载入序列收尾：整屏压黑渐散（背景淡入）
    const vk = fin(0, 0.35);
    if (vk < 1) {
      ctx.fillStyle = `rgba(6,8,16,${(1 - vk).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    Save.rolloverDaily();
  },

  clickMenu(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    Sfx.play('click');
    if (bid === 'start') this.openDiff('taoist');     // 开读 → 押多大 → 命格 → 进本（道士单职业，择角页下架）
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
    const W = CONFIG.LOGICAL_W, cls = this._diffCls || 'taoist';
    this._bg(ctx);
    this._title(ctx, '会 赢 的', 66, 26);
    ctx.textAlign = 'center';
    const keys = ['whale', 'normal', 'lever'];   // 卡奴退役（用户定：夹在中间鸡肋）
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
      // 普通行附新手礼包入口：挪到面板右上，不压注释行（注释是梗，别让按钮盖脸）
      if (k === 'normal')
        UI.button(ctx, 212, y + 8, 104, 30, '领新手礼包', { id: 'mode_ad', size: 10, color: '#5a4326', border: '#d9b45a' });
      ctx.textAlign = 'left';
    });
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
    ctx.textAlign = 'center';
    ctx.fillText('别人恐惧我贪婪', W / 2, 560);
    ctx.textAlign = 'left';
  },

  clickDiff(x, y) {
    const bid = UI.hit(x, y);
    if (!bid || !bid.startsWith('mode_')) return;
    Sfx.play('click');
    if (bid === 'mode_ad') { Main.launchRun(this._diffCls, 'fanjian', 'normal', true); return; }   // 新手礼包直发（广告系统未实装，不演戏）：点按钮直接发
    const k = bid.slice(5);
    if (CONFIG.ROGUE.MODES[k]) Main.launchRun(this._diffCls, 'fanjian', k);
  },

  // ---- （假广告屏已退役 2026-11-25：广告系统未实装，新手礼包在押多大屏直接领取） ----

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
    ctx.fillText('十局九输？我即是那十分之一', W / 2, 92);
    D.picks.forEach((o, i) => {
      const v = Origins.view(o, Rogue.run);           // 成长命格显示当前阶段（起手=绿）
      const x = 24 + i * 106, y = 118, w = 100, h = 250;
      const tc = Origins.TIER_COLOR[v.tier];
      UI.button(ctx, x, y, w, h, ' ', { id: 'origin' + i, invisible: true });
      UI.panel(ctx, x, y, w, h, { border: tc + 'aa', corner: tc, color1: '#181c32' });
      ctx.fillStyle = tc; ctx.fillRect(x + 9, y + 4, w - 18, 3);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = tc;
      ctx.fillText(Origins.TIERS[v.tier], x + w / 2, y + 24);
      ctx.font = 'bold 19px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(v.name, x + w / 2, y + 58);
      if (o.growth) {                                 // 成长命格：★蜕变徽标（起手弱，养到禁忌红）
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        ctx.fillText('★ 随波蜕变', x + w / 2, y + 76);
      }
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
      let line = '', ln = 0;
      for (const ch of v.desc) {
        line += ch;
        if (line.length >= 7) { ctx.fillText(line, x + w / 2, y + 94 + ln * 18); line = ''; ln++; }
      }
      if (line) ctx.fillText(line, x + w / 2, y + 94 + ln * 18);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText('轻触选定', x + w / 2, y + h - 12);
    });
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
    ctx.fillText('开局无重抽 · 每清完一波，台上可花100香火重抽命格', W / 2, 400);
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

    // 天赋与命格合并参悟（共用功德；命格卡带档位色角标）。单职业后只列道士本尊与无职业限定的条目——和尚/剑客老卡不下架代码，只是不进册子
    const unlockables = [
      ...Talents.DATA.filter(t => t.unlock > 0 && (!t.cls || t.cls === 'taoist')),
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
  // 平民谢幕：夜路路灯，慢慢走远——没有戏剧，就是走路回家
  _walkScene(ctx, t) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H;
    ctx.save();
    ctx.fillStyle = '#0a0d18'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 12; i++) {                    // 疏星
      ctx.fillStyle = 'rgba(200,210,240,0.22)';
      ctx.fillRect((i * 67) % (W - 16) + 8, (i * 43) % 140 + 10, 2, 2);
    }
    for (let i = 0; i < 9; i++) {                     // 远景楼影 + 零星亮窗（别人家的灯）
      const bh = 70 + (i * 37) % 100, bx = i * 42 - 6;
      ctx.fillStyle = '#10162a'; ctx.fillRect(bx, 468 - bh, 46, bh);
      ctx.fillStyle = 'rgba(255,214,102,0.25)';
      ctx.fillRect(bx + 10, 468 - bh + 14 + (i * 23) % Math.max(1, bh - 28), 8, 10);
    }
    const roadY = 468;                                // 人行道
    ctx.fillStyle = '#161c30'; ctx.fillRect(0, roadY, W, H - roadY);
    ctx.fillStyle = '#1d2440'; ctx.fillRect(0, roadY, W, 4);
    const off = 56 - (t / 1000 * 34) % 56;            // 砖缝向后滚＝人在走
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1;
    for (let x = -56 + off; x < W + 74; x += 56) {
      ctx.beginPath(); ctx.moveTo(x, roadY + 10); ctx.lineTo(x - 16, H); ctx.stroke();
    }
    const LX = 76;                                    // 一盏路灯：暖光锥罩住半条路
    ctx.fillStyle = '#232a48'; ctx.fillRect(LX - 2, roadY - 152, 4, 152);
    ctx.fillStyle = '#2c3454'; ctx.fillRect(LX - 12, roadY - 158, 24, 6);
    const lamp = ctx.createRadialGradient(LX, roadY - 152, 4, LX, roadY - 152, 200);
    lamp.addColorStop(0, 'rgba(255,214,102,0.15)'); lamp.addColorStop(1, 'rgba(255,214,102,0)');
    ctx.fillStyle = lamp;
    ctx.beginPath(); ctx.moveTo(LX, roadY - 152); ctx.lineTo(LX - 92, H); ctx.lineTo(LX + 92, H); ctx.fill();
    const wx = (t / 1000 * 34) % (W + 220) - 110;     // 慢步向右，出画再从左侧进来——路还长
    const footY = roadY + 102 + Math.sin(t / 130) * 2;   // 走在面板底下那截可见的路面上
    ctx.fillStyle = 'rgba(0,0,0,0.35)';               // 脚下影子
    ctx.beginPath(); ctx.ellipse(wx, footY + 3, 22, 5, 0, 0, Math.PI * 2); ctx.fill();
    Pixel.drawSprite(ctx, Pixel.sprites['taoist'], wx, footY, 1.9, 0);
    const g = ctx.createLinearGradient(0, H - 140, 0, H);   // 底部渐黑：不见底
    g.addColorStop(0, 'rgba(6,8,16,0)'); g.addColorStop(1, 'rgba(6,8,16,0.96)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 140, W, 140);
    ctx.restore();
  },

  // 氪佬谢幕：金光天柱里戴着光环缓缓上浮，云往下掠——死了也是上天堂
  _heavenScene(ctx, t) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H;
    ctx.save();
    ctx.fillStyle = '#0a0d18'; ctx.fillRect(0, 0, W, H);
    const warm = ctx.createLinearGradient(0, 0, 0, H);   // 上暖下暗：天堂在上
    warm.addColorStop(0, 'rgba(255,209,102,0.30)');
    warm.addColorStop(0.5, 'rgba(255,209,102,0.10)');
    warm.addColorStop(1, 'rgba(6,8,16,0)');
    ctx.fillStyle = warm; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) {                        // 天光斜柱，缓缓摆
      const rx = 40 + i * 84 + Math.sin(t / 900 + i) * 10;
      ctx.fillStyle = 'rgba(255,214,120,0.07)';
      ctx.beginPath(); ctx.moveTo(rx, 0); ctx.lineTo(rx + 26, 0); ctx.lineTo(rx + 96, H); ctx.lineTo(rx + 56, H); ctx.fill();
    }
    for (let i = 0; i < 7; i++) {                        // 云往下掠=人在升（两层视差）
      const layer = i % 2, sp = layer ? 34 : 20;
      const cy = ((t / 1000 * sp + i * 167) % (H + 120)) - 60;
      const cx = 30 + (i * 71) % (W - 90);
      ctx.fillStyle = layer ? 'rgba(200,210,240,0.13)' : 'rgba(200,210,240,0.08)';
      ctx.beginPath(); ctx.ellipse(cx, cy, 44 - layer * 12, 12 - layer * 3, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 10; i++) {                       // 金屑上飘
      const py = H - ((t / 10 + i * 97) % (H + 60));
      const px = 24 + (i * 89) % (W - 48);
      ctx.fillStyle = 'rgba(255,214,102,0.4)';
      ctx.fillRect(px, py, 2, 2);
    }
    const spr = Pixel.sprites['taoist'];
    const cyc = (t / 10) % (H + 200);                    // 缓缓升天，出画即换下一个
    const y = H + 80 - cyc;
    const x = 180 + Math.sin(t / 500) * 10;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t / 700) * 0.12);
    Pixel.drawSprite(ctx, spr, 0, 0, 1.9, 0);
    ctx.restore();
    ctx.save();                                          // 头顶光环
    ctx.translate(x, y - 34);
    ctx.strokeStyle = 'rgba(255,214,102,0.75)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.restore();
  },

  // 沉海谢幕（原卡奴场景，读狗复用）：星空下的水面，人缓缓下沉，气泡上冒，越沉越暗
  _seaScene(ctx, t) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H;
    ctx.save();
    ctx.fillStyle = '#0a0d18'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 14; i++) {                       // 岸上夜空的疏星
      ctx.fillStyle = 'rgba(200,210,240,0.25)';
      ctx.fillRect((i * 61) % (W - 20) + 10, (i * 47) % 130 + 8, 2, 2);
    }
    const WL = 190 + Math.sin(t / 800) * 6;              // 水面线（轻涌）
    const sea = ctx.createLinearGradient(0, WL, 0, H);
    sea.addColorStop(0, 'rgba(30,80,105,0.85)');
    sea.addColorStop(0.45, 'rgba(16,45,66,0.94)');
    sea.addColorStop(1, 'rgba(3,8,14,1)');
    ctx.fillStyle = sea; ctx.fillRect(0, WL, W, H - WL);
    ctx.strokeStyle = 'rgba(140,210,230,0.5)'; ctx.lineWidth = 2;   // 水面高光波
    ctx.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const wy = WL + Math.sin(x / 34 + t / 300) * 3;
      if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
    }
    ctx.stroke();
    for (let i = 0; i < 9; i++) {                        // 气泡上冒，出水就散
      const by = H - ((t / 9 + i * 143) % (H - WL + 80));
      const bx2 = 30 + (i * 67) % (W - 60) + Math.sin(t / 400 + i) * 4;
      if (by > WL + 12) {
        ctx.strokeStyle = 'rgba(190,230,240,0.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(bx2, by, 2 + (i % 3), 0, Math.PI * 2); ctx.stroke();
      }
    }
    const spr = Pixel.sprites['taoist'];
    const cyc = (t / 11) % (H + 160);                    // 无力下沉：苦海无涯
    const y = WL - 30 + cyc;
    const x = 180 + Math.sin(t / 650) * 8;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t / 600) * 0.2);
    Pixel.drawSprite(ctx, spr, 0, 0, 1.9, 0);
    ctx.restore();
    const g = ctx.createLinearGradient(0, H - 200, 0, H);  // 深处渐黑：不见底
    g.addColorStop(0, 'rgba(3,8,14,0)'); g.addColorStop(1, 'rgba(2,5,10,0.98)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 200, W, 200);
    ctx.restore();
  },
  // 读狗专属坠楼：天台那边静止站一会，自己走过去，踏空多走半步才坠——一次成行不循环，演完留空楼
  _leapScene(ctx, t) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H;
    ctx.save();
    ctx.fillStyle = '#0a0d18'; ctx.fillRect(0, 0, W, H);
    // 远景楼群剪影（几乎不动，垫层次）
    ctx.fillStyle = '#101524';
    [[0, 300, 60, 340], [66, 380, 44, 260], [252, 330, 52, 310], [310, 410, 50, 230]].forEach(([x, y, w2, h2]) => ctx.fillRect(x, y, w2, h2));
    // 两排近楼立面：窗往上滚=人在坠
    const spd = t / 1000 * 210;
    for (const bx of [14, 268]) {
      const bw = 78;
      ctx.fillStyle = '#141a2e'; ctx.fillRect(bx - 8, 0, bw + 16, H);
      const off = spd % 46;
      for (let fy = -46 + off; fy < H; fy += 46) {
        ctx.fillStyle = '#1c2440'; ctx.fillRect(bx, fy, bw, 32);
        for (let wx = 0; wx < 4; wx++) {
          const row = Math.floor((fy - off) / 46) + wx + (bx > 100 ? 1 : 0);
          ctx.fillStyle = (row * 7) % 5 === 0 ? 'rgba(255,214,102,0.5)' : 'rgba(90,100,140,0.22)';
          ctx.fillRect(bx + 8 + wx * 17, fy + 8, 11, 15);
        }
      }
    }
    // 天台：楼顶板 + 女儿墙 + 缺口边缘（画面顶端固定，风线掠过）
    ctx.fillStyle = '#232b4c'; ctx.fillRect(60, 62, 240, 12);          // 楼顶板
    ctx.fillStyle = '#2c3760'; ctx.fillRect(60, 50, 240, 14);          // 女儿墙
    ctx.fillStyle = '#3a4878'; ctx.fillRect(150, 48, 84, 3);           // 缺口边沿高光（一跃的位置）
    ctx.fillStyle = '#1a2138'; ctx.fillRect(150, 62, 84, 12);          // 缺口（矮一截，人从这里出去）
    ctx.strokeStyle = 'rgba(180,195,235,0.16)'; ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {                      // 风速线
      const lx = 40 + ((i * 53 + Math.floor(t / 90)) % (W - 80));
      const ly = (t / 3 + i * 137) % (H + 80) - 40;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + 46); ctx.stroke();
    }
    // 小人四幕：静止（1s）→ 走向缺口（1.5s）→ 踏空多走半步（0.35s）→ 坠（加速下落，越掉越小）；演完不再循环
    const t0 = t / 1000;
    const WALK0 = 1.0, WALK1 = 2.5, AIR1 = 2.85;
    let x = 128, y = 42, scale = 2.2, rot = 0;
    if (t0 < WALK0) {                                   // 第一幕：原地静止，只有衣袂在风里
      y = 42 + Math.sin(t / 300) * 0.8;
    } else if (t0 < WALK1) {                            // 第二幕：自己走过去，一步一颠
      const k = (t0 - WALK0) / (WALK1 - WALK0);
      x = 128 + (192 - 128) * k;
      y = 42 + Math.abs(Math.sin(t0 * 14)) * 2;
      rot = 0.05;
    } else if (t0 < AIR1) {                             // 第三幕：踏空——多走了半步才想起来没有地板
      const k = (t0 - WALK1) / (AIR1 - WALK1);
      x = 192 + 26 * k;
      y = 44 - 6 * Math.sin(k * Math.PI);
      rot = 0.05 + 0.05 * k;
    } else {                                            // 第四幕：坠，翻滚着远去
      const tt = t0 - AIR1;
      x = 218 + Math.sin(t0 * 6) * 10;
      y = 36 + 60 * tt + 300 * tt * tt;
      scale = Math.max(0.45, 2.2 - (y / H) * 1.6);
      rot = Math.min(0.55, tt * 0.5);
    }
    if (y <= H + 90) {                                  // 掉出画面就不再画人：只剩空楼和往上滚的窗
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      Pixel.drawSprite(ctx, Pixel.sprites['taoist'], 0, 0, scale, 0);
      ctx.restore();
    }
    const g = ctx.createLinearGradient(0, H - 160, 0, H);   // 底部渐黑：不见底
    g.addColorStop(0, 'rgba(6,8,16,0)'); g.addColorStop(1, 'rgba(6,8,16,0.96)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 160, W, 160);
    ctx.restore();
  },

  drawSettle(ctx) {
    UI.begin();
    const S = Main.settle, W = CONFIG.LOGICAL_W;
    const falling = !S.win && !S.cashout;             // 力尽出局：各档谢幕演出按难度分流
    if (falling) {
      const md = Rogue.run ? Rogue.run.mode : null;
      if (!S._scT0) S._scT0 = performance.now();        // 演出时基钉在本局结算对象上：每死一次重演一遍
      const st = performance.now() - S._scT0;
      if (md === 'lever') {
        if ((Rogue.run.merit || 0) < -99) this._leapScene(ctx, st);     // 欠到底(<-99)才上天台：老跳楼演出
        else this._seaScene(ctx, st);                                   // 爬得到-99的（含功德转正上了岸）：沉苦海，还有机会游回来
      } else if (md === 'whale') this._heavenScene(ctx, st);            // 氪佬：死了也是上天堂
      else this._walkScene(ctx, st);                                    // 平民：夜路走路回家
    }
    ctx.fillStyle = `rgba(6,8,16,${falling ? 0.5 : 0.82})`; ctx.fillRect(0, 0, W, CONFIG.LOGICAL_H);
    const w = 300, x = (W - w) / 2, y = 120;
    const st = S.settle || {};
    // 梗行先攒好：面板要多高、梗行有没有富余，都得先知道账
    const flavor = [];
    if (S.win) {                                      // 终关妖王被击败的临终台词（2026-11-25 用户逐字拍板）
      flavor.push('妖王："赌神？已经很久没人这么叫我了。"');
      flavor.push('伟大，无需多言');
    }
    if (S.cashout && S.layer < 5) flavor.push('庄家嘀咕：格局小了');
    if (!S.win && !S.retry && st.paid != null) {
      if (st.paid <= 10) flavor.push('这是一个从零到负数的故事');            // 拟股喵喵开场白：负债人生
      else if (st.paid < 80) flavor.push('本局战绩：关灯吃面');
      const lever = Rogue.run && Rogue.run.mode === 'lever';               // 读狗：失败标题池自带味，行内不再叠层嘲讽
      if (Rogue.run && Rogue.run._waveBet) flavor.push('问你赢了输了——你说悟了');
      if (!lever) {
        if (S.layer <= 3) flavor.push('谁家孩子天天哭，哪个上桌天天输');
        else if (S.layer <= 5) flavor.push('不是妖物害了你，是这乱世害了你啊');
        else if (S.layer <= 6) flavor.push('事到如今，最对不起的就是家人……');
      }
    }
    const nTal = S.talents.length, nEq = S.equip ? S.equip.length : 0;
    const nMisc = (S.gongfa && S.gongfa.length ? 1 : 0) + (S.items && S.items.length ? 1 : 0) + (S.newCodex && S.newCodex.length ? 1 : 0);
    const talH = nTal > 5 ? Math.ceil(nTal / 4) * 16 : nTal ? nTal * 17 : 15;   // 超过5条打包写×数字（用户定），否则屏幕装不下
    const contentH = (S.retry || st.paid == null ? 21 : 42) + flavor.length * 18     // 正账 + 梗行
      + 18 + talH                                                                    // 心法节
      + 18 + (nEq ? Math.min(nEq, 4) * 16 + (nEq > 4 ? 15 : 0) : 15)                 // 装备节
      + nMisc * 16;
    const h = Math.max(300, Math.min(400, 96 + contentH + 58));   // 面板随内容伸缩：空屏不空转，满屏截断兜底
    UI.panel(ctx, x, y, w, h, { border: S.win ? '#4a9a6a' : S.cashout ? '#9a8a4a' : '#9a4a5a', corner: S.win ? '#66cc88' : S.cashout ? '#e8d9a0' : '#ff8a9a' });
    ctx.textAlign = 'center';
    const md = !S.win && !S.cashout && Rogue.run ? CONFIG.ROGUE.MODES[Rogue.run.mode] : null;
    const seaTier = !!md && Rogue.run.mode === 'lever' && (Rogue.run.merit || 0) >= -99;   // 沉海档（爬得到-99，含转正上岸）：上岸梗池，天台档走老池（注意此处 md 是 MODES 对象不是模式名）
    const dl = md ? (S._dl || (S._dl = U.pick(seaTier && md.deathLinesSea ? md.deathLinesSea : md.deathLines || [md.deathLine]))) : null;   // 失败标题按档随机抽（沉海/天台两池分家），钉在本屏结算对象上（每帧重画不闪换）
    ctx.font = dl ? 'bold 19px "Microsoft YaHei", sans-serif' : 'bold 26px "Microsoft YaHei", sans-serif';
    ctx.save();
    ctx.shadowColor = S.win ? 'rgba(46,204,113,0.5)' : S.cashout ? 'rgba(232,217,160,0.4)' : 'rgba(255,107,129,0.5)'; ctx.shadowBlur = 12;
    ctx.fillStyle = S.win ? '#2ecc71' : S.cashout ? '#e8d9a0' : '#ff6b81';
    ctx.fillText(S.win ? '大的要来了' : S.cashout ? '问你赢了输了，你说悟了'
      : dl || U.pick(['再来一把就回本', '输了不要紧，悟了就是赚了']), W / 2, y + 46);   // 兜底也上赌博梗，「力尽身陨」退役（用户点破）
    ctx.restore();
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    if (S.cashout) { ctx.fillStyle = '#e8d9a0'; ctx.fillText('老实修炼，很枯燥吧？', W / 2, y + 72); }
    else if (S.win) { ctx.fillStyle = '#ffe66d'; ctx.fillText('十局九输？你就是那十分之一', W / 2, y + 72); }
    ctx.font = '13px "Microsoft YaHei", sans-serif';
    // 流式排版：内容从上往下排，按钮区让位——装不下先砍梗行、再截清单，宝物再多也不挤爆
    let cy = y + 96;
    const BOT = y + h - 58;                                            // 按钮区顶再留一口呼吸
    const F12 = '12px "Microsoft YaHei", sans-serif', F12B = 'bold 12px "Microsoft YaHei", sans-serif';
    const line = (t, color = '#c9cede', font = '13px "Microsoft YaHei", sans-serif', lh = 21) => {
      if (cy > BOT) return;                                            // 挤不下的行直接省略，绝不压到按钮上
      ctx.font = font; ctx.fillStyle = color;
      ctx.fillText(t, W / 2, cy, w - 24);
      cy += lh;
    };
    if (S.retry) {
      line('本局功德 +0');   // 两个按钮各干什么，按钮底下有小字，不在这里绕圈
    }
    else if (st.paid != null) {
      if (S.win) line(`头奖+150 · 收手奖+${st.base} · 净剩+${st.keep} → 共 ${st.paid}`);
      else if (S.cashout) line(`收手奖+${st.base} · 净剩带走+${st.keep} → 共 ${st.paid}`);
      else line(`应收 ${st.base + st.keep} · 力尽折半 → 入账 ${st.paid}`);
    } else line(`本局功德 +${S.merit != null ? S.merit : 0}（已入账）`);
    line(`${S.death ? '倒在了' : '走到了'}第 ${S.layer} 层 · 第 ${S.wave != null ? S.wave : '?'} 波 · Lv.${S.lv} · 斩妖 ${S.kills}`);   // 活着收手/通关不说「倒在」（盲测赵姐：我人没死怎么就倒了）
    // 梗行（上面已攒好）：给心法/装备两节留足位置，有富余才上，装不下从尾砍
    const reserve = 18 + talH + 18 + 18 + Math.min(nEq, 4) * 16 + 15;
    while (flavor.length && cy + reserve > BOT) flavor.pop();
    flavor.forEach(t => line(t, '#8a94c4', '13px "Microsoft YaHei", sans-serif', 18));
    // 本局心法：5条以内两列细排（名+词条）；超过5条直接「名×数字」打包，一行塞4个
    line('本局心法：', '#8a94c4', F12B, 18);
    if (nTal > 5) {
      for (let i = 0; i < nTal; i += 4) {
        line(S.talents.slice(i, i + 4).map(e => `${e.t.name}×${e.n}`).join('、'), '#a8b3d8', F12, 16);
      }
    } else if (nTal) {
      S.talents.forEach(e => {
        if (cy > BOT) return;
        ctx.font = F12; ctx.fillStyle = '#a8b3d8';
        ctx.fillText(`${e.t.name} ×${e.n}`, W / 2 - 64, cy, 104);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#6f7590';
        ctx.fillText(e.t.desc, x + 116, cy, w - 136);
        ctx.textAlign = 'center';
        cy += 17;
      });
    } else line('（无）', '#6f7590', F12, 15);
    // 装备宝物（死时穿在身上的才算「获得的」）：一件一行，多则截断报数
    line('装备宝物：', '#ffd166', F12B, 18);
    if (S.equip && S.equip.length) {
      S.equip.slice(0, 4).forEach(e => line(`${Equip.SLOTS[e.slot] || e.slot}·${e.it.name}`, '#ffd166', F12, 16));
      if (S.equip.length > 4) line(`……等 ${S.equip.length - 4} 件`, '#6f7590', F12, 15);
    } else line('（无）', '#6f7590', F12, 15);
    // 功法 / 剩余道具 / 新录图鉴：有位置就上
    if (S.gongfa && S.gongfa.length) {
      const g = S.gongfa.slice(0, 2).join('、') + (S.gongfa.length > 2 ? ` 等${S.gongfa.length}门` : '');
      line('功法：' + g, '#c8a2ff', F12, 16);
    }
    if (S.items && S.items.length) {
      line('行囊余：' + S.items.slice(0, 3).join('、') + (S.items.length > 3 ? ` 等${S.items.length}件` : ''), '#ffd166', F12, 16);
    }
    if (S.newCodex && S.newCodex.length) {            // 死亡即进展：本局新录图鉴
      const more = S.newCodex.length > 3 ? ` 等${S.newCodex.length}条` : '';
      line('图鉴新录：' + S.newCodex.slice(0, 3).map(e => e.name).join('、') + more, '#c8a2ff', F12, 16);
    }
    if (S.retry) {
      UI.button(ctx, x + 24, y + h - 46, 124, 36, '我命由我不由天', { id: 'retryRoom', color: '#1f6f43', border: '#7fce9e', size: 12 });
      UI.button(ctx, x + 156, y + h - 46, 124, 36, '认命', { id: 'toMenu', color: '#4a4480' });
      ctx.font = '10px "Microsoft YaHei", sans-serif';   // 按钮底下各一行小字：干什么一眼对上号
      ctx.fillStyle = '#9fd8b2';
      ctx.fillText('重打这一波 · 功德先不算', x + 86, y + h - 2);
      ctx.fillStyle = '#9aa3c4';
      ctx.fillText('功德入账 · 回山门', x + 218, y + h - 2);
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
