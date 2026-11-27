// ============================================================
// 单屏战斗房：妖物波次、门选择、事件/宝箱/三选一弹窗、挂机开关
// 改造自 v4 world.js（AI/挂机逻辑复用，地图改为单屏房间）
// ============================================================
class RoomScene {
  constructor(cfg) {
    this.cfg = cfg;
    const R = CONFIG.ROOM;
    this.mapX = 0; this.mapY = 96;
    this.MH = R.ROWS * R.TILE;                        // 480

    this.state = 'fight';                             // fight|clear|event|chest|talent|layer|dead
    this.idle = false;
    this.px = R.COLS * R.TILE / 2;
    this.py = this.mapY + this.MH - 40;
    this.invuln = 0.5;
    this.atkTimer = 0; this.skillCd = 0;
    this.playerFlash = 0;
    this.floats = [];
    this.bullets = [];
    this.mobs = [];
    this.mobsLeft = 0;
    this.doors = [];                                  // {type, x, y}
    this.modal = null;                                // {kind, ...}
    this.banner = null;                               // 顶部横幅文字（限时）
    this.stone = null;                                // 天降奇石实体（{phase:'warn'|'live', x, y, t}）
    this._stoneT = null; this._stoneWave = null;      // 本波落石倒计时 / 已掷的波号（每波只掷一次）
    this._wipeWait = 0; this._wipeCutT = 0;           // 清屏后等待 / 立绘切屏剩余时长
    this.t0 = 0;
    this.shake = 0;                                   // 受击震屏强度（像素，随时间衰减）
    this.hurtFx = 0;                                  // 受伤红晕强度 0~1
    this.parts = [];                                  // 粒子/光环/剑痕特效
    this.zones = [];                                  // 符修燃灯符阵（地面灼烧区）
    this.hazards = [];                                // v9 关卡机制：陨石/毒沼预警圈
    this.stageHazard = null; this._hzT = 0;
    this.face = 1; this.moving = false;               // 朝向/移动状态（行走动效用）
    this.lungeT = 0; this.lungeVX = 0; this.lungeVY = 0;  // 攻击前冲（方向×剩余时长）
    this.swingT = 0; this.swingA0 = 0; this.swingA1 = 0;  // 挥砍弧（角度窗口随目标设定）
    this.walkTo = null;                               // 点地移动目标 {x,y}
    this.target = null;                               // （v9 弃用：攻击全自动）
    this.cards = null;                                // v9 关间卡：清场后的门牌卡（不再走门）
    this._cardPicked = false; this._cardT = 0;        // 关间卡：挂机 1.4s 后代选（押命卡除外）
    this._dashT = 0; this._dashCd = 0; this._dashDir = null;   // 翻滚冲刺（快滑触发，冲刺帧无敌）
    this.frozen = 0;                                  // 被冻：移动锁（冰冻妖命中）
    this.slowT = 0; this.holdT = 0; this.holdKind = null;   // 词缀CC：减速（慢走）/石化·晕眩类（移不动）

    this._rampKey = null; this._rampN = 0;            // 剑势：连打同一目标的叠伤计数
    this._seekTgt = null; this._seekT = 0;            // 挂机追击承诺：锁定目标1.5秒防振荡
    this.minions = [];                                // 鬼仆（鬼仙系：僵尸/纸人/养鬼）
    {   // 常驻鬼仆跨房跟行：僵尸流/一转召灵进新房自动补员
      const r0 = Rogue.run;
      if (r0.branch1 === 'gui' && (!r0.branch2 || r0.branch2 === 'jiangshi')) {
        const cap = 1 + Talents.count(r0, 47);
        for (let i = 0; i < cap; i++)
          this.minions.push(this._makeMinion(r0.branch2 ? 'zombie' : 'servant', 1, (CONFIG.BRANCH.GUI_MINION[r0.cls] || {})[r0.branch2 || 'none'] || '鬼仆'));
      }
    }

    // 装饰障碍（避开门口与出生区）
    this.decor = [];
    const safeZones = [
      { x: R.COLS * R.TILE / 2, y: this.mapY + this.MH - 44 },   // 玩家出生区
      { x: R.COLS * R.TILE / 2, y: this.mapY + 18 },             // 门区
    ];
    for (let i = 0; i < CONFIG.ROOM.DECOR; i++) {
      let x, y, tries = 0;
      do {
        const c = U.randInt(1, R.COLS - 2), r = U.randInt(2, R.ROWS - 3);
        x = c * R.TILE + R.TILE / 2;
        y = this.mapY + r * R.TILE + R.TILE / 2;
      } while (++tries < 20 && safeZones.some(s => U.dist(x, y, s.x, s.y) < 80));
      this.decor.push({ s: Math.random() < 0.5 ? 'tree' : 'rock', x, y });
    }

    const type = cfg.type;
    if (cfg.doors) {                                  // 续玩：开门态快照直接复原（门牌不失信）
      this.state = 'clear';
      this._openDoors(cfg.doors);
    } else if (type === 'event') {
      this.state = 'event';
      Sfx.play('event');
      const ev = (cfg.evId && Events.byId(cfg.evId)) || cfg.ev || Events.random(Rogue.run);   // 快照只存 id（JSON 会丢函数），按 id 回灌
      this.modal = { kind: 'event', ev };
    } else if (type === 'chest') {
      this.state = 'chest';
      Sfx.play('chest');
      const rew = Rogue.openChest();
      this.modal = { kind: 'chest', merit: rew.merit, equip: Equip.roll(cfg.layer) };
    } else if (type === 'boss' && cfg.boss) {
      this.state = 'fight';
      this._stageInit(cfg.layer);
      this._spawnBoss();
    } else {
      this.state = 'fight';
      this.waveMode = true;                           // 单图30波：一座图刷到底，开门=推波
      this.stage = cfg.layer;
      this.quota = Rogue.waveQuota(Rogue.run.wave);   // 每波讨伐配额按波平滑推进（3→12）；cfg.layer 本身就是关号
      this.roomKills = 0;
      this._stageInit(cfg.layer);
      this._waveBanner();
      this._growthCheck();                            // 跨关蜕变：放在关卡横幅之后，别被盖掉（关卡边界=蜕变坎）
      if (Rogue.run._tempFresh) {                     // 随缘：本关临时天赋报到位
        const tt = Talents.byId(Rogue.run._tempTalent);
        if (tt) this.float(`随缘 · ${tt.name} · 本关`, '#c8a2ff', 180, this.mapY + 160, 13);
        Rogue.run._tempFresh = false;
      }
      // 精英定额：前2层不出精英（新手温和），之后每房必现 1 只，按档阈值 +1（凡间24层 / 修罗30·48层 / 地狱25·60层）
      // 仙·稳当：每层第一波不出精英；禁忌·妖乱：精英定额翻倍
      const firstWave = (Rogue.run.wave - 1) % 3 === 0;
      this.eliteBudget = cfg.layer < 3 || (firstWave && Origins.has(Rogue.run, 'wendang')) ? 0
        : (1 + CONFIG.diffOf(Rogue.run).curve.elite.filter(t => cfg.layer >= t).length) * (Origins.has(Rogue.run, 'yaoluan') ? 2 : 1);
      this._tagEliteList(cfg.mobs || []);
      this._tagBuffList(cfg.mobs || [], true);        // 词缀妖：每波保底1只本关新词缀（首秀）
      this._buffTagged = true;
      this._spawnMobs(cfg.mobs || []);
      if (Rogue.run._carried) {                       // 上局收手挑的宝已自动上身：报个到
        this.banner = { text: '上局宝物已上身', t: 2.5 };
        Rogue.run._carried = false;
      }
      if (Rogue.run._leverGift) {                     // 读狗开局馈赠：上台面特写（banner 一闪而过不明显）
        this.state = 'gift';
        this.modal = { kind: 'gift', item: Rogue.run._leverGiftItem };
        Rogue.run._leverGift = false;
        Rogue.run._leverGiftItem = null;
      }
      if (Rogue.run._contractPending) {               // 读狗过第1关：庄家摊牌三份契（用户定：过一关再弹，信息量不压新手）
        this.state = 'contract';
        this.modal = { kind: 'contract' };
        Rogue.run._contractPending = false;
      }
      this._pawnToll();                               // 典当契：本波还债（波次守卫在函数里，续玩重进不重复扣）
      if (Rogue.isFinalWave(Rogue.run.wave)) {        // 第30波=终关妖王（续玩落在这波也直接开打；馈赠台还开着就别抢台）
        if (this.state !== 'gift') this.state = 'fight';
        this.quota = 0; this.roomKills = 0; this.bossWave = true;
        this._spawnBoss();
      }
      if (cfg.ambushMerit) this.ambushMerit = cfg.ambushMerit;
      {   // 序章第一房：三种手势在怪影里各教一遍 + 行囊赠丹提醒（只教一次，不唠叨）
        const rr = Rogue.run;
        if (this.cfg.layer === 1 && !rr._ctrlHint) {
          rr._ctrlHint = true;
          this.float('拖动走位 · 快滑翻滚 · 攻击全自动', '#9aa0b5', this.px, this.py - 62, 12);
        }
        if ((rr.items || []).includes('huichun') && !rr._pillHint) {
          rr._pillHint = true;
          this.float('行囊里有颗回春丹 · 濒死时开行囊用', '#7de89a', this.px, this.py - 44, 11);
        }
      }
    }

    {   // 赌桌梗浮字：上一扇门留下的嘲讽 / 妖气里程碑（换房不丢）；新妖首秀有一句开场白
      const rr = Rogue.run;
      if (rr._taunt) { this.float(rr._taunt, '#c8a2ff', 180, this.mapY + 120, 13); rr._taunt = null; }
      if ((cfg.mobs || []).some(m => m.debut)) this.float('插针了 · 新妖首秀，看清再贴脸', '#ff9f6b', 180, this.mapY + 74, 11);
    }

    // 吐纳诀：每进入新房间回复 15% 气血
    if (Events.has(Rogue.run, 'tuna')) {
      const mh = Talents.maxHp(Rogue.run);
      if (Rogue.run.hp < mh) {
        const h = Math.min(mh - Rogue.run.hp, Math.round(mh * 0.15));
        Rogue.run.hp += h;
        this.float(`吐纳诀 +${h}`, '#2ecc71', this.px, this.py - 44, 12);
      }
    }

    {   // 平民过了第一关的怂恿弹窗（startNextLayer 播种在 run 上）：随本房教学提示一起定格弹出，排最前
      const rr = Rogue.run;
      if (rr._recruitTips) {
        this._tipQueue = this._tipQueue || [];
        this._tipQueue.unshift(...rr._recruitTips);
        rr._recruitTips = null;
      }
    }

    this._flushTips('fight');                         // 教学提示定格收口：关头机制/第1波生死规则（馈赠台等弹窗在台则让位）
  }

  // ---------- 生成 ----------
  _mobStats(variant, layer, opts = {}) {
    const base = CONFIG.ROGUE.MOBS[variant];
    const c = CONFIG.layerCfg(layer);
    const mm = Rogue.run.mobMult || 1;                // 模式倍率：氪佬0.5/广告0.8/网贷2/杠杆10
    const s = {
      variant, hp: Math.round(base.hp * c.hpMult * mm), maxHp: Math.round(base.hp * c.hpMult * mm),
      atk: Math.round(base.atk * c.atkMult * mm), speed: base.speed + c.speedAdd,
      scale: base.scale, drop: base.drop,
      atkInt: base.atkInt, range: base.range,
      ranged: base.ranged || null, shootT: 1,
      behavior: base.behavior || null,                  // 新行为：bomb自爆/split分裂/shielder盾卫/summoner唤妖
      x: 0, y: 0, flash: 0, atkTimer: U.randInt(5, 15) / 10,
      wanderT: 0, tx: 0, ty: 0, home: null,
      aggroed: false, alertT: 0, flank: (Math.random() * 2 - 1) * 1.1,   // 围攻：侧翼角（弧度）
      miniboss: false, boss: false, affix: null,
    };
    if (this.waveMode) {                             // 波次 ramp：移动速度每波+2%（平民基准一条线），体型随关微涨
      s.speed *= Rogue.waveSpeedMult(Rogue.run.wave);
      s.scale *= MobLook.grow(this.stage);
    }
    if (opts.buff) {                                 // 词缀妖（每关铺一种新buff）：词条改属性+留标签
      const A = CONFIG.ROGUE.MOB_AFFIX[opts.buff];
      s.buff = opts.buff; s.buffName = A.name; s.buffColor = A.color;
      if (A.speedMult) s.speed *= A.speedMult;
      if (A.atkMult) s.atk = Math.round(s.atk * A.atkMult);
      if (opts.buff === 'furious') s.atkInt *= 0.75;   // 高攻（1心制适配）：出手快三成+命中撞人，光堆攻数值没意义
      if (A.hpMult) { s.hp = Math.round(s.hp * A.hpMult); s.maxHp = s.hp; }
    }
    if (opts.elite) {
      const E = CONFIG.ROGUE.ELITE_AFFIX;
      s.elite = true;                                 // 实体携带精英标记（处决免疫/枭首判定读这个）
      s.hp *= E.statMult; s.maxHp = s.hp; s.atk *= E.statMult;
      s.scale *= E.scaleMult; s.drop *= E.dropMult;
      s.affix = Math.random() < 0.5 ? '狂暴' : '硬化';
      if (s.affix === '狂暴') s.atkInt *= 0.67;
    }
    if (opts.miniboss) {
      const M = CONFIG.ROGUE.MINIBOSS;
      s.hp *= M.statMult; s.maxHp = s.hp; s.atk *= M.statMult;
      s.scale *= M.scaleMult; s.drop = 0;             // 奖励由层结算给
      s.miniboss = true;
    }
    return s;
  }

  _spawnPoints() {
    const R = CONFIG.ROOM, sp = [];
    for (let i = 0; i < 12; i++) {                    // 刷新点全图随机撒（用户令：不再固定点位/固定从上方来），取用时再按离玩家距离过滤
      const cx = U.randInt(0, R.COLS - 1), ry = U.randInt(1, R.ROWS - 2);
      sp.push({ x: cx * R.TILE + R.TILE / 2, y: this.mapY + ry * R.TILE + R.TILE / 2 });
    }
    return sp;
  }

  // 精英定额打标：把本波中的一只指定为精英（预算用完即止，杜绝随机掉包）
  _tagEliteList(list) {
    if (!this.eliteBudget || this.eliteBudget <= 0 || !list.length) return;
    // 续玩重建时名单里可能已带精英标记：按“本房总额”补差，不重复叠加（否则读档一次多一只精英）
    this.eliteBudget = Math.max(0, this.eliteBudget - list.filter(m => m.elite).length);
    while (this.eliteBudget > 0) {
      const cands = list.filter(m => !m.elite);
      if (!cands.length) break;
      U.pick(cands).elite = true;
      this.eliteBudget--;
    }
  }

  // 词缀妖打标：本关新词缀每波保底1只（首秀），其余怪15%概率带任意已解锁词缀
  _tagBuffList(list, fresh) {
    const table = CONFIG.ROGUE.AFFIX_AT_STAGE;
    const ids = Object.keys(table).filter(s => +s <= this.stage).map(s => table[s]);
    if (!ids.length || !list.length) return;
    const cands = () => list.filter(m => !m.buff && !m.elite && m.variant !== 'boss');
    const nid = table[this.stage];
    if (fresh && nid && cands().length) U.pick(cands()).buff = nid;
    for (const m of cands()) if (Math.random() < 0.15) m.buff = U.pick(ids);
  }

  // 补波：从层曲线生成一批，落点避开玩家，带召唤圈提示
  _pawnToll() {                                       // 典当契：每波开始还1颗心当债（最后一颗庄家不收，借寿补得回来）；按波次守卫，续玩/重打同一波不重复扣
    const r = Rogue.run;
    if (r && r.contract === 'pawn' && r._pawnWaved !== r.wave) {
      r._pawnWaved = r.wave;
      if (r.hp > 1) {
        r.hp -= CONFIG.ROGUE.CONTRACTS.pawn.waveHpCost;
        this.float('典当还债 · -1条命', '#ff9f6b', 180, this.mapY + 100, 12);
      } else this.float('最后一条命，庄家不收', '#9aa0b5', 180, this.mapY + 100, 11);
    }
  }

  _nextWave(C) {
    if (Origins.has(Rogue.run, 'chiyi')) this._graceT = 3;   // 迟疑：新窝落地，妖物愣三秒
    const remain = this.quota - this.roomKills;
    const capBase = C.spawnCap + (this.waveMode ? Math.floor((Rogue.run.wave - 1) / 5) : 0);   // 同屏上限随波放宽（波30=+5）
    let cap = (this.cfg.layer <= 2 && Rogue.run.mode !== 'lever') ? Math.min(capBase, 4) : capBase;   // 序章同屏≤4（原3玩家嫌空）；读狗要压迫感不受序章温和限制
    if (Rogue.run.mode === 'normal') cap = Math.max(cap, 8);   // 平民同屏≥8（用户令：怪要密）
    const n = Math.max(1, Math.min(C.waveSize, cap - this.mobs.length, remain));
    const list = Rogue.spawnWave(this.cfg.layer, n);
    this._tagEliteList(list);
    this._tagBuffList(list, !this._buffTagged || Origins.has(Rogue.run, 'taozhai'));   // 讨债：每波必带词缀；常规只保底首秀窝
    this._buffTagged = true;
    const sp = this._spawnPoints().filter(p => U.dist(p.x, p.y, this.px, this.py) > 80);
    const pool = sp.length ? sp : this._spawnPoints();
    list.forEach((m, i) => {
      const s = this._mobStats(m.variant, this.cfg.layer, { elite: m.elite, miniboss: m.miniboss, buff: m.buff });
      if (m.skin) s.skin = m.skin;
      const p = pool[i % pool.length];
      s.x = p.x + U.randInt(-20, 20); s.y = p.y + U.randInt(-20, 20);
      s.home = { x: s.x, y: s.y };
      this.mobs.push(s);
      this._ringFx(s.x, s.y - 10, m.buff ? CONFIG.ROGUE.MOB_AFFIX[m.buff].color : '#7f5ddf', 26, 0.35);
      if (m.elite) {
        this._ringFx(s.x, s.y - 10, '#ff9f6b', 40, 0.5);
        this.float('精英现身！', '#ff9f6b', s.x, s.y - 44, 12);
        Sfx.play('summon');
      } else if (m.buff) {
        const A = CONFIG.ROGUE.MOB_AFFIX[m.buff];
        this.float(A.name + '妖', A.color, s.x, s.y - 44, 12);
      }
    });
    if (!this._waveHintShown) {                        // 补波提示：每房只飘一次，免得糊屏
      this._waveHintShown = true;
      this.float('妖气翻涌 · 余' + Math.max(0, this.quota - this.roomKills), '#9b8ae0', this.px, this.py - 66, 11);
    }
  }

  _spawnMobs(list) {
    const sp0 = this._spawnPoints();
    const spf = sp0.filter(p => U.dist(p.x, p.y, this.px || 180, this.py || 400) > 80);   // 随机点位也避开玩家
    const sp = spf.length ? spf : sp0;
    list.forEach((m, i) => {
      const s = this._mobStats(m.variant, this.cfg.layer, { elite: m.elite, miniboss: m.miniboss, buff: m.buff });
      if (m.skin) s.skin = m.skin;                   // 随机皮肤贴图（矢量史莱姆兜底）
      const p = sp[i % sp.length];
      s.x = p.x + U.randInt(-20, 20); s.y = p.y + U.randInt(-20, 20);
      s.home = { x: s.x, y: s.y };
      this.mobs.push(s);
      if (m.elite) this.float('精英现身！', '#ff9f6b', s.x, s.y - 44, 12);
      else if (m.debut) this.float('新妖首秀 · ' + ({ bomb: '自爆妖', split: '分裂妖', shielder: '盾卫妖', summoner: '唤妖师' }[m.variant] || '妖物'), '#c8a2ff', s.x, s.y - 58, 12);
      else if (m.buff) {
        const A = CONFIG.ROGUE.MOB_AFFIX[m.buff];
        this.float(A.name + '妖', A.color, s.x, s.y - 44, 12);
      }
    });
    this.mobsLeft = this.mobs.length;
  }

  _spawnBoss() {
    const r = Rogue.run;
    let m;
    if (this.waveMode && Rogue.isFinalWave(r.wave)) {
      // 波30终关：妖王=玩家自己的镜像「赢家」（职业精灵放大一号，final×1.3 血量乘区在 rogue 侧补上）
      m = Rogue.spawnMirrorBoss(r);
    } else {
      const B = CONFIG.ROGUE.BOSS, C = CONFIG.layerCfg(this.cfg.layer);
      const info = CONFIG.ROGUE.BOSS_LIST[(this.cfg.bossIdx || 1) - 1] || { slot: 'boss_05', name: '妖王' };
      const finalMult = info.final ? 1.3 : 1;        // 99 终极妖王额外加压（旧层流路径）
      const mm = r.mobMult || 1;                     // 模式倍率同步到妖王
      m = {
        variant: 'boss', boss: true, bossName: info.name, bossSlot: info.slot,
        hp: Math.round(B.hp * C.hpMult * 0.6 * finalMult * mm * (Origins.has(r, 'yaoluan') ? 0.8 : 1)),
        maxHp: Math.round(B.hp * C.hpMult * 0.6 * finalMult * mm * (Origins.has(r, 'yaoluan') ? 0.8 : 1)),   // 妖乱：妖王血-20%
        atk: Math.round(B.atk * C.atkMult * finalMult * mm),
        speed: (B.speed + C.speedAdd) * (this.waveMode ? Rogue.waveSpeedMult(r.wave) : 1),
        scale: B.scale, drop: 0, atkInt: 1.8, range: 30,
        ranged: null, shootT: 0, x: 0, y: 0, flash: 0, atkTimer: 1, wanderT: 0, tx: 0, ty: 0,
        home: null, summonStage: 0, miniboss: false, affix: null,
        bossPhase: 1, pat: null, patCd: 2.5, charge: null,
      };
    }
    m.x = CONFIG.ROOM.COLS * CONFIG.ROOM.TILE / 2;
    m.y = this.mapY + 120;
    m.home = { x: m.x, y: m.y };
    this.mobs.push(m);
    this.mobsLeft = 1;
    this.banner = { text: `妖王 · ${m.bossName} 出阵`, t: 2.5 };
    this.float('最可怕的东西：超长前摇和零帧起手', '#ff9f6b', 180, this.mapY + 60, 11);
    this.bossIntro = 1.1;                            // 出场黑幕+名帖（打击感三件套）
  }

  _summonBossAdds(boss) {
    const alive = this.mobs.filter(m => m.variant !== 'boss').length;
    const n = Math.min(CONFIG.ROGUE.BOSS.summonCount, CONFIG.ROGUE.BOSS.summonCap - alive);
    for (let i = 0; i < n; i++) {
      const s = this._mobStats('green', 3);
      s.x = boss.x + U.randInt(-60, 60); s.y = boss.y + U.randInt(20, 60);
      s.home = { x: s.x, y: s.y };
      this.mobs.push(s);
    }
    if (n > 0) {
      Sfx.play('summon');
      this.shake = 4;
      this._ringFx(boss.x, boss.y - 14, '#8e44ad', 80, 0.4);
      this.float('妖王唤出小妖！', '#ff6b81', this.px, this.py - 44, 13);
    }
  }

  // ---------- 工具 ----------
  float(text, color, x = this.px, y = this.py - 26, size = 12) {
    this.floats.push(new FloatText(x, y, text, color, { size }));
  }
  _hitstop(s) { this.hitstop = Math.max(this.hitstop || 0, s); }   // 顿帧：世界短暂定格（打击感）
  inMap(x, y) { return x > 8 && x < CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 8 && y > this.mapY + 8 && y < this.mapY + this.MH - 8; }

