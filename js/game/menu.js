// ============================================================
// 菜单界面：主菜单 / 选职业 / 结算（数据路由在 Main；参悟屏 2026-12-02 退役）
// 视觉：夜山月色共享背景 + 金匾式面板 + Q版矢量立绘
// ============================================================
const MenuUI = {
  // ---- 启动页设计令牌（Figma 规格 1080×1920 ÷3 = 逻辑 360×640；色板/字体一处改全局生效） ----
  PAL: {
    night: '#141A33', gold: '#FFD056', goldStroke: '#B88A28', cinnabar: '#9F2822',
    ivory: '#E8E2D2', tip: '#9298AF', moon: '#FFF3C2',
    mtMid: 'rgba(96,110,158,0.5)',   // K线山专用色（此前漏定义→canvas沿用月亮奶白，蜡烛亮得刺眼；12-04 底色融合批补上）
    SERIF: '"Noto Serif SC","Source Han Serif SC","STZhongsong","KaiTi","SimSun",serif',
    // 标题字体=霞鹜文楷 Medium（2026-12-07 用户拍「字体不够清晰，清晰好认」：马善政毛笔楷书三度反馈看不清，换楷体正楷笔画，
    // OFL 开源同零风险）：浏览器走 @font-face 全量（assets.js 已预热），wx 走 wx.loadFont 五字子集（垫片注入 __titleFont，
    // 子集再生成命令见 adapter.js），vm/失败回退马善政→衬线
    TITLE: (typeof window !== 'undefined' && window.__titleFont) || '"LXGW WenKai","MaShanZheng","Noto Serif SC","STZhongsong","KaiTi","SimSun",serif',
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
    // 夜空改连续渐变（12-04 底色融合批）：顶部最深、地平线微亮，不再整片一个死色
    const sky = ctx.createLinearGradient(0, 0, 0, 470);
    sky.addColorStop(0, '#101630');
    sky.addColorStop(0.75, '#182141');
    sky.addColorStop(1, '#1B2347');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, 470);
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
    // 云雾蒙版改软雾带（12-04 底色融合批）：原来两条硬边横带=两道亮疤，改成一条渐入渐出
    const fog = ctx.createLinearGradient(0, 424, 0, 468);
    fog.addColorStop(0, 'rgba(160,180,230,0)');
    fog.addColorStop(0.5, 'rgba(160,180,230,0.07)');
    fog.addColorStop(1, 'rgba(160,180,230,0)');
    ctx.fillStyle = fog; ctx.fillRect(0, 424, W, 44);
    // 地面：从 420 起透明渐入（12-04 底色融合批）——原来 470 一条硬缝，现在山脚无缝长进地里
    const g = ctx.createLinearGradient(0, 420, 0, H);
    g.addColorStop(0, 'rgba(27,35,64,0)');
    g.addColorStop((470 - 420) / (H - 420), '#1B2340');
    g.addColorStop(1, '#10142a');
    ctx.fillStyle = g; ctx.fillRect(0, 420, W, H - 420);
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

    // 1_Title 标题组：金光渐显 0.6s（内阴影沉一层 + 外描 + 柔光）——12-04 用户供设计稿字样试过 logo 直贴/匾额挂件两案，
    // 「融合不了」用户拍回退原字体（加工脚本退役留档 scripts/make_title_logo.py，捡回 logo 案时再用）
    const tk = fin(0.3, 0.9);
    if (tk > 0) {
      ctx.save();
      ctx.globalAlpha = tk;
      ctx.textAlign = 'center';
      ctx.font = `bold 36px ${P.TITLE}`; ls('6px');
      // 12-07 用户拍标题改米白象牙（原金字描金三件套退役）：月光晕托底+暗米垫层+灰米描边，同夜空仍是高对比
      ctx.shadowColor = 'rgba(255,243,194,0.3)'; ctx.shadowBlur = 3;
      ctx.fillStyle = '#5E5844'; ctx.fillText('修 仙 不 一 样', W / 2, 101);
      ctx.fillStyle = P.ivory; ctx.fillText('修 仙 不 一 样', W / 2, 100);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#A89F87'; ctx.lineWidth = 1;
      ctx.strokeText('修 仙 不 一 样', W / 2, 100);
      ls('1px');
      ctx.font = `16px ${P.SERIF}`; ctx.fillStyle = P.ivory;
      ctx.fillText('速成修仙・十层大乘', W / 2, 128);
      ls('0px');
      ctx.restore();
    }

    // 2_PrimaryBtn 符箓主按钮改居中大钮（2026-12-03 用户拍「做大点放中间，方便玩家点」）：240×64 竖居中，
    // 创意=摇签问天：签筒搭钮沿轻晃+一支签弹出（12-04 用户拍骰子退役）+ 呼吸金晕托底 + 云符暗纹 + 流光每2.6s扫过 + 进屏弹性落位/悬停放大/按下缩小
    const bk = fin(0.5, 1.0);
    if (bk > 0) {
      ctx.save();
      ctx.globalAlpha = bk;
      const bx = 60, by = 300, bw = 240, bh = 64;
      const cx0 = bx + bw / 2, cy0 = by + bh / 2;
      const hov = this._mx != null && this._mx >= bx && this._mx <= bx + bw && this._my >= by && this._my <= by + bh;
      const press = this._press === 'start';
      const pulse = 0.5 + 0.5 * Math.sin(t / 1100);
      const grow = this._elastic(bk);
      const halo = ctx.createRadialGradient(cx0, cy0, 20, cx0, cy0, 150 * grow);
      halo.addColorStop(0, `rgba(255,208,86,${0.16 + 0.10 * pulse})`);
      halo.addColorStop(1, 'rgba(255,208,86,0)');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx0, cy0, 150 * grow, 0, Math.PI * 2); ctx.fill();
      const s = (press ? 0.95 : hov ? 1.05 : 1) * (0.6 + 0.4 * grow);
      ctx.translate(cx0, cy0); ctx.scale(s, s); ctx.translate(-cx0, -cy0);
      ctx.shadowColor = `rgba(255,208,86,${(press ? 0.14 : hov ? 0.42 : 0.26) + 0.16 * pulse})`;
      ctx.shadowBlur = press ? 3 : hov ? 14 + 5 * pulse : 8 + 4 * pulse;
      this._fuPath(ctx, bx, by, bw, bh);
      const bg = ctx.createLinearGradient(0, by, 0, by + bh);
      bg.addColorStop(0, shade(P.cinnabar, 16)); bg.addColorStop(0.5, P.cinnabar); bg.addColorStop(1, shade(P.cinnabar, -14));
      ctx.fillStyle = bg; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.save();                                      // 内部云符暗纹（透明度12%）+ 斜向流光扫过
      this._fuPath(ctx, bx, by, bw, bh); ctx.clip();
      ctx.strokeStyle = 'rgba(255,208,86,0.12)'; ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(bx + 42 + i * 74, by + bh / 2, 12 + i * 5, Math.PI * 0.15, Math.PI * 1.45);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(bx + 14, by + bh - 10);
      ctx.bezierCurveTo(bx + 88, by + 8, bx + 150, by + bh - 6, bx + bw - 14, by + 10);
      ctx.stroke();
      const sh = ((t / 2600) % 1) * (bw + 140) - 70;
      const sg = ctx.createLinearGradient(bx + sh - 26, 0, bx + sh + 26, 0);
      sg.addColorStop(0, 'rgba(255,240,200,0)'); sg.addColorStop(0.5, 'rgba(255,240,200,0.13)'); sg.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = sg; ctx.fillRect(bx + sh - 26, by - 6, 52, bh + 12);
      ctx.restore();
      this._fuPath(ctx, bx, by, bw, bh);
      ctx.strokeStyle = P.goldStroke; ctx.lineWidth = 1.6; ctx.stroke();
      UI.button(ctx, bx, by, bw, bh, ' ', { id: 'start', invisible: true });
      ctx.font = `bold 20px ${P.SERIF}`; ls('2px');
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFF8E8';
      ctx.fillText('那么，开修吧！', cx0, cy0 + 1);
      ls('0px');
      ctx.textBaseline = 'alphabetic';
      const qt = Pixel.sprites.prop_qiantong;          // 摇签问天：签筒搭钮沿轻晃
      const qian = Pixel.sprites.prop_qian;            // 弹出的那支签
      if (qt) {
        ctx.save();
        ctx.translate(cx0 - 58, by - 2); ctx.rotate(Math.sin(t / 380) * 0.14);
        Pixel.drawSprite(ctx, qt, 0, 0, 1.3, 0);
        ctx.restore();
      }
      if (qian) {
        ctx.save();
        ctx.translate(cx0 + 58, by - 1); ctx.rotate(Math.sin(t / 380 + 2.4) * -0.2);
        Pixel.drawSprite(ctx, qian, 0, 0, 1.05, 0);
        ctx.restore();
      }
      ctx.restore();
    }

    // 2.5 黑色星期市入口（2026-12-10 用户拍：店名黑市、入口钮「黑色星期市」=黑色星期五的梗）——跨局功德的花销口，跟总台「赌命」对着成一对：总台赌，黑市买
    const mk = fin(0.7, 1.15);
    if (mk > 0) {
      ctx.save();
      ctx.globalAlpha = mk;
      UI.button(ctx, 90, 388, 180, 34, '黑色星期市', { id: 'market', color: '#2a2440', border: '#d9b45a', size: 14 });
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
      // 主菜单亮相 = 潮玩散件一排（2026-12-01 用户拍：不放人物放道具；12-04 用户拍骰子/纸牌→葫芦/符纸、比特币→灵石修仙化，其余保留）
      const PROPS_ROW = [
        ['prop_fu', 54, 1.5, -0.14, -2], ['prop_gourd', 84, 1.25, 0, 2], ['prop_coin', 112, 1.4, 0, -1],
        ['prop_lingshi', 141, 1.3, 0.1, 2], ['prop_mahjong', 169, 1.45, 0, -2], ['prop_sticker', 196, 1.05, 0.14, 2],
        ['prop_sneaker', 225, 1.5, 0, -1], ['prop_knife', 256, 1.55, -0.12, 2],
        ['prop_soccer', 285, 1.25, 0.1, -2], ['prop_bball', 311, 1.25, 0, 1],
      ];
      for (const [key, px, sc, rot, dy] of PROPS_ROW) {
        const spr = Pixel.sprites[key];
        if (!spr) continue;
        ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = '#000';
        ctx.beginPath(); ctx.ellipse(px, landY + 2, 11 * sc, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        ctx.save();
        ctx.translate(px, footY + bob + dy);
        if (rot) ctx.rotate(rot);
        Pixel.drawSprite(ctx, spr, 0, 0, sc, 0);
        ctx.restore();
      }
    }

    // 5_Footer 底部次要信息（整体压暗不抢主体）：左下操作提示 + 右下音效钮（像素喇叭）
    const fk = fin(0.8, 1.2);
    if (fk > 0) {
      ctx.save();
      ctx.globalAlpha = fk;
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#7A8099';
      ctx.textAlign = 'left';
      ctx.fillText('点击移动 - 拖曳闪身步 - 长按放技能 - 攻击全自动', 16, 619);
      // 左上「斩妖录」入口已撤（2026-12-07 用户拍「左上角斩妖录 去掉」）：12-05 老周第10轮立的入口当日拆除；
      // 斩妖录屏代码保留 dormant（scene 'codex' 无入口不可达），录妖账 Codex.record 照记、数据不丢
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
  },

  clickMenu(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    Sfx.play('click');
    if (bid === 'start') this.openDiff('taoist');     // 开读 → 押多大 → 命格 → 进本（道士单职业，择角页下架）
    else if (bid === 'market') Main.scene = 'market'; // 黑色星期市：跨局功德购物屏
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

  // ---- 黑色星期市（2026-12-10 用户拍）：跨局功德的花销口。词与价逐字过审——店名黑市/入口黑色星期市/生效口径「下局生效」/
  // 货名与说明五件全拍/余额不足句「功德不够」/买钮「买下」。总台是拿命去赌，这里拿功德明码标价地买，货只作用在下一局 ----
  MARKET_GOODS: [
    { id: 'incense', name: '香烛',   desc: '下局开局行囊添两张符丹', price: 100 },
    { id: 'mp',      name: '灵力香', desc: '下局开局灵力加10',      price: 80 },
    { id: 'reroll',  name: '重抽券', desc: '下局BGM可重抽一次',    price: 150 },
    { id: 'guard',   name: '保命符', desc: '第一次致命伤免死',      price: 500 },
    { id: 'gear',    name: '紫装保底', desc: '下局第一件补给必出紫以上', price: 800 },
    { id: 'lamp',    name: '长明灯', desc: '下局寿命上限加1 - 至多加到4', price: 1000, cap: 3 },   // 散修1心+3盏=4到顶；仙二代/邪修基础心早已过4，封顶条款天然不绑
  ],

  drawMarket(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H, t = performance.now();
    this._bg(ctx);
    this._title(ctx, '黑 市', 84, 34);
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.fillStyle = '#8f9bd4';
    ctx.fillText('下局生效', W / 2, 108);
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`功德 ${Save.data.merit}`, W - 18, 108);   // 副题同行右侧：原先 y44 跟月亮叠一起，金字打在米白上发虚（12-11 实机截图发现）
    let y = 124;
    for (const gd of this.MARKET_GOODS) {
      const n = Save.bmCount(gd.id);
      const afford = Save.data.merit >= gd.price;
      const full = gd.cap != null && n >= gd.cap;      // 囤够上限：钮灰死（长明灯至多加到4，买再多也吃不下）
      UI.panel(ctx, 20, y, 320, 62, { border: '#5a4a2a', corner: '#d9b45a', color1: '#151a30' });
      ctx.textAlign = 'left';
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
      ctx.fillText(gd.name + (n > 0 ? ` ×${n}` : ''), 36, y + 24);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
      ctx.fillText(gd.desc, 36, y + 44);
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'right';
      ctx.fillStyle = afford ? '#ffd166' : '#ff6b81';
      ctx.fillText(`功德 ${gd.price}`, 324, y + 24);
      UI.button(ctx, 248, y + 34, 80, 22, '买下', {
        id: 'bm_' + gd.id, size: 12, color: '#7a4a2a', border: '#d9b45a',
        enabled: !full, grey: !full && !afford,        // 买不起：画灰但点得动，点一下让「功德不够」说出口（透支回血丹同款惯例）
      });
      y += 70;
    }
    UI.button(ctx, 120, y + 14, 120, 38, '返回', { id: 'bm_back', color: '#2b3050', border: '#3a4166', size: 14 });
    if (this._bmMsgT != null && t - this._bmMsgT < 1500) {   // 拒买提示淡出
      ctx.globalAlpha = 1 - (t - this._bmMsgT) / 1500;
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center'; ctx.fillStyle = '#ff6b81';
      ctx.fillText(this._bmMsg, W / 2, H - 20);
      ctx.globalAlpha = 1;
    }
  },

  clickMarket(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    Sfx.play('click');
    if (bid === 'bm_back') { Main.scene = 'menu'; return; }
    if (!bid.startsWith('bm_')) return;
    const gd = this.MARKET_GOODS.find(g => bid === 'bm_' + g.id);
    if (!gd) return;
    if (gd.cap != null && Save.bmCount(gd.id) >= gd.cap) return;   // 灰死钮：不说话
    if (!Save.spendMerit(gd.price)) {
      this._bmMsg = '功德不够';
      this._bmMsgT = performance.now();
      return;
    }
    Save.addBM(gd.id, 1);
    Sfx.play('event');
  },

  // ---- 模式选择（择角页已下架，开局直进；v8 赌狗四档：氪佬/普通/网贷/杠杆） ----
  openDiff(cls) {
    this._diffCls = cls;
    this._adCls = cls;
    Main.scene = 'diff';
  },

  _goldLine(ctx, text, x, y, size = 18) {            // 金玉良言体（2026-12-03 用户拍「字体放大，镶金，象征金玉良言」）：暗金描边+亮金渐变填充
    ctx.textAlign = 'center';
    ctx.font = `bold ${size}px "Microsoft YaHei", sans-serif`;
    ctx.strokeStyle = 'rgba(96,66,18,0.9)'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    const g = ctx.createLinearGradient(0, y - size, 0, y + 4);
    g.addColorStop(0, '#ffe66d'); g.addColorStop(1, '#d9a441');
    ctx.fillStyle = g;
    ctx.fillText(text, x, y);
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
      const art = Assets.modeArt[k];   // 选人立绘（右栏 74×80，缺图自动跳过走纯文字卡）
      if (art) {
        const aw = art.width || art.naturalWidth || 768, ah = art.height || art.naturalHeight || 1024;
        const s = Math.min(74 / aw, 80 / ah), dw = aw * s, dh = ah * s;
        ctx.drawImage(art, 250 + (74 - dw) / 2, y + 8 + (80 - dh) / 2, dw, dh);
      }
      ctx.textAlign = 'left';
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = ac;
      ctx.fillText(M.name, 46, y + 32);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText(M.tag, 110, y + 32);
      const stars = M.note ? (M.note.match(/^\*+/) || [''])[0] : '';   // 注脚串首的星数=说明句尾的星号数（邪修一颗/仙二代两颗，2026-12-04 用户拍）
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
      const dLines = UI.chunk(M.desc + stars, 14);   // 数字/英文一整块不拆（2026-12-07 用户拍「修」；原逐字硬切）
      dLines.forEach((t, i) => ctx.fillText(t, 46, y + 56 + i * 18));
      const ln = dLines.length;
      if (M.note) {                                      // 注脚行：* 开局送高级宝物一件 / ** 开局送三件宝物（星数在串首，渲染原样照画）；散修卡的注脚挪到礼包钮右边（x46 会压钮，2026-12-10）
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#d9b45a';
        ctx.fillText(M.note, k === 'normal' ? 172 : 46, y + 56 + ln * 18);
      }
      ctx.textAlign = 'center';
      // 普通行附新手礼包入口：右栏让给立绘，按钮挪到左下（不压立绘不压注释行）
      if (k === 'normal')
        UI.button(ctx, 46, y + 62, 118, 26, '新手礼包开局', { id: 'mode_ad', size: 10, color: '#5a4326', border: '#d9b45a' });   // 改名（2026-12-18 阿澈第1轮：原「领新手礼包」被当成领奖/充值口，点了才发现是直接开局——名字里带「开局」先把预期对齐）
      ctx.textAlign = 'left';
    });
    this._goldLine(ctx, '别人恐惧我贪婪', W / 2, 560, 18);   // 金玉良言镶金（2026-12-03 用户拍；原 11px 灰字）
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
    this._trial = this._trial || { diff: 'fanjian', cls: 'taoist', layer: 10, b1: null, b2: null, idle: true };
    Main.scene = 'trial';
  },

  drawTrial(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, T = this._trial;
    this._bg(ctx);
    this._title(ctx, '试 炼 场', 60, 24);
    ctx.textAlign = 'center';
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a94c4';
    ctx.fillText('调试入口 - 直跳任意层 - 预选转职 - 功德与最高层不落盘', W / 2, 88);
    // 难度
    ['fanjian', 'xiuluo', 'diyuy'].forEach((k, i) => {
      const on = T.diff === k;
      UI.button(ctx, 24 + i * 100, 118, 100, 30, CONFIG.DIFFS[k].name,
        { id: 'td_' + k, size: 12, color: on ? '#2a4a3a' : '#22273f', border: on ? CONFIG.DIFFS[k].color : '#3a4166' });
    });
    // 职业（道士单职业）
    ['taoist'].forEach((k, i) => {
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
    const r = Rogue.run, picks = Origins.draw3(r);
    // 刚解锁的那一档：下一局开局必出一张（解锁了得让人看见）；氪佬/DU狗本就整档起手不必保底，试炼局不消耗这次保底
    const fresh = Save.data.unlocks.fresh, freshId = Save.data.unlocks.freshId;
    let unlocked = false, unlockedId = 0;               // 这局开局有没有吃到「刚解锁必出一张」的保底：三选一屏要报一句（句子用户 2026-12-02 给「已解锁新命格」）
    if (fresh && !r.trial && r.mode !== 'whale' && r.mode !== 'lever') {
      const mh = Talents.maxHp(r);
      const ok = o => o && o.tier === fresh && (!o.modes || o.modes.includes(r.mode)) && (!o.capCut || mh > o.capCut);
      const want = ok(Origins.byId(freshId)) ? Origins.byId(freshId) : null;   // 解锁那刻掷定的那张优先（过关面板报的就是它）；查无此卡/模式不合/上限不够扣 → 退回该档随机
      if (want && picks.includes(want)) { unlocked = true; unlockedId = want.id; }
      else {
        const bag = want ? [want] : Origins.DATA.filter(o => ok(o) && !picks.includes(o));
        if (bag.length) { const c = U.pick(bag); unlocked = true; unlockedId = c.id; picks.length ? picks[picks.length - 1] = c : picks.push(c); }
      }
      Save.data.unlocks.fresh = 0; Save.data.unlocks.freshId = 0; Save.saveUnlocks();   // 保底兑现过了才清；氪佬/DU狗局不碰它，留给下一局平民（2026-12-02 起：原先氪佬/DU狗开局也会把它清掉，报过的那张就出不来）
    }
    this._draft = { picks, unlocked, unlockedId };
  },

  drawDraft(ctx) {
    UI.begin();
    const W = CONFIG.LOGICAL_W, D = this._draft;
    this._bg(ctx);
    this._title(ctx, '选择你的专属BGM提升战力', 66, 26);   // 2026-12-18 用户定稿加长版（当日先拍「选 择 你 的 B G M」后又给这句替换；原「命 格 天 定」；10 CJK+3 拉丁≈314px，360 宽居中放得下）
    ctx.textAlign = 'center';
    this._goldLine(ctx, '在我的BGM里没人能打败我', W / 2, 520, 18);   // 2026-12-18 用户亲出（原「十局九输？我即是那十分之一」）；镶金+卡区下方空白位置不动
    if (Rogue.run.mode === 'normal' && !Rogue.run.trial) {   // 卡池深浅（2026-12-19 阿澈第1轮）：三选一只抽得到已解锁的，这里报一句还锁着多少；仙二代/邪修整档挑卡不出
      const pc = Origins.poolCount('normal');
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a94c4';
      ctx.fillText(`已解锁 BGM ${pc.have}/${pc.all}`, W / 2, 98);
    }
    D.picks.forEach((o, i) => {
      const v = Origins.view(o, Rogue.run);           // 成长命格显示当前阶段（起手=绿）
      const x = 24 + i * 106, y = 118, w = 100, h = 250;
      const tc = Origins.TIER_COLOR[v.tier];
      UI.button(ctx, x, y, w, h, ' ', { id: 'origin' + i, invisible: true });
      UI.panel(ctx, x, y, w, h, { border: tc + 'aa', corner: tc, color1: '#181c32' });
      ctx.fillStyle = tc; ctx.fillRect(x + 9, y + 4, w - 18, 3);
      if (Origins.TIERS[v.tier]) {                  // 阶名只留七彩「神曲」（2026-12-18 用户拍「其他阶名不要了，直接看颜色」）；空档不画字，位置留着不动版式
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = tc;   // 阶名 10px→12px 加粗（2026-12-05 用户令「其他直接修」）
        ctx.fillText(Origins.TIERS[v.tier], x + w / 2, y + 25);
      }
      const nm = (v.name || '').split('·');
      const tierLead = nm.length >= 2 && (Origins.TIERS[v.tier] || '').indexOf(nm[0]) === 0;
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = tc;   // 名字用自己的品阶色（2026-12-02 用户令）；阶词卡顶已有，名字只画「·」后的本名并压进卡宽（原整行19px溢出卡框三连撞，2026-12-03 用户拍「字全在框外面不合适」）
      ctx.fillText(tierLead ? nm.slice(1).join('·') : v.name, x + w / 2, y + 54, 96);
      {                                               // 类别标（2026-12-15 用户拍「可融合/可成长/即战力」一词一类，原样上卡；★随波蜕变徽标退役由「可成长」顶替）
        const cat = Origins.cat(o);
        ctx.font = '10px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = cat === '可成长' ? '#ffd166' : cat === '可融合' ? '#e6eaf4' : '#6f7590';
        ctx.fillText(cat, x + w / 2, y + 76);
      }
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
      UI.chunk(v.desc, 7).forEach((t, i) => ctx.fillText(t, x + w / 2, y + 94 + i * 18));   // 数字/英文一整块不拆（2026-12-07 用户拍「修」；原逐字硬切「开局功德 +8」「0」）
      if (o.note) {                                   // 命格注释：成长规则开局就亮在卡上（2026-12-15 用户拍「成长型命格一开始注释」）
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        UI.chunk(o.note, 10).forEach((t, i) => ctx.fillText(t, x + w / 2, y + 170 + i * 14));
      } else if (Origins.cat(o) === '可融合') {        // 白卡融合进度 X/6（2026-12-15 用户拍「顶多加个1/6的提示」）：跟当前关走，关6融出七彩
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        ctx.fillText(Origins.fuseHint(Rogue.run), x + w / 2, y + 170);
      }
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText('轻触选定', x + w / 2, y + h - 12);
    });
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
    ctx.fillText('开局无重抽 - 第3波起台上见 - 关6起可花100功德重抽一次', W / 2, 400);   // 2026-12-06 用户逐字拍：原句「每清完一波，台上可花100功德重抽命格」两处不准（总台不是每波开；重抽是第 6 关起、一局一次），老周第 10 轮照着它等了六回波没见着台子
    if (D.unlocked) {                                  // 刚解锁的那一档这局开局必出一张（openDraft 记下）：金字报一句 + 那张命格的名字（品阶色）和效果（2026-12-02 用户令「打印出随机解锁的新命格和效果」）
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
      ctx.fillText('已解锁新BGM', W / 2, 440);      // 卡片底下的空地（灰字说明在 400、礼包行在 422，都别压着）；句子 2026-12-18 随 BGM 批换名词
      const uo = D.unlockedId && Origins.byId(D.unlockedId);
      if (uo) {
        ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = Origins.TIER_COLOR[uo.tier] || '#fff';
        ctx.fillText(uo.name, W / 2, 460, 320);
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
        ctx.fillText(uo.desc, W / 2, 477, 320);
      }
    }
    if (Rogue.run.adGift) {                          // 领了新手礼包：内容当场说一遍（进战斗后那条横幅排在开局提示后面，两轮盲测都没看见；2026-12-02 用户「可以说」）。句子沿用横幅原文，不另起文案
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
      ctx.fillText(`新手礼包已到账 - ${Rogue.run._adGiftItem || '装备'}已装备 - 妖物0.8倍`, W / 2, 422);
    }
    if ((Save.data._lossStreak || 0) >= 2) {          // 连败垂怜：天命照拂亮出来，别让保底白给
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
      ctx.fillText((Save.data._lossStreak || 0) >= 3
        ? '运气来了挡不住，别墅靠大海——这次妖商让你先赢（保底灵命）'
        : '时来运转 - 打多打少是个缘（三选一保底灵命）', W / 2, 384);
    }
    if (Rogue.run.mode === 'whale') {                 // 心魔誓言：仙二代自选减益换功德获取（2026-12-07 用户拍方案2；词逐条拍定【不入轮回】【百鬼夜行】【少一件】）——只此一屏可勾，选定命格那一刻随局上账，每局默认全不勾
      const V = this._vows || (this._vows = [false, false, false]);
      const VOW_DESC = ['这局不再复活', '妖物血量+50%', '开局三件带两件'];   // 钮下一行小字说明（2026-12-18 阿澈第1轮「三个自虐开关没说明不敢碰」：只看名字猜不出代价）
      ['不入轮回', '百鬼夜行', '少一件'].forEach((nm, i) => {
        UI.button(ctx, 20 + i * 108, 430, 100, 32, nm, { id: 'vow' + i, size: 12,
          color: V[i] ? '#3d4770' : '#262a3e', border: V[i] ? '#ffd166' : '#4a4f64' });   // 勾上金框（页签选中同款配色）
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = V[i] ? '#ffd166' : '#6f7590';
        ctx.fillText(VOW_DESC[i], 20 + i * 108 + 50, 430 + 46);
      });
      const gain = (V[0] ? 0.5 : 0) + (V[1] ? 0.25 : 0) + (V[2] ? 0.25 : 0);
      if (gain) {
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        ctx.fillText(`心魔誓言 - 本局功德获取 +${Math.round(gain * 100)}%`, W / 2, 498);   // 原y482被说明行占了，下移16
      }
    }
    ctx.textAlign = 'left';
  },

  clickDraft(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    Sfx.play('click');
    const D = this._draft;
    if (bid.startsWith('vow')) {                      // 心魔誓言勾选：轻触切换（2026-12-07 用户拍）
      const i = +bid.slice(3);
      const V = this._vows || (this._vows = [false, false, false]);
      V[i] = !V[i];
      return;
    }
    if (bid && bid.startsWith('origin') && D) {
      const o = D.picks[+bid.slice(6)];
      if (!o) return;
      Sfx.play('event');
      Origins.choose(Rogue.run, o.id);
      if (o.tier === 0) Rogue.run._taunt = '格局小了（凡命开局）';   // 选白命：毒奶一句
      Main.fillWhaleBag(Rogue.run);                 // 仙二代行囊塞满：launchRun 时上限还是 3 格，命格把上限扩到 4/6 格的话在这里补齐
      Main.applyHeartVows(Rogue.run, this._vows);   // 心魔誓言随局上账（不勾=无事发生；勾了这局不反悔）
      this._vows = null;                            // 用完即清：下一局 draft 默认全不勾
      Main.enterStage1();                    // 第一关入口：教学关问一次再进战斗房（2026-12-08 用户拍）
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

  // （参悟屏 2026-12-02 退役：命格/天赋改「打过关底妖王逐档解锁」，见 Save.tierOpen；功德只剩命格重抽一个用途）

  _heroSpr() {                                        // 阵亡过场主角：只有散修变白色阿飘（2026-12-09 用户拍「只有散修是变成阿飘的，其他两个不变」）；仙二代/邪修仍用本尊立绘 → 单位版 → 老道士豆丁兜底
    const m = Main._lastMode;
    const ghost = m === 'normal' && Assets.modeArt && Assets.modeArt.ghost;
    const key = ghost ? 'ghost' : m;
    const art = ghost || (m && Assets.modeArt && Assets.modeArt[m]);
    if (art) {
      this._heroSprM = this._heroSprM || {};
      if (!this._heroSprM[key]) {
        const iw = art.naturalWidth || art.width || 480, ih = art.naturalHeight || art.height || 640;
        const s = 76 / ih;                            // 逻辑高 76：飘过 1.9 倍画 ≈144px 存在感
        this._heroSprM[key] = Pixel.wrapSprite(art._bm || art, null, iw * s, ih * s);
      }
      return this._heroSprM[key];
    }
    return (m && Assets.modeUnit && Assets.modeUnit[m]) || Pixel.sprites['taoist'];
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
    const wx = (t / 1000 * 34) % (W + 220) - 110;     // 白色阿飘缓缓飘向右方，出画再从左侧飘入
    const bob = Math.sin(t / 280) * 6;
    const footY = roadY + 118 + bob;                  // 离地悬空飘行，头顶光环完整让开结算面板下沿
    ctx.fillStyle = 'rgba(200,230,255,0.14)';         // 淡白魂雾微影
    ctx.beginPath(); ctx.ellipse(wx, roadY + 128, 22 - bob * 0.4, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.globalAlpha = 0.86 + 0.08 * Math.sin(t / 320);
    ctx.translate(wx, footY);
    ctx.rotate(Math.sin(t / 440) * 0.05);
    Pixel.drawSprite(ctx, this._heroSpr(), 0, 0, 1.9, 0);
    ctx.restore();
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
    const spr = this._heroSpr();
    const cyc = (t / 10) % (H + 200);                    // 缓缓升天，出画即换下一个
    const y = H + 80 - cyc;
    const x = 180 + Math.sin(t / 500) * 10;
    ctx.save();
    ctx.globalAlpha = 0.88 + 0.08 * Math.sin(t / 300);
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t / 700) * 0.12);
    Pixel.drawSprite(ctx, spr, 0, 0, 1.9, 0);
    ctx.restore();
    if (!(Main._lastMode === 'normal' && Assets.modeArt && Assets.modeArt.ghost)) {   // 散修阿飘图自带光环；仙二代/邪修本尊立绘仍补画光环
      ctx.save();
      ctx.translate(x, y - 34);
      ctx.strokeStyle = 'rgba(255,214,102,0.75)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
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
    const spr = this._heroSpr();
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
      Pixel.drawSprite(ctx, this._heroSpr(), 0, 0, scale, 0);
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
      flavor.push('妖王："斗帝？已经很久没人这么叫我了。"');
      flavor.push('伟大，无需多言');
    }
    if (S.cashout && S.layer < 5) flavor.push('妖商嘀咕：格局小了');
    if (!S.win && !S.retry && st.paid != null) {
      if (st.paid <= 10) flavor.push('这是一个从零到负数的故事');            // 拟股喵喵开场白：负债人生
      if (Rogue.run && Rogue.run._waveBet && !S.cashout) flavor.push('问你赢了输了——你说悟了');   // 收手屏标题已喊「悟了」，不再重复一遍（2026-12-10 修双现）
      // 战绩评级行（关灯吃面）+输家嘲讽三连已删（用户令：抢死亡大标题的注意力，多余）
    }
    const tal = (S.talents || []).filter(e => e && e.t);   // 坏编号兜底：查不到心法的条目不画，别让整屏画到一半断掉、按钮全没（2026-12-01 实测）
    const talEq = (S.equip || []).filter(e => e && e.it);
    const nTal = tal.length, nEq = talEq.length;
    const nMisc = (S.gongfa && S.gongfa.length ? 1 : 0) + (S.items && S.items.length ? 1 : 0) + (S.newCodex && S.newCodex.length ? 1 : 0) + (S.unlocked ? 2 : 0) + (S.unlockedTalent ? 2 : 0);   // 解锁那档占两行一块：金字一句 + 那张卡（命格一块、心法一块）
    const talH = nTal > 5 ? Math.ceil(nTal / 4) * 16 : nTal ? nTal * 17 : 15;   // 超过5条打包写×数字（用户定），否则屏幕装不下
    // 解锁预告 + 卡池深浅只对散修出（2026-12-19 阿澈第1轮：主留存钩子「打过关底妖王逐档解锁新BGM」第一小时够得到却没人知道有奖）：仙二代/邪修开局整档挑卡不看解锁（draw3），写了反而对不上
    const poolRun = !!Rogue.run && Rogue.run.mode === 'normal' && !Rogue.run.trial;
    const nextTier = poolRun ? Save.nextBossTier(Rogue.run) : null;
    const poolH = poolRun ? (nextTier ? 18 : 0) + 16 : 0;
    let contentH = (!S.retry && !S.win && !S.cashout && st.paid != null ? 21 : 42) + flavor.length * 18   // 只有纯死亡屏（无重打）是「倒在了」一行；重打屏还多一行「本局功德 +0」，要按两行算——原先按一行算，面板矮 21px，末尾的功法/行囊行被挤掉（2026-12-01 实测）     // 正账 + 梗行
      + 18 + talH                                                                    // 心法节
      + 18 + (nEq ? Math.min(nEq, 4) * 16 + (nEq > 4 ? 15 : 0) : 15)                 // 装备节
      + nMisc * 16
      + (S.death && S.killer ? 18 : 0)                                              // 凶手行占位（2026-12-18 阿澈第1轮，画在「倒在了」下面）
      + poolH;                                                                      // 解锁预告一行 + 卡池计数一行（排在清单最末：面板挤时先让位的是它们，不动原有内容）
    const h = Math.max(300, Math.min(400, 96 + contentH + 58));   // 面板随内容伸缩：空屏不空转，满屏截断兜底
    UI.panel(ctx, x, y, w, h, { border: S.win ? '#4a9a6a' : S.cashout ? '#9a8a4a' : '#9a4a5a', corner: S.win ? '#66cc88' : S.cashout ? '#e8d9a0' : '#ff8a9a' });
    ctx.textAlign = 'center';
    const md = !S.win && !S.cashout && Rogue.run ? CONFIG.ROGUE.MODES[Rogue.run.mode] : null;
    const seaTier = !!md && Rogue.run.mode === 'lever' && (Rogue.run.merit || 0) >= -99;   // 沉海档（爬得到-99，含转正上岸）：上岸梗池，天台档走老池（注意此处 md 是 MODES 对象不是模式名）
    const dl = md ? (S._dl || (S._dl = U.pick(seaTier && md.deathLinesSea ? md.deathLinesSea : md.deathLines || [md.deathLine]))) : null;   // 失败标题按档随机抽（沉海/天台两池分家），钉在本屏结算对象上（每帧重画不闪换）
    ctx.font = (dl || S.blownUp) ? 'bold 19px "Microsoft YaHei", sans-serif' : 'bold 26px "Microsoft YaHei", sans-serif';
    ctx.save();
    ctx.shadowColor = S.win ? 'rgba(46,204,113,0.5)' : S.cashout ? 'rgba(232,217,160,0.4)' : 'rgba(255,107,129,0.5)'; ctx.shadowBlur = 12;
    ctx.fillStyle = S.win ? '#2ecc71' : S.cashout ? '#e8d9a0' : '#ff6b81';
    const title = S.win ? '大的要来了' : S.cashout ? '问你赢了输了，你说悟了'
      : S.blownUp ? '爆仓了 - 剩余不够10条命'
      : dl || U.pick(['将结局逆转吧！', '输了不要紧，悟了就是赚了']);   // 兜底也上赌博梗，「力尽身陨」退役（用户点破）；爆仓线用自己的死题（杠杆书专属）
    const titleMaxW = w - 24;
    if (ctx.measureText(title).width <= titleMaxW) {
      ctx.fillText(title, W / 2, y + 46);
    } else {
      // 挽联一行放不下（DU狗「不是修仙害了你，是这个乱世害了你啊」17 字≈323px，面板只有 300）：按标点折成两行；折不成两行就横向压进面板
      const parts = title.match(/[^，、；。：？！]*[，、；。：？！]*/g).filter(Boolean);
      let l1 = '', l2 = '';
      for (const p of parts) { if (!l2 && ctx.measureText(l1 + p).width <= titleMaxW * 0.62) l1 += p; else l2 += p; }
      if (l1 && l2 && ctx.measureText(l2).width <= titleMaxW) { ctx.fillText(l1, W / 2, y + 34); ctx.fillText(l2, W / 2, y + 58); }
      else ctx.fillText(title, W / 2, y + 46, titleMaxW);
    }
    ctx.restore();
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    if (S.win) { ctx.fillStyle = '#ffe66d'; ctx.fillText('十局九输？你就是那十分之一', W / 2, y + 72); }   // 收手屏副标题「老实修炼，很枯燥吧？」已删（用户拍板：与怂恿弹窗「老实修仙」撞车，一张屏不重张大嘴）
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
      if (S.win) line(`终局大奖+${st.paid - st.base - st.keep} - 带走+${st.base + st.keep} → 功德+${st.paid}`);   // 头奖从实账取数（2026-12-10 修：写死150，邪修×3=450 屏面算术对不平）；存款并入功德（用户定）：账行只留两个数名，构成盘缠/四成不展示
      else if (S.cashout) line(`带走+${st.base + st.keep} → 功德+${st.paid}`);
    } else line(`本局功德 +${S.merit != null ? S.merit : 0}（已存）`);
    line(`${S.death ? '倒在了' : '走到了'}第 ${S.layer} 层 - 第 ${S.wave != null ? S.wave : '?'} 波 - Lv.${S.lv} - 斩妖 ${S.kills}`);   // 活着收手/通关不说「倒在」（盲测赵姐：我人没死怎么就倒了）
    if (S.death && S.killer) {                                        // 凶手上屏（2026-12-18 阿澈第1轮「两次死都不知道被谁碰」：掉命浮字秒死时被结算屏盖掉，这里补它够不到的场景）；行高已算进 contentH
      line(`碰死你的是：${S.killer}`, '#ff8a9a', F12B, 18);
    }
    // 梗行（上面已攒好）：给心法/装备两节留足位置，有富余才上，装不下从尾砍
    const reserve = 18 + talH + 18 + 18 + Math.min(nEq, 4) * 16 + 15;
    while (flavor.length && cy + reserve > BOT) flavor.pop();
    flavor.forEach(t => line(t, '#8a94c4', '13px "Microsoft YaHei", sans-serif', 18));
    // 本局心法：5条以内两列细排（名+词条）；超过5条直接「名×数字」打包，一行塞4个
    line('本局心法：', '#8a94c4', F12B, 18);
    if (nTal > 5) {
      for (let i = 0; i < nTal; i += 4) {
        line(tal.slice(i, i + 4).map(e => `${e.t.name}×${e.n}`).join('、'), '#a8b3d8', F12, 16);
      }
    } else if (nTal) {
      tal.forEach(e => {
        if (cy > BOT) return;
        ctx.font = F12; ctx.fillStyle = '#a8b3d8';
        ctx.fillText(`${e.t.name} ×${e.n}`, W / 2 - 64, cy, 104);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#6f7590';
        ctx.fillText(e.t.desc, x + 152, cy, w - 172);   // 词条列从名字格右缘(168)外起笔，留固定间隔（用户点破两列挤一起）
        ctx.textAlign = 'center';
        cy += 17;
      });
    } else line('（无）', '#6f7590', F12, 15);
    // 装备宝物（死时穿在身上的才算「获得的」）：一件一行，多则截断报数
    line('装备宝物：', '#ffd166', F12B, 18);
    if (talEq.length) {
      talEq.slice(0, 4).forEach(e => line(`${Equip.SLOTS[e.slot] || e.slot}·${e.it.name}`, '#ffd166', F12, 16));
      if (talEq.length > 4) line(`……等 ${talEq.length - 4} 件`, '#6f7590', F12, 15);
    } else line('（无）', '#6f7590', F12, 15);
    // 功法 / 剩余道具 / 新录图鉴：有位置就上
    if (S.gongfa && S.gongfa.length) {
      const g = S.gongfa.slice(0, 2).join('、') + (S.gongfa.length > 2 ? ` 等${S.gongfa.length}门` : '');
      line('功法：' + g, '#c8a2ff', F12, 16);
    }
    if (S.items && S.items.length) {
      line('行囊还剩：' + S.items.slice(0, 3).join('、') + (S.items.length > 3 ? ` 等${S.items.length}件` : ''), '#ffd166', F12, 16);
    }
    if (S.newCodex && S.newCodex.length) {            // 死亡即进展：本局新录图鉴
      const more = S.newCodex.length > 3 ? ` 等${S.newCodex.length}条` : '';
      line('新收进图鉴：' + S.newCodex.slice(0, 3).map(e => e.name).join('、') + more, '#c8a2ff', F12, 16);
    }
    if (S.unlocked) {                                  // 本局打过关底妖王新解锁一档（finishRun 带 unlocked）：金字一句（句子用户 2026-12-02 给）+ 掷定的那张卡（名字品阶色 + 效果，用户令）；心法同样一块（用户「解锁都提示」）
      line('已解锁新BGM', '#ffd166', F12B, 16);
      const uo = S.unlockedId && Origins.byId(S.unlockedId);
      if (uo && cy <= BOT) {
        UI.richLine(ctx, [{ text: uo.name + ' - ', color: Origins.TIER_COLOR[uo.tier] || '#fff', font: F12B }, { text: uo.desc, color: '#c9cede', font: F12 }], W / 2, cy, w - 24);
        cy += 16;
      }
    }
    if (S.unlockedTalent) {
      const ut = Talents.byId(S.unlockedTalent);
      line('已解锁新心法', '#ffd166', F12B, 16);    // 同句换名词
      if (ut && cy <= BOT) {
        UI.richLine(ctx, [{ text: (ut.cls ? `${Talents.CLS_TAG[ut.cls]}·${ut.name}` : ut.name) + ' - ', color: Talents.TIER_COLOR[ut.tier] || '#fff', font: F12B }, { text: ut.desc, color: '#c9cede', font: F12 }], W / 2, cy, w - 24);
        cy += 16;
      }
    }
    if (poolRun) {                                      // 解锁预告（下一档差哪个妖王）+ 卡池深浅（已解锁几张/共几张）：放在清单最末、按钮正上方——决定「再来一把」之前最后读到的一句
      if (nextTier) line(`打过第 ${nextTier[0]} 关妖王 - 解锁新BGM`, '#ffd166', F12B, 18);
      const pc = Origins.poolCount('normal');
      line(`已解锁 BGM ${pc.have}/${pc.all}`, '#8a94c4', F12, 16);
    }
    if (S.retry) {
      UI.button(ctx, x + 24, y + h - 46, 124, 36, '我命由我不由天', { id: 'retryRoom', color: '#1f6f43', border: '#7fce9e', size: 12 });
      UI.button(ctx, x + 156, y + h - 46, 124, 36, '认命', { id: 'toMenu', color: '#4a4480' });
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
