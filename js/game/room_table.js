// ============================================================
// 结算界面与读狗押局（waveask 弹窗）：自 room.js 拆出（2026-11-27 整理批 B）
// 范围：挑宝带走 / 猜一把 / 直接买断 / 命上桌搏命局 / 品质提升 / 香火重抽——
//       普通档台面与读狗押局台面的全部交互(_waveAskClick)与绘制(_drawWaveAsk)
// 形式：RoomScene 类体在 room.js，本文件 Object.assign 原型续写；
//       加载顺序必须晚于 room.js（index.html 已排好，勿动）。
// 注意：v9 关间卡死系统（清场门牌）已随门牌一并清光（2026-11-28），
//       本文件的 modal.cards 牌局是全库唯一 card 系统。
// ============================================================
const TABLE_RULES = '台面规矩 - 揭盖猜大小，猜对了，宝物归你。不想猜，按标价直接买走。猜错了：宝物退回摊主，出的那条命不退，功德再扣20%（至少10）。一个结算界面只许赢一件。';   // 规矩教学记账键（tipSeen 按全文存档，改一字=人人重教一遍，勿轻动）
const LEVER_BET_FOLD = 'leverBetFold';              // 赌桌折叠记账键（2026-12-11 用户拍「三钮主面+赌桌折叠」）：tipsSeen 按键存档（非规矩那种按全文），键在=点过收起或离开过总台，此后总台赌桌默认收起；键不在=本存档头一回见总台，展开教一遍

