// ============================================================
// 单屏战斗房：妖物波次、门选择、事件/宝箱/三选一弹窗、挂机开关
// 改造自 v4 world.js（AI/挂机逻辑复用，地图改为单屏房间）
// ============================================================
// 新妖首见：每变种第一次照面弹窗讲一次机制（会话级：无存档模式刷新页面后会再教）
const DEBUT_NAMES = { bomb: '自爆妖', split: '分裂妖', shielder: '盾卫妖', summoner: '唤妖师', freezer: '冰霜妖', charger: '冲撞妖',
  stone: '石化妖', infect: '感染妖', hook: '勾魂妖', rot: '腐烂妖', curse: '诅咒妖' };   // 红名特殊怪名（2026-11-30 用户拍：十一家=六旧行为+五新怪；水鱼精是普通怪只是会远程，不上红名）
const STONE_TIP = '天降奇石 - 走近了自动拾取 - 集齐可使用技能击杀全屏妖怪一次';   // 奇石教学卡：读到「摸到头一颗奇石」为止，每局开头重教；摸到才记账不再弹（2026-12-07 用户拍「修复」教学缺口——教到学会为止）
const DEBUT_HINTS = {
  bomb: '贴身点火0.7秒就炸，别让它近身',
  split: '死了会裂成两只小的，挑空地杀',
  shielder: '隔一会儿给同伴上妖盾，先拆盾',
  summoner: '会念咒唤小妖，先杀念咒的',
  freezer: '咬一口就把你冻住，离远点打',
  charger: '冲之前先瞄你一眼，看到瞄线就躲开',
  stone: '咬中就把你石化，动不了半秒',
  infect: '会把别的怪同化成它的样子，先杀了它',
  hook: '它在场别站桩，站着不动会掉命',
  rot: '死了会烂成一滩，4秒内别踩',
  curse: '杀了它你会中一个随机诅咒，看着办',
};
// 诅咒妖的随机限时诅咒（8秒，走装备妖咒同名词缀通道；2026-11-30 用户批）
const HEX_POOL = [
  { key: 'yaoRecv',     val: 1,  txt: '重伤 - 护盾禁用' },
  { key: 'yaoMaxHpCut', val: 15, txt: '虚弱 - 寿命上限-15%' },
  { key: 'yaoSpeed',    val: 30, txt: '迟缓 - 移速-30%' },
  { key: 'yaoCd',       val: 30, txt: '硬直 - 技能冷却+30%' },
  { key: 'yaoGain',     val: 30, txt: '厄运 - 功德获取-30%' },
  { key: 'yaoShenli',   val: 2,  txt: '贪婪 - 每杀灵力-2' },
];

class RoomScene {
  constructor(cfg) {
    this.cfg = cfg;
    const R = CONFIG.ROOM;
    this.mapX = 0;
    this.mapY = (Rogue.run && Rogue.run.mode === 'lever') ? 96 : 80;   // 顶栏高度：2026-12-02 用户拍「压矮」96→80（已讨伐与奇石并作一行）；DU狗杠杆局右边多一行杠杆提示，照旧 96
    this.topPad = 78;                                  // 主角脚底离地图上沿的最小距离：立绘 75 高、脚底为锚点，78 = 站到最上沿整个人还在地图里（原 16，约八成立绘钻进顶栏底下，2026-12-02 赵姐盲测）。普攻射程 110 > 78，上沿窄带里的妖怪照打得到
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
    this.modal = null;                                // {kind, ...}
    this._debutQueue = [];                            // 新妖首见弹窗队列（同波多个新妖排着讲）
    this.banner = null;                               // 顶部横幅文字（限时）
    this._bannerQ = [];                               // 横幅排队（2026-12-15）：关名亮着时后到的通知排队，不顶掉
    this.stone = null;                                // 天降奇石实体（{phase:'warn'|'live', x, y, t}）
    this._stoneT = null; this._stoneWave = null;      // 本波落石倒计时 / 已掷的波号（每波只掷一次）
    this._wipeWait = 0; this._wipeCutT = 0; this._skillCutT = 0;   // 清屏后等待 / 立绘切屏剩余时长 / 技能立绘切屏剩余时长
    this.t0 = 0;
    this.shake = 0;                                   // 受击震屏强度（像素，随时间衰减）
    this.hurtFx = 0;                                  // 受伤红晕强度 0~1
    this._streak = 0; this._streakT = 0; this._streakPop = 0;   // 连斩计数 / 距断还剩几秒 / 上屏弹一下的进度（纯表现，不碰任何数值；参数 CONFIG.ROGUE.STREAK）
    this._hitDir = null;                              // 受击方向指示 {a: 朝凶手的角度, t: 1→0}（时长 CONFIG.PLAYER.HIT_DIR_T）
    this.parts = [];                                  // 粒子/光环/剑痕特效
    this.zones = [];                                  // 符修燃灯符阵（地面灼烧区）
    this.hazards = [];                                // v9 关卡机制：陨石/毒沼预警圈（+天打雷劈的紫圈）
    this._skulls = [];                                // 天打雷劈：黑白骨架豆丁闪烁记录（被劈死的妖出场后在这闪完再散）
    this._bolts = [];                                 // 天打雷劈：粗雷记录（三层描边分叉闪电，屏幕顶劈到落点）
    this._thdT = 3; this._thdWaveSeen = null; this._thdTidaoShown = false;   // 天打雷劈：出雷表/波号记账（新波=3秒宽限重上膛）/替天行道每波首只
    this._hudieFx = [];                               // 蝴蝶效应：白蝴蝶飞行记录（飞到落一只碎一只）
    this._hudieWaveSeen = null; this._hudieShown = false;   // 蝴蝶效应：波号记账/「蝴蝶效应」浮字每波首只
    this._rotPuddles = [];                            // 腐烂妖尸沼（4秒踩=2心/0.5s，2026-12-04 用户拍「都算」）
    this._infectedN = 0;                              // 感染妖同化计数（每房上限3）
    this._hookT = 0; this._hookBX = null; this._hookBY = null;   // 勾魂：站桩计时/基准点
    this.stageHazard = null; this._hzT = 0;
    this._bgShown = null; this._bgFade = 0;           // 十关换景：当前亮出的关号 / 换幕压黑倒计时（跨关渐变换景用；startRoom 会从前一房接过 _bgShown）
    this.face = 1; this.moving = false;               // 朝向/移动状态（行走动效用）
    this.lungeT = 0; this.lungeVX = 0; this.lungeVY = 0;  // 攻击前冲（方向×剩余时长）
    this.swingT = 0; this.swingA0 = 0; this.swingA1 = 0;  // 挥砍弧（角度窗口随目标设定）
    this.walkTo = null;                               // 点地移动目标 {x,y}
    this.target = null;                               // （v9 弃用：攻击全自动）
    this._dashT = 0; this._dashCd = 0; this._dashCdMax = CONFIG.PLAYER.DASH_CD; this._dashReadyT = 0;   // 闪身步（冲刺帧无敌）+ 回气环进度/完成闪光
    this._dashDir = null; this._dashSpd = 0; this._dashGhosts = []; this._dashGhostT = 0;   // 闪身步方向/速度/残影队列
    this._skillStopT = 0; this._skillBlast = null; this._blastFlash = 0; this._castGlowT = 0; this._castTitleT = 0;   // 技能定格时停+引爆（2026-12-08/09 用户拍：变暗+闪光+火焰+时停+古风楷体大字「看好，这爆炸会很帅」）
    this.frozen = 0;                                  // 被冻：移动锁（冰冻妖命中）
    this.slowT = 0; this.holdT = 0; this.holdKind = null;   // 受控：减速（词缀）/石化（石化妖咬中，移不动）

    this._rampKey = null; this._rampN = 0;            // 剑势：连打同一目标的叠伤计数（破绽天赋已退役，字段保留防旧引用）
    this._seekTgt = null; this._seekT = 0;            // 挂机追击承诺：锁定目标1.5秒防振荡
    this.minions = [];                                // 鬼仆（鬼仙系：僵尸/纸人/养鬼）
    {   // 常驻鬼仆跨房跟行（2026-12-01 用户拍：鬼仙=身后幽灵撕咬主C，常驻；僵尸道长另按击杀攒的群补员）
      const r0 = Rogue.run;
      if (r0.branch1 === 'gui') {
        const g = this._makeMinion('ghost', 1, r0.branch2 === 'yanggui' ? '冤魂' : '幽灵');
        g.dur = 0;                                    // 常驻：撕咬主C（养鬼人线随击杀成长）
        this._applyGhostLv(g);
        this.minions.push(g);
        if (r0.branch2 === 'jiangshi') {
          const cap = 1 + Talents.count(r0, 47);
          const n = 1 + Math.min(4, Math.floor((r0._zsKills || 0) / 8));
          for (let i = 0; i < Math.min(cap, n); i++)
            this.minions.push(this._makeMinion('zombie', 1, (CONFIG.BRANCH.GUI_MINION[r0.cls] || {}).jiangshi || '僵尸'));
        }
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
    if (type === 'event') {
      this.state = 'event';
      Sfx.play('event');
      const ev = (cfg.evId && Events.byId(cfg.evId)) || cfg.ev || Events.random(Rogue.run);   // 快照只存 id（JSON 会丢函数），按 id 回灌
      this.modal = { kind: 'event', ev };
    } else if (type === 'chest') {
      this.state = 'chest';
      Sfx.play('chest');
      const rew = Rogue.openChest();
      this.modal = { kind: 'chest', merit: rew.merit, equip: Equip.roll(cfg.layer, Rogue.run) };
    } else if (type === 'boss' && cfg.boss) {
      this.state = 'fight';
      this.bossWave = true;                           // 妖王房（第 3/6 关关底妖王，2026-12-02 接回波流）：必杀技照终关妖王的规矩不吃这套（钮不亮、_castWipe 挡）
      this._stageInit(cfg.layer);
      this.stageHazard = null;                        // 妖王房不刷地形机关（2026-12-03 用户拍「清理」：关6毒沼不进妖王房，小怪房照旧）；提示同理由下一行清掉
      this._tipQueue = [];                            // 妖王房不补关机关提示（这一关第一波已经定格教过），别在妖王出场前再弹一次
      this._spawnBoss();
    } else {
      this.state = 'fight';
      this.waveMode = true;                           // 单图30波：一座图刷到底，开门=推波
      this.stage = cfg.layer;
      this.quota = Rogue.waveQuota(Rogue.run.wave, cfg.layer);   // 每波讨伐配额按波平滑推进（3→12）；cfg.layer 本身就是关号（layer 参与平民前三关减压）
      this.roomKills = 0;
      if (cfg.type === 'tutorial') {                  // 教学关（2026-12-08 用户拍「不刷怪，让玩家熟练四种操作」）：配额清零=永不补怪，进门先问练不练
        this.quota = 0;
        if (!Rogue.run._tutAsked) {
          Rogue.run._tutAsked = true;
          this.modal = { kind: 'tutask' };
          this.state = 'tip';
        }
      }
      this._stageInit(cfg.layer);
      if (cfg.type !== 'tutorial') this._waveBanner();   // 教学关不亮波横幅（正式第一关另起时再亮）
      this._growthCheck();                            // 跨关蜕变：放在关卡横幅之后，别被盖掉（关卡边界=蜕变坎）
      if (Rogue.run._tempFresh) {                     // 随缘：本关临时天赋报到位
        const tt = Talents.byId(Rogue.run._tempTalent);
        if (tt) this.float(`随缘 - ${tt.name} - 本关`, '#c8a2ff', 180, this.mapY + 160, 13);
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
      if (Rogue.run._carried) {                       // 上局收手挑的宝已自动上身：报个到（排队亮，不顶关名——2026-12-15 前它会直接盖掉关1关名）
        this.queueBanner({ text: '上局宝物已装备', t: 2.5 });
        Rogue.run._carried = false;
      }
      // 先摆好馈赠台/三契弹窗，再刷怪：首波新妖若触发首见则排进 _debutQueue，等馈赠/三契关完按顺序弹出，不再被直接覆盖吞掉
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
      this._spawnMobs(cfg.mobs || []);
      this._pawnToll();                               // 典当契：本波还债（波次守卫在函数里，续玩重进不重复扣）
      this._debtInterest();                           // 透支利息：DU狗每波付1条命（守卫同典当契，跨关重建房也只收一次）
      this._juebieshiFX();                            // 诀别诗：拿牌横幅+降档教学（旗子守卫自记，重复调用不重复飘）
      if (Rogue.isFinalWave(Rogue.run.wave)) {        // 第30波=终关妖王（续玩落在这波也直接开打；有弹窗在台就别抢回战斗态）
        if (!this.modal) this.state = 'fight';
        this.quota = 0; this.roomKills = 0; this.bossWave = true;
        this._spawnBoss();
      }
      if (cfg.ambushMerit) this.ambushMerit = cfg.ambushMerit;
      {   // 序章第一房：三种手势在怪影里各教一遍 + 行囊赠丹提醒（只教一次，不唠叨）
        const rr = Rogue.run;
        if (this.cfg.layer === 1 && !rr._tutorial && !rr._ctrlHint) {   // 教学关里这套浮字多余（四步清单教得更细）
          rr._ctrlHint = true;
          this.float('点击移动 - 拖曳闪身步 - 长按放技能 - 攻击全自动', '#9aa0b5', this.px, this.py - 62, 12);
        }
        if (Events.count(rr, 'huichun') > 0 && rr.merit >= 0 && !rr._pillHint) {   // 透支（功德为负）回血丹锁死：这句教不了，不画饼（2026-12-11 试玩挂账；两清回正后下次进房照常教）
          rr._pillHint = true;
          this.float('行囊里有颗回春丹 - 开行囊吃了多一条命', '#7de89a', this.px, this.py - 44, 11);
        }
      }
    }

    {   // 赌桌梗浮字：上一扇门留下的嘲讽 / 妖气里程碑（换房不丢）；新妖首秀有一句开场白
      const rr = Rogue.run;
      if (rr._taunt) { this.float(rr._taunt, '#c8a2ff', 180, this.mapY + 120, 13); rr._taunt = null; }
      if ((cfg.mobs || []).some(m => m.debut)) this.float('刷新新妖 - 看清再贴脸', '#ff9f6b', 180, this.mapY + 74, 11);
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

    if (!Rogue.run._tutorial) this._flushTips('fight');   // 教学提示定格收口：关头机制/第1波生死规则（馈赠台等弹窗在台则让位）；教学关不弹（生死课留给正式第一关，2026-12-08）
  }

  // ---------- 生成 ----------
  _mobStats(variant, layer, opts = {}) {
    const base = CONFIG.ROGUE.MOBS[variant];
    const c = CONFIG.layerCfg(layer);
    const mdK = CONFIG.ROGUE.MODES[Rogue.run.mode] || {};   // 邪修逐关曲线（2026-12-12）：怪血/怪速/咬人间隔按关取——前2关又脆又慢又稀、第3关起血回到 ×2、第5关起全量值；没配曲线的模式原样走 run 上的值
    const mm = +CONFIG.layerRamp(mdK, 'hp', layer, Rogue.run.mobMult || 1) || 1;   // 模式血量轴：邪修2（关1-2 ×1.2 站桩两刀，关3回全量）/仙二代关1-4 走自家 ramp 1.5→3 开局降血（2026-12-17 用户「开局变种打起来太慢」，妖王房不吃 ramp 照全量 mobMult）
    const spdM = +CONFIG.layerRamp(mdK, 'mobSpd', layer, Rogue.run.mobSpd || 1) || 1, biteM = +CONFIG.layerRamp(mdK, 'atkInt', layer, Rogue.run.atkIntMult || 1) || 1;
    const s = {
      variant, hp: Math.round(base.hp * c.hpMult * mm), maxHp: Math.round(base.hp * c.hpMult * mm),
      atk: Math.round(base.atk * c.atkMult * mm), speed: (base.speed + c.speedAdd) * spdM,   // 移速轴：仙二代0.75慢/邪修逐关爬到1.4快（2026-12-04 用户拍三模式人设）；妖王不吃这条（_spawnBoss 自建属性）
      scale: base.scale, drop: base.drop,
      atkInt: base.atkInt * biteM, range: base.range,   // 攻频轴：邪修逐关收到 ×0.6 咬得勤（2026-12-04 用户拍「攻击频次高」）
      ranged: base.ranged || null, shootT: 1,
      behavior: base.behavior || null,                  // 新行为：bomb自爆/split分裂/shielder盾卫/summoner唤妖
      x: 0, y: 0, flash: 0, atkTimer: (U.randInt(5, 15) / 10) * Math.max(1, +CONFIG.layerRamp(mdK, 'hesi', layer, biteM) || 1),   // 头一口的迟疑：贴到跟前多久才敢第一次抬手。缺省跟咬人间隔同乘，只拉长不缩短（全量值 ×0.6 照旧不碰）；邪修前两关可单独给 hesi——治「两只同时上、第二只等完必定咬一口」
      wanderT: 0, tx: 0, ty: 0, home: null,
      aggroed: false, alertT: 0, flank: (Math.random() * 2 - 1) * 1.1,   // 围攻：侧翼角（弧度）
      miniboss: false, boss: false, affix: null,
    };
    const meta = opts.skin && CONFIG.ROGUE.SKIN_META[opts.skin];     // 军衔阶梯（用户定）：妖/精/怪=血攻速防四维拉开，变种一律怪级起步
    const T = meta && CONFIG.ROGUE.MOB_TIER[meta.tier];
    s.name = meta ? meta.name : null;
    s.tier = meta ? meta.tier : null;
    s.def = T ? T.def : 0;
    if (T) {
      s.hp = Math.round(s.hp * T.hpMult); s.maxHp = s.hp;
      s.atk = Math.round(s.atk * T.atkMult);
      s.speed *= T.speedMult;
      s.fxBoost = T.fxBoost || 1;                    // 特效轴倍率：变种档1.5，其余档1
    }
    if (this.waveMode) {                             // 波次 ramp：移速每波+2%、血量每波×1.025（乙案，波30≈2.1倍），体型随关微涨——隐藏曲线不上屏
      s.speed *= Rogue.waveSpeedMult(Rogue.run.wave);
      s.hp = Math.round(s.hp * Rogue.waveHpMult(Rogue.run.wave)); s.maxHp = s.hp;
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
      s.elite = true;                                 // 实体携带精英标记（妖口夺食/以牙还牙等读这个）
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
      if (Rogue.tianmingOneHp(Rogue.run, layer)) { s.hp = 1; s.maxHp = 1; }   // 天命所归：最后一关的守关妖同样只剩 1 滴血
    }
    if (Rogue.run.mode === 'normal' && layer <= 3) s.speed *= 0.85;   // 平民前三关减压（2026-12-03 用户拍「稍微小心一点不会死」）：妖物移速 -15%，关4起恢复；关3妖王不吃这条（_spawnBoss 自建属性不走 _mobStats，2026-12-03 用户拍「妖王强度不变」）
    if (Rogue.run.mode === 'normal' && layer === 1 && Rogue.run.wave <= 2) s.speed *= 0.8;   // 第1关头两波再减压一档（2026-12-08 用户拍「修2」=第10轮散修第1波劝退账：1条命新手还没学会走位就没了；叠前三关≈全程七折，波3起恢复）
    // （2026-12-03 曾按「跑不出攻击范围」给自爆妖封顶玩家9折，用户同日撤回：「后期命多了其实炸也无所谓，增加难度是有趣味性的」——变种自爆 121 vs 玩家 75 的追杀压力是故意的设计，威胁性怪的强度别默认削）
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
        this.float('折寿抵账 - 支付1条命', '#ff9f6b', 180, this.mapY + 100, 12);
      } else this.float('最后一条命，债主不收', '#9aa0b5', 180, this.mapY + 100, 11);
    }
  }

  _juebieshiFX() {                                    // 诀别诗（2026-12-17）：拿牌横幅+降档教学——旗子守卫自记，跨关重建房/续玩重打不重复飘
    const r = Rogue.run;
    if (!r || !Origins.has(r, 'juebieshi')) return;
    if (!r._jbsShown) { r._jbsShown = true; this.queueBanner({ text: '诀别诗 · 心火只留一颗', t: 2.2 }); }
    if (r.layer >= CONFIG.JUEBIESHI_FADE[0] && !r._jbsFade1) { r._jbsFade1 = true; this.float('诗淡了 - 折算降一档', '#ffd166', 180, this.mapY + 120, 12); }
    if (r.layer >= CONFIG.JUEBIESHI_FADE[1] && !r._jbsFade2) { r._jbsFade2 = true; this.float('诗念到头了 - 折算到此为止', '#9aa0b5', 180, this.mapY + 120, 12); }
  }

  _debtInterest() {                                   // 透支利息：DU狗每波开始支付（2026-12-04 用户拍A「利滚利」：债开始咬命，不只锁药）。
    // 2026-12-11 用户拍两刀：①后期利息递增——波1-15 每波1条命（现状），波16起每波2条（CONFIG.debtInterest；只动透支这一道，典当契/借据不动）；
    // ②功德两清（_leverPayoff）：本局一次性结清，此后每波利息不再扣（递增后的也归零）——连杀免息无可冲销、香火情无息可代，自然空转不出异常。
    // 最后一条免收守卫与 _intWaved 防重复守卫语义原样保留：递增只是把当波应扣量从1变2，「剩余不足应扣额则只扣到剩1」=「打死不收」精神不变；
    // 实付账落 _freeInt（连杀免息冲销用，按当波实付全额冲——后期一次免2条，钩子随难度同步变值钱；功德代付的不冲：免息只退命，2026-12-11 拍板）
    const r = Rogue.run;
    if (r && r.mode === 'lever' && r._intWaved !== r.wave) {
      r._intWaved = r.wave;
      if (r._leverPayoff) return;                     // 功德两清已结清：本局利息恒 0，什么都不做也不飘字
      if (r.wave <= 5) {                              // 开荒免息（2026-12-11 难度调整）：前5波不收息——5条命缓冲正好覆盖前两个总台+契约，攒两清功德的窗口；第6波起利息恢复、波16递增不变；免息/香火情无息可冲自然空转（同两清批先例）
        if (!r._openGraceShown) { r._openGraceShown = true; this.float('透支免息 - 第6波起每波1条命', '#9aa0b5', 180, this.mapY + 120, 12); }
        return;
      }
      const amt = CONFIG.debtInterest(r.wave);
      if (r.hp > 1) {
        const rate = CONFIG.ROGUE.XIANGQING_RATE;
        if (Talents.count(r, 86) > 0 && CONFIG.meritEarned(r) >= rate * amt) {   // 香火情（批3新卡86）：透支利息改扣功德，100功德抵1条命（默认自动；已赚功德不足走下面照扣——判定用已赚口径，净功德恒负的底盘不算数）
          r.merit -= rate * amt;
          this.float(`香火抵息 - ${rate * amt}功德`, '#ffd166', 180, this.mapY + 120, 12);
          r._freeInt = { wave: r.wave, t0: performance.now(), n: 0, paid: rate * amt, kind: 'merit', done: false };
        } else {
          const take = Math.min(amt, r.hp - 1);       // 剩余不足应扣额只扣到剩1（「打死不收」精神原样保留，2026-12-11 递增批注）
          if (take > 0) {
            r.hp -= take;
            if (Talents.count(r, 86) > 0) this.float(`功德不够 - 照扣${take}条命`, '#9aa0b5', 180, this.mapY + 144, 11);   // 词单5：代付失败如实报（数字随实扣，递增后可为2）
            this.float(`-${take}条命 - 心魔反噬（透支）`, '#ff6b81', 180, this.mapY + 120, 13);   // 递增浮字如实：第一波扣2时就是「-2条命 - 心魔反噬（透支）」（数字随实际应扣量）；「心魔反噬」四字是 12-04 用户修仙化时亲自换上的，不动
            if (r._awakened && r._awakened.ming) r._intStakeWave = r.wave + 1;   // 利息转筹码（批3钩子c，随命线觉醒白送）：付息那 1 段→下一波波间保底×2（递增后按全额转；只认付命的息，功德抵付的不转）
            r._freeInt = { wave: r.wave, t0: performance.now(), n: 0, paid: take, kind: 'hp', done: false };
          } else this.float('最后一条命，反噬免收', '#9aa0b5', 180, this.mapY + 120, 12);
        }
      } else this.float('最后一条命，反噬免收', '#9aa0b5', 180, this.mapY + 120, 12);
    }
  }

  _freeIntKill() {                                    // 连杀免息（批3钩子a，lever 常驻全局判定，不绑卡不绑觉醒——裸 build 够不着=天然门槛）：
    // 波初利息照常挂账；开波 15 秒内杀满 15 只→当场冲销当波利息+浮字。超窗或已冲销即停表。两清后 _freeInt 不立账=判定自然不触发
    const r = Rogue.run;
    const fi = r && r._freeInt;
    if (!fi || fi.wave !== r.wave || fi.done) return;
    const C = CONFIG.ROGUE, winMs = C.FREE_INTEREST_SECS * 1000;
    if (performance.now() - fi.t0 > winMs) { fi.done = true; return; }   // 窗口已过：本波免不了了
    fi.n++;
    if (fi.n >= C.FREE_INTEREST_KILLS) {
      fi.done = true;
      if (fi.paid > 0 && fi.kind === 'hp') {           // 免息只退命（2026-12-11 拍板：香火情代付的功德照扣不退——原额退功德把代付吞回去，两钩子叠着近乎免费；改后叠加=真实机会成本，功德代付的局连杀达标也不退款不飘字）
        r.hp = Math.min(Talents.maxHp(r), r.hp + fi.paid);
        this.float('利息免收 - 15杀·15秒', '#7de89a', 180, this.mapY + 120, 13);
      }
    }
  }

  _rollModes(C) {                                     // 场上特殊模式≤4家（用户令 2026-11-30）：沿用场上已活的，再从池里随机补足
    const alive = [];
    for (const m of this.mobs)
      if (m.hp > 0 && m.variant !== 'boss' && CONFIG.ROGUE.MOBS[m.variant] &&
          CONFIG.ROGUE.MOBS[m.variant].behavior && !alive.includes(m.variant)) alive.push(m.variant);
    const out = alive.slice(0, 4);
    const rest = C.mobPool.filter(v => CONFIG.ROGUE.MOBS[v] && CONFIG.ROGUE.MOBS[v].behavior && !out.includes(v));
    while (out.length < 4 && rest.length) out.push(rest.splice(U.randInt(0, rest.length - 1), 1)[0]);
    return out;
  }

  _nextWave(C) {
    if (Origins.has(Rogue.run, 'chiyi')) this._graceT = 3;   // 迟疑：新窝落地，妖物愣三秒
    const remain = this.quota - this.roomKills;
    const md = CONFIG.ROGUE.MODES[Rogue.run.mode] || {};
    const capBase = C.spawnCap + (this.waveMode ? Math.floor((Rogue.run.wave - 1) / 5) : 0) + (md.capAdd || 0);   // 同屏上限随波放宽（波30=+5）；邪修蜂拥+12
    const leverFloor = Math.min(md.fieldN || 16, 6 + this.cfg.layer * 2);   // 邪修前轻后重（2026-12-09 用户拍）：关1=8/关2=10/关3=12/关4=14/关5+=16，把高难筛选拉进中后期
    let cap = (this.cfg.layer <= 2 && Rogue.run.mode !== 'lever') ? Math.min(capBase, 4)
      : (Rogue.run.mode === 'lever' && this.cfg.layer <= 4 ? Math.min(capBase, leverFloor + 2) : capBase);   // 序章同屏≤4；邪修前4关渐进，关5起全量放开
    if (Rogue.run.mode === 'normal') {
      if (this.cfg.layer === 1 && Rogue.run.wave <= 2) cap = Math.min(capBase, 3);   // 第1关头两波再减压（2026-12-08 用户拍「修2」=第10轮散修第1波劝退账）：同屏≤3，波3起回到≤5
      else if (this.cfg.layer <= 3) cap = Math.min(capBase, 5);  // 平民前三关减压（2026-12-03 用户拍「稍微小心一点不会死；同屏怪压到5只」）：同屏≤5，关4起恢复
      else cap = Math.max(cap, 8);                               // 平民同屏≥8（用户令：怪要密），关4起恢复
    }
    const n = Math.max(1, Math.min(C.waveSize, cap - this.mobs.length, remain));
    const list = Rogue.spawnWave(this.cfg.layer, n, this._rollModes(C));
    this._tagEliteList(list);
    this._tagBuffList(list, !this._buffTagged || Origins.has(Rogue.run, 'taozhai'));   // 讨债：每波必带词缀；常规只保底首秀窝
    this._buffTagged = true;
    const minSpawn = (this.cfg.layer === 1 && Rogue.run.wave === 1 && !Rogue.run._tutorial) ? 150 : 80;   // 开局第一波刷点保底拉远（2026-12-18 阿澈第1轮「第一波5秒撞上贴脸刷的妖暴毙」：80px 手一动就撞脸上，150≈两步路程留反应窗；教学关本来不刷怪不参与）
    let sp = this._spawnPoints().filter(p => U.dist(p.x, p.y, this.px, this.py) > minSpawn);
    if (Rogue.run.mode === 'normal' && this.cfg.layer === 1 && Rogue.run.wave <= 2)   // 头两波刷点压进 300 脱战线内：300 外的怪每帧被「追丢脱战」解掉战意，最近怪锁战意也压不过它（room.js:1528 后手于 :634），站桩不动的玩家眼前永远没怪走近、波卡死——怪减到 3 只后此局才高发（2026-12-08 验「修2」发现）
      sp = sp.filter(p => U.dist(p.x, p.y, this.px, this.py) <= 260);
    const pool = sp.length ? sp : this._spawnPoints();
    list.forEach((m, i) => {
      const s = this._mobStats(m.variant, this.cfg.layer, { elite: m.elite, miniboss: m.miniboss, buff: m.buff, skin: m.skin });
      if (m.skin) s.skin = m.skin;
      const p = pool[i % pool.length];
      s.x = p.x + U.randInt(-20, 20); s.y = p.y + U.randInt(-20, 20);
      s.home = { x: s.x, y: s.y };
      this.mobs.push(s);
      this._meetVariant(s);   // 新妖首见弹窗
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
      this.float('妖气翻涌 - 还剩' + Math.max(0, this.quota - this.roomKills) + '只', '#9b8ae0', this.px, this.py - 66, 11);
    }
  }

  _spawnMobs(list) {
    const sp0 = this._spawnPoints();
    const minSpawn = (this.cfg.layer === 1 && Rogue.run.wave === 1 && !Rogue.run._tutorial) ? 150 : 80;   // 开局第一波同款保底（2026-12-18 阿澈第1轮，见补波处注）
    const spf = sp0.filter(p => U.dist(p.x, p.y, this.px || 180, this.py || 400) > minSpawn);   // 随机点位也避开玩家
    const sp = spf.length ? spf : sp0;
    list.forEach((m, i) => {
      const s = this._mobStats(m.variant, this.cfg.layer, { elite: m.elite, miniboss: m.miniboss, buff: m.buff, skin: m.skin });
      if (m.skin) s.skin = m.skin;                   // 随机皮肤贴图（矢量史莱姆兜底）
      const p = sp[i % sp.length];
      s.x = p.x + U.randInt(-20, 20); s.y = p.y + U.randInt(-20, 20);
      s.home = { x: s.x, y: s.y };
      this.mobs.push(s);
      this._meetVariant(s);   // 新妖首见弹窗
      if (m.elite) this.float('精英现身！', '#ff9f6b', s.x, s.y - 44, 12);   // debut浮字退役（2026-12-01 用户拍）：首见撞弹窗标题、回头撞头顶红名，认怪归红名
      else if (m.buff) {
        const A = CONFIG.ROGUE.MOB_AFFIX[m.buff];
        this.float(A.name + '妖', A.color, s.x, s.y - 44, 12);
      }
    });
    this.mobsLeft = this.mobs.length;
  }

  _meetVariant(s) {                                   // 新妖首次照面：记入会话名单+排弹窗
    if (!s.behavior || !Save.data) return;
    const mv = Save.data.metVariants = Save.data.metVariants || [];
    if (mv.includes(s.variant)) return;
    mv.push(s.variant);
    this._debutQueue.push({ kind: 'debut', variant: s.variant, name: DEBUT_NAMES[s.variant] || '妖物', hint: DEBUT_HINTS[s.variant] || '', skin: s.skin || null, prev: null });
    if (!this.modal) this._nextDebut();
  }

  _nextDebut() {                                      // 出队一张：先确认台空再出队，绝不先 shift 再丢弃
    if (this.modal || !this._debutQueue || !this._debutQueue.length) return;
    if (this._hudieFx && this._hudieFx.length) return;   // 蝴蝶连锁飞行中不插首见弹窗（update 每帧再来问，飞完自动出队；同升级弹窗压拍口径）
    const d = this._debutQueue.shift();
    d.prev = this.state;
    this.modal = d;
    this.state = 'debut';
  }

  _spawnBoss() {
    const r = Rogue.run;
    let m;
    if (this.waveMode && Rogue.isFinalWave(r.wave)) {
      // 波30终关：妖王=玩家自己的镜像「赢家」（职业精灵放大一号，终关血量乘区按人物在 rogue 侧补上：散修×6 / 邪修×15 / 仙二代不动）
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
    if (Rogue.tianmingOneHp(r, r.layer)) { m.hp = 1; m.maxHp = 1; }   // 天命所归：最后一关的妖王只剩 1 滴血（血上限一起压到 1，否则出生即判进二阶段）
    m.x = CONFIG.ROOM.COLS * CONFIG.ROOM.TILE / 2;
    m.y = this.mapY + 120;
    m.home = { x: m.x, y: m.y };
    this.mobs.push(m);
    if (m.beauty) {                                  // 美女赢家开场自带一圈舔狗（2026-12-09 用户拍「身边围绕大量的狗召唤物」），后续召唤照常补到成群
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6 + 0.35;
        const s = this._mobStats('green', 3, { skin: 'mob_tiangu' });
        s.skin = 'mob_tiangu'; s._tiangu = true;     // _mobStats 不回填 opts.skin 显式钉皮肤；_tiangu=护主计数
        s.x = U.clamp(m.x + Math.cos(a) * 72, 20, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 20);
        s.y = U.clamp(m.y + 42 + Math.sin(a) * 34, this.mapY + 30, this.mapY + this.MH - 20);
        s.home = { x: s.x, y: s.y };
        this.mobs.push(s);
      }
    }
    this.mobsLeft = 1;
    this.banner = { text: `妖王 - ${m.bossName} 出阵`, t: 2.5 };
    this.float('最可怕的东西：超长前摇和零帧起手', '#ff9f6b', 180, this.mapY + 60, 11);
    this.bossIntro = 2.0;                            // 出场黑幕+立绘C位+名帖（2026-12-01 用户拍「出场太草率」：加立绘大图+拉长定格）
  }

  _summonBossAdds(boss) {
    const alive = this.mobs.filter(m => m.variant !== 'boss').length;
    const beauty = !!boss.beauty;                     // 美女赢家：唤的是舔狗，而且量大成群（2026-12-09 用户拍）
    const count = beauty ? 5 : CONFIG.ROGUE.BOSS.summonCount;
    const cap = beauty ? 12 : CONFIG.ROGUE.BOSS.summonCap;
    const n = Math.min(count, cap - alive);
    for (let i = 0; i < n; i++) {
      const s = beauty
        ? this._mobStats('green', 3, { skin: 'mob_tiangu' })   // 赢家的天狗：献媚小奶狗成群围上来
        : this._mobStats('green', 3, { skin: Rogue._skin('green') });   // 妖王帮手走绿池=蛇王唤本家小蛇（带名带档）
      if (beauty) { s.skin = 'mob_tiangu'; s._tiangu = true; }   // _mobStats 不回填 opts.skin 必须显式钉；_tiangu=护主计数（2026-12-09 实机抓到：不钉=召出一圈绿史莱姆）
      s.x = boss.x + U.randInt(-60, 60); s.y = boss.y + U.randInt(20, 60);
      s.home = { x: s.x, y: s.y };
      this.mobs.push(s);
    }
    if (n > 0) {
      Sfx.play('summon');
      this.shake = 4;
      this._ringFx(boss.x, boss.y - 14, beauty ? '#ff9f6b' : '#8e44ad', beauty ? 96 : 80, 0.4);
      this.float(beauty ? '仙女唤出天狗！' : '妖王唤出小妖！', beauty ? '#ffd166' : '#ff6b81', this.px, this.py - 44, 13);
    }
  }
  _tianguAlive() { return this.mobs.reduce((n2, x) => n2 + (x._tiangu && x.hp > 0 ? 1 : 0), 0); }   // 活着的天狗数：>0=赢家免伤（天狗护主，2026-12-09 用户拍）

  // ---------- 工具 ----------
  float(text, color, x = this.px, y = this.py - 26, size = 12, opts = {}) {
    this.floats.push(new FloatText(x, y, text, color, { size, ...opts }));   // opts：说明句要停得久、飘得慢（dur/vy）
  }
  _hitstop(s) { this.hitstop = Math.max(this.hitstop || 0, s); }   // 顿帧：世界短暂定格（打击感）
  _streakStyle(n) {                                    // 连斩计数的样子：越连越大越红（纯表现）
    if (n >= 50) return { c: '#ff6b81', s: 20 };
    if (n >= 20) return { c: '#ff9f6b', s: 18 };
    if (n >= 10) return { c: '#ffd166', s: 17 };
    return { c: '#e6eaf4', s: 15 };
  }
  inMap(x, y) { return x > 8 && x < CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 8 && y > this.mapY + 8 && y < this.mapY + this.MH - 8; }
  _ended() { return this.state === 'dead' || this.state === 'win' || (typeof Main !== 'undefined' && (Main.scene !== 'room' || Main.room !== this)); }

  // ---------- 帧循环 ----------
  update(dt) {
    const P = CONFIG.PLAYER, r = Rogue.run;
    {   // 掉到只剩1条命：不管怎么掉的（挨打/典当支付/押局输了）都喊一声，回血后再掉还会再喊（2026-12-03 用户拍「可以」）
      if (r && this._lastHp != null && this._lastHp > 1 && r.hp === 1)
        this.float('剩1条命', '#ff6b81', 180, this.mapY + 100, 12);
      if (r) this._lastHp = r.hp;
      if (r && r._faceMeme && r.hp >= Talents.maxHp(r) * 0.5) r._faceMeme = false;   // 濒死那句（「剩N条命 - 未识别到人脸」）回到半血以上就重新上膛，再掉下去还会喊——同上一行「剩1条命」的规矩（2026-12-03 用户拍）；原先一局只喊一次，仙二代改成原地复活后，复活回满再掉下去就没人提醒了（2026-12-05）
    }
    if (this._debutQueue.length && !this.modal) this._nextDebut();   // 前一张弹窗收了，队里还有新妖接着讲
    if (r._tutorial && r._tut) {                      // 教学关：四步全练成自动出发（2026-12-08 用户拍）
      const T = r._tut;
      if (!this._tutDone && T.tap && T.drag && T.roll && T.cast) {
        this._tutDone = true;
        this.float('四种操作都学会了 - 出发！', '#7de89a', 180, this.mapY + 100, 14);
        Sfx.play('event');
        this._tutExitT = 1.2;
      }
      if (this._tutExitT > 0) { this._tutExitT -= dt; if (this._tutExitT <= 0) Main.exitTutorial(); }
    }
    if (this.hitstop > 0) { this.hitstop -= dt; return; }   // 顿帧：世界定格（打击感），一切表现一并暂停
    const fdt = dt;                                   // 蝴蝶专用原始步长（子弹时间里蝴蝶比世界快一档，见 fx 走表）
    if (this._hudieFx && this._hudieFx.length) dt *= CONFIG.BUTTERFLY_SLOWMO;   // 子弹时间：蝴蝶连锁在飞=全场慢速放镜头（2026-12-17 用户拍「为了表现效果让整个画面慢速」；飞完下一帧自动回原速，弹窗压拍同口径等飞完）
    if (this.banner && !this.modal) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }   // 弹窗定格期间不消耗横幅倒计时，关掉弹窗后完整亮出关名
    if (!this.banner && !this.modal && this._bannerQ && this._bannerQ.length) this.banner = this._bannerQ.shift();   // 队首上屏：关名亮完才轮到排队的到账通知
    if (this.bossIntro > 0) this.bossIntro -= dt;
    {   // 十关换景：关号变了起一轮压黑换幕（0.45s压黑→最黑那刻换图→0.45s揭黑；2026-12-03 用户拍「借妖王黑幕机件做渐变」）
      if (this._bgShown == null) this._bgShown = this.stage;                        // 进房首帧直接亮本关景，不起幕
      else if (this._bgShown !== this.stage && !(this._bgFade > 0) && !this.modal) this._bgFade = 0.9;   // 弹窗在台不起幕（2026-12-03 老周第9轮「换景被弹窗盖住=白换」）：台清了再压黑
      if (this._bgFade > 0) {
        this._bgFade -= dt;
        if (this._bgFade <= 0.45 && this._bgShown !== this.stage) this._bgShown = this.stage;   // 半程换图
        if (this._bgFade < 0) this._bgFade = 0;
      }
    }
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
    const frozenCast = this._skillStopT > 0;          // 技能定格（2026-12-08 用户拍）：全场冻结只走特效与浮字，蓄满一圈引爆
    if (frozenCast) this._skillStopT = Math.max(0, this._skillStopT - dt);
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.t += dt;
      if (p.t >= p.dur) { this.parts.splice(i, 1); continue; }
      if (p.vx != null && p.vy != null) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.9; p.vy *= 0.9; }   // 仅带速度的粒子（符纸/火圈/烧痕无速度，动了会NaN隐形）
    }
    for (const f of this.floats) f.update(dt);
    this.floats = this.floats.filter(f => !f.dead);
    if (frozenCast) {
      if (this._castGlowT > 0) this._castGlowT = Math.max(0, this._castGlowT - dt);
      if (this._castTitleT > 0) this._castTitleT = Math.max(0, this._castTitleT - dt);
      if (this._skillCutT > 0) this._skillCutT = Math.max(0, this._skillCutT - dt);
      if (this._wipeCutT > 0) this._wipeCutT = Math.max(0, this._wipeCutT - dt);   // 必杀切屏照走表（2026-12-10：冻在淡入第一帧=被面板「盖住」的真凶）
      if (this._skillStopT <= 0 && this._skillBlast) this._skillDetonate();   // 定格到点：一圈炸开结账
      return;                                         // 冻结期：妖物/弹幕/鬼仆/玩家/波次全部停摆（真定格）
    }

    // 冻结战局：常规弹窗态之外，行囊/遭遇奇遇/开门态赠装/馈赠/三契/首见/提示/觉醒打开时世界同样暂停（看卡不该挨打）
      const paused = ['event', 'chest', 'talent', 'layer', 'elite', 'equip', 'branch', 'waveask', 'gift', 'contract', 'tip', 'debut', 'bossGate', 'awaken', 'fuse'].includes(this.state) ||
      (this.modal && (['bag', 'gift', 'contract', 'tip', 'debut', 'awaken'].includes(this.modal.kind) || this.modal._keepDoors ||
        (this.modal.kind === 'event' && this.modal.encounter)));
    if (paused) {
      if (this.modal && this._skillCutT > 0.32) this._skillCutT = 0.32;   // 弹窗开门：技能立绘立即进收尾滑出（2026-12-18 阿澈第1轮：2秒立绘压住奇遇弹窗第三个选项钮，17_skill_result.png 实锤；必杀切屏照 2026-12-10 拍板照演满不动）
      if (this._blastFlash > 0) this._blastFlash = Math.max(0, this._blastFlash - dt);   // 爆后弹出升级等弹窗时，让施法演出自然淡出收尾不卡屏
      if (this._castGlowT > 0) this._castGlowT = Math.max(0, this._castGlowT - dt);
      if (this._castTitleT > 0) this._castTitleT = Math.max(0, this._castTitleT - dt);
      if (this._skillCutT > 0) this._skillCutT = Math.max(0, this._skillCutT - dt);
      if (this._wipeCutT > 0) this._wipeCutT = Math.max(0, this._wipeCutT - dt);   // 必杀切屏在弹窗态照走表：清屏秒升级时，仙人要满透明度压着心法面板演满2秒再淡出（2026-12-10 用户拍「改」；原先藏在 !this.modal 闸里被冻在 12% 透明度=看着像被面板盖住）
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

    if (this._streakT > 0) { this._streakT -= dt; if (this._streakT <= 0) { this._streakT = 0; this._streak = 0; } }   // 连斩走表：窗口内没再斩就断（顿帧/弹窗/技能定格期间本函数走不到这里=不走表，看卡不亏连斩）
    if (this._streakPop > 0) this._streakPop = Math.max(0, this._streakPop - dt * 6);
    if (this._hitDir) { this._hitDir.t -= dt / CONFIG.PLAYER.HIT_DIR_T; if (this._hitDir.t <= 0) this._hitDir = null; }

    // 氪佬护底：功德恒不为负（有钱人透支不了这个字）——每帧钳制自愈，永远用得了道具
    if (Rogue.run.mode === 'whale' && Rogue.run.merit < 0) Rogue.run.merit = 0;

    // ---- v9 关卡机制：天降陨石/毒沼（预警圈收拢→结算；毒沼落地后成沼持续一段；必杀技清屏等待期不再刷/伤） ----
    if (this.state === 'fight' && !(this._wipeWait > 0)) { this._tickPuddles(dt); if (this._ended()) return; this._tickHook(dt); if (this._ended()) return; }   // 尸沼+勾魂规则：只在战斗态走表
    if (this.stageHazard && this.state === 'fight' && !(this._wipeWait > 0)) {
      const H = this.stageHazard, R2 = CONFIG.ROOM;
      this._hzT -= dt;
      if (this._hzT <= 0) {
        this._hzT = H.int * (0.85 + Math.random() * 0.3);
        const tx = U.randInt(40, R2.COLS * R2.TILE - 40);
        const ty = U.randInt(this.mapY + 60, this.mapY + this.MH - 40);
        this.hazards.push({ x: tx, y: ty, r: H.r, tele: H.tele, t: 0, kind: H.kind, dur: H.dur || 0, live: 0 });
      }
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        if (this._ended()) return;
        const h = this.hazards[i];
        if (h.kind === 'thunder') continue;           // 天雷走自己那张表（下面 tianglei 块），陨石/毒沼别把它当毒沼收了
        h.t += dt;
        if (h.kind === 'meteor') {
          if (h.t >= h.tele) {                            // 落点结算：圈内=1心
            this._fireFx(h.x, h.y, Math.round(h.r * 1.4), 20);
            this._ringFx(h.x, h.y, '#ffd166', h.r * 2.4, 0.4);   // 落地火光冲击环（用户令：要看得见落石火光）
            this.shake = Math.max(this.shake, 5);
            if (U.dist(this.px, this.py, h.x, h.y) <= h.r + 10) this._hurtPlayer(1);
            this.hazards.splice(i, 1);
            if (this._ended()) return;
          }
        } else {                                          // poison：落地成沼，持续内踩=1心/0.5s
          if (!h.live && h.t >= h.tele) { h.live = h.dur; this._ringFx(h.x, h.y, '#7de89a', h.r, 0.5); }
          if (h.live > 0) {
            h.live -= dt;
            h._tick = (h._tick || 0) - dt;
            if (h._tick <= 0) { h._tick = 0.5; if (U.dist(this.px, this.py, h.x, h.y) <= h.r) this._hurtPlayer(1); }
            if (h.live <= 0) this.hazards.splice(i, 1);
            if (this._ended()) return;
          }
        }
      }
    }

    // ---- 天打雷劈：黑白骨架豆丁散场（被劈死的妖出场后在这闪两三下再冒紫火星；不挂战斗态闸=必杀清屏等待期也不冻结演出） ----
    if (this._skulls.length) {
      for (let i = this._skulls.length - 1; i >= 0; i--) {
        const s = this._skulls[i];
        s.t -= dt;
        if (s.t <= 0) {
          if (s.dead) { this._spark(s.x, s.y - 14, '#c8a2ff', 12, 70); Sfx.play('die'); }
          this._skulls.splice(i, 1);
        }
      }
    }
    if (this._bolts.length) {                         // 粗雷走表：0.34秒抖闪后散
      for (let i = this._bolts.length - 1; i >= 0; i--) {
        const b = this._bolts[i];
        b.t += dt;
        if (b.t >= b.dur) this._bolts.splice(i, 1);
      }
    }
    if (this._hudieFx.length) {                       // 蝴蝶效应走表：白蝴蝶逐只飞落，落到即收账（连锁死算2只讨伐不结账）
      for (let i = this._hudieFx.length - 1; i >= 0; i--) {
        const b = this._hudieFx[i];
        b.t += fdt * CONFIG.BUTTERFLY_SLOW_F;         // 蝴蝶走原始钟×自身半速（世界慢它也慢，但比世界快一档=子弹时间的主角；落地判定照 butterfly 钟一律）
        if (b.t < 0) continue;                        // 负t=错峰还没起飞
        if (b.t >= b.dur) {
          const t = b.target;
          if (t && !t.dead && this.mobs.indexOf(t) >= 0) this._killMobByButterfly(t);
          this._hudieFx.splice(i, 1);
        }
      }
    }
    // ---- 天打雷劈（2026-12-15 用户拍「天打雷劈+黑白骨架」）：紫圈预警→落雷。普通小妖当场毙命=算配额不算斩妖（功德/经验/灵力/连杀全不结，天道收走）；
    //      特殊/精英/妖王吃6%最大寿命（波内3口帽）；劈你走地形1条。独立于 stageHazard 走表——妖王房 stageHazard 为 null 照劈（借天杀王是设计内）。 ----
    if (this.state === 'fight' && !(this._wipeWait > 0) && Origins.has(Rogue.run, 'tianglei')) {
      if (this._thdWaveSeen !== Rogue.run.wave) {       // 新一波：宽限重上膛 + 替天行道每波首只 + 波内吃雷口数清零
        this._thdWaveSeen = Rogue.run.wave;
        this._thdT = CONFIG.THUNDER_GRACE;
        this._thdTidaoShown = false;
        for (const m of this.mobs) m._thdHits = 0;
      }
      this._thdT -= dt;
      if (this._thdT <= 0) {
        this._thdT = CONFIG.THUNDER_INT * (0.85 + Math.random() * 0.3);   // 抖动=陨石机关同款
        const R2 = CONFIG.ROOM;
        const tx = U.randInt(40, R2.COLS * R2.TILE - 40);
        const ty = U.randInt(this.mapY + 60, this.mapY + this.MH - 40);
        this.hazards.push({ x: tx, y: ty, r: CONFIG.THUNDER_R, tele: CONFIG.THUNDER_TELE, t: 0, kind: 'thunder' });
        if (!Rogue.run._thdTaught) { Rogue.run._thdTaught = true; this.float('天雷 - 紫圈别站', '#c8a2ff', this.px, this.py - 60, 12); }   // 每局第一道预警时教一次（一行一条一个信息）
      }
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i];
        if (h.kind !== 'thunder') continue;
        h.t += dt;
        if (h.t >= h.tele) { this._thunderStrike(h); this.hazards.splice(i, 1); }
        if (this._ended()) return;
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
    if (this._ultTipT > 0) this._ultTipT -= dt;
    if (this._numTipT > 0) this._numTipT -= dt;
    if (this._dashCd > 0) {
      this._dashCd = Math.max(0, this._dashCd - dt);
      if (this._dashCd === 0) this._dashReadyT = 0.35;   // 回气完成：脚下亮环闪一下
    }
    if (this._dashReadyT > 0) this._dashReadyT = Math.max(0, this._dashReadyT - dt);
    if (this._graceT > 0) this._graceT -= dt;         // 迟疑：波开头三秒妖物慢半拍的计时
    if (this._blastFlash > 0) this._blastFlash = Math.max(0, this._blastFlash - dt);   // 引爆强闪光衰减
    if (this._castGlowT > 0) this._castGlowT = Math.max(0, this._castGlowT - dt);     // 施法屏幕变暗收尾
    if (this._castTitleT > 0) this._castTitleT = Math.max(0, this._castTitleT - dt);   // 古风楷体大字收尾
    if (this._skillCutT > 0) this._skillCutT = Math.max(0, this._skillCutT - dt);     // 技能立绘切屏收尾（含妖王战）
    if (this.frozen > 0) { this.frozen -= dt; this.walkTo = null; }   // 冰冻：移动锁（解除前走不动）
    if (this.holdT > 0) { this.holdT -= dt; this.walkTo = null; if (this.holdT <= 0) this.holdKind = null; }   // 石化：移动锁
    if (this.slowT > 0) this.slowT -= dt;
    // 翻滚冲刺：位移优先级最高，冲刺帧无敌（躲弹幕/拉开自爆距离的唯一身法）；按步长夹齐 _dashT 保准距 + 留残影
    if (this._dashT > 0) {
      const stepDt = Math.min(dt, this._dashT);
      this._dashT = Math.max(0, this._dashT - dt);
      this._tryMove(this._dashDir.x * this._dashSpd * stepDt, this._dashDir.y * this._dashSpd * stepDt);
      this.moving = true;
      this._dashGhostT -= dt;
      if (this._dashGhostT <= 0) {
        this._dashGhostT = 0.032;
        this._dashGhosts.push({ x: this.px, y: this.py, face: this.face, t: 0, dur: 0.28 });
      }
    }
    for (let i = this._dashGhosts.length - 1; i >= 0; i--) {
      this._dashGhosts[i].t += dt;
      if (this._dashGhosts[i].t >= this._dashGhosts[i].dur) this._dashGhosts.splice(i, 1);
    }
    const spd = P.SPEED * Talents.speedMult(r) * (this.slowT > 0 ? 0.6 : 1);   // 词缀·减速：移速×0.6
    if ((ix || iy) && !this.frozen && this.holdT <= 0 && this.inMap(this.px, this.py)) {
      const l = Math.hypot(ix, iy) || 1;
      this._tryMove((ix / l) * spd * dt, (iy / l) * spd * dt);
    }
    // ---- v9 普攻全自动；技能手操靠长按放，挂机才自动放（2026-12-09 用户拍：进场不替玩家甩大招；鬼仙无普攻，仍自动召小弟）。挂机关不代走位 ----
    if (this.state === 'fight' && !this.idle) {
      const near = this._nearestMob();
      const C = CONFIG.CLASSES[r.cls];
      const rng = C.atkRange || P.RANGE;
      const inputMove = !!(ix || iy || (this.walkTo && !this.frozen && this.holdT <= 0));
      if (near.m) {
        near.m.aggroed = true;                        // 交战即锁战意：双方相向不再僵持
        this.face = near.m.x > this.px ? 1 : -1;      // 交战即转身朝最近目标：立绘翻转/弹幕发射原点（枪口/指尖）同帧对齐——不再「怪在左攻击手在右」（2026-12-01 用户报：走位输入抢朝向导致翻转慢半拍）
        const skillRng = Math.max(rng, (C.skill && C.skill.radius) || 0);
        if (r.branch1 === 'gui' && near.d <= skillRng && this.skillCd <= 0) this._castSkill(1);   // 手操只帮鬼仙自动召小弟（鬼仙无普攻）；符修/未转职由玩家长按放技能
        if (r.branch1 === 'gui') {                    // 鬼仙：撒符退役（2026-12-01 用户拍）——攻击全靠身后幽灵撕咬，玩家只走位
          if (!inputMove && this._dashT <= 0) this.moving = false;
        } else if (near.d <= rng) {
          if (!inputMove && this._dashT <= 0) this.moving = false;
          if (this.atkTimer <= 0) this._attackMob(near.m, 1);
        } else if (!inputMove && this._dashT <= 0) this.moving = false;   // 超射程且无输入：站桩等怪进射程
      } else if (!inputMove && this._dashT <= 0) this.moving = false;
    }
    if (this.idle) {
      this._autoTick(dt);
      Save.addMerit(dt * CONFIG.ROGUE.XIANG_RATE / 60);   // 跨局功德：挂机托管累积（2026-12-01 用户拍：香火退役并账）
    }


    // 符修铜钱剑：近身残血自动补刀（2026-12-01 用户拍——撒符之外加近身收怪手段；妖王/守关不吃处决）
    if (this.state === 'fight' && r.branch1 === 'fu') {
      this._coinT = (this._coinT || 0) - dt;
      if (this._coinT <= 0) {
        let tgt = null;
        for (const m of this.mobs) {
          if (m.boss || m.miniboss || m.hp <= 0 || m.hp > m.maxHp * 0.3) continue;
          if (U.dist(m.x, m.y, this.px, this.py) <= 44) { tgt = m; break; }
        }
        if (tgt) {
          this._coinT = 0.8;
          SkillFx.play('fu_coinsword', this, { m: tgt });
          this._dealDamage(tgt, Math.max(tgt.hp, Math.round(Talents.atk(r) * 3)));   // 保底斩杀线：3×攻与余血取大
          this.float('铜钱剑 - 收！', '#ffd166', tgt.x, tgt.y - 34, 12);
        }
      }
    }

    if (this._ended()) return;
    this._gangwindTick(dt);                           // 罡风（攻击形式批38·命道）：周身妖每秒一跳0.5倍攻（tick 不叠烙印——拍板；定格时停期不跳，上面 frozenCast 早退已挡）
    if (this._ended()) return;
    this._updateMobs(dt);
    if (this._ended()) return;
    this._updateMinions(dt);
    if (this._ended()) return;
    this._updateBullets(dt);
    if (this._ended()) return;
    // 燃灯符阵：地面灼烧区 0.5s 一跳（战斗中结算）
    for (let i = this.zones.length - 1; i >= 0; i--) {
      if (this._ended()) return;
      const zn = this.zones[i];
      zn.t += dt; zn.tick -= dt;
      if (zn.tick <= 0 && this.state === 'fight') {
        zn.tick = 0.5;
        for (const t of [...this.mobs]) {
          if (this._ended()) return;
          if (t.hp > 0 && U.dist(t.x, t.y, zn.x, zn.y) <= zn.r)
            this._dealDamage(t, Math.round(Talents.atk(r) * 0.25 * this._outMult()), '符阵');
        }
      }
      if (zn.t >= zn.dur) this.zones.splice(i, 1);
    }
    if (this._ended()) return;

    // 战斗结束判定
    if (this.state === 'fight') {
      const C = CONFIG.layerCfg(this.cfg.layer);
      // ---- 天降奇石（2026-11-25 用户拍板）：每波随机落一颗，走过去摸；集满3~4颗（每轮重掷，2026-12-15 用户拍「3-4颗就能发动」）灭杀技就绪，手点清屏 ----
    if (this._wipeCutT > 0) this._wipeCutT -= dt;     // 必杀切屏走表挪出闸门（2026-12-10：原先挂在 !this.modal 里，弹窗一开就冻屏）
    if (this._wipeWait > 0) this._wipeWait -= dt;   // 清屏后的等待：金光驻留，缓一拍再进下一波
      if (!this.modal && this.waveMode && !this.bossWave && !Rogue.run._tutorial) {   // 教学关不落石（2026-12-18 阿澈第1轮：奇石教学弹窗盖住四步清单打断练习；退教学后第一波照常掷石头）
        const r1 = Rogue.run, ST = CONFIG.ROGUE.STONE;
        if (this._stoneWave !== r1.wave) {            // 新波开：掷这一波掉不掉（约75%）
          this._stoneWave = r1.wave;
          this._stoneT = Math.random() < ST.chance ? ST.delayMin + Math.random() * (ST.delayMax - ST.delayMin) : null;
        }
        if (this.stone) {
          this.stone.t += dt;
          if (this.stone.phase === 'warn' && this.stone.t >= ST.warnT) {
            this.stone.phase = 'live'; this.stone.t = 0;
            this._ringFx(this.stone.x, this.stone.y, '#ffd166', 34, 0.5);
            Sfx.play('summon');
            this.float('天降奇石！', '#ffd166', this.stone.x, this.stone.y - 30, 13);
            if (!r1._stoneTip && !Save.tipSeen(STONE_TIP)) {   // 头一回见奇石：教学改弹窗（2026-12-03 用户拍「奇石的文案没看见，写成弹窗样式」——浮字在乱战里根本看不见，老周盲测两回没读到）；2026-12-04 用户拍「说明放一张卡片」：两句并一张卡只打断一次；2026-12-07 教到学会为止——摸到头一颗才记账（Save.markTip 在拾取处），没摸过的回头客每局开头重教
              r1._stoneTip = true;
              this._tipQueue = this._tipQueue || [];
              this._tipQueue.push(STONE_TIP);
              this._flushTips('fight');
            }
          } else if (this.stone.phase === 'live') {
            if (Origins.has(r1, 'shilai')) {   // 石来运转（紫命 2026-12-15 用户拍「自动吸取奇石」）：不用捡——落地就朝主角匀速飞，起飞时记下全程距离、按 0.6 秒飞完定速，掉在哪儿都一秒内到手（速度若按每帧剩余距离折算会越飞越慢，远处超时）；飞进摸拾圈(60)照常走下面的收集链（浮字/教学记账/集满横幅全不变）
              if (this.stone._flyD == null) this.stone._flyD = U.dist(this.px, this.py, this.stone.x, this.stone.y) || 1;
              const fd = U.dist(this.px, this.py, this.stone.x, this.stone.y) || 1;
              const fly = Math.min(fd, (this.stone._flyD / 0.6) * dt);
              this.stone.x += (this.px - this.stone.x) / fd * fly;
              this.stone.y += (this.py - this.stone.y) / fd * fly;
            }
            if (U.dist(this.px, this.py, this.stone.x, this.stone.y) < ST.pickR) {   // 走过去摸到=收集
              this.stone = null; this._stoneT = null;
              r1.stoneHave = (r1.stoneHave || 0) + 1;
              Save.markTip(STONE_TIP);               // 摸到头一颗奇石=教学完成，教学卡从此不再弹（2026-12-07 用户拍「修复」教学缺口）
              Sfx.play('levelup');
              this._ringFx(this.px, this.py - 10, '#ffd166', 48, 0.5);
              if (r1.stoneHave >= r1.stoneNeed) {
                this.float('奇石集满 - 必杀技就绪！', '#ffe66d', this.px, this.py - 56, 14);
                this.banner = { text: '必杀技就绪 - 底栏点亮，想清哪波点哪波', t: 2.5 };
              } else this.float(`奇石 +1（${r1.stoneHave}/${r1.stoneNeed}）`, '#ffd166', this.px, this.py - 56, 13);
            } else if (this.stone.t >= ST.liveT) {     // 停6秒没人摸：化尘溜走（灰圈散场让丢失看得见——浮字在乱战里看不见，2026-12-03 老周挂账「石头过期无提示」，2026-12-07 用户拍「修复」）
              this._ringFx(this.stone.x, this.stone.y, '#9aa0b5', 30, 0.6);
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
        const mdk = CONFIG.ROGUE.MODES[Rogue.run.mode] || {};
        const floorN = Rogue.run.mode === 'normal'
          ? (this.cfg.layer === 1 && Rogue.run.wave <= 2 ? Math.min(C.spawnCap, 3)   // 第1关头两波再减压：补怪下限3（2026-12-08 用户拍「修2」=第10轮散修第1波劝退账）
             : this.cfg.layer <= 3 ? Math.min(C.spawnCap, 5) : 8)   // 前三关减压：补怪下限最多5；关4起恢复「平民≥8」怪要密（用户令；2026-12-03 用户拍前三关减压、同屏5只）
          : Rogue.run.mode === 'lever'
          ? Math.min(mdk.fieldN || 16, 6 + this.cfg.layer * 2)      // 邪修前轻后重（2026-12-09 用户拍）：关1=8/关2=10/关3=12/关4=14/关5+=16
          : (mdk.fieldN || C.spawnCap);   // 单屏下限（场上始终保持，死一只当场补齐）
        if (this.roomKills < this.quota && this.mobs.length < floorN &&
            !(Rogue.run.mode !== 'normal' && this.cfg.layer <= 2 && this.roomKills === 0)) {   // 序章杀过妖才补波：开局2只打完才进下一波（平民要密度，开局就补满）
          this._nextWave(C);
        } else if (!Rogue.run._tutorial && this.roomKills >= this.quota && !(this._wipeWait > 0)) {   // 灭杀清屏后停一拍再走清波流程；教学关不算清房（配额0=0≥0瞬间「清完」会原地推波刷出第1波，2026-12-08 实测修）
          if (this.mobs.length) {                     // 讨伐已满：余妖遁走（不算击杀）
            for (const m of this.mobs) this._ringFx(m.x, m.y - 10, '#9aa0b5', 26, 0.4);
            this.float('余妖退散 - 讨伐已满', '#9aa0b5', this.px, this.py - 60, 12);
            this.mobs.length = 0;
            this.mobsLeft = 0;
          }
          this._onRoomCleared();
        }
      } else if (!Rogue.run._tutorial && this.mobsLeft <= 0) this._onRoomCleared();   // 教学关不走出这条清房路（同上：不刷怪不推波，2026-12-08）
    }

    // 血怒触发浮字（2026-12-10 拍板④）：有血怒（id9）时向下穿越 50% 血线的瞬间飘一次——「怒」图标是状态、这一声是节拍；
    // 每次跨线都报但 3 秒冷却（贴线拉扯防刷屏），回血到 ≥50% 复位可再报；弹窗暂停期不发，排队等台清（同 _pendFloat 排队模式）
    if (Talents.count(r, 9) > 0) {
      const below = r.hp < Talents.maxHp(r) * 0.5;
      const nowT = performance.now();
      if (below && !r._rageOn && (!r._rageCd || nowT - r._rageCd >= 3000)) {
        r._rageOn = true; r._rageCd = nowT;
        if (this.state === 'fight' && !this.modal) this.float('血怒 - 伤害+15%', '#ff6b81', this.px, this.py - 52, 12);
        else r._ragePend = true;
      } else if (!below && r._rageOn) r._rageOn = false;   // 回血过线复位：下次再跌破还能报（仍受 3 秒冷却约束）
    }
    if (r._ragePend && this.state === 'fight' && !this.modal) { r._ragePend = false; this.float('血怒 - 伤害+15%', '#ff6b81', this.px, this.py - 52, 12); }   // 血怒浮字排队放出：弹窗期攒的，台清了才放

    // 顶栏三个数的一回说明（2026-12-02 用户令「说明文案补」）：排着队，等真打起来、台上没弹窗再飘（转职完紧跟着关卡横幅和教学定格，当场飘会被盖掉）
    if (this._numTipPend && this.state === 'fight' && !this.modal) { const k = this._numTipPend; this._numTipPend = null; this._numTip(k); }
    if (r._pendFloat && this.state === 'fight' && !this.modal) { const pf = r._pendFloat; r._pendFloat = null; this.float(pf.text, pf.color, 180, this.mapY + 120, 12); }   // 跨关转存的寿命浮字：新房开打、台清了才放（2026-12-03）
    // 流派觉醒（批2）：台空时弹窗（复用 gift 骨架的排队模式）——判定挂 Talents.onPick 后（_sysCheck 入队），这里只管消费队列
    if ((this.state === 'fight' || this.state === 'clear') && !this.modal && r._awakenQ && r._awakenQ.length) {
      const line = r._awakenQ.shift();
      const SY = Talents.SYS[line];
      if (SY) {
        this._awakenBack = this.state;
        this.state = 'awaken';
        if (line === 'shu') r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 10);   // 法力洪流：觉醒当场返还 10 灵力（仪式兑现，讨论稿 5.2）
        this.float(`觉醒·${SY.awaken}`, SY.color, 180, this.mapY + 100, 14);
        this._ringFx(this.px, this.py - 12, SY.color, 78, 0.65, '#fff3c4');
        const cc = SY.color;                          // 光焰按线色闪 900ms（拿卡同款；col 通道见 _auraBuild）
        this._auraFlash = { col: [parseInt(cc.slice(1, 3), 16), parseInt(cc.slice(3, 5), 16), parseInt(cc.slice(5, 7), 16)], t0: performance.now(), dur: 900 };
        this.modal = { kind: 'awaken', line };
      }
    }
    // 升级三选一（清房瞬间升级也要当场弹：先记住回来时是战斗还是清房）；蝴蝶连锁飞行中压一拍——先看完整因果链再谈升级（2026-12-17 用户「杀完就弹窗，蝴蝶效果莫名其妙」：弹窗把世界冻住，蝴蝶僵在尸点、收完弹窗怪突然齐死）
    if ((this.state === 'fight' || this.state === 'clear') && r.pendingPicks > 0 && !this.modal && !(this._hudieFx && this._hudieFx.length)) {
      this._talentBack = this.state;
      this.state = 'talent';
      const picks = Talents.draw3(r);
      if (Origins.has(r, 'xueer')) {                  // 学而不厌：四选一（防重取一张补位）
        const extra = Talents.draw3(r).find(o => !picks.some(p => p.id === o.id));
        if (extra) picks.push(extra);
      }
      this.modal = { kind: 'talent', picks, fresh: !!r._freshTalentShown };   // fresh=这一手是解锁保底的那张心法（弹窗底下报一句）
      r._freshTalentShown = null;
    }
  }

  // 位移（装饰已改为纯视觉不碰撞——点怪追打必须顺，石头不许拦路）：仅边界钳制
  clampPoint(x, y) {                                  // 拖动摇杆用：把任意点夹回竞技场范围
    return {
      x: U.clamp(x, 14, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 14),
      y: U.clamp(y, this.mapY + this.topPad, this.mapY + this.MH - 6),   // 上沿用 topPad（2026-12-02：立绘不再钻进顶栏底下）
    };
  }

  _tryMove(dx, dy) {
    if (dx === 0 && dy === 0) return;
    this.px = U.clamp(this.px + dx, 14, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 14);
    this.py = U.clamp(this.py + dy, this.mapY + this.topPad, this.mapY + this.MH - 6);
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
    const T = SkillFx.TINT[tint] || SkillFx.TINT.gold;          // 流派色板：转职后符纸换装（金/正红/雷紫/冰蓝/青魂）
    const rM = Rogue.run;
    const kind = (rM.mode === 'whale' || rM.mode === 'lever') && !rM.branch1 ? (rM.mode === 'whale' ? 'bill' : 'die') : 'fu';   // 三赌徒弹幕（2026-12-01 用户拍）：氪佬=绿美钞/DU狗=骰子，平民=黄符（转职符修后随流派色）
    const arc2 = kind === 'die' ? 3 : arc;                    // 骰子=弹出去（低弧短抛）；符纸/美钞走调用弧
    const dur2 = kind === 'die' ? 0.3 : (kind === 'bill' ? 0.5 : 0.35);   // 骰子原 0.22 秒太快看不见（2026-12-02 用户反馈「太小了看不到」）
    this.parts.push({
      slip: true, kind, x: x1, y: y1, tx: x2, ty: y2, arc: arc2, t: 0, dur: dur2, color: tint || '',
      sc: 0.85 + Math.random() * 0.3,             // 景深：远小近锐，错落分层
      al: 0.72 + Math.random() * 0.28,            // 远处淡
      ph: Math.random() * Math.PI * 2,            // 相位：翻面/摇摆/偏转各走各的→轨迹交叉
      fz: kind === 'die' ? 2.2 + Math.random() * 2.3 : 4 + Math.random() * 5,   // 翻面速度（骰子翻得慢些才看得清是骰子）
      drop: (kind === 'die' ? 2 : 6) + Math.random() * 9,   // 末段重力坠落（骰子快弹基本不坠）
      sway: 1.5 + Math.random() * 2.5,            // 末段气流摇摆
    });
    this.parts.push({ x: x1, y: y1, vx: 30, vy: -20, t: 0, dur: 0.25, color: T.slip, size: 3 });   // 发射原点冲击闪光×2（随流派）
    this.parts.push({ x: x1 - 5, y: y1 + 3, vx: -22, vy: -16, t: 0, dur: 0.2, color: T.trail, size: 2 });
  }
  // 邪修技能切屏：正侧面光速磕头两帧动图（2026-12-09 用户拍「立绘不断磕头做成动图速度非常快」）——
  // 两帧同包围盒对齐（膝盖/骰子纹丝不动）：跪坐直腰合十（起）↔ 90°弯腰俯地猛磕（落）0.08s 极速交替，砸地帧微震+额前冲击白线+尘土
  _kowtowCard() {
    const up = Assets.modeArt.lever_kowtowUp, down = Assets.modeArt.lever_kowtow;
    if (!up || !down) return null;
    this._ktCv = this._ktCv || document.createElement('canvas');
    const cv = this._ktCv;
    if (cv.width !== 360) { cv.width = 360; cv.height = 192; }
    const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 360, 192);
    gr.addColorStop(0, '#151a2e'); gr.addColorStop(0.55, '#2a2418'); gr.addColorStop(1, '#0b0d16');
    g.fillStyle = gr; g.fillRect(0, 0, 360, 192);
    const band = g.createLinearGradient(0, 0, 360, 0);
    band.addColorStop(0, 'rgba(255,209,102,0.3)'); band.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = band; g.fillRect(0, 0, 360, 192);
    const t = performance.now();
    const slamming = Math.floor(t / 80) % 2 === 0;    // 0.08s 极速交替（每秒 6.25 个响头）
    const src = slamming ? down : up;
    const iw = src.width || src.naturalWidth || 640, ih = src.height || src.naturalHeight || 480;
    const scale = 186 / ih, dw = iw * scale, dh = ih * scale;
    const cx = 138, by = 188 + (slamming ? 2 : 0);    // 底边锁定不乱跳，砸地微震 2px
    g.drawImage(src._bm || src, cx - dw / 2, by - dh, dw, dh);
    if (slamming) {                                   // 砸地瞬间：额前冲击辐射线 + 迸飞尘土
      const ix = cx - 44, iy = by - 36;
      g.strokeStyle = 'rgba(255,240,190,0.9)'; g.lineWidth = 2;
      for (const [dx1, dy1, dx2, dy2] of [[-12, -16, -24, -26], [0, -18, -2, -32], [-18, -2, -32, -6]]) {
        g.beginPath(); g.moveTo(ix + dx1, iy + dy1); g.lineTo(ix + dx2, iy + dy2); g.stroke();
      }
      g.fillStyle = 'rgba(225,210,178,0.9)';
      const ph = (t / 55) % 1;
      for (let i = 0; i < 6; i++) {
        const a2 = 2.4 + i * 0.32, v2 = (14 + (i % 3) * 14) * (0.55 + ph * 0.7);
        g.fillRect(ix + Math.cos(a2) * v2, iy + Math.sin(a2) * v2 * 0.65, 3.2, 3.2);
      }
    }
    return cv;
  }

  _xianCard() {                                       // 必杀切屏仙人立绘（2026-12-10 用户令「仙人抚我顶，结发授长生」）：素材图 assets/modes/xian.webp 优先，缺图回代码手绘兜底
    this._xnCv = this._xnCv || document.createElement('canvas');
    const cv = this._xnCv;
    if (cv.width !== 360) { cv.width = 360; cv.height = 192; }
    const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 360, 192);
    gr.addColorStop(0, '#1a1c30'); gr.addColorStop(0.55, '#2a2418'); gr.addColorStop(1, '#0b0d16');
    g.fillStyle = gr; g.fillRect(0, 0, 360, 192);
    const band = g.createLinearGradient(0, 0, 360, 0);
    band.addColorStop(0, 'rgba(255,209,102,0.28)'); band.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = band; g.fillRect(0, 0, 360, 192);
    const img = Assets.modeArt && Assets.modeArt.xian;
    if (img) {                                        // 素材轨：立绘钉在左半区，右半区留给金字
      const iw = img.width || img.naturalWidth || 768, ih = img.height || img.naturalHeight || 1024;
      const s = Math.min(150 / iw, 172 / ih), dw = iw * s, dh = ih * s;
      const cx = 96, cy = 94;
      const glow = g.createRadialGradient(cx, cy, 10, cx, cy, 92);
      glow.addColorStop(0, 'rgba(255,225,150,0.42)'); glow.addColorStop(1, 'rgba(255,225,150,0)');
      g.fillStyle = glow; g.fillRect(cx - 96, cy - 96, 192, 192);
      g.drawImage(img, cx - dw / 2, cy - dh / 2 + 6, dw, dh);
      // 手势修正覆盖（仅限站姿候选A，2026-12-10 用户挑B后此块默认不跑）：A的手掌手性三轮拧不过来 → 宽袖盖手+掌下程序金球；B摊掌用户明知收货不盖
      if (Assets.modeArt.xianVariant === 'a') {
        g.lineJoin = 'round';
        g.fillStyle = '#ffffff'; g.strokeStyle = '#20242e'; g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(52, 56);
        g.quadraticCurveTo(37, 60, 34, 75);
        g.quadraticCurveTo(31, 90, 44, 93);
        g.quadraticCurveTo(59, 95, 67, 84);
        g.quadraticCurveTo(73, 71, 69, 58);
        g.closePath(); g.fill(); g.stroke();
        g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 1.5;   // 袖内一道褶
        g.beginPath(); g.moveTo(47, 60); g.quadraticCurveTo(40, 74, 47, 89); g.stroke();
        const ox = 47, oy = 106, or2 = 11;                       // 掌下金球=奇石意象
        const og = g.createRadialGradient(ox - 3, oy - 4, 2, ox, oy, or2);
        og.addColorStop(0, '#fff3b8'); og.addColorStop(0.55, '#ffd166'); og.addColorStop(1, '#e8a81e');
        g.fillStyle = og; g.strokeStyle = '#20242e'; g.lineWidth = 2;
        g.beginPath(); g.arc(ox, oy, or2, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.beginPath(); g.arc(ox - 4, oy - 4, 2.2, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffe98a';
        g.fillRect(ox + 15, oy - 4, 2.5, 2.5); g.fillRect(ox - 17, oy + 9, 2, 2);
      }
      return cv;
    }
    const t = performance.now() / 1000;
    const cx = 92, cy = 88 + Math.sin(t * 1.6) * 4;   // 悬浮呼吸（手绘兜底）
    {   // 背光金晕
      const glow = g.createRadialGradient(cx, cy, 10, cx, cy, 88);
      glow.addColorStop(0, 'rgba(255,225,150,0.42)'); glow.addColorStop(1, 'rgba(255,225,150,0)');
      g.fillStyle = glow; g.fillRect(cx - 92, cy - 92, 184, 184);
    }
    g.lineJoin = 'round'; g.lineWidth = 2.5; g.strokeStyle = '#2a2418';
    g.fillStyle = '#efe6d2';                          // 宽袖白袍
    g.beginPath();
    g.moveTo(cx, cy - 20);
    g.bezierCurveTo(cx - 42, cy - 12, cx - 52, cy + 28, cx - 56, cy + 76);
    g.quadraticCurveTo(cx - 20, cy + 88, cx + 6, cy + 84);
    g.quadraticCurveTo(cx + 40, cy + 74, cx + 42, cy + 4);
    g.quadraticCurveTo(cx + 28, cy - 18, cx, cy - 20);
    g.fill(); g.stroke();
    g.fillStyle = '#d9b45a';                          // 金绦腰带
    g.fillRect(cx - 24, cy + 26, 54, 7); g.strokeRect(cx - 24, cy + 26, 54, 7);
    g.fillStyle = '#efe6d2';                          // 抚顶的右手：袖中伸出掌心朝下
    g.beginPath();
    g.moveTo(cx + 16, cy + 6);
    g.quadraticCurveTo(cx + 56, cy + 14, cx + 66, cy + 44);
    g.quadraticCurveTo(cx + 69, cy + 53, cx + 58, cy + 53);
    g.quadraticCurveTo(cx + 42, cy + 49, cx + 28, cy + 32);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#f2d8b0';                          // 头
    g.beginPath(); g.arc(cx, cy - 36, 15, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#3a3450';                          // 发髻
    g.beginPath(); g.arc(cx, cy - 54, 7, 0, Math.PI * 2); g.fill(); g.stroke();
    g.strokeStyle = '#8a6a3a'; g.lineWidth = 3;       // 木簪
    g.beginPath(); g.moveTo(cx - 12, cy - 56); g.lineTo(cx + 13, cy - 59); g.stroke();
    g.strokeStyle = '#2a2418'; g.lineWidth = 2.5;
    g.fillStyle = '#f5f2ea';                          // 长须垂胸
    g.beginPath();
    g.moveTo(cx - 9, cy - 31);
    g.quadraticCurveTo(cx - 13, cy + 6, cx - 4, cy + 32);
    g.lineTo(cx + 4, cy + 32);
    g.quadraticCurveTo(cx + 13, cy + 6, cx + 9, cy - 31);
    g.closePath(); g.fill();
    g.lineWidth = 1.8;                                // 合目长眉（睡仙相）
    g.beginPath(); g.arc(cx - 6, cy - 38, 3.2, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    g.beginPath(); g.arc(cx + 6, cy - 38, 3.2, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    g.fillStyle = 'rgba(255,225,150,0.9)';            // 环身金屑
    for (let i = 0; i < 8; i++) {
      const a = t * (0.6 + i * 0.11) + i * 2.3, rr = 62 + (i % 3) * 15;
      g.fillRect(cx + Math.cos(a) * rr, cy - 12 + Math.sin(a * 0.9) * rr * 0.55, 2.6, 2.6);
    }
    return cv;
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

  // 玄冰减速（道士·凝霜 / 冰符普攻）：命中挂减速，蓝菱标可见
  _chill(m, forceMult) {
    const r = Rogue.run;
    const mult = forceMult || Talents.chillMult(r);
    if (mult >= 1 || !m || m.hp <= 0) return;
    m.chill = { t: 1.5 + 0.4 * Talents.count(r, 36), mult };   // 凝气（批3新卡36）：符击减速更久（+0.4秒/层，新 id 不受 30-35 红线约束）
    if (!m._chilled) { this.float('缓', '#6ab4f0', m.x, m.y - 40, 11); m._chilled = true; }
  }

  // 冰爆（功法）碎裂炸一圈（批1-4：抽出共用块——定身结束照旧炸，减速结束同炸=转职前冰爆不再空转；复用原值 0.8×攻/60px）
  _iceBlast(m) {
    const r = Rogue.run;
    this._fireFx(m.x, m.y, 60);
    for (const t of this.mobs.slice()) {            // slice 快照：连锁击杀中途 filter 重赋值不踩空（2026-12-11 快照遍历守卫同款）
      if (t !== m && !t.dead && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= 60)
        this._dealDamage(t, Math.round(Talents.atk(r) * 0.8 * this._outMult()), '冰爆');
    }
  }

  // 点燃灼烧：0.5s 跳一次火伤（余烬+朱砂延时、燃魂增伤、天师叠层），挂机折损同步生效
  _ignite(m, mult) {
    const r = Rogue.run;
    const stacks = m.burn ? Math.min(1 + Math.floor(Talents.stack(r, 35)), (m.burn.stacks || 1) + 1) : 1;   // 天师：叠层上限随深度
    m.burn = {
      stacks,
      t: CONFIG.BATTLE.BURN_TURNS + Talents.stack(r, 32),   // 余烬改事件收益后不再偷偷加灼烧时长（2026-12-10 修卡面外残留）
      tick: 0.5,
      dmg: Math.max(1, Math.round(Talents.atk(r) * 0.15 * mult * (1 + 0.3 * Talents.stack(r, 31)) * stacks)),
    };
    this._spark(m.x, m.y - 14, '#ff7043', 3, 35);
    if (stacks > 1) this.float(`灼烧×${stacks}`, '#ff9f6b', m.x, m.y - 38, 11);
  }

  // 条件buff收集（显示用）：魂=积魂 / 怒=血怒 / 骨=妖骨 / 疾=杀阵 / 护=无敌（护盾层数 2026-12-02 改文字标在命的下一行，不再占格）
  _buffList(r) {
    const out = [], now = performance.now();
    if (r.branch1 === 'gui') out.push({ k: '魂' + (r._guiSouls || ''), c: '#9be8d8' });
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
    if (m.dead) return;                               // 尸体闸：已结账的妖不吃任何来源的连锁伤害（2026-12-11 守卫单点收口：灼烧跳血/焰灵/鬼火/落雷/溅射/剑芒统一被闸住，防重复进 _killMob 多计击杀）
    const r = Rogue.run;
    if (m.beauty && this._tianguAlive() > 0) {        // 天狗护主：天狗没清光，赢家免伤免状态（2026-12-09 用户拍「必须击杀所有天狗才能伤害到boss」）
      if ((m._tipAt || 0) < performance.now()) {
        m._tipAt = performance.now() + 1200;
        this.float('天狗护主 - 先清天狗', '#ffd166', m.x, m.y - 44, 12);
      }
      this._spark(m.x, m.y - 14, '#ffd166', 4, 40);   // 金光挡下的轻反馈
      return;
    }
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
    // 冻住的妖挨打×1.5 退役（2026-12-10 用户拍改暴击向）：冻住改为更容易被暴击，暴击率 +30% 在普攻/技能两处滚点加成
    if (m.shieldT > 0 && !pierceAll && Talents.count(r, 41) === 0) dmg = Math.round(dmg * 0.5);   // 妖盾：盾卫所护减伤50%（破军星无视；攻击形式批41破盾：玩家攻击对带盾妖无视妖盾直扣本体——2026-12-11 拍板）
    if (m.def && !pierceAll) dmg = Math.round(dmg * (1 - m.def));   // 军衔防御：妖/精级自带减伤（破军星无视一切减伤）
    const mh = Talents.maxHp(r), hpPct = mh ? r.hp / mh : 1;
    // ---- 奇功伤害层（源状态×目标状态；燃血/破釜/搏命/黄泉/摄魂/妖潮/寒髓/迅雷） ----
    if (Events.has(r, 'ranxue')) dmg *= 1.3;
    if (Events.has(r, 'pofu') && hpPct >= 1) dmg *= 1.5;
    if (Events.has(r, 'gudu') && hpPct < 0.4) dmg *= 1.3;
    if (Events.has(r, 'huangquan') && hpPct < 0.2) dmg *= 1.5;
    if (Events.has(r, 'huangquan') && hpPct > 0.8) dmg *= 0.5;   // 黄泉逆行上半句兑现（批1-3）：「寿命高于80%伤害-50%」——卡面（events.js:34）写了全库无消费的白捡代价，双刃从白拿变真双刃
    if (Events.has(r, 'shezhao') && r._sheZhaoT && performance.now() - r._sheZhaoT < 1500) dmg *= 1.2;
    if (Events.has(r, 'yaochao')) dmg *= 1 + Math.min(0.45, 0.03 * (this._yaochao || 0));
    if (Events.has(r, 'hansui') && m.chill) dmg *= 1.25;
    if (Talents.count(r, 84) > 0 && (m.chill || m.frozen)) dmg *= 1.2;   // 凛冬（批3新卡84）：对减速或冻结的妖伤害+20%（与寒髓独立叠乘）
    if (r._awakened && r._awakened.ming && hpPct < 0.3) dmg *= 1.25;      // 向死而生（命道觉醒，批3）：寿命<30% 伤害+25%（阈值族对齐妖骨 30%/血怒 50%；2026-12-11 拍板：慢侧超带剂量不足 20→25）
    if (Events.has(r, 'xunlei')) dmg *= 0.8;
    dmg = Math.round(dmg);
    m.hp -= dmg; m.flash = 1;
    // 击退：沿受击方向弹开一小段
    const d = U.dist(this.px, this.py, m.x, m.y) || 1;
    const kb = m.boss || m.miniboss ? 3 : 6;
    m.x = U.clamp(m.x + (m.x - this.px) / d * kb, 12, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 12);
    m.y = U.clamp(m.y + (m.y - this.py) / d * kb, this.mapY + 14, this.mapY + this.MH - 10);
    this._spark(m.x, m.y - 14, '#fff3c4', 6, 55);
    if (!label && m.buff === 'tough' && !pierceAll && Talents.armorPierce(r)) label = '破甲';   // 破甲命中标注（2026-12-10 拍板）：破甲天赋穿掉高防减伤的这一刀，浮字带标签（走现成 label 管线；破军星 origin 的全穿不冒领）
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
    {   // 攻击形式九件·主刀乘区（2026-12-11 拍板）：连击=连着打同一只妖每刀+10%×连击数最多5层（换目标重数，房上记 _comboRef/_comboN）；
      // 以毒攻毒=对带毒的妖伤害+20%（只乘主刀这一刀）
      const AF = CONFIG.ATTACK_FORMS;
      if (Talents.count(r, 77) > 0) {
        if (this._comboRef === m) this._comboN = Math.min((this._comboN || 1) + 1, AF.COMBO_CAP + 1);
        else { this._comboRef = m; this._comboN = 1; }
        dmg *= 1 + AF.COMBO_STEP * Talents.count(r, 77) * Math.min(this._comboN - 1, AF.COMBO_CAP);
      }
      if (m.poison && Talents.count(r, 78) > 0) dmg *= AF.DUPU_BONUS;
    }
    let crit = false;
    {   // 普攻暴击率：雷符 15% 常驻；打冻住的妖再 +30%（2026-12-10 用户拍「冰符命中冰冻，更容易受到暴击伤害」=改暴击向，替掉旧冻伤×1.5）
      const critC = (r.branch1 === 'fu' && r.branch2 === 'tianshi' ? 0.15 : 0) + (m.frozen ? 0.3 : 0);
      if (critC > 0 && Math.random() < critC) { dmg *= 2; crit = true; }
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
    SkillFx.play(r.branch2 === 'tianshi' ? 'atk_tianshi' : 'atk_taoist', this, { m, aim });   // 普攻特效走 SkillFx 独立条目（改特效不碰逻辑）
    {   // 命中即染色（2026-12-09 用户拍「所有颜色只要心法符选了就染色」）：转职前选了对应符系心法，普攻命中就挂真状态；
      // 二转后普攻自带流派元素（下方 FU_HIT）不再重复上账；什么都没选才闪符纸金短染（打中感）
      if (!r.branch2) {
        const burnLine = Talents.count(r, 31) + Talents.count(r, 32) + Talents.count(r, 34) + Talents.count(r, 35) > 0;   // 灼烧族：燃魂/朱砂/焰灵/天师
        const chillLine = Talents.count(r, 30) > 0;                                                                      // 凝霜：卡面原话「符击减速妖物1.5秒」——普攻从今天起真兑现
        const thunderLine = Talents.count(r, 33) > 0;                                                                    // 五雷：紫染短标（落雷照旧只走撒火符 20%）
        if (burnLine && m.hp > 0) this._ignite(m, mult);
        if (chillLine && m.hp > 0) this._chill(m);
        if (thunderLine) m._eleTint = { c: '#c8a2ff', t: 0.4 };
        if (!burnLine && !chillLine && !thunderLine) m._eleTint = { c: '#ffd166', t: 0.3 };
      }
    }
    this._dealDamage(m, dmg);
    // ---- 攻击形式九件·普攻主刀直击段（2026-12-11 拍板落码）：只认主刀这一刀——连刃追击/溅射/剑芒/罡风/毒 tick 都不叠印不附伤 ----
    {   // 烙印叠印（印满3层炸一圈）→ 刮骨附伤（寿命上限2%，妖王守关全额）→ 以毒攻毒附毒（3秒每秒掉血）→ 斩杀处决（寿命低于20%）
      const AF = CONFIG.ATTACK_FORMS;
      if (m.hp > 0 && !m.dead) {
        if (Talents.count(r, 76) > 0) this._brandHit(m);
        if (m.hp > 0 && Talents.count(r, 40) > 0) this._guaguHit(m);
        if (m.hp > 0 && Talents.count(r, 78) > 0)
          m.poison = { t: AF.DUPU_T, dps: Math.max(1, Math.round(Talents.atk(r) * AF.DUPU_DPS)) };   // 复用 m.poison 状态（蚀骨蛊同款）
        if (m.hp > 0 && Talents.count(r, 39) > 0) this._tryExec(m);
      }
    }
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
      if (r.branch2 === 'tianshi') { this._thunderFx(m); m._eleTint = { c: '#c8a2ff', t: 0.4 }; }   // 雷符普攻：天雷直落（无符纸）+ 紫染短标
    }
    // （2026-12-01 清：此处旧「ranged 点燃/凝霜」段引用了不存在的变量，每次普攻炸一帧更新——点燃/凝霜已由上方 FU_HIT 按流派接管）
    const renOn = !!(r._awakened && r._awakened.ren);   // 剑意（刃道觉醒，批3）：溅射/追击/剑芒互为触发源（原先 11 件全孤立乘区零协同）
    const sp = Talents.splashMult(r);
    // 连刃：概率追击一段（剑意：被溅射过的妖本波追击率+50%——标记由溅射圈/剑芒弹射两处落；2026-12-11 拍板：剑意 755.7s 独占 <800s 红线，翻倍降为+50%）
    if (m.hp > 0 && Math.random() < 0.1 * Talents.count(r, 19) * (renOn && m._renSplashWave === r.wave ? 1.5 : 1)) {
      this._dealDamage(m, Math.round(dmg * 0.6));
      this.float('连刃！', '#ffe66d', m.x, m.y - 42, 11);
      if (renOn && sp > 0) this._renSplash(m, Math.round(dmg * 0.6 * sp));   // 剑意：追击触发溅射（互为触发源=触发既有溅射效果，以追击伤害为基数把圈再走一遍；无溅射天赋则无事可触发）
    }
    // 溅射天赋（剑意觉醒后：命中者带「本波被溅射」标记）
    if (sp > 0) this._renSplash(m, Math.round(dmg * sp));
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
        if (renOn && best.hp > 0) best._renSplashWave = r.wave;   // 剑意：剑芒弹射目标同吃溅射标记（本波追击率+50%同享=互为触发源）
      }
    }
    // 攻击形式九件·传播段（2026-12-11 拍板）：剑气=主目标身后一条线（垂距<22px）40%；顺劈=前方约90°扇形 30%×层数。基数=主刀最终伤（吃乘区/暴击同源）；
    // 主刀已把妖打死的不再传播（与尸闸同口径：m 已结账，传播无意义）
    if (m.hp > 0) {
      if (Talents.count(r, 79) > 0) this._jianqi(m, dmg, rng);
      if (Talents.count(r, 37) > 0) this._shunpi(m, dmg, rng);
    }
  }

  // 溅射圈（普攻主刀 + 剑意追击触发共用；60px 内每只吃同额伤害）：
  // 剑意觉醒后命中者带 _renSplashWave 标记=「本波被溅射过」，是该妖连刃追击率+50%的判据（2026-12-10 拍板：溅射归属连线剑芒同款细白线）
  _renSplash(m, dmg) {
    const r = Rogue.run;
    for (const t of this.mobs) {
      if (t !== m && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) < 60) {
        this._lineFx(m.x, m.y - 12, t.x, t.y - 12, '#e6eaf4', 0.15);
        this._dealDamage(t, dmg);
        t._renSplashWave = r.wave;
      }
    }
  }

  // ---- 攻击形式九件（2026-12-11 拍板落码，常数全挂 CONFIG.ATTACK_FORMS） ----

  // 烙印（76·紫）：命中叠1层印（按妖记 _brandN），印满3层当场炸一圈（1.5倍攻）——爆炸也是玩家来源（走 _dealDamage 全乘区+挂刮骨），
  // 圈内清印（含被炸到的）。叠印只在普攻主刀/技能直接命中两处调本函数；罡风 tick/毒 tick 不叠印（拍板）
  _brandHit(m) {
    const r = Rogue.run;
    if (!m || m.dead || m.hp <= 0) return;
    m._brandN = (m._brandN || 0) + 1;
    if (m._brandN < CONFIG.ATTACK_FORMS.BRAND_N) { this._spark(m.x, m.y - 14, '#c8a2ff', 2, 24); return; }
    const AF = CONFIG.ATTACK_FORMS, rad = AF.BRAND_RAD;
    this._fireFx(m.x, m.y, rad);
    this._ringFx(m.x, m.y - 12, '#c8a2ff', rad * 2.2, 0.35);
    this.shake = Math.max(this.shake || 0, 2);
    for (const t of this.mobs.slice()) {
      if (U.dist(t.x, t.y, m.x, m.y) > rad) continue;
      t._brandN = 0;                                // 圈内清印（含被炸到的）
      if (t.dead || t.hp <= 0) continue;
      this._dealDamage(t, Math.round(Talents.atk(r) * AF.BRAND_MULT), '烙印');
      if (t.hp > 0 && Talents.count(r, 40) > 0) this._guaguHit(t);   // 引爆也附带刮骨的2%（成稿§4.1 协同）
    }
  }

  // 刮骨（40·蓝）：攻击附带妖寿命上限2%的额外伤害——普攻主刀/技能直接命中/烙印爆炸三处调；妖王/守关全额（拍板：不减半）
  _guaguHit(m) {
    if (!m || m.dead || m.hp <= 0) return;
    this._dealDamage(m, Math.max(1, Math.round(m.maxHp * CONFIG.ATTACK_FORMS.GG_PCT)), '刮骨');
  }

  // 以毒攻毒（78·紫）的附毒在 _attackMob 主刀段直写 m.poison（复用蚀骨蛊状态），无独立函数

  // 斩杀（39·紫·财道）：普攻主刀命中时寿命低于20%的普通妖直接处决（走 _killMob 击杀链照走）；妖王（variant 'boss'）与守关精英（miniboss）不吃——终关必须真打（拍板）。
  // 功德+30% 走 run 级旗标 _execKill，由 Rogue.gainKill 一次性消费（旗标只罩这一刀，_killMob 内部连锁击杀不吃）
  _tryExec(m) {
    const r = Rogue.run;
    if (!m || m.dead || m.hp <= 0 || m.boss || m.miniboss) return;
    if (m.hp >= m.maxHp * CONFIG.ATTACK_FORMS.EXEC_HP) return;
    this.float('直接斩杀！', '#ff6b81', m.x, m.y - 46, 13);
    r._execKill = true;
    try { this._killMob(m); } finally { r._execKill = false; }
  }

  // 剑气（79·蓝）：沿主角→主目标射线延伸，垂距<22px 且位于主目标身旁或身后的其余妖吃40%主刀伤
  _jianqi(m, dmg, rng) {
    const dx = m.x - this.px, dy = m.y - this.py;
    const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    const AF = CONFIG.ATTACK_FORMS;
    for (const t of this.mobs) {
      if (t === m || t.hp <= 0 || t.dead) continue;
      const tx = t.x - this.px, ty = t.y - this.py;
      const proj = tx * ux + ty * uy;               // 沿射线投影：主目标身旁（≈L）或身后（>L）才算贯穿，身前不吃
      if (proj < L - 14) continue;
      if (Math.abs(tx * -uy + ty * ux) >= AF.JQ_PERP) continue;   // 垂距
      this._lineFx(m.x, m.y - 12, t.x, t.y - 12, '#e6eaf4', 0.15);
      this._dealDamage(t, Math.round(dmg * AF.JQ_MULT), '剑气');
    }
  }

  // 顺劈（37·白）：主目标前方约90°扇形（顶点=主角，朝向=主角→主目标，半径=普攻范围）内其余妖吃30%×层数
  _shunpi(m, dmg, rng) {
    const r = Rogue.run;
    const dx = m.x - this.px, dy = m.y - this.py;
    const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    const AF = CONFIG.ATTACK_FORMS, cosHalf = Math.cos(AF.SP_HALF_ANGLE);
    for (const t of this.mobs) {
      if (t === m || t.hp <= 0 || t.dead) continue;
      const tx = t.x - this.px, ty = t.y - this.py;
      const d = Math.hypot(tx, ty);
      if (d > rng || d < 1) continue;               // 半径=普攻范围
      if ((tx * ux + ty * uy) / d < cosHalf) continue;   // 与朝向夹角超过45°=扇外
      this._spark(t.x, t.y - 12, '#ffd166', 3, 30);
      this._dealDamage(t, Math.round(dmg * AF.SP_MULT * Talents.count(r, 37)), '顺劈');
    }
  }

  // 罡风（38·紫·命道）：周身妖每秒受0.5倍攻——tick 正常走 _dealDamage（击杀链照走）但不叠烙印（拍板）。
  // 战斗态每帧累计，满1秒结算一跳（本函数由 update() 战斗段调用）
  _gangwindTick(dt) {
    const r = Rogue.run;
    if (!r || this.state !== 'fight' || Talents.count(r, 38) === 0) return;
    this._gangT = (this._gangT || 0) + dt;
    if (this._gangT < CONFIG.ATTACK_FORMS.GW_SEC) return;
    this._gangT -= CONFIG.ATTACK_FORMS.GW_SEC;
    const AF = CONFIG.ATTACK_FORMS;
    for (const t of this.mobs.slice()) {
      if (!t.dead && t.hp > 0 && U.dist(t.x, t.y, this.px, this.py) <= AF.GW_RAD)
        this._dealDamage(t, Math.round(Talents.atk(r) * AF.GW_MULT), '罡风');
    }
  }

  _swingFx(aim) {
    this.swingA0 = aim - 1.25; this.swingA1 = aim + 1.25;
    this.swingT = 0.22;
  }

  // 调试面板动作（2026-12-09 用户拍「增加个调试模式」）：状态/转职/资源一键上账，验特效不用真玩一局
  _dbgAct(bid) {
    if (!Main._dbg) return;
    const r = Rogue.run;
    const { m } = this._nearestMob();
    if (bid === 'dbg_fire' && m) this._ignite(m, 1);                     // 附火：灼烧红染
    else if (bid === 'dbg_ice' && m) { this._chill(m, 0.6); this._freeze(m, 1.2); }   // 附冰：减速蓝染+定身
    else if (bid === 'dbg_poison' && m) m.poison = { t: 6, dps: 2 };     // 附毒：蚀毒绿染
    else if (bid === 'dbg_thunder' && m) { this._thunderFx(m); m._eleTint = { c: '#c8a2ff', t: 0.4 }; }   // 附雷：紫染短标
    else if (bid === 'dbg_branch') {                                     // 转职循环：初始→一转符修→龙虎→天师→北冥→一转鬼仙→僵尸道长→纸匠→养鬼人
      const seq = [
        [null, null, '转职前'],
        ['fu', null, '一转·符修'],
        ['fu', 'longhu', '二转·火符·龙虎'],
        ['fu', 'tianshi', '二转·雷符·天师'],
        ['fu', 'beiming', '二转·冰符·北冥'],
        ['gui', null, '一转·鬼仙'],
        ['gui', 'jiangshi', '二转·僵尸道长'],
        ['gui', 'zhiren', '二转·纸匠'],
        ['gui', 'yanggui', '二转·养鬼人'],
      ];
      const cur = seq.findIndex(([b1, b2]) => (r.branch1 || null) === b1 && (r.branch2 || null) === b2);
      const [b1, b2, lb] = seq[(cur + 1) % seq.length];
      r.branch1 = b1; r.branch2 = b2;
      if (b1 === 'gui' && !this.minions.some(m2 => m2.kind === 'ghost')) {
        this.minions.push(this._makeMinion('ghost', 1, b2 === 'yanggui' ? '冤魂' : '幽灵'));
      }
      this.float('调试：' + lb, '#9aa0b5', this.px, this.py - 60, 11);
    }
    else if (bid === 'dbg_shenli') r.shenli = Rogue.shenliCap(r);   // 灵力满
    else if (bid === 'dbg_lv') { r.lv++; r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + CONFIG.ROGUE.SHENLI_CAP_PER_LV); this.float('调试：Lv.' + r.lv, '#9aa0b5', this.px, this.py - 60, 11); }   // 升级（闪身步冷却/灵力上限跟着等级走）
    else if (bid === 'dbg_wipe') [...this.mobs].forEach(m2 => { if (m2.hp > 0) { m2.hp = 0; this._killMob(m2); } });   // 清场：直进下一波
    else if (bid === 'dbg_heal') r.hp = Talents.maxHp(r);                // 回满
    else if (bid === 'dbg_dash') { this._dashCd = 0; this._dashReadyT = 0.35; }   // 闪身步就绪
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
  _castSkill(mult, center, opts = {}) {
    const r = Rogue.run;
    const manual = !!opts.manual;                    // 长按放的（onHold）；缺省=自动放
    // 技能一次 10 灵力（2026-12-03 用户定「一次10灵力」）：手动自动一个价，三种人物通用；冷却只管自动放的节奏，长按不等冷却。
    // 落空不收钱（照旧），真放出去才扣
    const sc = CONFIG.ROGUE.SKILL_SHENLI;
    this._skillFail = null;
    if (sc && r.shenli < sc) {                                  // 灵力不够：哑火
      if (!manual) this.skillCd = Math.max(this.skillCd, 0.5);   // 自动放：半秒后再试；不吭声（2026-12-05 用户拍：自动放失败不飘字——战斗里灵力常年不够 10，三秒一句飘成刷屏，老周第 10 轮「满屏飘，出戏」）
      if (manual && !(this._shenliTipT > 0)) { this._shenliTipT = 3; this.float('灵力不够 - 技能哑火', '#9aa0b5', 180, this.mapY + 100, 11); }   // 只有长按手放才报这一句，三秒内不重复
      this._skillFail = 'shenli';                               // 长按路径据此只报这一句，不再喊「范围里没妖」
      return false;
    }
    if (r.branch1 === 'gui') {
      const ok = this._castGui(mult);
      if (ok) {
        if (sc) r.shenli -= sc;                                 // 鬼仙技能同样吃灵力：召出去了才扣
        this.invuln = Math.max(this.invuln, CONFIG.PLAYER.DASH_IFRAME);   // 鬼仙施法收招保护（无定格，给 0.45s）
      }
      return ok;
    }
    const S = this._fuSkill(r);
    if (this.skillCd > 0 && !manual) return false;     // 自动放要等冷却；长按不等（上面已经按「不等冷却」收过灵力）
    const dmgM = mult * (1 + 0.2 * Talents.count(r, 42))       // 敕令：技能伤害+20%
      * ((r._awakened && r._awakened.dun && (r.shield || 0) > 0) ? 1.2 : 1);   // 以盾为刃（盾道觉醒，批3）：盾存续时技能伤+20%（金身残照扩到技能；普攻侧 room.js 金身残照原样不动）
    const radM = 1 + 0.25 * Talents.count(r, 43);               // 符阵：范围+25%
    const cdM = Talents.count(r, 44) ? 0.75 : 1;                // 万法归一：冷却-25%
    {   // 撒火符=周身爆一圈（2026-12-03 用户定）：以主角为中心——普通妖必死、精英/守关/妖王只掉一截。
      // 定格引爆（2026-12-08 用户拍「放技能所有怪物定格，然后周围一圈怪物被消灭」）：出手先全场冻结 0.55 秒
      //（符纸飞出+蓄力环走完，全场停摆只剩特效），定格到点一圈炸开结账——伤害账全在 _skillDetonate
      const cx = this.px, cy = this.py;
      const rad = S.radius * radM * (Events.has(r, 'sanwei') ? 1.4 : 1);   // 三昧真火：范围+40%
      const hitList = [];
      for (const t of this.mobs) {
        if (t.hp > 0 && U.dist(t.x, t.y, cx, cy) <= rad) hitList.push(t);
      }
      if (!hitList.length) {
        if (manual) {                               // 手动落空：脚底闪一圈算反馈，不收灵力
          this._ringFx(cx, cy, '#c8a2ff', rad, 0.4);
          this.float('落空', '#9aa0b5', cx, cy - 30, 11);
          Sfx.play('atk');
          return true;
        }
        return false;                               // 自动空放：无声失败
      }
      Sfx.play('skill');
      if (r.branch2 === 'tianshi') SkillFx.play('skill_taoist_tianshi', this, { cx, cy, rad });   // 五雷正法：起手蓄力白环
      else SkillFx.play('skill_taoist', this, { cx, cy, rad, branch2: r.branch2 });   // 起手：符纸齐飞+蓄力环
      // 起手升腾烈焰火舌（在定格黑幕中照亮主角周身，2026-12-09 用户拍）
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12 + Math.random() * 0.25, rr = 14 + Math.random() * 26;
        this.parts.push({
          flame: true, x: cx + Math.cos(a) * rr, y: cy - 6 + Math.sin(a) * rr * 0.55,
          vx: Math.cos(a) * 18, vy: -35 - Math.random() * 45,
          t: 0, dur: 0.85 + Math.random() * 0.18,
          color: i % 3 === 0 ? '#fff2b2' : (i % 2 === 0 ? '#ff9f43' : '#ff5232'), size: 4.5 + Math.random() * 3,
        });
      }
      this.shake = Math.max(this.shake || 0, 2.5);
      this._castGlowT = 1.20;                         // 屏幕变暗聚光灯：定格 0.95s + 爆后 0.25s 渐散
      this._castTitleT = 2.00;                        // 古风楷体大字演出时长：进场 0.16s + 稳停 1.49s + 淡出 0.35s（2026-12-09 用户拍：拉长至一眼看清）
      this._castTitleTxt = r.mode === 'whale' ? '仙生，易如反掌' : r.mode === 'lever' ? '会赢的' : '看好，这爆炸会很帅';   // 大字台词按人物分流（2026-12-09 用户拍：仙二代「仙生，易如反掌」/邪修技能名「会赢的」）
      if (manual) this._skillCutT = 2.00;             // 手动放才切立绘：快滑入 0.22s + 稳停 1.46s + 滑出 0.32s（看得清动作与表情）
      if (sc) r.shenli -= sc;                         // 灵力账：真放出去了才扣（落空免扣）
      this.invuln = Math.max(this.invuln, CONFIG.PLAYER.SKILL_IFRAME);   // 放技能无敌帧：1.40s 覆盖 0.95s 定格时停 + 0.45s 收招保护
      this._skillStopT = 0.95;                        // 定格时停时长：0.95 秒（妖物/弹幕/玩家全停，有充足时间看清立绘与大字）
      this._skillBlast = { mult, dmgM, rad, S, hitList, cx, cy };
      if (Events.has(r, 'yushuang')) this._yushuangReady = true;   // 余霜：技能命中后下一普攻+50%
      this.skillCd = S.cd * Talents.cdMult(r) * cdM * (Events.has(r, 'sanwei') ? 1.3 : 1);   // 三昧代价：冷却+30%
      return true;
    }
  }

  // 定格结束的引爆帧（2026-12-08/09 用户拍）：强闪光 + 环状烈焰大爆 + 冲击波 + 强震屏，圈内妖物当场清算
  _skillDetonate() {
    const b = this._skillBlast;
    this._skillBlast = null;
    if (!b) return;
    const r = Rogue.run;
    const { mult, dmgM, rad, S, hitList, cx, cy } = b;
    this._fireFx(cx, cy, Math.round(rad * 1.15), 24);
    // 周围一圈 8 团烈焰环爆 + 14 道升腾火舌（配得上「这爆炸会很帅」）
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8 + 0.2;
      this._fireFx(cx + Math.cos(a) * rad * 0.68, cy + Math.sin(a) * rad * 0.56, Math.round(rad * 0.48), 6);
    }
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14, rr = 12 + Math.random() * rad * 0.75;
      this.parts.push({
        flame: true, x: cx + Math.cos(a) * rr, y: cy - 4 + Math.sin(a) * rr * 0.6,
        vx: Math.cos(a) * (35 + Math.random() * 55), vy: -55 - Math.random() * 75,
        t: 0, dur: 0.48 + Math.random() * 0.22,
        color: i % 3 === 0 ? '#fff5c0' : (i % 2 === 0 ? '#ff9f43' : '#ff4d2e'), size: 5.5 + Math.random() * 4,
      });
    }
    this._ringFx(cx, cy - 10, r.branch2 === 'beiming' ? '#6ab4f0' : '#ff4d2e', rad * 1.55, 0.42, '#ffd166');
    this._ringFx(cx, cy - 10, '#ffd166', rad * 1.22, 0.34);
    this._ringFx(cx, cy - 10, '#fff8dc', rad * 0.88, 0.24);
    this._spark(cx, cy - 12, '#ffd166', 18, 120);
    this._spark(cx, cy - 12, '#ff5c33', 16, 140);
    this._blastFlash = 0.42;                          // 全屏暖白强闪光一瞬
    this.shake = Math.max(this.shake || 0, 10);       // 引爆强震屏
    if (r.branch2 === 'tianshi') this._thunderFx({ x: cx, y: cy });   // 天师：引爆帧天雷砸落
    let live = hitList.filter(t => !t.dead && t.hp > 0);   // 引爆前的活体快照（!t.dead 兜底：施法与引爆之间已被别的来源结账的尸不再进伤害圈）
    this._skillSlLeft = Talents.skillKillCap(r);      // 本次技能击杀回灵上限：防邪修怪海一发回满灵力无限连放（2026-12-09 用户拍）；
    // 帽阶梯四态（讨论稿 2.1）：5 底盘 → +2 术道觉醒前台阶 → +5 满溢（相对写法）→ 法力洪流觉醒×2（乘当前值）——公式在 Talents.skillKillCap
    try {
      for (const t of live) {
        const capM = (t.boss || t.miniboss || t.elite) ? 2.5 : 3.0;   // 技能伤害有上限（普通妖 3.6×攻 / 大块头 3.0×攻，取消无视血量一炸必死）
        let dmg = Math.round(Talents.atk(r) * S.mult * dmgM * capM);
        if (t.poison && Talents.count(r, 78) > 0) dmg = Math.round(dmg * CONFIG.ATTACK_FORMS.DUPU_BONUS);   // 以毒攻毒（攻击形式批78）：对带毒的妖伤害+20%（技能直接命中处——拍板两处乘区之一）
        dmg = this._rollCrit(dmg, (S.crit || 0) + 0.15 * Talents.count(r, 83) + (t.frozen ? 0.3 : 0), t);   // 符爆（批2新卡83）：技能暴击+15%（天师二转 crit 叠至 35%，量纲内不封顶；2026-12-11 拍板：技能线满配 825.4s 快侧超带13%，20→15）；冻住的妖更容易被暴击：+30%（2026-12-10 用户拍改暴击向）
        this._dealDamage(t, dmg, '');   // 不再在伤害飘字前挂「撒火符」（2026-12-09 用户拍去掉撒火符）
        this._schoolFx(t);
        {   // 攻击形式九件·技能直接命中段（2026-12-11 拍板）：烙印叠印（印满3层炸一圈）/刮骨附伤——只认主爆圈这一跳，散符/落雷/雷链不叠
          if (t.hp > 0 && !t.dead) {
            if (Talents.count(r, 76) > 0) this._brandHit(t);
            if (t.hp > 0 && Talents.count(r, 40) > 0) this._guaguHit(t);
          }
        }
        if (t.hp > 0) {
          this._ignite(t, mult);                      // 灼烧：持续跳火伤
          this._chill(t);                             // 凝霜：玄冰减速
          if (S.freeze) this._freeze(t, S.freeze);    // 北冥：冰爆定身
        }
      }
      if (r.branch1 === 'fu') {                         // 符修一转：散符——左右两枚副符齐掷（与主爆同帧结算）
        for (const off of [-60, 60]) {
          const ox = U.clamp(cx + off, 16, CONFIG.ROOM.COLS * CONFIG.ROOM.TILE - 16), oy = cy + U.randInt(-15, 15);
          if (r.branch2 === 'tianshi') this._thunderFx({ x: ox, y: oy });   // 天师副符也是天雷直落
          else this._slipFx(this.px, this.py - 16, ox, oy, 8, SkillFx.tintKey(r));
          this._fireFx(ox, oy, rad * 0.5);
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
        }
        this.float('散符齐掷！', '#ff9f6b', cx, cy - 52, 11);
      }
    } finally {
      this._skillSlLeft = null;
    }
    live = live.filter(t => !t.dead);                 // 引爆结算完把主爆带走的尸剔出活体名单：五雷只砸幸存者（2026-12-11 根修落雷砸尸体多计击杀/功德/灵力/经验）；没活体就不落雷——灵力在技能起手已扣，不退
    if (Talents.count(r, 33) > 0 && live.length && Math.random() < 0.2) {   // 五雷：20% 落雷补一刀
      const bolt = U.pick(live);
      this._lineFx(cx, cy - 40, bolt.x, bolt.y - 12, '#c8a2ff', 0.2);
      bolt._eleTint = { c: '#c8a2ff', t: 0.4 };          // 五雷落点紫染短标（与雷符普攻同款）
      this._dealDamage(bolt, Math.round(Talents.atk(r) * mult * (Talents.count(r, 85) ? 1.5 : 1)), '五雷');   // 雷枢（批3新卡85）：落雷伤害+50%
      this.float('五雷轰顶！', '#c8a2ff', bolt.x, bolt.y - 46, 12);
      if (r._awakened && r._awakened.lei) {            // 雷链（雷道觉醒，批3）：落雷向最近幸存妖弹跳 ×60%，最多 3 跳（补「无连锁雷」断件）
        const hit = new Set([bolt]);
        let cur = bolt;
        for (let j = 0; j < 3; j++) {
          let best = null, bd = 1e9;
          for (const t of live) {
            if (t === cur || hit.has(t) || t.dead || t.hp <= 0) continue;
            const dd = U.dist(t.x, t.y, cur.x, cur.y);
            if (dd < bd) { bd = dd; best = t; }
          }
          if (!best) break;
          hit.add(best);
          this._lineFx(cur.x, cur.y - 12, best.x, best.y - 12, '#c8a2ff', 0.22);
          this._dealDamage(best, Math.round(Talents.atk(r) * mult * 0.6), '雷链');
          cur = best;
        }
      }
    }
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
    } else if (mk === 'yanggui') {                    // 养鬼人·放鬼：常驻幽灵归位回满，积魂化怒攻上浮（上限+120%攻）
      const souls = r._guiSouls || 0;
      let g = this.minions.find(n => n.kind === 'ghost');
      if (!g) {
        g = this._makeMinion('ghost', om, nm);
        g.dur = 0; g._baseAtk = g.atk; g._baseScale = g.scale;
        this._applyGhostLv(g);
        this.minions.push(g);
      }
      g.hp = g.maxHp; g.flash = 0.6;
      if (souls > 0) {
        g._soulBuff = Math.min(1.2, (g._soulBuff || 0) + souls * 0.04);
        this._applyGhostLv(g);
        r._guiSouls = 0;                              // 放鬼泄魂，重新养
      }
      this.float(souls > 0 ? `${nm} - 魂${souls}！` : `${nm}归位`, '#9be8d8', this.px, this.py - 42, 14);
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
      servant: { atk: atk * 0.4, hp: mh * 0.45, spd: 62, rng: 26, ai: 1.0, dur: 0, scale: 1.0, spr: 'mingui_ghost' },
      zombie:  { atk: atk * 0.5, hp: mh * 0.6 * layer, spd: 55, rng: 26, ai: 1.0, dur: 0, scale: 1.15, spr: 'jiangshi_zombie' },
      paper:   { atk: atk * 0.25, hp: mh * 0.15, spd: 88, rng: 24, ai: 0.8, dur: 0, scale: 0.85, spr: 'zhiren_paper' },
      ghost:   { atk: atk * 0.35, hp: mh * 0.4, spd: 95, rng: 28, ai: 0.7, dur: 8, scale: 1.0, spr: 'mingui_ghost' },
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

  _applyGhostLv(g) {                                  // 养鬼人：幽灵按击杀成长（攻/体积/范围；魂怒加成独立保留不覆盖）
    const r = Rogue.run;
    g._baseAtk = g._baseAtk || g.atk;
    g._baseScale = g._baseScale || g.scale;
    if (r.branch2 !== 'yanggui') return;
    const lv = Math.min(5, Math.floor((r._ghostKills || 0) / 12));
    g._lv = lv;
    g.atk = Math.round(g._baseAtk * (1 + 0.25 * lv) * (1 + (g._soulBuff || 0)));
    g.scale = g._baseScale + 0.12 * lv;
    g.rng = Math.min(55, 28 + 5 * lv);
  }

  // 鬼仆AI：扑最近妖物、近身缠斗会被反击掉血
  _updateMinions(dt) {
    const rM = Rogue.run;
    if (rM.branch2 === 'zhiren' && this.state === 'fight') {        // 纸匠：定时产出自爆纸人（每7秒一张，场上上限4）
      this._paperT = (this._paperT || 0) - dt;
      if (this._paperT <= 0 && this.minions.filter(n => n.kind === 'paper').length < 4) {
        this._paperT = 7;
        const n = this._makeMinion('paper', this._outMult(), '自爆纸人');
        this.minions.push(n);
        this.float('自爆纸人', '#e8d9a0', n.x, n.y - 34, 11);
      }
    }
    if (rM.branch1 === 'gui' && this.state === 'fight') {           // 常驻幽灵阵亡补召（6秒归位——鬼仙无普攻，不能没有它）
      const hasG = this.minions.some(n => n.kind === 'ghost');
      if (!hasG) {
        this._ghostT = (this._ghostT ?? 6) - dt;
        if (this._ghostT <= 0) {
          this._ghostT = 6;
          const g = this._makeMinion('ghost', this._outMult(), rM.branch2 === 'yanggui' ? '冤魂' : '幽灵');
          g.dur = 0; this._applyGhostLv(g);
          this.minions.push(g);
          this.float('幽灵归位', '#9be8d8', g.x, g.y - 34, 12);
        }
      } else this._ghostT = 6;
    }
    for (let i = this.minions.length - 1; i >= 0; i--) {
      if (this._ended()) return;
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
          if (n.kind === 'paper') {                     // 自爆纸人：贴身即爆（2026-12-01 用户拍 纸匠）
            SkillFx.play('paper_boom', this, { n });
            for (const t of this.mobs.slice()) if (U.dist(t.x, t.y, n.x, n.y) <= 62) this._dealDamage(t, Math.round(n.atk * 3));
            this.minions.splice(i, 1);
            continue;
          }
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

  // 长按 0.45s 不动：放职业技能（2026-12-03 用户定：以主角为中心爆一圈清小怪，10 灵力一次，落点不再看指尖）
  onHold(x, y) {
    if (this.state !== 'fight') return;
    if (this.idle) this.idle = false;
    // 冷却不再是长按的门槛（只管自动放的节奏），灵力才是：够 10 就放，不够哑火——收钱、报句都在 _castSkill 里
    if (this._castSkill(1, null, { manual: true })) {  // 施法成功：松手不当点按（古风楷体大字「看好，这爆炸会很帅」已统一走 _castTitleT 顶层演出）
      if (Rogue.run._tutorial && Rogue.run._tut) Rogue.run._tut.cast = 1;   // 教学关：放技能练成（落空也算，练的是手势，2026-12-08）
      Main._held = true; return;
    }
    if (this._skillFail === 'shenli') { Main._held = true; return; }   // 灵力不够那句已经飘过了，别再喊「范围里没妖」
    this.float('范围里没妖，技能空放', '#9aa0b5', this.px, this.py - 40, 11);
    Main._held = true;                                // 落空也喊一声（危机时按住没反应最劝退），松手不算点按
  }

  // ---------- 顶栏三个数的说明（2026-12-02 用户令「功德、灵力、战力三个数的说明文案补」）----------
  // 收口（2026-12-03 用户拍）：功德、战力不写说明（「战力就是让玩家看着开心」「功德多玩儿几次也能理解」），点上去没话。
  // 灵力这句全模式通用，逐字是用户的：「使用技能，不是放技能，杀妖回复灵力」
  _numTipText(key) {
    if (key === 'shenli')
      return `使用技能一次花 ${CONFIG.ROGUE.SKILL_SHENLI} 灵力 - 杀妖回复灵力`;
    return null;
  }
  _numAt(x, y) {                                      // 这一下点在哪个数的字框里（_numRects 由 HUD 每帧记）；没句子的数不算
    const R = this._numRects;
    if (!R) return null;
    for (const k of ['merit', 'shenli', 'power']) {
      const b = R[k];
      if (b && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && this._numTipText(k)) return k;
    }
    return null;
  }
  _numTip(key) {                                      // 说明句停在顶栏正下方，3.5 秒慢慢往上挪；颜色跟顶栏上那个数同色，一看知道说的是谁
    const txt = this._numTipText(key);
    if (!txt) return false;
    this.float(txt, { merit: '#ffd166', shenli: '#c8a2ff', power: '#7de89a' }[key], 180, this.mapY + 28, 12, { dur: 3.5, vy: -8 });
    return true;
  }

  // ---------- 触屏操控：点地=走过去 / 点怪=走近自动打 / 滑动=朝向挥砍 ----------
  onTap(x, y) {
    const R = CONFIG.ROOM;
    const bid = UI.hit(x, y);
    if (bid) { this.onClick(x, y); return; }          // 按钮/弹窗优先
    if (this.modal && this.modal.kind === 'bag') {    // 行囊面板点外面=合上（2026-12-18 阿澈第1轮：唯一关闭口是字小的「合上」钮还被看成「台上」，点外面/点底栏都不关=卡「关不掉」十几秒）；面板矩形同 drawBag 的 20,78,320,500，改面板先改两处
      const bx = (CONFIG.LOGICAL_W - 320) / 2, by = 78;
      if (x < bx || x > bx + 320 || y < by || y > by + 500) this.modal = null;
      return;                                         // 面板开着：点里面空白不走路不误关
    }
    {   // 顶栏的数（功德/灵力/战力）：点一下飘一句说明，3 秒内不重复；有句子的数才接这一下，接住了就不算点地走路
      const k = !this.modal && this.state === 'fight' ? this._numAt(x, y) : null;
      if (k) { if (!(this._numTipT > 0)) { this._numTipT = 3; this._numTip(k); } return; }
    }
    {   // 灰着的「必杀」钮（没集满奇石）：点一下告诉他这钮是干什么的，3 秒内不重复（2026-12-02 赵姐盲测，句子用户给）
      const ub = UI.btns.find(b => b.id === 'ultBtn');
      if (ub && !ub.en && !this.modal && x >= ub.x && x <= ub.x + ub.w && y >= ub.y && y <= ub.y + ub.h) {
        if (!(this._ultTipT > 0)) { this._ultTipT = 3; this.float('集齐可使用技能击杀全屏妖怪一次', '#c8a2ff', 180, 566, 12); }
        return;
      }
    }
    if (this.state !== 'fight') return;
    if (this.idle) {                                  // 挂机中点屏：不算接管（防进新房随手点关托管）
      if (!this._idleTapHint) {
        this._idleTapHint = true;
        this.float('挂机中 - 滑动闪身步即接管', '#9aa0b5', this.px, this.py - 40, 11);
      }
      return;
    }
    this.walkTo = {                                   // 点空地：走过去（攻击全自动，走位就是全部操作）
      x: U.clamp(x, 14, CONFIG.ROOM.COLS * R.TILE - 14),
      y: U.clamp(y, this.mapY + this.topPad, this.mapY + this.MH - 6),
    };
  }

  // 翻滚行程配方（onSwipe 与拖动金色箭头共用，2026-12-08 用户拍）：
  // 散修/邪修：起步 66px（原 99px 的 2/3）→ 一转 82.5px(+25%) → 二转 99px(+50%)；仙二代维持 297px 不变；轻功另 ×1.3
  _dashPlan() {
    const r = Rogue.run;
    const qg = Origins.has(r, 'qinggong') ? 1.3 : 1;
    if (r.mode === 'whale') {
      const dur = 0.30 * qg, spd = CONFIG.PLAYER.SPEED * 13.2;
      return { dur, spd, dist: dur * spd };
    }
    const br = r.branch2 ? 1.5 : (r.branch1 ? 1.25 : 1);
    const dur = 0.20 * qg;
    const spd = CONFIG.PLAYER.SPEED * 4.4 * br;
    return { dur, spd, dist: dur * spd };
  }

  // 闪身步冷却（2026-12-08 用户拍）：散修/邪修 3.5s 起手（仙二代 2.0s），每级 ×0.95 缩短，保底 1.2s / 0.8s，再乘命格，再乘宝物·缩地符（2026-12-09 一物一效）
  _dashCdCalc() {
    const r = Rogue.run, P = CONFIG.PLAYER;
    const whale = r.mode === 'whale';
    const base = whale ? P.DASH_CD_WHALE : P.DASH_CD;
    const floor = whale ? P.DASH_CD_WHALE_MIN : P.DASH_CD_MIN;
    const lvScale = Math.pow(P.DASH_CD_LV_MULT, Math.max(0, (r.lv || 1) - 1));
    const raw = Math.max(floor, base * lvScale);
    return raw * (Origins.has(r, 'xueqi') ? 1.6 : Origins.has(r, 'ximing') ? 0.6 : 1) * (1 - (Equip.stats(r).trDashCd || 0) / 100);
  }

  // 长拖松手 = 闪身步（v9：唯一的主动身法——穿过弹幕/拉开自爆距离，冲刺帧无敌，带残影）
  onSwipe(dx, dy) {
    if (this.state !== 'fight') return;
    if (this.idle) { this.idle = false; this.float('接管 - 亲手走位全额收益', '#ffe66d', this.px, this.py - 40, 12); }
    if (!dx && !dy) return;
    if (this.frozen > 0 || this.holdT > 0) return;   // 冰冻/石化：身法也锁死
    this.walkTo = null;                               // 滑动打断点地寻路：闪完停在落点，不再接着往旧目标走
    if (this._dashCd > 0) { this.float('闪身步回气中…', '#9aa0b5', this.px, this.py - 40, 11); return; }
    const l = Math.hypot(dx, dy) || 1;
    const plan = this._dashPlan();
    this._dashDir = { x: dx / l, y: dy / l };
    this._dashT = plan.dur;
    this._dashSpd = plan.spd;
    this._dashCd = this._dashCdCalc();
    this._dashCdMax = this._dashCd;
    this._dashReadyT = 0;
    this.invuln = Math.max(this.invuln, CONFIG.PLAYER.DASH_IFRAME * (Origins.has(Rogue.run, 'xueqi') ? 2 : 1));   // 血契：无敌帧翻倍
    this.face = Math.abs(dx) > 4 ? (dx > 0 ? 1 : -1) : this.face;
    this._dashGhosts.push({ x: this.px, y: this.py, face: this.face, t: 0, dur: 0.28 });   // 起点先落第一道残影
    this._dashGhostT = 0.032;
    this._swingFx(Math.atan2(dy, dx));
    if (Rogue.run._tutorial && Rogue.run._tut) Rogue.run._tut.roll = 1;   // 教学关：闪身步练成（2026-12-08）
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
    // 有围攻上限的关，没轮到贴身的自爆妖停在一臂之外干等（约 60 像素）——照旧见 80 像素内有它就跑，就成了跟它互相干等、谁也不动手；这种关只躲点了火的（点火后 0.7 秒才炸，跑得开）。
    // 玩家开不了托管，这段只管我的测试假人（2026-12-13）
    const capOn = +CONFIG.layerRamp(CONFIG.ROGUE.MODES[Rogue.run && Rogue.run.mode], 'tokens', this.cfg.layer, 0) > 0;
    for (const t of this.mobs) {
      if (t.hp > 0 && t.behavior === 'bomb' && (capOn ? t.bombFuse != null : U.dist(this.px, this.py, t.x, t.y) < 80)) {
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
    // 射程取普攻射程与技能半径的较大者（保险带：技能比普攻远就别傻站着不放）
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
    // 围攻上限（2026-12-12 用户令「1-2关看起来很难很疯狂，但能过」）：邪修前4关同一时刻只有 tk 只普通怪贴身咬（离主角最近的 tk 只，定身中的不占名额——
    // 免得冻住前排全场停工被钻空子），其余照常压上来但停在一臂之外围住；死一只/脱战一只，下一只自动顶上。不另记状态：每帧按距离现排，妖王/守关不占名额也不受限。
    // 招式已经出了手的同样不占名额也不受限（2026-12-13 修）：点了火的自爆妖、起手中的冲撞妖做完为止——原先它们一出招丢了名额就停在半截
    // （自爆妖带着火杵在外圈，引线不烧、等哪天轮到了才炸，那时预警字早没了）
    const tk = +CONFIG.layerRamp(CONFIG.ROGUE.MODES[r.mode], 'tokens', this.cfg.layer, 0) || 0;
    const biters = tk > 0 ? new Set(this.mobs
      .filter(b => b.hp > 0 && !b.dead && b.aggroed && !b.boss && !b.miniboss && !b.frozen)
      .map(b => ({ b, d: U.dist(b.x, b.y, this.px, this.py) })).sort((a, b) => a.d - b.d).slice(0, tk).map(o => o.b)) : null;
    const list = this.mobs.slice();                   // 快照遍历：连锁击杀（灼杀跳血→焰灵/鬼火爆）中途 filter 重赋值 this.mobs，索引遍历会踩空读尸（2026-12-11 邪修关7-8 崩溃根修）
    for (let i = list.length - 1; i >= 0; i--) {
      if (this._ended()) return;
      const m = list[i];
      if (m.dead) continue;                           // 已结账的尸不再走逻辑（碎裂粒子/浮字在 _killMob 里已放完，尸体本就即时移出场，无残留演出）
      if (m.hp <= 0) { this._killMob(m); continue; }   // 兜底：漏结算的死亡也走击杀出口（静默移除会让守关妖房永不结算）
      if (m.flash > 0) m.flash = Math.max(0, m.flash - dt * 3);
      if (m._eleTint) { m._eleTint.t -= dt; if (m._eleTint.t <= 0) m._eleTint = null; }   // 命中色染短标：到点褪色（火冰毒有常驻状态各染各色）
      if (m._skullT > 0) m._skullT = Math.max(0, m._skullT - dt);   // 天打雷劈：吃雷没死的闪骨架，闪完弹回本体
      if (m.poison) {                                   // 蚀骨蛊：蚀毒每秒跳血，跳完自然死（死亡照走击杀出口）
        m.poison.t -= dt;
        if (!(m.beauty && this._tianguAlive() > 0)) m.hp -= m.poison.dps * dt;   // 天狗护主期间连毒都免（2026-12-09 用户拍）
        if (m.poison.t <= 0) m.poison = null;
      }
      let cf = 1;                                       // 玄冰减速：移速倍率（虚弱符叠层同乘）
      if (m.chill) {
        m.chill.t -= dt;
        if (m.chill.t <= 0) { m.chill = null; m._chilled = false; if (Events.has(r, 'bingpo')) this._iceBlast(m); }   // 冰爆扩减速结束同炸（批1-4）：减速到期同碎裂，转职前冰爆不再空转
        else cf = m.chill.mult;
      }
      cf *= this._weakMult(m) * this._weiya();
      const still = !!m.frozen;                         // 北冥定身：冻结不动不攻击
      if (m.frozen) {
        m.frozen.t -= dt;
        if (m.frozen.t <= 0) {
          m.frozen = null;
          if (Events.has(r, 'bingpo')) this._iceBlast(m);   // 冰爆：定身破碎炸一圈（原值块抽成 _iceBlast 与减速到期共用）
        }
      }
      if (m.burn) {                                     // 灼烧：0.5s 跳一次火伤
        m.burn.t -= dt; m.burn.tick -= dt;
        if (m.burn.tick <= 0) {
          m.burn.tick = 0.5;
          if (!(m.beauty && this._tianguAlive() > 0)) {   // 天狗护主期间火也烧不动（2026-12-09 用户拍）
            m.hp -= m.burn.dmg; m.flash = Math.max(m.flash, 0.4);
            this.float(`-${m.burn.dmg}`, '#ff9f6b', m.x + U.randInt(-5, 5), m.y - 22, 10);
          }
          this._spark(m.x, m.y - 12, '#ff7043', 2, 30);
          if (m.hp <= 0) {
            this._killMob(m);
            if (r._awakened && r._awakened.huo) {          // 燎原（火道觉醒，批3）：烧死的妖爆炸 0.6×攻/75px（持焰灵者 0.9×攻/100px——旧卡不白拿）；强度锚=烧死引爆族区间
              const vy = Talents.count(r, 34) > 0;
              const rad = vy ? 100 : 75, dm = vy ? 0.9 : 0.6;
              this._fireFx(m.x, m.y, rad);
              for (const t of this.mobs.slice()) {
                if (!t.dead && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= rad)
                  this._dealDamage(t, Math.round(Talents.atk(r) * dm * this._outMult()), '燎原');
              }
            }
            if (r.branch1 === 'fu' && r.branch2 === 'longhu') {      // 龙虎：灼杀蔓延火势（燎原觉醒后补叠不缩时长=「延烧点燃不重置灼烧时长」，火借火势链不断）
              const ly = r._awakened && r._awakened.huo;
              for (const t of this.mobs.slice()) {
                if (!t.dead && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= 60) {
                  if (!t.burn) { this._ignite(t, 1); this.float('延烧', '#ff7043', t.x, t.y - 34, 10); }
                  else if (ly) { const t0 = t.burn.t; this._ignite(t, 1); t.burn.t = Math.max(t.burn.t, t0); }   // 已燃目标：补叠层/补伤但灼烧时长只增不减
                }
              }
            }
            if (Talents.count(r, 34) > 0) {             // 焰灵：灼杀爆炸波及周身
              this._fireFx(m.x, m.y, 60);
              for (const t of this.mobs.slice()) {
                if (!t.dead && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= 60)
                  this._dealDamage(t, Math.round(Talents.atk(r) * 0.5 * this._outMult()), '焰灵');
              }
            }
            if (Events.has(r, 'guihuo')) {              // 鬼火：灼杀爆火并延烧周围
              this._fireFx(m.x, m.y, 60);
              for (const t of this.mobs.slice()) {
                if (!t.dead && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= 60) {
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
      else if (m.aggroed && !m.boss && !m.miniboss && !m._noDeaggro && d > 300) m.aggroed = false;   // 追丢脱战（被同化的怪永久仇恨不脱战）
      const aggro = m.aggroed && !still;
      const biting = aggro && (!biters || m.boss || m.miniboss || biters.has(m) || m.bombFuse != null || m._chPh != null);   // 攻击手=围攻上限内的那几只（出招中的也算，见上）；上限外的已仇恨怪走下面的「围而不打」
      if (m.shieldT > 0) m.shieldT -= dt;               // 妖盾时长
      if (m._tiangu && this.mobs.some(b => b.beauty && b.hp > 0)) {   // 天狗绕主：永远围着女赢家转圈，不下场咬人（2026-12-09 用户拍「狗会一直围绕女boss身边」）
        const boss = this.mobs.find(b => b.beauty && b.hp > 0);
        m._orbA = (m._orbA == null ? Math.atan2(m.y - boss.y, m.x - boss.x) : m._orbA) + dt * 0.9;
        const tx = boss.x + Math.cos(m._orbA) * 62, ty = boss.y + Math.sin(m._orbA) * 62 * 0.6;
        this._movePoint(m, tx, ty, Math.min(m.speed * 2.4 * dt, U.dist(m.x, m.y, tx, ty)));
      }
      else if (aggro && !biting) {                      // 围而不打：合围到位后停在一臂之外（主角走开就跟上，追丢照旧脱战）
        if (d > m.range + 36) {
          const far = Math.min(1, d / 90);
          const a = Math.atan2(this.py - m.y, this.px - m.x) + (m.flank || 0) * 0.9 * far;
          m.x += Math.cos(a) * m.speed * cf * dt; m.y += Math.sin(a) * m.speed * cf * dt;
        }
      }
      else if (m.boss && aggro) { this._updateBoss(m, dt, d); }
      else if (m.behavior === 'bomb' && aggro) this._updateBomb(m, dt, d);
      else if (m.behavior === 'infect' && aggro) this._updateInfect(m, dt, d);   // 感染妖：周期同化（石化/勾魂/腐烂/诅咒走近战默认，不吃派发）
      else if (m.behavior === 'summoner' && aggro) this._updateSummoner(m, dt, d);
      else if (m.behavior === 'shielder' && aggro) this._updateShielder(m, dt, d);
      else if (m.behavior === 'charger' && aggro) this._updateCharger(m, dt, d);
      else if (m.ranged && aggro) {                       // 远程妖：保持距离吐弹
        if (d > m.ranged.keepDist) this._moveToward(m, dt);
        else if (d < m.ranged.keepDist - 24) this._moveToward(m, dt, -1);
        m.shootT -= dt;
        if (m.shootT <= 0) {
          m.shootT = m.ranged.interval;
          const k = (m.ranged.bulletSpeed * (m.fxBoost || 1)) / (d || 1);   // 变种吐弹妖：弹速也吃fxBoost轴
          this.bullets.push({ x: m.x, y: m.y - 10, vx: (this.px - m.x) * k, vy: (this.py - m.y) * k, atk: m.atk, src: m });   // src=射手：水鱼吐弹按特殊怪2条命算（2026-12-04 用户拍「都算」）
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
              const t = 1.2 * (m.fxBoost || 1) * Talents.ccCutMult(rc);   // 变种冰霜冻得更久
              if (t > 0.15) { this.frozen = t; this.float('被冻住了！', '#6ab4f0', this.px, this.py - 44, 12); }
              if (Origins.has(rc, 'sangdan') && m.hp > 0 && !m.frozen) this._freeze(m, 1);   // 丧胆：咬你的冰霜妖自定身
            }
          }
          if (m.behavior === 'stone' && this.holdT <= 0 && !this._ccFree()) {   // 石化妖：咬中石化0.5秒（金身/清心符同链；变种冻更久那条轴共用）
            const rc = Rogue.run;
            if (Talents.goldenStance(rc) && rc._gStanceWave !== rc.wave) {
              rc._gStanceWave = rc.wave;
              this.float('金身挡下', '#ffd166', this.px, this.py - 46, 12);
            } else if (rc.shield > 0) {   // 护身罡气：耗1层免疫石化一次（2026-11-30 用户拍；咬中的伤害照走护盾通道另算）
              rc.shield -= 1;
              this.float('罡气挡下石化', '#6ab4f0', this.px, this.py - 46, 12);
            } else {
              const t = 0.5 * (m.fxBoost || 1) * Talents.ccCutMult(rc);
              if (t > 0.15) {
                this.holdT = t; this.holdKind = 'stone'; this.float('石化', '#c9b291', this.px, this.py - 44, 12);
                // 石化生效的那一口，无敌帧缩到石化时长的一半（2026-12-05 用户令落地「石化期间掉命×2」：原先挨打后的无敌帧 0.7 秒比石化 0.5 秒还长，
                // 石化期间根本挨不到第二下，这条规则实际只对「罗生门」（原仙命·怕死）成立。缩短后，石化期间挨得到的第二下照 _hurtPlayer 的口径翻倍——普通怪 2 条、特殊怪 4 条）
                this.invuln = Math.min(this.invuln, Math.max(0.12, t * 0.5));
              }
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
  queueBanner(b) {                                    // 横幅排队：横幅位只有一个，排队等当前的亮完（2026-12-15 关名不被顶）
    (this._bannerQ = this._bannerQ || []).push(b);
  }

  _stageInit(layer) {                                 // v9 每关机制：预警天降/专属怪池/开场喊话
    const stg = CONFIG.ROGUE.STAGES && CONFIG.ROGUE.STAGES[layer];
    this.stageHazard = (stg && stg.hazard) || null;
    this._hzT = 2.2;
    if (!Rogue.run._shenliTipDone) {                  // 每局头一间房飘一句技能说明（2026-12-03 技能统一吃灵力后，第1波起就是相关时刻；原先挂平民一转，那个前提没了）
      Rogue.run._shenliTipDone = true;
      this._numTipPend = 'shenli';
    }
    const st = CONFIG.stageTitle(layer, Rogue.run.mode);
    if (st && st.name && Rogue.run._stageNameAt !== layer) {   // 关名横幅：进关亮一次（平民走穷鬼十关，DU狗/氪佬走赌博梗）
      Rogue.run._stageNameAt = layer;
      this.banner = { text: st.tag ? `关${layer} ${st.name} - ${st.tag}` : `关${layer} ${st.name}`, t: 3 };
    }
    if (stg && stg.note) {                            // note 只装关机关（陨石/毒沼）；妖怪教学归首见弹窗一家=图鉴+机制（2026-12-01 用户拍，一句话提示退役）
      const firstWave = this.waveMode && (Rogue.run.wave - 1) % 3 === 0;   // 关头波（含第1波）：机制提示定格弹窗
      if (firstWave || !this.waveMode) {
        this._tipQueue = this._tipQueue || [];
        this._tipQueue.push(stg.note);
      } else this.banner = { text: stg.note, t: 2.6 };   // 关中波：照旧横幅带过，别每波打断
    }
  }

  _flushTips(after) {                                 // 教学提示定格：点了「确定」才继续（2026-11-25 用户令：横幅玩家根本不看）
    const all = this._tipQueue || [];
    if (!all.length || this.modal || this.state === 'gift') return;   // 有弹窗在台：队列留着，等台空了再放（读狗馈赠台顶掉提示的根因）
    this._tipQueue = [];
    const texts = all.filter(t => !Save.tipSeen(t));   // 教学每存档只弹一遍（2026-12-07 用户拍「修复」教学每局重弹；奇石那条不算数——摸到头一颗才记账）
    texts.forEach(t => { if (t !== STONE_TIP) Save.markTip(t); });
    if (!texts.length) return;
    this.modal = { kind: 'tip', texts, after: after || 'fight' };
    this.state = 'tip';
  }

  _contractList(r) {                                  // 桌上契名单：诀别诗在身去掉典当契（押命=每波1心，1心局变免费白送200功德+宝物）——摊牌画与签约同用一份，钮索引才对得上
    return Origins.has(r, 'juebieshi') ? ['loan', 'leverage'] : ['pawn', 'loan', 'leverage'];
  }

  _signContract(i) {                                  // 桌上三份契：签了当场生效，这局不反悔（用户定三选一）
    const r = Rogue.run, id = this._contractList(r)[i], C = id && CONFIG.ROGUE.CONTRACTS[id];
    if (!C || r.contract) return;
    r.contract = id;
    if (C.meritGain) { r.merit += C.meritGain; this.float(`功德+${C.meritGain}`, '#ffd166', 180, 300, 13); }   // 契上的钱白纸黑字给的，不走×3倍率
    {   // 契里送的宝物直接上身（馈赠同款：高层底 roll 再卡品阶下限）
      let eq = null, tries = 0;
      do { eq = Equip.roll(12, r); } while (eq.tier < C.itemTier && ++tries < 40);
      Equip.putOn(r, eq);
      this.float(`【${eq.name}】已装备`, '#ffe66d', 180, 330, 12);
    }
    if (id === 'loan') r.hp = Math.min(r.hp, Talents.maxHp(r));   // 借据削上限：血跟着上限收口
    this.float(`签了「${C.name}」 - 这局不反悔`, '#ff6b81', 180, 270, 13);
    Sfx.play('summon');
    this.modal = null;
    this.state = 'fight';
    if (this._debutQueue && this._debutQueue.length) this._nextDebut();
    else this._flushTips('fight');
  }

  _waveBanner() {                                     // 每波开场大字：第 X 波（本关机制喊话同行带出，蜕变/妖王横幅会盖过它）
    const stg = CONFIG.ROGUE.STAGES && CONFIG.ROGUE.STAGES[this.stage];
    const r = Rogue.run;
    r._xjKills = 0;
    const mdW = CONFIG.ROGUE.MODES[r.mode];
    if (mdW && mdW.waveFull && r.hp < Talents.maxHp(r)) {   // 氪佬：每波重置满命（2026-11-30 用户拍）
      r.hp = Talents.maxHp(r);
      this.float('仙二代特权 - 寿命回满', '#ffe66d', this.px, this.py - 64, 12);
    }
    this._waveShieldGain(r);                          // 护盾节奏（2026-12-04 改）：装备盾=耐久不掉不回，只有天赋盾每波补
    if (r._awakened && r._awakened.cai) {             // 招财（财道觉醒，批3）：每波开始「斩妖功德+60%」持续到本波首次挨打（挨打落账在 _hurtPlayer；走位直接有经济价值；2026-12-11 拍板：慢侧超带剂量不足 50→60）
      r._caiHitWave = 0;
      this.float('招财 - 斩妖功德+60%', '#ffe66d', this.px, this.py - 44, 11);
    }
    if (this.waveMode && r.wave === 1) {              // 新手第一课：第1波定格弹窗讲生死规则（2026-11-25 赵姐盲测：被碰死一脸懵；用户令定格；2026-12-07 每存档只教一遍，教过的回头客照常亮「第 1 波」横幅）
      const lifeTip = Talents.maxHp(r) <= 1 ? '被妖物碰到也会阵亡 - 你只有一条命'   // 一条命的档（平民）
                                            : '被妖物碰到就会掉一条命 - 掉光就出局'; // 心=命统一叫法（2026-11-27 用户令全库扫心）
      if (!Save.tipSeen(lifeTip)) {
        this._tipQueue = this._tipQueue || [];
        this._tipQueue.unshift(lifeTip);
        return;
      }
    }
    if (!this.banner) this.banner = { text: stg && stg.note ? `第 ${r.wave} 波 - ${stg.note}` : `第 ${r.wave} 波`, t: 2.2 };   // 刚跨关亮了关名横幅时，不让「第 X 波」当场顶掉
  }

  // 护盾节奏（2026-12-04 用户拍「装备盾层数掉了无法恢复跟耐久一样」）：不再清盾重灌——
  // 装备耐久池（_eqShieldLeft）掉了就没了，每波只补天赋/命格侧回盾（铁壁/妖骨等，12-01 当波资源对天赋侧不变）；
  // 盾顶=maxHp/2 照旧封顶；妖咒·重伤=护盾禁用（当波连天赋盾也不回，现有盾还能挡）
  _waveShieldGain(r) {
    const cap = Talents.shieldCap(r);
    let regen = Talents.waveShield(r);
    if ((Equip.stats(r).yaoRecv || 0) > 0) regen = 0;   // 重伤：护盾禁用（卡面写明，这里兜底）
    if (Events.has(r, 'gudu') && r.hp > Talents.maxHp(r) * 0.7) regen = 0;   // 搏命禁用兑现（批1-2）：「寿命高于70%护盾禁用」（events.js:31 卡面在案全库无消费，挂波回盾处）
    const before = r.shield || 0;
    r.shield = Math.min(cap, before + regen);
    if (r.shield > before) this.float(`护盾 +${r.shield - before}层`, '#6ab4f0', this.px, this.py - 64, 12);
  }

  // 冲撞妖：瞄线0.6s（可读预警）→ 直线猛冲（碰到=1心）→ 硬直0.9s（惩罚窗口）
  _updateCharger(m, dt, d) {
    if (m._chPh === 'aim') {
      m._chT -= dt;
      if (m._chT <= 0) {
        const dx = this.px - m.x, dy = this.py - m.y, l = Math.hypot(dx, dy) || 1;
        m._chDir = { x: dx / l, y: dy / l };
        m._chPh = 'dash'; m._chT = 0.32 * (m.fxBoost || 1); m._chHit = false;   // 变种冲得更远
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
        if (d < 74 * (m.fxBoost || 1)) this._hurtPlayer(Math.round(m.atk * 1.5), m);   // 变种爆圈更大
        if (this._ended()) return;                                                     // 炸死玩家触发结算/氪佬换房：旧房立刻停手，不再把击杀记进复活后的新局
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
          const s = this._mobStats('green', this.cfg.layer, { skin: m.skin });   // 唤妖帮手继承本皮（燕妖勾同伙，带名带档）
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
    if (m.sumT <= 0 && this.mobs.length < CONFIG.layerCfg(this.cfg.layer).spawnCap) { m.sumW = 1.0 / (m.fxBoost || 1); return; }   // 变种读条更快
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
        best.shieldT = 2.5 * (m.fxBoost || 1);   // 变种妖盾更厚
        this.float('妖盾！', '#e6f0ff', best.x, best.y - 36, 11);
        this._ringFx(best.x, best.y - 12, '#e6f0ff', 30, 0.35);
      }
    }
    if (d > m.range + 2) this._moveToward(m, dt);
    else this._meleeStep(m, dt, d);
  }

  _updateInfect(m, dt, d) {                           // 感染妖：周期同化最近的可感染怪（每房上限3；精英/妖王/同类不同化）
    m.infT = (m.infT == null ? 2.5 : m.infT) - dt;
    if (m.infT <= 0) {
      m.infT = 4.5;
      if ((this._infectedN || 0) < 3) {
        let best = null, bd = 130;
        for (const x of this.mobs) {
          if (x === m || x.hp <= 0 || x._infected) continue;
          if (x.boss || x.miniboss || x.elite || x.behavior) continue;
          const dd = U.dist(x.x, x.y, m.x, m.y);
          if (dd < bd) { bd = dd; best = x; }
        }
        if (best) {
          this._infectedN++;
          best._infected = true; best._noDeaggro = true; best.aggroed = true;
          best.behavior = null; best.variant = 'infect'; best.skin = m.skin;   // 换皮换名：头顶红名感染妖（名走DEBUT_NAMES）
          this._ringFx(best.x, best.y - 12, '#c05ae0', 30, 0.4);
          this.float('被同化了！', '#c05ae0', best.x, best.y - 40, 11);
          Sfx.play('summon');
        }
      }
    }
    if (d > m.range + 2) this._moveToward(m, dt);
    else this._meleeStep(m, dt, d);
  }

  _tickPuddles(dt) {                                  // 腐烂妖尸沼：4秒，踩=2心/0.5s（2026-12-04 用户拍「都算」=特殊怪伤翻倍，一跳2条；关6毒沼地形机关照旧1条，在 hazards 循环不走这）
    for (let i = this._rotPuddles.length - 1; i >= 0; i--) {
      if (this._ended()) return;
      const h = this._rotPuddles[i];
      h.t -= dt;
      h._tick = (h._tick || 0) - dt;
      if (h._tick <= 0) { h._tick = 0.5; if (U.dist(this.px, this.py, h.x, h.y) <= h.r) this._hurtPlayer(1, null, 2); }
      if (h.t <= 0) this._rotPuddles.splice(i, 1);
    }
  }

  _tickHook(dt) {                                     // 勾魂规则：勾魂妖在场时原地不动1.5秒=2心（2026-12-04 用户拍「都算」；被控计时暂停防必死连环；挪步重置）
    const src = this.mobs.find(m => m.behavior === 'hook' && m.hp > 0 && m.aggroed);
    if (!src) { this._hookT = 0; this._hookBX = null; return; }
    if (this.frozen > 0 || this.holdT > 0) { this._hookBX = this.px; this._hookBY = this.py; return; }
    if (this._hookBX == null) { this._hookBX = this.px; this._hookBY = this.py; }
    if (U.dist(this.px, this.py, this._hookBX, this._hookBY) > 8) {
      this._hookBX = this.px; this._hookBY = this.py; this._hookT = 0;
    } else {
      this._hookT += dt;
      if (this._hookT >= 1.5) {
        this._hookT = 0; this._hookBX = this.px; this._hookBY = this.py;
        this.float('勾魂 - 原地不动，丢了2条命', '#c8a2ff', this.px, this.py - 50, 12);
        this._hurtPlayer(1, null, 2);
      }
    }
  }

  _applyHex() {                                       // 诅咒妖惩罚：随机一条限时诅咒8秒（走装备妖咒同名词缀通道，stats()单点汇入）
    const hx = HEX_POOL[U.randInt(0, HEX_POOL.length - 1)];
    Rogue.run._hex = { key: hx.key, val: hx.val, until: performance.now() + 8000 };
    this.float('中了诅咒 - ' + hx.txt, '#c05ae0', this.px, this.py - 50, 12);
    this._ringFx(this.px, this.py - 12, '#c05ae0', 40, 0.45);
    Sfx.play('summon');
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
        this.bullets.push({ x: m.x, y: m.y - 10, vx: Math.cos(a) * B.bulletSpeed, vy: Math.sin(a) * B.bulletSpeed, atk: Math.round(m.atk * 0.6), src: m });   // src=妖王：弹幕环按特殊怪2条命算（2026-12-04 用户拍「都算」）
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
      if (this._ended()) return;
      const b = this.bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (!this.inMap(b.x, b.y)) { this.bullets.splice(i, 1); continue; }
      if (U.dist(b.x, b.y, this.px, this.py) < 14) {
        this.bullets.splice(i, 1);
        this._hurtPlayer(b.atk, b.src);               // 带射手判定：水鱼/妖王弹=特殊伤2条命（2026-12-04 用户拍「都算」）
      }
    }
  }

  _ccFree() {                                         // 清心符免控窗：1.5秒内词缀CC/冰冻咬全部无效
    const rc = Rogue.run;
    return !!rc && (rc._ccFreeUntil || 0) > performance.now() / 1000;
  }

  _isSpecialSrc(m) {                                  // 特殊怪伤害源判定（2026-12-04 用户拍「特殊怪扣2条命」+同日「都算」）：红名11家(behavior) + 妖王 + 水鱼精(吐弹远程，config自注红名特殊怪) + 被感染妖同化的换皮体(behavior被清只剩variant=infect) —— 全按2条命算；普通怪(绿/红/金/唤妖帮手)碰撞照旧1条；陨石/毒沼地形机关不在内
    return !!m && (m.boss || m.behavior || m.variant === 'purple' || m.variant === 'infect');
  }

  _hurtPlayer(atk, src, forceHearts) {
    if (this.invuln > 0 || this._ended()) return;
    const rH = Rogue.run;
    if (rH._awakened && rH._awakened.cai && rH._caiHitWave !== rH.wave) rH._caiHitWave = rH.wave;   // 招财（批3）：本波首次挨打即断「斩妖功德+60%」buff（走位直接有经济价值）
    this.invuln = 0.7 * (Origins.has(Rogue.run, 'yingming') ? 1.7 : Origins.has(Rogue.run, 'ximing') ? 0.5 : 1);   // 硬命容错 / 惜命破绽大
    this.playerFlash = 1;
    this.shake = 5;
    this.hurtFx = 0.8;
    if (src && src.x != null && src.y != null) this._hitDir = { a: Math.atan2(src.y - this.py, src.x - this.px), t: 1 };   // 受击方向指示：记下凶手在哪边，主角四周朝那边亮一道红弧（2026-12-19 阿澈第1轮「两次死都不知道被谁从哪个方向碰」）；地形机关没有凶手=不出弧
    this._hitstop(0.02);
    Sfx.play('hurt');
    const shBefore = rH.shield || 0;                  // 盾破检测基线（以盾为刃「盾破瞬间爆一圈」用）
    const nHeart = (forceHearts || (this._isSpecialSrc(src) ? 2 : 1)) * (this.holdT > 0 ? 2 : 1);   // 特殊怪=2条命/普通怪=1条；尸沼/勾魂站桩走 forceHearts=2（「都算」）；石化期间再×2（用户令：石化后死亡失去生命数量×2）
    const died = Rogue.hurtPlayer(nHeart);
    const ab = Rogue._absorbed || 0;                  // 护身罡气本波实挡条数（盾不足时部分吸收：挡几掉几要如实报）
    if (ab > 0 && (Rogue.run._eqShieldLeft || 0) > 0) {
      Rogue.run._eqShieldLeft = Math.max(0, Rogue.run._eqShieldLeft - Math.min(Rogue.run._eqShieldLeft, ab));   // 装备耐久先耗（12-04 用户拍：掉了无法恢复跟耐久一样）
    }
    const kn = src ? ((src.boss || src.miniboss) && src.bossName ? src.bossName : (src.behavior && DEBUT_NAMES[src.behavior] || src.name)) : null;   // 凶手名跟头顶名走：行为怪报首见名（自爆妖），普通怪才报皮肤名（2026-12-10 修）
    this._lastKiller = kn;                            // 记下最近一口的凶手：死亡结算屏要报「碰死你的是谁」（2026-12-18 阿澈第1轮：掉命浮字带凶手名在，但一条命秒死时浮字和结算屏同帧被盖掉，两次死都不知道被谁碰）
    if (ab >= nHeart) {                               // 盾全挡：一滴不掉
      SkillFx.play('sig_shield', this, {});
      this.float(kn ? `${kn}打过来 - 盾挡${nHeart}条命` : `盾挡${nHeart}条命`, '#6ab4f0', this.px, this.py - 34);
      this.shake = 2;
    } else this.float(kn ? `-${nHeart - ab}条命 - ${kn}${ab > 0 ? ' - 盾挡' + ab + '条命' : ''}` : `-${nHeart - ab}条命${ab > 0 ? ' - 盾挡' + ab + '条命' : ''}`, '#ff6b81', this.px, this.py - 26);   // 凶手名上浮字（2026-12-03 老周第9轮「死亡瞬间看不出是谁碰死的」；地形机关无主照旧只报掉命；盾不够挡2条命的特殊怪一击=「-1条命 - 妖名 - 盾挡1条」）
    if (Rogue._tidieFired) {                          // 禁忌·替死发动浮字：静默免死玩家不知被救过（2026-12-11 试玩挂账，hp 2→6 没人解释）
      Rogue._tidieFired = false;
      this.float('替死 - 阳寿未尽，免死一次', '#ffd166', this.px, this.py - 52, 13);
      this._ringFx(this.px, this.py - 8, '#ffd166', 46, 0.6);
    }
    if (src && src.buff && Rogue.run.hp > 0 && !this._ccFree()) {   // 词缀CC：减速（石化词缀已退役归石化妖；金身/净符/抗性/不坏金身层层减免，免控窗内直接无效）
      const A = CONFIG.ROGUE.MOB_AFFIX[src.buff];
      const rc = Rogue.run;
      if (Talents.goldenStance(rc) && rc._gStanceWave !== rc.wave) {
        rc._gStanceWave = rc.wave;                    // 金身：每波第一次受控无效
        this.float('金身挡下', '#ffd166', this.px, this.py - 46, 12);
      } else {
        const cut = Talents.ccCutMult(rc);
        if (src.buff === 'chill') { const t = 1.6 * cut; if (t > 0.15 && this.slowT <= 0) { this.slowT = t; this.float('减速', A.color, this.px, this.py - 46, 12); } }
        if (Origins.has(rc, 'buhua')) {               // 不坏金身：中控回 1 灵力
          rc.shenli = Math.min(Rogue.shenliCap(rc), rc.shenli + 1);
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
        this.float('以牙还牙 - 反震杀一片', '#ff6b81', this.px, this.py - 72, 13);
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
        if (pct < 0.25 && !rr._faceMeme) { rr._faceMeme = true; this.float(`剩${rr.hp}条命 - 未识别到人脸`, '#ff6b81', 180, 320, 14); }   // 梗留着，前面带上明话：还剩几条命、红字、放大（2026-12-05 用户令「其他直接修」；老周第10轮「它扫我脸干啥，哈哈。笑着笑着就剩两条命了」=笑了但没收到警示；原紫色 12px 光一句梗）
      }
    }
    {   // 以盾为刃（盾道觉醒，批3）：盾破瞬间 90px 爆 1×攻——盾从摆着的数字变一记还手（盾=波间资源，破盾也要响）
      const rD = Rogue.run;
      if (!died && rD._awakened && rD._awakened.dun && shBefore > 0 && (rD.shield || 0) <= 0) {
        this._fireFx(this.px, this.py, 90);
        this._ringFx(this.px, this.py - 10, '#7de89a', 110, 0.4);
        this.float('盾破 - 爆发！', '#7de89a', this.px, this.py - 60, 13);
        for (const t of [...this.mobs]) {
          if (t.hp > 0 && U.dist(t.x, t.y, this.px, this.py) <= 90)
            this._dealDamage(t, Math.round(Talents.atk(rD)), '盾破');
        }
      }
    }
    let thorn = Talents.thorn(Rogue.run);              // 荆棘：反伤攻击者
    if (thorn > 0 && !died && src && src.hp > 0) {
      const rT = Rogue.run;
      if (Events.has(rT, 'jiali')) {                   // 借力打力实装（批1-1）：卡面原话兑现「反伤×3并减速攻击者」（events.js:18 死件复活）——减速复用 chill 字段（妖速消费在 _updateMobs cf 现成），1 秒；×3 直乘不入暴击/点燃链=保持文案语义（×3 归甲批1，以盾为刃觉醒不重复送，2.4 裁决）
        thorn *= 3;
        src.chill = { t: 1, mult: 0.6 };
      }
      if (rT._awakened && rT._awakened.dun) {          // 以盾为刃（批3）：反伤改走伤害结算链（可暴击/点燃——审读§2 修正后真实增量只剩这两面；反伤致死本就显式走 _killMob）
        const critC = (rT.branch1 === 'fu' && rT.branch2 === 'tianshi' ? 0.15 : 0) + (src.frozen ? 0.3 : 0);   // 暴击率口径同普攻（雷符常驻+冻住+30%）
        this._dealDamage(src, this._rollCrit(thorn, critC, src), '荆棘');
        if (!rT.branch2 && Talents.count(rT, 31) + Talents.count(rT, 32) + Talents.count(rT, 34) + Talents.count(rT, 35) > 0 && src.hp > 0) this._ignite(src, 1);   // 结算链点燃：普攻点燃门槛族照认（转职前四件任一）
      } else {
        src.hp -= thorn; src.flash = 1;
        this.float(`荆棘 -${thorn}`, '#7de89a', src.x, src.y - 26);
        if (src.hp <= 0) this._killMob(src);
      }
    }
    if (died && Events.count(Rogue.run, 'hufu') > 0) {
      // 护身符：免死并回复 30% 气血（堆叠制：有符就挡，挡一次碎一颗）
      Events.take(Rogue.run, 'hufu');
      Rogue.run.hp = Math.round(Talents.maxHp(Rogue.run) * 0.3);
      Sfx.play('chest');
      SkillFx.play('sig_hufu', this, {});             // 护身符碎裂视觉签名
      this.float('护身符碎裂！免死 - 回30%寿命', '#ffe66d', this.px, this.py - 48, 13);
      return;
    }
    if (died && (Rogue.run._guardCharm || 0) > 0 && Rogue.run.mode !== 'whale') {   // 保命符（2026-12-10 黑市批）：致命伤免死，只服务散修/邪修——仙二代不烧：原地复活免费回满比符的剩1条命好得多，先烧符=白烧500功德；勾【不入轮回】的仙二代也被誓言封印（誓言是契约），正好一道闸管两头。行囊护身符先碎（上一段），碎了还死才轮到它
      Rogue.run._guardCharm--;
      Rogue.run.hp = 1;
      Sfx.play('chest');
      this.float('保命符挡下致命一击', '#ffe66d', this.px, this.py - 48, 13);   // 浮字词待拍（12-10 词单已递）
      return;
    }
    if (died) { Sfx.play('lose'); this.state = 'dead'; Main.onRunDeath(); }
  }

  // ---- 天打雷劈（2026-12-15 用户拍）：落点结算。粗雷专用件 _thunderBolt（用户拍「雷太细形状也不像」重画），不再借火光——橙色火球不像雷。 ----
  _thunderStrike(h) {
    this._thunderBolt(h.x, h.y);
    this._spark(h.x, h.y - 14, '#e8d9ff', 14, 80);    // 落点白紫火星
    this._ringFx(h.x, h.y, '#c8a2ff', h.r * 2.4, 0.4);
    if (U.dist(this.px, this.py, h.x, h.y) <= h.r + 10) this._hurtPlayer(1, { name: '遭雷劈了' });   // 地形口径1条（_isSpecialSrc 不认无名对象=普通怪1条），浮字跟凶手名系统走
    for (const m of this.mobs.slice()) {
      if (m.dead || m.hp <= 0) continue;
      if (U.dist(m.x, m.y, h.x, h.y) > h.r + 14) continue;
      const special = m.boss || m.miniboss || m.elite || m.behavior || m.variant === 'purple' || m.variant === 'infect';   // 特殊类口径同 _isSpecialSrc（红名behavior/妖王/水鱼/感染体）+精英/守关
      if (m._thunderKill) m._thunderKill = false;     // 上口雷的标记用完就撤：这口吃不吃账重新判
      if (!special) {                                 // 普通小妖（绿红金）：当场毙命——算配额不算斩妖
        this._skulls.push({ x: m.x, y: m.y, scale: m.scale, crown: m.boss, t: CONFIG.THUNDER_SKULL_T, dead: true });   // 黑白骨架：出场后闪两三下再散
        m._thunderKill = true;
        this._killMob(m);
      } else {
        if ((m._thdHits || 0) >= CONFIG.THUNDER_BITE_CAP) continue;   // 波内3口帽：只过电不掉血不闪骨架=画面诚实（雷海磨不死王，最后一刀留玩家）
        m._thdHits = (m._thdHits || 0) + 1;
        m.hp -= Math.max(1, Math.round(m.maxHp * CONFIG.THUNDER_PCT));   // 直扣不走 _dealDamage：雷不吃玩家的攻击词条（破军/虚弱符/蚀毒/凛冬都不认雷=不算你斩的）
        m.flash = 1;
        if (m.hp <= 0) {                              // 被雷磨死的：同样算配额不算斩妖（妖王除外=过关流程照走，遗宝照掉）
          this._skulls.push({ x: m.x, y: m.y, scale: m.scale, crown: m.boss, t: CONFIG.THUNDER_SKULL_T, dead: true });
          m._thunderKill = true;
          this._killMob(m);
        } else m._skullT = CONFIG.THUNDER_SKULL_T;    // 吃雷没死：本体↔骨架闪完弹回
      }
    }
  }

  _killMobByThunder(m) {                              // 天雷收账：算配额不算斩妖——不走 gainKill（功德/经验/灵力/连杀免息/血晶/妖口夺食全不结=天道收走）；分裂/腐烂/诅咒不触发（必杀清屏同款）
    m.dead = true;                                    // 进门先落殡：同 _killMob 口径，防连锁碰尸
    this.mobs = this.mobs.filter(t => t !== m);
    if (this.quota) this.roomKills++;                 // 讨伐配额：天雷杀的也开门
    this.mobsLeft = this.mobs.length;
    if (!this._thdTidaoShown) { this._thdTidaoShown = true; this.float('替天行道', '#c8a2ff', m.x, m.y - 44, 12); }   // 每波首只飘一次（不糊屏）
  }

  _hudieFam(m) {                                      // 同名家族=皮底名（2026-12-17 二修：账本类≠玩家眼里的「同类」——唤妖师帮手账上是 green 却穿燕妖皮、感染同化体账上是 infect，按 variant 连锁就「杀了没反应」）：_d 变种皮去尾算同家，无皮怪=池类本身
    return String(m.skin || m.variant).replace(/_d$/, '');
  }
  _hudieTrigger(m, r) {                               // 蝴蝶效应触发判定（2026-12-16 用户亲出「杀一只，同类全灭」；2026-12-17 用户改口径「在场的所有同名怪全灭，不影响再次刷新出该类怪物」=绝迹/硬保底/刷怪过滤全部退役，纯场上结算）：同形家族连锁
    if (m.boss || m.miniboss) {                       // 圈外只留妖王/守关妖（终关必须真打+守关房结算拴在它身上）；精英照触发照被扫（卡面「同类全灭」没写除外）；杀妖王守关时浮字教一次
      if (!r._hudieKingTaught) { r._hudieKingTaught = true; this.float('蝴蝶效应 - 妖王守关不吃', '#9fd8ff', m.x, m.y - 44, 12); }
      return;
    }
    const fam = this._hudieFam(m);
    if (this._hudieWaveSeen !== r.wave) { this._hudieWaveSeen = r.wave; this._hudieShown = false; }   // 新一波：浮字重上膛
    if (!this._hudieShown) { this._hudieShown = true; this.float('蝴蝶效应', '#9fd8ff', m.x, m.y - 44, 12); }   // 每波首只飘一次，触发点上移到这（12-17 修「空连锁无声」：扫不到同类也要有字有蝶）
    if (!r._hudieTaught) { r._hudieTaught = true; this.float('蝴蝶效应 - 斩一只，同类全灭', '#9fd8ff', this.px, this.py - 60, 12); }   // 每局第一次触发教一次（一行一条一个信息）
    let i = 0;
    for (const t of this.mobs) {                      // 场上同名家族逐只上蝴蝶（错峰起飞，落到即碎）；尸点飞出=因果链看得见（2026-12-16 用户拍回 B）；看皮算一家=帮手/同化体/精英/变种皮全在锅里（12-17 二修）
      if (t === m || t.dead || t.boss || t.miniboss) continue;
      if (this._hudieFam(t) !== fam) continue;
      this._hudieFx.push({ x0: m.x, y0: m.y - 20, x1: t.x, y1: t.y - 20, t: -i * CONFIG.BUTTERFLY_GAP, dur: CONFIG.BUTTERFLY_FLIGHT, target: t });
      if (++i >= 8) break;                            // 同屏上限5，8是保险带
    }
    if (!i) this._hudieFx.push({ x0: m.x, y0: m.y - 20, x1: m.x - 34, y1: m.y - 92, t: 0, dur: CONFIG.BUTTERFLY_FLIGHT, target: null });   // 空连锁：没有同类在场也要有一只独舞的蝶从尸点飘起（12-17 修「杀了变种土条子没触发」读感=场上唯一那只时链条无目标，无声=像没触发）
  }

  _killMobByButterfly(m) {                            // 蝴蝶连锁收账：算2只配额不算斩妖——不走 gainKill（功德/经验/灵力/连杀/血晶/妖口夺食全不结）；分裂/腐烂/自爆/诅咒不触发（天雷收账同款口径）
    if (!m || m.dead) return;                         // 空连锁的独舞蝶 target=null：落到半空自然散，无账可结
    m.dead = true;                                    // 进门先落殡：同 _killMob 口径
    this.mobs = this.mobs.filter(t => t !== m);
    if (this.quota) this.roomKills += CONFIG.BUTTERFLY_QUOTA;   // 讨伐数X2统计（用户拍「讨伐数X2统计」）
    this.mobsLeft = this.mobs.length;
    this._spark(m.x, m.y - 14, '#8cc7ff', 16, 75);
    this._ringFx(m.x, m.y - 14, '#8cc7ff', 34, 0.4);    // 落地幽蓝环：连锁死看得见（夜光蓝家族，参照图同色）
    Sfx.play('die');
  }

  _thunderBolt(x, y) {                                // 天打雷劈专用粗雷（2026-12-15 用户给真实闪电参照图重画）：锥形通道上粗下细+高频锯齿+多分叉错峰放电+紫晕白心——不是一根折线
    const top = this.mapY - 30;
    const main = [[x + U.randInt(-30, 30), top]];     // 主通道：14段左右交替锯齿，越靠落点越收拢
    const n = 14;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const nx = i === n ? x : main[i - 1][0] + (i % 2 ? 1 : -1) * U.randInt(7, 22) * (1 - t * 0.45);
      const ny = top + (y - top) * t;
      main.push([nx, ny]);
    }
    const branches = [];                              // 分叉：自身也是小锯齿，错峰出现=放电噼啪感
    for (let i = 3; i < n - 1; i++) {
      if (Math.random() < 0.35) continue;
      const [jx, jy] = main[i];
      const dir = Math.random() < 0.5 ? -1 : 1;
      let px = jx, py = jy;
      const segs = [];
      const steps = 3 + U.randInt(0, 3);
      for (let k = 0; k < steps; k++) {
        const nx = px + dir * U.randInt(5, 16) + U.randInt(-4, 4);
        const ny = py + U.randInt(7, 19);
        segs.push([px, py, nx, ny]);
        px = nx; py = ny;
      }
      branches.push({ segs, delay: Math.random() * 0.1 });
    }
    this._bolts.push({ main, branches, x, y, t: 0, dur: 0.36 });
    this.shake = Math.max(this.shake, 6);
  }

  _skullPhaseOn(e) {                                  // 骨架闪烁节拍：亮80/灭60/亮100/灭60/亮80ms≈0.4s（用户实测看不清，加长闪烁）
    return e < 0.08 || (e >= 0.14 && e < 0.24) || e >= 0.30;
  }

  _drawSkullDoudou(ctx, x, y, scale, crown, elapsed) {   // 黑白骨架豆丁：白骨+黑描黑眼窝，粗线条像素风（程序画，零新素材；实机不行再走AI管线出一枚骨架图兜底）
    const u = scale * 1.15, jx = Math.sin(elapsed * 90) * 1.5 * scale;   // 闪烁期±1.5px抽搐抖动；骨架放大一号（用户实测看不清）
    const BONE = '#f4f4f8', INK = '#141420';
    ctx.save();
    ctx.translate(x + jx, y);
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2.2, 2.2 * u); ctx.fillStyle = BONE;
    const bone = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1 * u, y1 * u); ctx.lineTo(x2 * u, y2 * u); ctx.stroke(); };
    bone(-3, -14, -5, -1); bone(3, -14, 5, -1);       // 腿
    ctx.beginPath(); ctx.ellipse(0, -15 * u, 5 * u, 2.6 * u, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();   // 骨盆
    bone(0, -17, 0, -30);                             // 脊柱
    bone(-6, -19, 6, -19); bone(-7, -22.5, 7, -22.5); bone(-6, -26, 6, -26);   // 肋骨三横
    bone(-8, -29, 8, -29);                            // 锁骨
    bone(-8, -29, -11, -20); bone(8, -29, 11, -20);   // 两臂
    ctx.beginPath(); ctx.arc(0, -37 * u, 6.5 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();   // 头骨
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-2.6 * u, -37.5 * u, 1.8 * u, 0, Math.PI * 2); ctx.fill();        // 黑眼窝
    ctx.beginPath(); ctx.arc(2.6 * u, -37.5 * u, 1.8 * u, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK;
    bone(-3, -31, 3, -31);                            // 牙关
    if (crown) {                                      // 妖王的骨架也戴冠：王到死都是王
      ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#8a6a1c';
      ctx.beginPath();
      ctx.moveTo(-4 * u, -43 * u); ctx.lineTo(-2 * u, -46.5 * u); ctx.lineTo(0, -43.5 * u);
      ctx.lineTo(2 * u, -46.5 * u); ctx.lineTo(4 * u, -43 * u);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  _killMob(m, opts) {
    if (m.dead) return;                               // 幂等守卫：一只妖一生只结一次账（2026-12-11 根修「落雷砸尸体重计 gainKill」；重入直接哑火）
    if (m._thunderKill && !m.boss) { this._killMobByThunder(m); return; }   // 天雷收账：算配额不算斩妖（妖王除外=过关流程照走，遗宝照掉）
    m.dead = true;                                    // 进门先落殡：此后一切连锁爆炸/跳血都算碰尸（死亡碎裂粒子/浮字/音效照走本回合结算，演出不破）
    const r = Rogue.run;
    if (Origins.has(r, 'hudie')) this._hudieTrigger(m, r);   // 蝴蝶效应：进正常结算的刀都算「亲手斩」（雷劈在上门分岔已走掉，连锁死不进 _killMob）
    this._hitstop(m.boss ? 0.09 : 0.045);             // 顿帧：击杀定格
    {   // 连斩计数（纯表现，2026-12-19 打击感包）：走进击杀出口的都算，窗口从这一杀重新起算；雷劈/蝴蝶连锁在上一行已经分岔走掉=不算斩（同「算配额不算斩妖」口径）
      const SK = CONFIG.ROGUE.STREAK;
      this._streak = (this._streakT > 0 ? this._streak : 0) + 1;
      this._streakT = SK.window;
      this._streakPop = 1;
      if (SK.milestones.includes(this._streak)) this.float(`连斩 ×${this._streak}`, this._streakStyle(this._streak).c, this.px, this.py - 72, 17, { dur: 1.3 });
    }
    this.shake = Math.max(this.shake, m.boss ? 6 : 2);
    this.mobs = this.mobs.filter(t => t !== m);
    this._yaochao = (this._yaochao || 0) + 1;                       // 妖潮：房内连击计数
    if (Events.has(r, 'shezhao')) r._sheZhaoT = performance.now();  // 摄魂：击杀起爆发窗
    if (Events.has(r, 'xueji')) {                                   // 血祭：击杀回10
      const h = Math.min(Talents.maxHp(r) - r.hp, 10);
      if (h > 0) { r.hp += h; this.float(`血祭 +${h}`, '#ff6b81', this.px, this.py - 30, 11); }
    }
    if (r.branch2 === 'yanggui') {                                  // 养鬼人：幽灵随击杀成长（每12杀长一级，上限5级）
      r._ghostKills = (r._ghostKills || 0) + 1;
      const g = this.minions.find(n => n.kind === 'ghost');
      if (g) {
        const lv = Math.min(5, Math.floor(r._ghostKills / 12));
        if (lv > (g._lv || 0)) { this._applyGhostLv(g); this.float('幽灵长大！', '#9be8d8', g.x, g.y - 34, 13); }
      }
    }
    if (r.branch2 === 'jiangshi') {                                 // 僵尸道长：越打越多（每8杀+1只，上限5只）
      r._zsKills = (r._zsKills || 0) + 1;
      const zs = this.minions.filter(n => n.kind === 'zombie');
      if (r._zsKills % 8 === 0 && zs.length < 5) {
        const n = this._makeMinion('zombie', this._outMult(), (CONFIG.BRANCH.GUI_MINION[r.cls] || {}).jiangshi || '僵尸');
        this.minions.push(n);
        this.float('僵尸出笼 - 越打越多', '#8fd18f', n.x, n.y - 34, 12);
      }
    }
    if (m.buff && !m.elite && Origins.has(r, 'duoshi')) {           // 妖口夺食：带词缀的小妖必掉一颗奇石（精英不重复掉，用户拍 2026-11-27）
      if ((r.stoneHave || 0) + 1 >= (r.stoneNeed || 999)) {
        r.stoneHave = r.stoneNeed || 1;
        this.float('奇石集满 - 必杀技就绪！', '#ffe66d', this.px, this.py - 56, 14);
        this.banner = { text: '必杀技就绪 - 底栏点亮，想清哪波点哪波', t: 2.5 };
      } else {
        r.stoneHave = (r.stoneHave || 0) + 1;
        this.float(`妖口夺食 - 奇石 +1（${r.stoneHave}/${r.stoneNeed}）`, '#ffd166', this.px, this.py - 56, 13);
      }
      Sfx.play('levelup');
    }
    if (Origins.has(r, 'xuejingG')) {                 // 血晶（成长命格）：每杀X只护盾+1层，波开始统一清零（2026-11-30 用户拍；2026-12-01 盾改当波资源，记账并入 _waveShieldGain）
      r._xjKills = (r._xjKills || 0) + 1;
      const need = Origins.XJ_KILLS[Origins.gstage(r, 'xuejingG')];
      if (r._xjKills >= need) {
        r._xjKills = 0;
        const cap = Talents.shieldCap(r);
        if ((Equip.stats(r).yaoRecv || 0) === 0 && !(Events.has(r, 'gudu') && r.hp > Talents.maxHp(r) * 0.7) && (r.shield || 0) < cap) {   // 重伤禁盾+搏命禁用（批1-2：寿命>70%护盾禁用，与波回盾两处同判）+盾顶=寿命上限一半，口径照走
          r.shield = (r.shield || 0) + 1;
          this.float('血晶 - 护盾+1层', '#ff9f6b', this.px, this.py - 56, 11);
        }
      }
    }
    if (m.behavior === 'rot' && !(opts && opts.noSpawn))              // 腐烂妖：死了烂成一滩（灭杀清屏不留滩=分裂妖先例）
      this._rotPuddles.push({ x: m.x, y: m.y, r: 30 * (m.scale / 1.65), t: 4 });
    if (m.behavior === 'curse' && !(opts && opts.noSpawn))            // 诅咒妖：杀它中随机诅咒（灭杀清屏不触发=用户拍）
      this._applyHex();
    if (m._tiangu && !this.mobs.some(x => x._tiangu && x.hp > 0)) {   // 最后一只天狗倒下：护体告破（2026-12-09 用户拍「必须击杀所有天狗才能伤害到boss」）
      const boss = this.mobs.find(b => b.beauty && b.hp > 0);
      if (boss) {
        this._ringFx(boss.x, boss.y - 12, '#ffd166', 92, 0.55, '#fff3c4');
        this._spark(boss.x, boss.y - 16, '#ffd166', 14, 80);
        this.shake = 5;
        this.float('天狗护体已破！', '#ffd166', boss.x, boss.y - 54, 14);
        Sfx.play('levelup');
      }
    }
    if (m.boss) {
      this._spark(m.x, m.y - 16, '#c8a2ff', 14, 90);
      const text = Equip.gainOrMerit(r, r.layer, '妖王遗宝：');   // 妖王必掉装备（更强则自动换装）
      this.float(text, '#ffd166', this.px, this.py - 60, 12);
      this._bossLootText = text;                      // 过关面板上再报一遍：浮字会被紧跟着弹出的面板盖掉
      this.mobsLeft = 0;
      this._bossCleared();
      return;
    }
    const lv0 = r.lv;
    if (this.quota) this.roomKills++;                 // 讨伐配额：只认击杀数
    this._freeIntKill();                              // 连杀免息（批3钩子a）：lever 常驻全局判定，波初15秒内杀满15只当场冲销当波利息（账在 _debtInterest 落的 _freeInt）
    let slDrop = CONFIG.ROGUE.SHENLI_PER_KILL * (m.drop > 1 ? m.drop : 1);
    if (this._skillSlLeft != null) {                  // 单次技能击杀回灵上限（2026-12-09 用户拍：防怪海一发回满无限连放）
      slDrop = Math.min(slDrop, this._skillSlLeft);
      this._skillSlLeft -= slDrop;
    }
    const drop = { merit: CONFIG.ROGUE.MERIT_PER_KILL * m.drop, shenli: slDrop };
    if (Talents.count(r, 7)) drop.merit += Talents.count(r, 7);   // 连斩（借壳）：击杀功德+1
    Rogue.gainKill(drop);
    // 死亡碎裂粒子（按妖物主色）
    const col = { green: '#2ecc71', red: '#e74c3c', purple: '#9b59b6', gold: '#f1c40f' }[m.variant] || '#fff';
    this._spark(m.x, m.y - 14, col, 16, 80);
    this._ringFx(m.x, m.y - 14, '#fff3c4', Math.round(24 * (m.scale || 1.65)), 0.22, col);   // 击杀光环：妖倒下那一下炸一圈（原只有火星，暗底上不起眼——2026-12-19 打击感包）
    this._ringFx(m.x, m.y - 14, '#ffffff', Math.round(14 * (m.scale || 1.65)), 0.13);      // 里圈白闪：外圈单独一圈细线摆场实拍偏弱，叠一层更小更快的白圈才有「炸开」的分量
    Sfx.play('die', this._streak - 1);                // 连斩内逐杀升半音（最多升一个八度），断了从头数
    this.float(`+${drop.xp || CONFIG.ROGUE.XP_PER_KILL}经验`, '#a8e6cf', m.x, m.y - 34, 11);
    this.float(`+${drop.merit}功德`, '#ffd166', m.x + 8, m.y - 20, 11);
    if (drop.shenli > 0) this.float(`+${drop.shenli}灵力`, '#c8a2ff', m.x - 8, m.y - 46, 11);
    if (r.lv > lv0) {
      Sfx.play('levelup');
      this._ringFx(this.px, this.py - 10, '#ffe66d', 64, 0.45);
      this.float(`Lv.${r.lv} 升级！`, '#ffe66d', this.px, this.py - 52, 14);
    }
    this.mobsLeft = this.mobs.length;                // 含妖王：小怪清光而妖王存活不算清房
    if (r._awakened && r._awakened.bing && m.frozen) {   // 冰葬（冰道觉醒，批3）：冻结/定身中的妖被杀时碎裂——75px 溅 0.8×攻 + 命中者减速 60% 1.5s（补「冻死无下游」断件，-20% 强度换控场）
      this._fireFx(m.x, m.y, 75);
      this._ringFx(m.x, m.y - 10, '#6ab4f0', 90, 0.35);
      this.float('冰葬！', '#6ab4f0', m.x, m.y - 44, 12);
      for (const t of this.mobs.slice()) {
        if (!t.dead && t.hp > 0 && U.dist(t.x, t.y, m.x, m.y) <= 75) {
          this._dealDamage(t, Math.round(Talents.atk(r) * 0.8 * this._outMult()), '冰葬');
          if (t.hp > 0 && !t.chill) t.chill = { t: 1.5, mult: 0.4 };   // 减速60%（mult=移速倍率0.4），不刷新已有减速
        }
      }
    }
    if (m.behavior === 'split' && !m._splitMini && !(opts && opts.noSpawn)) {   // 分裂妖：死亡裂成两只小妖（不再分裂；灭杀技清屏不触发）
      for (let k = 0; k < 2; k++) {
        const s = this._mobStats('split', this.cfg.layer, { skin: m.skin });   // 裂出的小妖继承本皮（小蜂同款，带名带档）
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

  // ---- 天降奇石·全屏灭杀技（2026-11-25 用户拍板）：集满3~4颗奇石手点引爆（2026-12-15 用户拍），立绘切屏+全场清杀+配额直接杀满，停一拍再进下一波 ----
  _castWipe() {
    const r = Rogue.run;
    if (this.modal || this.state !== 'fight' || this.bossWave) return;   // 终关妖王不吃这套；弹窗开着不响应
    if ((r.stoneHave || 0) < (r.stoneNeed || 999)) return;
    r.stoneHave = 0;
    r.stoneNeed = Origins.has(r, 'hongdou') ? 1 : U.randInt(CONFIG.ROGUE.STONE.min, CONFIG.ROGUE.STONE.max);   // 下一轮所需重掷（数量不定；红豆恒1，2026-12-15 用户拍「一颗奇石就能发动」）
    this._wipeCutT = 2.00;                            // 仙人立绘切屏（2026-12-10 用户令：仙人抚我顶，结发授长生；时长跟技能切屏一样=2.00s：0.16s 快进 + 1.52s 稳停 + 0.32s 淡出）
    Sfx.play('levelup');
    this._wipeWait = CONFIG.ROGUE.STONE.waitAfter;    // 清屏后等待，再刷下一波
    this.shake = 8; this._hitstop(0.12);
    for (const m of [...this.mobs]) this._killMob(m, { noSpawn: true });   // 全场清杀：功德/经验/图鉴照常结账，分裂不触发
    this.roomKills = Math.max(this.roomKills, this.quota);   // 配额视为杀满：本波直接完成
    this.mobs.length = 0; this.mobsLeft = 0;
    this.bullets.length = 0; this._rotPuddles.length = 0; this.hazards.length = 0;   // 一并清掉场上弹幕/尸沼/毒沼/预警圈与勾魂，防清屏等待期被残留伤害打死
    this._hookT = 0; this._hookBX = null;
    this.float('清 屏 ！', '#ffd166', 180, this.mapY + 150, 20);
    if (Origins.has(r, 'hongdou') && r.hp > 1) {      // 红豆代价：放必杀折寿1条（最后一条不收，照典当契「最后一条不收」先例；2026-12-15 用户拍）
      r.hp -= 1;
      this.float('-1条命 - 红豆', '#ff6b81', 180, this.mapY + 180, 13);
    }
  }

  _wipeArt(cls, suffix) {                             // 切屏立绘：优先二转/一转专属立绘 → 本模式对应切屏图(_atk/_land) → 正式横图 ultImgs → 像素立绘兜底
    const suf = suffix || '_atk';
    const rr = Rogue.run && Rogue.run.mode ? Rogue.run : null;
    const mk = rr && rr.mode;
    const b1 = rr && rr.branch1;
    const b2 = rr && rr.branch2;
    this._wipePh = this._wipePh || {};
    const ck = [cls, mk || '', b1 || '', b2 || '', suf].join('|');   // 缓存键带上转职态，同房转职立刻切新立绘
    if (this._wipePh[ck]) return this._wipePh[ck];
    const ma = Assets.modeArt || {};
    const branchArt = (b2 && (ma[(mk || 'normal') + '_' + b2] || ma['normal_' + b2]))
      || (b1 && (ma[(mk || 'normal') + '_' + b1] || ma['normal_' + b1]));
    const slot = branchArt || (mk && (ma[mk + suf] || ma[mk + '_atk']));
    const src = slot || Assets.ultImgs[cls] || Pixel.portraits[cls] || (Pixel.sprites && Pixel.sprites[cls]);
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
    g.drawImage(src._bm || src, 120 - dw / 2, 96 - dh / 2 + 10, dw, dh);   // 精灵壳→真位图（2026-12-07 真机根修）
    this._wipePh[ck] = cv;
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
    this._waveNext();
  }

  _bossCleared() {
    const res = Rogue.onBossCleared();
    const r = Rogue.run, B = CONFIG.BRANCH, next = res.nextLayer || r.layer + 1;
    // 转职=平民专属翻盘机制（2026-12-01 用户拍：一转二转都留，氪佬/DU狗两档无转职）——补出关口同样只认平民
    // 终极关通关：转职补出优先于结算（跳层直达终关的，不该白拿通关却没见过二转）
    if (res.win && r.mode === 'normal' && r.branch1 && !r.branch2) {
      this._pendingWin = true;
      this.state = 'branch'; this.modal = { kind: 'branch2', nextLayer: next }; return;
    }
    if (res.win && r.mode === 'normal' && !r.branch1) {
      this._pendingWin = true;
      this.state = 'branch'; this.modal = { kind: 'branch1', nextLayer: next }; return;
    }
    if (res.win) { this.state = 'win'; Rogue.run.won = true; Sfx.play('win'); Main.onRunWin(); return; }
    Sfx.play('chest');
    if (!Rogue.run._champagne && CONFIG.layerCfg(r.layer).isBossLayer) {    // 半路妖王：别高兴太早（每局一次）
      Rogue.run._champagne = true;
      Rogue.run._taunt = '大的要来了';
    }
    // 波流关底妖王（第 3/6 关，2026-12-02 用户令「补上妖王」）的过关面板：奖励一句 + 妖王遗宝 + 新解锁的命格（名字品阶色 + 效果），点「确定」进下一关。
    // 买路钱在总台交过、转职在跨关那一步（_waveNext）弹过、妖气在总台「继续深入」加过——所以不走下面那套旧层末面板
    // （深 入/押下一层/见好就收/重玩那套是门牌时代的决策点，留在下面没删，波流里到不了）
    this.state = 'bossGate';
    this.modal = { kind: 'bossGate', nextLayer: next, msg: res.msg || '', unlocked: res.unlocked || 0, unlockedId: res.unlockedId || 0, unlockedTalent: res.unlockedTalent || 0, loot: this._bossLootText || '' };
    return;
    // 转职关口：一转=打完第二层弹（L1=3）/二转=打完第五层弹（凡间 branch2=6，用户定 2026-11-27；跳层漏掉在后续关补出）——仅平民档（2026-12-01 用户拍）
    const L2 = CONFIG.diffOf(r).branch2;
    if (r.mode === 'normal' && !r.branch1 && next >= B.L1) { this.state = 'branch'; this.modal = { kind: 'branch1', nextLayer: next }; return; }
    if (r.mode === 'normal' && r.branch1 && !r.branch2 && next >= L2) { this.state = 'branch'; this.modal = { kind: 'branch2', nextLayer: next }; return; }
    this.state = 'layer';
    this.modal = { kind: 'layer', nextLayer: next, gate: res.gate, bet: res.bet, msg: res.msg, unlocked: res.unlocked || 0 };
  }

  // ---- 30波波间循环 ----
  _waveClear() {                                      // 清波：保底奖励（妖气倍率+押中×2）+ 每5波/闸波开总台（决策红线：必须手点）
    const r = Rogue.run;
    let mult = Rogue.yaoMult(r);                      // 深入妖气：波间保底倍率上浮（+0.1/点）
    let betHit = false;
    if (r._waveBet === r.wave) { mult *= 2; r._waveBet = 0; betHit = true; }   // 上一台押的注，这波兑现（终关波30没有波间结算=不算兑现）
    let stakeHit = false;
    if (r._awakened && r._awakened.ming && r._intStakeWave === r.wave) { mult *= 2; r._intStakeWave = 0; stakeHit = true; }   // 利息转筹码（批3钩子c，随命线觉醒白送）：付息那 1 段买下一波波间保底×2（账落 _debtInterest；终关波30无波间结算=同押注口径自然作废）
    const base = Math.round((12 + r.layer * 2) * (1 + 0.3 * Talents.count(r, 13)) * mult * (r._vowGain || 1));   // 稳手（借壳）：波间奖励+30%/层；心魔誓言本局功德获取+X%（2026-12-07 用户拍）
    r.merit += base;
    r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 2);
    this.float(`奖励 - 功德+${base} 灵力+2`, '#ffd166', 180, this.mapY + 120, 12);
    if (betHit) this.float('下波翻倍 - 本波收获已×2', '#ff9f6b', 180, this.mapY + 144, 12);
    if (stakeHit) this.float('利息转筹码 - 本波保底×2', '#ff9f6b', 180, this.mapY + 160, 12);
    if (Origins.has(r, 'tianyan')) {                  // 天眼通：清波先知下一波掉什么（不得闲的不空手在预掷时同样生效）
      let roll = Math.random();
      const T = this._dropTable();
      if (roll >= T[3] && Origins.has(r, 'budexian')) roll = Math.random() * 0.65;
      r._dropAhead = roll;
      this.float(`下波 - ${this._dropLabel(roll)}`, this._dropColor(roll), 180, this.mapY + 168, 12);
    }
    const full = r.wave === 3 || r.wave % 5 === 0 || (CONFIG.ROGUE.TOLL_WAVES || []).includes(r.wave);   // 总台：每5波（5/10/15/20/25）+闸波（9/15/21/27）+第3波（2026-12-05 用户拍「1可以」：老周两轮最深第4波，总台第5波才开=赌桌这套他一回没摸到；第3波=第1关打完那一下，无闸无翻倍邀局无重抽钮，只多摆一次台）
    const askWave = full || Origins.has(r, 'guzhu');       // 孤注：每波都开台（只挑宝不问深入，M5 口径）
    if (askWave) {
      this.state = 'waveask';
      const n = (Origins.has(r, 'shuangtiao') ? 4 : Origins.has(r, 'guzhu') ? 2 : 3) + (Origins.has(r, 'duoyi') ? 1 : 0);   // 双挑四件 / 孤注两件 / 常规三件；多一件：永远再+1（全模式）
      const opts = [];
      for (let i = 0; i < n; i++) opts.push(Equip.roll(r.layer + 2, r));   // 传 r=挑宝三/四件全是本局没拿过的宝物（2026-12-09 谱唯一性）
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
      const gain = Math.round((18 + r.layer * 2) * Talents.evMult(r) * (Origins.has(r, 'jubao') ? 2 : 1) * (r._vowGain || 1));   // 聚宝：奇遇翻倍；心魔誓言本局功德获取+X%（2026-12-07 用户拍）
      r.merit += gain;
      r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 3);
      this.float(`奇遇 - 功德+${gain} 灵力+3`, '#ffd166', 180, this.mapY + 150, 13);
      this._waveNext();
    } else if (roll < T[3] && !Origins.has(r, 'kongshou')) {   // 补给：功德+随机装备（空手：补给改判无事）
      const merit = Math.round(22 + r.layer * 3) * (Origins.has(r, 'zhaocaijin') ? 2 : 1);   // 招财进宝：补给功德翻倍
      this.state = 'chest'; Sfx.play('chest');
      let eq = Equip.roll(r.layer + (Origins.has(r, 'zhaocaijin') ? 4 : 1), r);
      if (r._purpleFirst) {                        // 紫装保底（2026-12-10 黑市批）：本局头一件补给必出紫以上——低阶就重掷（rollTier 各阶权重恒正，哪关都掷得出），保证只罩头一件
        r._purpleFirst = false;
        if (eq.tier < 3) {
          let tries = 0;
          do { eq = Equip.roll(r.layer + (Origins.has(r, 'zhaocaijin') ? 4 : 1), r); } while (eq.tier < 3 && ++tries < 600);
        }
      }
      this.modal = { kind: 'chest', merit, equip: eq, title: '补给', _meritPending: true };
    } else {
      if (Origins.has(r, 'shiyi')) {                  // 拾遗：空手也有拾获
        const g = Math.round(8 * Talents.evMult(r) * (r._vowGain || 1));   // 心魔誓言本局功德获取+X%（2026-12-07 用户拍）
        r.merit += g;
        this.float(`路上捡钱 - 功德+${g}`, '#ffd166', 180, this.mapY + 150, 12);
      }
      this._waveNext();
    }
  }

  _waveNext() {                                       // 推进波次：跨关重建房间（STAGES 机制横幅换幕），同关原地再战
    const r = Rogue.run;
    r.wave++;
    this._pawnToll();                                 // 典当契：新一波开始先还债（同关推波；跨关由进房时收）
    this._debtInterest();                             // 透支利息：同上守卫，跨关分支进新房由构造器收（_intWaved 挡重复）
    this._juebieshiFX();
    if (Rogue.isFinalWave(r.wave)) {                  // 第30波：终关妖王
      this.stage = 10;
      this.quota = 0; this.roomKills = 0;
      this.mobs.length = 0; this.mobsLeft = 0;
      this.state = 'fight';
      this.banner = { text: '终关妖王 - 渡劫', t: 3 };
      this.bossWave = true;
      this._spawnBoss();
      Main.saveMidrun(this.cfg);                      // 波开打前落盘：首死重打=重开本波（用户定：不是继续，也不回退关头）
      return;
    }
    const st = Rogue.waveStage(r.wave);
    if (st !== this.stage) {                          // 跨关：心回满（关末结息），房间重建换机制横幅
      const bossAhead = Rogue.bossGate(this.stage) && st === this.stage + 1 && !(r._bossBeat && r._bossBeat[this.stage]);   // 前面有妖王闸：这次回满跳过，只留打赢妖王那一次（2026-12-03 用户拍「收成一次」，别打完回两回）
      if (CONFIG.ROGUE.MODES[r.mode].empty) {
        r._pendFloat = { text: '折寿过度 - 寿命回不来', color: '#ff6b81' };   // 跨关要重建房间、旧房浮字活不过当帧，转存到新房开打后放（2026-12-03 老周第9轮「回命没解释」）
      } else {
        if (!bossAhead) {
          r.hp = Talents.maxHp(r);
          r._pendFloat = { text: '过关结算 - 寿命回满', color: '#7de89a' };     // 同上转存：原来当场放完就被 startNextLayer 的新房带走，玩家从没看见过这句
        }
        if (Origins.has(r, 'shunfeng')) r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + 1);   // 顺风局：层末灵力+1（跟回满分开口，妖王闸前也照给）
      }
      // 转职关口挂波流：关4末（波12清完）一转 / 关8末（波24清完）二转；跳层漏掉的在终关补出（_bossCleared 兜底保留）——仅平民档（2026-12-01 用户拍：转职=平民翻盘机制，氪佬/DU狗无转职）
      const B = CONFIG.BRANCH, L2 = CONFIG.diffOf(r).branch2;
      if (r.mode === 'normal' && !r.branch1 && this.stage >= B.L1) { this.state = 'branch'; this.modal = { kind: 'branch1', nextLayer: st }; return; }
      if (r.mode === 'normal' && r.branch1 && !r.branch2 && this.stage >= L2) { this.state = 'branch'; this.modal = { kind: 'branch2', nextLayer: st }; return; }
      this.stage = st;
      Main.startNextLayer(st);
      return;
    }
    this.quota = Rogue.waveQuota(r.wave, st);
    this.roomKills = 0;
    this._buffTagged = false;
    this.mobs.length = 0; this.mobsLeft = 0;
    this._stageInit(st);
    this._waveBanner();
    if (r._waveBet === r.wave) this.banner = { text: '会赢的（翻倍局）', t: 2.5 };   // 押中横幅：同关推波也喊一嗓子（跨关由 startNextLayer 喊）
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
        this.banner = { text: `BGM蜕变 - ${o.names[s]}`, t: 3 };   // （阶名）摘掉：阶名退役后空档会画出空括号（2026-12-18 用户拍阶名退役）；头一词随 BGM 批换
        this.float(`★ ${o.names[s]} 蜕变 - ${o.descs[s]}`, '#ffd166', 180, this.mapY + 140, 14);
        Sfx.play('event');
      }
    }
  }


  // ---------- 挂机托管：杂活弹窗自动抉择（技能/奇遇/层末/闸口不在此列，必须人点） ----------
  _autoModal() {
    const M = this.modal, r = Rogue.run;
    if (!M) return;
    if (M.kind === 'chest') {
      this._chestOk();                                // 收下 → 若有装备转装备抉择
    } else if (M.kind === 'equip') {                  // 挂机：只装更强的
      if (Equip.score(M.item) > Equip.score((r.equip || {})[M.item.slot])) Equip.putOn(r, M.item);
      this.modal = null; this._waveNext();
    }
  }

  // 宝箱收下：有装备则转入装备抉择弹窗，否则直接开门
  _chestOk() {
    const M = this.modal, r = Rogue.run;
    if (M && M._meritPending) {                       // 波间补给：领取时才真实入账（弹窗只报数不进账的活bug；走统一收支口，读狗局吃×3倍率与波间保底同口径）
      Rogue.gainMerit(r, M.merit);
      r.shenli = Math.min(Rogue.shenliCap(r), r.shenli + CONFIG.ROGUE.CHEST.shenli);
      M._meritPending = false;
    }
    if (M && M.equip) { this.modal = { kind: 'equip', item: M.equip }; return; }
    this.modal = null; this._waveNext();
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
      if (Main.room) {
        const col = CONFIG.BRANCH.B1[r.branch1].color || '#ffe66d';
        Main.room._ringFx(Main.room.px, Main.room.py - 12, col, 64, 0.55, '#fff3c4');   // 转职换装光环：进房即有蜕变仪式感
        Main.room._spark(Main.room.px, Main.room.py - 18, col, 16, 75);
        if (Main.room.cfg.type !== 'boss') Main.room.banner = { text: `一转 - ${CONFIG.BRANCH.B1[r.branch1].name}`, t: 2.5 };   // 紧跟着是关底妖王房（第 3 关末）就让「妖王出阵」横幅留着，别盖掉
      }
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
      if (Main.room) {
        const col = sch.color || '#ffe66d';
        Main.room._ringFx(Main.room.px, Main.room.py - 12, col, 78, 0.65, '#fff3c4');
        Main.room._spark(Main.room.px, Main.room.py - 18, col, 22, 90);
        if (Main.room.cfg.type !== 'boss') Main.room.banner = { text: `二转 - ${sch.name}`, t: 2.5 };
      }
      return true;
    }
    return false;
  }

  // ---------- 弹窗交互 ----------
  onClick(x, y) {
    const bid = UI.hit(x, y);
    if (!bid) return;
    if (bid.startsWith('dbg_')) { this._dbgAct(bid); return; }   // 调试面板（2026-12-09 用户拍）：先于一切弹窗路由，验特效不用真玩一局
    if (this.modal && this.modal.kind === 'tip') {    // 教学定格：点确定才走，一条出完出下一条
      if (bid === 'tipBet') {                         // 怂恿offer「邪道人人如龙」：先弹转投说明与代价，再问一次「转不转」才转（2026-12-03 用户拍「再询问一次」——老周第9轮：说明弹窗只有确定没有反悔路=「那是上套」）
        this.modal = {
          kind: 'tip',
          texts: ['这就转投邪修模式？ - 整局重开，这局进度清零 - 开局可选高级BGM - 开局送高级宝物一件'],
          launchLever: true, confirmBet: true, after: this.modal.after,
        };
        return;
      }
      if (this.modal.confirmBet) {                    // 确认弹窗只有「转DU狗/不转了」两钮（2026-12-03 用户拍）
        if (bid === 'tipBetGo') {
          const diff = Rogue.run.diff;
          this.modal = null;
          Main.launchRun('taoist', diff, 'lever');    // 走选档同一条launch链（读狗馈赠/高级宝物/-99999赊账全套自带），落命格三选一
          return;
        }
        if (bid === 'tipBetNo') {                     // 反悔：留在平民局接着打
          this.state = this.modal.after || 'fight';
          this.modal = null;
          return;
        }
        return;                                       // 点别处不吞不跳
      }
      if (bid !== 'tipOk') return;
      if ((this.modal.texts[0] || '').indexOf('修仙的钱我出了') >= 0)   // 婉拒怂恿（点了「我是正道的光」）：格言补刀，下一间房门口飘（2026-12-03 用户拍）
        Rogue.run._taunt = '不修仙的人才是最贪婪的，因为他想劳而不获';
      this.modal.texts.shift();
      if (!this.modal.texts.length) { this.state = this.modal.after || 'fight'; this.modal = null; }
      return;
    }
    const r = Rogue.run;
    if (this.modal && (this.modal.kind === 'branch1' || this.modal.kind === 'branch2')) {
      this._pickBranch(this.modal, bid);
      return;
    }
    if (this.modal && this.modal.kind === 'talent' && bid.startsWith('talent')) {
      const idx = +bid.slice(6);
      const picked = this.modal.picks[idx];
      Sfx.play('talent');                             // 选卡音效（2026-12-10 拍板①）：升级/宝箱/奇遇都有音唯选卡哑火，补齐奖励节拍；符卡同响=对称不改变相对曝光
      Talents.onPick(r, picked.id);
      this._auraFlash = { tier: picked.growth ? 1 + Talents.gstage(r, picked.id) : picked.tier, t0: performance.now(), dur: 900 };   // 主角光焰：这张牌的颜色融进原来的色块（0.9 秒过渡，拿牌要看得见）
      r.pendingPicks--;
      this.float('悟得：' + picked.name, '#ffe66d', 180, 300, 14);
      if (r.pendingPicks > 0) {
        const picks = Talents.draw3(r);
        if (Origins.has(r, 'xueer')) {                // 学而不厌：连升多级后续弹窗同样补足四选一
          const extra = Talents.draw3(r).find(o => !picks.some(p => p.id === o.id));
          if (extra) picks.push(extra);
        }
        this.modal.picks = picks;
        this.modal.fresh = !!r._freshTalentShown;      // 常规连升后续手仍不报（保底那张只在头一手里，_freshTalentShown 已在头一手取走）；连破两档排队兑现的手 draw3 会再置真=逐张都报「已解锁新心法」（2026-12-10 拍板⑪）
        r._freshTalentShown = null;
      }
      else { this.modal = null; this.state = this._talentBack || 'fight'; this._talentBack = null; }
      return;
    }
    if (this.modal && this.modal.kind === 'gift') {
      if (bid === 'gift_ok') { this.modal = null; this.state = 'fight'; if (this._debutQueue && this._debutQueue.length) this._nextDebut(); else this._flushTips('fight'); }   // 馈赠收下即开打；排队的首见与教学提示按序补上
      return;
    }
    if (this.modal && this.modal.kind === 'awaken') {   // 流派觉醒（批2）：单钮「继续」，台面还原到弹窗前的状态
      if (bid === 'awaken_ok') { this.modal = null; this.state = this._awakenBack || 'fight'; this._awakenBack = null; }
      return;
    }
    if (this.modal && this.modal.kind === 'fuse') {     // 七彩命格融合（彩蛋「普通人罢了」2026-12-11 用户拍）：单钮继续
      if (bid === 'fuse_ok') { this.modal = null; this.state = this._fuseBack || 'fight'; this._fuseBack = null; }
      return;
    }
    if (this.modal && this.modal.kind === 'contract') {
      if (bid === 'ct_none') { this.modal = null; this.state = 'fight'; if (this._debutQueue && this._debutQueue.length) this._nextDebut(); else this._flushTips('fight'); }   // 都不签：空手上桌（弹窗永不困死人），排队的首见与教学提示按序补上
      else if (bid.indexOf('ct_') === 0) this._signContract(+bid.slice(3));
      return;
    }
    if (this.modal && this.modal.kind === 'waveask') { this._waveAskClick(this.modal, bid); return; }   // 结算界面/读狗押局 → room_table.js
    if (this.modal && this.modal.kind === 'event') {
      const M = this.modal;
      if (M.resultText) {                              // 结果面板：继续 → 跳层/开门
        if (bid === 'ev_ok') {
          this.modal = null;
          if (r.pendingJump != null) { const t = r.pendingJump; r.pendingJump = null; Main.jumpToLayer(t); return; }
          this.state = 'clear';
          this._waveNext();
        }
        return;
      }
      if (bid === 'ev_leave') {                        // 逃生舱：奇遇可以不选直接走（弹窗永不困死人）
        this.modal = null;
        this.state = 'clear';
        this._waveNext();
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
      else if (bid === 'eq_drop') { const back = 8 * (M.item.tier + 1); r.merit += back; this.float(`折成功德 +${back}`, '#ffd166', 180, 300, 12); }
      else return;
      this.modal = null;
      if (M._keepDoors) return;                      // 教学首胜赠装：门已开好，只收装备不重掷
      this._waveNext();
      return;
    }
    if (this.modal && this.modal.kind === 'bag' && (bid === 'bagTabItems' || bid === 'bagTabEquip' || bid === 'bagTabTreasure')) {
      this.modal.tab = bid === 'bagTabEquip' ? 'equip' : bid === 'bagTabTreasure' ? 'treasure' : 'items';   // 弹窗页签：装备/宝物/行囊（2026-12-04 四钮拆分）
      return;
    }
    if (this.modal && this.modal.kind === 'bag' && bid.startsWith('use')) {
      if (performance.now() < (this._bagUseLock || 0)) return;   // 行囊用道具短防连点：挡住手抖双击误用滑上来的下一件道具（不锁「合上」按钮）
      const id = bid.slice(3);                         // 堆叠制钮=种类slug（usehuichun），同一格连用颗颗递减
      const ROOM_FX = {                               // 战斗现场结算的三件（照护身符房间侧处理先例，Events.use 不掺战斗）
        qingxinfu: () => {
          this.frozen = 0; this.holdT = 0; this.holdKind = null; this.slowT = 0;
          r._ccFreeUntil = performance.now() / 1000 + 1.5;
          return '清心定神，解除控制效果。';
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
      let text = null, refused = false;
      if (id && ROOM_FX[id]) {
        text = ROOM_FX[id]();
        Events.take(r, id);                          // 战斗现场三件照堆叠扣一颗
      } else if (id) {
        const n0 = Events.count(r, id);
        text = Events.use(r, id);
        refused = !!text && Events.count(r, id) === n0;   // 有回话却没消耗=被拒（功德为负，回血道具锁死）
      }
      if (text && !refused && Origins.has(r, 'dangchu')) {   // 丹固醇（2026-12-15 用户拍健美梗）：吃进肚子的才数——行囊用掉一颗记一颗，被拒的不算；每嗑满5颗上限-1（扣减在 Talents.maxHp），报句跟在丹药回话后面
        r._dangchu = (r._dangchu || 0) + 1;
        if (r._dangchu % CONFIG.DANGCHU_BITE === 0) {
          text += ` 丹固醇 - 嗑满${CONFIG.DANGCHU_BITE}颗，寿命上限-1`;
          r.hp = Math.min(r.hp, Talents.maxHp(r));   // 上限缩了当前命跟着钳（破釜沉舟 onPick 先例，2026-12-15 实测 25/24 的悬空补的）
        }
      }
      if (text) {
        this._bagUseLock = performance.now() + 350;
        // 行囊开着时浮字画在弹窗底下被窗口盖住，改钉在行囊窗口上方的提示条里（成功/被拒都走这里）；
        // 被拒不播回血音效——原先点了没反应却响一声回血，玩家以为自己回了血（2026-12-01 实测）
        if (!refused) Sfx.play('heal');
        Object.assign(this.modal, { msg: text, msgUntil: performance.now() + 2600 });
      }
      return;
    }
    if (this.modal && this.modal.kind === 'chest') {
      if (bid === 'ch_ok') this._chestOk();            // 收下 → 装备抉择/开门
      return;
    }
    if (this.modal && this.modal.kind === 'debut') {   // 新妖首见：只有一个「知道了」；全部点完后补弹排队中的关头提示/怂恿弹窗
      if (bid === 'db_ok') { this.state = this.modal.prev || 'fight'; this.modal = null; this._nextDebut(); if (!this.modal) this._flushTips('fight'); }
      return;
    }
    if (this.modal && this.modal.kind === 'tutask') {  // 教学关进门问：练一遍 / 直接开打（2026-12-08 用户拍「第一关询问是否进入教学关卡…有跳过教学关卡的选项」）
      if (bid === 'tutGo') { this.modal = null; this.state = 'fight'; }
      else if (bid === 'tutSkip') { this.modal = null; this.state = 'fight'; Main.exitTutorial(); }
      return;
    }
    if (bid === 'tutSkip' && Rogue.run._tutorial) { Main.exitTutorial(); return; }   // 练习中途随时跳过（右上角常驻钮）
    if (this.modal && this.modal.kind === 'bossGate') {   // 关底妖王过关面板：「确定」进下一关（玩家手点，挂机不代点）
      if (bid === 'bg_ok') { const next = this.modal.nextLayer; this.modal = null; Main.startNextLayer(next); }
      return;
    }
    if (this.modal && this.modal.kind === 'layer') {
      const M = this.modal;
      if (bid === 'ly_go') {                            // 深入 / 缴买路钱过闸
        const next = M.nextLayer, gate = M.gate;
        if (gate) {
          if (!Rogue.spendMerit(r, gate.toll, r.mode === 'lever')) { this.float('功德不够 - 以命抵半或见好就收', '#ff9f9f', 180, 300, 13); return; }   // 读狗赊账：不够也放行欠更深
          this.float(r.mode === 'lever' ? `欠账过闸 -${gate.toll}（越欠越深，债主笑纳）` : `交了买路钱 -${gate.toll}（功德没丢，山大王替你存着）`, '#ffd166', 180, 300, 13);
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
        if (r.hp <= cost + 1) { this.float('命不够抵的 - 见好就收吧', '#ff9f9f', 180, 300, 12); return; }
        if (r.mode !== 'lever' && r.merit < toll) { this.float('抵了命也凑不齐半价 - 见好就收吧', '#ff9f9f', 180, 300, 12); return; }   // 读狗半价也赊
        r.hp -= cost;
        r._pledgeLeft--;
        Rogue.spendMerit(r, toll, r.mode === 'lever');
        const cry = r._pledgeLeft === 0 ? '别人恐惧我贪婪 - 命-' + cost + ' 功德-' + toll + '，过闸'
                                        : '飞升是一种智慧 - 命-' + cost + ' 功德-' + toll + '，过闸';
        this.float(cry, '#ff9f6b', 180, 300, 13);
        this.modal = null;
        Main.startNextLayer(M.nextLayer);
      } else if (bid === 'ly_bet') {                    // 押层注：押血，下层收获×2
        const next = M.nextLayer;
        const cost = CONFIG.ROGUE.LAYER_BET.base + CONFIG.ROGUE.LAYER_BET.per * next;
        if (r.hp <= cost + 2) { this.float(`命不够出（要 ${cost} 条命）`, '#ff9f9f', 180, 300, 12); return; }
        Rogue.stakeHp(r, cost);
        r._layerBet = next;
        this.float(`大哥，懂修仙？ - 支付 ${cost} 条命，下层收获×2`, '#ff9f6b', 180, 300, 12);
        this.modal = null;
        Main.startNextLayer(next);
      } else if (bid === 'ly_cash') {                   // 收手：带走净剩结算离场（体面的到头）
        this.modal = null;
        Main.cashOut();
      } else if (bid === 'ly_redraw') {                 // 命格重玩：按档过 redrawAt 层一次，功德100，重抽三选一（闸口层不开放——不能拿重玩躲买路钱）
        if (M.gate) return;
        if (r.layer >= CONFIG.diffOf(r).redrawAt && !r.originRerolled && Save.spendMerit(CONFIG.ROGUE.XIANG_REROLL_COST)) {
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
          this.banner = { text: `BGM更替 - ${o.name}`, t: 2.5 };
          return;
        }
        const next = this.modal.nextLayer;
        this.modal = null;
        Main.startNextLayer(next);
        if (Main.room) Main.room.banner = { text: `BGM更替 - ${o.name}`, t: 2.5 };
      }
      return;
    }
    if (bid === 'ultBtn' && !this.modal) this._castWipe();   // 灭杀技：集满才亮，手点引爆（挂机不代放=决策手点）；挂机钮已撤（2026-12-04 用户拍），idlerestore 路径保留：动手就脱管（room.js ix/iy 清 idle）
    else if (bid === 'eqBtn' && !this.modal) this.modal = { kind: 'bag', tab: 'equip' };   // 底栏直跳装备页（2026-12-03 用户拍）
    else if (bid === 'trBtn' && !this.modal) this.modal = { kind: 'bag', tab: 'treasure' };   // 宝物页=宝物槽+心法+功法（2026-12-04 四钮拆分）
    else if (bid === 'bagBtn' && !this.modal) this.modal = { kind: 'bag', tab: 'items' };   // 行囊页=道具+使用（原行囊页，12-04 钮名跟口径）
    else if (bid === 'bagClose') this.modal = null;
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
    const waveTag = this.waveMode ? `${CONFIG.diffOf(r).name} 第${r.layer}关 - 第${r.wave}波/30`
      : this.bossWave && r.wave ? `${CONFIG.diffOf(r).name} 第${r.layer}关 - 妖王` : `${CONFIG.diffOf(r).name}第${r.layer}/${CONFIG.diffOf(r).layers}层`;   // 关底妖王房（波流里的非波房间）：顶栏仍按关说，不退回旧的「N/10层」
    ctx.fillText(`${CONFIG.PLAYER.NAME} Lv.${r.lv} - ${waveTag}${b2n ? ' - ' + b2n : b1n ? ' - 一转' + b1n : ''}`, 10, 20);
    const yaoTxt = `妖气 ${r.yaoqi || 0} - 妖气越高，奖励越多`;   // 顶栏妖气行（2026-12-03 用户定）：文字先量宽，左列「奇石」要给它让位
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    const yaoW = ctx.measureText(yaoTxt).width;
    if (this.quota && this.state === 'fight') {       // 讨伐配额进度
      ctx.font = '11px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#9b8ae0';
      const quotaTxt = `已讨伐 ${this.roomKills}/${this.quota}`;
      ctx.fillText(quotaTxt, 10, 72);
      const rw0 = Rogue.run, need = rw0.stoneNeed || CONFIG.ROGUE.STONE.min, have = Math.min(rw0.stoneHave || 0, need);
      const ready0 = have >= need;                    // 奇石计数：必杀技进度常驻左列（集满金字提醒去底栏点）
      const stoneTxt = ready0 ? `必杀技就绪！(${have}/${need})` : `奇石 ${have}/${need}`;
      ctx.font = ready0 ? 'bold 11px "Microsoft YaHei", sans-serif' : '11px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = ready0 ? (Math.floor(performance.now() / 260) % 2 === 0 ? '#ffe66d' : '#ffd166') : '#d9b45a';
      const qx = 10 + ctx.measureText(quotaTxt).width + 12;   // 顶栏压矮（2026-12-02）：奇石挪到「已讨伐」同一行后面；右边要给「妖气」让位，挤不下就横向压扁，不出界不压字
      ctx.fillText(stoneTxt, qx, 72, Math.max(40, W - 10 - yaoW - 10 - qx));
    }
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'right';
    const inDebt = r.merit < 0;                       // 底层设定：功德为负=透支=回血药锁死，红字常驻功德栏（短字防与左侧行相撞）
    const meritTxt = inDebt ? `功德 ${r.mode === 'lever' ? '-99999' : r.merit} - 透支` : `功德 ${r.merit}`;
    const slTxt = `灵力 ${r.shenli}/${Rogue.shenliCap(r)} - 技能-${CONFIG.ROGUE.SKILL_SHENLI}/次`;
    const powTxt = `战力 ${Equip.power(r)}`;          // 战力行文字先量宽：护盾层数要贴着它的左缘排
    ctx.fillStyle = inDebt ? '#ff6b81' : '#ffd166';
    ctx.fillText(meritTxt, W - 10, 20);
    ctx.fillStyle = '#c8a2ff'; ctx.fillText(slTxt, W - 10, 38);
    ctx.fillStyle = '#7de89a'; ctx.fillText(powTxt, W - 10, 56);
    this._numRects = {                                 // 顶栏三个数的字框（点一下出说明，_numAt 用；2026-12-02）：右对齐在 W-10，三行按基线 20/38/56 各占一带
      merit: { x0: W - 10 - ctx.measureText(meritTxt).width - 8, x1: W - 2, y0: 7, y1: 27 },
      shenli: { x0: W - 10 - ctx.measureText(slTxt).width - 8, x1: W - 2, y0: 27, y1: 46 },
      power: { x0: W - 10 - ctx.measureText(powTxt).width - 8, x1: W - 2, y0: 46, y1: 65 },
    };
    if (r.shield > 0) {                              // 护盾层数改文字（2026-12-02 用户令：火焰罩让给牌面颜色，层数标在命的下一行）——挤不下就缩一号
      const powW = ctx.measureText(powTxt).width;
      ctx.textAlign = 'left';
      ctx.font = '11px "Microsoft YaHei", sans-serif';
      const sTxt = `护盾 ${Math.floor(r.shield)}层`;
      let sx = W - 10 - powW - 8 - ctx.measureText(sTxt).width;
      if (sx < 238) { ctx.font = '10px "Microsoft YaHei", sans-serif'; sx = W - 10 - powW - 6 - ctx.measureText(sTxt).width; }
      ctx.fillStyle = '#6ab4f0'; ctx.fillText(sTxt, sx, 54);
      ctx.textAlign = 'right';
      ctx.font = '12px "Microsoft YaHei", sans-serif';
    }
    ctx.fillStyle = (r.yaoqi || 0) >= 5 ? '#ff6b81' : '#ff9f6b';   // 红字阈值适配波流（最多深入8次）：≥5 就上头警告
    ctx.fillText(yaoTxt, W - 10, 74);   // 贪欲温度计：常驻看得见
    // （网贷/杠杆提示行与透支整句改画在地图层之后——HUD黑带装不下六行字，画在这里字底会被地图底衬盖掉）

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
      } else {
        const hs = 17;
        for (let i = 0; i < mh; i++) {
          const frac = U.clamp(r.hp - i, 0, 1);
          if (frac >= 0.99) { ctx.fillStyle = '#ff5f6d'; ctx.fillText('♥', 12 + i * hs, 40); }
          else if (frac > 0) { ctx.fillStyle = 'rgba(255,95,109,0.45)'; ctx.fillText('♥', 12 + i * hs, 40); }
          else { ctx.fillStyle = '#3a4166'; ctx.fillText('♥', 12 + i * hs, 40); }
        }
        if (mh <= 1 && r.hp > 0) {                        // 只有真·单命档（寿命上限1）常驻提醒；寿命+1后不再喊（用户拍：最后一条命提示去掉，2026-11-28）
          ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff6b81';
          ctx.fillText('最后一条命！', 12 + mh * hs + 4, 39);
        }
        if (Origins.has(r, 'juebieshi')) {                // 诀别诗：折算小字常驻（金色=还在淡的路上，灰字=念到头）；数字实时跟「上限-1」和关数走
          const pct = Math.round(CONFIG.juebieshiRate(r.layer) * (Talents.maxHpRaw(r) - 1) * 100);
          ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'left';
          ctx.fillStyle = pct > 46 ? '#ffd166' : pct > 0 ? '#c9cede' : '#3a4166';
          ctx.fillText(`诗 +${pct}%`, 12 + mh * hs + 4 + 72, 39);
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
    // 地牢背景：十关下行线每关一换（STAGE_BG_FILE）cover 裁绘，压暗一档保精灵可读；缺图回退旧段位表再回棋盘格
    const band = CONFIG.ROGUE.bgBand(r.layer, r.diff);
    const bandFile = (CONFIG.ROGUE.BG_BAND_FILE && CONFIG.ROGUE.BG_BAND_FILE[band]) || ('bg_' + String(band).padStart(2, '0'));
    const bgKey = this._bgShown != null ? this._bgShown : this.stage;
    const bgImg = Assets.bgImgs[(CONFIG.ROGUE.STAGE_BG_FILE && CONFIG.ROGUE.STAGE_BG_FILE[bgKey]) || bandFile] || Assets.bgImgs[bandFile];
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
    if (this._bgFade > 0) {                             // 换幕黑幕：只罩地皮不罩人（打架不断视线），借妖王出场同色
      const p = 1 - this._bgFade / 0.9;
      const a = (p < 0.5 ? p * 2 : (1 - p) * 2) * 0.9;
      ctx.fillStyle = `rgba(5,6,12,${a.toFixed(3)})`;
      ctx.fillRect(-8, this.mapY - 8, W + 16, this.MH + 16);
    }
    for (const d of this.decor) Pixel.drawSprite(ctx, Pixel.sprites[d.s], d.x, d.y, 1.4);
    if (this.walkTo) {                                  // 落点标记：脉动小圈
      ctx.strokeStyle = 'rgba(232,234,244,0.55)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.walkTo.x, this.walkTo.y, 6 + Math.sin(performance.now() / 140) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    {                                                   // 手势实时反馈：<20px=长按蓄力金圈；20~ROLL_DIST=短拖淡白寻路线；≥ROLL_DIST=长拖翻滚亮金箭头（预览真实落点）
      const pdn = Main._pd;
      if (pdn && !Main._held && this.state === 'fight') {
        const dx = Main._pl ? Main._pl.x - pdn.x : 0;
        const dy = Main._pl ? Main._pl.y - pdn.y : 0;
        const driftR = Math.hypot(dx, dy);
        if (driftR < 20) {
          const ct = Math.min(1, (performance.now() - pdn.t) / 450);
          if (ct > 0.12) {
            ctx.strokeStyle = `rgba(255,230,109,${0.75 - ct * 0.45})`; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(pdn.x, pdn.y, 4 + ct * 11, 0, Math.PI * 2); ctx.stroke();
          }
        } else {
          const R = CONFIG.ROOM;
          const xMax = R.COLS * R.TILE - 14, yMin = this.mapY + this.topPad, yMax = this.mapY + this.MH - 6;
          const isRoll = driftR >= CONFIG.PLAYER.ROLL_DIST;
          ctx.save();
          ctx.lineCap = 'round';
          if (!isRoll) {                                // 短拖：淡白虚线指向松手点
            const tx = U.clamp(Main._pl.x, 14, xMax), ty = U.clamp(Main._pl.y, yMin, yMax);
            ctx.setLineDash([5, 5]);
            ctx.strokeStyle = 'rgba(232,234,244,0.55)'; ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.moveTo(this.px, this.py - 6); ctx.lineTo(tx, ty); ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath(); ctx.arc(tx, ty, 6, 0, Math.PI * 2); ctx.stroke();
          } else {                                      // 长拖：翻滚预览箭头（就绪=亮金，回气中=灰虚线）
            const ux = dx / driftR, uy = dy / driftR;
            const dist = this._dashPlan().dist;
            const tx = U.clamp(this.px + ux * dist, 14, xMax);
            const ty = U.clamp(this.py + uy * dist, yMin, yMax);
            const ready = this._dashCd <= 0;
            const ang = Math.atan2(ty - this.py, tx - this.px);
            if (ready) {
              ctx.strokeStyle = 'rgba(255,209,102,0.28)'; ctx.lineWidth = 6;
              ctx.beginPath(); ctx.moveTo(this.px, this.py - 6); ctx.lineTo(tx, ty - 6); ctx.stroke();
              ctx.strokeStyle = 'rgba(255,230,109,0.92)'; ctx.lineWidth = 2.5;
              ctx.beginPath(); ctx.moveTo(this.px, this.py - 6); ctx.lineTo(tx, ty - 6); ctx.stroke();
              ctx.fillStyle = '#ffe66d';
              ctx.beginPath();
              ctx.moveTo(tx, ty - 6);
              ctx.lineTo(tx - Math.cos(ang - 0.45) * 11, ty - 6 - Math.sin(ang - 0.45) * 11);
              ctx.lineTo(tx - Math.cos(ang + 0.45) * 11, ty - 6 - Math.sin(ang + 0.45) * 11);
              ctx.closePath(); ctx.fill();
              ctx.strokeStyle = 'rgba(255,230,109,0.65)'; ctx.lineWidth = 1.5;
              ctx.beginPath(); ctx.ellipse(tx, ty - 2, 10, 4.5, 0, 0, Math.PI * 2); ctx.stroke();
            } else {
              ctx.setLineDash([4, 4]);
              ctx.strokeStyle = 'rgba(170,178,200,0.45)'; ctx.lineWidth = 2;
              ctx.beginPath(); ctx.moveTo(this.px, this.py - 6); ctx.lineTo(tx, ty - 6); ctx.stroke();
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(tx - Math.cos(ang - 0.45) * 9, ty - 6 - Math.sin(ang - 0.45) * 9);
              ctx.lineTo(tx, ty - 6);
              ctx.lineTo(tx - Math.cos(ang + 0.45) * 9, ty - 6 - Math.sin(ang + 0.45) * 9);
              ctx.stroke();
            }
          }
          ctx.restore();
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
    // 慧光/光柱两案的底层（光盘/光条/光环、光柱）：压在妖物、鬼仆、弹丸和主角下面——满状态面积大，盖在怪身上会挡弹幕；贴身能量罩不在这里画，照旧紧贴主角（妖物之后）
    if ((Main.auraStyle || 'shield') !== 'shield') { const tA0 = performance.now(), [ax, ay] = this._heroPos(tA0); this._drawAuraBack(ctx, ax, ay, this._auraBuild(r, tA0), tA0); }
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
      const isVar = m.variant !== 'boss' && typeof m.skin === 'string' && m.skin.endsWith('_d');   // 变种=异色皮（_d 后缀）
      if (isVar) MobLook.variantRing(ctx, m.x, m.y, m.scale);
      if (m.bossSlot === 'boss_xianzu') {              // 仙族专机：跪在机身上全场飙（2026-12-09 用户拍「脚下是飞机」+参考卡通客机图）——白机身金翼蓝窗、上下两片宽翼板张开（上金下白+红尖）：奶白流线机身/圆舷窗/大玻璃风挡/金毂红尖螺旋桨，识别件全部伸出人外
      // 飞机 v4：参考用户卡通客机图——白机身金翼蓝窗，双翼平展（room.js 同款机形）
      const t = performance.now() / 1000;
      const py = m.y - 4 + Math.sin(t * 9) * 1.6;
      ctx.save(); ctx.translate(m.x, py);
      const faceL = this.px < m.x;                   // 与 drawSprite 同一翻转口径
      if (faceL) ctx.scale(-1, 1);                   // 默认机头朝右画，机头始终对着玩家
      ctx.lineJoin = 'round';
      const OL = '#6b5340';
      for (let i = 0; i < 3; i++) {
        const a = 0.4 - i * 0.12, ph = (t * 5 + i * 0.7) % 1;
        ctx.fillStyle = `rgba(255,255,255,${(a * (1 - ph)).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(-84 - ph * 18 - i * 7, 4, 4.5 - i * 0.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-86, -4); ctx.lineTo(-120, -4); ctx.moveTo(-86, 8); ctx.lineTo(-108, 8); ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = OL;
      // 上翼：金翼身向左上张开（白中带+红尖），参考图同款配色
      ctx.fillStyle = '#f4c542'; ctx.strokeStyle = OL; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(24, -10); ctx.lineTo(-84, -40); ctx.lineTo(-62, -46); ctx.lineTo(18, -16); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#fbf7ee'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-14, -20); ctx.lineTo(-44, -30); ctx.stroke();
      ctx.strokeStyle = '#e05a4a'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(-74, -36.6); ctx.lineTo(-82, -38.6); ctx.stroke();
      ctx.lineCap = 'butt'; ctx.strokeStyle = OL; ctx.lineWidth = 2.5;
      // 高翘尾翼：金色+红顶
      ctx.fillStyle = '#f4c542';
      ctx.beginPath(); ctx.moveTo(-50, -12); ctx.lineTo(-70, -44); ctx.lineTo(-38, -14); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e05a4a';
      ctx.beginPath(); ctx.moveTo(-62, -30); ctx.lineTo(-70, -44); ctx.lineTo(-55, -29); ctx.closePath(); ctx.fill();
      // 水平尾板：白
      ctx.fillStyle = '#efe9da';
      ctx.beginPath(); ctx.moveTo(-66, -2); ctx.lineTo(-44, -4); ctx.lineTo(-42, 6); ctx.lineTo(-64, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      // 机身：奶白渐变流线舱
      const bd = ctx.createLinearGradient(0, -18, 0, 18);
      bd.addColorStop(0, '#fffdf6'); bd.addColorStop(0.55, '#f2ead8'); bd.addColorStop(1, '#d5c9b2');
      ctx.fillStyle = bd; ctx.strokeStyle = OL; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-64, -12);
      ctx.bezierCurveTo(-30, -19, 26, -19, 54, -14);
      ctx.bezierCurveTo(70, -11, 78, -5, 80, 0);
      ctx.bezierCurveTo(77, 9, 64, 15, 48, 16);
      ctx.bezierCurveTo(14, 19, -28, 18, -58, 13);
      ctx.quadraticCurveTo(-70, 11, -64, -12);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // 侧舷窗：一排圆蓝窗（尾段两颗露出）
      for (let i = 0; i < 5; i++) {
        const wx = -54 + i * 13;
        ctx.fillStyle = '#7cc4e8'; ctx.strokeStyle = '#4a90b8'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(wx, -2, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath(); ctx.arc(wx - 1.4, -3.4, 1.4, 0, Math.PI * 2); ctx.fill();
      }
      // 驾驶舱风挡：机头蓝玻璃大罩
      const ws = ctx.createLinearGradient(0, -28, 0, -12);
      ws.addColorStop(0, '#bfe9ff'); ws.addColorStop(1, '#58a8d8');
      ctx.fillStyle = ws;
      ctx.beginPath(); ctx.arc(50, -14, 11, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = OL; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(50, -14, 7, Math.PI * 1.15, Math.PI * 1.5); ctx.stroke();
      // 下翼：白翼身向左下张开（金中带+深金翼尖+红尖帽），参考图同款配色
      ctx.fillStyle = '#fbf7ee'; ctx.strokeStyle = OL; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(24, 2); ctx.lineTo(-84, 24); ctx.lineTo(-62, 32); ctx.lineTo(18, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-22, 8); ctx.lineTo(-26, 17); ctx.stroke();
      ctx.strokeStyle = '#e0a52e'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-58, 18); ctx.lineTo(-70, 21); ctx.stroke();
      ctx.strokeStyle = '#e05a4a'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-76, 22.2); ctx.lineTo(-82, 23.6); ctx.stroke();
      ctx.lineCap = 'butt'; ctx.lineWidth = 2.5; ctx.strokeStyle = OL;
      // 机头螺旋桨：金毂+红尖双叶狂转
      const hb = ctx.createRadialGradient(78, -2, 1, 78, 1, 6);
      hb.addColorStop(0, '#ffe9a8'); hb.addColorStop(1, '#e0a52e');
      ctx.fillStyle = hb; ctx.strokeStyle = OL; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(78, 1, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.save();
      ctx.translate(80, 1); ctx.rotate(t * 30);
      ctx.fillStyle = '#e05a4a';
      rrPath(ctx, -2.2, -21, 4.4, 42, 2); ctx.fill();
      ctx.rotate(Math.PI / 2);
      rrPath(ctx, -2.2, -21, 4.4, 42, 2); ctx.fill();
      ctx.fillStyle = 'rgba(224,90,74,0.18)';
      ctx.beginPath(); ctx.ellipse(0, 0, 6, 20, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore(); ctx.restore();
      }
      const skullOn = m._skullT > 0 && this._skullPhaseOn(CONFIG.THUNDER_SKULL_T - m._skullT);   // 天打雷劈：黑白骨架闪烁帧（亮帧换骨架画，暗帧露本体=本体↔骨架交替）
      if (skullOn) this._drawSkullDoudou(ctx, m.x, m.y, m.scale, m.boss, CONFIG.THUNDER_SKULL_T - m._skullT);
      else Pixel.drawSprite(ctx, spr, m.x, m.y, m.scale, m.flash, squash, this.px < m.x);
      if (m.beauty && this._tianguAlive() > 0) {        // 天狗护主金环：狗没清光=免伤肉眼可见（2026-12-09 用户拍）
        const t = performance.now() / 300;
        ctx.strokeStyle = `rgba(255,209,102,${(0.5 + 0.25 * Math.sin(t)).toFixed(3)})`; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(m.x, m.y - 12, 34 + Math.sin(t) * 3, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,159,107,0.3)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(m.x, m.y - 12, 45, 0, Math.PI * 2); ctx.stroke();
      }
      {   // 符元素染色 v2（2026-12-08 用户拍「完全看不出」加重）：本体剪影整片灌色 + 脚下色池——
        // 火灼烧=红 / 冰减速定身=蓝 / 毒掉血=绿 / 落雷=紫（短染0.4s）；多状态叠染
        const tints = [];
        if (m.burn) tints.push('#ff5a3c');
        if (m.chill || m.frozen) tints.push('#6ab4f0');
        if (m.poison) tints.push('#7de89a');
        if (m._eleTint) tints.push(m._eleTint.c);
        if (tints.length && !skullOn) {               // 骨架闪烁帧不叠染色剪影（会把本体精灵盖回骨架上）
          const flip = this.px < m.x;
          const pulse = 0.55 + Math.sin(performance.now() / 220) * 0.1;   // 呼吸明暗：活的染色不是死贴纸
          const a = tints.length > 1 ? 0.4 : pulse;
          for (const tc of tints) {
            ctx.save();
            ctx.globalAlpha = a;
            Pixel.drawTint(ctx, spr, tc, m.x, m.y, m.scale, flip);
            ctx.restore();
            const rgba = `rgba(${parseInt(tc.slice(1, 3), 16)},${parseInt(tc.slice(3, 5), 16)},${parseInt(tc.slice(5, 7), 16)},`;
            ctx.fillStyle = rgba + '0.45)';
            ctx.beginPath(); ctx.ellipse(m.x, m.y - 2, 14 * m.scale, 5.5 * m.scale, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = rgba + '0.85)';
            ctx.beginPath(); ctx.ellipse(m.x, m.y - 2, 7 * m.scale, 2.8 * m.scale, 0, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      // 血条贴在精灵头顶上方（按实际精灵高度偏移）；满血小怪不画，减少画面噪音
      const barY = m.y - spr.height * m.scale - 7;
      const w = 28 * (m.scale / 1.5);
      if (m.hp < m.maxHp || m.boss || m.miniboss) {
        ctx.fillStyle = '#10131f'; ctx.fillRect(m.x - w / 2, barY, w, 5);
        ctx.fillStyle = m.boss || m.miniboss ? '#ff9f6b' : '#ff6b81';
        ctx.fillRect(m.x - w / 2, barY, w * U.clamp(m.hp / m.maxHp, 0, 1), 5);
      }
      if (m.affix) {                                      // 精英字：怪名常显后让位到第二行
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe66d'; ctx.fillText('精英·' + m.affix, m.x, barY - 16);
      }
      const modeName = m.variant !== 'boss' ? DEBUT_NAMES[m.behavior || m.variant] : null;   // 特殊怪=模式名（与首见弹窗同源；水鱼精归队吐弹妖）
      if ((modeName || m.name) && !m.boss) {              // 怪名常显（用户定）：特殊怪红字模式名（变种加前缀），普通怪浅白精灵名
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = modeName ? '#ff6b81' : (isVar ? '#8a93a8' : '#dfe6ff');   // 特殊怪红名；普通怪本体白/换色变种灰蓝
        ctx.fillText(modeName ? (isVar ? '变种' : '') + modeName : m.name, m.x, barY - 5);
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
        ctx.fillStyle = '#ff6b81'; ctx.fillText(`妖王 - ${m.bossName}`, m.x, barY - 5);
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
    // 脚下翻滚回气环：冷却中贴地画进度弧，回气完成瞬间亮环微扩闪一下（2026-12-08 用户拍）
    if (this._dashCd > 0 || this._dashReadyT > 0) {
      ctx.save();
      ctx.translate(this.px, this.py - 2);
      ctx.scale(1, 0.45);
      if (this._dashCd > 0) {
        const prog = U.clamp(1 - this._dashCd / (this._dashCdMax || CONFIG.PLAYER.DASH_CD), 0, 1);
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,209,102,0.88)'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(0, 0, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog); ctx.stroke();
      } else {
        const q = 1 - this._dashReadyT / 0.35;
        ctx.strokeStyle = `rgba(255,230,109,${(0.9 * (1 - q)).toFixed(3)})`; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(0, 0, 17 + q * 8, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
    // 行走弹跳 + 攻击前冲 + 朝向翻转（静态占位图也有活气）
    const tNow = performance.now();
    const sq = this.moving ? 1 + Math.sin(tNow / 90) * 0.055 : 1 + Math.sin(tNow / 150) * 0.03;
    const [px0, py0] = this._heroPos(tNow);
    const accent = r.branch1 === 'gui' ? '#9be8d8' : '#ffd166';
    // 场上主角 = 二转流派形象 → 一转形象（符修/鬼仙） → 模式初始形象（modeUnit 归一烘版） → 兜底豆丁
    const mu = Assets.modeUnit || {};
    const heroSpr = (r.branch2 && (mu[(r.mode || 'normal') + '_' + r.branch2] || mu['normal_' + r.branch2]))
      || (r.branch1 && (mu[(r.mode || 'normal') + '_' + r.branch1] || mu['normal_' + r.branch1]))
      || (r.mode && mu[r.mode])
      || Pixel.sprites[r.cls + '_' + (r.mode || '')] || Pixel.sprites[r.cls];
    // 翻滚残影：画在光焰与本体后面，按存续时间自然淡出（仙二代三倍距拉出一长串）
    for (const g of this._dashGhosts) {
      const a = (1 - g.t / g.dur) * 0.48;
      if (a <= 0.02) continue;
      ctx.save();
      ctx.globalAlpha = a;
      Pixel.drawSprite(ctx, heroSpr, g.x, g.y, 1.3, 0, 1, g.face < 0);
      ctx.restore();
    }
    const aura = this._auraBuild(r, tNow);           // 主角光焰：贴身能量罩的底壳紧贴主角画在背后（绝不遮挡角色）；慧光/光柱的底层已在妖物之前画过，这里只给前景粒子用
    if ((Main.auraStyle || 'shield') === 'shield') this._drawAuraBack(ctx, px0, py0, aura, tNow);
    Pixel.drawSprite(ctx, heroSpr, px0, py0, 1.3, this.playerFlash, sq, this.face < 0);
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
    // 挥砍动作：扇形刀光 + 残影刀身（0.22s 一整击）
    if (this.swingT > 0) {
      const p = 1 - this.swingT / 0.22;
      const sweep = U.lerp(this.swingA0, this.swingA1, Math.min(1, p * 1.4));
      const fade = 1 - p;
      ctx.save();
      ctx.translate(px0, py0 - 14);
      ctx.lineCap = 'round';
      {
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
    this._drawAuraFront(ctx, px0, py0, aura, tNow);  // 主角光焰前景：薄边光轮廓+前掠火舌+蓝白闪电弧与电火花，人物正中完全清晰（慧光/光柱只剩升腾粒子）
    // 头顶标记：一眼认出自己的角色（按职业配色，上下浮动；75px立绘抬到头顶上方不贴脑门）
    const bob = Math.sin(performance.now() / 180) * 2.5;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(this.px, this.py - 78 + bob);
    ctx.lineTo(this.px - 5, this.py - 86 + bob);
    ctx.lineTo(this.px + 5, this.py - 86 + bob);
    ctx.closePath(); ctx.fill();
    // 技能定格时停：深暗压黑全场（压住背景与定格的妖物），主角拎回最亮层+暖金聚光+烈焰双环，随后粒子/火焰/符纸全在暗幕之上炸裂发光（2026-12-09 用户拍）
    if (this._skillStopT > 0 || this._castGlowT > 0) {
      const dimK = this._skillStopT > 0 ? 1 : U.clamp(this._castGlowT / 0.25, 0, 1);
      ctx.fillStyle = `rgba(4,4,14,${(0.70 * dimK).toFixed(3)})`;
      ctx.fillRect(-8, this.mapY - 8, W + 16, this.MH + 16);
      const gr = ctx.createRadialGradient(this.px, this.py - 18, 6, this.px, this.py - 18, 92);
      gr.addColorStop(0, `rgba(255,190,80,${(0.42 * dimK).toFixed(3)})`);
      gr.addColorStop(0.55, `rgba(255,95,40,${(0.18 * dimK).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(255,80,30,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(this.px, this.py - 18, 92, 0, Math.PI * 2); ctx.fill();
      Pixel.drawSprite(ctx, heroSpr, px0, py0, 1.3, 0, 1, this.face < 0);
      ctx.save();
      ctx.translate(this.px, this.py - 2);
      ctx.scale(1, 0.45);
      ctx.strokeStyle = `rgba(255,230,109,${((0.62 + 0.32 * Math.sin(performance.now() / 55)) * dimK).toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 22 + Math.sin(performance.now() / 70) * 4, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(255,96,48,${(0.75 * dimK).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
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
      } else if (p.slip) {                              // 独立纸弹幕（2026-12-01 用户拍动态）：脉冲爆发→末段衰减翻面摇摆坠落；轮廓清晰不糊团（无彗尾无光晕）
        const T = SkillFx.TINT[p.color] || SkillFx.TINT.gold;
        const BURST = 0.45;                             // 前 45% 行程=出膛冲刺段（速度快），之后动能衰减交给重力气流
        const q = p.t / p.dur;
        const qq = 1 - Math.pow(1 - q, 2);              // 推进 ease-out：刚射出猛冲，飞远后减速
        const tail = Math.max(0, (q - BURST) / (1 - BURST));   // 末段进度 0→1
        const drop = tail * tail * (p.drop || 8);       // 末段重力坠落
        const sway = Math.sin(q * 9 + p.ph) * (p.sway || 2) * tail;   // 末段气流摇摆
        const sx = U.lerp(p.x, p.tx, qq) + sway;
        const sy = U.lerp(p.y, p.ty, qq) - Math.sin(qq * Math.PI) * (p.arc || 8) + drop;
        const ang = Math.atan2(p.ty - p.y, p.tx - p.x) + Math.sin(q * 22 + p.ph) * 0.5 + tail * (p.ph - Math.PI) * 0.6;   // 末段随机偏转：错落分层轨迹交叉
        // 冲刺段短径向拖影：贴着弹体沿来路两道，出膛时最亮、随速度衰减（末段无拖影=动能没了）
        if (q < BURST) {
          ctx.save();
          ctx.strokeStyle = T.trail;
          for (let i = 2; i >= 1; i--) {
            const q2 = Math.max(0, qq - i * 0.085);
            const gx = U.lerp(p.x, p.tx, q2), gy = U.lerp(p.y, p.ty, q2) - Math.sin(q2 * Math.PI) * (p.arc || 8);
            ctx.globalAlpha = (1 - q / BURST) * 0.34 / i;
            ctx.lineWidth = (p.kind === 'bill' ? 4.5 : p.kind === 'die' ? 4 : 3) / i;
            ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(sx, sy); ctx.stroke();
          }
          ctx.restore();
        }
        // 本体：景深缩放（远小近锐）+ 淡远 + 随机翻面；实色+描边轮廓清晰（不融合成烟雾光晕）
        const dep = p.sc || 1;
        ctx.globalAlpha *= (p.al || 1);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang);
        const flip = (p.kind === 'bill' || p.kind === 'die') ? Math.cos(p.ph + q * p.fz * 6) : 1;   // 纸币/骰子随机翻面（侧视收成一条线）；符纸单面朱砂纹不翻
        const minF = p.kind === 'die' ? 0.5 : 0.08;   // 骰子翻到侧面至少留一半宽（纸是薄片可以收成线，骰子是块收成线就看不见了）
        const fz2 = Math.abs(flip) < minF ? (flip < 0 ? -minF : minF) : flip;
        ctx.scale(dep * fz2, dep);
        if (p.kind === 'bill') {                          // 氪佬弹幕：绿美钞（墨绿票身+浅绿内框+圆印）
          ctx.fillStyle = '#3f7a4e'; ctx.fillRect(-9, -5, 18, 10);
          ctx.strokeStyle = '#2c5a38'; ctx.lineWidth = 1; ctx.strokeRect(-9, -5, 18, 10);
          ctx.strokeStyle = '#a8d8b8'; ctx.lineWidth = 0.8; ctx.strokeRect(-6.6, -3.1, 13.2, 6.2);
          ctx.fillStyle = '#a8d8b8'; ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#2c5a38'; ctx.beginPath(); ctx.arc(0, 0, 1.2, 0, Math.PI * 2); ctx.fill();
        } else if (p.kind === 'die') {                    // DU狗弹幕：白骰子红点（中式骰子的四面），各自翻滚（2026-12-02 用户反馈「太小了看不到」：11px 放大到 18px、描边加粗、飞 0.3 秒）
          ctx.rotate(p.ph + q * p.fz);
          rrPath(ctx, -9, -9, 18, 18, 3);
          ctx.fillStyle = '#f4f6fb'; ctx.fill();
          ctx.strokeStyle = '#232030'; ctx.lineWidth = 1.3; ctx.stroke();   // （OUT 是 pixel.js 局部量，这里引不到=每帧炸画面，2026-12-01 用户手机实机抓到）
          ctx.fillStyle = '#d8283c';
          for (const [dxp, dyp] of [[-4.4, -4.4], [4.4, -4.4], [-4.4, 4.4], [4.4, 4.4]]) { ctx.beginPath(); ctx.arc(dxp, dyp, 2.3, 0, Math.PI * 2); ctx.fill(); }
        } else {
          ctx.fillStyle = T.slip; ctx.fillRect(-8, -4.5, 16, 9);
          ctx.strokeStyle = T.stroke; ctx.lineWidth = 1; ctx.strokeRect(-8, -4.5, 16, 9);
          ctx.fillStyle = '#e0453a';
          ctx.fillRect(-1.5, -4.5, 3, 9);                // 朱砂竖纹
          ctx.fillRect(-5, -2, 2, 2); ctx.fillRect(4, 1, 2, 2);   // 符点
        }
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
      } else if (p.flame) {                             // 超赛3能量罩升腾气刃/电火星（锐利尖梭形，赛璐璐硬边无模糊）
        const s = p.size * (1 - q * 0.35), h = s * 3.4;
        if (p.spark) {                                  // 蓝白电火花：十字锐星
          ctx.strokeStyle = p.color; ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(p.x - s * 1.4, p.y); ctx.lineTo(p.x + s * 1.4, p.y);
          ctx.moveTo(p.x, p.y - s * 1.6); ctx.lineTo(p.x, p.y + s * 1.6);
          ctx.stroke();
        } else {                                        // 金色尖刺火刃：折线菱形尖刃
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - h);
          ctx.lineTo(p.x + s * 0.65, p.y - h * 0.22);
          ctx.lineTo(p.x, p.y + s * 0.6);
          ctx.lineTo(p.x - s * 0.65, p.y - h * 0.22);
          ctx.closePath(); ctx.fill();
        }
      } else {
        ctx.fillStyle = p.color;
        const s = p.size * (1 - q * 0.5);
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
    // ---- 天打雷劈顶层演出：粗雷+黑白骨架压在爆炸特效上面（骨架画在妖物层会被火光盖住——用户实测「骨骼没看到」，挪到最上层） ----
    for (const b of this._bolts) {
      const a = 1 - b.t / b.dur, flick = Math.floor(b.t * 48) % 2 === 0 ? 1 : 0.5;   // 电流抖闪（高频半亮）
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let i = 1; i < b.main.length; i++) {         // 主通道逐段三描：紫晕/淡紫身/白心，顶粗底细（参考图锥形）
        const t = i / (b.main.length - 1), k = 1.05 - t * 0.55;
        for (const [w, c, al] of [[16 * k, '#9e78ff', 0.3 * a], [6.5 * k, '#cdb6ff', 0.85 * a * flick], [2.6 * k, '#f4ecff', a * flick]]) {
          ctx.strokeStyle = c; ctx.globalAlpha = al; ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(b.main[i - 1][0], b.main[i - 1][1]);
          ctx.lineTo(b.main[i][0], b.main[i][1]);
          ctx.stroke();
        }
      }
      for (const br of b.branches) {                    // 分叉错峰放电：双描细通道
        if (b.t < br.delay) continue;
        for (const [w, c, al] of [[4, '#cdb6ff', 0.6 * a], [1.8, '#f4ecff', a * flick]]) {
          ctx.strokeStyle = c; ctx.globalAlpha = al; ctx.lineWidth = w;
          ctx.beginPath();
          for (const s of br.segs) { ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); }
          ctx.stroke();
        }
      }
      if (b.t < 0.12) {                                 // 落点白心闪
        ctx.globalAlpha = (1 - b.t / 0.12) * 0.9;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(b.x, b.y, 15 + (1 - b.t / 0.12) * 10, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore(); ctx.globalAlpha = 1;
    }
    for (const s of this._skulls) {                   // 黑白骨架在最上层闪（死体不在 mobs 里，单独走一层）
      const el = CONFIG.THUNDER_SKULL_T - s.t;
      if (this._skullPhaseOn(el)) this._drawSkullDoudou(ctx, s.x, s.y, s.scale, s.crown, el);
    }
    for (const b of this._hudieFx) {                  // 蝴蝶效应顶层演出：夜光蓝蝶飞落（2026-12-16 用户给发光蓝蝶参照图重画：前大后小两对翅+蓝芯白尖+恒定辉光，收拢薄翼光不灭；程序画零新素材）
      if (b.t < 0) continue;
      const p = Math.min(1, b.t / b.dur);
      const bx = b.x0 + (b.x1 - b.x0) * p + Math.sin(p * 9 + b.x0) * 5;                    // 扑棱左右小幅摆：真蝶飘忽感（2026-12-16 用户问「不规则还是直线」=直线改飘忽，纯表现层落点判定照旧）
      const by = b.y0 + (b.y1 - b.y0) * p - Math.sin(p * Math.PI) * 16 + Math.cos(p * 7 + b.x0) * 3;
      const wf = 0.3 + 0.7 * Math.abs(Math.sin(performance.now() / 26 + b.x0));   // 翅面开合系数：展开↔薄翼连续摆（参考图收拢帧薄成一线但光晕恒在）
      ctx.save();
      ctx.translate(bx, by);
      {   // 幽蓝辉光垫底（恒定，参照图那口夜光）
        const g = ctx.createRadialGradient(0, -3, 2, 0, -3, 20);
        g.addColorStop(0, 'rgba(90,180,255,0.42)');
        g.addColorStop(1, 'rgba(90,180,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, -3, 20, 0, Math.PI * 2); ctx.fill();
      }
      for (const s2 of [-1, 1]) {                     // 每侧两对翅：前翅大斜上、后翅小斜下，蓝芯渐深边
        const g1 = ctx.createLinearGradient(s2 * 10, -10, s2 * 3, 0);
        g1.addColorStop(0, '#9fe8ff'); g1.addColorStop(1, '#1e56c8');
        ctx.fillStyle = g1;
        ctx.beginPath();
        ctx.ellipse(s2 * 8 * wf, -5, 8.5 * wf + 1, 5.5, s2 * 0.5, 0, Math.PI * 2);
        ctx.fill();
        const g2 = ctx.createLinearGradient(s2 * 8, 6, s2 * 2, 2);
        g2.addColorStop(0, '#7cc8ff'); g2.addColorStop(1, '#17399e');
        ctx.fillStyle = g2;
        ctx.beginPath();
        ctx.ellipse(s2 * 6 * wf, 3.5, 6 * wf + 0.8, 4, s2 * -0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.85)';       // 翅面高光白点（参照图的碎光）
      ctx.beginPath(); ctx.ellipse(-6 * wf, -6, 1.6, 1.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(6 * wf, -6, 1.3, 0.9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#eaf7ff';                      // 身：细长白亮
      ctx.fillRect(-1.2, -9, 2.4, 15);
      ctx.strokeStyle = '#cfeeff'; ctx.lineWidth = 1; // 触角
      ctx.beginPath();
      ctx.moveTo(0, -9); ctx.lineTo(-3.5, -13);
      ctx.moveTo(0, -9); ctx.lineTo(3.5, -13);
      ctx.stroke();
      ctx.restore();
    }
    if (this._hookT > 0) {                              // 勾魂圈：站着不动的倒计时（满圈=掉1条命）
      const p = Math.min(1, this._hookT / 1.5);
      ctx.strokeStyle = p > 0.66 ? '#ff6b81' : '#c8a2ff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(this.px, this.py + 10, 16, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke();
    }
    // 飘字
    for (const f of this.floats) f.draw(ctx);
    ctx.restore();

    // 受伤红晕（不随震屏）
    if (this.bossIntro > 0) {                           // 妖王出场：黑幕压暗+立绘C位+名帖（先声夺人）
      const q = U.clamp(this.bossIntro / 2.0, 0, 1);
      ctx.fillStyle = `rgba(5,6,12,${(0.78 * q).toFixed(3)})`;
      ctx.fillRect(0, 0, W, CONFIG.LOGICAL_H);
      const boss0 = this.mobs.find(x => x.boss);
      if (boss0) {
        ctx.textAlign = 'center';
        const spr = Pixel.sprites[boss0.bossSlot] || Pixel.sprites[boss0.skin];
        if (spr) {                                      // 立绘 C 位：40 逻辑图×3.2≈128px 大图，脚下红光衬
          const gr = ctx.createRadialGradient(W / 2, 242, 10, W / 2, 242, 88);
          gr.addColorStop(0, `rgba(255,80,70,${(0.32 * (1 - q * 0.4)).toFixed(3)})`);
          gr.addColorStop(1, 'rgba(255,80,70,0)');
          ctx.fillStyle = gr; ctx.fillRect(W / 2 - 92, 152, 184, 180);
          Pixel.drawSprite(ctx, spr, W / 2, 242, 3.2);
        }
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = `rgba(255,150,120,${(0.4 + 0.6 * (1 - q)).toFixed(3)})`;
        ctx.fillText('—— 妖 王 出 阵 ——', W / 2, 332);
        ctx.font = 'bold 27px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = `rgba(255,236,240,${(0.45 + 0.55 * (1 - q)).toFixed(3)})`;
        ctx.fillText(boss0.bossName || '无名妖王', W / 2, 366);
        ctx.font = '11px "Microsoft YaHei", sans-serif';
        ctx.fillStyle = 'rgba(200,162,255,0.8)';
        ctx.fillText(boss0.bossPhase === 2 ? '狂暴阶段 - 小心弹幕' : boss0.beauty ? '天狗不灭 - 仙女不伤' : '打倒它，这一关就过', W / 2, 388);
        ctx.textAlign = 'left';
      }
    }
    if (this.hurtFx > 0) {
      ctx.fillStyle = `rgba(255,60,80,${(0.22 * this.hurtFx).toFixed(3)})`;
      ctx.fillRect(0, this.mapY, W, this.MH);
    }
    if (this._hitDir && this.state === 'fight') {      // 受击方向指示（2026-12-19 阿澈第1轮）：主角四周朝凶手方向亮一道红弧，边淡边散开；时长 CONFIG.PLAYER.HIT_DIR_T
      const hd = this._hitDir, a = hd.a, rr = 34 + (1 - hd.t) * 10, [hx, hy] = this._heroPos(performance.now());
      ctx.save();
      ctx.translate(hx, hy);
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(255,70,95,${(0.95 * Math.min(1, hd.t * 1.8)).toFixed(3)})`;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, rr, a - 0.62, a + 0.62); ctx.stroke();
      ctx.strokeStyle = `rgba(255,226,140,${(0.9 * hd.t).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, rr, a - 0.3, a + 0.3); ctx.stroke();
      ctx.restore();
    }
    if (this._streak >= CONFIG.ROGUE.STREAK.showAt && this.state === 'fight') {   // 连斩计数：右上角顶栏正下方；每斩一只弹一下，窗口只剩最后一秒时闪（要断了，赶紧再斩）
      const SK = CONFIG.ROGUE.STREAK, st = this._streakStyle(this._streak), txt = `连斩 ×${this._streak}`;
      ctx.save();
      ctx.globalAlpha = this._streakT < 1 ? 0.45 + 0.55 * Math.abs(Math.sin(this._streakT * 14)) : 1;
      ctx.translate(W - 10, this.mapY + 20);
      const pop = 1 + 0.5 * this._streakPop;           // 出手那一下 1.5 倍缩回原大
      ctx.scale(pop, pop);
      ctx.font = `bold ${st.s}px "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 3; ctx.strokeStyle = this._streakPop > 0.6 ? '#ffffff' : 'rgba(0,0,0,0.75)';   // 弹的那一下描白边=「又斩到一只」
      ctx.strokeText(txt, 0, 0);
      ctx.fillStyle = st.c; ctx.fillText(txt, 0, 0);
      ctx.restore();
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

    // 横幅（超长关名自动两行居中+描边，防360宽竖屏左右裁字）
    if (this.banner) {
      const a = U.clamp(this.banner.t, 0, 1);
      const txt = this.banner.text || '';
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
      let lines = [txt];
      if (ctx.measureText(txt).width > W - 28) {
        const mid = Math.floor(txt.length / 2);
        let cut = -1, best = 999;
        for (let i = 3; i < txt.length - 3; i++) {
          if ('，： -—'.includes(txt[i]) && Math.abs(i - mid) < best) { best = Math.abs(i - mid); cut = i + 1; }
        }
        if (cut < 0) cut = mid;
        lines = [txt.slice(0, cut).trim(), txt.slice(cut).trim()];
      }
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = `rgba(10,12,22,${(0.85 * a).toFixed(3)})`;
      ctx.fillStyle = `rgba(255,107,129,${a.toFixed(3)})`;
      lines.forEach((ln, i) => {
        const ly = 292 + (i - (lines.length - 1) / 2) * 24;
        ctx.strokeText(ln, W / 2, ly, W - 24);
        ctx.fillText(ln, W / 2, ly, W - 24);
      });
      ctx.textAlign = 'left';
    }

    // 模式提示行：画在地图层之后（画早了会被地图底衬/贴图盖掉，震屏时也不例外）
    if (r.mode === 'lever') {
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#ff6b81';
      ctx.fillText(`收益结算 ×${Rogue.leverMult(r)}${r.contract ? ' - 已签「' + CONFIG.ROGUE.CONTRACTS[r.contract].name + '」' : ''}`, W - 10, 92);
      ctx.textAlign = 'left';
    }

    // ---- 底栏 ----
    ctx.fillStyle = '#12141f'; ctx.fillRect(0, this.mapY + this.MH, W, CONFIG.LOGICAL_H - this.mapY - this.MH);
    // 引爆全屏强闪光（盖在暗幕与烈焰之上、古风大字之下，刚炸瞬间暖白强闪→炽金余光，2026-12-09 用户拍）
    if (this._blastFlash > 0) {
      const fq = U.clamp(this._blastFlash / 0.42, 0, 1);
      ctx.save();
      ctx.fillStyle = `rgba(255,244,214,${(0.56 * fq * fq).toFixed(3)})`;
      ctx.fillRect(0, this.mapY, W, this.MH);
      const fg = ctx.createRadialGradient(this.px, this.py - 14, 10, this.px, this.py - 14, 175);
      fg.addColorStop(0, `rgba(255,252,230,${(0.88 * fq).toFixed(3)})`);
      fg.addColorStop(0.45, `rgba(255,140,45,${(0.48 * fq).toFixed(3)})`);
      fg.addColorStop(1, 'rgba(255,70,25,0)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, this.mapY, W, this.MH);
      ctx.restore();
    }
    // 古风楷体大字（定格时停砸落居中，霞鹜文楷+浓墨朱红双描边+白金炽橙渐变，2026-12-09 用户拍；台词按人物分流：散修/邪修「看好，这爆炸会很帅」/仙二代「仙生，易如反掌」）
    if (this._castTitleT > 0) {
      const castTxt = this._castTitleTxt || '看好，这爆炸会很帅';
      const el = 2.00 - this._castTitleT;
      const sc = el < 0.16 ? 1.75 - 0.75 * (1 - Math.pow(1 - el / 0.16, 3))
        : el < 0.24 ? 1 + 0.06 * Math.sin(((el - 0.16) / 0.08) * Math.PI) : 1;
      const al = el < 0.06 ? el / 0.06 : (this._castTitleT < 0.35 ? this._castTitleT / 0.35 : 1);
      const rise = this._castTitleT < 0.35 ? (1 - this._castTitleT / 0.35) * 14 : 0;
      const ty = this.mapY + 124 - rise;
      const titleFont = (typeof MenuUI !== 'undefined' && MenuUI.PAL && MenuUI.PAL.TITLE) || '"LXGW WenKai","KaiTi","SimSun",serif';
      ctx.save();
      ctx.globalAlpha = U.clamp(al, 0, 1);
      // 背后书法横带（左右渐隐暗红墨底 + 细金边线）
      const bg = ctx.createLinearGradient(0, ty, W, ty);
      bg.addColorStop(0, 'rgba(18,6,8,0)');
      bg.addColorStop(0.18, 'rgba(26,8,10,0.72)');
      bg.addColorStop(0.82, 'rgba(26,8,10,0.72)');
      bg.addColorStop(1, 'rgba(18,6,8,0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, ty - 27, W, 50);
      const lg = ctx.createLinearGradient(0, ty, W, ty);
      lg.addColorStop(0, 'rgba(255,210,100,0)');
      lg.addColorStop(0.22, 'rgba(255,210,100,0.78)');
      lg.addColorStop(0.78, 'rgba(255,210,100,0.78)');
      lg.addColorStop(1, 'rgba(255,210,100,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, ty - 27, W, 1.5);
      ctx.fillRect(0, ty + 22, W, 1.5);
      // 楷体大字本体
      ctx.translate(W / 2, ty);
      ctx.scale(sc, sc);
      ctx.font = `bold 30px ${titleFont}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(255,140,40,0.85)';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(14,4,6,0.94)';
      ctx.strokeText(castTxt, 0, 0);
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2.4; ctx.strokeStyle = '#8b1e16';
      ctx.strokeText(castTxt, 0, 0);
      const tg = ctx.createLinearGradient(0, -16, 0, 16);
      tg.addColorStop(0, '#fff9e6');
      tg.addColorStop(0.45, '#ffd86b');
      tg.addColorStop(1, '#ff7b2e');
      ctx.fillStyle = tg;
      ctx.fillText(castTxt, 0, 0);
      ctx.restore();
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
    }
    if (Main._dbg && !this.modal && this.state === 'fight') {   // 调试面板（2026-12-09 用户拍「增加个调试模式」）：仅 ?debug=layer=N 进的局显示
      ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'left';
      ctx.fillStyle = '#6f7590';
      ctx.fillText('调试 关' + this.cfg.layer + ' 波' + Rogue.run.wave + (Rogue.run.branch2 ? ' - ' + (CONFIG.BRANCH.FU_NAME.taoist[Rogue.run.branch2] || '') : ''), 8, 104);
      [['附火', 'dbg_fire'], ['附冰', 'dbg_ice'], ['附毒', 'dbg_poison'], ['附雷', 'dbg_thunder'], ['转职', 'dbg_branch']].forEach(([s, id], i) =>
        UI.button(ctx, 8, 110 + i * 24, 62, 20, s, { id, size: 10, color: '#3a3f5c' }));
      [['灵力满', 'dbg_shenli'], ['升级', 'dbg_lv'], ['清场', 'dbg_wipe'], ['回满', 'dbg_heal'], ['步就绪', 'dbg_dash']].forEach(([s, id], i) =>
        UI.button(ctx, 76, 110 + i * 24, 62, 20, s, { id, size: 10, color: '#3a3f5c' }));
    }
    if (Rogue.run._tutorial && !this.modal) {         // 教学关：四步清单挂左上，练成一项勾一项；跳过钮右上常驻（2026-12-08 用户拍「让玩家熟练四种操作，有跳过教学关卡的选项」）
      const T = Rogue.run._tut || {};
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'left';
      [
        ['轻点空地 - 走过去', T.tap],
        ['按住拖一下 - 走一段', T.drag],
        ['拖远一点松手 - 闪身步', T.roll],
        ['按住不动半秒 - 放技能', T.cast],
      ].forEach(([s, ok], i) => {
        ctx.fillStyle = ok ? '#7fce9e' : '#ffe66d';
        ctx.fillText((ok ? '✓ ' : '□ ') + s, 12, 138 + i * 20);   // y138 起：让开顶栏说明句（y110 一带，目检撞行改）
      });
      UI.button(ctx, W - 88, 84, 80, 28, '跳过教学', { id: 'tutSkip', size: 11, color: '#3a3f5c' });
    }
    UI.button(ctx, 8, 586, 80, 40, '装备', { id: 'eqBtn', size: 12 });   // 底栏直跳装备页（2026-12-03 用户拍「把挂机改成装备，再加个宝物」）
    UI.button(ctx, 96, 586, 80, 40, '宝物', { id: 'trBtn', size: 12 });   // 宝物页=宝物槽+心法+功法（2026-12-04 用户拍底栏四钮：装备/宝物/行囊/必杀技）
    UI.button(ctx, 184, 586, 80, 40, '行囊', { id: 'bagBtn', size: 12 });   // 行囊页=道具+使用
    {   // 必杀技钮（2026-12-02 用户令：钮名「灭杀」改「必杀」；12-04 四钮口径跟用户写法=必杀技）：奇石集满点亮（金色脉动），终关妖王不吃这套
      const rw = Rogue.run, ready = this.state === 'fight' && !this.bossWave &&
        (rw.stoneHave || 0) >= (rw.stoneNeed || 999);
      const pulse = ready && Math.floor(performance.now() / 260) % 2 === 0;
      UI.button(ctx, 272, 586, 80, 40, ready ? '必杀！' : `必杀技 ${rw.stoneHave || 0}/${rw.stoneNeed || 4}`, { id: 'ultBtn', enabled: ready, color: ready ? '#8a6a1f' : '#3a3f5c', size: ready ? 12 : 10, border: pulse ? '#ffe66d' : undefined });   // 灰钮脸上带奇石进度=点不动的理由（2026-12-03 老周第9轮：全程灰着不知道差多少）
    }
    ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#6f7590';
    ctx.fillText(this.state === 'clear' ? '点卡进下一关'
      : this.cfg.layer <= 2 ? (this.idle ? `挂机保命走位 - 伤害×${CONFIG.ROGUE.IDLE_DMG_MULT}`
                                          : '点击移动 - 拖曳闪身步 - 长按放技能 - 攻击全自动')
      : this.idle ? `挂机保命走位：伤害×${CONFIG.ROGUE.IDLE_DMG_MULT} - 拖曳闪身步即接管`
      : '点击移动 - 拖曳闪身步 - 长按放技能 - 攻击全自动', W / 2, 636);   // 2026-12-08 用户逐字定名「闪身步」+句式「点击移动/拖曳」
    ctx.textAlign = 'left';
    if (inDebt) {                                     // 透支整句：底栏上方常驻小牌（功德栏只挂红短标「透支」，黑带高度塞不下整句）；原来贴在栏内 y594，正好盖住必杀钮面（198,586,86,40），DU狗局灰钮糊成看不清的叠影（2026-12-03 老周盲测：操作员看成「永字钮」）→ 挪到栏顶上沿；2026-12-04 A拍：牌面带上利息规则（每波扣1条命，进场先亮牌）
      ctx.fillStyle = 'rgba(18,20,31,0.85)'; ctx.fillRect(50, 566, 296, 18);   // 牌面 12-05 加宽加高字：原来 9px 字挤在 186 宽里，老周两轮都说读不清（12px 那句微软雅黑实测宽 235.6，牌宽 252 两边各留 8 像素）；12-13 句首加「第6波起」后实测宽 278.7 装不下，牌往左加宽到 296（右沿 346 和字的位置不动，字右对齐、左边留 17）
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#ff6b81';
      ctx.fillText('透支 - 第6波起每波心魔反噬1条命 - 恢复道具不可用', 346, 580);   // 2026-12-13 用户拍：前 5 波免息（见 _debtInterest），牌面照实写「第6波起」——原先从第 1 波就挂着「每波…1条命」，跟实际扣的对不上；第16波起翻倍照旧不写进这句（浮字按实扣数报）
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

    for (const h of this._rotPuddles) {                 // 腐烂妖尸沼：烂泥滩（踩=2心/0.5s，特殊怪伤翻倍）
      const a = Math.min(1, h.t / 0.8);
      ctx.fillStyle = 'rgba(96,116,46,' + (0.5 * a) + ')';
      ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r, h.r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(58,74,26,' + (0.45 * a) + ')';
      ctx.beginPath(); ctx.ellipse(h.x - h.r * 0.2, h.y - 3, h.r * 0.6, h.r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(154,176,80,' + (0.7 * a) + ')'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r, h.r * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(190,214,120,' + (0.6 * a) + ')';
      for (const [bx, by, br] of [[-0.4, 0.1, 2.5], [0.3, -0.15, 1.8], [0.05, 0.25, 1.4]]) {
        ctx.beginPath(); ctx.arc(h.x + h.r * bx, h.y + h.r * by, br, 0, Math.PI * 2); ctx.fill();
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
        } else if (h.kind === 'thunder') {            // 天打雷劈预警：紫白收拢圈（雷系色相=五雷紫染家族，跟陨石橙红一眼分清）
          const R2 = h.r + 10;
          const rr = R2 * (1.3 - 0.3 * p);
          const g = ctx.createRadialGradient(h.x, h.y, rr * 0.15, h.x, h.y, rr);
          g.addColorStop(0, 'rgba(200,162,255,0.22)');
          g.addColorStop(0.6, 'rgba(200,162,255,0.11)');
          g.addColorStop(1, 'rgba(200,162,255,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(h.x, h.y, rr, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(200,162,255,0.30)'; ctx.lineWidth = 6;   // 呼吸边=陨石同款结构
          ctx.beginPath(); ctx.arc(h.x, h.y, rr, 0, Math.PI * 2); ctx.stroke();
          if (h.t >= h.tele - 0.3 && Math.floor(h.t * 20) % 2 === 0) {   // 末0.3秒闪两下小雷叉：要落了
            ctx.strokeStyle = '#f0e6ff'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(h.x - 7, h.y - 10); ctx.lineTo(h.x + 6, h.y + 8); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(h.x + 6, h.y - 10); ctx.lineTo(h.x - 7, h.y + 8); ctx.stroke();
          }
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

    if (this.modal) this._drawModal(ctx);

    // ---- 必杀技仙人切屏（2026-12-10 用户令「仙人立绘+仙人抚我顶，结发授长生」，时长跟技能切屏一样=2.00s）：0.16s 快进 + 稳停 + 0.32s 淡出，画在弹窗之上——清屏的击杀经验常当场升级弹心法，爽感画面不许被挡 ----
    if (this._wipeCutT > 0) {
      const art = this._xianCard();
      const T = 2.00, tt = T - this._wipeCutT;        // tt=已进行秒数
      const q = this._wipeCutT / T;
      ctx.save();
      ctx.globalAlpha = Math.min(1, tt / 0.16, this._wipeCutT / 0.32);   // 快进慢出
      const bh = 192, by = 200;
      ctx.fillStyle = '#0b0d16'; ctx.fillRect(0, by, CONFIG.LOGICAL_W, bh);
      if (art) ctx.drawImage(art, 0, by, CONFIG.LOGICAL_W, bh);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166'; ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
      ctx.fillText('天 降 奇 石', 250, by + 44);
      ctx.fillStyle = '#fff2c8'; ctx.font = 'bold 23px "Noto Serif SC","KaiTi","Microsoft YaHei",serif';
      ctx.fillText('仙人抚我顶', 250, by + 92);
      ctx.fillText('结发授长生', 250, by + 130);
      ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 2; ctx.strokeRect(3, by + 3, CONFIG.LOGICAL_W - 6, bh - 6);
      ctx.restore();
      ctx.textAlign = 'left';
    }

    // ---- 技能立绘切屏（2026-12-03 用户定「屏幕左下角横飞个立绘出来」；2026-12-09 用户拍：散修超英落地/仙二代败家躺车/邪修磕头动图）：长按放技能时小横条从左下角滑进停一拍再滑出，战斗不停不等；必杀切屏在场时让位 ----
    if (!(this._wipeCutT > 0) && this._skillCutT > 0) {
      const art = (Rogue.run.mode === 'lever' && Assets.modeArt.lever_kowtow) ? this._kowtowCard() : this._wipeArt(Rogue.run.cls, '_land');
      const T = 2.00, tt = T - this._skillCutT;         // tt=已进行秒数（0.22s 快滑入 + 1.46s 稳停 + 0.32s 滑出）
      const eo = t => 1 - Math.pow(1 - t, 3), ei = t => t * t * t;
      let sx, al = 1;
      if (tt < 0.22) { sx = -232 + eo(tt / 0.22) * 240; al = Math.min(1, tt / 0.07); }   // 从左外快滑入
      else if (tt < 1.68) sx = 8;                                                        // 稳停 1.46 秒看清动作与大字
      else { sx = 8 + ei((tt - 1.68) / 0.32) * 260; al = Math.max(0, 1 - (tt - 1.68) / 0.26); }   // 向右滑出
      const bw = 232, bh = 124, by = 424;
      ctx.save();
      ctx.globalAlpha = al * 0.95;
      if (art) ctx.drawImage(art, sx, by, bw, bh);
      ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 1.5;
      ctx.strokeRect(sx + 1, by + 1, bw - 2, bh - 2);
      ctx.restore();
    }
  }

  _drawDebut(ctx) {                                   // 新妖首见弹窗：立绘+一句机制
    const W = CONFIG.LOGICAL_W, M = this.modal;
    const w = 300, h = 250, x = (W - w) / 2, y = 190;
    ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#c8a2ff'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
    ctx.fillText('场上出现新的妖怪', W / 2, y + 34);
    const spr = Pixel.sprites[M.skin] || Pixel.sprites['mob_' + M.variant] || Pixel.sprites.mob_green;
    Pixel.drawSprite(ctx, spr, W / 2, y + 100, 2.4);
    ctx.font = 'bold 15px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
    ctx.fillText('【' + M.name + '】', W / 2, y + 158);
    ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
    ctx.fillText(M.hint, W / 2, y + 182, w - 30);
    UI.button(ctx, x + 80, y + h - 48, w - 160, 34, '知道了', { id: 'db_ok' });
    ctx.textAlign = 'left';
  }

  _drawModal(ctx) {
    const W = CONFIG.LOGICAL_W, M = this.modal;
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, CONFIG.LOGICAL_H);
    ctx.textAlign = 'center';
    if (M.kind === 'tutask') {                        // 教学关进门问（2026-12-08 用户拍）
      const w = 280, h = 176, x = (W - w) / 2, y = 200;
      UI.panel(ctx, x, y, w, h, { border: '#4a4166', corner: '#c8a2ff', color1: '#181c32' });
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      ctx.fillText('先过一遍教学关？', W / 2, y + 42);
      ctx.font = '13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8ccd8';
      ctx.fillText('不刷妖物，练熟四种操作', W / 2, y + 70);
      ctx.fillText('大概半分钟，随时能跳过', W / 2, y + 92);
      UI.button(ctx, x + 20, y + h - 46, 112, 34, '练一遍', { id: 'tutGo', color: '#1f6f43', border: '#7fce9e' });
      UI.button(ctx, x + w - 132, y + h - 46, 112, 34, '直接开打', { id: 'tutSkip', color: '#3a3f5c' });
      return;
    }
    if (M.kind === 'tip') {                           // 教学定格弹窗：一条一条出，点「确定」才走
      const rows = [];
      {   // 断行优先按「-」拆段（别把词拆断），超长段再硬切；先算行数再定框高，4行不压底钮
        const segs = (M.texts[0] || '').split(' - ');
        let cur = '';
        for (let s of segs) {
          while (s.length > 13) {           // 断行优先找空格（2026-11-27 怂恿tip逐字稿用空格不用·，别把「邪道人人如龙」拆断）；无空格退回硬切
            let cut = 13;
            const sp = s.lastIndexOf(' ', 13);
            if (sp > 3) cut = sp;
            rows.push(s.slice(0, cut));
            s = s.slice(cut);
            if (s[0] === ' ') s = s.slice(1);
          }
          if (cur && (cur + ' - ' + s).length > 13) { rows.push(cur); cur = s; }
          else cur = cur ? cur + ' - ' + s : s;
        }
        if (cur) rows.push(cur);
      }
      const w = 280, h = rows.length >= 4 ? 192 : 168, x = (W - w) / 2, y = 210;
      UI.panel(ctx, x, y, w, h, { border: '#4a4166', corner: '#c8a2ff', color1: '#181c32' });
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
      ctx.fillText('提示', W / 2, y + 34);
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      rows.slice(0, 4).forEach((rw, ln) => ctx.fillText(rw, W / 2, y + 64 + ln * 22));
      if (M.confirmBet) {                             // 转投DU狗二次确认（2026-12-03 用户拍「再询问一次」）：转DU狗=接约转档；不转了=留平民局接着打
        UI.button(ctx, x + 20, y + h - 46, 112, 34, '转邪修', { id: 'tipBetGo', color: '#7a4a2a', border: '#ff9f6b' });
        UI.button(ctx, x + w - 132, y + h - 46, 112, 34, '不转了', { id: 'tipBetNo', color: '#1f6f43', border: '#7fce9e' });
      } else if ((M.texts[0] || '').indexOf('修仙的钱我出了') >= 0) {   // 怂恿offer双钮：邪道人人如龙=接「钱我出了」的约转投读狗；我是正道的光=婉拒继续平民（2026-11-27 用户逐字亲点）
        UI.button(ctx, x + 20, y + h - 46, 112, 34, '开启邪修', { id: 'tipBet', color: '#7a4a2a', border: '#ff9f6b' });
        UI.button(ctx, x + w - 132, y + h - 46, 112, 34, '继续散修', { id: 'tipOk', color: '#1f6f43', border: '#7fce9e' });
      } else {
        UI.button(ctx, W / 2 - 60, y + h - 46, 120, 34, '确定', { id: 'tipOk', color: '#1f6f43', border: '#7fce9e' });
      }
    } else if (M.kind === 'branch1' || M.kind === 'branch2') {
      const is1 = M.kind === 'branch1';
      const r0 = Rogue.run;
      const opts = is1
        ? ['fu', 'gui'].map(k => ({ id: k, ...CONFIG.BRANCH.B1[k] }))
        : CONFIG.BRANCH.SCHOOLS[r0.branch1];
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      ctx.fillText(is1 ? '一 转 - 择 路' : '二 转 - 择 流 派', W / 2, 120);
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      ctx.fillText(is1 ? '十层悟道，路定终身' : '三十层大成，流派定生死', W / 2, 140);
      const n = opts.length, cw = n === 2 ? 136 : 104, gap = 10;
      const x0 = (W - (n * cw + (n - 1) * gap)) / 2;
      opts.forEach((o, i) => {
        const x = x0 + i * (cw + gap), y = 160, h = 270;
        UI.button(ctx, x, y, cw, h, ' ', { id: (is1 ? 'b1_' : 'b2_') + o.id, color: '#2b3050' });
        ctx.fillStyle = o.color; ctx.fillRect(x + 4, y + 4, cw - 8, 3);       // 流派色条
        ctx.font = `bold ${n === 2 ? 16 : 14}px "Microsoft YaHei", sans-serif`; ctx.fillStyle = '#fff';
        ctx.fillText(o.name, x + cw / 2, y + 32);
        // 新转职形象预览（2026-12-09 用户拍「转职都应该更换形象，让人明显感觉到变化和成就感」）：选之前就能一眼看见新装扮
        const art = Assets.modeArt && (Assets.modeArt[(r0.mode || 'normal') + '_' + o.id] || Assets.modeArt['normal_' + o.id]);
        if (art) {
          const boxH = 112, boxW = cw - 16, cx = x + cw / 2, cy = y + 98;
          const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, boxH * 0.5);
          rg.addColorStop(0, o.color + '44'); rg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx, cy, boxH * 0.5, 0, Math.PI * 2); ctx.fill();
          const iw = art.naturalWidth || art.width || 480, ih = art.naturalHeight || art.height || 640;
          const sc = Math.min(boxW / iw, boxH / ih);
          ctx.drawImage(art._bm || art, cx - iw * sc / 2, y + 42 + (boxH - ih * sc) / 2, iw * sc, ih * sc);
        }
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
        const dtext = (is1 ? CONFIG.BRANCH.B1[o.id].desc[r0.cls] : o.desc) || '';
        const lim = n === 2 ? 9 : 7;
        UI.chunk(dtext, lim).forEach((ln, li) => ctx.fillText(ln, x + cw / 2, y + 174 + li * 16));
        ctx.font = 'bold 11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = o.color;
        ctx.fillText('轻触转职', x + cw / 2, y + h - 14);
      });
    } else if (M.kind === 'talent') {
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      ctx.fillText('悟得心法 - 选一个', W / 2, 120);
      if (this.idle) {
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText('挂机已暂停 - 心法需你亲手定夺', W / 2, 140);
      }
      M.picks.forEach((t0, i) => {
        const t = Talents.tview(t0, Rogue.run);         // 成长天赋：显示当前阶段名/阶/描述
        const x = 24 + i * 106, y = 170, w = 100, h = 148;   // 卡片压矮且三张等高（2026-12-02 用户令）：按内容最多的成长卡定高，普通卡留白，底部对齐
        const tcv = t.tier !== undefined ? Talents.tierColor(t.tier) : '#ffe66d';   // 七彩档流动光效
        UI.button(ctx, x, y, w, h, ' ', { id: 'talent' + i, color: '#2b3050' });
        ctx.fillStyle = tcv; ctx.fillRect(x + 4, y + 4, w - 8, 3);       // 品阶色条（白绿蓝紫金红）
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = tcv;
        {   // 体系呈现槽1（批1-6）：阶名后缀「·」+系名单字（2.3 裁决：不用线名——线名是觉醒词）——「白阶·刃」「绿阶 ★·术」；抽卡瞬间=体系认知时刻
          const sysK = t0.id ? Talents.sysOf(t0.id) : null;
          if (t.tier !== undefined) ctx.fillText(Talents.TIERS[t.tier] + '阶' + (t0.growth ? ' ★' : '') + (sysK ? '·' + Talents.SYS[sysK].sys : ''), x + w / 2, y + 22);
        }
        ctx.font = 'bold 20px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff';
        ctx.fillText(t.cls ? `${Talents.CLS_TAG[t.cls]}·${t.name}` : t.name, x + w / 2, y + 52);
        ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
        const vals = Talents.cardText(t0, Rogue.run);   // 卡面说实话：只写选了之后的实际总量（2026-12-02 用户令：描述行与终关行冗余，退役）
        const wrap = (text, x0, y0, font, color) => {   // 定值/成长天赋的描述：约 7 字一行（数字/英文一整块不拆，2026-12-07 用户拍「修」；原逐字硬切「冷却 +30」「%」）
          ctx.font = font; ctx.fillStyle = color;
          UI.chunk(text, 7).forEach((t, i) => ctx.fillText(t, x0, y0 + i * 16));
        };
        if (t0.growth) {                                // 成长天赋：与普通固定天赋区分——当前阶段效果 + 标终形态（用户令 2026-12-02）
          wrap(t.desc, x + w / 2, y + 74, 'bold 12px "Microsoft YaHei", sans-serif', '#ffd166');
          ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
          ctx.fillText('终形态', x + w / 2, y + 108);
          wrap(t0.gvals[4], x + w / 2, y + 122, '10px "Microsoft YaHei", sans-serif', '#c8a2ff');   // 终形态值单独一行换行，不用 maxWidth 硬压（会挤成一条线）
        } else if (t0.vfix) {                           // 可叠定值卡（2026-12-10 拍板）：值行（选后总量，bold 14px 金，与 v 卡值行同位 y+80）+ desc 保留在下方灰字——机制语义「60%伤害」等在 desc 里，不能学 v 卡丢 desc
          ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
          ctx.fillText(vals ? vals[0] : t0.vfix(1), x + w / 2, y + 80);
          wrap(t.desc, x + w / 2, y + 98, '12px "Microsoft YaHei", sans-serif', '#a8b3d8');
        } else if (vals) {                              // 有数值的天赋：只画总量，不画描述
          ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
          ctx.fillText(vals[0], x + w / 2, y + 80);
        } else {                                        // 定值天赋（无数值函数）：描述就是全部信息
          wrap(t.desc, x + w / 2, y + 76, '12px "Microsoft YaHei", sans-serif', '#a8b3d8');
        }
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
        ctx.fillText('轻触选取', x + w / 2, y + h - 10);
      });
      if (M.fresh) {                                  // 头一手里有解锁保底的那张心法：卡片底下报一句（句子套用户给过的「已解锁新命格」，名词换成的；2026-12-02 用户「解锁都提示」）
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        ctx.fillText('已解锁新心法', W / 2, 344);
      } else if (M.picks.some(p => p.tier === 5)) {   // 红阶卡入窗小字（2026-12-10 拍板）：同手恰逢解锁提示行时让位不画——解锁承诺呈现优先，红卡本身已在窗口里可见
        ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff6b81';
        ctx.fillText('红阶心法：全池仅两张', W / 2, 344);
      }
    } else if (M.kind === 'event') {
      const w = 320, h = 300, x = (W - w) / 2, y = 160;
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#c8a2ff'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';
      ctx.fillText('奇遇 - ' + M.ev.title, W / 2, y + 36);
      const hintOff = this.idle ? 22 : 0;               // 提示占位：正文下移避让不重叠
      {                                                 // 情境标注：清房奇遇=刚清的这间房给的，不是下一扇门里的
        const tags = [];
        if (M.encounter) tags.push('这一波清完了');
        if (this.idle) tags.push('挂机已暂停 - 奇遇由你亲自抉择');
        if (tags.length) {
          ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
          ctx.fillText(tags.join(' - '), W / 2, y + 58);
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
    } else if (M.kind === 'awaken') {                 // 流派觉醒（批2）：金框特写台+单钮，骨架整抄 gift——三行各一条信息（弹窗三行规格）
      const w = 320, h = 244, x = (W - w) / 2, y = 156;
      const SY = Talents.SYS[M.line] || { sys: '?', awaken: '?', color: '#ffe66d', pass: '' };
      UI.panel(ctx, x, y, w, h, { border: '#9a8a4a', corner: '#ffd166', color1: '#181c32' });
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffe66d';   // 行1：金
      ctx.fillText('流派觉醒', W / 2, y + 42);
      ctx.font = 'bold 22px "Microsoft YaHei", sans-serif'; ctx.fillStyle = SY.color;    // 行2：系名·线名（线色）
      ctx.fillText(`${SY.sys}道·${SY.awaken}`, W / 2, y + 86);
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';        // 行3：被动一行白话（数字保留）
      UI.chunk(SY.pass, 17).slice(0, 3).forEach((ln, i) => ctx.fillText(ln, W / 2, y + 120 + i * 18));
      UI.button(ctx, x + 100, y + h - 56, w - 200, 38, '继续', { id: 'awaken_ok', color: '#1f6f43', border: '#7fce9e' });
      ctx.textAlign = 'left';
    } else if (M.kind === 'fuse') {                   // 七彩命格融合（彩蛋「普通人罢了」2026-12-11 用户拍）：大卡+动态霓虹流光边框+单钮
      const w = 320, h = 244, x = (W - w) / 2, y = 156;
      const r = Rogue.run;
      const hue = (performance.now() / 3) % 360;   // 流光转速：12→5→3（一圈1.08秒，2026-12-15 用户两连拍「命格卡加速」）
      UI.panel(ctx, x, y, w, h, { border: `hsl(${hue},85%,62%)`, corner: `hsl(${(hue + 60) % 360},85%,62%)`, color1: '#181c32' });
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = `hsl(${hue},85%,68%)`;   // 行1：七彩命·命格融合（霓虹色随帧转）
      ctx.fillText('神曲·BGM融合', W / 2, y + 42);
      ctx.font = 'bold 22px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#fff';                     // 行2：命格名（读卡名：2026-12-18 起不写死，改名自动跟；此前写死「普通人罢了」漏跟了用户改名「天命最高」）
      ctx.fillText(Origins.byId('putongren').name, W / 2, y + 86);
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';                       // 行3：当前阶效果一行（数字实时）
      const pn = CONFIG.PUTONG_BASE + Origins.pstage(r) * CONFIG.PUTONG_STAGE;
      UI.chunk(`每持有1张白阶心法，攻击+${pn}%`, 17).slice(0, 3).forEach((ln, i) => ctx.fillText(ln, W / 2, y + 120 + i * 18));
      UI.button(ctx, x + 100, y + h - 56, w - 200, 38, '继续', { id: 'fuse_ok', color: '#1f6f43', border: '#7fce9e' });
      ctx.textAlign = 'left';
    } else if (M.kind === 'contract') {               // 读狗过第1关：庄家摊牌三份契（用户定三选一，签了不反悔）
      const cs = this._contractList(Rogue.run), w = 340, h = 110 + cs.length * 82, x = (W - w) / 2, y = 128;   // 诀别诗两份契时面板同步收矮（110+n×82：三份=356 照旧）
      UI.panel(ctx, x, y, w, h, { border: '#9a4a5a', corner: '#ff8a9a', color1: '#181c32' });
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#e8d9a0';
      ctx.fillText(cs.length === 3 ? '摊主亮底 - 桌上三份契' : '摊主亮底 - 桌上两份契', W / 2, y + 30);
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#9aa0b5';
      ctx.fillText(cs.length === 3 ? '签一份，这局不反悔' : '命只剩一条，押命的典当契不上桌', W / 2, y + 48);
      cs.forEach((k, i) => {
        const C = CONFIG.ROGUE.CONTRACTS[k], by = y + 62 + i * 82;
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        ctx.fillText(`【${C.name}】`, W / 2, by + 14);
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
        C.desc.forEach((t, j) => ctx.fillText(t, W / 2, by + 32 + j * 16, w - 24));
        UI.button(ctx, x + 110, by + 52, w - 220, 24, '签这份', { id: 'ct_' + i, size: 12 });
      });
      UI.button(ctx, x + 90, y + h - 34, w - 180, 24, '都不签', { id: 'ct_none', size: 11, color: '#2b3050' });
      ctx.textAlign = 'left';
    } else if (M.kind === 'waveask') {                // 结算界面（挑宝/押一把/命上桌，含读狗押局）→ room_table.js
      this._drawWaveAsk(ctx);
    } else if (M.kind === 'debut') {                  // 新妖首见：立绘+一句机制
      this._drawDebut(ctx);
    } else if (M.kind === 'chest') {
      const w = 300, h = M.equip ? 210 : 170, x = (W - w) / 2, y = 220;
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
      ctx.fillText(M.title || '开 箱', W / 2, y + 40);
      ctx.font = '13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
      ctx.fillText(`功德 +${M.merit} - 灵力 +${CONFIG.ROGUE.CHEST.shenli}`, W / 2, y + 72);
      if (M.equip) {
        ctx.fillStyle = Equip.TIER_COLOR[M.equip.tier];
        ctx.fillText(`还开出装备【${M.equip.name}】`, W / 2, y + 118);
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
      ctx.fillText('捡到装备 - ' + Equip.SLOTS[it.slot], W / 2, y + 34);
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif'; ctx.fillStyle = Equip.TIER_COLOR[it.tier];
      ctx.fillText(`【${it.name}】`, W / 2, y + 62);
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
      Equip.affixText(it).split('，').forEach((line, i) => ctx.fillText(line, W / 2, y + 92 + i * 20));
      const cur = (Rogue.run.equip || {})[it.slot];
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText(cur ? `当前：${cur.name}` : '当前：这个位置空着', W / 2, y + h - 76);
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
      ctx.fillText(`参阵胜：功德+${M.winMerit} 灵力+${M.winShenli}${M.teach ? ' - 首胜赠装备' : ''}`, W / 2, y + 96);
      ctx.fillStyle = '#8f96b3';
      ctx.fillText(`参阵败：功德 -${M.loseMerit}（HP 回满可再战）`, W / 2, y + 116);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`绕阵：功德 +${M.merit}`, W / 2, y + 140);
      if (this.idle) {
        ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText('挂机托管 - 自动绕阵', W / 2, y + 162);
      }
      UI.button(ctx, x + 26, y + h - 52, 130, 36, '参 阵', { id: 'el_fight', color: '#1f6f43' });
      UI.button(ctx, x + 164, y + h - 52, 130, 36, '绕 阵', { id: 'el_go', color: '#4a4480' });
      ctx.textAlign = 'left';
    } else if (M.kind === 'bossGate') {
      // 关底妖王过关面板（第 3/6 关，2026-12-02 用户令「补上妖王」）：伏诛一句 + 妖王遗宝 + 新解锁的命格（金字「已解锁新命格」+ 品阶色的名字 + 效果），「确定」进下一关
      const w = 320, x = (W - w) / 2, F = '"Microsoft YaHei", sans-serif';
      const cut = M.msg.indexOf('（');                // 「X伏诛！+N功德 +N灵力」做标题，「（图鉴已录「X」）」那段退成小字
      const main = cut >= 0 ? M.msg.slice(0, cut) : M.msg, note = cut >= 0 ? M.msg.slice(cut) : '';
      ctx.font = `11px ${F}`;
      const loot = UI.wrap(ctx, M.loot || '', w - 36).slice(0, 2);
      const o = M.unlockedId ? Origins.byId(M.unlockedId) : null;   // 解锁那刻掷定的那张新命格（Save.recordBoss）
      const tt = M.unlockedTalent ? Talents.byId(M.unlockedTalent) : null;   // 同一档掷定的那张新心法（2026-12-02 用户「解锁都提示」）
      ctx.font = `12px ${F}`;
      const desc = o ? UI.wrap(ctx, o.desc || '', w - 36).slice(0, 2) : [];
      const tdesc = tt ? UI.wrap(ctx, tt.desc || '', w - 36).slice(0, 2) : [];
      const block = d => 12 + 22 + 22 + d.length * 17;                // 一块解锁提示占的高：间距 + 金字一句 + 名字 + 效果行
      const h = 34 + 22 + (note ? 16 : 0) + loot.length * 15 + (o ? block(desc) : 0) + (tt ? block(tdesc) : 0) + 14 + 54;
      const y = Math.max(90, (CONFIG.LOGICAL_H - h) / 2 - 8);
      UI.panel(ctx, x, y, w, h, { border: '#2ecc71', corner: '#7de89a', color1: '#181c32' });
      ctx.textAlign = 'center';
      let cy = y + 34;
      ctx.font = `bold 17px ${F}`; ctx.fillStyle = '#2ecc71'; ctx.fillText(main, W / 2, cy, w - 36);
      cy += 22;
      if (note) { ctx.font = `11px ${F}`; ctx.fillStyle = '#8f96b3'; ctx.fillText(note, W / 2, cy, w - 36); cy += 16; }
      if (loot.length) { ctx.font = `11px ${F}`; ctx.fillStyle = '#a8b3d8'; for (const ln of loot) { ctx.fillText(ln, W / 2, cy); cy += 15; } }
      for (const [card, label, d2, name, color] of [
        [o, '已解锁新BGM', desc, o && o.name, o && (Origins.TIER_COLOR[o.tier] || '#fff')],
        [tt, '已解锁新心法', tdesc, tt && (tt.cls ? `${Talents.CLS_TAG[tt.cls]}·${tt.name}` : tt.name), tt && (Talents.TIER_COLOR[tt.tier] || '#fff')],
      ]) {                                            // 两块解锁提示：金字一句（「已解锁新命格」句子用户给；心法那句是同句换名词）+ 名字用自己的品阶色（用户令）+ 效果
        if (!card) continue;
        cy += 12;
        ctx.font = `bold 12px ${F}`; ctx.fillStyle = '#ffd166'; ctx.fillText(label, W / 2, cy); cy += 22;
        ctx.font = `bold 15px ${F}`; ctx.fillStyle = color; ctx.fillText(name, W / 2, cy, w - 36); cy += 22;
        ctx.font = `12px ${F}`; ctx.fillStyle = '#c9cede';
        for (const ln of d2) { ctx.fillText(ln, W / 2, cy); cy += 17; }
      }
      UI.button(ctx, x + w / 2 - 69, y + h - 54, 138, 38, '确定', { id: 'bg_ok', color: '#1f6f43', border: '#7fce9e' });   // 钮名沿用教学定格那颗「确定」，没另起文案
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
      ctx.fillText(gate ? `买路钱 ${gate.toll} - 山大王拦路` : `前往第 ${M.nextLayer} 层`, W / 2, y + 40);
      ctx.font = '13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c9cede';
      ctx.fillText(M.msg, W / 2, y + 66);
      ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
      if (gate) ctx.fillText(`功德 ${r.merit} - 骨签剩 ${r._pledgeLeft} 枚`, W / 2, y + 88);
      else ctx.fillText('HP 已回满 - 深入一层妖气+1，奖励倍率上浮', W / 2, y + 88);
      if (M.unlocked) {                                // 打过关底妖王新解锁一档：金字报一句（句子用户 2026-12-02 给「已解锁新命格」）；闸口那屏挤，顶掉头回过闸的吐槽那一行
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        ctx.fillText('已解锁新BGM', W / 2, y + (gate ? 106 : 124));
      }
      if (gate) {                                      // 庄家 lore：赌坊定律 + 头回过闸的吐槽
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8a7a4a';
        if (!r._gateSeen) { r._gateSeen = true; if (!M.unlocked) ctx.fillText('我去，过层还要交钱？——不早说', W / 2, y + 106); }
        ctx.fillText('妖市定律之八：市场有时会奖励疯狂投机的人，', W / 2, y + 118);
        ctx.fillText('以鼓励他们在下一次出手时慷慨赴死', W / 2, y + 130);
      }
      if (M.bet) { ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ff9f6b'; ctx.fillText('猜中了 - 本层收获已×2', W / 2, y + (gate ? 148 : 108)); }
      const bw = 138, bh = 38, bx1 = x + 16, bx2 = x + w - 16 - bw;
      if (gate) {
        UI.button(ctx, bx1, y + h - 108, bw, bh, `缴钱过闸`, { id: 'ly_go', enabled: r.mode === 'lever' || r.merit >= gate.toll, color: '#1f6f43' });   // 读狗赊账：欠着照样亮
        UI.button(ctx, bx2, y + h - 108, bw, bh, `以命抵半`, { id: 'ly_pledge', enabled: r._pledgeLeft > 0, color: '#6d4a2f', border: '#ff9f6b' });
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText('飞升是一种智慧', bx2 + bw / 2, y + h - 62);
        UI.button(ctx, bx1, y + h - 52, bw, bh, '见好就收', { id: 'ly_cash', color: '#4a4480' });
      } else {
        UI.button(ctx, bx1, y + h - 108, bw, bh, '深 入', { id: 'ly_go', color: '#1f6f43' });
        const betCost = CONFIG.ROGUE.LAYER_BET.base + CONFIG.ROGUE.LAYER_BET.per * M.nextLayer;
        UI.button(ctx, bx2, y + h - 108, bw, bh, `探下一层 - ${betCost}命`, { id: 'ly_bet', enabled: r.hp > betCost + 2, size: 12, color: '#6d4a2f', border: '#ff9f6b' });
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f96b3';
        ctx.fillText((r.yaoqi || 0) >= 5 ? '小试怡情 - 入魔灰飞烟灭' : '别人恐惧我贪婪', bx1 + bw / 2, y + h - 62);
        ctx.fillText('修仙一辈子还在修仙，渡劫一把住天宫', bx2 + bw / 2, y + h - 62);
        UI.button(ctx, bx1, y + h - 52, bw, bh, '见好就收', { id: 'ly_cash', color: '#4a4480' });
        if (canRedraw) {
          const afford = Save.data.merit >= CONFIG.ROGUE.XIANG_REROLL_COST;
          UI.button(ctx, bx2, y + h - 52, bw, bh, '重玩-功德100', { id: 'ly_redraw', enabled: afford, size: 11, color: '#5a4326', border: '#d9b45a' });
        }
      }
      ctx.textAlign = 'left';
    } else if (M.kind === 'redraw') {
      // 命格重玩：重抽三选一（功德已扣，挂机不代点，玩家必须亲手挑）
      ctx.font = 'bold 18px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
      ctx.fillText('BGM重抽 - 三选一', W / 2, 130);
      M.picks.forEach((o, i) => {
        const x = 24 + i * 106, y = 160, w = 100, h = 210;
        const tc = Origins.TIER_COLOR[o.tier];
        UI.button(ctx, x, y, w, h, ' ', { id: 'rd' + i, invisible: true });
        UI.panel(ctx, x, y, w, h, { border: tc + 'aa', corner: tc, color1: '#181c32' });
        ctx.fillStyle = tc; ctx.fillRect(x + 9, y + 4, w - 18, 3);
        ctx.textAlign = 'center';
        if (Origins.TIERS[o.tier]) {                // 阶名只留七彩「神曲」（2026-12-18 用户拍，同开局卡）
          ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = tc;
          ctx.fillText(Origins.TIERS[o.tier], x + w / 2, y + 24);
        }
        const nm = (o.name || '').split('·');
        const tierLead = nm.length >= 2 && (Origins.TIERS[o.tier] || '').indexOf(nm[0]) === 0;
        ctx.font = 'bold 17px "Microsoft YaHei", sans-serif'; ctx.fillStyle = tc;   // 名字用自己的品阶色（2026-12-02 用户令）；阶词卡顶已有只画本名，压进卡宽（原样溢出卡框，2026-12-03 用户拍「字全在框外面不合适」）
        ctx.fillText(tierLead ? nm.slice(1).join('·') : o.name, x + w / 2, y + 54, 96);
        {                                             // 类别标（同开局卡：可融合/可成长/即战力一词一类，2026-12-15 用户拍）
          const cat = Origins.cat(o);
          ctx.font = '10px "Microsoft YaHei", sans-serif';
          ctx.fillStyle = cat === '可成长' ? '#ffd166' : cat === '可融合' ? '#e6eaf4' : '#6f7590';
          ctx.fillText(cat, x + w / 2, y + 72);
        }
        ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
        let line = '', ln = 0;
        const vd = Origins.view(o, Rogue.run).desc || '';   // 成长命格无 desc 字段（descs 分阶）——按当前阶段取文案，修绘制崩溃
        for (const ch of vd) {
          line += ch;
          if (line.length >= 7) { ctx.fillText(line, x + w / 2, y + 88 + ln * 18); line = ''; ln++; }
        }
        if (line) ctx.fillText(line, x + w / 2, y + 88 + ln * 18);
        if (o.note) {                                 // 命格注释（同开局卡：成长规则亮在卡上，2026-12-15 用户拍）
          ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
          UI.chunk(o.note, 10).forEach((t, i) => ctx.fillText(t, x + w / 2, y + 156 + i * 14));
        } else if (Origins.cat(o) === '可融合') {      // 白卡融合进度 X/6（同开局卡，2026-12-15 用户拍「顶多加个1/6的提示」）
          ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
          ctx.fillText(Origins.fuseHint(Rogue.run), x + w / 2, y + 156);
        }
        ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
        ctx.fillText('轻触更替', x + w / 2, y + h - 12);
      });
      ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
      ctx.fillText('挑一个换上 - 本局只能重抽一次', W / 2, 560);
    } else if (M.kind === 'bag') {
      const w = 320, h = 500, x = (W - w) / 2, y = 78;
      ctx.fillStyle = '#232741'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#8f9bd4'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.textAlign = 'center';
      const rr = Rogue.run;
      if (M.tab === 'equip') {                        // 装备页：四槽穿戴一览（武器/防具/饰品/面具；宝物槽另立宝物页，2026-12-04 用户拍底栏四钮拆分）
        ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
        ctx.fillText('- 身上装备 -', W / 2, y + 30);
        const eqs = Object.entries(rr.equip || {}).filter(([slot]) => slot !== 'treasure');
        if (!eqs.length) { ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590'; ctx.fillText('身上还没有装备 - 开箱捡到装备时问装不装', W / 2, y + 58); }
        eqs.forEach(([slot, it], i) => {
          const ry = y + 54 + i * 58;
          ctx.textAlign = 'left';
          ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = Equip.TIER_COLOR[it.tier] || '#ffffff';
          ctx.fillText(`${Equip.SLOTS[it.slot] || it.slot} - ${it.name}`, x + 24, ry);
          ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
          UI.chunk(Equip.affixText(it), 19).slice(0, 2).forEach((t, li) => ctx.fillText(t, x + 24, ry + 17 + li * 15));   // 数字/英文一整块不拆（2026-12-07 用户拍「修」；原逐字硬切「攻」「击」）
          ctx.textAlign = 'center';
        });
      } else if (M.tab === 'treasure') {              // 宝物页：宝物槽+已悟心法+所修功法（12-04 四钮拆分：心法功法从行囊页挪来，行囊页只管道具）
        ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
        ctx.fillText('- 身上宝物 -', W / 2, y + 30);
        const tr = (rr.equip || {}).treasure;
        let tz = y + 54;
        if (tr) {
          ctx.textAlign = 'left';
          ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = Equip.TIER_COLOR[tr.tier] || '#ffffff';
          ctx.fillText(`${Equip.SLOTS[tr.slot] || tr.slot} - ${tr.name}`, x + 24, tz);
          ctx.font = '11px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#a8b3d8';
          UI.chunk(Equip.affixText(tr), 19).slice(0, 2).forEach((t, li) => ctx.fillText(t, x + 24, tz + 17 + li * 15));   // 数字/英文一整块不拆（2026-12-07 用户拍「修」）
          ctx.textAlign = 'center';
          tz += 46;
        } else {
          ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590';
          ctx.fillText('还没戴上宝物 - 妖王遗宝会自动换上', W / 2, y + 58);
          tz = y + 84;
        }
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#8f9bd4';
        ctx.fillText('- 已悟心法 -', W / 2, tz + 10);
        {   // 体系呈现槽2（批1-6）：体系计数并入头行右对齐（`- 已悟心法 -　火道2 盾道1`），不加行——觉醒置顶+满帽7行时再加行会把功法区顶出面板（面板 h=500）
          const segs = [];
          for (const k in Talents.SYS) { const n = Talents.sysCount(rr, k); if (n > 0) segs.push(Talents.SYS[k].sys + '道' + n); }
          if (segs.length) {
            ctx.font = '10px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590'; ctx.textAlign = 'right';
            const xRight = x + 320 - 24;
            const xMin = W / 2 + ctx.measureText('- 已悟心法 -').width / 2 + 8;   // 头行字右缘再留 8px 余量，计数从右往左排
            while (segs.length > 1 && xRight - ctx.measureText(segs.join(' ')).width < xMin) segs.pop();   // 满系放不下从队尾截（不挤头行）
            ctx.fillText(segs.join(' '), xRight, tz + 10);
          }
        }
        ctx.font = '12px "Microsoft YaHei", sans-serif';
        let junkN = 0;
        let raw;                                        // 垃圾行囊过滤（批1-5）：已悟心法 7 行帽滤掉垃圾卡，尾行报「另有杂学心法×N」——垃圾的入池/占位语义全不动，只改行囊绘制集合
        {   // 坏编号兜底：查不到的心法不画（否则画到一半断掉，连「合上」都画不出来，弹窗开着底栏也不响应=死屏）；7 条上限不动
          const allRaw = Object.entries(rr.talents).filter(([id]) => { const t = Talents.byId(+id); return t && !t.junk; });
          raw = allRaw.slice(0, 7);
          junkN = Object.entries(rr.talents).filter(([id]) => { const t = Talents.byId(+id); return t && t.junk; }).length;   // 垃圾数单独数：垃圾在 allRaw 已被滤掉，从滤后名单数超额恒为 0（超 7 张真卡还会误报成杂学）
        }
        const entries = [];
        for (const k in Talents.SYS) if (rr._awakened && rr._awakened[k]) entries.push({ aw: k });   // 觉醒置顶条目（批2）：「燎原（觉醒）」灰紫色——不入 run.talents、不占 7 行帽（随缘置顶先例同位）
        if (rr._tempTalent && Talents.byId(rr._tempTalent)) entries.push({ t: Talents.byId(rr._tempTalent), temp: true });   // 随缘临时心法置顶补一条（2026-12-10 拍板）：只画不入 rr.talents，本关有效（灰紫色，同随缘浮字色）
        raw.forEach(([id, n]) => entries.push({ t: Talents.byId(+id), n }));
        if (!entries.length) { ctx.fillStyle = '#6f7590'; ctx.fillText('尚未悟得任何心法', W / 2, tz + 32); }
        entries.forEach((e, i) => {
          const t = e.t, ry = tz + 32 + i * 19;
          const nameTxt = e.aw ? `${Talents.SYS[e.aw].awaken}（觉醒）` : e.temp ? `${t.name}（本关）` : `${t.name} ×${e.n}`;
          ctx.fillStyle = e.aw ? '#b7a4e0' : e.temp ? '#c8a2ff' : '#a8b3d8'; ctx.textAlign = 'left';
          ctx.fillText(nameTxt, x + 26, ry);
          // 右列数值（2026-12-10 拍板）：v/成长卡走「当前层数」口径（卡面 cardText 默认选后总量 count+1，直接复用会系统性超报一层——审读抓的口径坑，curMode=true 修正）；
          // vfix 卡走 vfix(当前层数)；纯定值卡不画（desc 已完整，避免同列两种口径混排）；觉醒置顶条目无卡体不画值列
          let val = null;
          if (!e.temp && !e.aw && t) {
            if (t.vfix) val = t.vfix(e.n);
            else if (t.growth) val = t.gvals[Talents.gstage(rr, t.id)];
            else if (t.v) { const ct = Talents.cardText(t, rr, true); val = ct ? ct[0] : null; }
          }
          if (val) {
            let txt = String(val);
            const avail = (x + 320 - 24) - (x + 26) - ctx.measureText(nameTxt).width - 8;   // 右缘内 - 名字宽 - 余量
            if (ctx.measureText(txt).width > avail) {                   // 放不下：截断加省略号（2026-12-10 拍板⑥降级序=截断值行）
              while (txt.length > 1 && ctx.measureText(txt + '…').width > avail) txt = txt.slice(0, -1);
              txt += '…';
            }
            ctx.fillStyle = '#8f96b3'; ctx.textAlign = 'right';
            ctx.fillText(txt, x + 320 - 24, ry);
          }
          ctx.textAlign = 'center';
        });
        let junkTail = 0;
        if (junkN > 0) {                                // 尾行（批1-5）：被滤掉的垃圾在心法区末尾报个数（「杂学」=词单15 拍板用词）
          ctx.font = '12px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#6f7590'; ctx.textAlign = 'left';
          ctx.fillText(`另有杂学心法×${junkN}`, x + 26, tz + 32 + entries.length * 19 + 2);
          junkTail = 18;
        }
        const gy = tz + 32 + Math.max(entries.length, 1) * 19 + 14 + junkTail;
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#c8a2ff';
        ctx.fillText('- 所修功法 -', W / 2, gy);
        ctx.font = '12px "Microsoft YaHei", sans-serif';
        const gfs = (rr.gongfa || []).filter(id => Events.GONGFA[id]).slice(0, 4);   // 坏编号兜底同心法
        if (!gfs.length) { ctx.fillStyle = '#6f7590'; ctx.fillText('尚未修习功法', W / 2, gy + 22); }
        gfs.forEach((id, i) => {
          const gs = Talents.gongfaSys(id);
          ctx.fillStyle = '#d8c8ff'; ctx.textAlign = 'left';
          ctx.fillText(`【${Events.GONGFA[id].name}${gs ? '·' + Talents.SYS[gs].sys : ''}】`, x + 26, gy + 22 + i * 18);   // 体系呈现槽3（批1-6）：功法名缀【借力打力·盾】——让合算口径的两区都能看见同系成员
          ctx.textAlign = 'center';
        });
      } else {                                        // 行囊页：道具+使用钮（12-04 从心法功法混排拆出，只管消耗品；2026-12-17 堆叠制=同类一格×N）
        const iy = y + 40, kinds = Events.kinds(rr);
        ctx.font = 'bold 14px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#ffd166';
        ctx.fillText(`- 行囊 ${kinds.length}/${Events.bagCap(rr)} -`, W / 2, iy);
        ctx.font = '12px "Microsoft YaHei", sans-serif';
        if (!kinds.length) { ctx.fillStyle = '#6f7590'; ctx.fillText('空空如也', W / 2, iy + 26); }
        kinds.forEach((id, i) => {
          const it = Events.ITEMS[id];
          if (!it) return;                                // 坏编号兜底：查不到的道具不画
          const ry = iy + 24 + i * 44, n = rr.items[id] || 1;
          ctx.fillStyle = '#ffe8b0'; ctx.textAlign = 'left';
          ctx.fillText(n > 1 ? `${it.name} ×${n}` : it.name, x + 26, ry + 14);   // 堆叠制：一格多颗报数量
          ctx.fillStyle = '#8f9bd4';
          ctx.fillText(it.desc, x + 26, ry + 30);
          ctx.textAlign = 'center';
          const healLocked = (rr.merit || 0) < 0 && (id === 'huichun' || id === 'jinchuang' || id === 'dahuandan');   // 透支锁回血丹：钮直接灰掉不给点（2026-12-03 老周第9轮「那你还让我点？」）
          if (id !== 'hufu') UI.button(ctx, x + w - 82, ry, 60, 32, '使用', { id: 'use' + id, size: 12, color: '#1f6f43', grey: healLocked });   // 堆叠制钮带种类slug；透支锁回血丹：钮照旧灰着、点不出效果，但点得动——点一下让 Events.use 把「功德是负的…也没用」那句原话说出来（2026-12-05 用户令）
          else { ctx.fillStyle = '#6f7590'; ctx.fillText('自动触发', x + w - 52, ry + 20); ctx.textAlign = 'center'; }
        });
      }                                               // 行囊/宝物/装备三页收口
      UI.button(ctx, x + 12, y + h - 46, 72, 32, '装备', { id: 'bagTabEquip', size: 11, color: M.tab === 'equip' ? '#3d4770' : '#262a3e', border: M.tab === 'equip' ? '#8a94c8' : '#4a4f64' });   // 页签=查看口（2026-12-03）；底栏四钮直跳三页（2026-12-04）
      UI.button(ctx, x + 90, y + h - 46, 72, 32, '宝物', { id: 'bagTabTreasure', size: 11, color: M.tab === 'treasure' ? '#3d4770' : '#262a3e', border: M.tab === 'treasure' ? '#8a94c8' : '#4a4f64' });
      UI.button(ctx, x + 168, y + h - 46, 72, 32, '行囊', { id: 'bagTabItems', size: 11, color: (M.tab || 'items') === 'items' ? '#3d4770' : '#262a3e', border: (M.tab || 'items') === 'items' ? '#8a94c8' : '#4a4f64' });
      UI.button(ctx, x + 246, y + h - 46, 62, 32, '合上', { id: 'bagClose' });
      // 用道具的回话：钉在窗口上方的提示条（画在弹窗之后，不会被窗口盖住），2.6 秒自动消失
      if (M.msg && performance.now() < (M.msgUntil || 0)) {
        ctx.font = '13px "Microsoft YaHei", sans-serif';
        const tw = Math.min(ctx.measureText(M.msg).width + 26, W - 24), ty = 44;
        ctx.fillStyle = 'rgba(12,14,24,0.92)';
        rrPath(ctx, W / 2 - tw / 2, ty - 16, tw, 30, 8); ctx.fill();
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = '#ffe8b0'; ctx.textAlign = 'center';
        ctx.fillText(M.msg, W / 2, ty, W - 40);
      }
    }
    ctx.textAlign = 'left';
  }

  _heroPos(tNow) {                                     // 主角身上的锚点（行走弹跳 + 攻击前冲）：光焰底层在妖物之前画，主角在后面画，两处必须用同一个点
    const hop = this.moving ? -Math.abs(Math.sin(tNow / 90)) * 3.2 : 0;
    const lgk = this.lungeT > 0 ? this.lungeT / 0.16 : 0;
    return [this.px + this.lungeVX * lgk, this.py + this.lungeVY * lgk + hop];
  }

  // ---- 主角光焰：人形锯齿能量罩（2026-12-01 按用户超赛3美术单重写；2026-12-02 改「有色发光命格」并给后面留足加强空间）----
  // 贴合 Q 版人形剪影（头顶冲天尖冠→大头→双肩手臂→双腿收脚），峰谷锐角折线+向上勾卷火舌，彻底告别椭圆球罩与白雾糊人
  // d = 深浅（0 起手 → 1 满状态）：火舌根数、峰多尖谷多深、头顶拔高都跟着 d 走——起手少而钝，满状态才是原超赛3的 20 根利刺
  _auraSilhouette(cx, py0, sc, d, tN, phase) {
    const cy = py0 - 35;
    const K = Math.round(6 + 14 * d);                 // 火舌根数：起手 6 → 满状态 20（40 个峰谷顶点）
    const topBoost = 3 + 10.5 * d;                    // 头顶冲天拔高（towering flame crown，比例合身不过长）
    const ampP = 0.03 + 0.10 * d, wavP = 0.25 + 0.75 * d;          // 峰：起手钝，满状态锐
    const baseV = 0.975 - 0.075 * d, ampV = 0.012 + 0.028 * d;     // 谷：起手浅，满状态深
    const curlK = 0.2 + 0.8 * d;
    const pts = [];
    for (let i = 0; i < K * 2; i++) {
      const a = -Math.PI / 2 + (i / (K * 2)) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      // 人形贴身包络（按高度段分别收放：焰冠收尖→大头双肩→手臂袍身→双腿收窄）
      let rx;
      if (sa < -0.55) rx = 20 + (sa + 1) * 24;          // 头顶焰冠：上收尖但不成细竹笋
      else if (sa < -0.05) rx = 29 + Math.sin((sa + 0.55) * 5.0) * 3;   // 头与双肩
      else if (sa < 0.58) rx = 26 + Math.sin((sa + 0.05) * 3.8) * 3.2;  // 手臂与袍身
      else rx = 22 - (sa - 0.58) * 14;                  // 双腿向脚踝收拢
      const ry = sa < 0
        ? 40 + Math.pow(-sa, 2.0) * topBoost            // 上半段向上冲起
        : 36 - Math.pow(sa, 1.8) * 2;                   // 脚底贴地平收不坠地
      const isPeak = (i % 2) === 0;
      const wave1 = Math.abs(Math.sin(i * 1.9 + tN / 85 + phase));
      const wave2 = Math.abs(Math.sin(i * 3.1 - tN / 135 + phase * 1.7));
      const topW = sa < -0.35 ? 1 + (-sa - 0.35) * 0.40 : 1;
      const mult = isPeak
        ? 1 + ampP + (0.15 * wave1 + 0.09 * wave2) * topW * wavP
        : baseV + ampV * wave1;
      let x = cx + ca * rx * sc * mult;
      let y = cy + sa * ry * sc * mult;
      if (isPeak && sa < 0.72) {                        // 两侧与上部火舌尖向上勾卷（curling upwards）
        y -= (1 - Math.max(0, sa)) * (5.0 + 3.0 * wave1) * sc * curlK;
        x += ca * 2.2 * wave2 * sc * curlK;
      }
      if (y > py0 + 4) y = py0 + 4;                     // 脚底收齐不拖泥带水
      pts.push([x, y]);
    }
    return pts;
  }

  _tracePoly(ctx, pts, r) {                            // 闭合折线；r>0 时每个顶点用二次贝塞尔倒圆（半径不超过相邻边长的 46%，短边自动收小）
    const n = pts.length;
    if (!(r > 0)) {
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < n; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      return;
    }
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      const la = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
      const ra = Math.min(r, la * 0.46), rb = Math.min(r, lb * 0.46);
      const ax = p[0] + (a[0] - p[0]) / la * ra, ay = p[1] + (a[1] - p[1]) / la * ra;   // 进角点
      const bx = p[0] + (b[0] - p[0]) / lb * rb, by = p[1] + (b[1] - p[1]) / lb * rb;   // 出角点
      if (i === 0) ctx.moveTo(ax, ay); else ctx.lineTo(ax, ay);
      ctx.quadraticCurveTo(p[0], p[1], bx, by);
    }
    ctx.closePath();
  }

  // ---- 主角光焰（2026-12-02 用户令「做3」；同日二改「起手要浅、后面要有加强空间」）：原护身罡气火焰罩改成「有色发光命格」，常驻 ----
  // 颜色 = 命格与手里每张牌的品阶色「融」在一起（线性光混色：命格算 3 份、每层心法 1 份）——新拿一张牌 = 往原来的色块里融进它的颜色，
  //   0.9 秒内从旧色过渡到新色并轻亮一下，当场可见；成长命格/成长心法升阶，融进去的颜色也跟着变
  // 深浅 d = 心法层数 / 9（封顶 1）：颜色深浅、火舌根数与尖锐度、闪烁频率、气刃/闪电/火花道数、罩子大小全跟 d 走——
  //   起手浅淡、峰谷少而钝、闪得慢；满 9 层心法才到原超赛3的满状态（金档逐色对齐原金色）
  _tierRGB(tier, tN) {                                 // 品阶 → 基色 [r,g,b]（七彩档六色轮转）
    const T = [[230, 234, 244], [125, 232, 154], [106, 180, 240], [200, 162, 255], [255, 209, 102], [255, 107, 129]];
    if (tier !== 6) return T[tier] || T[0];
    const u = (tN / 5000) % 6, i = Math.floor(u), k = u - i, a = T[i], b = T[(i + 1) % 6];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }
  _lin(c) {                                             // sRGB → 线性光（在光的空间里混才是「融」，不是调颜料）
    const v = [];
    for (let i = 0; i < 3; i++) { const x = c[i] / 255; v.push(x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); }
    return v;
  }
  _srgb(v) {
    return v.map(x => { const y = x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(Math.max(0, x), 1 / 2.4) - 0.055; return Math.round(U.clamp(y, 0, 1) * 255); });
  }
  _mix(shares, tN) {                                    // shares = [[品阶, 份量], …] → 线性光加权平均
    const acc = [0, 0, 0]; let W = 0;
    for (const [tier, w] of shares) {
      if (!(w > 0)) continue;
      const c = this._lin(this._tierRGB(tier, tN));
      acc[0] += c[0] * w; acc[1] += c[1] * w; acc[2] += c[2] * w; W += w;
    }
    return { lin: acc.map(x => x / W) };
  }
  _hsl(rgb) {                                           // [r,g,b] → [色相(度), 饱和度, 亮度]
    const r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const l = (mx + mn) / 2, d = mx - mn;
    if (d < 1e-6) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, s, l];
  }
  _auraPal(rgb, d) {                                    // 混色 + 深浅 d → 整套焰色（外深→中明→内白热）
    const [h, s0] = this._hsl(rgb);
    const lp = (a, b, t) => a + (b - a) * t;
    const D = (lo, hi) => lo + (hi - lo) * d;           // 起手 lo → 满状态 hi
    const w = U.clamp((0.62 - s0) / 0.26, 0, 1);         // 原色越淡（白阶/浅混色），深色调越往上抬，不发灰
    const sd = 0.78 + 0.22 * d;                         // 饱和度也随深浅走：起手浅淡，但色相要认得出（原起手 0.62；2026-12-02 用户看真局「选了命格能量罩还是白的」——起手三层壳亮度 80/88/96% 太接近白，色融进去了却被亮度冲白，现降到 68/78/87%）
    const T = (dh, k, l0, l1, a0, a1) => `hsla(${Math.round((h + dh + 360) % 360)},${Math.round(Math.min(1, s0 * k * sd) * 100)}%,${Math.round(D(l0, l1) * 100)}%,${D(a0, a1).toFixed(3)})`;
    const dk = (dh, k, a0, a1) => T(dh, k, 0.68, lp(0.50, 0.70, w), a0, a1);                         // 深色调：外壳/气刃/气浪
    const md = (dh, k, hi, a0, a1) => T(dh, k, 0.78, lp(hi, Math.min(0.92, hi + 0.30), w), a0, a1);   // 中间调：中壳/轮廓/火舌条
    const br = (dh, k, hi, a0, a1) => T(dh, k, 0.87, hi + (1 - s0) * 0.05, a0, a1);                  // 亮调：内壳/描边/亮芯
    return {
      outer: dk(0, 1.25, .42, .72), line: dk(-12, 1.5, .55, 1), line2: br(8, 1.2, .65, .7, 1),
      mid: md(9, 1.15, .59, .58, .86), midLine: br(11, 1.1, .77, .8, 1), inner: br(13, 1, .90, .75, .92),
      blade: dk(-4, 1.3, .58, 1), bladeLine: dk(-15, 1.5, .5, 1), bladeCore: br(7, .9, .87, .8, 1),
      ground: dk(1, 1.3, .18, .26), groundLine: md(6, 1.2, .57, .4, .85),
      edge: md(7, 1.2, .58, .28, .62), edge2: br(10, 1, .92, .5, .82), strip: md(9, 1.1, .67, .22, .5),
      spark: br(11, 1, .83, .9, 1), partA: br(11, 1, .83, .6, 1), partB: dk(7, 1.3, .6, 1),
      outer0: dk(0, 1.25, 0, 0), mid0: md(9, 1.15, .59, 0, 0),   // 全透明版：渐变外缘化开用（慧光/光柱两案）
    };
  }

  // 牌面 → 光焰参数
  _auraBuild(r, tN) {
    const shares = [], cnt = {};
    const o = r.origin ? Origins.byId(r.origin) : null;
    shares.push([o ? (o.growth ? 1 + Origins.gstage(r, o.id) : o.tier) : 0, 8]);   // 命格算 8 份：命格定主色（原 3 份=头一张占 1/4，灰白阶心法一多，金色就被冲成白——2026-12-03 用户再问「选了金色命格罩子怎么是白的」）
    let nAll = 0;
    for (const [id, n] of Object.entries(r.talents || {})) {
      const t = Talents.byId(+id); if (!t) continue;
      const tt = t.growth ? 1 + Talents.gstage(r, t.id) : t.tier;                 // 成长心法按当前阶段算档
      nAll += n;
      if (tt > 0) cnt[tt] = (cnt[tt] || 0) + n;                                  // 凡阶灰白不给色相投票（只算深浅），不然金字照样被掺白
    }
    for (const k in cnt) shares.push([+k, cnt[k]]);
    const n = Object.values(cnt).reduce((a, b) => a + b, 0);
    const d = Math.min(1, nAll / 9);                   // 深浅：满 9 层心法到顶（凡阶也算修炼量，只是不抢色）
    let lin = this._mix(shares, tN).lin, pulse = 0;
    const fl = this._auraFlash;
    if (fl && tN < fl.t0 + fl.dur) {                   // 拿牌融色：从「还没这张牌」的颜色过渡到「有了这张牌」的颜色
      const k = U.clamp((tN - fl.t0) / fl.dur, 0, 1), e = k * k * (3 - 2 * k);
      if (fl.col) {                                    // 觉醒光焰（批2）：col=[r,g,b] 线色通道——整罩按线色闪 900ms 再淡回本命混色
        const lc = this._lin(fl.col), cur = this._mix(shares, tN).lin;
        lin = cur.map((x, i) => x + (lc[i] - x) * (1 - e));
        pulse = 1 - e;
      } else {
        const pre = this._mix(shares.map(s => s[0] === fl.tier ? [s[0], s[1] - 1] : s), tN).lin;
        lin = lin.map((x, i) => pre[i] + (x - pre[i]) * e);
        pulse = 1 - e;
      }
    }
    if (Origins.has(r, 'putongren')) {                 // 七彩·普通人罢了（2026-12-11 用户拍彩蛋）：霓虹流光——色相随时间转圈的动态彩虹罩
      const pal = [[255, 107, 129], [255, 209, 102], [125, 232, 154], [106, 180, 240], [200, 162, 255], [230, 234, 244]];
      const k = (tN * 0.55) % pal.length, i0 = Math.floor(k), fr = k - i0;   // 光罩转速减半 1.1→0.55（一圈5.5秒→10.9秒，2026-12-15 用户拍「再慢点，还是刺眼」）
      const c0 = pal[i0], c1 = pal[(i0 + 1) % pal.length];
      lin = this._lin([0, 1, 2].map(i => c0[i] + (c1[i] - c0[i]) * fr));
    }
    return { n, d, pulse, pal: this._auraPal(this._srgb(lin), d), tA: tN * (0.42 + 0.58 * d), grow: 0.92 + 0.08 * d };
  }

  // 底壳层（画在角色背后）：三阶赛璐璐高对比气焰壳 + 向外炸射的长锐气刃 + 脚底爆气压纹（道数/长度随深浅涨）
  _drawAuraBack(ctx, px0, py0, A, tN) {
    const st = Main.auraStyle || 'shield';            // 样式开关（Main.auraStyle，默认贴身能量罩；2026-12-02 三案对比，慧光试过「不如原来的」换回）：shield=贴身能量罩（在用）/ halo=身后慧光喷涌 / pillar=灵气光柱冲天（两案代码保留未删，日后当素材）
    if (st !== 'shield') return st === 'pillar' ? this._pillarBack(ctx, px0, py0, A, tN) : this._haloBack(ctx, px0, py0, A, tN);
    ctx.save();
    ctx.lineJoin = 'round';                             // 圆头接：描边不出尖角（2026-12-02 用户定「柔化棱角的星芒放射爆发」）
    const P = A.pal, grow = A.grow, d = A.d, tA = A.tA;
    const rr = (3.2 + 2.2 * d) * grow;                 // 倒圆半径：刺尖钝成圆头，不起锋利尖角，也不软成水滴

    // ① 脚底爆气气浪（贴地扁平齿纹，齿尖倒圆）
    const gN = 14, gp = [];
    for (let i = 0; i < gN; i++) {
      const a = (i / gN) * Math.PI * 2;
      const sp = (i % 2 === 0 ? 1.18 + 0.12 * Math.sin(tA / 80 + i) : 0.88);
      gp.push([px0 + Math.cos(a) * 26 * grow * sp, py0 + 1 + Math.sin(a) * 6 * sp]);
    }
    this._tracePoly(ctx, gp, 1.6);
    ctx.fillStyle = P.ground;
    ctx.fill();
    ctx.strokeStyle = P.groundLine; ctx.lineWidth = 1.5; ctx.stroke();

    // ② 向外爆发的长锐气刃（many long sharp energy blades bursting outward，明显探出壳外）：起手 4 束短而细 → 满状态 14 束
    const bladeN = Math.round(4 + 10 * d), lenK = 0.45 + 0.55 * d, wK = 0.6 + 0.4 * d;
    const cy = py0 - 35;
    for (let i = 0; i < bladeN; i++) {
      const a = -Math.PI * 1.15 + (i / (bladeN - 1)) * Math.PI * 1.30;
      const ca = Math.cos(a), sa = Math.sin(a);
      const pulse = 0.65 + 0.45 * Math.abs(Math.sin(tA / 68 + i * 1.67));
      const baseX = px0 + ca * 26 * grow, baseY = cy + sa * 40 * grow;
      // 气刃斜向外上方炸射（bursting outward + curling upwards）
      const dx = ca * 0.92, dy = sa - 0.42;
      const dl = Math.hypot(dx, dy) || 1;
      const ux = dx / dl, uy = dy / dl;
      const len = (21 + (i % 3) * 7 + 6 * d) * pulse * lenK;
      const w = (2.7 + (i % 2) * 1.2) * (0.85 + 0.2 * pulse) * wK;   // 根部加厚：刺要厚实，但仍是收尖的放射刺，不是圆棒
      const nx = -uy * w, ny = ux * w;
      const tipX = baseX + ux * len, tipY = baseY + uy * len;
      ctx.beginPath();
      ctx.moveTo(baseX + nx, baseY + ny);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(baseX - nx, baseY - ny);
      ctx.closePath();
      ctx.fillStyle = P.blade; ctx.fill();
      ctx.strokeStyle = P.blade; ctx.lineWidth = 1.7 + 0.9 * d; ctx.stroke();   // 同色圆头描边=只把刺尖钝成圆头（保留放射刺与迸发感，不出锋利尖角）
      ctx.strokeStyle = P.bladeLine; ctx.lineWidth = 0.8; ctx.stroke();
      // 内锐亮芯（高对比赛璐璐）
      ctx.beginPath();
      ctx.moveTo(baseX + nx * 0.45, baseY + ny * 0.45);
      ctx.lineTo(baseX + ux * len * 0.84, baseY + uy * len * 0.84);
      ctx.lineTo(baseX - nx * 0.45, baseY - ny * 0.45);
      ctx.closePath();
      ctx.fillStyle = P.bladeCore; ctx.fill();
    }

    // ③ 三阶赛璐璐人形气焰壳（外深→中明→内贴身白热强边光，画在角色后方=绝不糊人）
    const pOuter = this._auraSilhouette(px0, py0, 1.03 * grow, d, tA, 0);
    this._tracePoly(ctx, pOuter, rr);
    ctx.fillStyle = P.outer; ctx.fill();
    ctx.strokeStyle = P.line; ctx.lineWidth = 3.1; ctx.stroke();
    ctx.strokeStyle = P.line2; ctx.lineWidth = 1.5; ctx.stroke();

    const pMid = this._auraSilhouette(px0, py0, 0.89 * grow, d, tA, 2.1);
    this._tracePoly(ctx, pMid, rr);
    ctx.fillStyle = P.mid; ctx.fill();
    ctx.strokeStyle = P.midLine; ctx.lineWidth = 1.8; ctx.stroke();

    const pInner = this._auraSilhouette(px0, py0, 0.76 * grow, d, tA, 4.3);
    this._tracePoly(ctx, pInner, rr);
    ctx.fillStyle = P.inner; ctx.fill();

    // 拿牌融色时轻亮一下（随过渡余量淡出）
    if (A.pulse > 0.01) {
      ctx.globalAlpha = A.pulse * 0.55;
      this._tracePoly(ctx, pOuter, rr); ctx.fillStyle = P.mid; ctx.fill();
      this._tracePoly(ctx, pMid, rr); ctx.fillStyle = P.inner; ctx.fill();
      this._tracePoly(ctx, pInner, rr); ctx.fillStyle = '#ffffff'; ctx.fill();
    }

    ctx.restore();
  }

  // 前景层（画在角色前面）：极轻半透明边光壳（中间全透明不挡脸）+ 两侧前掠细火舌 + 狂暴蓝白闪电弧与电火花（道数/跳速随深浅涨）
  _drawAuraFront(ctx, px0, py0, A, tN) {
    if ((Main.auraStyle || 'shield') !== 'shield') { this._auraEmit(px0, py0, A, tN); return; }   // 慧光/光柱：前景只留升腾粒子；只有贴身能量罩才有前景层
    ctx.save();
    ctx.lineJoin = 'round';
    const P = A.pal, grow = A.grow, d = A.d, tA = A.tA;
    const cy = py0 - 35, rr = (3.2 + 2.2 * d) * grow;

    // ① 边缘半透明光轮廓（仅描边不遮脸，营造“被气焰壳包裹”的立体厚度感；线偏厚实、顶点倒圆）
    const pEdge = this._auraSilhouette(px0, py0, 0.98 * grow, d, tA, 0.7);
    this._tracePoly(ctx, pEdge, rr);
    ctx.strokeStyle = P.edge; ctx.lineWidth = 2.8; ctx.stroke();
    ctx.strokeStyle = P.edge2; ctx.lineWidth = 1.2; ctx.stroke();

    // ② 躯干外沿 4 缕向上卷曲的前景细长半透明焰条（贴外侧掠过，不遮脸与双脚）
    for (let k = 0; k < 4; k++) {
      const side = k % 2 === 0 ? -1 : 1;
      const phase = tA / 80 + k * 1.9;
      const sx = px0 + side * (18 + (k >> 1) * 7) * grow;
      const sy = py0 - 6 - (k >> 1) * 16;
      const h = (16 + 9 * Math.abs(Math.sin(phase))) * grow * (0.45 + 0.55 * d);
      const curl = side * (3.5 + 2.5 * Math.sin(phase * 1.3));
      ctx.beginPath();
      ctx.moveTo(sx - side * 1.8, sy);
      ctx.lineTo(sx + curl, sy - h);
      ctx.lineTo(sx + side * 1.8, sy - 3);
      ctx.closePath();
      ctx.fillStyle = P.strip; ctx.fill();
      ctx.strokeStyle = P.strip; ctx.lineWidth = 1.6; ctx.stroke();   // 同色圆头描边：焰条顶端钝圆、条身厚实
    }

    // ③ 标志性超赛3蓝白狂暴闪电弧（离散帧跳换，沿气焰边缘狂窜；起手 160ms 一跳，满状态 65ms）
    const tick = Math.floor(tA / (160 - 95 * d));
    const hash = (n) => {
      const v = Math.sin(n * 127.1 + tick * 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const boltN = 1 + Math.round(1.6 * d);              // 起手 1 道 → 满状态 3 道
    for (let b = 0; b < boltN; b++) {
      const a0 = -Math.PI * 0.95 + hash(b * 13 + 1) * Math.PI * 1.75;
      const span = (0.42 + hash(b * 13 + 2) * 0.58) * (hash(b * 13 + 3) < 0.5 ? 1 : -1);
      const segs = 5;
      const pts = [];
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const aa = a0 + span * u;
        const radX = (28 + (hash(b * 31 + s * 7) - 0.4) * 15) * grow;
        const radY = (42 + (hash(b * 31 + s * 7 + 3) - 0.4) * 18) * grow;
        let bx = px0 + Math.cos(aa) * radX;
        let by = cy + Math.sin(aa) * radY;
        if (by > py0 + 4) by = py0 + 4;
        pts.push([bx, by]);
      }
      // 电光青蓝外边 + 纯白锐芯（细锐凌厉）
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s][0], pts[s][1]);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.92)'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.strokeStyle = '#f5fdff'; ctx.lineWidth = 1.1; ctx.stroke();

      // 局部小分叉
      if (pts.length > 3 && hash(b * 19 + 5) < 0.72) {
        const m = pts[2];
        const fx = m[0] + (hash(b * 23 + 1) - 0.5) * 18;
        const fy = m[1] + (hash(b * 23 + 2) - 0.5) * 18;
        ctx.beginPath(); ctx.moveTo(m[0], m[1]); ctx.lineTo(fx, fy);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)'; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.85; ctx.stroke();
      }
    }

    // ④ 边缘噼啪电火花（crackling sparks along the edge；每三颗一颗带本档色）
    const spN = Math.round(2 + 5 * d);
    for (let i = 0; i < spN; i++) {
      const aa = hash(i * 17 + 9) * Math.PI * 2;
      const sx = px0 + Math.cos(aa) * (27 + hash(i * 17 + 10) * 14) * grow;
      const sy = Math.min(py0 + 2, cy + Math.sin(aa) * (40 + hash(i * 17 + 11) * 18) * grow);
      const r0 = 2.2 + hash(i * 17 + 12) * 2.4;
      ctx.strokeStyle = i % 3 === 0 ? P.spark : '#7dd3fc';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx - r0, sy); ctx.lineTo(sx + r0, sy);
      ctx.moveTo(sx, sy - r0); ctx.lineTo(sx, sy + r0);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - 0.8, sy - 0.8, 1.6, 1.6);
    }

    this._auraEmit(px0, py0, A, tN);                  // ⑤ 升腾粒子（三案共用）

    ctx.restore();
  }

  // 升腾粒子：本档色尖刺气刃 + 蓝白电火星（高对比、高速上窜；起手 120ms 一批 2 粒 → 满状态 50ms 一批 3 粒）
  _auraEmit(px0, py0, A, tN) {
    const P = A.pal, grow = A.grow, d = A.d, tA = A.tA;
    if (tA - (this._auraP || 0) > 120 - 70 * d) {
      this._auraP = tA;
      const cnt = d < 0.35 ? 2 : 3;
      for (let k = 0; k < cnt; k++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const isSpark = k === 2 && Math.random() < 0.55;
        this.parts.push({
          x: px0 + side * (14 + Math.random() * 18) * grow,
          y: py0 + 2 - Math.random() * 24,
          vx: side * (8 + Math.random() * 10),
          vy: -115 - Math.random() * 65,
          t: 0, dur: isSpark ? 0.32 : 0.48,
          color: isSpark ? (Math.random() < 0.5 ? '#7dd3fc' : '#ffffff') : (Math.random() < 0.4 ? P.partA : P.partB),
          size: isSpark ? 2.5 : (k === 0 ? 3.8 : 2.8),
          flame: true, spark: isSpark,
        });
      }
    }
  }

  // ---- 方案二：慧光喷涌（2026-12-02 用户提的对比案）：人物身后一张光盘 + 向外放射的光条（慢转、各自明灭）+ 头后光环，全画在人物背后 ----
  _haloBack(ctx, px0, py0, A, tN) {
    const P = A.pal, d = A.d, tA = A.tA, cy = py0 - 44;       // 光心在胸口偏上：光从人物背后往外喷
    const R = 24 + 34 * d;                                    // 光盘半径：起手一小团 → 满状态罩到整个人
    ctx.save();
    ctx.lineJoin = 'round';
    const ray = (i, N, long) => {                             // 一根放射光条：根埋在光心附近，尖端朝外，尖端倒圆、根部厚
      const a = tA / 9000 + (i / N) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), nx = -sa, ny = ca;
      const wave = 0.72 + 0.28 * Math.sin(tA / 520 + i * 1.7);
      let len = R * (long ? 1.30 + 0.30 * wave : 0.82 + 0.16 * wave);
      if (sa > 0.6) len *= 0.6;                               // 朝下的光条短一截，不拖到地底下
      const half = long ? 3.8 + 2.6 * d : 2.4 + 1.8 * d;
      const bx = px0 + ca * 10, by = cy + sa * 10, tx = px0 + ca * len, ty = Math.min(cy + sa * len, py0 + 2);
      this._tracePoly(ctx, [[bx + nx * half, by + ny * half], [tx, ty], [bx - nx * half, by - ny * half]], 1.6 + 1.6 * d);
      ctx.fillStyle = long ? P.outer : P.mid; ctx.globalAlpha = (long ? 0.6 : 0.45) + 0.4 * wave; ctx.fill();
      ctx.strokeStyle = long ? P.outer : P.mid; ctx.lineWidth = 1.4 + 1.8 * d; ctx.stroke();   // 同色圆头描边：尖端钝圆、光条厚实
      ctx.globalAlpha = 1;
    };
    // ① 长光条（画在光盘下面，探出光盘一大截，是「喷涌」的主力）
    const N = Math.round(10 + 16 * d);
    for (let i = 0; i < N; i += 2) ray(i, N, true);
    // ② 背后光盘：中心亮、外缘化开
    const g = ctx.createRadialGradient(px0, cy, 2, px0, cy, R);
    g.addColorStop(0, P.inner); g.addColorStop(0.45, P.mid); g.addColorStop(1, P.outer0);
    ctx.globalAlpha = 0.55 + 0.45 * d;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(px0, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    // ③ 短光条（压在光盘上面，半透明，和长光条交错）
    for (let i = 1; i < N; i += 2) ray(i, N, false);
    // ④ 头后光环：随深浅变粗变亮
    ctx.globalAlpha = 0.35 + 0.65 * d;
    ctx.beginPath(); ctx.arc(px0, py0 - 60, 14 + 8 * d, 0, Math.PI * 2);
    ctx.strokeStyle = P.midLine; ctx.lineWidth = 1.8 + 2.6 * d; ctx.stroke();
    ctx.globalAlpha = 1;
    // ⑤ 脚底光晕
    ctx.fillStyle = P.ground;
    ctx.beginPath(); ctx.ellipse(px0, py0, 22 + 14 * d, 5 + 3 * d, 0, 0, Math.PI * 2); ctx.fill();
    // 拿牌融色时轻亮一下
    if (A.pulse > 0.01) {
      ctx.globalAlpha = A.pulse * 0.5; ctx.fillStyle = P.inner;
      ctx.beginPath(); ctx.arc(px0, cy, R, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // ---- 方案三：灵气冲天（我加的对比案）：人物身后一道光柱从脚下往上喷涌，脚下最亮、往上收，顶端几股火舌往上舔，柱边竖向流光上窜 ----
  _pillarBack(ctx, px0, py0, A, tN) {
    const P = A.pal, d = A.d, tA = A.tA;
    const H = 46 + 96 * d;                                    // 柱高：起手齐肩 → 满状态冲出头顶一大截
    const W = 13 + 15 * d;                                    // 柱半宽（满状态比人物略宽，两侧露得出光）
    const edge = (u, ph) => W * (1 - 0.5 * u * u) * (0.84 + 0.16 * Math.sin(tA / 140 - u * 5 + ph));   // 柱边：越往上越收，随时间起伏
    const body = (k) => {                                     // 柱体轮廓（k=宽度倍数）
      const pts = [], segs = 6;
      for (let i = 0; i <= segs; i++) { const u = i / segs; pts.push([px0 - edge(u, 0) * k, py0 - u * H]); }
      for (let i = segs; i >= 0; i--) { const u = i / segs; pts.push([px0 + edge(u, 1.3) * k, py0 - u * H]); }
      return pts;
    };
    ctx.save();
    ctx.lineJoin = 'round';
    // ① 外层柔光：宽一圈的淡光柱，给「喷涌」衬底
    if (d > 0.05) {
      this._tracePoly(ctx, body(1.6), 3 + 2 * d);
      const g0 = ctx.createLinearGradient(0, py0, 0, py0 - H);
      g0.addColorStop(0, P.outer); g0.addColorStop(1, P.outer0);
      ctx.globalAlpha = 0.35 * d; ctx.fillStyle = g0; ctx.fill(); ctx.globalAlpha = 1;
    }
    // ② 柱体：左右边缘随时间轻轻起伏，越往上越收，顶上化开
    const pts = body(1);
    this._tracePoly(ctx, pts, 2 + 2 * d);
    const g = ctx.createLinearGradient(0, py0, 0, py0 - H);
    g.addColorStop(0, P.inner); g.addColorStop(0.35, P.mid); g.addColorStop(1, P.outer0);
    ctx.fillStyle = g; ctx.fill();
    // ③ 顶端火舌：3~6 股往上舔，尖端倒圆，左右摆动
    const tn = 3 + Math.round(3 * d);
    for (let i = 0; i < tn; i++) {
      const u = tn === 1 ? 0.5 : i / (tn - 1);
      const x0 = px0 + (u - 0.5) * W * 1.1;
      const wave = Math.sin(tA / 170 + i * 2.1);
      const len = (10 + 36 * d) * (0.7 + 0.3 * wave), half = 2.4 + 2.0 * d;
      const base = py0 - H + 12 - (1 - Math.abs(u - 0.5) * 2) * 8 * d;   // 中间的舌根略高
      this._tracePoly(ctx, [[x0 - half, base], [x0 + wave * 4 * d, base - len], [x0 + half, base]], 1.8 + 1.4 * d);
      ctx.fillStyle = P.mid; ctx.globalAlpha = 0.75 + 0.25 * wave; ctx.fill();
      ctx.strokeStyle = P.mid; ctx.lineWidth = 1.4 + 1.4 * d; ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = P.inner;
      ctx.beginPath(); ctx.ellipse(x0 + wave * 2 * d, base - len * 0.4, half * 0.55, len * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    }
    // ④ 脚下亮盘 + 地面光晕
    ctx.fillStyle = P.mid;
    ctx.beginPath(); ctx.ellipse(px0, py0 - 2, W * 0.95, 4 + 2.5 * d, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = P.ground;
    ctx.beginPath(); ctx.ellipse(px0, py0, 24 + 18 * d, 5 + 3 * d, 0, 0, Math.PI * 2); ctx.fill();
    // ⑤ 柱边竖向流光：细光条贴着柱边自下而上窜，越上越淡
    const sn = 2 + Math.round(4 * d);
    ctx.lineCap = 'round';
    for (let i = 0; i < sn; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const ph = ((tA / 900 + i * 0.37) % 1 + 1) % 1;          // 0→1 自下而上
      const x = px0 + side * (edge(ph, 0) + 2 + (i >> 1) * 3.5);
      ctx.globalAlpha = 0.9 * (1 - ph);
      ctx.strokeStyle = P.midLine; ctx.lineWidth = 1.5 + 1.2 * d;
      ctx.beginPath(); ctx.moveTo(x, py0 - ph * H); ctx.lineTo(x, py0 - ph * H + 9 + 16 * d); ctx.stroke();
    }
    // 拿牌融色时轻亮一下
    if (A.pulse > 0.01) {
      ctx.globalAlpha = A.pulse * 0.5; ctx.fillStyle = P.mid;
      this._tracePoly(ctx, pts, 2 + 2 * d); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}