  // ---------- 帧循环 ----------
  update(dt) {
    const P = CONFIG.PLAYER, r = Rogue.run;
    if (this.hitstop > 0) { this.hitstop -= dt; return; }   // 顿帧：世界定格（打击感），一切表现一并暂停
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }
    if (this.bossIntro > 0) this.bossIntro -= dt;
    if (this.playerFlash > 0) this.playerFlash = Math.max(0, this.playerFlash - dt * 3);
    if (this.invuln > 0) this.invuln -= dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);
    if (this.hurtFx > 0) this.hurtFx = Math.max(0, this.hurtFx - dt * 2.4);
    // 燃血诀：每秒流失1%上限气血（不致死，战斗中才烧）
    this._drainT = (this._drainT || 0) + dt;
    if (this._drainT >= 1) {
      this._drainT -= 1;
      const rr = Rogue.run;
      if (Events.has(rr, 'ranxue') && this.state === 'fight' && rr.hp > 1)
        rr.hp = Math.max(1, rr.hp - Math.max(1, Math.round(Talents.maxHp(rr) * 0.01)));
    }
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.t += dt;
      if (p.t >= p.dur) { this.parts.splice(i, 1); continue; }
      if (p.vx != null && p.vy != null) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.9; p.vy *= 0.9; }   // 仅带速度的粒子（符纸/火圈/烧痕无速度，动了会NaN隐形）
    }
    for (const f of this.floats) f.update(dt);
    this.floats = this.floats.filter(f => !f.dead);

    // 冻结战局：常规弹窗态之外，行囊/遭遇奇遇/开门态赠装打开时世界同样暂停（看卡不该挨打）
      const paused = ['event', 'chest', 'talent', 'layer', 'elite', 'equip', 'branch', 'waveask', 'gift', 'contract', 'tip'].includes(this.state) ||
      (this.modal && (this.modal.kind === 'bag' || this.modal._keepDoors ||
        (this.modal.kind === 'event' && this.modal.encounter)));
    if (paused) {
      if (this.modal && this.modal.kind === 'waveask' && this.modal.cards) this._cardTick(dt);   // 读狗牌局：翻牌节奏照走表（弹窗暂停期唯一活着的推进器）
      // 挂机只代「杂活」弹窗（宝箱/装备）；技能三选一、奇遇抉择、层末三选、闸口买路钱必须玩家亲手点——保参与感
      const AUTO_KINDS = ['chest', 'equip'];
      if (this.idle && this.modal && AUTO_KINDS.includes(this.modal.kind)) {
        if (this.autoT === undefined) this.autoT = 0.6;
        this.autoT -= dt;
        if (this.autoT <= 0) { this.autoT = 0.6; this._autoModal(); }
      }
      return;
    }

    // 氪佬护底：功德恒不为负（有钱人透支不了这个字）——每帧钳制自愈，永远用得了道具
    if (Rogue.run.mode === 'whale' && Rogue.run.merit < 0) Rogue.run.merit = 0;

    // ---- v9 关卡机制：天降陨石/毒沼（预警圈收拢→结算；毒沼落地后成沼持续一段） ----
    if (this.stageHazard && this.state === 'fight') {
      const H = this.stageHazard, R2 = CONFIG.ROOM;
      this._hzT -= dt;
      if (this._hzT <= 0) {
        this._hzT = H.int * (0.85 + Math.random() * 0.3);
        const tx = U.randInt(40, R2.COLS * R2.TILE - 40);
        const ty = U.randInt(this.mapY + 60, this.mapY + this.MH - 40);
        this.hazards.push({ x: tx, y: ty, r: H.r, tele: H.tele, t: 0, kind: H.kind, dur: H.dur || 0, live: 0 });
      }
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i];
        h.t += dt;
        if (h.kind === 'meteor') {
          if (h.t >= h.tele) {                            // 落点结算：圈内=1心
            this._fireFx(h.x, h.y, Math.round(h.r * 1.4), 20);
            this._ringFx(h.x, h.y, '#ffd166', h.r * 2.4, 0.4);   // 落地火光冲击环（用户令：要看得见落石火光）
            this.shake = Math.max(this.shake, 5);
            if (U.dist(this.px, this.py, h.x, h.y) <= h.r + 10) this._hurtPlayer(1);
            this.hazards.splice(i, 1);
          }
        } else {                                          // poison：落地成沼，持续内踩=1心/0.5s
          if (!h.live && h.t >= h.tele) { h.live = h.dur; this._ringFx(h.x, h.y, '#7de89a', h.r, 0.5); }
          if (h.live > 0) {
            h.live -= dt;
            h._tick = (h._tick || 0) - dt;
            if (h._tick <= 0) { h._tick = 0.5; if (U.dist(this.px, this.py, h.x, h.y) <= h.r) this._hurtPlayer(1); }
            if (h.live <= 0) this.hazards.splice(i, 1);
          }
        }
      }
    }

    const keys = (typeof Main !== 'undefined' && Main.keys) || {};
    const ix = (keys['ArrowLeft'] || keys['a'] ? -1 : 0) + (keys['ArrowRight'] || keys['d'] ? 1 : 0);
    const iy = (keys['ArrowUp'] || keys['w'] ? -1 : 0) + (keys['ArrowDown'] || keys['s'] ? 1 : 0);
    if (ix || iy) this.idle = false;
    if (ix) this.face = ix;
    this.moving = !!(ix || iy);
    // 键盘接管时清掉触屏指令
    if (ix || iy) { this.walkTo = null; this.target = null; }
    // 点地移动 / 拖动摇杆：朝落点走，到达即停（无碰撞拦截；挂机托管时不抢方向盘）
    if (this.walkTo && !this.idle) {
      const dx = this.walkTo.x - this.px, dy = this.walkTo.y - this.py, dd = Math.hypot(dx, dy);
      if (dd < 7) { this.walkTo = null; this.moving = false; }
      else {
        const step = P.SPEED * Talents.speedMult(r) * dt;
        this._tryMove(dx / dd * step, dy / dd * step);
        if (Math.abs(dx) > 4) this.face = dx > 0 ? 1 : -1;
        this.moving = true;
      }
    }
    if (this.lungeT > 0) this.lungeT = Math.max(0, this.lungeT - dt);
    if (this.swingT > 0) this.swingT = Math.max(0, this.swingT - dt);
    this.atkTimer -= dt; this.skillCd = Math.max(0, this.skillCd - dt);
    if (this._shenliTipT > 0) this._shenliTipT -= dt;
    this._dashCd = Math.max(0, this._dashCd - dt);
    if (this._graceT > 0) this._graceT -= dt;         // 迟疑：波开头三秒妖物慢半拍的计时
    if (this.frozen > 0) { this.frozen -= dt; this.walkTo = null; }   // 冰冻：移动锁（解除前走不动）
    if (this.holdT > 0) { this.holdT -= dt; this.walkTo = null; if (this.holdT <= 0) this.holdKind = null; }   // 石化：移动锁
    if (this.slowT > 0) this.slowT -= dt;
    // 翻滚冲刺：位移优先级最高，冲刺帧无敌（躲弹幕/拉开自爆距离的唯一身法）
    if (this._dashT > 0) {
      this._dashT -= dt;
      this._tryMove(this._dashDir.x * P.SPEED * 3.4 * dt, this._dashDir.y * P.SPEED * 3.4 * dt);
      this.moving = true;
    }
    const spd = P.SPEED * Talents.speedMult(r) * (this.slowT > 0 ? 0.6 : 1);   // 词缀·减速：移速×0.6
    if ((ix || iy) && !this.frozen && this.holdT <= 0 && this.inMap(this.px, this.py)) {
      const l = Math.hypot(ix, iy) || 1;
      this._tryMove((ix / l) * spd * dt, (iy / l) * spd * dt);
    }
    // ---- v9 攻击全自动：战斗里玩家唯一的输入是走位。贴近=贪刀（手动全额），挂机=保命代打×0.7 ----
    if (this.state === 'fight' && !this.idle) {
      const near = this._nearestMob();
      const C = CONFIG.CLASSES[r.cls];
      const rng = C.atkRange || P.RANGE;
      const inputMove = !!(ix || iy || (this.walkTo && !this.frozen && this.holdT <= 0));
      if (near.m) {
        near.m.aggroed = true;                        // 交战即锁战意：双方相向不再僵持
        const skillRng = Math.max(rng, (C.skill && C.skill.radius) || 0);
        if (near.d <= skillRng && this.skillCd <= 0) this._castSkill(1);   // CD 好了就放
        if (near.d <= rng) {
          if (!inputMove && this._dashT <= 0) this.moving = false;
          if (this.atkTimer <= 0) this._attackMob(near.m, 1);
        } else if (!inputMove && this._dashT <= 0) {
          const step = spd * dt;
          this._tryMove((near.m.x - this.px) / near.d * step, (near.m.y - this.py) / near.d * step);
          this.face = near.m.x > this.px ? 1 : -1;
          this.moving = true;
        }
      } else if (!inputMove && this._dashT <= 0) this.moving = false;
    }
    if (this.idle) {
      this._autoTick(dt);
      Save.gainDaily(dt * CONFIG.ROGUE.XIANG_RATE / 60);   // 今日香火：挂机累积
    }

    // 关间卡（v9）：清场后门牌即卡牌，点击即进。挂机 1.4s 后代选非押命卡；妖穴=押血签字的决策，托管永不代点（红线）
    if (this.state === 'clear' && this.cards) {
      if (this.idle && !this._cardPicked && this._cardT <= 0) this._cardT = 1.4;
      if (this._cardT > 0 && !this._cardPicked) {
        this._cardT -= dt;
        if (this._cardT <= 0) {
          const cand = this.cards.filter(d => d.type !== 'lair');
          if (cand.length) {
            const wgt = { boss: 5, chest: 4, event: 3, combat: 2 };
            const t = (this.doorPref && cand.find(d => d.type === this.doorPref)) ||
                      cand.slice().sort((a, b) => (wgt[b.type] || 1) - (wgt[a.type] || 1))[0];
            if (this.cards.some(d => d.type === 'lair')) Rogue.run._taunt = '你只是怕了';   // 放着押命卡不点：韭姐式补刀
            this._enterCard(t);
          } else this._cardT = 0;                     // 只剩妖穴卡：等玩家亲手签字
        }
      }
    }

    this._updateMobs(dt);
    this._updateMinions(dt);
    this._updateBullets(dt);
    // 燃灯符阵：地面灼烧区 0.5s 一跳（战斗中结算）
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const zn = this.zones[i];
      zn.t += dt; zn.tick -= dt;
      if (zn.tick <= 0 && this.state === 'fight') {
        zn.tick = 0.5;
        for (const t of this.mobs) {
          if (t.hp > 0 && U.dist(t.x, t.y, zn.x, zn.y) <= zn.r)
            this._dealDamage(t, Math.round(Talents.atk(r) * 0.25 * this._outMult()), '符阵');
        }
      }
      if (zn.t >= zn.dur) this.zones.splice(i, 1);
    }

    // 战斗结束判定
    if (this.state === 'fight') {
      const C = CONFIG.layerCfg(this.cfg.layer);
      // ---- 天降奇石（2026-11-25 用户拍板）：每波随机落一颗，走过去摸；集满3~6颗（每轮重掷）灭杀技就绪，手点清屏 ----
      if (!this.modal && this.waveMode && !this.bossWave) {
        const r1 = Rogue.run, ST = CONFIG.ROGUE.STONE;
        if (this._stoneWave !== r1.wave) {            // 新波开：掷这一波掉不掉（约75%）
          this._stoneWave = r1.wave;
          this._stoneT = Math.random() < ST.chance ? ST.delayMin + Math.random() * (ST.delayMax - ST.delayMin) : null;
        }
        if (this._wipeCutT > 0) this._wipeCutT -= dt;
        if (this._wipeWait > 0) this._wipeWait -= dt;   // 清屏后的等待：金光驻留，缓一拍再进下一波
        if (this.stone) {
          this.stone.t += dt;
          if (this.stone.phase === 'warn' && this.stone.t >= ST.warnT) {
            this.stone.phase = 'live'; this.stone.t = 0;
            this._ringFx(this.stone.x, this.stone.y, '#ffd166', 34, 0.5);
            Sfx.play('summon');
            this.float('天降奇石！', '#ffd166', this.stone.x, this.stone.y - 30, 13);
          } else if (this.stone.phase === 'live') {
            if (U.dist(this.px, this.py, this.stone.x, this.stone.y) < ST.pickR) {   // 走过去摸到=收集
              this.stone = null; this._stoneT = null;
              r1.stoneHave = (r1.stoneHave || 0) + 1;
              Sfx.play('levelup');
              this._ringFx(this.px, this.py - 10, '#ffd166', 48, 0.5);
              if (r1.stoneHave >= r1.stoneNeed) {
                this.float('奇石集满 · 灭杀技就绪！', '#ffe66d', this.px, this.py - 56, 14);
                this.banner = { text: '灭杀技就绪 · 底栏点亮，想清哪波点哪波', t: 2.5 };
              } else this.float(`奇石 +1（${r1.stoneHave}/${r1.stoneNeed}）`, '#ffd166', this.px, this.py - 56, 13);
            } else if (this.stone.t >= ST.liveT) {     // 停6秒没人摸：化尘溜走
              this.float('奇石化尘溜走', '#9aa0b5', this.stone.x, this.stone.y - 24, 11);
              this.stone = null; this._stoneT = null;
            }
          }
        } else if (this._stoneT != null) {             // 落石预告倒计时
          this._stoneT -= dt;
          if (this._stoneT <= 0) {
            this._stoneT = null;
            const p = this.clampPoint(40 + Math.random() * (CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 80), this.mapY + 60 + Math.random() * (this.MH - 100));
            this.stone = { phase: 'warn', x: p.x, y: p.y, t: 0 };
          }
        }
      }
      if (this.quota) {                               // 讨伐配额房：配额=房长，杀满即开门（余妖撤退，不要求清场）
        const floorN = Rogue.run.mode === 'normal' ? 8 : (this.cfg.layer <= 2 ? Math.min(C.spawnCap, 3) : C.spawnCap);   // 单屏下限（用户令：场上始终保持的下限，死一只当场补齐；平民≥8）
        if (this.roomKills < this.quota && this.mobs.length < floorN &&
            !(Rogue.run.mode !== 'normal' && this.cfg.layer <= 2 && this.roomKills === 0)) {   // 序章杀过妖才补波：开局2只打完才进下一波（平民要密度，开局就补满）
          this._nextWave(C);
        } else if (this.roomKills >= this.quota && !(this._wipeWait > 0)) {   // 灭杀清屏后停一拍再走清波流程
          if (this.mobs.length) {                     // 讨伐已满：余妖遁走（不算击杀）
            for (const m of this.mobs) this._ringFx(m.x, m.y - 10, '#9aa0b5', 26, 0.4);
            this.float('余妖退散 · 讨伐已满', '#9aa0b5', this.px, this.py - 60, 12);
            this.mobs.length = 0;
            this.mobsLeft = 0;
          }
          this._onRoomCleared();
        }
      } else if (this.mobsLeft <= 0) this._onRoomCleared();
    }

    // 升级三选一（清房瞬间升级也要当场弹：先记住回来时是战斗还是清房）
    if ((this.state === 'fight' || this.state === 'clear') && r.pendingPicks > 0 && !this.modal) {
      this._talentBack = this.state;
      this.state = 'talent';
      const picks = Talents.draw3(r);
      if (Origins.has(r, 'xueer')) {                  // 学而不厌：四选一（防重取一张补位）
        const extra = Talents.draw3(r).find(o => !picks.some(p => p.id === o.id));
        if (extra) picks.push(extra);
      }
      this.modal = { kind: 'talent', picks };
    }
  }

  // 位移（装饰已改为纯视觉不碰撞——点怪追打必须顺，石头不许拦路）：仅边界钳制
  clampPoint(x, y) {                                  // 拖动摇杆用：把任意点夹回竞技场范围
    return {
      x: U.clamp(x, 14, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 14),
      y: U.clamp(y, this.mapY + 16, this.mapY + this.MH - 6),
    };
  }

  _tryMove(dx, dy) {
    if (dx === 0 && dy === 0) return;
    this.px = U.clamp(this.px + dx, 14, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 14);
    this.py = U.clamp(this.py + dy, this.mapY + 16, this.mapY + this.MH - 6);
  }

  _nearestMob() {
    let best = null, bd = 1e9;
    for (const m of this.mobs) {
      const d = U.dist(m.x, m.y, this.px, this.py);
      if (d < bd) { bd = d; best = m; }
    }
    return { m: best, d: bd };
  }

  // ---------- 打击感特效 ----------
  _spark(x, y, color, n = 4, spd = 55) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = spd * (0.5 + Math.random());
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, dur: 0.3, color, size: 3 });
    }
  }
  _ringFx(x, y, color, r1 = 70, dur = 0.28, color2) {
    this.parts.push({ ring: true, x, y, r0: 10, r1, t: 0, dur, color, color2 });
  }
  _lineFx(x1, y1, x2, y2, color, dur = 0.16) {
    this.parts.push({ line: true, x1, y1, x2, y2, t: 0, dur, color });
  }
  _slipFx(x1, y1, x2, y2, arc = 8, tint) {
    const T = SkillFx.TINT[tint] || SkillFx.TINT.gold;          // 流派色板：转职后符纸换装（金/火橙/雷紫/冰蓝/青魂）
    this.parts.push({ slip: true, x: x1, y: y1, tx: x2, ty: y2, arc, t: 0, dur: 0.35, color: tint || '' });
    this.parts.push({ x: x1, y: y1, vx: 30, vy: -20, t: 0, dur: 0.25, color: T.slip, size: 3 });   // 起手光×2（随流派）
    this.parts.push({ x: x1 - 5, y: y1 + 3, vx: -22, vy: -16, t: 0, dur: 0.2, color: T.trail, size: 2 });
  }
  _fireFx(x, y, rad, sparks = 12) {
    this.parts.push({ fire: true, x, y, r: rad, t: 0, dur: 0.5, color: 'rgba(255,105,40,0.5)' });
    this.parts.push({ fire: true, x, y, r: rad * 0.6, t: 0, dur: 0.35, color: 'rgba(255,180,80,0.55)' });   // 内焰双层
    this.parts.push({ scorch: true, x, y, r: rad * 0.8, t: 0, dur: 1.4, color: '' });   // 地表烧痕
    for (let i = 0; i < sparks; i++) {                    // 火星外溅（特效×2）
      const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 60;
      this.parts.push({ x, y: y - 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5 - 40, t: 0, dur: 0.5, color: '#ff9f6b', size: 3 });
    }
  }

  // 斩杀（剑客·断金）：普攻/滑砍主目标低于斩杀线直接处决；妖王守关免疫，精英需枭首
  _tryExecute(m) {
    const r = Rogue.run;
    const line = Talents.exeLine(r);
    if (line <= 0 || !m || m.hp <= 0 || m.boss || m.miniboss) return false;
    if (m.elite && Talents.count(r, 29) <= 0) return false;
    if (m.hp / m.maxHp >= line) return false;
    m.hp = 0;
    this._killMob(m);
    this._hitstop(0.07); this.shake = Math.max(this.shake, 3);   // 顿帧：处决
    this._spark(m.x, m.y - 14, '#f2f6ff', 10, 80);
    this._ringFx(m.x, m.y - 12, '#e6edf2', 42, 0.3);
    this.float('斩！', '#ff6b81', m.x, m.y - 44, 16);
    Sfx.play('die');
    if (Talents.count(r, 29) > 0) {                     // 枭首：斩杀回气
      const mh = Talents.maxHp(r);
      const heal = Math.round(mh * 0.05 * Talents.stack(r, 29));
      r.hp = Math.min(mh, r.hp + heal);
      if (heal > 0) this.float(`枭首 +${heal}`, '#ff6b81', this.px, this.py - 40, 11);
    }
    return true;
  }

  // 玄冰减速（道士·凝霜 / 冰符普攻）：命中挂减速，蓝菱标可见
  _chill(m, forceMult) {
    const r = Rogue.run;
    const mult = forceMult || Talents.chillMult(r);
    if (mult >= 1 || !m || m.hp <= 0) return;
    m.chill = { t: 1.5, mult };
    if (!m._chilled) { this.float('缓', '#6ab4f0', m.x, m.y - 40, 11); m._chilled = true; }
  }

  // 点燃灼烧：0.5s 跳一次火伤（余烬+朱砂延时、燃魂增伤、天师叠层），挂机折损同步生效
  _ignite(m, mult) {
    const r = Rogue.run;
    const stacks = m.burn ? Math.min(1 + Math.floor(Talents.stack(r, 35)), (m.burn.stacks || 1) + 1) : 1;   // 天师：叠层上限随深度
    m.burn = {
      stacks,
      t: CONFIG.BATTLE.BURN_TURNS + Math.floor(Talents.stack(r, 12)) + Talents.stack(r, 32),
      tick: 0.5,
      dmg: Math.max(1, Math.round(Talents.atk(r) * 0.15 * mult * (1 + 0.3 * Talents.stack(r, 31)) * stacks)),
    };
    this._spark(m.x, m.y - 14, '#ff7043', 3, 35);
    if (stacks > 1) this.float(`灼烧×${stacks}`, '#ff9f6b', m.x, m.y - 38, 11);
  }

  // 条件buff收集（显示用）：魂=积魂 / 斩=可斩杀 / 盾=金钟罩 / 怒=血怒 / 骨=妖骨 / 疾=杀阵 / 护=无敌
  _buffList(r) {
    const out = [], now = performance.now();
    if (r.branch1 === 'gui') out.push({ k: '魂' + (r._guiSouls || ''), c: '#9be8d8' });
    const exeTgt = this.target || this._rampKey;
    const line = Talents.exeLine(r);
    if (line > 0 && exeTgt && exeTgt.hp > 0 && !exeTgt.boss && !exeTgt.miniboss &&
        (exeTgt.elite ? Talents.count(r, 29) > 0 : true) &&
        exeTgt.hp / exeTgt.maxHp < line) out.push({ k: '斩', c: '#ff6b81' });
    if (r.shield > 0) out.push({ k: '盾', c: '#6ab4f0', t: r.shield / Talents.maxHp(r) });
    if (Talents.count(r, 9) > 0 && r.hp < Talents.maxHp(r) * 0.5) out.push({ k: '怒', c: '#ff6b81' });
    if (Talents.count(r, 17) > 0 && r.hp < Talents.maxHp(r) * 0.3) out.push({ k: '骨', c: '#7de89a' });
    if (Talents.count(r, 21) > 0 && r._slaughterT && now - r._slaughterT < 1500)
      out.push({ k: '疾', c: '#ffd166', t: 1 - (now - r._slaughterT) / 1500 });
    if (this.invuln > 0.5) out.push({ k: '护', c: '#6ab4f0', t: this.invuln / 2 });
    return out;
  }

  // 挥砍刀身：沿角度 a 画一柄带描边的窄刀（刀根窄、刀尖宽）
  _drawBlade(ctx, a, color) {
    const c = Math.cos(a), s = Math.sin(a), nx = -s, ny = c;
    ctx.beginPath();
    ctx.moveTo(c * 10 + nx * 1.5, s * 10 + ny * 1.5);
    ctx.lineTo(c * 37 + nx * 4, s * 37 + ny * 4);
    ctx.lineTo(c * 40, s * 40);
    ctx.lineTo(c * 37 - nx * 1, s * 37 - ny * 1);
    ctx.lineTo(c * 10 - nx * 1, s * 10 - ny * 1);
    ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = 'rgba(18,24,40,0.85)'; ctx.lineWidth = 1; ctx.stroke();
  }

  _dealDamage(m, dmg, label) {
    const r = Rogue.run;
    const pierceAll = Origins.has(r, 'pojun');        // 破军星：无视一切减伤（天赋破甲只穿高防，两者叠加）
    if (m.affix === '硬化' && !pierceAll) dmg = Math.round(dmg * 0.7);
    if (m.buff === 'tough' && !(Talents.armorPierce(r) || pierceAll)) dmg = Math.round(dmg * 0.55);   // 词缀·高防：承伤×0.55
    if (m.hp > 0 && Talents.weakOnHit(r)) {         // 虚弱符：命中上减速叠层（刷新3秒）
      m.weakS = Math.min(3, (m.weakS || 0) + 1);
      m.weakT = performance.now() + 3000;
    }
    if (m.hp > 0 && Origins.has(r, 'shigu')) {      // 蚀骨蛊：命中附蚀毒（3秒每秒掉血，随波蜕变）
      m.poison = { t: 3, dps: Origins.SHIGU_DPS[Origins.gstage(r, 'shigu')] };
    }
    if (m.shieldT > 0 && !pierceAll) dmg = Math.round(dmg * 0.5);   // 妖盾：盾卫所护减伤50%（破军星无视）
    const mh = Talents.maxHp(r), hpPct = mh ? r.hp / mh : 1;
    // ---- 奇功伤害层（源状态×目标状态；燃血/破釜/搏命/黄泉/摄魂/妖潮/寒髓/迅雷） ----
    if (Events.has(r, 'ranxue')) dmg *= 1.3;
    if (Events.has(r, 'pofu') && hpPct >= 1) dmg *= 1.5;
    if (Events.has(r, 'gudu') && hpPct < 0.4) dmg *= 1.3;
    if (Events.has(r, 'huangquan') && hpPct < 0.2) dmg *= 1.5;
    if (Events.has(r, 'shezhao') && r._sheZhaoT && performance.now() - r._sheZhaoT < 1500) dmg *= 1.2;
    if (Events.has(r, 'yaochao')) dmg *= 1 + Math.min(0.45, 0.03 * (this._yaochao || 0));
    if (Events.has(r, 'hansui') && m.chill) dmg *= 1.25;
    if (Events.has(r, 'xunlei')) dmg *= 0.8;
    dmg = Math.round(dmg);
    m.hp -= dmg; m.flash = 1;
    // 击退：沿受击方向弹开一小段
    const d = U.dist(this.px, this.py, m.x, m.y) || 1;
    const kb = m.boss || m.miniboss ? 3 : 6;
    m.x = U.clamp(m.x + (m.x - this.px) / d * kb, 12, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 12);
    m.y = U.clamp(m.y + (m.y - this.py) / d * kb, this.mapY + 14, this.mapY + this.MH - 10);
    this._spark(m.x, m.y - 14, '#fff3c4', 6, 55);
    if (label) this.float(`${label} -${dmg}`, '#ff9f6b', m.x, m.y - 30, 12);
    else this.float(`-${dmg}`, '#fff', m.x + U.randInt(-6, 6), m.y - 24);
    if (m.hp <= 0) this._killMob(m);
  }

  // 挂机托管伤害折损出口（动手才全额，挂机×IDLE_DMG_MULT）
  _outMult() { return this.idle ? CONFIG.ROGUE.IDLE_DMG_MULT : 1; }

  _attackNearest(mult) {
    const { m, d } = this._nearestMob();
    const rng = CONFIG.CLASSES[Rogue.run.cls].atkRange || CONFIG.PLAYER.RANGE;
    if (!m || d > rng) return;
    this._attackMob(m, mult);
  }

  // 普攻单体（点怪追打 / 挂机托管 / J键共用）；mult=挂机七折，手动全额
  _attackMob(m, mult = 1) {
    const r = Rogue.run;
    const rng = CONFIG.CLASSES[r.cls].atkRange || CONFIG.PLAYER.RANGE;
    if (!m || m.hp <= 0 || U.dist(this.px, this.py, m.x, m.y) > rng) return;
    let dmg = Talents.atk(r) * mult;
    if (r.cls === 'swordsman') {                      // 破绽：连打同怪第3刀起增伤（换目标重置）
      if (this._rampKey === m) this._rampN = Math.min(10, this._rampN + 1);
      else { this._rampKey = m; this._rampN = 1; }
      dmg *= Talents.focusRamp(r, this._rampN);
    }
    let crit = false;
    if (r.branch1 === 'fu' && r.branch2 === 'tianshi' && Math.random() < 0.15) {   // 雷符普攻暴击
      dmg *= 2; crit = true;
    }
    // ---- 奇功普攻层：连珠/金身残照/余霜/迅雷 ----
    let forcedCrit = false;
    if (Events.has(r, 'lianzhu')) {                   // 连珠：每第3次普攻必暴击
      this._atkN = (this._atkN || 0) + 1;
      if (this._atkN % 3 === 0) { dmg *= 2; forcedCrit = true; }
    }
    if (Events.has(r, 'jinzhao') && (r.shield || 0) > 0) dmg *= 1.2;   // 金身残照
    if (this._yushuangReady) { dmg *= 1.5; this._yushuangReady = false; this.float('余霜！', '#6ab4f0', m.x, m.y - 50, 12); }
    dmg = Math.round(dmg);
    this.atkTimer = CONFIG.PLAYER.ATK_INT * Talents.atkIntMult(r) * (Events.has(r, 'xunlei') ? 0.74 : 1);   // 迅雷罡：攻速+35%
    Sfx.play('atk');
    const aim = Math.atan2(m.y - 12 - (this.py - 14), m.x - this.px);
    const ranged = r.cls === 'taoist';
    if (this._tryExecute(m)) { this._swingFx(aim); return; }   // 斩杀：处决残血（吃本次攻击）
    const atkFx = ranged && r.branch2 === 'tianshi' ? 'atk_tianshi'
      : ranged ? 'atk_taoist' : r.cls === 'monk' ? 'atk_monk' : 'atk_swordsman';
    SkillFx.play(atkFx, this, { m, aim });            // 普攻特效走 SkillFx 独立条目（改特效不碰逻辑）
    this._dealDamage(m, dmg);
    if (r.cls === 'monk') SkillFx.play('atk_monk_hit', this, { m });   // 掌击落点金环
    if (crit || forcedCrit) {
      this.float('暴击！', '#ffe66d', m.x, m.y - 46, 14);
      if (r.branch2 === 'tianshi') this._thunderFx(m);                  // 雷暴击：劈大雷
      if (Events.has(r, 'dizhen') && m.hp > 0) this._freeze(m, 0.8);   // 震地：暴击眩晕
    }
    if (Events.has(r, 'shixue') && m.hp > 0) r.hp = Math.min(Talents.maxHp(r), r.hp + 2);   // 噬血
    if (r.branch1 === 'fu' && r.branch2) {            // 符修普攻元素
      const FH = CONFIG.BRANCH.FU_HIT[r.branch2];
      if (FH.ignite && m.hp > 0) this._ignite(m, mult);
      if (FH.chill && m.hp > 0) this._chill(m, FH.chill);
      if (r.branch2 === 'tianshi') this._thunderFx(m);         // 雷符普攻：天雷直落（无符纸）
    }
    if (ranged && m.hp > 0) {
      this._ignite(m, mult);                          // 火符点燃：灼烧跳伤
      this._chill(m);                                 // 凝霜：玄冰减速
    }
    // 连刃：概率追击一段
    if (m.hp > 0 && Math.random() < 0.1 * Talents.count(r, 19)) {
      this._dealDamage(m, Math.round(dmg * 0.6));
      this.float('连刃！', '#ffe66d', m.x, m.y - 42, 11);
    }
    if (!ranged) {
      const d = U.dist(this.px, this.py, m.x, m.y) || 1;
      const lk = 18 / d;                              // 攻击前冲：朝目标窜一小步（远程不窜）
      this.lungeVX = (m.x - this.px) * lk; this.lungeVY = (m.y - this.py) * lk;
      this.lungeT = 0.16;
    }
    // 溅射天赋
    const sp = Talents.splashMult(r);
    if (sp > 0) {
      for (const t of this.mobs) {
        if (t !== m && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) < 60) this._dealDamage(t, Math.round(dmg * sp));
      }
    }
    // 剑芒：普攻弹射最近另一妖
    if (Events.has(r, 'jianmang')) {
      let best = null, bd = 90;
      for (const t of this.mobs) {
        if (t === m || t.hp <= 0) continue;
        const dd = U.dist(t.x, t.y, m.x, m.y);
        if (dd < bd) { bd = dd; best = t; }
      }
      if (best) {
        this._lineFx(m.x, m.y - 12, best.x, best.y - 12, '#c8a2ff', 0.15);
        this._dealDamage(best, Math.round(dmg * 0.5), '剑芒');
      }
    }
  }

  _swingFx(aim) {
    this.swingA0 = aim - 1.25; this.swingA1 = aim + 1.25;
    this.swingT = 0.22;
  }

  _palmFx(aim) {                                      // 和尚金刚掌：掌风弧（绘制走金色分支，无刀身）
    this.swingA0 = aim - 1.15; this.swingA1 = aim + 1.15;
    this.swingT = 0.22;
  }

  // 当前技能名（转职后按流派换名）
  _skillName() {
    const r = Rogue.run;
    if (r.branch1 === 'gui') return CONFIG.BRANCH.GUI_SKILL[r.branch2 || 'none'];
    const base = CONFIG.CLASSES[r.cls].skill;
    return r.branch2 ? ((CONFIG.BRANCH.FU_NAME[r.cls] || {})[r.branch2] || base.name) : base.name;
  }

  // 符修技能：基础技能 × 流派修饰（二转后生效）
  _fuSkill(r) {
    const base = { ...CONFIG.CLASSES[r.cls].skill };
    const sch = r.branch2 ? CONFIG.BRANCH.SCHOOLS.fu.find(s => s.id === r.branch2) : null;
    if (sch) {
      base.name = (CONFIG.BRANCH.FU_NAME[r.cls] || {})[sch.id] || base.name;
      base.mult = +(base.mult * (1 + sch.mult)).toFixed(2);
      base.crit = sch.crit; base.freeze = sch.freeze; base.spread = sch.spread;
    }
    return base;
  }

  // 定身（冰符·北冥）：妖王守关减半
  _freeze(m, dur) {
    if (!m || m.hp <= 0) return;
    if (m.boss || m.miniboss) dur *= 0.5;
    m.frozen = { t: dur };
    this.float('定身', '#6ab4f0', m.x, m.y - 38, 11);
  }

  // 二转流派命中特效：一眼认出流派（走 SkillFx 独立条目——天师落雷/龙虎爆燃/北冥霜环）
  _schoolFx(m) {
    const r = Rogue.run;
    if (r.branch1 !== 'fu' || !r.branch2 || m.hp <= 0) return;
    SkillFx.play('school_' + r.branch2, this, { m });
  }

  // 天师落雷：头顶劈下分叉闪电（双描加粗，落点闪圈）
  _thunderFx(m) {
    const mx = m.x, my = m.y;
    const seg = (x1, y1, x2, y2, c) => {              // 双描加粗：主雷更醒目
      this._lineFx(x1, y1, x2, y2, c, 0.3);
      this._lineFx(x1 + 2, y1, x2 + 2, y2, c, 0.3);
    };
    seg(mx, my - 110, mx - 9, my - 76, '#f0e6ff');
    seg(mx - 9, my - 76, mx + 8, my - 46, '#c8a2ff');
    seg(mx + 8, my - 46, mx, my - 12, '#f0e6ff');
    this._lineFx(mx - 3, my - 60, mx - 18, my - 30, '#c8a2ff', 0.26);   // 左分叉
    this._lineFx(mx + 4, my - 55, mx + 20, my - 28, '#c8a2ff', 0.26);   // 右分叉
    this._ringFx(mx, my - 10, '#f0e6ff', 22, 0.16);                      // 落点闪圈
    this._spark(mx, my - 12, '#e8d9ff', 16, 70);
  }

  // 暴击结算：返回放大后伤害并飘字
  _rollCrit(dmg, chance, m) {
    if (chance > 0 && Math.random() < chance) {
      this.float('暴击！', '#ffe66d', m.x, m.y - 46, 14);
      this._spark(m.x, m.y - 14, '#fff3c4', 6, 70);
      this._hitstop(0.03); this.shake = Math.max(this.shake, 2);              // 顿帧：暴击
      if (Events.has(Rogue.run, 'dizhen') && m.hp > 0) this._freeze(m, 0.8);   // 震地：暴击眩晕
      return Math.round(dmg * 2);
    }
    return dmg;
  }

  // 职业技能统一出口：mult=伤害倍率（挂机0.7/手动1）；center=道士AOE圆心（缺省以己为中心）
  // 返回 true=已施放（消耗冷却）；false=落空/条件不足（不耗冷却）
  _castSkill(mult, center) {
    const r = Rogue.run;
    const sc = r.branch1 ? CONFIG.ROGUE.SKILL_SHENLI : 0;       // 一转后技能吃灵力（用户定起步10；一转前照旧免费——新手期不添负担）
    if (sc && r.shenli < sc) {                                  // 灵力不够：哑火，半秒后再试，三秒提一句免刷屏
      this.skillCd = Math.max(this.skillCd, 0.5);
      if (!(this._shenliTipT > 0)) { this._shenliTipT = 3; this.float('灵力不够 · 技能哑火', '#9aa0b5', 180, this.mapY + 100, 11); }
      return false;
    }
    if (r.branch1 === 'gui') {
      const ok = this._castGui(mult);
      if (ok && sc) r.shenli -= sc;                             // 鬼仙技能同样吃灵力：召出去了才扣
      return ok;
    }
    const S = this._fuSkill(r);
    if (this.skillCd > 0) return false;
    const dmgM = mult * (1 + 0.2 * Talents.count(r, 42));       // 敕令：技能伤害+20%
    const radM = 1 + 0.25 * Talents.count(r, 43);               // 符阵：范围+25%
    const cdM = Talents.count(r, 44) ? 0.75 : 1;                // 万法归一：冷却-25%
    if (r.cls === 'swordsman') {
      const { m, d } = this._nearestMob();
      const rng = (CONFIG.CLASSES[r.cls].atkRange || CONFIG.PLAYER.RANGE) + (Talents.count(r, 43) ? 12 : 0);
      if (!(m && d <= rng)) return false;
      Sfx.play('skill');
      SkillFx.play('skill_swordsman', this, { m, color: S.color || '#3fa7c4' });   // 破风斩：独立条目
      let dmg = Math.round(Talents.atk(r) * S.mult * dmgM);
      dmg = this._rollCrit(dmg, S.crit, m);
      this._dealDamage(m, dmg, S.name);
      this._schoolFx(m);
      if (r.branch1 === 'fu' && !S.spread && m.hp > 0) this._ignite(m, mult);   // 符修一转：符刃附火
      if (S.freeze && m.hp > 0) this._freeze(m, S.freeze);
      if (S.spread && m.hp > 0) this._ignite(m, mult);          // 龙虎：斩击点燃
    } else if (r.cls === 'taoist') {
      const cx = center ? center.x : this.px, cy = center ? center.y : this.py;
      const rad = S.radius * radM * (Events.has(r, 'sanwei') ? 1.4 : 1);   // 三昧真火：范围+40%
      const hitList = [];
      for (const t of [...this.mobs]) {
        if (t.hp > 0 && U.dist(t.x, t.y, cx, cy) <= rad) {
          let dmg = Math.round(Talents.atk(r) * S.mult * dmgM);
          dmg = this._rollCrit(dmg, S.crit, t);
          this._dealDamage(t, dmg, S.name);
          this._schoolFx(t);
          if (t.hp > 0) {
            this._ignite(t, mult);                      // 灼烧：持续跳火伤
            this._chill(t);                             // 凝霜：玄冰减速
            if (S.freeze) this._freeze(t, S.freeze);    // 北冥：冰爆定身
          }
          hitList.push(t);
        }
      }
      if (!hitList.length) {
        if (center) {                               // 手动落空：符照飞给反馈，免冷却
          for (let i = 0; i < 3; i++) this._slipFx(this.px, this.py - 16, cx, cy, 8 + i * 6, SkillFx.tintKey(r));
          this._fireFx(cx, cy, S.radius * 0.5);
          this.float('落空', '#9aa0b5', cx, cy - 20, 11);
          Sfx.play('atk');
          return true;
        }
        return false;                               // 托管空放：无声失败
      }
      Sfx.play('skill');
      if (r.branch2 === 'tianshi') SkillFx.play('skill_taoist_tianshi', this, { cx, cy, rad });   // 五雷正法：独立条目
      else SkillFx.play('skill_taoist', this, { cx, cy, rad, branch2: r.branch2 });   // 撒火符：独立条目（含流派色环）
      this.float(`${S.name}！`, '#c8a2ff', cx, cy - 34, 13);
      if (sc) r.shenli -= sc;                         // 灵力账：真放出去了才扣（落空免扣）
      if (r.branch1 === 'fu') {                         // 符修一转：散符——左右两枚副符齐掷
        for (const off of [-60, 60]) {
          const ox = U.clamp(cx + off, 16, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 16), oy = cy + U.randInt(-15, 15);
          if (r.branch2 === 'tianshi') this._thunderFx({ x: ox, y: oy });   // 天师副符也是天雷直落
          else this._slipFx(this.px, this.py - 16, ox, oy, 8, SkillFx.tintKey(r));
          for (const t of [...this.mobs]) {
            if (t.hp > 0 && U.dist(t.x, t.y, ox, oy) <= rad * 0.6) {
              this._dealDamage(t, Math.round(Talents.atk(r) * S.mult * dmgM * 0.6), '散符');
              this._schoolFx(t);
              if (t.hp > 0) {
                this._ignite(t, mult * 0.6);
                this._chill(t);
                if (S.freeze) this._freeze(t, S.freeze);
              }
            }
          }
          this._fireFx(ox, oy, rad * 0.5);
        }
        this.float('散符齐掷！', '#ff9f6b', cx, cy - 52, 11);
      }
      if (Talents.count(r, 33) > 0 && Math.random() < 0.2) {   // 五雷：20% 落雷补一刀
        const bolt = U.pick(hitList);
        this._lineFx(cx, cy - 40, bolt.x, bolt.y - 12, '#c8a2ff', 0.2);
        this._dealDamage(bolt, Math.round(Talents.atk(r) * mult), '五雷');
        this.float('五雷轰顶！', '#c8a2ff', bolt.x, bolt.y - 46, 12);
      }
    } else if (r.cls === 'monk') {
      const mh = Talents.maxHp(r);
      const rad = (S.radius + Talents.chantRadius(r)) * radM * (Events.has(r, 'sanwei') ? 1.4 : 1);   // 三昧真火：范围+40%
      const inR = this.mobs.filter(t => t.hp > 0 && U.dist(t.x, t.y, this.px, this.py) <= rad);
      if (!inR.length && r.hp >= mh * 0.6) return false;   // 无怪且血量健康：不空放
      Sfx.play('skill');
      SkillFx.play('skill_monk', this, { rad });        // 金刚念咒：独立条目
      this.float(`${S.name}！`, '#ffe66d', this.px, this.py - 34, 13);
      let dm = 1;
      if (Talents.count(r, 39) > 0) dm *= 1.2;                          // 伏魔
      if (Talents.count(r, 40) > 0 && r.hp < mh * 0.3) dm *= 1.5;       // 舍利：濒血爆发
      if (Events.has(r, 'wuxiang')) dm *= 1.5;                          // 伏魔无相：念咒×1.5
      for (const t of inR) {
        let dmg = Math.round(Talents.atk(r) * S.mult * mult * dm * dmgM);
        dmg = this._rollCrit(dmg, S.crit, t);
        this._dealDamage(t, dmg, S.name);
        this._schoolFx(t);
        if (S.freeze && t.hp > 0) this._freeze(t, S.freeze);
        if (S.spread && t.hp > 0) this._ignite(t, mult);
      }
      if (r.branch1 === 'fu') {                         // 符修一转：燃灯符阵——脚下留灼烧阵 2.5 秒
        this.zones.push({ x: this.px, y: this.py, r: Math.max(50, rad * 0.8), t: 0, dur: 2.5, tick: 0 });
        this.float('燃灯符阵！', '#ff9f6b', this.px, this.py - 48, 12);
      }
      const heal = Events.has(r, 'wuxiang') ? 0 : Math.round(mh * S.healPct);   // 无相代价：不再回血
      r.hp = Math.min(mh, r.hp + heal);
      if (Talents.count(r, 36) > 0) {                   // 金钟：念咒叠盾（先吃盾再掉血）
        const cap = mh * (0.15 + 0.08 * Talents.stack(r, 37));            // 叠嶂：上限+8%/层
        const gain = mh * (0.05 + 0.03 * Talents.stack(r, 36));
        const before = r.shield || 0;
        r.shield = Math.min(cap, before + gain);
        if (Talents.count(r, 41) > 0 && before + gain > cap) {            // 明王：溢出化回血
          const oh = Math.round(before + gain - cap);
          r.hp = Math.min(mh, r.hp + oh);
          if (oh > 0) this.float(`明王化盾 +${oh}`, '#ffe66d', this.px, this.py - 50, 11);
        }
        this._spark(this.px, this.py - 16, '#6ab4f0', 5, 45);
      }
      if (heal > 0) this.float(`+${heal} 条命`, '#2ecc71', this.px, this.py - 18, 11);
    }
    if (Events.has(r, 'yushuang')) this._yushuangReady = true;   // 余霜：技能命中后下一普攻+50%
    this.skillCd = S.cd * Talents.cdMult(r) * cdM * (Events.has(r, 'sanwei') ? 1.3 : 1);   // 三昧代价：冷却+30%
    return true;
  }

  // 鬼仙技能：召灵/僵尸/纸人/养鬼（长按释放，鬼仆随行作战）
  _castGui(mult) {
    const r = Rogue.run, B = CONFIG.BRANCH;
    const cap = 1 + Talents.count(r, 47);                    // 役鬼通神：上限+1
    const om = this._outMult();
    const sch = r.branch2;
    const mk = sch || 'none';
    const nm = B.GUI_MINION[r.cls] ? (B.GUI_MINION[r.cls][mk] || '鬼仆') : '鬼仆';
    SkillFx.play('gui_' + mk, this, { });             // 鬼仙三流派施法特效：各走各的独立条目
    if (mk === 'zhiren') {                            // 纸人：补满蜂群（脆，即撒即补）
      const capN = 3 + Talents.count(r, 47);
      const alive = this.minions.filter(m => m.kind === 'paper').length;
      for (let i = alive; i < capN; i++) this.minions.push(this._makeMinion('paper', om, nm));
      this.float(`纸人 ×${capN - alive}`, '#e8d9a0', this.px, this.py - 42, 13);
    } else if (mk === 'yanggui') {                    // 养鬼：积魂放鬼（越养越强，8秒后散）
      const souls = r._guiSouls || 0;
      this.minions = this.minions.filter(m => m.kind !== 'ghost');
      const capN = cap;
      for (let i = 0; i < capN; i++) {
        const g = this._makeMinion('ghost', om, nm);
        g.atk = Math.round(g.atk * (1 + Math.min(1.2, souls * 0.04)));
        this.minions.push(g);
      }
      if (souls > 0) r._guiSouls = 0;                 // 放鬼泄魂，重新养
      this.float(souls > 0 ? `${nm} · 魂${souls}！` : nm, '#9be8d8', this.px, this.py - 42, 14);
    } else {                                          // 召灵/僵尸：常驻鬼仆（补员或回满）
      const kind = mk === 'jiangshi' ? 'zombie' : 'servant';
      const mine = this.minions.filter(m => m.kind === kind);
      if (mine.length >= cap) {
        mine.forEach(m => { m.hp = m.maxHp; m.flash = 0.6; });
        this.float(`${nm}归位`, '#9be8d8', this.px, this.py - 42, 12);
      } else {
        const n = this._makeMinion(kind, om, nm);
        this.minions.push(n);
        this.float(`${nm} 出笼`, '#9be8d8', n.x, n.y - 34, 13);
      }
    }
    Sfx.play('skill');
    if (Events.has(r, 'yushuang')) this._yushuangReady = true;   // 余霜：鬼仙技能同样点亮
    this.skillCd = (mk === 'yanggui' ? 8 : mk === 'zhiren' ? 5 : 4) * Talents.cdMult(r);
    return true;
  }

  // 鬼仆生成（属性随玩家成长×系天赋；om=挂机折损）
  _makeMinion(kind, om, name) {
    const r = Rogue.run, mh = Talents.maxHp(r), atk = Talents.atk(r);
    const hpM = 1 + 0.6 * Talents.count(r, 46);              // 尸变：气血+60%
    const dmgM = 1 + 0.3 * Talents.count(r, 45);             // 养鬼：伤害+30%
    const layer = 1 + 0.04 * (r.layer - 1);                  // 僵尸随层成长
    const defs = {
      servant: { atk: atk * 0.4, hp: mh * 0.45, spd: 62, rng: 26, ai: 1.0, dur: 0, scale: 1.0, spr: 'mobsk_mummy' },
      zombie:  { atk: atk * 0.5, hp: mh * 0.6 * layer, spd: 55, rng: 26, ai: 1.0, dur: 0, scale: 1.15, spr: 'mobsk_mummy' },
      paper:   { atk: atk * 0.25, hp: mh * 0.15, spd: 88, rng: 24, ai: 0.8, dur: 0, scale: 0.85, spr: 'mobsk_wraith' },
      ghost:   { atk: atk * 0.35, hp: mh * 0.4, spd: 95, rng: 28, ai: 0.7, dur: 8, scale: 1.0, spr: 'mobsk_mist' },
    };
    const d = defs[kind];
    return {
      kind, name, x: U.clamp(this.px + U.randInt(-26, 26), 14, 346), y: U.clamp(this.py + U.randInt(8, 22), 110, 570),
      hp: Math.round(d.hp * hpM), maxHp: Math.round(d.hp * hpM),
      atk: Math.max(1, Math.round(d.atk * dmgM * om)),
      spd: d.spd, rng: d.rng, ai: d.ai, dur: d.dur, scale: d.scale, spr: d.spr,
      atkTimer: 0.4, flash: 0,
    };
  }

  // 鬼仆AI：扑最近妖物、近身缠斗会被反击掉血
  _updateMinions(dt) {
    for (let i = this.minions.length - 1; i >= 0; i--) {
      const n = this.minions[i];
      if (n.dur > 0) {
        n.dur -= dt;
        if (n.dur <= 0) { this._spark(n.x, n.y - 12, '#9be8d8', 6, 50); this.minions.splice(i, 1); continue; }
      }
      const { m, d } = this._nearestMobTo(n.x, n.y);
      if (m) {
        if (d > n.rng) {
          const k = n.spd * dt / (d || 1);
          n.x += (m.x - n.x) * k; n.y += (m.y - n.y) * k;
        } else {
          n.atkTimer -= dt;
          if (n.atkTimer <= 0) {
            n.atkTimer = n.ai;
            this._dealDamage(m, n.atk);
            this._lineFx(n.x, n.y - 10, m.x, m.y - 12, '#9be8d8', 0.1);   // 魂击连线：鬼仆出手看得见
            if (Math.random() < 0.25) this.float('魂击', '#9be8d8', m.x, m.y - 30, 10);
          }
          if (d < 30) n.hp -= m.atk * 0.35 * dt;      // 妖物反击：近身缠斗掉血
        }
      }
      if (n.flash > 0) n.flash = Math.max(0, n.flash - dt * 3);
      if (n.hp <= 0) {
        this._spark(n.x, n.y - 12, '#9be8d8', 8, 60);
        this.float(`${n.name} 散了`, '#9aa0b5', n.x, n.y - 30, 11);
        this.minions.splice(i, 1);
      }
    }
  }

  _nearestMobTo(x, y) {
    let best = null, bd = 1e9;
    for (const m of this.mobs) { const d = U.dist(m.x, m.y, x, y); if (d < bd) { bd = d; best = m; } }
    return { m: best, d: bd };
  }

  // 长按 0.45s 不动：放职业技能（道长火符落在指尖，限距 140 防全屏轰炸）
  onHold(x, y) {
    if (this.state !== 'fight') return;
    const r = Rogue.run;
    if (this.idle) this.idle = false;
    if (this.skillCd > 0) {
      this.float(`${this._skillName()} 回气中…`, '#9aa0b5', this.px, this.py - 40, 11);
      Main._held = true;                              // 松手不算点按
      return;
    }
    let center = null;
    if (r.cls === 'taoist') {
      let tx = U.clamp(x, 14, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 14);
      let ty = U.clamp(y, this.mapY + 16, this.mapY + this.MH - 6);
      const dd = U.dist(this.px, this.py, tx, ty);
      if (dd > 140) { const k = 140 / dd; tx = this.px + (tx - this.px) * k; ty = this.py + (ty - this.py) * k; }
      center = { x: tx, y: ty };
    }
    if (this._castSkill(1, center)) {                 // 施法成功：松手不当点按；每房首刀放话（装帅专用台词位）
      if (!this._swagSaid) { this._swagSaid = true; this.float('看好，这一刀会很帅', '#ffe66d', this.px, this.py - 60, 13); }
      Main._held = true; return;
    }
    this.float(`${this._skillName()} · 技程内无妖`, '#9aa0b5', this.px, this.py - 40, 11);
    Main._held = true;                                // 落空也喊一声（危机时按住没反应最劝退），松手不算点按
  }

  // ---------- 触屏操控：点地=走过去 / 点怪=走近自动打 / 滑动=朝向挥砍 ----------
  onTap(x, y) {
    const bid = UI.hit(x, y);
    if (bid) { this.onClick(x, y); return; }          // 按钮/弹窗/关间卡优先
    if (this.state === 'clear' && this.cards) {       // 点关间卡
      const i = this._cardAt(x, y);
      if (i >= 0) this._enterCard(this.cards[i]);
      return;
    }
    if (this.state !== 'fight') return;
    if (this.idle) {                                  // 挂机中点屏：不算接管（防进新房随手点关托管）
      if (!this._idleTapHint) {
        this._idleTapHint = true;
        this.float('挂机中 · 滑动翻滚即接管', '#9aa0b5', this.px, this.py - 40, 11);
      }
      return;
    }
    this.walkTo = {                                   // 点空地：走过去（攻击全自动，走位就是全部操作）
      x: U.clamp(x, 14, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 14),
      y: U.clamp(y, this.mapY + 16, this.mapY + this.MH - 6),
    };
  }
  _cardAt(x, y) {
    const rs = this._cardRects || [];
    for (let i = 0; i < rs.length; i++)
      if (x >= rs[i].x && x <= rs[i].x + rs[i].w && y >= rs[i].y && y <= rs[i].y + rs[i].h) return i;
    return -1;
  }

  // 滑动挥砍：滑动方向 ±60° 锥内妖物吃刀（最近的全额，其余 60%）；挥空只出刀光，短锁
  // 本命接线：燕返减冷却 / 剑气远距波 / 主目标可斩杀
  // 快滑 = 翻滚冲刺（v9：唯一的主动身法——穿过弹幕/拉开自爆距离，冲刺帧无敌）
  onSwipe(dx, dy) {
    if (this.state !== 'fight') return;
    if (this.idle) { this.idle = false; this.float('接管 · 亲手走位全额收益', '#ffe66d', this.px, this.py - 40, 12); }
    if (!dx && !dy) return;
    if (this.frozen > 0 || this.holdT > 0) return;   // 冰冻/石化：身法也锁死
    if (this._dashCd > 0) { this.float('翻滚回气中…', '#9aa0b5', this.px, this.py - 40, 11); return; }
    const l = Math.hypot(dx, dy) || 1;
    this._dashDir = { x: dx / l, y: dy / l };
    this._dashT = 0.16 * (Origins.has(Rogue.run, 'qinggong') ? 1.3 : 1);   // 轻功：滑得更远
    this._dashCd = CONFIG.PLAYER.DASH_CD * (Origins.has(Rogue.run, 'xueqi') ? 1.6 : Origins.has(Rogue.run, 'ximing') ? 0.6 : 1);   // 血契冷却+60% / 惜命冷却-40%
    this.invuln = Math.max(this.invuln, CONFIG.PLAYER.DASH_IFRAME * (Origins.has(Rogue.run, 'xueqi') ? 2 : 1));   // 血契：无敌帧翻倍
    this.face = Math.abs(dx) > 4 ? (dx > 0 ? 1 : -1) : this.face;
    this._swingFx(Math.atan2(dy, dx));
  }

  _autoTick(dt) {
    const { m, d } = this._nearestMob();
    // ---- 保命走位（v9 挂机的核心价值）：预警圈/毒沼要踩中先撤，自爆妖贴身先拉开——撤离优先，这帧不恋战 ----
    for (const h of this.hazards) {
      const danger = h.t < h.tele ? h.r + 26 : (h.live > 0 ? h.r + 14 : 0);
      const dh = U.dist(this.px, this.py, h.x, h.y);
      if (danger && dh < danger) {
        const dx = this.px - h.x, dy = this.py - h.y, l = dh || 1;
        const sp = CONFIG.PLAYER.SPEED * Talents.speedMult(Rogue.run) * dt;
        this._tryMove(dx / l * sp, dy / l * sp);
        this.moving = true;
        return;
      }
    }
    for (const t of this.mobs) {
      if (t.hp > 0 && t.behavior === 'bomb' && U.dist(this.px, this.py, t.x, t.y) < 80) {
        const dx = this.px - t.x, dy = this.py - t.y, l = Math.hypot(dx, dy) || 1;
        const sp = CONFIG.PLAYER.SPEED * Talents.speedMult(Rogue.run) * dt;
        this._tryMove(dx / l * sp, dy / l * sp);
        this.moving = true;
        return;
      }
    }
    if (!m) { this._seekTgt = null; return; }
    // 追击承诺：锁定一只怪追1.5秒再重选——多怪等距游荡时逐帧重选最近会来回振荡卡死
    if (this._seekTgt && this._seekTgt.hp > 0 && this._seekT > 0) {
      this._seekT -= dt;
    } else {
      this._seekTgt = m; this._seekT = 1.5;
    }
    const tgt = this._seekTgt;
    tgt.aggroed = true;                               // seek 目标每帧锁战意：游荡怪速度≈英雄速度，不锁就永远追不上（挂机愣住的元凶）
    const d2 = U.dist(this.px, this.py, tgt.x, tgt.y);
    const P = CONFIG.PLAYER, r = Rogue.run, C = CONFIG.CLASSES[r.cls];
    const rng = C.atkRange || P.RANGE;
    const om = this._outMult();                       // 挂机托管伤害×0.7
    // 射程取普攻射程与技能半径的较大者（和尚念咒 70 > 普攻 40，别傻站着不念）
    if (d2 > Math.max(rng, (C.skill && C.skill.radius) || 0)) {
      const k = P.SPEED * Talents.speedMult(r) * dt / (d2 || 1);
      this._tryMove((tgt.x - this.px) * k, (tgt.y - this.py) * k);
      this.moving = true;
      return;
    }
    if (this.atkTimer <= 0) this._attackNearest(om);
    if (this.skillCd > 0) return;
    this._castSkill(om);                              // 托管放技能（伤害吃挂机折损）
  }

  _updateMobs(dt) {
    const r = Rogue.run;
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      if (m.hp <= 0) { this._killMob(m); continue; }   // 兜底：漏结算的死亡也走击杀出口（静默移除会让守关妖房永不结算）
      if (m.flash > 0) m.flash = Math.max(0, m.flash - dt * 3);
      if (m.poison) {                                   // 蚀骨蛊：蚀毒每秒跳血，跳完自然死（死亡照走击杀出口）
        m.poison.t -= dt;
        m.hp -= m.poison.dps * dt;
        if (m.poison.t <= 0) m.poison = null;
      }
      let cf = 1;                                       // 玄冰减速：移速倍率（虚弱符叠层同乘）
      if (m.chill) {
        m.chill.t -= dt;
        if (m.chill.t <= 0) { m.chill = null; m._chilled = false; }
        else cf = m.chill.mult;
      }
      cf *= this._weakMult(m) * this._weiya();
      const still = !!m.frozen;                         // 北冥定身：冻结不动不攻击
      if (m.frozen) {
        m.frozen.t -= dt;
        if (m.frozen.t <= 0) {
          m.frozen = null;
          if (Events.has(r, 'bingpo')) {                // 冰爆：定身破碎炸一圈
            this._fireFx(m.x, m.y, 60);
            for (const t of this.mobs) {
              if (t !== m && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= 60)
                this._dealDamage(t, Math.round(Talents.atk(r) * 0.8 * this._outMult()), '冰爆');
            }
          }
        }
      }
      if (m.burn) {                                     // 灼烧：0.5s 跳一次火伤
        m.burn.t -= dt; m.burn.tick -= dt;
        if (m.burn.tick <= 0) {
          m.burn.tick = 0.5;
          m.hp -= m.burn.dmg; m.flash = Math.max(m.flash, 0.4);
          this.float(`-${m.burn.dmg}`, '#ff9f6b', m.x + U.randInt(-5, 5), m.y - 22, 10);
          this._spark(m.x, m.y - 12, '#ff7043', 2, 30);
          if (m.hp <= 0) {
            this._killMob(m);
            if (r.branch1 === 'fu' && r.branch2 === 'longhu') {      // 龙虎：灼杀蔓延火势
              for (const t of this.mobs) {
                if (t.hp > 0 && !t.burn && U.dist(t.x, t.y, m.x, m.y) <= 60) {
                  this._ignite(t, 1);
                  this.float('延烧', '#ff7043', t.x, t.y - 34, 10);
                }
              }
            }
            if (Talents.count(r, 34) > 0) {             // 焰灵：灼杀爆炸波及周身
              this._fireFx(m.x, m.y, 60);
              for (const t of this.mobs) {
                if (t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= 60)
                  this._dealDamage(t, Math.round(Talents.atk(r) * 0.5 * this._outMult()), '焰灵');
              }
            }
            if (Events.has(r, 'guihuo')) {              // 鬼火：灼杀爆火并延烧周围
              this._fireFx(m.x, m.y, 60);
              for (const t of this.mobs) {
                if (t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= 60) {
                  this._dealDamage(t, Math.round(Talents.atk(r) * 0.5 * this._outMult()), '鬼火');
                  if (t.hp > 0) this._ignite(t, 1);
                }
              }
            }
            continue;
          }
        }
        if (m.burn && m.burn.t <= 0) m.burn = null;
      }
      if (m.alertT > 0) m.alertT -= dt;
      const d = U.dist(m.x, m.y, this.px, this.py);
      if (!m.aggroed && (m.boss || m.miniboss || d < 130)) { m.aggroed = true; m.alertT = 0.7; }   // 进仇恨圈：标记+惊叹
      else if (m.aggroed && !m.boss && !m.miniboss && d > 300) m.aggroed = false;                 // 追丢脱战
      const aggro = m.aggroed && !still;
      if (m.shieldT > 0) m.shieldT -= dt;               // 妖盾时长
      if (m.boss && aggro) { this._updateBoss(m, dt, d); }
      else if (m.behavior === 'bomb' && aggro) this._updateBomb(m, dt, d);
      else if (m.behavior === 'summoner' && aggro) this._updateSummoner(m, dt, d);
      else if (m.behavior === 'shielder' && aggro) this._updateShielder(m, dt, d);
      else if (m.behavior === 'charger' && aggro) this._updateCharger(m, dt, d);
      else if (m.ranged && aggro) {                       // 远程妖：保持距离吐弹
        if (d > m.ranged.keepDist) this._moveToward(m, dt);
        else if (d < m.ranged.keepDist - 24) this._moveToward(m, dt, -1);
        m.shootT -= dt;
        if (m.shootT <= 0) {
          m.shootT = m.ranged.interval;
          const k = m.ranged.bulletSpeed / (d || 1);
          this.bullets.push({ x: m.x, y: m.y - 10, vx: (this.px - m.x) * k, vy: (this.py - m.y) * k, atk: m.atk });
        }
      } else if (aggro) {
        if (d > m.range + 2) {
          // 围攻：带侧翼角合围（远处斜插包抄，逼近后对正），不再排成一条直线
          const far = Math.min(1, d / 90);
          const a = Math.atan2(this.py - m.y, this.px - m.x) + (m.flank || 0) * 0.9 * far;
          m.x += Math.cos(a) * m.speed * cf * dt; m.y += Math.sin(a) * m.speed * cf * dt;
        }
        else this._meleeStep(m, dt, d);
      } else if (!still) {                                // 闲逛（定身时不挪窝）
        m.wanderT -= dt;
        if (m.wanderT <= 0) {
          m.wanderT = U.randInt(15, 30) / 10;
          m.tx = m.home.x + U.randInt(-50, 50); m.ty = m.home.y + U.randInt(-50, 50);
        }
        const dw = U.dist(m.x, m.y, m.tx, m.ty);
        if (dw > 4) this._movePoint(m, m.tx, m.ty, m.speed * 0.4 * cf * dt);
      }
    }
  }

  _moveToward(m, dt, sign = 1) {
    const cf = (m.chill ? m.chill.mult : 1) * this._weakMult(m) * this._weiya() * (this._graceT > 0 ? 0.5 : 1);   // 玄冰减速/虚弱符/威压生效；迟疑：波开头三秒慢半拍
    this._movePoint(m, this.px, this.py, m.speed * cf * dt * sign);
  }
  _weiya() { return Origins.has(Rogue.run, 'weiya') ? 0.9 : 1; }   // 威压：煞气压场，全场妖物移速-10%
  _weakMult(m) {                                      // 虚弱符：命中减速叠层（每层×0.85，最多3层，3秒）
    if (!m.weakT || m.weakT < performance.now()) return 1;
    return Math.pow(0.85, m.weakS || 1);
  }
  _movePoint(m, tx, ty, step) {
    const d = U.dist(m.x, m.y, tx, ty) || 1;
    m.x += (tx - m.x) / d * step; m.y += (ty - m.y) / d * step;
  }

  // 近战出手：0.35秒抬手前摇（红弧预警），移出射程可闪避
  _meleeStep(m, dt, d) {
    if (m.windup != null) {
      m.windup -= dt;
      if (m.windup <= 0) {
        m.windup = null;
        if (d <= m.range + 14) {
          this._hurtPlayer(m.atk, m);
          if (m.behavior === 'freezer' && !this.frozen && !this._ccFree()) {
            const rc = Rogue.run;
            if (Talents.goldenStance(rc) && rc._gStanceWave !== rc.wave) {
              rc._gStanceWave = rc.wave;
              this.float('金身挡下', '#ffd166', this.px, this.py - 46, 12);
            } else {
              const t = 1.2 * Talents.ccCutMult(rc);
              if (t > 0.15) { this.frozen = t; this.float('被冻住了！', '#6ab4f0', this.px, this.py - 44, 12); }
              if (Origins.has(rc, 'sangdan') && m.hp > 0 && !m.frozen) this._freeze(m, 1);   // 丧胆：咬你的冰霜妖自定身
            }
          }
        }
      }
    } else {
      m.atkTimer -= dt;
      if (m.atkTimer <= 0) { m.atkTimer = m.atkInt; m.windup = 0.35; }
    }
  }

  // 自爆妖：高速逼近，贴身点火0.7秒后爆炸（预警闪烁，躲开即无伤）
  _stageInit(layer) {                                 // v9 每关机制：预警天降/专属怪池/开场喊话
    const stg = CONFIG.ROGUE.STAGES && CONFIG.ROGUE.STAGES[layer];
    this.stageHazard = (stg && stg.hazard) || null;
    this._hzT = 2.2;
    if (stg && stg.note) {
      const firstWave = this.waveMode && (Rogue.run.wave - 1) % 3 === 0;   // 关头波（含第1波）：机制提示定格弹窗
      if (firstWave || !this.waveMode) {
        this._tipQueue = this._tipQueue || [];
        this._tipQueue.push(stg.note);
      } else this.banner = { text: stg.note, t: 2.6 };   // 关中波：照旧横幅带过，别每波打断
    }
  }

  _flushTips(after) {                                 // 教学提示定格：点了「确定」才继续（2026-11-25 用户令：横幅玩家根本不看）
    const texts = this._tipQueue || [];
    if (!texts.length || this.modal || this.state === 'gift') return;   // 有弹窗在台：队列留着，等台空了再放（读狗馈赠台顶掉提示的根因）
    this._tipQueue = [];
    this.modal = { kind: 'tip', texts, after: after || 'fight' };
    this.state = 'tip';
  }

  _signContract(i) {                                  // 桌上三份契：签了当场生效，这局不反悔（用户定三选一）
    const r = Rogue.run, id = ['pawn', 'loan', 'leverage'][i], C = id && CONFIG.ROGUE.CONTRACTS[id];
    if (!C || r.contract) return;
    r.contract = id;
    if (C.meritGain) { r.merit += C.meritGain; this.float(`功德+${C.meritGain}`, '#ffd166', 180, 300, 13); }   // 契上的钱白纸黑字给的，不走×3倍率
    {   // 契里送的宝物直接上身（馈赠同款：高层底 roll 再卡品阶下限）
      let eq = null, tries = 0;
      do { eq = Equip.roll(12); } while (eq.tier < C.itemTier && ++tries < 40);
      Equip.putOn(r, eq);
      this.float(`【${eq.name}】已上身`, '#ffe66d', 180, 330, 12);
    }
    if (id === 'loan') r.hp = Math.min(r.hp, Talents.maxHp(r));   // 借据削上限：血跟着上限收口
    this.float(`签了「${C.name}」 · 这局不反悔`, '#ff6b81', 180, 270, 13);
    Sfx.play('summon');
    this.modal = null;
    this.state = 'fight';
    this._flushTips('fight');
  }

  _waveBanner() {                                     // 每波开场大字：第 X 波（本关机制喊话同行带出，蜕变/妖王横幅会盖过它）
    const stg = CONFIG.ROGUE.STAGES && CONFIG.ROGUE.STAGES[this.stage];
    const r = Rogue.run;
    if (this.waveMode && r.wave === 1) {              // 新手第一课：第1波定格弹窗讲生死规则（2026-11-25 赵姐盲测：被碰死一脸懵；用户令定格）
      this._tipQueue = this._tipQueue || [];
      this._tipQueue.unshift(Talents.maxHp(r) <= 1 ? '被妖物碰到也会阵亡 · 你只有一条命'   // 一条命的档（平民）
                                                   : '被妖物碰到就会掉一条命 · 掉光就出局'); // 心=命统一叫法（2026-11-27 用户令全库扫心）
      return;
    }
    this.banner = { text: stg && stg.note ? `第 ${r.wave} 波 · ${stg.note}` : `第 ${r.wave} 波`, t: 2.2 };
  }

  // 冲撞妖：瞄线0.6s（可读预警）→ 直线猛冲（碰到=1心）→ 硬直0.9s（惩罚窗口）
  _updateCharger(m, dt, d) {
    if (m._chPh === 'aim') {
      m._chT -= dt;
      if (m._chT <= 0) {
        const dx = this.px - m.x, dy = this.py - m.y, l = Math.hypot(dx, dy) || 1;
        m._chDir = { x: dx / l, y: dy / l };
        m._chPh = 'dash'; m._chT = 0.32; m._chHit = false;
      }
      return;
    }
    if (m._chPh === 'dash') {
      m._chT -= dt;
      const R = CONFIG.ROOM, sp = m.speed * 4.2 * dt;
      m.x = U.clamp(m.x + m._chDir.x * sp, 14, R.COLS * R.TILE - 14);
      m.y = U.clamp(m.y + m._chDir.y * sp, this.mapY + 14, this.mapY + this.MH - 8);
      if (!m._chHit && U.dist(m.x, m.y, this.px, this.py) < 26) { m._chHit = true; this._hurtPlayer(m.atk, m); }
      if (m._chT <= 0) { m._chPh = 'rest'; m._chT = 0.9; }
      return;
    }
    if (m._chPh === 'rest') {
      m._chT -= dt;
      if (m._chT <= 0) m._chPh = null;
      return;
    }
    if (d < 170) { m._chPh = 'aim'; m._chT = 0.6; }   // 视野内：先瞄你一眼（预瞄线就是躲点提示）
  }

  _updateBomb(m, dt, d) {
    if (m.bombFuse != null) {
      m.bombFuse -= dt;
      if (m.bombFuse <= 0) {
        this._fireFx(m.x, m.y, 84, 20);
        this._ringFx(m.x, m.y, '#fff2c8', 100, 0.3);    // 白色冲击波（用户令：自爆要炸得显眼）
        this._ringFx(m.x, m.y, '#ff6b40', 160, 0.45);   // 橙色外环扩散
        this.shake = 8; this._hitstop(0.05);
        Sfx.play('summon');
        if (d < 74) this._hurtPlayer(Math.round(m.atk * 1.5), m);
        this._killMob(m);
      }
      return;
    }
    if (d < 55) { m.bombFuse = 0.7; this.float('自爆预警！', '#ff6b81', m.x, m.y - 40, 12); return; }
    this._moveToward(m, dt);
  }

  // 唤妖师：读条1秒唤小妖（紫圈预警），保持中距离
  _updateSummoner(m, dt, d) {
    if (m.sumW != null && m.sumW > 0) {
      m.sumW -= dt;
      if (m.sumW <= 0) {
        m.sumW = null; m.sumT = 6;
        if (this.mobs.length < CONFIG.layerCfg(this.cfg.layer).spawnCap) {
          const s = this._mobStats('green', this.cfg.layer);
          s.x = m.x + U.randInt(-30, 30); s.y = m.y + U.randInt(-20, 30);
          s.home = { x: s.x, y: s.y }; s.scale *= 0.9; s.aggroed = true;
          this.mobs.push(s);
          this._ringFx(s.x, s.y - 12, '#8e44ad', 34, 0.4);
          this.float('唤出小妖！', '#c8a2ff', s.x, s.y - 40, 11);
          Sfx.play('summon');
        }
      }
      return;                                           // 读条时不动
    }
    m.sumT = (m.sumT == null ? 3.5 : m.sumT) - dt;
    if (m.sumT <= 0 && this.mobs.length < CONFIG.layerCfg(this.cfg.layer).spawnCap) { m.sumW = 1.0; return; }
    if (d > 150) this._moveToward(m, dt);
    else if (d < 100) this._moveToward(m, dt, -1);
  }

  // 盾卫：每3秒给130px内同伴上妖盾（减伤50%），自己常规近战
  _updateShielder(m, dt, d) {
    m.auraT = (m.auraT == null ? 2 : m.auraT) - dt;
    if (m.auraT <= 0) {
      m.auraT = 3;
      let best = null, bd = 130;
      for (const t of this.mobs) {
        if (t === m || t.hp <= 0 || t.shieldT > 0) continue;
        const dd = U.dist(t.x, t.y, m.x, m.y);
        if (dd < bd) { bd = dd; best = t; }
      }
      if (best) {
        best.shieldT = 2.5;
        this.float('妖盾！', '#e6f0ff', best.x, best.y - 36, 11);
        this._ringFx(best.x, best.y - 12, '#e6f0ff', 30, 0.35);
      }
    }
    if (d > m.range + 2) this._moveToward(m, dt);
    else this._meleeStep(m, dt, d);
  }

  // 妖王状态机：三套路（弹幕环/蓄力冲锋/召唤阵）+ 50%血线二阶段狂暴
  _updateBoss(m, dt, d) {
    const B = CONFIG.ROGUE.BOSS;
    if (m.bossPhase === 1 && m.hp <= m.maxHp * 0.5) {   // 二阶段：狂暴
      m.bossPhase = 2; m.speed *= 1.3; m.atkInt *= 0.75;
      this.shake = 8; this._hitstop(0.12);
      this._ringFx(m.x, m.y - 14, '#ff6b81', 110, 0.5);
      this.float('妖王狂暴！', '#ff6b81', m.x, m.y - 60, 16);
      Sfx.play('summon');
    }
    const stage = Math.floor((1 - m.hp / m.maxHp) / B.summonHpPct + 0.0001);
    if (stage > (m.summonStage || 0)) { m.summonStage = stage; this._summonBossAdds(m); }   // 血段召唤（保留）
    if (m.charge) {                                     // 冲锋执行：高速突进，撞人结算
      m.charge.t -= dt;
      m.x = U.clamp(m.x + m.charge.ax * B.chargeSpeed * dt, 14, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 14);
      m.y = U.clamp(m.y + m.charge.ay * B.chargeSpeed * dt, this.mapY + 14, this.mapY + this.MH - 10);
      if (!m.charge.hit && d < 40) {
        this._hurtPlayer(Math.round(m.atk * 1.3), m);
        m.charge.hit = true; this.shake = 7;
      }
      if (m.charge.t <= 0) m.charge = null;
      return;
    }
    if (m.pat) {                                        // 前摇：锁向/倒数，读招窗口
      if (m.pat.type === 'charge' && m.pat.t > 0) {
        const a = Math.atan2(this.py - m.y, this.px - m.x);
        m.pat.ax = Math.cos(a); m.pat.ay = Math.sin(a);
      }
      m.pat.t -= dt;
      if (m.pat.t <= 0) {
        this._bossPattern(m);
        m.pat = null;
        m.patCd = m.bossPhase === 2 ? B.patCd2 : B.patCd1;
      }
      return;
    }
    m.patCd = (m.patCd == null ? B.patCd1 : m.patCd) - dt;
    if (m.patCd <= 0) {                                 // 套路调度
      const roll = Math.random(), p2 = m.bossPhase === 2;
      if (roll < 0.4) m.pat = { type: 'ring', t: B.windupRing };
      else if (roll < 0.72) m.pat = { type: 'charge', t: B.windupCharge, ax: 0, ay: 1 };
      else if (p2) m.pat = { type: 'summon', t: B.windupSummon };
      else m.patCd = 1.2;                               // 一阶段无召唤套路：稍后再掷
      return;
    }
    if (d > m.range + 2) this._moveToward(m, dt);       // 间歇追击
    else this._meleeStep(m, dt, d);
  }

  // 妖王套路释放（前摇结束时）
  _bossPattern(m) {
    const B = CONFIG.ROGUE.BOSS, p2 = m.bossPhase === 2;
    if (m.pat.type === 'ring') {                        // 弹幕环
      const n = p2 ? B.ringBullets2 : B.ringBullets, off = Math.random() * Math.PI * 2;
      for (let i = 0; i < n; i++) {
        const a = off + i * Math.PI * 2 / n;
        this.bullets.push({ x: m.x, y: m.y - 10, vx: Math.cos(a) * B.bulletSpeed, vy: Math.sin(a) * B.bulletSpeed, atk: Math.round(m.atk * 0.6) });
      }
      this._ringFx(m.x, m.y - 12, '#ff6b81', 60, 0.3);
      this.shake = 4;
      Sfx.play('summon');
    } else if (m.pat.type === 'charge') {               // 蓄力冲锋
      m.charge = { t: B.chargeTime, ax: m.pat.ax, ay: m.pat.ay, hit: false };
      Sfx.play('skill');
    } else {                                            // 召唤阵
      this._ringFx(m.x, m.y - 14, '#8e44ad', 70, 0.5);
      this._summonBossAdds(m);
    }
  }

  _updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (!this.inMap(b.x, b.y)) { this.bullets.splice(i, 1); continue; }
      if (U.dist(b.x, b.y, this.px, this.py) < 14) {
        this.bullets.splice(i, 1);
        this._hurtPlayer(b.atk);
      }
    }
  }

  _ccFree() {                                         // 清心符免控窗：1.5秒内词缀CC/冰冻咬全部无效
    const rc = Rogue.run;
    return !!rc && (rc._ccFreeUntil || 0) > performance.now() / 1000;
  }

  _hurtPlayer(atk, src) {
    if (this.invuln > 0) return;
    this.invuln = 0.7 * (Origins.has(Rogue.run, 'yingming') ? 1.7 : Origins.has(Rogue.run, 'ximing') ? 0.5 : 1);   // 硬命容错 / 惜命破绽大
    this.playerFlash = 1;
    this.shake = 5;
    this.hurtFx = 0.8;
    this._hitstop(0.02);
    Sfx.play('hurt');
    const died = Rogue.hurtPlayer(1);                 // v9：任何伤害同价——触碰、撞击、爆炸都只扣 1 颗心
    if (Rogue._absorbed > 0) {                        // 金钟罩：护盾值≥1 挡下这颗心
      SkillFx.play('sig_shield', this, {});
      this.float('盾挡一条命', '#6ab4f0', this.px, this.py - 34);
      this.shake = 2;
    } else this.float('-1 条命', '#ff6b81', this.px, this.py - 26);
    if (src && src.buff && Rogue.run.hp > 0 && !this._ccFree()) {   // 词缀CC：减速/石化妖咬中的附加效果（金身/净符/抗性/不坏金身层层减免；免控窗内直接无效）
      const A = CONFIG.ROGUE.MOB_AFFIX[src.buff];
      const rc = Rogue.run;
      if (Talents.goldenStance(rc) && rc._gStanceWave !== rc.wave) {
        rc._gStanceWave = rc.wave;                    // 金身：每波第一次受控无效
        this.float('金身挡下', '#ffd166', this.px, this.py - 46, 12);
      } else {
        const cut = Talents.ccCutMult(rc);
        if (src.buff === 'chill') { const t = 1.6 * cut; if (t > 0.15 && this.slowT <= 0) { this.slowT = t; this.float('减速', A.color, this.px, this.py - 46, 12); } }
        if (src.buff === 'stone') { const t = 1.2 * cut; if (t > 0.15 && this.holdT <= 0) { this.holdT = t; this.holdKind = 'stone'; this.float('石化', A.color, this.px, this.py - 46, 12); } }
        if (Origins.has(rc, 'buhua')) {               // 不坏金身：中控回 1 灵力
          rc.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, rc.shenli + 1);
          this.float('+1 灵力', '#7de89a', this.px, this.py - 60, 11);
        }
        if (Origins.has(rc, 'sangdan') && src.hp > 0 && !src.frozen) this._freeze(src, 1);   // 丧胆：控人者自定身1秒
      }
      if (src.buff === 'furious') {                   // 高攻妖（1心制适配）：命中把你撞开一段
        const d = U.dist(src.x, src.y, this.px, this.py) || 1;
        this._tryMove((this.px - src.x) / d * 70, (this.py - src.y) / d * 70);
      }
    }
    const mhNow = Talents.maxHp(Rogue.run);           // 濒死警示：血线过三成喊一声，死要死得明白
    if (!died && Rogue.run.hp > 0 && Rogue.run.hp / mhNow < 0.3 && !this._lowHpWarned) {
      this._lowHpWarned = true;
      this.float('寿命快没了！', '#ff6b81', this.px, this.py - 58, 14);
      Sfx.play('hurt');
    }
    if (!died && !(Rogue._absorbed > 0) && src && src.hp > 0 && Origins.has(Rogue.run, 'yiya')) {   // 以牙还牙：挨打反震一圈，只杀小妖（精英免伤=代价b，用户拍 2026-11-27）
      const dmg = Math.max(1, Math.round(Talents.atk(Rogue.run) * 3));
      let hits = 0;
      for (const m of [...this.mobs]) {
        if (m.elite || m.boss) continue;
        if (U.dist(m.x, m.y, this.px, this.py) > 120) continue;
        m.hp -= dmg; hits++;
        this._spark(m.x, m.y - 12, '#ff6b81', 6, 40);
        if (m.hp <= 0) this._killMob(m);
      }
      if (hits) {
        this._ringFx(this.px, this.py - 10, '#ff6b81', 120, 0.35);
        this.float('以牙还牙 · 反震杀一片', '#ff6b81', this.px, this.py - 72, 13);
      }
    }
    {   // 赌梗血线梗：半血=技术性调整（网贷换贷夫对账）/ 濒死=未识别到人脸（各局一次）
      const rr = Rogue.run;
      if (!died && rr.hp > 0) {
        const pct = rr.hp / mhNow;
        if (pct < 0.5 && !rr._halfMeme) {
          rr._halfMeme = true;
          this.float('不要慌，是技术性调整', '#ff9f6b', 180, 300, 12);   // 半血梗：全档通用（卡奴已退役）
        }
        if (pct < 0.25 && !rr._faceMeme) { rr._faceMeme = true; this.float('未识别到人脸', '#c8a2ff', 180, 320, 12); }
      }
    }
    const thorn = Talents.thorn(Rogue.run);            // 荆棘：反伤攻击者
    if (thorn > 0 && !died && src && src.hp > 0) {
      src.hp -= thorn; src.flash = 1;
      this.float(`荆棘 -${thorn}`, '#7de89a', src.x, src.y - 26);
      if (src.hp <= 0) this._killMob(src);
    }
    if (died && Rogue.run.items.includes('hufu')) {
      // 护身符：免死并回复 30% 气血
      Rogue.run.items.splice(Rogue.run.items.indexOf('hufu'), 1);
      Rogue.run.hp = Math.round(Talents.maxHp(Rogue.run) * 0.3);
      Sfx.play('chest');
      SkillFx.play('sig_hufu', this, {});             // 护身符碎裂视觉签名
      this.float('护身符碎裂！免死回气', '#ffe66d', this.px, this.py - 48, 13);
      return;
    }
    if (died) { Sfx.play('lose'); this.state = 'dead'; Main.onRunDeath(); }
  }

  _killMob(m, opts) {
    const r = Rogue.run;
    this._hitstop(m.boss ? 0.09 : 0.045);             // 顿帧：击杀定格
    this.shake = Math.max(this.shake, m.boss ? 6 : 2);
    this.mobs = this.mobs.filter(t => t !== m);
    this._yaochao = (this._yaochao || 0) + 1;                       // 妖潮：房内连击计数
    if (Events.has(r, 'shezhao')) r._sheZhaoT = performance.now();  // 摄魂：击杀起爆发窗
    if (Events.has(r, 'xueji')) {                                   // 血祭：击杀回10
      const h = Math.min(Talents.maxHp(r) - r.hp, 10);
      if (h > 0) { r.hp += h; this.float(`血祭 +${h}`, '#ff6b81', this.px, this.py - 30, 11); }
    }
    if (m.buff && !m.elite && Origins.has(r, 'duoshi')) {           // 妖口夺食：带词缀的小妖必掉一颗奇石（精英不重复掉，用户拍 2026-11-27）
      if ((r.stoneHave || 0) + 1 >= (r.stoneNeed || 999)) {
        r.stoneHave = r.stoneNeed || 1;
        this.float('奇石集满 · 灭杀技就绪！', '#ffe66d', this.px, this.py - 56, 14);
        this.banner = { text: '灭杀技就绪 · 底栏点亮，想清哪波点哪波', t: 2.5 };
      } else {
        r.stoneHave = (r.stoneHave || 0) + 1;
        this.float(`妖口夺食 · 奇石 +1（${r.stoneHave}/${r.stoneNeed}）`, '#ffd166', this.px, this.py - 56, 13);
      }
      Sfx.play('levelup');
    }
    if (r.cls === 'swordsman' && Talents.count(r, 25) > 0) r._zhuFengT = performance.now();   // 逐风：击杀起攻速窗
    if (m.boss) {
      this._spark(m.x, m.y - 16, '#c8a2ff', 14, 90);
      const text = Equip.gainOrMerit(r, r.layer, '妖王遗宝：');   // 妖王必掉装备（更强则自动换装）
      this.float(text, '#ffd166', this.px, this.py - 60, 12);
      this.mobsLeft = 0;
      this._bossCleared();
      return;
    }
    const lv0 = r.lv;
    if (this.quota) this.roomKills++;                 // 讨伐配额：只认击杀数
    const drop = { merit: CONFIG.ROGUE.MERIT_PER_KILL * m.drop, shenli: CONFIG.ROGUE.SHENLI_PER_KILL * (m.drop > 1 ? m.drop : 1) };
    if (Talents.count(r, 7)) drop.merit += Talents.count(r, 7);   // 连斩（借壳）：击杀功德+1
    Rogue.gainKill(drop);
    // 死亡碎裂粒子（按妖物主色）
    const col = { green: '#2ecc71', red: '#e74c3c', purple: '#9b59b6', gold: '#f1c40f' }[m.variant] || '#fff';
    this._spark(m.x, m.y - 14, col, 16, 80);
    Sfx.play('die');
    this.float(`+${CONFIG.ROGUE.XP_PER_KILL}经验`, '#a8e6cf', m.x, m.y - 34, 11);
    this.float(`+${drop.merit}功德`, '#ffd166', m.x + 8, m.y - 20, 11);
    this.float(`+${drop.shenli}灵力`, '#c8a2ff', m.x - 8, m.y - 46, 11);
    if (r.lv > lv0) {
      Sfx.play('levelup');
      this._ringFx(this.px, this.py - 10, '#ffe66d', 64, 0.45);
      this.float(`Lv.${r.lv} 升级！`, '#ffe66d', this.px, this.py - 52, 14);
    }
    this.mobsLeft = this.mobs.length;                // 含妖王：小怪清光而妖王存活不算清房
    if (m.behavior === 'split' && !m._splitMini && !(opts && opts.noSpawn)) {   // 分裂妖：死亡裂成两只小妖（不再分裂；灭杀技清屏不触发）
      for (let k = 0; k < 2; k++) {
        const s = this._mobStats('split', this.cfg.layer);
        s.hp = Math.max(1, Math.round(m.maxHp * 0.3)); s.maxHp = s.hp;
        s.atk = Math.max(1, Math.round(m.atk * 0.7));
        s.scale *= 0.7; s._splitMini = true;
        s.x = m.x + (k ? 14 : -14); s.y = m.y + U.randInt(-10, 10);
        s.home = { x: s.x, y: s.y }; s.aggroed = true;
        this.mobs.push(s);
      }
      this.float('分裂！', '#ff9f6b', m.x, m.y - 40, 12);
      this.mobsLeft = this.mobs.length;
    }
  }

  // ---- 天降奇石·全屏灭杀技（2026-11-25 用户拍板）：集满3~6颗奇石手点引爆，立绘切屏+全场清杀+配额直接杀满，停一拍再进下一波 ----
  _castWipe() {
    const r = Rogue.run;
    if (this.modal || this.state !== 'fight' || this.bossWave) return;   // 终关妖王不吃这套；弹窗开着不响应
    if ((r.stoneHave || 0) < (r.stoneNeed || 999)) return;
    r.stoneHave = 0;
    r.stoneNeed = U.randInt(CONFIG.ROGUE.STONE.min, CONFIG.ROGUE.STONE.max);   // 下一轮所需重掷（数量不定）
    this._wipeCutT = 1.2;                             // 人物立绘切屏
    Sfx.play('levelup');
    this._wipeWait = CONFIG.ROGUE.STONE.waitAfter;    // 清屏后等待，再刷下一波
    this.shake = 8; this._hitstop(0.12);
    for (const m of [...this.mobs]) this._killMob(m, { noSpawn: true });   // 全场清杀：功德/经验/图鉴照常结账，分裂不触发
    this.roomKills = Math.max(this.roomKills, this.quota);   // 配额视为杀满：本波直接完成
    this.mobs.length = 0; this.mobsLeft = 0;
    this.float('清 屏 ！', '#ffd166', 180, this.mapY + 150, 20);
  }

  _wipeArt(cls) {                                     // 灭杀切屏立绘：正式横图 Assets.ultImgs 优先，缺图用像素立绘自烘占位（素材槽同机制）
    this._wipePh = this._wipePh || {};
    if (this._wipePh[cls]) return this._wipePh[cls];
    const src = Assets.ultImgs[cls] || Pixel.portraits[cls] || (Pixel.sprites && Pixel.sprites[cls]);
    if (!src) return null;
    const cv = document.createElement('canvas'); cv.width = 360; cv.height = 192;
    const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 360, 192);
    gr.addColorStop(0, '#151a2e'); gr.addColorStop(0.55, '#2a2418'); gr.addColorStop(1, '#0b0d16');
    g.fillStyle = gr; g.fillRect(0, 0, 360, 192);
    const band = g.createLinearGradient(0, 0, 360, 0);
    band.addColorStop(0, 'rgba(255,209,102,0.3)'); band.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = band; g.fillRect(0, 0, 360, 192);
    const iw = src.width || src.naturalWidth || 96, ih = src.height || src.naturalHeight || 96;
    const scale = (192 / ih) * 1.12, dw = iw * scale, dh = ih * scale;
    g.drawImage(src, 120 - dw / 2, 96 - dh / 2 + 10, dw, dh);
    this._wipePh[cls] = cv;
    return cv;
  }

  _onRoomCleared() {
    const r = Rogue.run;
    if (this.cfg.type === 'boss' || this.bossWave) { this._bossCleared(); return; }   // 妖王走层间流程
    if (this.waveMode) { this._waveClear(); return; }   // 30波：清波→掷波间掉落（事件/奇遇/怪谈/补给/直下）
    if (this.cfg.ambushMerit) {
      r.merit += this.cfg.ambushMerit;
      this.float(`伏击平定 +${this.cfg.ambushMerit}功德`, '#ffd166', this.px, this.py - 44, 13);
    }
    // 清房奇遇：30% 弹出文字事件，抉择后再开门（首层封顶——序章不搞弹窗游行）
    if (this.cfg.layer >= 2 && Math.random() < 0.3) {
      this.state = 'event';
      Sfx.play('event');
      this.modal = { kind: 'event', ev: Events.random(r), encounter: true };
      return;
    }
    this.state = 'clear';
    this.doors = [];
    this._openDoors(Rogue.rollDoors());
  }

  _bossCleared() {
    const res = Rogue.onBossCleared();
    const r = Rogue.run, B = CONFIG.BRANCH, next = res.nextLayer || r.layer + 1;
    // 终极关通关：转职补出优先于结算（跳层直达终关的，不该白拿通关却没见过二转）
    if (res.win && r.branch1 && !r.branch2) {
      this._pendingWin = true;
      this.state = 'branch'; this.modal = { kind: 'branch2', nextLayer: next }; return;
    }
    if (res.win && !r.branch1) {
      this._pendingWin = true;
      this.state = 'branch'; this.modal = { kind: 'branch1', nextLayer: next }; return;
    }
    if (res.win) { Rogue.run.won = true; Sfx.play('win'); Main.onRunWin(); return; }
    Sfx.play('chest');
    if (!Rogue.run._champagne && CONFIG.layerCfg(r.layer).isBossLayer) {    // 半路妖王：别高兴太早（每局一次）
      Rogue.run._champagne = true;
      Rogue.run._taunt = '大的要来了';
    }
    // 转职关口：一转4层/二转8层（跳层漏掉在后续妖王关补出）
    const L2 = CONFIG.diffOf(r).branch2;
    if (!r.branch1 && next >= B.L1) { this.state = 'branch'; this.modal = { kind: 'branch1', nextLayer: next }; return; }
    if (r.branch1 && !r.branch2 && next >= L2) { this.state = 'branch'; this.modal = { kind: 'branch2', nextLayer: next }; return; }
    this.state = 'layer';
    this.modal = { kind: 'layer', nextLayer: next, gate: res.gate, bet: res.bet, msg: res.msg };
  }

  // ---- 30波波间循环 ----
  _waveClear() {                                      // 清波：保底奖励（妖气倍率+押中×2）+ 每5波/闸波开总台（决策红线：必须手点）
    const r = Rogue.run;
    let mult = Rogue.yaoMult(r);                      // 深入妖气：波间保底倍率上浮（+0.1/点）
    let betHit = false;
    if (r._waveBet === r.wave) { mult *= 2; r._waveBet = 0; betHit = true; }   // 上一台押的注，这波兑现（终关波30没有波间结算=不算兑现）
    const base = Math.round((12 + r.layer * 2) * (1 + 0.3 * Talents.count(r, 13)) * mult);   // 稳手（借壳）：波间奖励+30%/层
    r.merit += base;
    r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + 2);
    this.float(`波间奖励 · 功德+${base} 灵力+2`, '#ffd166', 180, this.mapY + 120, 12);
    if (betHit) this.float('押注命中 · 本波收获已×2', '#ff9f6b', 180, this.mapY + 144, 12);
    if (Origins.has(r, 'tianyan')) {                  // 天眼通：清波先知下一波掉什么（不得闲的不空手在预掷时同样生效）
      let roll = Math.random();
      const T = this._dropTable();
      if (roll >= T[3] && Origins.has(r, 'budexian')) roll = Math.random() * 0.65;
      r._dropAhead = roll;
      this.float(`下波 · ${this._dropLabel(roll)}`, this._dropColor(roll), 180, this.mapY + 168, 12);
    }
    const full = r.wave % 5 === 0 || (CONFIG.ROGUE.TOLL_WAVES || []).includes(r.wave);   // 总台：每5波（5/10/15/20/25）+闸波（9/15/21/27）
    const askWave = full || Origins.has(r, 'guzhu');       // 孤注：每波都开台（只挑宝不问深入，M5 口径）
    if (askWave) {
      this.state = 'waveask';
      const n = (Origins.has(r, 'shuangtiao') ? 4 : Origins.has(r, 'guzhu') ? 2 : 3) + (Origins.has(r, 'duoyi') ? 1 : 0);   // 双挑四件 / 孤注两件 / 常规三件；多一件：永远再+1（全模式）
      const opts = [];
      for (let i = 0; i < n; i++) opts.push(Equip.roll(r.layer + 2));
      this.modal = { kind: 'waveask', opts, full, gate: full ? Rogue.gateFor(r) : null, gatePaid: false,
        tablePlays: 0, wonItem: false, stake: null, cards: null };   // 读狗押局子状态（心上桌把数/赢过标记/手货/牌局；普通档恒空不用）
    } else this._waveDrop();                          // 非问波不截停：直接掷波间掉落接着浪
  }

  // 波间掉落表：默认 25事件/15怪谈/15奇遇/10补给/35直下；财星照命偏财（补给20/奇遇25/直下15）
  _dropTable() {
    if (Origins.has(Rogue.run, 'yaotanmi')) return [0.20, 0.45, 0.58, 0.68];   // 妖谭迷：怪谈段位放宽
    return Origins.has(Rogue.run, 'caixing') ? [0.25, 0.40, 0.65, 0.85] : [0.25, 0.40, 0.55, 0.65];
  }
  _dropLabel(roll) {
    const T = this._dropTable();
    return roll < T[0] ? '事件' : roll < T[1] ? '怪谈' : roll < T[2] ? '奇遇' : roll < T[3] ? '补给' : '无事';
  }
  _dropColor(roll) {
    const T = this._dropTable();
    return roll < T[0] ? '#c8a2ff' : roll < T[1] ? '#9b8ae0' : roll < T[2] ? '#ffd166' : roll < T[3] ? '#ff9f6b' : '#9aa0b5';
  }

  _waveDrop() {                                       // 「接着浪」：掷掉落（天眼通预掷消费/财星照命偏置/不得闲波波有事）
    const r = Rogue.run;
    const T = this._dropTable();
    let roll = r._dropAhead != null ? r._dropAhead : Math.random();
    r._dropAhead = null;
    if (roll >= T[3] && Origins.has(r, 'budexian')) roll = Math.random() * 0.65;   // 不得闲：波波有事发生
    this.state = 'clear';
    if (roll < T[0]) {                                // 事件
      this.state = 'event'; Sfx.play('event');
      this.modal = { kind: 'event', ev: Events.random(r) };
    } else if (roll < T[1]) {                         // 怪谈（妖谭池独抽，见过的跳过）
      this.state = 'event'; Sfx.play('event');
      this.modal = { kind: 'event', ev: Events.randomGuai(r) };
    } else if (roll < T[2]) {                         // 奇遇：功德+灵力小补给（事件系乘区：余烬/祸福/不得闲），浮字直落
      const gain = Math.round((18 + r.layer * 2) * Talents.evMult(r) * (Origins.has(r, 'jubao') ? 2 : 1));   // 聚宝：奇遇翻倍
      r.merit += gain;
      r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + 3);
      this.float(`奇遇 · 功德+${gain} 灵力+3`, '#ffd166', 180, this.mapY + 150, 13);
      this._waveNext();
    } else if (roll < T[3] && !Origins.has(r, 'kongshou')) {   // 补给：功德+随机装备（空手：补给改判无事）
      const merit = Math.round(22 + r.layer * 3) * (Origins.has(r, 'zhaocaijin') ? 2 : 1);   // 招财进宝：补给功德翻倍
      this.state = 'chest'; Sfx.play('chest');
      this.modal = { kind: 'chest', merit, equip: Equip.roll(r.layer + (Origins.has(r, 'zhaocaijin') ? 4 : 1)), title: '波间补给', _meritPending: true };
    } else {
      if (Origins.has(r, 'shiyi')) {                  // 拾遗：空手也有拾获
        const g = Math.round(8 * Talents.evMult(r));
        r.merit += g;
        this.float(`拾遗 · 功德+${g}`, '#ffd166', 180, this.mapY + 150, 12);
      }
      this._waveNext();
    }
  }

  // ---------- 读狗押局（lever 台面牌局，拍板§三之二）：一切牌局按钮必须玩家手点，托管永不代点 ----------
  _cardDeal(kind, extra) {                            // 开一把：先掷输赢（五五开）再按输赢发两张不重复的牌——牌面永远和判定自洽
    let mine = U.randInt(1, 13), dl = U.randInt(1, 13);
    while (dl === mine) dl = U.randInt(1, 13);
    const win = Math.random() < 0.5;
    if ((mine > dl) !== win) { const t = mine; mine = dl; dl = t; }
    return Object.assign({ kind, stage: 'deal', t: 0, win, mine, dl }, extra || {});
  }

  _cardTick(dt) {                                     // 翻牌节奏：牌背0.35s → 翻面比点0.5s → 出结果（结算在进 done 那一刻落账）
    const c = this.modal.cards;
    c.t += dt;
    if (c.stage === 'deal' && c.t >= 0.35) { c.stage = 'reveal'; c.t = 0; }
    else if (c.stage === 'reveal' && c.t >= 0.5) { c.stage = 'done'; this._cardResolve(c); }
  }

  _cardResolve(c) {
    const M = this.modal, r = Rogue.run;
    if (c.kind === 'item') {                          // 押一把：赢=货到手；输=货退庄家+开局扣的1心照扣+本波功德-20%
      if (c.win) {
        M.stake = { item: c.item, raises: 0 };
        M.wonItem = true;                             // 同一结算界面只许赢一件（carry 槽只有一格）
        if (Origins.has(r, 'hongyun')) {              // 鸿运当头：奖励宝物×2——第二件同层另掷，两件当场生效，见好就收时二选一落袋
          M.stake.extra = Equip.roll(r.layer + 2);
          Equip.putOn(r, c.item);
          Equip.putOn(r, M.stake.extra);
          this.float('鸿运当头 · 宝物×2 当场生效', '#ffd166', 180, this.mapY + 144, 13);
        }
        Sfx.play('chest');
        this.float(`你的牌大 · 【${c.item.name}】到手`, '#ffd166', 180, this.mapY + 120, 13);
      } else {
        M.opts.splice(c.idx, 1);                      // 该件从台面消失（退回庄家）
        const pen = Math.max(10, Math.ceil(Math.abs(r.merit) * 0.2));   // 本波功德-20%：照现有波间口径折算（贷夫收息同式）
        r.merit -= pen;
        Sfx.play('lose');
        this.float('输了 · 宝物退回，白扣1条命', '#ff6b81', 180, this.mapY + 120, 12);
        this.float(`庄家扣走功德 -${pen}`, '#ff9f6b', 180, this.mapY + 144, 12);
      }
    } else if (c.kind === 'raise') {                  // 加注抬阶：赢=品阶+1重掷词条；输=心白扣，货还在手（品阶不降）
      if (c.win) {
        M.stake.item = Equip.raiseTier(M.stake.item, r.layer);
        M.stake.raises++;
        if (Origins.has(r, 'hongyun')) Equip.putOn(r, M.stake.item);   // 鸿运当头：抬的是上身第一件，同步换装
        Sfx.play('levelup');
        this.float(`品质提升到${Equip.TIERS[Math.min(M.stake.item.tier, 4)]} · 【${M.stake.item.name}】`, '#c8a2ff', 180, this.mapY + 120, 13);
      } else {
        Sfx.play('lose');
        this.float('输了 · 白扣1条命，宝物还在', '#ff9f6b', 180, this.mapY + 120, 12);
      }
    } else {                                          // 心上桌：赢变2N心（净+N），输归零（开局已扣N）
      if (c.win) { r.hp = Math.min(Talents.maxHp(r), r.hp + 2 * c.N); Sfx.play('heal'); this.float(`命上桌 · 赢 · +${c.N}条命`, '#7de89a', 180, this.mapY + 120, 12); }
      else { Sfx.play('hurt'); this.float(`命上桌 · 输 · -${c.N}条命`, '#ff6b81', 180, this.mapY + 120, 12); }
    }
  }

  _carryWrite(it) {                                   // 落袋=写入收手挑宝的 carry 槽（Save+localStorage 双写，沿用现有语义，下局开局自动上身）
    Save.data._carry = it;
    try { localStorage.setItem('zyz_carry', JSON.stringify(it)); } catch (e) { /* 隐身模式等写不进就算了 */ }
  }

  _leverTableClick(M, bid) {                          // 返回 true=已消费；被锁的钮点不到（置灰），这里再挡一道
    const r = Rogue.run;
    if (bid.startsWith('stake_') || bid.startsWith('buy_')) {   // 押一把 / 直接买断：同一台面只许赢一件，赢过/买过全灰
      const i = +bid.slice(bid.startsWith('stake_') ? 6 : 4);
      const it = M.opts[i];
      if (!it || M.cards || M.stake || M.wonItem) return true;
      if (bid.startsWith('stake_')) {                 // 押一把：开局先扣1心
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
        this.float(`一手交钱 · 【${it.name}】落袋 · -${cost}条命`, '#ffd166', 180, this.mapY + 120, 12);
      }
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
    if (bid === 'bagIt') {                            // 见好就收：手货落袋（carry 槽），牌局台收场；鸿运当头先进二选一
      if (!M.stake || (M.cards && M.cards.stage !== 'done')) return true;
      if (M.stake.extra && !M.stake.picking) {
        M.stake.picking = true;
        return true;
      }
      this._carryWrite(M.stake.item);
      this.float(`见好就收 · 【${M.stake.item.name}】入行囊`, '#ffd166', 180, this.mapY + 120, 12);
      Sfx.play('chest');
      M.stake = null; M.cards = null;
      return true;
    }
    if (bid === 'pickA' || bid === 'pickB') {         // 鸿运当头二选一：带走选中件，另一件局末消失（两件本局都已生效）
      if (!M.stake || !M.stake.extra) return true;
      const it = bid === 'pickA' ? M.stake.item : M.stake.extra;
      this._carryWrite(it);
      this.float(`见好就收 · 【${it.name}】入行囊`, '#ffd166', 180, this.mapY + 120, 12);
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
  }

  _waveNext() {                                       // 推进波次：跨关重建房间（STAGES 机制横幅换幕），同关原地再战
    const r = Rogue.run;
    r.wave++;
    this._pawnToll();                                 // 典当契：新一波开始先还债（同关推波；跨关由进房时收）
    if (Rogue.isFinalWave(r.wave)) {                  // 第30波：终关妖王
      this.stage = 10;
      this.quota = 0; this.roomKills = 0;
      this.mobs.length = 0; this.mobsLeft = 0;
      this.state = 'fight';
      this.banner = { text: '终关妖王 · 押上一切', t: 3 };
      this.bossWave = true;
      this._spawnBoss();
      Main.saveMidrun(this.cfg);                      // 波开打前落盘：首死重打=重开本波（用户定：不是继续，也不回退关头）
      return;
    }
    const st = Rogue.waveStage(r.wave);
    if (st !== this.stage) {                          // 跨关：心回满（关末结息），房间重建换机制横幅
      if (CONFIG.ROGUE.MODES[r.mode].empty) {
        this.float('杠杆透支 · 寿命回不来', '#ff6b81', 180, this.mapY + 120, 12);
      } else {
        r.hp = Talents.maxHp(r);
        if (Origins.has(r, 'shunfeng')) r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + 1);   // 顺风局：层末灵力+1
        this.float('关末结息 · 寿命回满', '#7de89a', 180, this.mapY + 120, 12);
      }
      // 转职关口挂波流：关4末（波12清完）一转 / 关8末（波24清完）二转；跳层漏掉的在终关补出（_bossCleared 兜底保留）
      const B = CONFIG.BRANCH, L2 = CONFIG.diffOf(r).branch2;
      if (!r.branch1 && this.stage >= B.L1) { this.state = 'branch'; this.modal = { kind: 'branch1', nextLayer: st }; return; }
      if (r.branch1 && !r.branch2 && this.stage >= L2) { this.state = 'branch'; this.modal = { kind: 'branch2', nextLayer: st }; return; }
      this.stage = st;
      Main.startNextLayer(st);
      return;
    }
    this.quota = Rogue.waveQuota(r.wave);
    this.roomKills = 0;
    this._buffTagged = false;
    this.mobs.length = 0; this.mobsLeft = 0;
    this._stageInit(st);
    this._waveBanner();
    if (r._waveBet === r.wave) this.banner = { text: '会赢的（押注局）', t: 2.5 };   // 押中横幅：同关推波也喊一嗓子（跨关由 startNextLayer 喊）
    this._growthCheck();                              // 同关内蜕变：横幅在关卡横幅之后（跨关的由构造器报）
    this.state = 'fight';
    this._nextWave(CONFIG.layerCfg(this.cfg.layer));  // 直接撒第一窝怪（序章补波门槛会在 roomKills=0 时锁死，不能靠它开波）
    Main.saveMidrun(this.cfg);                        // 波开打前落盘：首死重打=重开本波（2026-11-25 用户定：是重开不是继续；旧版只拍关头快照，死在第3波会被拉回第1波）
    this._flushTips('fight');                         // 关头教学提示定格（横幅玩家不看，用户令点了确定才继续）
  }

  _growthCheck() {                                    // 成长命格蜕变：明牌大字（波数过坎即蜕）
    const r = Rogue.run;
    for (const id of [r.origin, r.origin2]) {
      const o = id && Origins.byId(id);
      if (!o || !o.growth) continue;
      const s = Origins.gstage(r, id);
      if (s > (r._growthSeen && r._growthSeen[id] || 0)) {
        r._growthSeen = r._growthSeen || {};
        r._growthSeen[id] = s;
        this.banner = { text: `命格蜕变 · ${o.names[s]}（${Origins.TIERS[1 + s]}）`, t: 3 };
        this.float(`★ ${o.names[s]} 蜕变 · ${o.descs[s]}`, '#ffd166', 180, this.mapY + 140, 14);
        Sfx.play('event');
      }
    }
  }

  _openDoors(types) {                                 // v9：门牌→关间卡（30波模式=推波：所有弹窗收尾统一从这走）
    if (this.waveMode) { this._waveNext(); return; }
    // 续玩落盘：开门态存门牌快照（刷新重进不重掷——门牌永远不失信）
    if (typeof Main !== 'undefined' && Main.saveMidrun)
      Main.saveMidrun({ type: 'doors', layer: Rogue.run.layer, doors: types.slice() });
    this.cards = types;
    this._cardPicked = false;
    this._cardT = 0;
    this.state = 'clear';
    this.float('此房已清 · 选下一关', '#9aa0b5', 180, this.mapY + 70, 12);
    if (this.idle)
      this.float('挂机代选 · 押命卡永远等你亲手签', '#9aa0b5', 180, this.mapY + 94, 11);
  }
  _enterCard(d) {
    this._cardPicked = true;
    this.cards = null;
    this._cardRects = null;
    Sfx.play('door');
    Main.onDoorEnter(d);
  }

  // ---------- 挂机托管：杂活弹窗自动抉择（技能/奇遇/层末/闸口不在此列，必须人点） ----------
  _autoModal() {
    const M = this.modal, r = Rogue.run;
    if (!M) return;
    if (M.kind === 'chest') {
      this._chestOk();                                // 收下 → 若有装备转装备抉择
    } else if (M.kind === 'equip') {                  // 挂机：只装更强的
      if (Equip.score(M.item) > Equip.score((r.equip || {})[M.item.slot])) Equip.putOn(r, M.item);
      this.modal = null; this.state = 'clear'; this._openDoors(Rogue.rollDoors());
    }
  }

  // 宝箱收下：有装备则转入装备抉择弹窗，否则直接开门
  _chestOk() {
    const M = this.modal, r = Rogue.run;
    if (M && M._meritPending) {                       // 波间补给：领取时才真实入账（弹窗只报数不进账的活bug；走统一收支口，读狗局吃×3倍率与波间保底同口径）
      Rogue.gainMerit(r, M.merit);
      r.shenli = Math.min(CONFIG.ROGUE.SHENLI_CAP, r.shenli + CONFIG.ROGUE.CHEST.shenli);
      M._meritPending = false;
    }
    if (M && M.equip) { this.modal = { kind: 'equip', item: M.equip }; return; }
    this.modal = null; this.state = 'clear'; this._openDoors(Rogue.rollDoors());
  }

  // ---------- 转职弹窗交互（红线：必须玩家手点，挂机不代点） ----------
  _pickBranch(M, bid) {
    const r = Rogue.run;
    if (M.kind === 'branch1' && bid && bid.startsWith('b1_')) {
      r.branch1 = bid.slice(3);
      Sfx.play('event');
      this.modal = null;
      if (this._pendingWin) { this._pendingWin = false; Rogue.run.won = true; Sfx.play('win'); Main.onRunWin(); return true; }
      Main.startNextLayer(M.nextLayer);
      if (Main.room) Main.room.banner = { text: `一转 · ${CONFIG.BRANCH.B1[r.branch1].name}`, t: 2.5 };
      return true;
    }
    if (M.kind === 'branch2' && bid && bid.startsWith('b2_')) {
      const sch = CONFIG.BRANCH.SCHOOLS[r.branch1].find(s => s.id === bid.slice(3));
      if (!sch) return false;
      r.branch2 = sch.id;
      Sfx.play('event');
      this.modal = null;
      if (this._pendingWin) { this._pendingWin = false; Rogue.run.won = true; Sfx.play('win'); Main.onRunWin(); return true; }
      Main.startNextLayer(M.nextLayer);
      if (Main.room) Main.room.banner = { text: `二转 · ${sch.name}`, t: 2.5 };
      return true;
    }
    return false;
  }

  // ---------- 弹窗交互 ----------
  onClick(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    if (this.modal && this.modal.kind === 'tip') {    // 教学定格：点确定才走，一条出完出下一条
      if (bid !== 'tipOk') return;
      this.modal.texts.shift();
      if (!this.modal.texts.length) { this.state = this.modal.after || 'fight'; this.modal = null; }
      return;
    }
    const r = Rogue.run;
    if (this.state === 'clear' && this.cards && bid && bid.startsWith('card')) {
      const d = this.cards[+bid.slice(4)];
      if (d) this._enterCard(d);
      return;
    }
    if (this.modal && (this.modal.kind === 'branch1' || this.modal.kind === 'branch2')) {
      this._pickBranch(this.modal, bid);
      return;
    }
    if (this.modal && this.modal.kind === 'talent' && bid.startsWith('talent')) {
      const idx = +bid.slice(6);
      const picked = this.modal.picks[idx];
      Talents.onPick(r, picked.id);
      r.pendingPicks--;
      this.float('悟得：' + picked.name, '#ffe66d', 180, 300, 14);
      if (r.pendingPicks > 0) this.modal.picks = Talents.draw3(r);
      else { this.modal = null; this.state = this._talentBack || 'fight'; this._talentBack = null; }
      return;
    }
    if (this.modal && this.modal.kind === 'gift') {
      if (bid === 'gift_ok') { this.modal = null; this.state = 'fight'; this._flushTips('fight'); }   // 馈赠收下即开打；被馈赠台顶掉的教学提示此刻补上
      return;
    }
    if (this.modal && this.modal.kind === 'contract') {
      if (bid === 'ct_none') { this.modal = null; this.state = 'fight'; this._flushTips('fight'); }   // 都不签：空手上桌（弹窗永不困死人）
      else if (bid.indexOf('ct_') === 0) this._signContract(+bid.slice(3));
      return;
    }
    if (this.modal && this.modal.kind === 'waveask') {
      const M = this.modal, gate = M.gate;
      if (r.mode === 'lever' && this._leverTableClick(M, bid)) return;   // 读狗押局：押一把/买断/心上桌/落袋/抬阶（普通档没有这些钮，永不进这里）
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
        r.yaoqi = Math.min(CONFIG.ROGUE.YAO_CAP, (r.yaoqi || 0) + 1);
        const mk = r.yaoqi >= 5 ? '警告无效' : r.yaoqi >= 4 ? '警告两次' : r.yaoqi >= 3 ? '警告一次' : r.yaoqi >= 2 ? '大的要来了' : null;   // 提示门槛适配最多深入8次（数值不变）
        if (mk && !r['_yaoMk' + r.yaoqi]) { r['_yaoMk' + r.yaoqi] = true; r._taunt = mk; }
        if (Origins.has(r, 'sancai') && r.merit > 0) {   // 禁忌·梭哈：深入后功德散一半（每局最多5次；事件奇遇收益翻倍照旧）
          if (r._sancaiLeft == null) r._sancaiLeft = 5;
          if (r._sancaiLeft > 0) {
            r._sancaiLeft--;
            const half = Math.ceil(r.merit / 2);
            r.merit -= half;
            this.float(`禁忌·梭哈 · 功德散一半 -${half}`, '#ff6b81', 180, 320, 13);
          }
        }
        this.modal = null;
        this._waveDrop();
      } else if (bid === 'wa_pay') {                  // 交钱过闸：闸口波专用，付清后本台上「继续深入」解锁（读狗功德不够=赊账欠更深）
        if (!gate || M.gatePaid || !Rogue.spendMerit(r, gate.toll, r.mode === 'lever')) return;
        M.gatePaid = true;
        this.float(r.mode === 'lever' ? `欠账过闸 -${gate.toll}（越欠越深，庄家笑纳）` : `交了买路钱 -${gate.toll}（功德没丢，庄家替你存着）`, '#ffd166', 180, 300, 13);
      } else if (bid === 'wa_pledge') {               // 押命抵半：付一成半上限血，闸费对折（每局限2次）
        if (!gate || M.gatePaid || r._pledgeLeft <= 0) return;
        const cost = Math.max(1, Math.round(Talents.maxHp(r) * CONFIG.ROGUE.PLEDGE_PCT));
        const toll = Math.ceil(gate.toll / 2);
        if (r.hp <= cost + 1) { this.float('命不够押的 · 见好就收吧', '#ff9f9f', 180, 300, 12); return; }
        if (r.mode !== 'lever' && r.merit < toll) { this.float('押了命也凑不齐半价 · 见好就收吧', '#ff9f9f', 180, 300, 12); return; }   // 读狗半价也赊
        r.hp -= cost;
        r._pledgeLeft--;
        Rogue.spendMerit(r, toll, r.mode === 'lever');
        M.gatePaid = true;
        const cry = r._pledgeLeft === 0 ? '别人恐惧我贪婪 · 命-' + cost + ' 功德-' + toll + '，买路钱两讫'
                                        : '梭哈是一种智慧 · 命-' + cost + ' 功德-' + toll + '，买路钱两讫';
        this.float(cry, '#ff9f6b', 180, 300, 13);
      } else if (bid === 'wa_bet') {                  // 押下一波：扣1心，下一波的波间保底×2（终关波30没有波间结算=不算兑现）
        const next = r.wave + 1;
        if (r._waveBet === next || r.hp <= 1) return;
        r.hp -= 1;
        r._waveBet = next;
        this.float(`押下一波 · -1条命 · 第${next}波奖励×2`, '#ff9f6b', 180, 300, 12);
      } else if (bid === 'wa_cash') {                 // 收手离场：带走净剩结算（挑宝区也可带走一件带给下一局）
        this.modal = null;
        Main.cashOut();
      } else if (bid === 'wa_redraw') {               // 香火重抽：关≥6 且本局没用过；闸波台禁用（不能拿重玩躲买路钱）
        if (gate || r.originRerolled || r.layer < CONFIG.diffOf(r).redrawAt) return;
        if (Save.spendDaily(CONFIG.ROGUE.XIANG_REROLL_COST)) {
          r.originRerolled = true;
          Sfx.play('event');
          this._waveModal = M;                        // 选完命格回总台继续挑（台面状态原样保留）
          this.modal = { kind: 'redraw', picks: Origins.draw3(r), waveBack: true };
        }
      }
      return;
    }
    if (this.modal && this.modal.kind === 'event') {
      const M = this.modal;
      if (M.resultText) {                              // 结果面板：继续 → 跳层/开门
        if (bid === 'ev_ok') {
          this.modal = null;
          if (r.pendingJump != null) { const t = r.pendingJump; r.pendingJump = null; Main.jumpToLayer(t); return; }
          this.state = 'clear';
          this._openDoors(Rogue.rollDoors());
        }
        return;
      }
      if (bid === 'ev_leave') {                        // 逃生舱：奇遇可以不选直接走（弹窗永不困死人）
        this.modal = null;
        this.state = 'clear';
        this._openDoors(Rogue.rollDoors());
        return;
      }
      if (bid.startsWith('ev_ch')) {
        const idx = +bid.slice(5);
        M.resultText = Events.choose(r, M.ev, idx);
        Sfx.play('event');
      }
      return;
    }
    if (this.modal && this.modal.kind === 'equip') {
      const M = this.modal;
      if (bid === 'eq_put') { Equip.putOn(r, M.item); this.float('已装备【' + M.item.name + '】', '#ffd166', 180, 300, 13); }
      else if (bid === 'eq_drop') { const back = 8 * (M.item.tier + 1); r.merit += back; this.float(`折作功德 +${back}`, '#ffd166', 180, 300, 12); }
      else return;
      this.modal = null;
      if (M._keepDoors) return;                      // 教学首胜赠装：门已开好，只收装备不重掷
      this.state = 'clear'; this._openDoors(Rogue.rollDoors());
      return;
    }
    if (this.modal && this.modal.kind === 'bag' && bid.startsWith('use')) {
      const idx = +bid.slice(3);
      const id = r.items[idx];
      const ROOM_FX = {                               // 战斗现场结算的三件（照护身符房间侧处理先例，Events.use 不掺战斗）
        qingxinfu: () => {
          this.frozen = 0; this.holdT = 0; this.holdKind = null; this.slowT = 0;
          r._ccFreeUntil = performance.now() / 1000 + 1.5;
          return '清心定神，控制尽解，1.5秒内免控。';
        },
        tianleifu: () => {
          const dmg = Math.round(Talents.atk(r) * 3);
          this.mobs.forEach(m => this._dealDamage(m, dmg, '天雷符'));
          return `天雷洗地，全场妖物受 ${dmg} 伤害！`;
        },
        mihunxiang: () => {
          this.mobs.forEach(m => { m.chill = { t: (m.boss || m.miniboss) ? 2 : 4, mult: 0.5 }; });
          return '迷魂香散，全场妖物迟缓（妖王减半）。';
        },
      };
      let text = null;
      if (id && ROOM_FX[id]) {
        text = ROOM_FX[id]();
        r.items.splice(idx, 1);
      } else text = id && Events.use(r, id);
      if (text) {
        Sfx.play('heal');
        this.float(text, '#a8e6cf', 180, 300, 12);
      }
      return;
    }
    if (this.modal && this.modal.kind === 'chest') {
      if (bid === 'ch_ok') this._chestOk();            // 收下 → 装备抉择/开门
      return;
    }
    if (this.modal && this.modal.kind === 'layer') {
      const M = this.modal;
      if (bid === 'ly_go') {                            // 深入 / 缴买路钱过闸
        const next = M.nextLayer, gate = M.gate;
        if (gate) {
          if (!Rogue.spendMerit(r, gate.toll, r.mode === 'lever')) { this.float('功德不够 · 押命抵半或见好就收', '#ff9f9f', 180, 300, 13); return; }   // 读狗赊账：不够也放行欠更深
          this.float(r.mode === 'lever' ? `欠账过闸 -${gate.toll}（越欠越深，庄家笑纳）` : `交了买路钱 -${gate.toll}（功德没丢，庄家替你存着）`, '#ffd166', 180, 300, 13);
        } else {
          r.yaoqi = Math.min(CONFIG.ROGUE.YAO_CAP, (r.yaoqi || 0) + 1);   // 深入=贪一刀：妖气+1（守宝妖概率同步上浮）
          const mk = r.yaoqi >= 12 ? '警告无效' : r.yaoqi >= 9 ? '警告两次' : r.yaoqi >= 6 ? '警告一次' : r.yaoqi >= 5 ? '大的要来了' : null;
          if (mk && !r['_yaoMk' + r.yaoqi]) { r['_yaoMk' + r.yaoqi] = true; r._taunt = mk; }
        }
        this.modal = null;
        Main.startNextLayer(next);
      } else if (bid === 'ly_pledge') {                 // 押命抵半：付一成半上限血，闸费对折（每局限2次）
        const gate = M.gate;
        if (!gate || r._pledgeLeft <= 0) return;
        const cost = Math.max(1, Math.round(Talents.maxHp(r) * CONFIG.ROGUE.PLEDGE_PCT));
        const toll = Math.ceil(gate.toll / 2);
        if (r.hp <= cost + 1) { this.float('命不够押的 · 见好就收吧', '#ff9f9f', 180, 300, 12); return; }
        if (r.mode !== 'lever' && r.merit < toll) { this.float('押了命也凑不齐半价 · 见好就收吧', '#ff9f9f', 180, 300, 12); return; }   // 读狗半价也赊
        r.hp -= cost;
        r._pledgeLeft--;
        Rogue.spendMerit(r, toll, r.mode === 'lever');
        const cry = r._pledgeLeft === 0 ? '别人恐惧我贪婪 · 命-' + cost + ' 功德-' + toll + '，过闸'
                                        : '梭哈是一种智慧 · 命-' + cost + ' 功德-' + toll + '，过闸';
        this.float(cry, '#ff9f6b', 180, 300, 13);
        this.modal = null;
        Main.startNextLayer(M.nextLayer);
      } else if (bid === 'ly_bet') {                    // 押层注：押血，下层收获×2
        const next = M.nextLayer;
        const cost = CONFIG.ROGUE.LAYER_BET.base + CONFIG.ROGUE.LAYER_BET.per * next;
        if (r.hp <= cost + 2) { this.float(`命不够押（要 ${cost} 条命）`, '#ff9f9f', 180, 300, 12); return; }
        Rogue.stakeHp(r, cost);
        r._layerBet = next;
        this.float(`搏一搏，单车变摩托 · 押上 ${cost} 条命，下层收获×2`, '#ff9f6b', 180, 300, 12);
        this.modal = null;
        Main.startNextLayer(next);
      } else if (bid === 'ly_cash') {                   // 收手：带走净剩结算离场（体面的到头）
        this.modal = null;
        Main.cashOut();
      } else if (bid === 'ly_redraw') {                 // 命格重玩：按档过 redrawAt 层一次，香火100，重抽三选一（闸口层不开放——不能拿重玩躲买路钱）
        if (M.gate) return;
        if (r.layer >= CONFIG.diffOf(r).redrawAt && !r.originRerolled && Save.spendDaily(CONFIG.ROGUE.XIANG_REROLL_COST)) {
          r.originRerolled = true;
          Sfx.play('event');
          this.modal = { kind: 'redraw', picks: Origins.draw3(r), nextLayer: M.nextLayer };
        }
      }
      return;
    }
    if (this.modal && this.modal.kind === 'redraw' && bid && bid.startsWith('rd')) {
      const o = this.modal.picks[+bid.slice(2)];
      if (o) {
        const r = Rogue.run;
        Origins.choose(r, o.id);                       // 更替命格（被动钩子即时适应）
        r.hp = Math.min(r.hp, Talents.maxHp(r));
        r._taunt = '我太想进步了';                     // 命格重玩=花钱进步
        if (this.modal.waveBack) {                     // 总台香火重抽：选完回总台接着挑（不消耗波次推进）
          const ask = this._waveModal || null;
          this._waveModal = null;
          this.modal = ask;
          this.banner = { text: `命格更替 · ${o.name}`, t: 2.5 };
          return;
        }
        const next = this.modal.nextLayer;
        this.modal = null;
        Main.startNextLayer(next);
        if (Main.room) Main.room.banner = { text: `命格更替 · ${o.name}`, t: 2.5 };
      }
      return;
    }
    if (bid === 'idleBtn' && !this.modal) {           // 弹窗开着时底栏不响应（UI.hit 会穿透到下层按钮，不许顶掉弹窗）
      this.idle = !this.idle;
      if (this.idle) {
        this.walkTo = null; this.target = null;
        this.float(`事已至此，先挂机吧 · 伤害×${CONFIG.ROGUE.IDLE_DMG_MULT}`, '#9aa0b5', 180, 330, 12);
        const n = this._nearestMob();                 // 挂机起手零愣神：最近的妖立刻转身应战（否则走位对峙十几秒像卡死）
        if (n.m) { n.m.aggroed = true; n.m.alertT = 0.7; }
      } else {
        this.float('亲手出刀 · 伤害全额', '#ffe66d', 180, 330, 12);
      }
    }
    else if (bid === 'ultBtn' && !this.modal) this._castWipe();   // 灭杀技：集满才亮，手点引爆（挂机不代放=决策手点）
    else if (bid === 'bagBtn' && !this.modal) this.modal = { kind: 'bag' };
    else if (bid === 'bagClose') this.modal = null;
  }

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
  }

  _drawLeverTable(ctx, M, r) {                        // 读狗总台：挑宝区（押一把/直接买断）+ 心上桌区 + 原去留/闸口/押注/重抽区
    const W = CONFIG.LOGICAL_W, w = 340, x = (W - w) / 2;
    const gate = M.gate;
    const canRedraw = !gate && !r.originRerolled && r.layer >= CONFIG.diffOf(r).redrawAt;
    const lock = !!M.cards;                           // 牌局进行中（含手货收尾）：台面其余按钮全部置灰
    const n = M.opts.length;
    const h = 116 + n * 56 + 58 + 60 + (gate ? 76 : 0) + 48 + (canRedraw ? 48 : 0) + 12;
    const y = Math.max(24, (CONFIG.LOGICAL_H - h) / 2 - 8);
    UI.panel(ctx, x, y, w, h, { border: gate && !M.gatePaid ? '#9a4a5a' : '#9a8a4a', corner: '#e8d9a0', color1: '#181c32' });
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
    ctx.fillText(`第 ${r.wave} 波清完了`, W / 2, y + 28);
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd';
    ctx.fillText('搏一搏，单车变摩托；赌一赌，摩托变路虎', W / 2, y + 48);
    ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';   // 押局规矩（2026-11-27 用户逐字拍板四行）
    ctx.fillText('翻开两张牌，跟庄家比点数。你的大，宝物归你。', W / 2, y + 66, w - 24);
    ctx.fillText('想跳过比点数，按标价直接买走。', W / 2, y + 80, w - 24);
    ctx.fillText('比输了：宝物退回庄家，押的那条命不退，功德再扣20%（至少10）。', W / 2, y + 94, w - 24);
    ctx.fillText('一个结算界面只许赢一件。', W / 2, y + 108, w - 24);
    let cy = y + 116;
    M.opts.forEach((it, i) => {                     // 挑宝区：货摆台面，押/买同一行（赢过一件后全部置灰）
      const cost = Equip.BUYOUT_HEARTS[Math.min(it.tier, Equip.BUYOUT_HEARTS.length - 1)];
      ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#e6eaf4';
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.fillText(`${it.name} · ${Equip.SLOTS[it.slot] || it.slot}`, W / 2, cy + 12);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
      ctx.fillText(Equip.affixText(it), W / 2, cy + 27, w - 40);
      UI.button(ctx, x + 12, cy + 32, 150, 24, '押一把', { id: 'stake_' + i, size: 11, enabled: !lock && !M.wonItem && r.hp >= 2, color: '#7a4a2a', border: '#d9b45a' });
      UI.button(ctx, x + w - 162, cy + 32, 150, 24, `一口价 ${cost}条命`, { id: 'buy_' + i, size: 11, enabled: !lock && !M.wonItem && r.hp >= cost + 1, color: '#4a4480' });
      cy += 56;
    });
    ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff9f6b';   // 心上桌区：台面常设押心局
    ctx.fillText('命上桌', W / 2, cy + 12);
    CONFIG.ROGUE.LEVER.STAKES.forEach((N, si) => {
      UI.button(ctx, x + 12 + si * 108, cy + 18, 100, 26, `押${N}条命`, { id: 'heart_' + N, size: 12, enabled: !lock && M.tablePlays < CONFIG.ROGUE.LEVER.TABLE_PLAY_MAX && r.hp >= N + 1, color: '#6d4a2f', border: '#ff9f6b' });
    });
    ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
    ctx.fillText('押N条命开一把生死局：赢，翻倍；输，赔光。每个结算界面最多玩三把。', W / 2, cy + 54, w - 24);
    cy += 60;
    UI.button(ctx, x + 12, cy + 4, 154, 34, '狂赌之渊', { id: 'wa_go', enabled: !(gate && !M.gatePaid) && !lock, color: '#1f6f43', border: '#7fce9e', size: 13 });
    UI.button(ctx, x + w - 166, cy + 4, 154, 34, '见好就收', { id: 'wa_cash', enabled: !lock, color: '#4a4480', size: 13 });
    ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
    ctx.fillText('妖气 +1，之后每波奖励更多，也更危险。', x + 89, cy + 50, 160);
    ctx.fillText('这局功德能带走40%（最多 120）。', x + w - 89, cy + 50, 160);
    cy += 58;
    if (gate) {                                     // 闸口区（读狗×3闸费照旧；牌局进行中同置灰）
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff6b81';
      ctx.fillText('此山是我开', W / 2, cy + 12);
      const pledgeCost = Math.max(1, Math.round(Talents.maxHp(r) * CONFIG.ROGUE.PLEDGE_PCT));
      const canPledge = !M.gatePaid && r._pledgeLeft > 0 && r.hp > pledgeCost + 1;   // 读狗总台：半价也赊账，功德深浅不论（普通档照旧查功德）
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9b291';
      ctx.fillText(`要打此路过，留下买路钱：${gate.toll} 功德。不够？欠着照样过。`, W / 2, cy + 26, w - 36);
      UI.button(ctx, x + 12, cy + 32, 154, 28, M.gatePaid ? '已交钱' : '交买路钱', { id: 'wa_pay', enabled: !M.gatePaid && !lock, color: '#1f6f43', size: 12 });
      UI.button(ctx, x + w - 166, cy + 32, 154, 28, '押命抵半', { id: 'wa_pledge', enabled: canPledge && !lock, color: '#6d4a2f', border: '#ff9f6b', size: 12 });
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      ctx.fillText('砍掉15%寿命上限，买路钱减半。每局限两次。', W / 2, cy + 70, w - 36);
      cy += 76;
    }
    const betOn = r._waveBet === r.wave + 1;        // 押注区：扣1心，下一波的波间保底×2（与普通档同款）
    UI.button(ctx, x + 90, cy + 2, w - 180, 28, betOn ? '已押下一波' : '押下一波', { id: 'wa_bet', enabled: !lock && r.hp > 1 && !betOn, size: 12, color: '#6d4a2f', border: '#ff9f6b' });
    ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
    ctx.fillText(betOn ? '已押 · 下一波奖励×2' : '扣 1 条命，下一波奖励翻倍。', W / 2, cy + 40, w - 36);
    cy += 48;
    if (canRedraw) {                                // 香火重抽：关≥6每局一次；闸波台禁用（与普通档同款）
      const afford = Save.data.daily.amount >= CONFIG.ROGUE.XIANG_REROLL_COST;
      UI.button(ctx, x + 90, cy + 2, w - 180, 26, `香火重抽 · 余额${Math.floor(Save.data.daily.amount)}`, { id: 'wa_redraw', enabled: afford && !lock, size: 12, color: '#5a4326', border: '#d9b45a' });
      ctx.fillText('花100香火，重抽一次开局命格。', W / 2, cy + 38, w - 36);
    }
    if (M.cards) this._drawCardDuel(ctx, M, x, w, y + 116, Math.max(n * 56 + 70, 214));   // 台面内嵌小牌局：牌背→翻面比点（进行中盖住挑宝/命上桌区）
    ctx.textAlign = 'left';
  }

  _drawLeverSmall(ctx, M, r) {                        // 读狗孤注小台：押一把/直接买断（无心上桌；你甘心吗照旧深入），货件数沿用小台现状
    const W = CONFIG.LOGICAL_W, w = 320, x = (W - w) / 2;
    const lock = !!M.cards;                           // 牌局进行中（含手货收尾）：台面其余按钮全部置灰
    const n = M.opts.length;
    const h = 124 + n * 78 + 68, y = Math.max(50, (CONFIG.LOGICAL_H - h) / 2 - 14);
    UI.panel(ctx, x, y, w, h, { border: '#9a8a4a', corner: '#e8d9a0', color1: '#181c32' });
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
    ctx.fillText(`第 ${r.wave} 波清完`, W / 2, y + 40);
    ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';   // 押局规矩（2026-11-27 用户逐字拍板四行，同总台）
    ctx.fillText('翻开两张牌，跟庄家比点数。你的大，宝物归你。', W / 2, y + 62, w - 24);
    ctx.fillText('想跳过比点数，按标价直接买走。', W / 2, y + 76, w - 24);
    ctx.fillText('比输了：宝物退回庄家，押的那条命不退，功德再扣20%（至少10）。', W / 2, y + 90, w - 24);
    ctx.fillText('一个结算界面只许赢一件。', W / 2, y + 104, w - 24);
    M.opts.forEach((it, i) => {
      const cost = Equip.BUYOUT_HEARTS[Math.min(it.tier, Equip.BUYOUT_HEARTS.length - 1)];
      const oy = y + 124 + i * 78;
      ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#e6eaf4';
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.fillText(`${it.name} · ${Equip.SLOTS[it.slot] || it.slot}`, W / 2, oy + 13);
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
      ctx.fillText(Equip.affixText(it), W / 2, oy + 31, w - 40);
      UI.button(ctx, x + 12, oy + 38, 144, 30, '押一把', { id: 'stake_' + i, size: 11, enabled: !lock && !M.wonItem && r.hp >= 2, color: '#7a4a2a', border: '#d9b45a' });
      UI.button(ctx, x + w - 156, oy + 38, 144, 30, `一口价 ${cost}条命`, { id: 'buy_' + i, size: 11, enabled: !lock && !M.wonItem && r.hp >= cost + 1, color: '#4a4480' });
    });
    UI.button(ctx, x + 70, y + 124 + n * 78 + 14, w - 140, 38, '你甘心吗', { id: 'wa_go', enabled: !lock, color: '#3d6a54', border: '#7fce9e', size: 12 });
    if (M.cards) this._drawCardDuel(ctx, M, x, w, y + 124, Math.max(n * 78 + 18, 214));
    ctx.textAlign = 'left';
  }

  _drawCardDuel(ctx, M, x, w, top, oh) {              // 小牌局浮层（总台/孤注小台共用一套演出，不重写第二套）
    const c = M.cards;
    const ow = 300, ox = x + (w - ow) / 2, oy = top;
    UI.panel(ctx, ox, oy, ow, oh, { border: '#9a8a4a', corner: '#e8d9a0', color1: '#1b2036' });
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
    ctx.fillText(c.kind === 'item' ? '押一把' : c.kind === 'raise' ? '品质提升一级' : '命上桌', ox + ow / 2, oy + 24);
    ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd';
    ctx.fillText(c.kind === 'heart' ? `押 ${c.N} 条命开一把` : c.kind === 'raise' ? '再开一把：赢，品质提升一级；输，白扣1条命' : c.item.name, ox + ow / 2, oy + 42);
    const cw = 56, ch = 72;
    this._playCard(ctx, ox + ow / 2 - cw - 12, oy + 52, cw, ch, c.mine, c.stage !== 'deal', '你');
    this._playCard(ctx, ox + ow / 2 + 12, oy + 52, cw, ch, c.dl, c.stage !== 'deal', '庄');
    if (c.stage === 'done') {
      let line = '', col = '#e6eaf4';
      if (c.kind === 'item') { line = c.win ? `你的牌大 · 【${c.item.name}】到手` : '输了 · 宝物退回，白扣1条命'; col = c.win ? '#ffd166' : '#ff6b81'; }
      else if (c.kind === 'raise') { line = c.win ? `品质提升到${Equip.TIERS[Math.min(M.stake.item.tier, 4)]} · 【${M.stake.item.name}】` : '输了 · 白扣1条命，宝物还在'; col = c.win ? '#c8a2ff' : '#ff9f6b'; }
      else { line = c.win ? `赢了 · +${c.N}条命` : `输了 · -${c.N}条命`; col = c.win ? '#7de89a' : '#ff6b81'; }
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = col;
      if (M.stake && M.stake.picking) { line = '两件都已生效，挑一件带走下局'; col = '#ffd166'; }   // 鸿运当头二选一：结果行改挑件提示
      ctx.fillText(line, ox + ow / 2, oy + 158);
      if (M.stake && M.stake.picking) {             // 鸿运当头二选一：两件都已上身，挑一件带走
        UI.button(ctx, ox + 14, oy + oh - 44, (ow - 42) / 2, 32, `带走「${M.stake.item.name.split('·').pop()}」`, { id: 'pickA', size: 11, color: '#1f6f43', border: '#7fce9e' });
        UI.button(ctx, ox + ow / 2 + 7, oy + oh - 44, (ow - 42) / 2, 32, `带走「${M.stake.extra.name.split('·').pop()}」`, { id: 'pickB', size: 11, color: '#1f6f43', border: '#7fce9e' });
      } else if (M.stake) {                         // 手货收尾：见好就收 / 加注抬阶（连抬两次后加注钮消失）
        if (M.stake.raises < CONFIG.ROGUE.LEVER.RAISE_MAX) {
          UI.button(ctx, ox + 14, oy + oh - 44, 130, 32, '见好就收', { id: 'bagIt', size: 12, color: '#1f6f43', border: '#7fce9e' });
          UI.button(ctx, ox + ow - 144, oy + oh - 44, 130, 32, '押1条命·升品质', { id: 'raiseIt', size: 12, enabled: Rogue.run.hp >= 2, color: '#6d4a2f', border: '#ff9f6b' });
        } else {
          UI.button(ctx, ox + 60, oy + oh - 44, ow - 120, 32, '见好就收', { id: 'bagIt', size: 12, color: '#1f6f43', border: '#7fce9e' });
        }
      } else {
        UI.button(ctx, ox + 60, oy + oh - 44, ow - 120, 32, c.kind === 'heart' ? '继续' : '知道了', { id: 'cardDone', size: 12 });
      }
    } else {
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText(c.stage === 'deal' ? '开牌…' : '翻牌…', ox + ow / 2, oy + 158);
    }
  }

  // ---------- 绘制 ----------
  draw(ctx) {
    UI.begin();
    const R = CONFIG.ROOM, W = CONFIG.LOGICAL_W, r = Rogue.run;
    const C = CONFIG.CLASSES[r.cls];

    // ---- HUD ----
    ctx.fillStyle = '#12141f'; ctx.fillRect(0, 0, W, this.mapY);
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
    const b2n = r.branch2 ? (CONFIG.BRANCH.SCHOOLS[r.branch1].find(s => s.id === r.branch2) || {}).name : '';
    const b1n = r.branch1 ? CONFIG.BRANCH.B1[r.branch1].name : '';
    const waveTag = this.waveMode ? `${CONFIG.diffOf(r).name} 第${r.layer}关 · 第${r.wave}波/30` : `${CONFIG.diffOf(r).name}第${r.layer}/${CONFIG.diffOf(r).layers}层`;
    ctx.fillText(`${C.name} Lv.${r.lv} · ${waveTag}${b2n ? ' · ' + b2n : b1n ? ' · 一转' + b1n : ''}`, 10, 20);
    if (this.quota && this.state === 'fight') {       // 讨伐配额进度
      ctx.font = '11px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#9b8ae0';
      ctx.fillText(`已讨伐 ${this.roomKills}/${this.quota}`, 10, 72);
      const rw0 = Rogue.run, need = rw0.stoneNeed || CONFIG.ROGUE.STONE.min, have = Math.min(rw0.stoneHave || 0, need);
      const ready0 = have >= need;                    // 奇石计数：灭杀技进度常驻左列（集满金字提醒去底栏点）
      ctx.font = ready0 ? 'bold 11px "Microsoft YaHei", sans-serif' : '11px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = ready0 ? (Math.floor(performance.now() / 260) % 2 === 0 ? '#ffe66d' : '#ffd166') : '#d9b45a';
      ctx.fillText(ready0 ? `灭杀技就绪！(${have}/${need})` : `奇石 ${have}/${need}`, 10, 88);
    }
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'right';
    const inDebt = r.merit < 0;                       // 底层设定：功德为负=透支=回血药锁死，红字常驻功德栏（短字防与左侧行相撞）
    ctx.fillStyle = inDebt ? '#ff6b81' : '#ffd166';
    ctx.fillText(inDebt ? `功德 ${r.mode === 'lever' ? '-99999' : r.merit} · 透支`
      : `功德 ${r.merit}`, W - 10, 20);
    ctx.fillStyle = '#c8a2ff'; ctx.fillText(`灵力 ${r.shenli}/${CONFIG.ROGUE.SHENLI_CAP}${r.branch1 ? ' · 技能-' + CONFIG.ROGUE.SKILL_SHENLI + '/次' : ''}`, W - 10, 38);
    ctx.fillStyle = '#7de89a'; ctx.fillText(`战力 ${Equip.power(r)}`, W - 10, 56);
    ctx.fillStyle = (r.yaoqi || 0) >= 5 ? '#ff6b81' : '#ff9f6b';   // 红字阈值适配波流（最多深入8次）：≥5 就上头警告
    ctx.fillText((r.yaoqi || 0) >= 5 ? `妖气 ${r.yaoqi} · 上头灰飞烟灭`
      : (r.yaoqi || 0) === 0 ? '妖气 0 · 好修士时期'
      : `妖气 ${r.yaoqi} · 奖励×${Rogue.yaoMult(r).toFixed(1)}`, W - 10, 74);   // 贪欲温度计：常驻看得见
    // （网贷/杠杆提示行与透支整句改画在地图层之后——HUD黑带96px装不下六行字，画在这里字底会被地图底衬盖掉）

    const mh = Talents.maxHp(r);
    {   // ≤5颗逐颗画（♥=整心，末位小数半透明）；>5颗按用户定「♥×数字」，不排长队（读狗20心横穿HUD）
      ctx.font = '15px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'left';
      if (mh > 5) {
        const frac = r.hp % 1;
        ctx.fillStyle = r.hp >= 1 ? '#ff5f6d' : '#3a4166';
        ctx.fillText('♥', 12, 40);
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = r.hp >= 1 ? '#ffd166' : '#3a4166';
        ctx.fillText('×' + (Math.floor(r.hp) + (frac > 0 ? '½' : '')), 30, 40);
        if (r.hp < 2.2 && r.hp > 0) {
          ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff6b81';
          ctx.fillText('最后一条命！', 74, 39);
        }
      } else {
        const hs = 17;
        for (let i = 0; i < mh; i++) {
          const frac = U.clamp(r.hp - i, 0, 1);
          if (frac >= 0.99) { ctx.fillStyle = '#ff5f6d'; ctx.fillText('♥', 12 + i * hs, 40); }
          else if (frac > 0) { ctx.fillStyle = 'rgba(255,95,109,0.45)'; ctx.fillText('♥', 12 + i * hs, 40); }
          else { ctx.fillStyle = '#3a4166'; ctx.fillText('♥', 12 + i * hs, 40); }
        }
        if (r.hp < 2.2 && r.hp > 0) {
          ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff6b81';
          ctx.fillText('最后一条命！', 12 + mh * hs + 4, 39);
        }
      }
    }
    const need = xpNeed(r.lv);
    ctx.fillStyle = '#10131f'; ctx.fillRect(10, 46, 150, 8);
    ctx.fillStyle = '#3498db'; ctx.fillRect(10, 46, 150 * U.clamp(r.xp / need, 0, 1), 8);
    ctx.fillStyle = '#8f9bd4'; ctx.fillText(`经验 ${r.xp}/${need}`, 166, 54);
    {   // 条件buff条：触发才显示（怒=血怒/骨=妖骨/疾=杀阵/护=无敌，带余量的画顶部进度）
      const buffs = this._buffList(r);
      let bx = 166;
      for (const b of buffs) {
        ctx.fillStyle = '#10131f'; ctx.fillRect(bx, 26, 18, 13);
        if (b.t != null) { ctx.fillStyle = b.c; ctx.fillRect(bx, 26, 18 * U.clamp(b.t, 0, 1), 2); }
        ctx.font = 'bold 10px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = b.c; ctx.fillText(b.k, bx + 9, 37);
        bx += 21;
      }
      if (buffs.length) ctx.textAlign = 'left';
    }

    // ---- 房间 ----
    ctx.save();
    if (this.shake > 0) ctx.translate(U.randInt(-1, 1) * this.shake, U.randInt(-1, 1) * this.shake);
    const ov = this.shake > 0 ? 8 : 0;                // 震屏露边兜底只震屏时铺：平时向多铺8px会盖掉HUD末行字底（杠杆行被切半的根因）
    ctx.beginPath(); ctx.rect(-ov, this.mapY - ov, W + ov * 2, this.MH + ov * 2); ctx.clip();
    ctx.fillStyle = '#23272a';
    ctx.fillRect(-ov, this.mapY - ov, W + ov * 2, this.MH + ov * 2);
    // 地牢背景：按层段取整套场景图 cover 裁绘，压暗一档保精灵可读；缺图回退棋盘格
    const band = CONFIG.ROGUE.bgBand(r.layer, r.diff);
    const bgImg = Assets.bgImgs[(CONFIG.ROGUE.BG_BAND_FILE && CONFIG.ROGUE.BG_BAND_FILE[band]) || ('bg_' + String(band).padStart(2, '0'))];
    if (bgImg) {
      const s = Math.max(W / bgImg.width, this.MH / bgImg.height);
      const dw = bgImg.width * s, dh = bgImg.height * s;
      ctx.drawImage(bgImg, (W - dw) / 2, this.mapY + (this.MH - dh) / 2, dw, dh);
      ctx.fillStyle = 'rgba(10,12,20,0.28)';
      ctx.fillRect(-8, this.mapY - 8, W + 16, this.MH + 16);
      const stgTint = this.waveMode && MobLook.tint(this.stage);          // 阶段色氛围罩：背景随关推进染色（淡，不抢精灵）
      if (stgTint) { ctx.fillStyle = MobLook._rgba(stgTint, 0.06); ctx.fillRect(-8, this.mapY - 8, W + 16, this.MH + 16); }
    } else {
      for (let row = 0; row < R.ROWS; row++)
        for (let c = 0; c < R.COLS; c++) {
          ctx.fillStyle = (row + c) % 2 ? '#2d3230' : '#333835';
          ctx.fillRect(c * R.TILE, row * R.TILE + this.mapY, R.TILE, R.TILE);
        }
    }
    // 门（清房后）：半明牌门牌——类型明、线索一行、险级星
    if (this.state === 'clear') {
      for (const d of this.doors) {
        const col = d.type === 'boss' ? '#ff6b81' : d.type === 'lair' ? '#ff7043'
                  : d.type === 'chest' ? '#ffd166' : d.type === 'event' ? '#c8a2ff' : '#ffe66d';
        ctx.fillStyle = '#0e1018';
        ctx.fillRect(d.x - 55, this.mapY, 110, 46);
        ctx.fillStyle = col;
        ctx.fillRect(d.x - 30, this.mapY + 2, 60, 22);
        ctx.fillStyle = '#1b1e2e';
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(d.label, d.x, this.mapY + 18);
        if (d.clue) {
          ctx.font = '9px "Microsoft YaHei", sans-serif';
          ctx.fillStyle = d.risk >= 3 ? '#ff9f6b' : '#e8d9a0';
          ctx.fillText(d.clue, d.x, this.mapY + 33);
        }
        if (d.risk) {
          ctx.font = '9px "Microsoft YaHei", sans-serif';
          ctx.fillStyle = '#ff6b81';
          ctx.fillText('★'.repeat(d.risk), d.x, this.mapY + 44);
        }
        ctx.beginPath(); ctx.arc(d.x, this.mapY + 54, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (const d of this.decor) Pixel.drawSprite(ctx, Pixel.sprites[d.s], d.x, d.y, 1.4);
    if (this.walkTo) {                                  // 落点标记：脉动小圈
      ctx.strokeStyle = 'rgba(232,234,244,0.55)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.walkTo.x, this.walkTo.y, 6 + Math.sin(performance.now() / 140) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    {                                                   // 长按蓄力：按压点金圈渐大（0.45s 满；慢漂移不打断提示）
      const pdn = Main._pd;
      const driftR = pdn && Main._pl ? Math.hypot(Main._pl.x - pdn.x, Main._pl.y - pdn.y) : 0;
      if (pdn && !Main._held && this.state === 'fight' && (!Main._swiped || driftR < 40)) {
        const ct = Math.min(1, (performance.now() - pdn.t) / 450);
        if (ct > 0.12) {
          ctx.strokeStyle = `rgba(255,230,109,${0.75 - ct * 0.45})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(pdn.x, pdn.y, 4 + ct * 11, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
    {   // 地表：燃灯符阵金圈 + 烧痕（先于妖物绘制，压在脚下）
      for (const zn of this.zones) {
        const q = zn.t / zn.dur;
        ctx.fillStyle = `rgba(255,120,60,${(0.10 * (1 - q)).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(zn.x, zn.y - 4, zn.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgba(255,159,107,${(0.18 + 0.4 * (1 - q)).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(zn.x, zn.y - 4, zn.r * (0.85 + Math.sin(performance.now() / 180) * 0.08), 0, Math.PI * 2); ctx.stroke();
      }
      for (const p of this.parts) {
        if (!p.scorch) continue;
        const q = p.t / p.dur;
        ctx.fillStyle = `rgba(48,30,20,${(0.5 * (1 - q)).toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgba(255,120,50,${(0.4 * (1 - q)).toFixed(3)})`;
        ctx.lineWidth = 1; ctx.stroke();
      }
    }
    // 妖物
    for (const m of this.mobs) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(m.x, m.y - 2, 11 * m.scale / 1.5, 4, 0, 0, Math.PI * 2); ctx.fill();
      const stg = this.waveMode && m.variant !== 'boss' ? this.stage : 1;   // 波次外观层：按关染色/光效（妖王有自己的排场）
      const raw = m.variant === 'boss'
        ? (Pixel.sprites[m.bossSlot] || Pixel.sprites.elite)
        : (Pixel.sprites[m.skin] || Pixel.sprites['mob_' + m.variant] || Pixel.sprites.mob_green);   // 新变体兜底绿妖
      const spr = MobLook.sprite(raw, stg);
      // 呼吸压扁：妖物有活着的感觉（各相位不同步）；朝向玩家翻转
      const squash = 1 + Math.sin(performance.now() / 170 + m.x * 0.07) * 0.045;
      if (stg > 1) MobLook.aura(ctx, m.x, m.y, m.scale, stg);
      Pixel.drawSprite(ctx, spr, m.x, m.y, m.scale, m.flash, squash, this.px < m.x);
      // 血条贴在精灵头顶上方（按实际精灵高度偏移）；满血小怪不画，减少画面噪音
      const barY = m.y - spr.height * m.scale - 7;
      const w = 28 * (m.scale / 1.5);
      if (m.hp < m.maxHp || m.boss || m.miniboss) {
        ctx.fillStyle = '#10131f'; ctx.fillRect(m.x - w / 2, barY, w, 5);
        ctx.fillStyle = m.boss || m.miniboss ? '#ff9f6b' : '#ff6b81';
        ctx.fillRect(m.x - w / 2, barY, w * U.clamp(m.hp / m.maxHp, 0, 1), 5);
      }
      if (m.affix) {
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe66d'; ctx.fillText('精英·' + m.affix, m.x, barY - 5);
      }
      if (m.alertT > 0) {                                 // 仇恨标记：发现玩家
        ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ff6b81';
        ctx.fillText('!', m.x, barY - 18 - Math.sin(performance.now() / 60) * 2);
      }
      if (m.chill) {                                      // 玄冰减速标记：旋转蓝菱
        ctx.save();
        ctx.translate(m.x, barY - 12);
        ctx.rotate(performance.now() / 280);
        ctx.fillStyle = 'rgba(106,180,240,0.9)';
        ctx.fillRect(-4, -4, 8, 8);
        ctx.restore();
      }
      if (m === this.target && m.hp > 0) {                // 锁定标记：红色倒三角
        const ty2 = barY - 14 - Math.sin(performance.now() / 120) * 2;
        ctx.fillStyle = '#ff6b81';
        ctx.beginPath();
        ctx.moveTo(m.x, ty2 + 7); ctx.lineTo(m.x - 5, ty2); ctx.lineTo(m.x + 5, ty2);
        ctx.closePath(); ctx.fill();
      }
      {   // ---- 读招预警层（前摇/套路/妖盾/狂暴） ----
        const tw = performance.now();
        if (m.windup != null && m.windup > 0) {           // 近战抬手：红弧脉冲
          ctx.fillStyle = `rgba(255,80,80,${(0.22 + 0.28 * Math.abs(Math.sin(tw / 45))).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(m.x, m.y - 8, 16 * m.scale / 1.5 + 3, 0, Math.PI * 2); ctx.fill();
        }
        if (m.boss && m.pat && m.pat.type === 'ring') {   // 弹幕环：扩散红圈
          const p = 1 - m.pat.t / CONFIG.ROGUE.BOSS.windupRing;
          ctx.strokeStyle = `rgba(255,107,129,${(0.3 + 0.5 * p).toFixed(3)})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(m.x, m.y - 10, 26 + p * 95, 0, Math.PI * 2); ctx.stroke();
        } else if (m.boss && m.pat && m.pat.type === 'charge') {   // 冲锋：红色警示带
          ctx.save(); ctx.globalAlpha = 0.4 + 0.3 * Math.abs(Math.sin(tw / 40));
          ctx.strokeStyle = '#ff6b81'; ctx.lineWidth = 12; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(m.x, m.y - 10);
          ctx.lineTo(m.x + m.pat.ax * 200, m.y - 10 + m.pat.ay * 200); ctx.stroke();
          ctx.restore();
        } else if (m.boss && m.pat && m.pat.type === 'summon') {   // 召唤阵：紫圈呼吸
          ctx.strokeStyle = 'rgba(142,68,173,0.85)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(m.x, m.y - 10, 42 + Math.sin(tw / 90) * 6, 0, Math.PI * 2); ctx.stroke();
        }
        if (m.boss && m.bossPhase === 2) {                // 狂暴：周身红环
          ctx.strokeStyle = `rgba(255,107,129,${(0.28 + 0.12 * Math.sin(tw / 160)).toFixed(3)})`; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(m.x, m.y - 12, 30 * m.scale / 1.5 + 4, 0, Math.PI * 2); ctx.stroke();
        }
        if (m.bombFuse != null && m.bombFuse > 0) {       // 自爆引信：红闪 + 地上虚化爆圈（74=真实炸伤半径，边缘渐隐不给像素线）
          const pulse = Math.abs(Math.sin(tw / 55));
          const g2 = ctx.createRadialGradient(m.x, m.y, 12, m.x, m.y, 74);
          g2.addColorStop(0, `rgba(255,90,60,${(0.20 + 0.12 * pulse).toFixed(3)})`);
          g2.addColorStop(0.7, `rgba(255,90,60,${(0.08 + 0.06 * pulse).toFixed(3)})`);
          g2.addColorStop(1, 'rgba(255,90,60,0)');
          ctx.fillStyle = g2;
          ctx.beginPath(); ctx.arc(m.x, m.y, 74, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = `rgba(255,90,60,${(0.3 + 0.3 * pulse).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(m.x, m.y - 10, 22 * m.scale, 0, Math.PI * 2); ctx.fill();
        }
        if (m.sumW != null && m.sumW > 0) {               // 唤妖读条：紫圈
          ctx.strokeStyle = 'rgba(142,68,173,0.85)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(m.x, m.y - 10, 26 + Math.sin(tw / 90) * 4, 0, Math.PI * 2); ctx.stroke();
        }
        if (m.shieldT > 0) {                              // 妖盾：白环
          ctx.strokeStyle = 'rgba(230,240,255,0.75)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(m.x, m.y - 12, 18 * m.scale / 1.5 + 3, 0, Math.PI * 2); ctx.stroke();
        }
        if (m.ranged && m.aggroed && m.shootT < 0.35) {   // 远程吐息前摇：橙晕
          ctx.fillStyle = `rgba(255,170,90,${(0.28 + 0.25 * Math.abs(Math.sin(tw / 50))).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(m.x, m.y - 10, 14 * m.scale / 1.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      if (m.boss && m.bossName) {
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ff6b81'; ctx.fillText(`妖王 · ${m.bossName}`, m.x, barY - 5);
      }
      if (m.miniboss) {
        ctx.font = 'bold 11px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ff9f6b'; ctx.fillText('守关妖', m.x, barY - 5);
      }
    }
    // 鬼仆（鬼仙系随行：幽青环+血条）
    for (const n of this.minions) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(n.x, n.y - 2, 10 * n.scale, 3.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(155,232,216,0.45)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(n.x, n.y - 10, 14 * n.scale, 0, Math.PI * 2); ctx.stroke();
      const spr = Pixel.sprites[n.spr] || Pixel.sprites.mob_green;
      Pixel.drawSprite(ctx, spr, n.x, n.y, n.scale, n.flash, 1, this.px < n.x);
      if (n.hp < n.maxHp) {
        ctx.fillStyle = '#10131f'; ctx.fillRect(n.x - 13, n.y - spr.height * n.scale - 6, 26, 4);
        ctx.fillStyle = '#9be8d8'; ctx.fillRect(n.x - 13, n.y - spr.height * n.scale - 6, 26 * U.clamp(n.hp / n.maxHp, 0, 1), 4);
      }
    }
    // 弹丸
    ctx.fillStyle = '#c8a2ff';
    for (const b of this.bullets) { ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI * 2); ctx.fill(); }
    // 玩家
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(this.px, this.py - 2, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
    // 行走弹跳 + 攻击前冲 + 朝向翻转（静态占位图也有活气）
    const tNow = performance.now();
    const hop = this.moving ? -Math.abs(Math.sin(tNow / 90)) * 3.2 : 0;
    const sq = this.moving ? 1 + Math.sin(tNow / 90) * 0.055 : 1 + Math.sin(tNow / 150) * 0.03;
    const lgk = this.lungeT > 0 ? this.lungeT / 0.16 : 0;
    const px0 = this.px + this.lungeVX * lgk, py0 = this.py + this.lungeVY * lgk + hop;
    const accent = r.branch1 === 'gui' ? '#9be8d8'
      : { swordsman: '#4fc3dd', taoist: '#ffd166', monk: '#ffab5e' }[r.cls] || '#4fd6ff';
    Pixel.drawSprite(ctx, Pixel.sprites[r.cls], px0, py0, 1.3, this.playerFlash, sq, this.face < 0);
    {   // 词缀CC状态标识：石化=灰锁+脚下石纹 / 减速=蓝滴（写在头顶，看得见才躲得掉）
      if (this.holdT > 0) {
        ctx.fillStyle = 'rgba(201,178,145,0.25)';
        ctx.beginPath(); ctx.ellipse(px0, py0 - 2, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#c9b291'; ctx.fillText('石化', px0, py0 - 46);
      } else if (this.slowT > 0) {
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#7fd0e8'; ctx.fillText('减速', px0, py0 - 46);
      }
    }
    // 挥砍动作：剑客=旋转刀身+残影+扇形刀光；和尚=金刚掌风（0.22s 一整击）
    if (this.swingT > 0) {
      const p = 1 - this.swingT / 0.22;
      const sweep = U.lerp(this.swingA0, this.swingA1, Math.min(1, p * 1.4));
      const fade = 1 - p;
      ctx.save();
      ctx.translate(px0, py0 - 14);
      ctx.lineCap = 'round';
      if (r.cls === 'monk') {
        // 金刚掌：金色掌风扇 + 双冲击环（职业专属形态，无刀身）
        ctx.globalAlpha = 0.42 * fade;
        ctx.fillStyle = '#ffe66d';
        ctx.beginPath();
        ctx.arc(0, 0, 40, this.swingA0, sweep, false);
        ctx.arc(0, 0, 10, sweep, this.swingA0, true);
        ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 0.85 * fade;
        ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 44 * p + 6, sweep - 0.35, sweep + 0.35); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, 44 * p + 14, sweep - 0.25, sweep + 0.25); ctx.stroke();
        ctx.restore();
      } else {
        // 扇形刀光（新月填充，随刀扫开；特效×2：更亮更大）
        ctx.globalAlpha = 0.45 * fade;
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(0, 0, 44, this.swingA0, sweep, false);
        ctx.arc(0, 0, 10, sweep, this.swingA0, true);
        ctx.closePath(); ctx.fill();
        // 残影刀身 6 道（特效×2）
        for (let i = 6; i >= 1; i--) {
          ctx.globalAlpha = 0.20 * fade;
          this._drawBlade(ctx, sweep - i * 0.16, accent);
        }
        // 当前刀身（白刃 + 深色描边）
        ctx.globalAlpha = Math.min(1, fade * 1.6);
        this._drawBlade(ctx, sweep, '#f4f8ff');
        ctx.restore();
      }
    }
    if (r.shield > 0) {                                 // 金钟罩：蓝环护体
      ctx.strokeStyle = 'rgba(106,180,240,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px0, py0 - 12, 24 + Math.sin(performance.now() / 200) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 头顶标记：一眼认出自己的角色（按职业配色，上下浮动）
    const bob = Math.sin(performance.now() / 180) * 2.5;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(this.px, this.py - 60 + bob);
    ctx.lineTo(this.px - 5, this.py - 68 + bob);
    ctx.lineTo(this.px + 5, this.py - 68 + bob);
    ctx.closePath(); ctx.fill();
    // 粒子 / 光环 / 剑痕特效
    for (const p of this.parts) {
      if (p.scorch) continue;                           // 烧痕已在地表层画过
      const q = p.t / p.dur;
      ctx.globalAlpha = 1 - q;
      if (p.ring) {
        ctx.strokeStyle = p.color; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, U.lerp(p.r0, p.r1, q), 0, Math.PI * 2); ctx.stroke();
        if (p.color2) {
          ctx.strokeStyle = p.color2; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(p.x, p.y, U.lerp(p.r0, p.r1, q) * 0.7, 0, Math.PI * 2); ctx.stroke();
        }
      } else if (p.line) {
        ctx.strokeStyle = p.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke();
      } else if (p.slip) {                              // 符纸：金光黄符+朱砂纹+尾焰+拖尾残影
        // 金色尾焰：沿航迹拖一条白热→橙红渐隐的彗尾
        for (let i = 12; i >= 1; i--) {
          const q2 = Math.max(0, q - i * 0.11);
          const tx2 = U.lerp(p.x, p.tx, q2), ty2 = U.lerp(p.y, p.ty, q2) - Math.sin(q2 * Math.PI) * (p.arc || 8);
          ctx.fillStyle = i <= 2 ? 'rgba(255,210,130,0.6)' : i <= 4 ? 'rgba(255,160,70,0.45)' : 'rgba(255,110,45,0.32)';
          ctx.beginPath();
          ctx.arc(tx2, ty2, Math.max(1, 6.5 - i * 0.9), 0, Math.PI * 2);
          ctx.fill();
        }
        // 拖尾残影 2 道（沿航迹后退，色随流派）
        const T = SkillFx.TINT[p.color] || SkillFx.TINT.gold;
        for (let i = 2; i >= 1; i--) {
          const q2 = Math.max(0, q - i * 0.16);
          const gx = U.lerp(p.x, p.tx, q2), gy = U.lerp(p.y, p.ty, q2) - Math.sin(q2 * Math.PI) * (p.arc || 8);
          ctx.save();
          ctx.translate(gx, gy);
          ctx.rotate(Math.atan2(p.ty - p.y, p.tx - p.x) + q2 * 7);
          ctx.globalAlpha *= 0.3 / i;
          ctx.fillStyle = T.trail;
          ctx.fillRect(-7, -3.5, 14, 7);
          ctx.restore();
        }
        // 本体：光晕 + 纸身 + 朱砂竖纹 + 符点（飞行带飘摆；纸身/描边/光晕随流派换色，朱砂纹保留符味）
        const sx = U.lerp(p.x, p.tx, q), sy = U.lerp(p.y, p.ty, q) - Math.sin(q * Math.PI) * (p.arc || 8);
        const ang = Math.atan2(p.ty - p.y, p.tx - p.x) + q * 7 + Math.sin(q * 22) * 0.3;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang);
        ctx.shadowColor = T.glow; ctx.shadowBlur = 8;
        ctx.fillStyle = T.slip; ctx.fillRect(-8, -4.5, 16, 9);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = T.stroke; ctx.lineWidth = 1; ctx.strokeRect(-8, -4.5, 16, 9);
        ctx.fillStyle = '#e0453a';
        ctx.fillRect(-1.5, -4.5, 3, 9);                // 朱砂竖纹
        ctx.fillRect(-5, -2, 2, 2); ctx.fillRect(4, 1, 2, 2);   // 符点
        ctx.restore();
      } else if (p.fire) {                              // 火圈：收拢火焰+亮核
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, U.lerp(p.r, p.r * 0.5, q), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,230,120,0.75)';
        ctx.beginPath(); ctx.arc(p.x, p.y, U.lerp(p.r * 0.45, p.r * 0.15, q), 0, Math.PI * 2); ctx.fill();
      } else if (p.spriteFx) {                          // 素材槽：fx_<id> 专属贴图（换素材流水线入口，缩放淡出）
        const s = 48 * (1 + q * 0.5);
        ctx.globalAlpha = (1 - q) * 0.95;
        Pixel.drawSprite(ctx, p.spr, p.x, p.y, s / Math.max(p.spr.width || 32, 1), 0);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = p.color;
        const s = p.size * (1 - q * 0.5);
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
    // 飘字
    for (const f of this.floats) f.draw(ctx);
    ctx.restore();

    // 受伤红晕（不随震屏）
    if (this.bossIntro > 0) {                           // 妖王出场：黑幕压暗+名帖（先声夺人）
      const q = U.clamp(this.bossIntro / 1.1, 0, 1);
      ctx.fillStyle = `rgba(5,6,12,${(0.72 * q).toFixed(3)})`;
      ctx.fillRect(0, 0, W, CONFIG.LOGICAL_H);
      const boss0 = this.mobs.find(x => x.boss);
      if (boss0) {
        ctx.textAlign = 'center';
        ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = `rgba(255,150,120,${(0.4 + 0.6 * (1 - q)).toFixed(3)})`;
        ctx.fillText('—— 妖 王 出 阵 ——', W / 2, 296);
        ctx.font = 'bold 27px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = `rgba(255,236,240,${(0.45 + 0.55 * (1 - q)).toFixed(3)})`;
        ctx.fillText(boss0.bossName || '无名妖王', W / 2, 330);
        ctx.font = '11px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = 'rgba(200,162,255,0.8)';
        ctx.fillText(boss0.bossPhase === 2 ? '狂暴阶段 · 小心弹幕' : '击倒它，层尽于此', W / 2, 352);
      }
      ctx.textAlign = 'left';
    }
    if (this.hurtFx > 0) {
      ctx.fillStyle = `rgba(255,60,80,${(0.22 * this.hurtFx).toFixed(3)})`;
      ctx.fillRect(0, this.mapY, W, this.MH);
    }
    {   // 濒死红晕：血线三成以下持续脉动（过程感——危险是看得见的，不是突然力尽身陨）
      const rD = Rogue.run, mhD = Talents.maxHp(rD);
      if (this.state === 'fight' && rD.hp > 0 && rD.hp / mhD < 0.3) {
        const k = 1 - rD.hp / mhD / 0.3;              // 越接近死越浓
        const a = (0.10 + 0.09 * Math.sin(performance.now() / 220)) * (0.5 + k);
        ctx.fillStyle = `rgba(255,50,70,${a.toFixed(3)})`;
        ctx.fillRect(0, this.mapY, W, this.MH);
      }
    }

    // 横幅
    if (this.banner) {
      ctx.font = 'bold 20px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(255,107,129,${U.clamp(this.banner.t, 0, 1)})`;
      ctx.fillText(this.banner.text, W / 2, 300);
      ctx.textAlign = 'left';
    }

    // 模式提示行：画在地图层之后（画早了会被地图底衬/贴图盖掉，震屏时也不例外）
    if (r.mode === 'lever') {
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#ff6b81';
      ctx.fillText(`杠杆局 · 收益结算×${Rogue.leverMult(r)}${r.contract ? ' · 已签「' + CONFIG.ROGUE.CONTRACTS[r.contract].name + '」' : ''}`, W - 10, 92);
      ctx.textAlign = 'left';
    }

    // ---- 底栏 ----
    ctx.fillStyle = '#12141f'; ctx.fillRect(0, this.mapY + this.MH, W, CONFIG.LOGICAL_H - this.mapY - this.MH);
    UI.button(ctx, 10, 586, 86, 40, this.idle ? '挂机：开' : '挂机：关', { id: 'idleBtn', color: this.idle ? '#1f6f43' : '#3a3f5c', size: 12 });
    UI.button(ctx, 104, 586, 86, 40, '行囊', { id: 'bagBtn', size: 12 });
    {   // 灭杀技钮：奇石集满点亮（金色脉动），终关妖王不吃这套
      const rw = Rogue.run, ready = this.state === 'fight' && !this.bossWave &&
        (rw.stoneHave || 0) >= (rw.stoneNeed || 999);
      const pulse = ready && Math.floor(performance.now() / 260) % 2 === 0;
      UI.button(ctx, 198, 586, 86, 40, ready ? '灭杀！' : '灭杀', { id: 'ultBtn', enabled: ready, color: ready ? '#8a6a1f' : '#3a3f5c', size: 12, border: pulse ? '#ffe66d' : undefined });
    }
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#6f7590';
    ctx.fillText(this.state === 'clear' ? '点卡进下一关'
      : this.cfg.layer <= 2 ? (this.idle ? `挂机保命走位 · 伤害×${CONFIG.ROGUE.IDLE_DMG_MULT}`
                                          : '拖动走位 · 快滑翻滚 · 攻击全自动')
      : this.idle ? `挂机保命走位：伤害×${CONFIG.ROGUE.IDLE_DMG_MULT} · 快滑翻滚即接管`
      : '拖动走位 · 快滑翻滚（有无敌帧） · 攻击全自动', W / 2, 636);
    ctx.textAlign = 'left';
    if (inDebt) {                                     // 透支整句：右下角常驻小牌（功德栏只挂红短标「透支」，黑带高度塞不下整句）
      ctx.fillStyle = 'rgba(18,20,31,0.85)'; ctx.fillRect(210, 594, 142, 20);
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#ff6b81';
      ctx.fillText('身体透支着，回春丹也没用', 346, 607);
      ctx.textAlign = 'left';
    }

    // ---- 天降奇石 ----
    if (this.stone) {
      const st = this.stone, ST = CONFIG.ROGUE.STONE;
      if (st.phase === 'warn') {                      // 落点预告：金圈从大往小收拢（好事的预警也用同一套视觉语言）
        const p = Math.max(0, 1 - st.t / ST.warnT);
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.arc(st.x, st.y, 12 + 26 * p, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      } else {
        const blink = st.t > ST.liveT - 2 && Math.floor(st.t * 6) % 2 === 0;   // 剩两秒闪烁提醒
        ctx.globalAlpha = blink ? 0.35 : 1;
        const glow = ctx.createRadialGradient(st.x, st.y, 2, st.x, st.y, 26);
        glow.addColorStop(0, 'rgba(255,209,102,0.5)'); glow.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(st.x, st.y, 26, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd166';                    // 金字塔形奇石
        ctx.beginPath(); ctx.moveTo(st.x, st.y - 14); ctx.lineTo(st.x + 11, st.y); ctx.lineTo(st.x, st.y + 12); ctx.lineTo(st.x - 11, st.y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff2c8';
        ctx.beginPath(); ctx.moveTo(st.x, st.y - 7); ctx.lineTo(st.x + 5, st.y); ctx.lineTo(st.x, st.y + 6); ctx.lineTo(st.x - 5, st.y); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    // ---- v9 关卡机制绘制：预警圈/毒沼/冲撞瞄线 ----
    for (const h of this.hazards) {
      if (h.t < h.tele) {                               // 预警：虚化光斑往里收（边缘渐隐不给像素线，用户令：别让人贴线卡距离）
        const p = h.t / h.tele;
        if (h.kind === 'meteor') {
          const R2 = h.r + 10;                          // 真实伤害半径（圈内+10都算中），虚化圈直接画准它
          const rr = R2 * (1.3 - 0.3 * p);
          const g = ctx.createRadialGradient(h.x, h.y, rr * 0.15, h.x, h.y, rr);
          g.addColorStop(0, 'rgba(255,107,129,0.20)');
          g.addColorStop(0.6, 'rgba(255,107,129,0.10)');
          g.addColorStop(1, 'rgba(255,107,129,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(h.x, h.y, rr, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,107,129,0.28)'; ctx.lineWidth = 6;   // 极淡粗描当呼吸边，无硬虚线
          ctx.beginPath(); ctx.arc(h.x, h.y, rr, 0, Math.PI * 2); ctx.stroke();
        } else {
          ctx.strokeStyle = '#7de89a';
          ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
          ctx.beginPath(); ctx.arc(h.x, h.y, h.r * (1.6 - 0.6 * p), 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(125,232,154,0.10)';
          ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill();
        }
        if (h.kind === 'meteor' && h.t >= h.tele - 0.35) {   // 末0.35秒：陨石本体从画面上方砸下来（用户令补落石）
          const fp = (h.t - (h.tele - 0.35)) / 0.35;
          const top = this.mapY - 40;
          const ry = top + (h.y - top) * fp * fp;              // 平方=加速下坠
          ctx.strokeStyle = 'rgba(255,159,107,0.55)'; ctx.lineWidth = 3;   // 火尾
          ctx.beginPath(); ctx.moveTo(h.x, ry - 54 * (1 - fp) - 12); ctx.lineTo(h.x, ry - 8); ctx.stroke();
          ctx.fillStyle = '#4a3226';                                     // 陨石本体
          ctx.beginPath(); ctx.arc(h.x, ry, 9, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ff9f6b';                                     // 火头
          ctx.beginPath(); ctx.arc(h.x, ry + 3, 5, 0, Math.PI * 2); ctx.fill();
        }
      } else if (h.kind === 'poison' && h.live > 0) {
        ctx.fillStyle = 'rgba(125,232,154,0.16)';
        ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#7de89a'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.stroke();
      }
    }
    for (const m of this.mobs) {
      if (m._chPh === 'aim') {                          // 冲撞妖瞄线：它在告诉你它要冲哪
        const dx = this.px - m.x, dy = this.py - m.y, l = Math.hypot(dx, dy) || 1;
        ctx.strokeStyle = 'rgba(255,107,129,0.7)'; ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x + dx / l * 200, m.y + dy / l * 200); ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // ---- 关间卡（v9）：清场后的三选门牌 ----
    if (this.state === 'clear' && this.cards) {
      ctx.fillStyle = 'rgba(8,10,18,0.55)'; ctx.fillRect(0, 0, W, CONFIG.LOGICAL_H);
      ctx.textAlign = 'center';
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      ctx.fillText('下 一 关 · 押 多 大', W / 2, 212);
      const n = this.cards.length, cw = 100, gap = 12;
      const x0 = (W - (n * cw + (n - 1) * gap)) / 2, y0 = 240, chh = 170;
      this._cardRects = this.cards.map((d, i) => ({ x: x0 + i * (cw + gap), y: y0, w: cw, h: chh }));
      const colMap = { combat: '#3fa7c4', event: '#c8a2ff', chest: '#ffd166', lair: '#ff6b81', boss: '#ff9f6b' };
      this.cards.forEach((d, i) => {
        const cx = x0 + i * (cw + gap);
        const ac = colMap[d.type] || '#7de89a';
        UI.button(ctx, cx, y0, cw, chh, ' ', { id: 'card' + i, invisible: true });
        UI.panel(ctx, cx, y0, cw, chh, { border: ac + 'aa', corner: ac, color1: '#181c32' });
        ctx.fillStyle = ac; ctx.fillRect(cx + 8, y0 + 4, cw - 16, 3);
        ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = ac;
        ctx.fillText(d.label, cx + cw / 2, y0 + 44);
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
        let line = '', ln = 0;
        for (const c of (d.clue || '')) { line += c; if (line.length >= 9) { ctx.fillText(line, cx + cw / 2, y0 + 76 + ln * 16); line = ''; ln++; } }
        if (line) ctx.fillText(line, cx + cw / 2, y0 + 76 + ln * 16);
        ctx.fillStyle = '#ff6b81';
        ctx.fillText('★'.repeat(d.risk || 1), cx + cw / 2, y0 + chh - 16);
        if (d.type === 'lair' && this.idle) {
          ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
          ctx.fillText('等你自己签', cx + cw / 2, y0 + chh - 34);
        }
      });
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText(this.idle ? '挂机代选中 · 押命卡永远等你亲手点' : '点卡进下一关 · 快滑翻滚 · 拖动走位', W / 2, 452);
      ctx.textAlign = 'left';
    }

    if (this.modal) this._drawModal(ctx);

    // ---- 灭杀技立绘切屏（画在弹窗之上：清屏的击杀经验常当场升级弹心法，爽感画面不许被挡；正式横图 Assets.ultImgs 优先，像素立绘占位兜底——素材槽同机制） ----
    if (this._wipeCutT > 0) {
      const art = this._wipeArt(Rogue.run.cls);
      const q = this._wipeCutT / 1.2;
      ctx.save();
      ctx.globalAlpha = Math.min((1.2 - this._wipeCutT) * 5, 1, Math.max(0, q) * 2.5);   // 快进慢出
      const bh = 192, by = 200;
      ctx.fillStyle = '#0b0d16'; ctx.fillRect(0, by, CONFIG.LOGICAL_W, bh);
      if (art) ctx.drawImage(art, 0, by, CONFIG.LOGICAL_W, bh);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166'; ctx.font = 'bold 30px "Noto Serif SC","KaiTi","Microsoft YaHei",serif';
      ctx.fillText('天 降 奇 石', 262, by + 70);
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff2c8';
      ctx.fillText('灭 · 全 屏 尽 散', 262, by + 104);
      ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 2; ctx.strokeRect(3, by + 3, CONFIG.LOGICAL_W - 6, bh - 6);
      ctx.restore();
      ctx.textAlign = 'left';
    }
  }

  _drawModal(ctx) {
    const W = CONFIG.LOGICAL_W, M = this.modal;
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, CONFIG.LOGICAL_H);
    ctx.textAlign = 'center';
    if (M.kind === 'tip') {                           // 教学定格弹窗：一条一条出，点「确定」才走
      const w = 280, h = 168, x = (W - w) / 2, y = 210;
      UI.panel(ctx, x, y, w, h, { border: '#4a4166', corner: '#c8a2ff', color1: '#181c32' });
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
      ctx.fillText('提示', W / 2, y + 34);
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      {   // 断行优先按「·」拆段（别把词拆断），超长段再硬切
        const segs = (M.texts[0] || '').split(' · ');
        const rows = [];
        let cur = '';
        for (let s of segs) {
          while (s.length > 13) { rows.push(s.slice(0, 13)); s = s.slice(13); }
          if (cur && (cur + ' · ' + s).length > 13) { rows.push(cur); cur = s; }
          else cur = cur ? cur + ' · ' + s : s;
        }
        if (cur) rows.push(cur);
        rows.slice(0, 4).forEach((rw, ln) => ctx.fillText(rw, W / 2, y + 64 + ln * 22));
      }
      UI.button(ctx, W / 2 - 60, y + h - 46, 120, 34, '确定', { id: 'tipOk', color: '#1f6f43', border: '#7fce9e' });
    } else if (M.kind === 'branch1' || M.kind === 'branch2') {
      const is1 = M.kind === 'branch1';
      const r0 = Rogue.run;
      const opts = is1
        ? ['fu', 'gui'].map(k => ({ id: k, ...CONFIG.BRANCH.B1[k] }))
        : CONFIG.BRANCH.SCHOOLS[r0.branch1];
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      ctx.fillText(is1 ? '一 转 · 择 路' : '二 转 · 择 流 派', W / 2, 120);
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      ctx.fillText(is1 ? '十层悟道，路定终身' : '三十层大成，流派定生死', W / 2, 140);
      const n = opts.length, cw = n === 2 ? 120 : 100, gap = 12;
      const x0 = (W - (n * cw + (n - 1) * gap)) / 2;
      opts.forEach((o, i) => {
        const x = x0 + i * (cw + gap), y = 175, h = 195;
        UI.button(ctx, x, y, cw, h, ' ', { id: (is1 ? 'b1_' : 'b2_') + o.id, color: '#2b3050' });
        ctx.fillStyle = o.color; ctx.fillRect(x + 4, y + 4, cw - 8, 3);       // 流派色条
        ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff';
        ctx.fillText(o.name, x + cw / 2, y + 38);
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
        const dtext = (is1 ? CONFIG.BRANCH.B1[o.id].desc[r0.cls] : o.desc) || '';
        const chars = dtext.split('');
        let line = '', ln = 0;
        for (const ch of chars) { line += ch; if (line.length >= 8) { ctx.fillText(line, x + cw / 2, y + 74 + ln * 18); line = ''; ln++; } }
        if (line) ctx.fillText(line, x + cw / 2, y + 74 + ln * 18);
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = o.color;
        ctx.fillText('轻触转职', x + cw / 2, y + h - 14);
      });
    } else if (M.kind === 'talent') {
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      ctx.fillText('悟得心法 · 择其一', W / 2, 120);
      if (this.idle) {
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText('挂机已暂停 · 心法需你亲手定夺', W / 2, 140);
      }
      M.picks.forEach((t0, i) => {
        const t = Talents.tview(t0, Rogue.run);         // 成长天赋：显示当前阶段名/阶/描述
        const x = 24 + i * 106, y = 170, w = 100, h = 170;
        const tcv = t.tier !== undefined ? Talents.tierColor(t.tier) : '#ffe66d';   // 七彩档流动光效
        UI.button(ctx, x, y, w, h, ' ', { id: 'talent' + i, color: '#2b3050' });
        ctx.fillStyle = tcv; ctx.fillRect(x + 4, y + 4, w - 8, 3);       // 品阶色条（白绿蓝紫金红）
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = tcv;
        if (t.tier !== undefined) ctx.fillText(Talents.TIERS[t.tier] + '阶' + (t0.growth ? ' ★' : ''), x + w / 2, y + 22);
        ctx.font = 'bold 20px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff';
        ctx.fillText(t.cls ? `${Talents.CLS_TAG[t.cls]}·${t.name}` : t.name, x + w / 2, y + 52);
        ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
        const vals = Talents.cardText(t0, Rogue.run);   // 卡面说实话：本层/终关实际值（如利刃第1层 +1.5%）
        const chars = t.desc.split('');
        let line = '', ln = 0;
        for (const ch of chars) { line += ch; if (line.length >= 7) { ctx.fillText(line, x + w / 2, y + 78 + ln * 16); line = ''; ln++; } }
        if (line) ctx.fillText(line, x + w / 2, y + 78 + ln * 16);
        if (t0.growth) {                                // 成长天赋：★ 徽标 + 红阶终值预告
          ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
          ctx.fillText(`★ 终形态 ${t0.gvals[4]}`, x + w / 2, y + 132);
        } else if (vals) {
          ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
          ctx.fillText(`本层 ${vals[0]}`, x + w / 2, y + 126);
          if (vals[1]) {
            ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
            ctx.fillText(`终关 ${vals[1]}`, x + w / 2, y + 144);
          }
        }
        if (i === 0) {                                   // 图例只画一次：两行数字到底是什么
          ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
          ctx.fillText(`本层=现在就生效 · 终关=第${CONFIG.diffOf(Rogue.run).layers}层的数值（随层成长）`, W / 2, 360);
        }
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
        ctx.fillText('轻触选取', x + w / 2, y + h - 12);
      });
    } else if (M.kind === 'event') {
      const w = 320, h = 300, x = (W - w) / 2, y = 160;
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#c8a2ff'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      ctx.fillText('奇遇 · ' + M.ev.title, W / 2, y + 36);
      const hintOff = this.idle ? 22 : 0;               // 提示占位：正文下移避让不重叠
      {                                                 // 情境标注：清房奇遇=刚清的这间房给的，不是下一扇门里的
        const tags = [];
        if (M.encounter) tags.push('此房已清 · 清房奇遇');
        if (this.idle) tags.push('挂机已暂停 · 奇遇由你亲自抉择');
        if (tags.length) {
          ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
          ctx.fillText(tags.join(' · '), W / 2, y + 58);
        }
      }
      // 正文（自动换行）
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
      const body = M.ev.text;
      let line = '', ln = 0;
      for (const ch of body) {
        line += ch;
        if (line.length >= 19) { ctx.fillText(line, W / 2, y + 62 + hintOff + ln * 17); line = ''; ln++; }
      }
      if (line) ctx.fillText(line, W / 2, y + 62 + hintOff + ln * 17);
      if (M.resultText) {
        // 结果
        ctx.font = '13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8e6cf';
        line = ''; ln = 0;
        for (const ch of M.resultText) {
          line += ch;
          if (line.length >= 21) { ctx.fillText(line, W / 2, y + 150 + ln * 20); line = ''; ln++; }
        }
        if (line) ctx.fillText(line, W / 2, y + 150 + ln * 20);
        UI.button(ctx, x + 80, y + h - 56, w - 160, 38, '继 续', { id: 'ev_ok', color: '#1f6f43' });
      } else {
        // 抉择按钮 + 逃生舱（奇遇可以不选直接走：弹窗永不困死人）
        M.ev.choices.forEach((c, i) => {
          UI.button(ctx, x + 30, y + 148 + i * 46, w - 60, 38, c.label, { id: 'ev_ch' + i, size: 13 });
        });
        UI.button(ctx, x + 90, y + 148 + M.ev.choices.length * 46 + 12, w - 180, 28, '掉头离开', { id: 'ev_leave', size: 11, color: '#2b3050' });
      }
      ctx.textAlign = 'left';
    } else if (M.kind === 'gift') {                   // 读狗开局馈赠：宝物特写台（金框大字，看得清才记得住）
      const w = 320, h = 260, x = (W - w) / 2, y = 150;
      UI.panel(ctx, x, y, w, h, { border: '#9a8a4a', corner: '#ffd166', color1: '#181c32' });
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
      ctx.fillText('开局馈赠', W / 2, y + 40);
      const it = M.item;
      if (it) {
        ctx.font = 'bold 20px "Microsoft YaHei", sans-serif'; ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#e6eaf4';
        ctx.fillText(`【${it.name}】`, W / 2, y + 84);
        ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
        Equip.affixText(it).split('，').forEach((line, i) => ctx.fillText(line, W / 2, y + 118 + i * 20));
      }
      UI.button(ctx, x + 100, y + h - 56, w - 200, 38, '收下', { id: 'gift_ok', color: '#1f6f43', border: '#7fce9e' });
      ctx.textAlign = 'left';
    } else if (M.kind === 'contract') {               // 读狗过第1关：庄家摊牌三份契（用户定三选一，签了不反悔）
      const w = 340, h = 356, x = (W - w) / 2, y = 128;
      UI.panel(ctx, x, y, w, h, { border: '#9a4a5a', corner: '#ff8a9a', color1: '#181c32' });
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
      ctx.fillText('庄家摊牌 · 桌上三份契', W / 2, y + 30);
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa0b5';
      ctx.fillText('签一份，这局不反悔', W / 2, y + 48);
      ['pawn', 'loan', 'leverage'].forEach((k, i) => {
        const C = CONFIG.ROGUE.CONTRACTS[k], by = y + 62 + i * 82;
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        ctx.fillText(`【${C.name}】`, W / 2, by + 14);
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
        C.desc.forEach((t, j) => ctx.fillText(t, W / 2, by + 32 + j * 16, w - 24));
        UI.button(ctx, x + 110, by + 52, w - 220, 24, '签这份', { id: 'ct_' + i, size: 12 });
      });
      UI.button(ctx, x + 90, y + h - 34, w - 180, 24, '都不签，空手上桌', { id: 'ct_none', size: 11, color: '#2b3050' });
      ctx.textAlign = 'left';
    } else if (M.kind === 'waveask') {
      const r = Rogue.run;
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
        ctx.fillText(`第 ${r.wave} 波清完`, W / 2, y + 40);
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd';
        ctx.fillText('带走一件＝这局就到头，宝物下局开局上身', W / 2, y + 62);
        const cw = 96, gap = 8, x0 = x + (w - (n * cw + (n - 1) * gap)) / 2, cy0 = y + 80;
        M.opts.forEach((it, i) => {                   // 货摆台面：一件一卡一「带走」（2026-11-25 赵姐盲测：三件货叠三条带走它=眼晕）
          const cx0 = x0 + i * (cw + gap);
          UI.panel(ctx, cx0, cy0, cw, cardH, { border: (Equip.TIER_COLOR[it.tier] || '#e6eaf4') + 'aa', corner: Equip.TIER_COLOR[it.tier] || '#e6eaf4', color1: '#1b2036' });
          ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#e6eaf4';
          ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
          ctx.fillText(it.name, cx0 + cw / 2, cy0 + 20);
          ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
          ctx.fillText(Equip.SLOTS[it.slot] || it.slot, cx0 + cw / 2, cy0 + 34);
          ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
          let ln = '', li = 0;
          for (const ch of Equip.affixText(it)) { ln += ch; if (ln.length >= 9 && li < 2) { ctx.fillText(ln, cx0 + cw / 2, cy0 + 50 + li * 13); ln = ''; li++; } }
          UI.button(ctx, cx0 + 8, cy0 + cardH - 34, cw - 16, 26, '带走', { id: 'cd_' + i, size: 11, color: '#7a4a2a', border: '#d9b45a' });
        });
        UI.button(ctx, x + 70, y + 80 + cardH + 14, w - 140, 38, '你甘心吗', { id: 'wa_go', color: '#3d6a54', border: '#7fce9e', size: 12 });
        ctx.textAlign = 'left';
        return;
      }
      if (r.mode === 'lever') {                       // 读狗局总台=押局（拍板§三之二：挑宝区变牌局+心上桌）；普通档走下面原版台面一字不动
        this._drawLeverTable(ctx, M, r);
        return;
      }
      // ---- 总台四区：挑宝（一件一卡一「带走」，2026-11-25 赵姐盲测后排版优化）/ 去留 / 闸口（仅波9/15/21/27）/ 押注（+香火重抽） ----
      const gate = M.gate;
      const canRedraw = !gate && !r.originRerolled && r.layer >= CONFIG.diffOf(r).redrawAt;
      const n = M.opts.length, w = 340, x = (W - w) / 2;
      const cardH = 112;
      const h = 62 + cardH + 10 + 58 + (gate ? 76 : 0) + 48 + (canRedraw ? 48 : 0) + 12;
      const y = Math.max(24, (CONFIG.LOGICAL_H - h) / 2 - 8);
      UI.panel(ctx, x, y, w, h, { border: gate && !M.gatePaid ? '#9a4a5a' : '#9a8a4a', corner: '#e8d9a0', color1: '#181c32' });
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
      ctx.fillText(`第 ${r.wave} 波清完了`, W / 2, y + 28);
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa8dd';
      ctx.fillText('带走一件＝这局到头（宝物下局开局上身）；继续深入不带走。', W / 2, y + 48);
      let cy = y + 58;
      const cw = 104, gap = 8, x0 = x + (w - (n * cw + (n - 1) * gap)) / 2;
      M.opts.forEach((it, i) => {                     // 挑宝区：一件一卡一「带走」，品阶色卡面
        const cx0 = x0 + i * (cw + gap);
        UI.panel(ctx, cx0, cy, cw, cardH, { border: (Equip.TIER_COLOR[it.tier] || '#e6eaf4') + 'aa', corner: Equip.TIER_COLOR[it.tier] || '#e6eaf4', color1: '#1b2036' });
        ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#e6eaf4';
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
        ctx.fillText(it.name, cx0 + cw / 2, cy + 20);
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
        ctx.fillText(Equip.SLOTS[it.slot] || it.slot, cx0 + cw / 2, cy + 34);
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
        let ln = '', li = 0;
        for (const ch of Equip.affixText(it)) { ln += ch; if (ln.length >= 10 && li < 2) { ctx.fillText(ln, cx0 + cw / 2, cy + 50 + li * 13); ln = ''; li++; } }
        if (ln && li < 2) ctx.fillText(ln, cx0 + cw / 2, cy + 50 + li * 13);
        UI.button(ctx, cx0 + 8, cy + cardH - 34, cw - 16, 26, '带走', { id: 'cd_' + i, size: 11, color: '#7a4a2a', border: '#d9b45a' });
      });
      cy += cardH + 10;
      UI.button(ctx, x + 12, cy + 4, 154, 34, '继续深入', { id: 'wa_go', enabled: !(gate && !M.gatePaid), color: '#1f6f43', border: '#7fce9e', size: 13 });
      UI.button(ctx, x + w - 166, cy + 4, 154, 34, '见好就收', { id: 'wa_cash', color: '#4a4480', size: 13 });
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      ctx.fillText('妖气 +1，之后每波奖励更多，也更危险。', x + 89, cy + 50, 160);
      ctx.fillText('这局功德能带走40%（最多 120）。', x + w - 89, cy + 50, 160);
      cy += 58;
      if (gate) {                                     // 闸口区：付不起可押命抵半，再不行只能收手
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff6b81';
        ctx.fillText('此山是我开', W / 2, cy + 12);
        const pledgeCost = Math.max(1, Math.round(Talents.maxHp(r) * CONFIG.ROGUE.PLEDGE_PCT));
        const canPledge = !M.gatePaid && r._pledgeLeft > 0 && r.hp > pledgeCost + 1 && r.merit >= Math.ceil(gate.toll / 2);
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9b291';
        ctx.fillText(`要打此路过，留下买路钱：${gate.toll} 功德。`, W / 2, cy + 26, w - 36);
        UI.button(ctx, x + 12, cy + 32, 154, 28, M.gatePaid ? '已交钱' : '交买路钱', { id: 'wa_pay', enabled: !M.gatePaid && r.merit >= gate.toll, color: '#1f6f43', size: 12 });
        UI.button(ctx, x + w - 166, cy + 32, 154, 28, '押命抵半', { id: 'wa_pledge', enabled: canPledge, color: '#6d4a2f', border: '#ff9f6b', size: 12 });
        ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText('砍掉15%寿命上限，买路钱减半。每局限两次。', W / 2, cy + 70, w - 36);
        cy += 76;
      }
      const betOn = r._waveBet === r.wave + 1;        // 押注区：扣1心，下一波的波间保底×2（终关波30不算兑现）
      UI.button(ctx, x + 90, cy + 2, w - 180, 28, betOn ? '已押下一波' : '押下一波', { id: 'wa_bet', enabled: r.hp > 1 && !betOn, size: 12, color: '#6d4a2f', border: '#ff9f6b' });
      ctx.font = '9px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      ctx.fillText(betOn ? '已押 · 下一波奖励×2' : '扣 1 条命，下一波奖励翻倍。', W / 2, cy + 40, w - 36);
      cy += 48;
      if (canRedraw) {                                // 香火重抽：关≥6（波16起）每局一次；闸波台禁用（不能拿重玩躲买路钱）；按钮带余额（赵姐盲测：香火全程不可见）
        const afford = Save.data.daily.amount >= CONFIG.ROGUE.XIANG_REROLL_COST;
        UI.button(ctx, x + 90, cy + 2, w - 180, 26, `香火重抽 · 余额${Math.floor(Save.data.daily.amount)}`, { id: 'wa_redraw', enabled: afford, size: 12, color: '#5a4326', border: '#d9b45a' });
        ctx.fillText('花100香火，重抽一次开局命格。', W / 2, cy + 38, w - 36);
      }
      ctx.textAlign = 'left';
    } else if (M.kind === 'chest') {
      const w = 300, h = M.equip ? 210 : 170, x = (W - w) / 2, y = 220;
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
      ctx.fillText(M.title || '开 箱', W / 2, y + 40);
      ctx.font = '13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
      ctx.fillText(`功德 +${M.merit} · 灵力 +${CONFIG.ROGUE.CHEST.shenli}`, W / 2, y + 72);
      if (M.equip) {
        ctx.fillStyle = Equip.TIER_COLOR[M.equip.tier];
        ctx.fillText(`并得装备【${M.equip.name}】`, W / 2, y + 118);
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
        ctx.fillText(Equip.affixText(M.equip), W / 2, y + 138);
      }
      UI.button(ctx, x + 80, y + h - 52, w - 160, 36, M.equip ? '去装备' : '收下', { id: 'ch_ok' });
    } else if (M.kind === 'equip') {
      const it = M.item, w = 320, h = 300, x = (W - w) / 2, y = 170;
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = Equip.TIER_COLOR[it.tier]; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      ctx.fillText('拾获装备 · ' + Equip.SLOTS[it.slot], W / 2, y + 34);
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = Equip.TIER_COLOR[it.tier];
      ctx.fillText(`【${it.name}】`, W / 2, y + 62);
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
      Equip.affixText(it).split('，').forEach((line, i) => ctx.fillText(line, W / 2, y + 92 + i * 20));
      const cur = (Rogue.run.equip || {})[it.slot];
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText(cur ? `当前：${cur.name}` : '当前：该槽位为空', W / 2, y + h - 76);
      UI.button(ctx, x + 26, y + h - 98, w - 52, 36, '装 备', { id: 'eq_put', color: '#1f6f43' });
      UI.button(ctx, x + 90, y + h - 46, w - 180, 30, '放弃', { id: 'eq_drop', size: 12 });
      ctx.textAlign = 'left';
    } else if (M.kind === 'elite') {
      const w = 320, h = 230, x = (W - w) / 2, y = 200;
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#c8a2ff'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.textAlign = 'center';
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
      ctx.fillText('缚 妖 阵', W / 2, y + 40);
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
      ctx.fillText(`高阶消消乐（${M.note}）`, W / 2, y + 72);
      ctx.fillStyle = M.teach ? '#ffd166' : '#a8e6cf';
      ctx.fillText(`参阵胜：功德+${M.winMerit} 灵力+${M.winShenli}${M.teach ? ' · 首胜赠装备' : ''}`, W / 2, y + 96);
      ctx.fillStyle = '#8f96b3';
      ctx.fillText(`参阵败：功德 -${M.loseMerit}（HP 回满可再战）`, W / 2, y + 116);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`绕阵：功德 +${M.merit}`, W / 2, y + 140);
      if (this.idle) {
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText('挂机托管 · 自动绕阵', W / 2, y + 162);
      }
      UI.button(ctx, x + 26, y + h - 52, 130, 36, '参 阵', { id: 'el_fight', color: '#1f6f43' });
      UI.button(ctx, x + 164, y + h - 52, 130, 36, '绕 阵', { id: 'el_go', color: '#4a4480' });
      ctx.textAlign = 'left';
    } else if (M.kind === 'layer') {
      const w = 320, h = 250, x = (W - w) / 2, y = 180;
      const r = Rogue.run;
      const gate = M.gate;
      const canRedraw = !gate && r.layer >= CONFIG.diffOf(r).redrawAt && !r.originRerolled;   // 闸口层不开放重玩（不能拿重玩躲买路钱）
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = gate ? '#ff6b81' : '#2ecc71'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.textAlign = 'center';
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = gate ? '#ff6b81' : '#2ecc71';
      ctx.fillText(gate ? `买路钱 ${gate.toll} · 庄家拦路` : `前往第 ${M.nextLayer} 层`, W / 2, y + 40);
      ctx.font = '13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
      ctx.fillText(M.msg, W / 2, y + 66);
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      if (gate) ctx.fillText(`功德 ${r.merit} · 押命额度剩 ${r._pledgeLeft} 次`, W / 2, y + 88);
      else ctx.fillText('HP 已回满 · 深入一层妖气+1，奖励倍率上浮', W / 2, y + 88);
      if (gate) {                                      // 庄家 lore：赌坊定律 + 头回过闸的吐槽
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a7a4a';
        if (!r._gateSeen) { ctx.fillText('我去，过层还要交钱？——不早说', W / 2, y + 106); r._gateSeen = true; }
        ctx.fillText('庄家定律之八：市场有时会奖励疯狂投机的人，', W / 2, y + 118);
        ctx.fillText('以鼓励他们在下一次押注时慷慨赴死', W / 2, y + 130);
      }
      if (M.bet) { ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff9f6b'; ctx.fillText('押层注命中 · 本层收获已×2', W / 2, y + (gate ? 148 : 108)); }
      const bw = 138, bh = 38, bx1 = x + 16, bx2 = x + w - 16 - bw;
      if (gate) {
        UI.button(ctx, bx1, y + h - 108, bw, bh, `缴钱过闸`, { id: 'ly_go', enabled: r.mode === 'lever' || r.merit >= gate.toll, color: '#1f6f43' });   // 读狗赊账：欠着照样亮
        UI.button(ctx, bx2, y + h - 108, bw, bh, `押命抵半`, { id: 'ly_pledge', enabled: r._pledgeLeft > 0, color: '#6d4a2f', border: '#ff9f6b' });
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText('梭哈是一种智慧', bx2 + bw / 2, y + h - 62);
        UI.button(ctx, bx1, y + h - 52, bw, bh, '见好就收', { id: 'ly_cash', color: '#4a4480' });
      } else {
        UI.button(ctx, bx1, y + h - 108, bw, bh, '深 入', { id: 'ly_go', color: '#1f6f43' });
        const betCost = CONFIG.ROGUE.LAYER_BET.base + CONFIG.ROGUE.LAYER_BET.per * M.nextLayer;
        UI.button(ctx, bx2, y + h - 108, bw, bh, `押层注 · ${betCost}命`, { id: 'ly_bet', enabled: r.hp > betCost + 2, size: 12, color: '#6d4a2f', border: '#ff9f6b' });
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText((r.yaoqi || 0) >= 5 ? '小玩怡情 · 上头灰飞烟灭' : '别人恐惧我贪婪', bx1 + bw / 2, y + h - 62);
        ctx.fillText('打工一辈子还在打工，梭哈一把住皇宫', bx2 + bw / 2, y + h - 62);
        UI.button(ctx, bx1, y + h - 52, bw, bh, '见好就收', { id: 'ly_cash', color: '#4a4480' });
        if (canRedraw) {
          const afford = Save.data.daily.amount >= CONFIG.ROGUE.XIANG_REROLL_COST;
          UI.button(ctx, bx2, y + h - 52, bw, bh, '重玩·香火100', { id: 'ly_redraw', enabled: afford, size: 11, color: '#5a4326', border: '#d9b45a' });
        }
      }
      ctx.textAlign = 'left';
    } else if (M.kind === 'redraw') {
      // 命格重玩：重抽三选一（香火已扣，挂机不代点，玩家必须亲手挑）
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
      ctx.fillText('命格重玩 · 三选其一', W / 2, 130);
      M.picks.forEach((o, i) => {
        const x = 24 + i * 106, y = 160, w = 100, h = 210;
        const tc = Origins.TIER_COLOR[o.tier];
        UI.button(ctx, x, y, w, h, ' ', { id: 'rd' + i, invisible: true });
        UI.panel(ctx, x, y, w, h, { border: tc + 'aa', corner: tc, color1: '#181c32' });
        ctx.fillStyle = tc; ctx.fillRect(x + 9, y + 4, w - 18, 3);
        ctx.textAlign = 'center';
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = tc;
        ctx.fillText(Origins.TIERS[o.tier], x + w / 2, y + 24);
        ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff';
        ctx.fillText(o.name, x + w / 2, y + 54);
        ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
        let line = '', ln = 0;
        const vd = Origins.view(o, Rogue.run).desc || '';   // 成长命格无 desc 字段（descs 分阶）——按当前阶段取文案，修绘制崩溃
        for (const ch of vd) {
          line += ch;
          if (line.length >= 7) { ctx.fillText(line, x + w / 2, y + 88 + ln * 18); line = ''; ln++; }
        }
        if (line) ctx.fillText(line, x + w / 2, y + 88 + ln * 18);
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
        ctx.fillText('轻触更替', x + w / 2, y + h - 12);
      });
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText('择一更替 · 本局不再重玩', W / 2, 560);
    } else if (M.kind === 'bag') {
      const w = 320, h = 500, x = (W - w) / 2, y = 78;
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#8f9bd4'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.textAlign = 'center';
      const rr = Rogue.run;
      // 心法
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
      ctx.fillText('· 已悟心法 ·', W / 2, y + 26);
      ctx.font = '12px "Microsoft YaHei", sans-serif';
      const entries = Object.entries(rr.talents).slice(0, 7);
      if (!entries.length) { ctx.fillStyle = '#6f7590'; ctx.fillText('尚未悟得任何心法', W / 2, y + 48); }
      entries.forEach(([id, n], i) => {
        const t = Talents.byId(+id);
        ctx.fillStyle = '#a8b3d8'; ctx.textAlign = 'left';
        ctx.fillText(`${t.name} ×${n}`, x + 26, y + 48 + i * 19);
        ctx.textAlign = 'center';
      });
      // 功法
      const gy = y + 48 + Math.max(entries.length, 1) * 19 + 14;
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
      ctx.fillText('· 所修功法 ·', W / 2, gy);
      ctx.font = '12px "Microsoft YaHei", sans-serif';
      if (!rr.gongfa.length) { ctx.fillStyle = '#6f7590'; ctx.fillText('尚未修习功法', W / 2, gy + 22); }
      rr.gongfa.slice(0, 4).forEach((id, i) => {
        ctx.fillStyle = '#d8c8ff'; ctx.textAlign = 'left';
        ctx.fillText(`【${Events.GONGFA[id].name}】`, x + 26, gy + 22 + i * 18);
        ctx.textAlign = 'center';
      });
      // 道具（行囊阔绰命格 4 格，可使用；计数走 bagCap，别再对不上账）
      const iy = gy + 22 + Math.max(rr.gongfa.length, 1) * 18 + 14;
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
      ctx.fillText(`· 行囊 ${rr.items.length}/${Events.bagCap(rr)} ·`, W / 2, iy);
      ctx.font = '12px "Microsoft YaHei", sans-serif';
      if (!rr.items.length) { ctx.fillStyle = '#6f7590'; ctx.fillText('空空如也', W / 2, iy + 24); }
      rr.items.forEach((id, i) => {
        const it = Events.ITEMS[id];
        const ry = iy + 20 + i * 44;
        ctx.fillStyle = '#ffe8b0'; ctx.textAlign = 'left';
        ctx.fillText(it.name, x + 26, ry + 14);
        ctx.fillStyle = '#8f9bd4';
        ctx.fillText(it.desc, x + 26, ry + 30);
        ctx.textAlign = 'center';
        if (id !== 'hufu') UI.button(ctx, x + w - 82, ry, 60, 32, '使用', { id: 'use' + i, size: 12, color: '#1f6f43' });
        else { ctx.fillStyle = '#6f7590'; ctx.fillText('自动触发', x + w - 52, ry + 20); ctx.textAlign = 'center'; }
      });
      UI.button(ctx, x + 90, y + h - 46, w - 180, 32, '合上', { id: 'bagClose' });
    }
    ctx.textAlign = 'left';
  }
}