Object.assign(RoomScene.prototype, {
  // ---------- 读狗押局（lever 台面牌局，拍板§三之二）：一切牌局按钮必须玩家手点，托管永不代点 ----------
  _cardDeal(kind, extra) {                            // 开一把：先掷输赢（默认五五开，翻倍邀局45%）再按输赢发两张不重复的牌——牌面永远和判定自洽
    let mine = U.randInt(1, 13), dl = U.randInt(1, 13);
    while (dl === mine) dl = U.randInt(1, 13);
    const rate = (extra && extra.winRate != null) ? extra.winRate : 0.5;
    const win = Math.random() < rate;
    if ((mine > dl) !== win) { const t = mine; mine = dl; dl = t; }
    return Object.assign({ kind, stage: 'deal', t: 0, win, mine, dl }, extra || {});
  },

  _cardTick(dt) {                                     // 翻牌节奏：牌背0.35s → 翻面比点0.5s → 出结果（结算在进 done 那一刻落账）
    const c = this.modal.cards;
    c.t += dt;
    if (c.stage === 'deal' && c.t >= 0.35) { c.stage = 'reveal'; c.t = 0; }
    else if (c.stage === 'reveal' && c.t >= 0.5) { c.stage = 'done'; this._cardResolve(c); }
  },

  _cardResolve(c) {
    const M = this.modal, r = Rogue.run;
    if (c.kind === 'item') {                          // 猜一把：赢=货到手；输=货退庄家+开局扣的1心照扣+本波功德-20%
      if (c.win) {
        M.stake = { item: c.item, raises: 0 };
        M.wonItem = true;                             // 同一结算界面只许赢一件（carry 槽只有一格）
        if (Origins.has(r, 'hongyun')) {              // 鸿运当头：奖励宝物×2——第二件同层另掷，两件当场生效，见好就收时二选一落袋
          M.stake.extra = Equip.roll(r.layer + 2, r);
          Equip.putOn(r, c.item);
          Equip.putOn(r, M.stake.extra);
          this.float('鸿运当头 - 宝物×2 当场生效', '#ffd166', 180, this.mapY + 144, 13);
        }
        Sfx.play('chest');
        this.float(`你的牌大 - 【${c.item.name}】到手`, '#ffd166', 180, this.mapY + 120, 13);
      } else {
        M.opts.splice(c.idx, 1);                      // 该件从台面消失（退回庄家）
        const pen = Math.max(10, Math.ceil(Math.max(0, CONFIG.meritEarned(r)) * 0.2));   // 已赚功德-20%（至少10）：规矩句写的「功德再扣20%」是玩家对自己已赚的20%——原先用|r.merit|×0.2，邪修-99999底盘下输了猜一把=当场扣约2万功德（12-15 高手机器人试玩前核实代码时发现，散修/仙二代 meritEarned=merit 行为不变）
        r.merit -= pen;
        Sfx.play('lose');
        this.float('输了 - 宝物退回，白扣1条命', '#ff6b81', 180, this.mapY + 120, 12);
        this.float(`摊主扣走功德 -${pen}`, '#ff9f6b', 180, this.mapY + 144, 12);
      }
    } else if (c.kind === 'raise') {                  // 加注抬阶：赢=品阶+1重掷词条；输=心白扣，货还在手（品阶不降）
      if (c.win) {
        M.stake.item = Equip.raiseTier(M.stake.item, r.layer);
        M.stake.raises++;
        if (Origins.has(r, 'hongyun')) Equip.putOn(r, M.stake.item);   // 鸿运当头：抬的是上身第一件，同步换装
        Sfx.play('levelup');
        this.float(`品质提升到${Equip.TIERS[Math.min(M.stake.item.tier, 4)]} - 【${M.stake.item.name}】`, '#c8a2ff', 180, this.mapY + 120, 13);
      } else {
        Sfx.play('lose');
        this.float('输了 - 白扣1条命，宝物还在', '#ff9f6b', 180, this.mapY + 120, 12);
      }
    } else if (c.kind === 'allin') {                  // 翻倍邀局（2026-12-01）：出一半命，赢翻倍且超出上限同步涨寿命上限，输扣半
      if (c.win) {
        const after = r.hp + 2 * c.N, mh = Talents.maxHp(r);
        if (after > mh) r.maxHpBonus += (after - mh);
        r.hp = after;
        Sfx.play('levelup');
        this.float(`翻倍邀局 - 赢 - +${c.N}条命`, '#ffe66d', 180, this.mapY + 120, 13);
      } else {
        Sfx.play('hurt');
        this.float(`翻倍邀局 - 输 - 支付${c.N}条命`, '#ff6b81', 180, this.mapY + 120, 13);
      }
    } else {                                          // 心上桌：赢变2N心（净+N），输归零（开局已扣N）
      if (c.win) { r.hp = Math.min(Talents.maxHp(r), r.hp + 2 * c.N); Sfx.play('heal'); this.float(`搏命局 - 赢 - +${c.N}条命`, '#7de89a', 180, this.mapY + 120, 12); }
      else { Sfx.play('hurt'); this.float(`搏命局 - 输 - 支付${c.N}条命`, '#ff6b81', 180, this.mapY + 120, 12); }
    }
  },

  _carryWrite(it) {                                   // 落袋=写入收手挑宝的 carry 槽（Save+localStorage 双写，沿用现有语义，下局开局自动上身）
    Save.data._carry = it;
    try { localStorage.setItem('zyz_carry', JSON.stringify(it)); } catch (e) { /* 隐身模式等写不进就算了 */ }
  },

  _leverTableClick(M, bid) {                          // 返回 true=已消费；被锁的钮点不到（置灰），这里再挡一道
    const r = Rogue.run;
    if (bid === 'wa_payoff') {                        // 功德两清（用户拍 2026-12-11）：本局已赚功德≥250 且本局未用过→此后每波透支利息不再扣（递增后的也归零）。即时结算档：当场扣功德当场生效（已赚口径=净功德减 -99999 底盘，2026-12-11 集成修正）
      const cost = CONFIG.ROGUE.LEVER_PAYOFF_COST;
      if (r._leverPayoff || CONFIG.meritEarned(r) < cost) return true;
      r.merit -= cost;
      r._leverPayoff = true;
      Sfx.play('chest');
      this.float(`功德两清 -${cost}`, '#ffd166', 180, this.mapY + 120, 13);
      this.float('两清 - 之后不再扣命', '#7de89a', 180, this.mapY + 144, 13);   // 成交浮字逐字（横线分隔，一行一条）
      return true;
    }
    if (bid.startsWith('stake_') || bid.startsWith('buy_')) {   // 猜一把 / 直接买断：同一台面只许赢一件，赢过/买过全灰
      const i = +bid.slice(bid.startsWith('stake_') ? 6 : 4);
      const it = M.opts[i];
      if (!it || M.cards || M.stake || M.wonItem) return true;
      if (bid.startsWith('stake_')) {                 // 猜一把：开局先扣1心
        if (r.hp < 2) return true;                    // 扣心底线：押完必须剩1心
        r.hp -= 1;
        M.cards = this._cardDeal('item', { item: it, idx: i });
        Sfx.play('event');
      } else {                                        // 直接买断：不开牌，付心直接落袋
        const cost = Equip.BUYOUT_HEARTS[Math.min(it.tier, Equip.BUYOUT_HEARTS.length - 1)];
        if (r.hp < cost + 1) return true;
        r.hp -= cost;
        M.opts.splice(i, 1);
        M.wonItem = true;
        this._carryWrite(it);
        Sfx.play('chest');
        this.float(`付${cost}条命 - 【${it.name}】到手`, '#ffd166', 180, this.mapY + 120, 12);
      }
      return true;
    }
    if (bid === 'allin_go') {                         // 翻倍邀局：DU狗非闸总台波（5/10/20/25）每台限一次，出一半命45%赢翻倍
      if (M.cards || M.stake || M.gate || ![5, 10, 20, 25].includes(r.wave) || r._allinWave === r.wave || r.hp < 4) return true;
      const N = Math.max(2, Math.floor(r.hp / 2));
      r.hp -= N;
      r._allinWave = r.wave;
      M.cards = this._cardDeal('allin', { N, winRate: 0.45 });
      Sfx.play('event');
      return true;
    }
    if (bid.startsWith('heart_')) {                   // 心上桌：三档注，每台最多三把，永远留1心
      const N = +bid.slice(6);
      if (M.cards || M.stake || M.tablePlays >= CONFIG.ROGUE.LEVER.TABLE_PLAY_MAX || r.hp < N + 1) return true;
      r.hp -= N;
      M.tablePlays++;
      M.cards = this._cardDeal('heart', { N });
      Sfx.play('event');
      return true;
    }
    if (bid === 'bagIt') {                            // 携宝转世重开（旧称见好就收，2026-12-03 用户拍改叫）：手货落袋（carry 槽），牌局台收场重开新局；鸿运当头先进二选一
      if (!M.stake || (M.cards && M.cards.stage !== 'done')) return true;
      if (M.stake.extra && !M.stake.picking) {
        M.stake.picking = true;
        return true;
      }
      this._carryWrite(M.stake.item);
      this.float(`携宝转世重开 - 【${M.stake.item.name}】下局上身`, '#ffd166', 180, this.mapY + 120, 12);
      Sfx.play('chest');
      M.stake = null; M.cards = null;
      return true;
    }
    if (bid === 'pickA' || bid === 'pickB') {         // 鸿运当头二选一：带走选中件，另一件局末消失（两件本局都已生效）
      if (!M.stake || !M.stake.extra) return true;
      const it = bid === 'pickA' ? M.stake.item : M.stake.extra;
      this._carryWrite(it);
      this.float(`携宝转世重开 - 【${it.name}】下局上身`, '#ffd166', 180, this.mapY + 120, 12);
      Sfx.play('chest');
      M.stake = null; M.cards = null;
      return true;
    }
    if (bid === 'raiseIt') {                          // 加注抬阶：再扣1心开一把，赢则品阶+1（最多连抬两次）
      if (!M.stake || M.stake.raises >= CONFIG.ROGUE.LEVER.RAISE_MAX || (M.cards && M.cards.stage !== 'done')) return true;
      if (r.hp < 2) return true;
      r.hp -= 1;
      M.cards = this._cardDeal('raise', {});
      Sfx.play('event');
      return true;
    }
    if (bid === 'cardDone') {                         // 知道了/继续：收牌局面（无手货时；有手货只走落袋/抬阶）
      if (M.stake || !M.cards || M.cards.stage !== 'done') return true;
      M.cards = null;
      return true;
    }
    return false;
  },

  // ---------- 读狗押局绘制（lever 总台专属；普通档台面在 draw() 原样不动） ----------
  _playCard(ctx, x, y, w, h, v, faceUp, tag) {        // 像素小牌：牌背织纹 / 牌面点数（A~K 四花色，红黑二色）
    ctx.fillStyle = faceUp ? '#f2ecd8' : '#3d4368';
    ctx.strokeStyle = '#8a7a4a'; ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, w, h); ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (!faceUp) {                                    // 牌背：内框+菱心
      ctx.strokeStyle = '#565f8c'; ctx.lineWidth = 1;
      ctx.strokeRect(x + 5.5, y + 5.5, w - 11, h - 11);
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y + 15); ctx.lineTo(x + w / 2 + 12, y + h / 2);
      ctx.lineTo(x + w / 2, y + h - 15); ctx.lineTo(x + w / 2 - 12, y + h / 2);
      ctx.closePath(); ctx.strokeStyle = '#d9b45a'; ctx.stroke();
    } else {
      const rank = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][v - 1];
      const suit = ['♠', '♥', '♣', '♦'][v % 4];
      ctx.fillStyle = (v % 4 === 1 || v % 4 === 3) ? '#c0392b' : '#232741';
      ctx.textAlign = 'left';
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.fillText(rank + suit, x + 5, y + 14);
      ctx.textAlign = 'center';
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
      ctx.fillText(rank + suit, x + w / 2, y + h / 2 + 18);
    }
    ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd'; ctx.textAlign = 'center';
    ctx.fillText(tag, x + w / 2, y + h + 12);
  },

  _drawLeverTable(ctx, M, r) {                        // 读狗总台：主面三件事（挑宝区/邪门·见好双钮/赌桌折叠钮）+ 闸口原位原样 + 赌桌五件收折叠（2026-12-11 用户拍「三钮主面+赌桌折叠」）
    const W = CONFIG.LOGICAL_W, w = 340, x = (W - w) / 2;
    const gate = M.gate;
    const canRedraw = !gate && !r.originRerolled && r.layer >= CONFIG.diffOf(r).redrawAt;
    const hasAllin = !gate && [5, 10, 20, 25].includes(r.wave);   // 翻倍邀局：DU狗非闸总台波出现（不挤闸波高度）
    const payoffOn = !r._leverPayoff && r.layer >= 6;             // 功德两清（用户拍 2026-12-11）：关6 起总台亮一次性档（用后档位消失；重开新局重置）——头一张能买的是波20 总台（关6=波16-18，波15 那张台还在关5）。
    // 不提前到每个总台：2026-12-11 曾提前（当时怕玩家活不到关6），12-13 撤回——电池里假人在第 3 波总台 8/8 局就买得起，买了整局利息为零，邪修的透支成了开头交 250 功德了事；前 5 波免息已经管了前期
    const lock = !!M.cards;                           // 牌局进行中（含手货收尾）：台面其余按钮全部置灰
    const n = Math.min(1, M.opts.length);             // 单项选择台（2026-12-09 用户拍「只亮一件」）：台面只摆一件货，其余不上桌
    const expanded = !Save.tipSeen(TABLE_RULES) || !!M.showRules;   // 没读过规矩=整版亮着教一遍（点「收起」才记账，2026-12-09 修首帧闪收）；读过=默认收起
    const betOpen = !Save.tipSeen(LEVER_BET_FOLD) || !!M.showBet;   // 赌桌折叠：本存档头一回见总台=展开教一遍；点过收起或离开过总台（leverBetFold 记账）=此后默认收起；M.showBet=本台手点展开（折叠钮永远可点，对齐规矩块「展开态永远画收起钮」前科）
    const hdr = expanded ? 116 : 56;
    const betH = betOpen ? 46 + (payoffOn ? 46 : 0) + (hasAllin ? 46 : 0) + 48 + (canRedraw ? 48 : 0) : 0;   // 赌桌五件（搏一把/两清/邀局/下波翻倍/重抽）只在展开态画，高度按折叠/展开两态各算各的——折叠态不留大白边、展开态不溢面板
    const h = hdr + n * 56 + betH + 58 + (gate ? 76 : 0) + 34 + 12;
    const y = Math.max(24, (CONFIG.LOGICAL_H - h) / 2 - 8);
    UI.panel(ctx, x, y, w, h, { border: gate && !M.gatePaid ? '#9a4a5a' : '#9a8a4a', corner: '#e8d9a0', color1: '#181c32' });
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
    const stgN = CONFIG.stageTitle(r.layer, r.mode);   // 结算界面标题带关名（2026-11-30；平民/DU狗分流）
    ctx.fillText(stgN && stgN.name ? `关${r.layer} ${stgN.name} - 第 ${r.wave} 波清完了` : `第 ${r.wave} 波清完了`, W / 2, y + 28);
    if (expanded) {
      UI.button(ctx, x + w - 58, y + 12, 46, 22, '收起', { id: 'wa_rules', size: 10, color: '#2b3050', border: '#9aa8dd' });   // 展开态永远给收起钮（首秀教学与手点展开共用；漏画=用户收不回去，2026-12-09 实机抓到）
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd';
      ctx.fillText('想明白修仙的意义吗？', W / 2, y + 48);
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';   // 押局规矩（2026-11-27 用户逐字拍板四行，原句未动只收进折叠）
      ctx.fillText('揭盖猜大小，猜对了，宝物归你。', W / 2, y + 66, w - 24);
      ctx.fillText('不想猜，按标价直接买走。', W / 2, y + 80, w - 24);
      ctx.fillText('猜错了：宝物退回摊主，出的那条命不退，功德再扣20%（至少10）。', W / 2, y + 94, w - 24);
      ctx.fillText('一个结算界面只许赢一件。', W / 2, y + 108, w - 24);
    } else {
      UI.button(ctx, x + w - 58, y + 12, 46, 22, '规矩', { id: 'wa_rules', size: 10, color: '#2b3050', border: '#9aa8dd' });   // 整版规矩收进这颗钮（词待用户过目）
    }
    let cy = y + hdr;
    if (M.opts.length) {                            // 挑宝区（单项选择，2026-12-09 用户拍「只亮一件不要就走出口」）：摊主只摆一件，猜/买二选一
      if (M._show == null) M._show = U.randInt(0, M.opts.length - 1);   // 摆哪件开局定死，不逐帧重掷
      const it = M.opts[M._show];
      const cost = Equip.BUYOUT_HEARTS[Math.min(it.tier, Equip.BUYOUT_HEARTS.length - 1)];
      ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#e6eaf4';
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.fillText(`${it.name} - ${Equip.SLOTS[it.slot] || it.slot}`, W / 2, cy + 12);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
      ctx.fillText(Equip.affixText(it), W / 2, cy + 27, w - 40);
      UI.button(ctx, x + 12, cy + 32, 150, 24, '猜一把 - 赢了白拿', { id: 'stake_' + M._show, size: 11, enabled: !lock && !M.wonItem && r.hp >= 2, color: '#7a4a2a', border: '#d9b45a' });
      UI.button(ctx, x + w - 162, cy + 32, 150, 24, `一口价 ${cost}条命`, { id: 'buy_' + M._show, size: 11, enabled: !lock && !M.wonItem && r.hp >= cost + 1, color: '#4a4480' });
      cy += 56;
    }
    if (betOpen) {                                    // 赌桌五件只在展开态画（2026-12-11 折叠拍）：相对顺序=原台面（搏一把→两清→邀局→下波翻倍→重抽，前三在此、后二在闸口后）
      {   // 搏一把（2026-12-09 用户拍「折成一颗」）：固定出1条命，赢翻倍输赔光，每个台面最多三把
        UI.button(ctx, x + 90, cy + 2, w - 180, 26, '搏一把 - 出1条命', { id: 'heart_1', size: 12, enabled: !lock && M.tablePlays < CONFIG.ROGUE.LEVER.TABLE_PLAY_MAX && r.hp >= 2, color: '#6d4a2f', border: '#ff9f6b' });
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText('赢翻倍，输赔光 - 每个结算界面最多三把', W / 2, cy + 38, w - 24);
        cy += 46;
      }
      if (payoffOn) {                                 // 功德两清（用户拍 2026-12-11）：一次性结清后续透支利息（递增后的也归零）——即时结算档，对齐「搏一把·出1条命」的 名称·代价 格式；功德不够照透支回血丹灰钮先例注一句
        const cost = CONFIG.ROGUE.LEVER_PAYOFF_COST;
        const afford = CONFIG.meritEarned(r) >= cost;   // 已赚口径（邪修净功德恒负=底盘人设，判定看本局赚的）
        UI.button(ctx, x + 90, cy + 2, w - 180, 26, `功德两清·功德${cost}`, { id: 'wa_payoff', size: 12, enabled: afford && !lock, color: '#5a4326', border: '#d9b45a' });
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = afford ? '#8f96b3' : '#6f7590';
        ctx.fillText(afford ? '之后每波不再扣命 - 本局一次' : '功德不够', W / 2, cy + 38, w - 24);
        cy += 46;
      }
      if (hasAllin) {                                 // 翻倍邀局：庄家特邀出一半命，45%翻倍（超上限照涨）
        const done = r._allinWave === r.wave;
        const halfN = Math.max(2, Math.floor(r.hp / 2));
        UI.button(ctx, x + 22, cy + 2, w - 44, 26, done ? '本波翻倍邀局已结' : `翻倍邀局 - 出一半命（${halfN}条）`, { id: 'allin_go', enabled: !lock && !done && r.hp >= 4, size: 11, color: '#7a2234', border: '#ff6b81' });
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff9f9f';
        ctx.fillText('赢翻倍，输扣半', W / 2, cy + 38, w - 24);
        cy += 46;
      }
    }
    UI.button(ctx, x + 12, cy + 4, 154, 34, '邪门外道', { id: 'wa_go', enabled: !(gate && !M.gatePaid) && !lock, color: '#1f6f43', border: '#7fce9e', size: 13 });
    UI.button(ctx, x + w - 166, cy + 4, 154, 34, '见好就收', { id: 'wa_cash', enabled: !lock, color: '#4a4480', size: 13 });
    ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
    ctx.fillText('妖气+1 - 奖励更多，也更危险', x + 89, cy + 50, 160);
    ctx.fillText(`带走40% - 最多${CONFIG.ROGUE.KEEP_CAP * Rogue.leverMult(Rogue.run)}`, x + w - 89, cy + 50, 160);
    cy += 58;
    if (gate) {                                     // 闸口区（读狗×3闸费照旧；牌局进行中同置灰）
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff6b81';
      ctx.fillText('此山是我开', W / 2, cy + 12);
      const pledgeCost = Math.max(1, Math.round(Talents.maxHp(r) * CONFIG.ROGUE.PLEDGE_PCT));
      const canPledge = !M.gatePaid && r._pledgeLeft > 0 && r.hp > pledgeCost + 1;   // 读狗总台：半价也赊账，功德深浅不论（普通档照旧查功德）
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9b291';
      ctx.fillText(`要打此路过，留下买路钱：${gate.toll} 功德。不够？欠着照样过。`, W / 2, cy + 26, w - 36);
      UI.button(ctx, x + 12, cy + 32, 154, 28, M.gatePaid ? '已交钱' : '交买路钱', { id: 'wa_pay', enabled: !M.gatePaid && !lock, color: '#1f6f43', size: 12 });
      UI.button(ctx, x + w - 166, cy + 32, 154, 28, '以命抵半', { id: 'wa_pledge', enabled: canPledge && !lock, color: '#6d4a2f', border: '#ff9f6b', size: 12 });
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      ctx.fillText('付出15%上限的命，买路钱减半。每局限两次。', W / 2, cy + 70, w - 36);
      cy += 76;
    }
    if (betOpen) {                                    // 赌桌折叠（2026-12-11 拍）：下波翻倍/功德重抽两件同样只在展开态画（位置照旧在闸口之后）
      const betOn = r._waveBet === r.wave + 1;        // 押注区：扣1心，下一波的波间保底×2（与普通档同款）
      UI.button(ctx, x + 90, cy + 2, w - 180, 28, betOn ? '已定下波翻倍' : '下波翻倍', { id: 'wa_bet', enabled: !lock && r.hp > 1 && !betOn, size: 12, color: '#6d4a2f', border: '#ff9f6b' });
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      ctx.fillText(betOn ? '已定 - 下一波奖励×2' : '扣1条命 - 下波奖励翻倍', W / 2, cy + 40, w - 36);
      cy += 48;
      if (canRedraw) {                                // 功德重抽：关≥6每局一次；闸波台禁用（与普通档同款）
        const afford = Save.data.merit >= CONFIG.ROGUE.XIANG_REROLL_COST;
        UI.button(ctx, x + 90, cy + 2, w - 180, 26, `功德重抽 - 余额${Math.floor(Save.data.merit)}`, { id: 'wa_redraw', enabled: afford && !lock, size: 12, color: '#5a4326', border: '#d9b45a' });
        ctx.fillText('花100功德 - 重抽开局BGM', W / 2, cy + 38, w - 36);
        cy += 48;
      }
    }
    UI.button(ctx, x + 40, cy + 2, w - 80, 26, betOpen ? '赌桌 ▾ 收起' : '赌桌 ▸ 搏一把/邀局/翻倍/两清/重抽', { id: 'wa_betfold', size: 10, color: '#2b3050', border: '#9aa8dd' });   // 赌桌折叠钮：永远注册可点（牌局锁也不置灰）；收起态一行小字报五件名目，展开态收起——词只「赌桌/收起」加五件缩名（2026-12-11 拍）
    if (M.cards) this._drawCardDuel(ctx, M, x, w, y + hdr, Math.max(n * 56 + 70, 214));   // 台面内嵌小牌局：牌背→翻面比点（进行中盖住挑宝/命上桌区）
    ctx.textAlign = 'left';
  },

  _drawLeverSmall(ctx, M, r) {                        // 读狗孤注小台：猜一把/直接买断（无心上桌；你甘心吗照旧深入），货件数沿用小台现状
    const W = CONFIG.LOGICAL_W, w = 320, x = (W - w) / 2;
    const lock = !!M.cards;                           // 牌局进行中（含手货收尾）：台面其余按钮全部置灰
    const n = Math.min(1, M.opts.length);             // 孤注小台同款单项选择（2026-12-09 用户拍）：只摆一件货
    const expanded = !Save.tipSeen(TABLE_RULES) || !!M.showRules;   // 同总台：点「收起」才记账
    const hdr = expanded ? 124 : 60;
    const h = hdr + n * 78 + 68, y = Math.max(50, (CONFIG.LOGICAL_H - h) / 2 - 14);
    UI.panel(ctx, x, y, w, h, { border: '#9a8a4a', corner: '#e8d9a0', color1: '#181c32' });
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
    ctx.fillText(`第 ${r.wave} 波清完了`, W / 2, y + (expanded ? 40 : 36));
    if (expanded) {
      UI.button(ctx, x + w - 58, y + 12, 46, 22, '收起', { id: 'wa_rules', size: 10, color: '#2b3050', border: '#9aa8dd' });   // 同总台：展开态永远给收起钮
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';   // 押局规矩（2026-11-27 用户逐字拍板四行，原句未动只收进折叠）
      ctx.fillText('揭盖猜大小，猜对了，宝物归你。', W / 2, y + 62, w - 24);
      ctx.fillText('不想猜，按标价直接买走。', W / 2, y + 76, w - 24);
      ctx.fillText('猜错了：宝物退回摊主，出的那条命不退，功德再扣20%（至少10）。', W / 2, y + 90, w - 24);
      ctx.fillText('一个结算界面只许赢一件。', W / 2, y + 104, w - 24);
    } else {
      UI.button(ctx, x + w - 58, y + 12, 46, 22, '规矩', { id: 'wa_rules', size: 10, color: '#2b3050', border: '#9aa8dd' });
    }
    if (M.opts.length) {                            // 单件挑宝（同总台）：摊主只摆一件
      if (M._show == null) M._show = U.randInt(0, M.opts.length - 1);
      const it = M.opts[M._show];
      const cost = Equip.BUYOUT_HEARTS[Math.min(it.tier, Equip.BUYOUT_HEARTS.length - 1)];
      const oy = y + hdr;
      ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#e6eaf4';
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.fillText(`${it.name} - ${Equip.SLOTS[it.slot] || it.slot}`, W / 2, oy + 13);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
      ctx.fillText(Equip.affixText(it), W / 2, oy + 31, w - 40);
      UI.button(ctx, x + 12, oy + 38, 144, 30, '猜一把 - 赢了白拿', { id: 'stake_' + M._show, size: 11, enabled: !lock && !M.wonItem && r.hp >= 2, color: '#7a4a2a', border: '#d9b45a' });
      UI.button(ctx, x + w - 156, oy + 38, 144, 30, `一口价 ${cost}条命`, { id: 'buy_' + M._show, size: 11, enabled: !lock && !M.wonItem && r.hp >= cost + 1, color: '#4a4480' });
    }
    UI.button(ctx, x + 70, y + hdr + n * 78 + 14, w - 140, 38, '你甘心吗', { id: 'wa_go', enabled: !lock, color: '#3d6a54', border: '#7fce9e', size: 12 });
    if (M.cards) this._drawCardDuel(ctx, M, x, w, y + hdr, Math.max(n * 78 + 18, 214));
    ctx.textAlign = 'left';
  },

  _drawCardDuel(ctx, M, x, w, top, oh) {              // 小牌局浮层（总台/孤注小台共用一套演出，不重写第二套）
    const c = M.cards;
    const ow = 300, ox = x + (w - ow) / 2, oy = top;
    UI.panel(ctx, ox, oy, ow, oh, { border: '#9a8a4a', corner: '#e8d9a0', color1: '#1b2036' });
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
    ctx.fillText(c.kind === 'item' ? '猜一把' : c.kind === 'raise' ? '品质提升一级' : c.kind === 'allin' ? '翻倍邀局' : '搏命局', ox + ow / 2, oy + 24);
    ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd';
    ctx.fillText(c.kind === 'heart' ? `出 ${c.N} 条命开一把` : c.kind === 'allin' ? `出一半命（${c.N}条）跟摊主猜大小` : c.kind === 'raise' ? '再开一把：赢，品质提升一级；输，白扣1条命' : c.item.name, ox + ow / 2, oy + 42);
    const cw = 56, ch = 72;
    this._playCard(ctx, ox + ow / 2 - cw - 12, oy + 52, cw, ch, c.mine, c.stage !== 'deal', '你');
    this._playCard(ctx, ox + ow / 2 + 12, oy + 52, cw, ch, c.dl, c.stage !== 'deal', '庄');
    if (c.stage === 'done') {
      let line = '', col = '#e6eaf4';
      if (c.kind === 'item') { line = c.win ? `你的牌大 - 【${c.item.name}】到手` : '输了 - 宝物退回，白扣1条命'; col = c.win ? '#ffd166' : '#ff6b81'; }
      else if (c.kind === 'raise') { line = c.win ? `品质提升到${Equip.TIERS[Math.min(M.stake.item.tier, 4)]} - 【${M.stake.item.name}】` : '输了 - 白扣1条命，宝物还在'; col = c.win ? '#c8a2ff' : '#ff9f6b'; }
      else if (c.kind === 'allin') { line = c.win ? `赢了 - +${c.N}条命（超上限照涨）` : `输了 - 支付${c.N}条命`; col = c.win ? '#ffe66d' : '#ff6b81'; }
      else { line = c.win ? `赢了 - +${c.N}条命` : `输了 - 支付${c.N}条命`; col = c.win ? '#7de89a' : '#ff6b81'; }
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = col;
      if (M.stake && M.stake.picking) { line = '两件都已生效，挑一件带走下局'; col = '#ffd166'; }   // 鸿运当头二选一：结果行改挑件提示
      ctx.fillText(line, ox + ow / 2, oy + 158);
      if (M.stake && M.stake.picking) {             // 鸿运当头二选一：两件都已上身，挑一件带走
        UI.button(ctx, ox + 14, oy + oh - 44, (ow - 42) / 2, 32, `带走「${M.stake.item.name.split('·').pop()}」`, { id: 'pickA', size: 11, color: '#1f6f43', border: '#7fce9e' });
        UI.button(ctx, ox + ow / 2 + 7, oy + oh - 44, (ow - 42) / 2, 32, `带走「${M.stake.extra.name.split('·').pop()}」`, { id: 'pickB', size: 11, color: '#1f6f43', border: '#7fce9e' });
      } else if (M.stake) {                         // 手货收尾：见好就收 / 加注抬阶（连抬两次后加注钮消失）
        if (M.stake.raises < CONFIG.ROGUE.LEVER.RAISE_MAX) {
          UI.button(ctx, ox + 14, oy + oh - 44, 130, 32, '携宝转世重开', { id: 'bagIt', size: 12, color: '#1f6f43', border: '#7fce9e' });
          UI.button(ctx, ox + ow - 144, oy + oh - 44, 130, 32, '出1条命-升品质', { id: 'raiseIt', size: 12, enabled: Rogue.run.hp >= 2, color: '#6d4a2f', border: '#ff9f6b' });
        } else {
          UI.button(ctx, ox + 60, oy + oh - 44, ow - 120, 32, '携宝转世重开', { id: 'bagIt', size: 12, color: '#1f6f43', border: '#7fce9e' });
        }
      } else {
        UI.button(ctx, ox + 60, oy + oh - 44, ow - 120, 32, (c.kind === 'heart' || c.kind === 'allin') ? '继续' : '知道了', { id: 'cardDone', size: 12 });
      }
    } else {
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText(c.stage === 'deal' ? '开匣…' : '揭盖…', ox + ow / 2, oy + 158);
    }
  },

  _waveAskClick(M, bid) {                            // 结算界面点击分发（自 room.js onClick waveask 分支拆出，行为原样；r/gate 原是外层与方法内局部量）
    const r = Rogue.run, gate = M.gate;
    if (bid === 'wa_rules') {                         // 台面规矩钮：开着（或首秀没记过账）→收起并记账；收着→展开
      if (M.showRules || !Save.tipSeen(TABLE_RULES)) { Save.markTip(TABLE_RULES); M.showRules = false; }
      else M.showRules = true;
      return;
    }
    if (bid === 'wa_betfold') {                       // 赌桌折叠钮（2026-12-11 拍「三钮主面+赌桌折叠」）：开着（或头一回没记过账）→收起并记账（leverBetFold 入 tipsSeen，此后默认收起）；收着→本台手点展开（存档标记不动=离开这台后下次仍默认收起）。判定/赌品逻辑零改动，纯台面开关
      if (M.showBet || !Save.tipSeen(LEVER_BET_FOLD)) { Save.markTip(LEVER_BET_FOLD); M.showBet = false; }
      else M.showBet = true;
      return;
    }
      if (r.mode === 'lever' && this._leverTableClick(M, bid)) return;   // 读狗押局：猜一把/买断/心上桌/落袋/抬阶（普通档没有这些钮，永不进这里）
      if (bid.startsWith('cd_')) {                    // 挑一件=收手：localStorage+会话双写（跨刷新存活），下局开局自动上身，上完即清
        const it = M.opts[+bid.slice(3)];
        if (it) {
          Save.data._carry = it;
          try { localStorage.setItem('zyz_carry', JSON.stringify(it)); } catch (e) { /* 隐身模式等写不进就算了 */ }
        }
        this.modal = null;
        Main.cashOut();
      } else if (bid === 'wa_go') {                   // 继续深入：妖气+1（闸波未过闸时按钮禁用，这里再挡一道）
        if (gate && !M.gatePaid) return;
        if (M.cards || M.stake) return;               // 读狗押局：手货未落袋/牌局未收前不许走（普通档恒空=无感）
        if (r.mode === 'lever' && M.full) Save.markTip(LEVER_BET_FOLD);   // 离开读狗总台=赌桌折叠记账（2026-12-11 拍「点过收起（或离开该总台）→置存档标记」：没点过收起的头回客走人也算教完一遍）
        r.yaoqi = Math.min(CONFIG.ROGUE.YAO_CAP, (r.yaoqi || 0) + 1);
        const mk = r.yaoqi >= 5 ? '警告无效' : r.yaoqi >= 4 ? '警告两次' : r.yaoqi >= 3 ? '警告一次' : r.yaoqi >= 2 ? '大的要来了' : null;   // 提示门槛适配最多深入8次（数值不变）
        if (mk && !r['_yaoMk' + r.yaoqi]) { r['_yaoMk' + r.yaoqi] = true; r._taunt = mk; }
        if (Origins.has(r, 'sancai') && r.merit > 0) {   // 禁忌·飞升（原禁忌·梭哈）：深入后功德散一半（每局最多5次；事件奇遇收益翻倍照旧）
          if (r._sancaiLeft == null) r._sancaiLeft = 5;
          if (r._sancaiLeft > 0) {
            r._sancaiLeft--;
            const half = Math.ceil(r.merit / 2);
            r.merit -= half;
            this.float(`${(Origins.byId('sancai') || {}).name || '禁忌·飞升'} - 功德散一半 -${half}`, '#ff6b81', 180, 320, 13);   // 名字跟着命格卡走（2026-12-05 盘梗时抓到：卡已改名「禁忌·飞升」，浮字还写「禁忌·梭哈」）
          }
        }
        this.modal = null;
        this._waveDrop();
      } else if (bid === 'wa_pay') {                  // 交钱过闸：闸口波专用，付清后本台上「继续深入」解锁（读狗功德不够=赊账欠更深）
        if (!gate || M.gatePaid || !Rogue.spendMerit(r, gate.toll, r.mode === 'lever')) return;
        M.gatePaid = true;
        this.float(r.mode === 'lever' ? `欠账过闸 -${gate.toll}（越欠越深，债主笑纳）` : `功德 -${gate.toll}，买条活路`, '#ffd166', 180, 300, 13);
      } else if (bid === 'wa_pledge') {               // 押命抵半：付一成半上限血，闸费对折（每局限2次）
        if (!gate || M.gatePaid || r._pledgeLeft <= 0) return;
        const cost = Math.max(1, Math.round(Talents.maxHp(r) * CONFIG.ROGUE.PLEDGE_PCT));
        const toll = Math.ceil(gate.toll / 2);
        if (r.hp <= cost + 1) { this.float('命不够抵的 - 见好就收吧', '#ff9f9f', 180, 300, 12); return; }
        if (r.mode !== 'lever' && r.merit < toll) { this.float('抵了命也凑不齐半价 - 见好就收吧', '#ff9f9f', 180, 300, 12); return; }   // 读狗半价也赊
        r.hp -= cost;
        r._pledgeLeft--;
        Rogue.spendMerit(r, toll, r.mode === 'lever');
        M.gatePaid = true;
        const cry = r._pledgeLeft === 0 ? '别人恐惧我贪婪 - 命-' + cost + ' 功德-' + toll + '，买路钱两清'
                                        : '飞升是一种智慧 - 命-' + cost + ' 功德-' + toll + '，买路钱两清';
        this.float(cry, '#ff9f6b', 180, 300, 13);
      } else if (bid === 'wa_bet') {                  // 下波翻倍：扣1心，下一波的波间保底×2（终关波30没有波间结算=不算兑现）
        const next = r.wave + 1;
        if (r._waveBet === next || r.hp <= 1) return;
        r.hp -= 1;
        r._waveBet = next;
        this.float(`下波翻倍 - 支付1条命 - 第${next}波奖励×2`, '#ff9f6b', 180, 300, 12);
      } else if (bid === 'wa_cash') {                 // 收手离场：带走净剩结算（挑宝区也可带走一件带给下一局）
        if (r.mode === 'lever' && M.full) Save.markTip(LEVER_BET_FOLD);   // 离开读狗总台=赌桌折叠记账（同 wa_go，2026-12-11 拍）
        this.modal = null;
        Main.cashOut();
      } else if (bid === 'wa_redraw') {               // 功德重抽：关≥6 且本局没用过；闸波台禁用（不能拿重玩躲买路钱）
        if (gate || r.originRerolled || r.layer < CONFIG.diffOf(r).redrawAt) return;
        if (r._rerollVoucher || Save.spendMerit(CONFIG.ROGUE.XIANG_REROLL_COST)) {   // 重抽券（2026-12-10 黑市批）：这局头一次重抽不扣功德——券是买下的货，用了就掉
          r._rerollVoucher = false;
          r.originRerolled = true;
          Sfx.play('event');
          this._waveModal = M;                        // 选完命格回总台继续挑（台面状态原样保留）
          this.modal = { kind: 'redraw', picks: Origins.draw3(r), waveBack: true };
        }
      }
  },

  _drawWaveAsk(ctx) {                                // 结算界面绘制（自 room.js _drawModal waveask 分支拆出，行为原样；M/W/r 原是 _drawModal 局部量）
    const M = this.modal, W = CONFIG.LOGICAL_W, r = Rogue.run;
      if (!M.full) {                                  // 孤注小台（每波开台的非总台波）：只挑宝不问深入，沿旧版台面
        if (r.mode === 'lever') {                     // 读狗孤注小台=押局（拍板①方案：复用总台牌局件；无心上桌、无收手钮，你甘心吗照旧）
          this._drawLeverSmall(ctx, M, r);
          return;
        }
        const n = M.opts.length;
        const cardH = 112;
        const w = 320, h = 88 + cardH + 68, x = (W - w) / 2, y = Math.max(50, (CONFIG.LOGICAL_H - h) / 2 - 14);
        UI.panel(ctx, x, y, w, h, { border: '#9a8a4a', corner: '#e8d9a0', color1: '#181c32' });
        ctx.textAlign = 'center';
        ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
        ctx.fillText('携宝转世重开', W / 2, y + 40);     // 大标题=收手屏（2026-11-28 用户拍「见好就收」；2026-12-03 改「携宝转世重开」——三轮盲测三连误读「点宝物=拿了还能继续」，改叫后语义自明）
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';   // 带走的后果用金字说清：句子用户逐字给（小台原是我自拟的一句，2026-12-02 换成和大台同一句原话；2026-12-03 用户改句）
        ctx.fillText(`第 ${r.wave} 波 - 选择宝物后会重开，宝物可携带至下一局`, W / 2, y + 62, w - 24);
        const cw = 96, gap = 8, x0 = x + (w - (n * cw + (n - 1) * gap)) / 2, cy0 = y + 80;
        M.opts.forEach((it, i) => {                   // 货摆台面：一件一卡一「选择」（钮名 2026-12-02 用户拍「带走直接改成选择」；2026-11-25 赵姐盲测：三件货叠三条带走它=眼晕）
          const cx0 = x0 + i * (cw + gap);
          UI.panel(ctx, cx0, cy0, cw, cardH, { border: (Equip.TIER_COLOR[it.tier] || '#e6eaf4') + 'aa', corner: Equip.TIER_COLOR[it.tier] || '#e6eaf4', color1: '#1b2036' });
          ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#e6eaf4';
          ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
          ctx.fillText(it.name, cx0 + cw / 2, cy0 + 20);
          ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
          ctx.fillText(Equip.SLOTS[it.slot] || it.slot, cx0 + cw / 2, cy0 + 34);
          ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
          UI.chunk(Equip.affixText(it), 9).slice(0, 2).forEach((t, li) => ctx.fillText(t, cx0 + cw / 2, cy0 + 50 + li * 13));   // 数字/英文一整块不拆（2026-12-07 用户拍「修」；原逐字硬切）
          UI.button(ctx, cx0 + 8, cy0 + cardH - 34, cw - 16, 26, '选择', { id: 'cd_' + i, size: 11, color: '#7a4a2a', border: '#d9b45a' });
        });
        UI.button(ctx, x + 70, y + 80 + cardH + 14, w - 140, 38, '你甘心吗', { id: 'wa_go', color: '#3d6a54', border: '#7fce9e', size: 12 });
        ctx.textAlign = 'left';
        return;
      }
      if (r.mode === 'lever') {                       // 读狗局总台=押局（拍板§三之二：挑宝区变牌局+心上桌）；普通档走下面原版台面一字不动
        this._drawLeverTable(ctx, M, r);
        return;
      }
      // ---- 总台四区：挑宝（一件一卡一「选择」，2026-11-25 赵姐盲测后排版优化）/ 去留 / 闸口（仅波9/15/21/27）/ 押注（+香火重抽） ----
      const gate = M.gate;
      const canRedraw = !gate && !r.originRerolled && r.layer >= CONFIG.diffOf(r).redrawAt;
      const n = M.opts.length, w = 340, x = (W - w) / 2;
      const cardH = 112;
      const h = 62 + cardH + 10 + 58 + (gate ? 76 : 0) + 48 + (canRedraw ? 48 : 0) + 12;
      const y = Math.max(24, (CONFIG.LOGICAL_H - h) / 2 - 8);
      UI.panel(ctx, x, y, w, h, { border: gate && !M.gatePaid ? '#9a4a5a' : '#9a8a4a', corner: '#e8d9a0', color1: '#181c32' });
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
      ctx.fillText('携宝转世重开', W / 2, y + 28);      // 大标题=收手屏（2026-11-28 用户拍「见好就收」：带走一件＝这局到头，标题明说；2026-12-03 改「携宝转世重开」——三轮盲测三连误读「点宝物=拿了还能继续」，改叫后语义自明）
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';   // 带走的后果用金字说清（2026-12-02 赵姐第 2 轮：点「带走」以为只是挑货，结果整局结账；第 1 轮同一处也误读）：句子用户逐字给；2026-12-03 用户改句「选择宝物后会重开」
      ctx.fillText(`第 ${r.wave} 波 - 选择宝物后会重开，宝物可携带至下一局`, W / 2, y + 48, w - 24);
      let cy = y + 58;
      const cw = 104, gap = 8, x0 = x + (w - (n * cw + (n - 1) * gap)) / 2;
      M.opts.forEach((it, i) => {                     // 挑宝区：一件一卡一「选择」，品阶色卡面
        const cx0 = x0 + i * (cw + gap);
        UI.panel(ctx, cx0, cy, cw, cardH, { border: (Equip.TIER_COLOR[it.tier] || '#e6eaf4') + 'aa', corner: Equip.TIER_COLOR[it.tier] || '#e6eaf4', color1: '#1b2036' });
        ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#e6eaf4';
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
        ctx.fillText(it.name, cx0 + cw / 2, cy + 20);
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
        ctx.fillText(Equip.SLOTS[it.slot] || it.slot, cx0 + cw / 2, cy + 34);
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
        UI.chunk(Equip.affixText(it), 10).slice(0, 2).forEach((t, li) => ctx.fillText(t, cx0 + cw / 2, cy + 50 + li * 13));   // 数字/英文一整块不拆（2026-12-07 用户拍「修」；原逐字硬切）
        UI.button(ctx, cx0 + 8, cy + cardH - 34, cw - 16, 26, '选择', { id: 'cd_' + i, size: 11, color: '#7a4a2a', border: '#d9b45a' });   // 钮名「带走」→「选择」（2026-12-02 用户拍；紫色「见好就收」照旧不动=不带宝物直接结账，与「携宝转世重开」是台面上并列的两个出口）
      });
      cy += cardH + 10;
      UI.button(ctx, x + 12, cy + 4, 154, 34, '继续深入', { id: 'wa_go', enabled: !(gate && !M.gatePaid), color: '#1f6f43', border: '#7fce9e', size: 13 });
      UI.button(ctx, x + w - 166, cy + 4, 154, 34, '见好就收', { id: 'wa_cash', color: '#4a4480', size: 13 });
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      ctx.fillText('妖气+1 - 奖励更多，也更危险', x + 89, cy + 50, 160);
      ctx.fillText(`带走40% - 最多${CONFIG.ROGUE.KEEP_CAP * Rogue.leverMult(Rogue.run)}`, x + w - 89, cy + 50, 160);
      cy += 58;
      if (gate) {                                     // 闸口区：付不起可押命抵半，再不行只能收手
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff6b81';
        ctx.fillText('此山是我开', W / 2, cy + 12);
        const pledgeCost = Math.max(1, Math.round(Talents.maxHp(r) * CONFIG.ROGUE.PLEDGE_PCT));
        const canPledge = !M.gatePaid && r._pledgeLeft > 0 && r.hp > pledgeCost + 1 && r.merit >= Math.ceil(gate.toll / 2);
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9b291';
        ctx.fillText(`要打此路过，留下买路钱：${gate.toll} 功德。`, W / 2, cy + 26, w - 36);
        UI.button(ctx, x + 12, cy + 32, 154, 28, M.gatePaid ? '已交钱' : '交买路钱', { id: 'wa_pay', enabled: !M.gatePaid && r.merit >= gate.toll, color: '#1f6f43', size: 12 });
        UI.button(ctx, x + w - 166, cy + 32, 154, 28, '以命抵半', { id: 'wa_pledge', enabled: canPledge, color: '#6d4a2f', border: '#ff9f6b', size: 12 });
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText('付出15%上限的命，买路钱减半。每局限两次。', W / 2, cy + 70, w - 36);
        cy += 76;
      }
      const betOn = r._waveBet === r.wave + 1;        // 押注区：扣1心，下一波的波间保底×2（终关波30不算兑现）
      UI.button(ctx, x + 90, cy + 2, w - 180, 28, betOn ? '已定下波翻倍' : '下波翻倍', { id: 'wa_bet', enabled: r.hp > 1 && !betOn, size: 12, color: '#6d4a2f', border: '#ff9f6b' });
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      ctx.fillText(betOn ? '已定 - 下一波奖励×2' : '扣1条命 - 下波奖励翻倍', W / 2, cy + 40, w - 36);
      cy += 48;
      if (canRedraw) {                                // 功德重抽：关≥6（波16起）每局一次；闸波台禁用（不能拿重玩躲买路钱）；按钮带余额（赵姐盲测：余额全程不可见→已上钮）
        const afford = Save.data.merit >= CONFIG.ROGUE.XIANG_REROLL_COST;
        UI.button(ctx, x + 90, cy + 2, w - 180, 26, `功德重抽 - 余额${Math.floor(Save.data.merit)}`, { id: 'wa_redraw', enabled: afford, size: 12, color: '#5a4326', border: '#d9b45a' });
        ctx.fillText('花100功德 - 重抽开局BGM', W / 2, cy + 38, w - 36);
      }
      ctx.textAlign = 'left';
  }
});

