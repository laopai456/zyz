# 接口地图 · 斩妖行/修仙不一样

> 给 agent 和人看的稳定契约图：模块职责 / 数据结构 / 弹窗清单 / 调用点。所有 `js/xxx.js:NN` 相对本文件所在仓库根。
> **维护规矩**：凡改动下列任一契约（函数签名、Rogue.run/Save.data 字段、modal.kind、scene 流转、钩子时机），同一次提交顺手更新对应条目，防图烂。数值调参、文案改动不在此列。

## 0. 脚本加载顺序（index.html:16-34）

config → utils → audio → pixel → assets → moblook → save → origins → codex → talents → events → equip → board → battle → rogue → skillfx → room → menu → main（main.js:367 DOMContentLoaded 后 `Main.init()`）。

依赖要点：config 引用 Rogue（防御性 typeof，config.js:271,295）；rogue/menu/room 引用几乎所有系统；battle/board/world 无实例化点（退役模块，见 §8）。

## 1. 全局对象一览

| 全局名 | 文件 | 一句话职责 |
|---|---|---|
| `CONFIG` | js/config.js:5 | 全部数值表 + 难度档 DIFFS + 层曲线公式 layerCfg/eliteCfg |
| `U`/`FX`/`FloatText`/`shade`/`rrPath`/`UI` | js/utils.js:4/16/31/54/60/74 | 数学随机 / 全局补间队列 / 飘字类 / 调色 / 圆角路径 / 即时模式UI（按钮注册+命中） |
| `Sfx` | js/audio.js:5 | WebAudio 合成音效（振荡器+噪声，零素材） |
| `Pixel` | js/pixel.js:10 | 矢量立绘系统：启动时 8 倍超采样烘焙 sprites/portraits |
| `Assets` | js/assets.js:12 | PNG 素材三层替换链（sets套件→旧路径→矢量兜底），写 `Pixel.sprites` |
| `MobLook` | js/moblook.js:6 | 妖物按关换色/增肥/光效占位层 |
| `Save` | js/save.js:5 | 「无存档模式」元数据（内存态，flush 空操作）+ 局内 midrun 快照容器 |
| `Origins` | js/origins.js:7 | 开局命格池（六档）+ 被动修饰出口 + 抽卡/选定 |
| `Codex` | js/codex.js:6 | 斩妖录图鉴（妖王名册自动生成 + 通关特殊条目） |
| `Talents` | js/talents.js:11 | 局内天赋（六档×深度曲线）+ 全游戏属性统一出口 |
| `Events` | js/events.js:6 | 奇遇/妖谭事件池 + 功法(GONGFA) + 道具(ITEMS) |
| `Equip` | js/equip.js:5 | 五槽装备：词缀掷取/穿戴/汇总 stats/折功德 |
| `Rogue` | js/rogue.js:4 | 局内核：开档/进层/房间配置/掷门/波次曲线/结算 |
| `SkillFx` | js/skillfx.js:10 | 技能特效注册表：`reg(id,name,cast)` / `play(id,room,a)`，素材槽优先 |
| `RoomScene` (class) | js/room.js:6 | 单屏战斗房：波次/门牌卡/弹窗/挂机（主玩法场景） |
| `MenuUI` | js/menu.js | 菜单/选难度/试炼场/命格三选一/图鉴/结算等所有非 room 场景的绘制+点击（参悟屏 2026-12-02 退役） |
| `Main` | js/main.js:5 | 入口：画布/输入路由/场景切换/Run 流转/局内存档 |

## 2. 分模块明细

### CONFIG（js/config.js）
- 顶层键：`LOGICAL_W/H:360x640`(5-6)、`SAVE_KEY:'pixel-arpg-save-v2'`(8)、`ROOM`(11)、`DIFFS`(18: fanjian/xiuluo/diyuy，各含 layers/branch2/redrawAt/curve)、`diffOf(r)`(43)、`ROGUE`(46)、`CLASSES`(180)、`PLAYER`(185)、`BRANCH`(188)、`BOARD`(227)、`BATTLE`(230)、`GEM_COLORS`(261)；派生函数 `heroMaxHp`(265)、`heroAtk`(266)、`xpNeed`(267)、`CONFIG.layerCfg(n,diffKey)`(270)、`CONFIG.eliteCfg(n)`(308)。
- **CONFIG.ROGUE 顶层键**(46-176)：`LAYERS/BOSS_EVERY/BOSS_LIST`(47-72)、`MOBS`(75 变体表)、`MOB_SKINS`(89)、`MOB_AFFIX`(102 词缀)、`AFFIX_AT_STAGE`(110)、`bgBand()`(113)、`ELITE_AFFIX/MINIBOSS/BOSS`(117-126)、`MOBS_PER_ROOM/XP_PER_KILL/MERIT_PER_KILL/SHENLI_PER_KILL/SHENLI_CAP`(127-128)、`ELITE_WIN/ELITE_LOSE_PENALTY/ELITE_TEACH/AMBUSH/CHEST`(129-133)、`DRAFT_TIER_W/TALENT_TIER_W`(134-135)、`XIANG_RATE/XIANG_REROLL_COST/IDLE_DMG_MULT`(136-138)、v8赌桌:`TOLL_LAYERS/TOLL/LAIR_CHANCE/STAKE_HP_PCT/STAKE_HP_MIN/LAYER_BET/PLEDGE_PCT/PLEDGE_MAX/YAO_PER/YAO_CAP/GUARD/CASH_OUT_BASE/KEEP_RATE/KEEP_CAP/DEATH_RATE/CLUES`(141-155)、`MODES`(158: normal平民/whale氪佬/loan卡奴/lever读狗，各含 mobMult/spawnMult/hearts/desc/deathLine；可加 `deathLines` 标题池，结算屏随机抽、缺省退 deathLine；可加 `atkMult` 刀补，在 Talents.atk 出口统一生效——读狗 2.5× 对冲 mobMult 10×)、`AD_GIFT/LOAN`(164-165)、`STAGES`(167 十关机制表)。

### utils（js/utils.js）
- `U.clamp/lerp/dist/randInt/pick/sleep`(5-12)；`FX.add(dur,update,done)`(18)/`FX.update(dt)`(19)；`FloatText`(31)；`UI.begin()`(76)/`UI.button(ctx,x,y,w,h,label,opts{ id,enabled,invisible,color,border,size })`(77，注册命中区并自绘)/`UI.panel`(110)/`UI.hit(x,y)`(130，后注册优先=弹窗置顶)。
- 调用方：menu/room 全量使用；room 每帧 draw 里 `UI.begin()`→按钮自绘→`UI.hit` 于 onClick(room.js:1942)。

### audio（js/audio.js）
- `Sfx.ensure()`(9)、`tone/noise`(18/32)、`play(name)`(46，枚举：atk/skill/heal/die/hurt/levelup/door/chest/summon/event/click/win/lose)。
- 调用：Main 首次手势 ensure(main.js:45-46)；room 39 处、menu 7 处 `Sfx.play`。

### pixel（js/pixel.js）
- `Pixel.init()`(53) 烘焙全部精灵：`sprites.swordsman/taoist/monk`、`mob_green/red/purple/gold`(:801)、`elite/tree/rock`(:802-804)、`portraits.*`(:805-807)；`Pixel.drawSprite(ctx,spr,x,y,scale,flash,squash,flip)`(39)；`bakeArt()`(16)。
- 调用：Main.init 先行(main.js:15)；Assets 加载成功后**覆盖**同名槽位(assets.js:89)；绘制全走 drawSprite。

### assets（js/assets.js）
- `Assets.load()`(34)：fetch manifest → `_loadAll()`(46) → `_load(kind,name)`(82) 三层 URL `_urls`(75) → `_normalize`(105) 裁透明边+8x高清+`_white` 闪白剪影。
- 拥有：`LOGICAL.sprites`(13 槽位表，含 boss_05..99、mobsk_*)、`bgImgs`(32)、`ultImgs`(28)。
- 调用：仅 Main.init(main.js:16)；room/menu 读 `Pixel.sprites`/`Assets.bgImgs`。

### moblook（js/moblook.js）
- `tint(stage)`(9)、`grow(stage)`(12)、`sprite(base,stage)`(17 染色缓存)、`aura(ctx,x,y,scale,stage)`(43)。
- 调用：room.js:183（生成妖物体型）、room.js:2185（阶段染色氛围）。

### save（js/save.js）— 字段表见 §5
- `fresh()`(11)、`load()`(22，**直接 fresh，不读 localStorage**)、`rolloverDaily()`(32)、`gainDaily/spendDaily`(38/44)、`flush()`(52 空操作)、`reset()`(54 删 v1/v2 两个 key)、`addMerit`(60)、`recordLayer`(61)。

### origins（js/origins.js）
- 状态：`DATA`(12，57 条命格：六档常规 + 成长4条(thresholds 4/10/18/26波) + v9.4规则批28条(红8金20，鸡肋与苛刻自便))、`SHIGU_DPS`(10)。
- 关键函数：`byId`(67)、`has(r,id)`(68 查 r.origin/origin2)、`unlocked`(69)、`gstage(r,id)`(72)、`view(o,r)`(80)、修饰出口 `atkMult/cutMult/speedMult/hpFlat/vamp/layerShenli/cdMult/gainMult/bagCap`(87-107)、`onLayerStart(r)`(110)、`draw3(r)`(119，氪佬三金；读狗两红一金——红13金24大池，已拍板：维持两红一金不回三红)、`choose(r,id)`(154)。

### codex（js/codex.js）
- 状态：`SPECIAL`(7 win_final)、`BOSS_FLAVOR`(12)、`DATA`(35 build 生成)、`_runNew`(36)。
- `build()`(38 启动即执行 :66)、`byId`(50)、`has(id)`(51)、`unlock(id)`(54 → Save.data.codex.push)、`beginRun()`(63)、`drainNew()`(64)。
- 调用：Rogue.startRun→beginRun(rogue.js:36)；Rogue.onBossCleared→unlock(rogue.js:330-337)；finishRun→drainNew；menu drawCodex/clickCodex 读 Codex.DATA。

### talents（js/talents.js）
- 状态：`DATA`(15，~60 条：共用池/职业本命 cls 限定/growth 成长 48-53/junk 垃圾 60-68/反制 70-74/转职 branch 限定 42-47)、`CLS_TAG`(133)、`FILLER`(134 香火缘)。
- 关键函数：`byId`(136)、`gstage`(139)、`tview`(147)、`cardText`(154)、深度曲线 `depth(t,layer,H)`(163)/`horizon(run)`(175)/`stack(run,id)`(177)、`count(run,id)`(182 含 _tempTalent)、`add`(183)、`draw3(run)`(190)、属性出口 `atkMult`(226)/`atkIntMult`(234)/`speedMult`(238)/`vampHeal`(248)/`damageCut`(254)/`cdMult`(265)/`thorn`(271)/`evMult`(272)/`ccCutMult`(281)/`goldenStance`(286)/`armorPierce`(287)/`weakOnHit`(288)/`tempOn`(289)/`exeLine`(292)/`focusRamp`(293)/`chillMult`(294)/`chantRadius`(295)、`onPick(run,id)`(298)、`maxHp(run)`(311)、`atk(run)`(315)。
- 调用方：room 90 处、rogue 23 处、equip.power(equip.js:119)、main(retryRoom 回满 main.js:327)。（menu 参悟屏 2026-12-02 退役）

### events（js/events.js）
- 状态：`GONGFA`(8 功法表，26条：6基础+12奇功qj+8双刃shuang)、`ITEMS`(60 道具表：16件，w=随机池权重；清心/天雷/迷魂三件战斗结算在 room.js 行囊处理，use 只管纯 run 分支；读狗局回血/加心件折功德)、`POOL`(98 主事件池)、`GUAIPool`(408 妖谭池)、`CAT`(472 门牌分类 luck/risk/jump)。
- 关键函数：`has(r,id)`(38)、`learn`(39)、`randGongfa`(42)、`randShuang`(51)、`bagCap`(66→Origins)、`add`(67)、`randItem`(72)、`use(r,id)`(78)、`byId(id)`(481)、`random(r)`(485)、`randomGuai(r)`(498)、`choose(r,ev,idx)`(504)。
- 事件对象结构：`{ id, title, text, cat?, cond?(r), choices:[{label, fx(r)→结果文字}] }`（fx 含函数，midrun 快照只存 evId，进房按 id 回灌）。

### equip（js/equip.js）
- 状态：`SLOTS`(6 五槽: weapon/armor/accessory/mask/treasure)、`TIERS`(9 凡品..仙品)、`TIER_COLOR`(10)、`AFFIX`(13 词缀名)、`SLOT_POOL`(24)、`BASE`(32)、`YAOZHU`(34 妖咒诅咒，六条代价行：重伤/虚弱/迟缓/硬直/厄运/贪婪)、`NAMES`(43)。
- 关键函数：`rollTier(layer)`(52)、`roll(layer)`(67 → `{slot,tier,name,affixes,yaozhu}`)、`score(item)`(90)、`putOn(run,item)`(99)、`stats(run)`(107 汇总词缀+反噬)、`power(run)`(118)、`gainOrMerit(r,layer,text)`(123)、`affixText`(135)。
- 调用：Main.launchRun 氪佬开局/跨局宝(main.js:171-179)；Rogue.gainKill 读 stats、eliteEnd 赠装；room 宝箱/波间；events valley/blood_stone；Talents 全部属性出口内嵌 `Equip.stats`。

### rogue（js/rogue.js）
- **Rogue.run 字段**(startRun :9-33)：`cls, lv:1, xp:0, diff(默认fanjian), mode(默认normal), mobMult, hp(=MODES.hearts；lever=0), maxHpBonus:0, merit:0, shenli:0, origin, origin2, originRerolled:false, wave:1, talents:{}, gongfa:[], items:[], seenEvents:[], equip:{weapon..treasure}, pendingJump:null, layer:1, kills:0, pendingPicks:0, layerState, doors:[], ambushMerit:0, _tidieLayer:0, shield:0, yaoqi:0, _pledgeLeft:2, _layerBet:0, branch1, branch2, _guiSouls:0`；运行期另见 `won/_deaths/_whaleRevives/_teachDone/_teachEquip/_carry/_carried/_tempTalent/_slaughterT/_dropAhead/_growthSeen` 等。
- 关键函数：`startRun`(7)、波次曲线 `waveStage/isFinalWave/waveQuota/waveSpeedMult`(46-55，30波模式：关=3波、配额每3波+1×spawnMult)、`_enterLayer(layer)`(57)、`rollDoors()`(76)、`_doorSign(type)`(90 门牌 descriptor 纯 JSON)、`enterRoom(type,door)`(111 → RoomScene cfg)、`spawnWave(layer,n)`(160)、赌桌出口 `leverMult/gainMerit/spendMerit/stakeHp/yaoMult/gateFor`(213-231)、`gainKill(reward)`(234)、`gainXp(n)`(253)、`hurtPlayer(n)`(266 返回是否死)、`openChest(mult)`(285)、`layerEnd()`(296)、`onBossCleared()`(309)、`settleExit(exit)`(346)、`equipList(r)`(358)、`finishRun(exit)`(362 → `{win,exit,settle,layer,wave,lv,kills,equip,origin,newCodex,talents,gongfa,items}`)。
- 被调方：Main(launchRun/startRoom/startNextLayer/cashOut/onRunDeath/onRunWin/resumeRun)；room.js 全程（waveQuota/onBossCleared/layerEnd/openChest/rollDoors/gainKill）。

### skillfx（js/skillfx.js）
- `SkillFx.reg(id,name,cast)`(12)、`play(id,room,a)`(13，`Pixel.sprites['fx_'+id]` 素材槽优先)、`TINT`(24 流派色板)、`tintKey(r)`(31)。
- 条目 id：atk_swordsman/atk_taoist/atk_tianshi/atk_monk/atk_monk_hit、skill_*、gui_*(鬼宠)、school_*、sig_*。调用全部来自 room.js。

### room（js/room.js）
- `new RoomScene(cfg)`(6)，cfg 由 `Rogue.enterRoom` 产出：`{type: combat|boss|event|chest, layer, quota?, mobs?, boss?, bossIdx?, ev?, evId?}` 或续档 `{type:'doors', doors}`/`{type:'layerend'}`（B案后妖穴/守宝门已删，'layerend' 仅旧档兜底分支）。
- **state 取值**：`fight`(战斗)、`clear`(清场/关间卡)、`event`(事件)、`chest`(宝箱)、`talent`(升级三选一 :547)、`layer`(层末弹窗·旧层流兜底)、`branch`(转职弹窗)、`waveask`(总台：每5波+闸波9/15/21/27 :1753)、`gift`(读狗开局馈赠特写台)、`dead`；暂停列表 room.js:378（含遗留 'elite'/'equip' 无赋值点）。
- 关键公开方法：`update(dt)`(345)、`clampPoint`(553)、`onTap`(1141)、`onSwipe`(1172 快滑翻滚)、`onClick`(1941)、`draw`(2105)、`_drawModal`(2635)；内部流转 `_onRoomCleared`(1693)、`_bossCleared`(1726)、`_waveClear/_waveDrop/_waveNext`(1753/1783/1810)、`_growthCheck`(1847)、`_openDoors`(1863 → cards 关间卡)、`_enterCard`(1887)、`_autoModal`(1896)、`_chestOk`(1908)、`_pickBranch`(1915)、`_hurtPlayer`(1570)、`_killMob`(1640)、`_nextWave`(239 补波：同屏上限 spawnCap+波/5，序章 layer≤2 同屏≤3)。
- 对 Main 暴露的字段：`cfg,state,idle,modal,banner,invuln,walkTo,px,py`。
- **对 Main 的回调**：`onRunDeath`(:390,1637)、`onRunWin`(:1738,1921,1932)、`startNextLayer`(:1832,1922…)、`cashOut`(:1973,2065)、`jumpToLayer`(:1982)、`onDoorEnter`(:1892)、`saveMidrun`(:1866)。
- **挂机红线**：`_autoTick`(1195) 只代杂活（AUTO_KINDS=['chest','equip'] room.js:385）；技能三选一/奇遇/层末/闸口/waveask 总台（深入/过闸/押血/押下一波/重抽/收手）必须玩家手点。

### menu（js/menu.js）
- 状态：`PAL`(7)、`_draft`、`_trial`、`_diffCls/_adCls`、`_codexPage`、`_toastText/_toastUntil`、`_press/_mx/_my`。
- `drawSettle`(785)：结算屏。S 由 Main.cashOut/onRunDeath/onRunWin/abandonRun 组装；首死仁慈 `S.retry=true`（两按钮：`retryRoom`=我命由我不由天 / `toMenu`=认命），真死/收山单按钮返回山门；失败标题从 `MODES[].deathLines` 池随机抽、钉在 `S._dl`（每帧重画不闪换），读狗死亡行内不再叠层嘲讽。`_fallScene`(747 坠楼动画)、`_toast`(740)。

### main（js/main.js）
- 状态：`canvas/ctx/keys/scene/room/battle(恒null)/settle` + 手势 `_pid/_pd/_pl/_swiped/_held`。
- 关键函数：`init`(14)、`launchRun(cls,diff,mode,ad)`(160)、`launchTrial(t)`(195)、`startRoom(type,door)`(206)、`onDoorEnter(d)`(225)、`saveMidrun(roomCfg)`(231)、`resumeRun()`(251，版本闸 midrun.v!==8 作废)、`cashOut()`(272)、`startNextLayer(layer)`(278)、`jumpToLayer(n)`(286)、`onRunDeath()`(296 氪佬复活→首死仁慈→真死)、`retryRoom()`(324)、`abandonRun()`(331)、`onRunWin()`(337)、`_loop(t)`(344 场景分发)。
- 调试：`?debug=layer=N&diff=xxx`(136-145) 直跳层开挂机。
- **收手跨局宝**：`Save.data._carry` + localStorage `zyz_carry` 双写（room.js:1969 / main.js:175-183 消费，开局自动上身即清）。

## 3. Main 场景清单

| scene 值 | 绘制 | 点击 | 入口（谁设置） |
|---|---|---|---|
| `menu` | MenuUI.drawMenu (menu.js:155) | clickMenu (menu.js:287) | 初始 / clickSettle 返回 |
| `diff` | drawDiff (menu.js:359) | clickDiff (menu.js:397) | clickMenu 'start' |
| `ad` | drawAd (menu.js:413) | clickAd (menu.js:443) | clickDiff 'mode_ad' |
| `trial` | drawTrial (menu.js:458) | clickTrial (menu.js:513) | openTrial (menu.js:453) |
| `draft` | drawDraft (menu.js:540) | clickDraft (menu.js:584) | launchRun (main.js:191) |
| `settle` | drawSettle (menu.js:785) | clickSettle (menu.js:877) | cashOut/onRunDeath/onRunWin/abandonRun |
| `room` | room.update+draw (main.js:361) | 手势分流 onTap/onSwipe/onClick | startRoom/resumeRun |
| `class`/`codex`/`enlighten`/`battle` | 分发保留 | — | **无设置点**（入口已摘除，遗留） |

点击分发：pointerup (main.js:91-110) + click 兜底 (main.js:113-124)；room 手势：快滑→onSwipe、拖动→walkTo、松手→onTap。

## 4. RoomScene modal.kind 全表

| kind | opts 字段 | 按钮 id | 创建点 | 点击处理 |
|---|---|---|---|---|
| `event` | `ev`、`resultText`(选后)、`encounter`(波间掉落标记) | `ev_ch{0..n}`、`ev_leave`、`ev_ok` | room.js:80,1718,1792,1795；续档 :79 | room.js:1977-1999 |
| `chest` | `merit`、`equip`、`title`(波间补给) | `ch_ok` | room.js:96,1710,1804 | room.js:2021→`_chestOk` :1908 |
| `talent` | `picks`(Talents.draw3) | `talent{0..2}` | room.js:548 | room.js:1954 |
| `branch1`/`branch2` | `nextLayer` | `b1_{fu|gui}`、`b2_{longhu|tianshi|beiming|jiangshi|zhiren|yanggui}` | room.js:1732,1736,1746-1747,1872-1873 | `_pickBranch` :1915 |
| `layer` | `nextLayer`、`gate{index,toll}`(闸口)、`bet`、`msg` | `ly_go`、`ly_pledge`、`ly_bet`、`ly_cash`、`ly_redraw` | room.js:1749,1875 | room.js:2025-2075 |
| `redraw` | `picks`(Origins.draw3)、`nextLayer` | `rd{0..2}`(invisible) | room.js:2071 | room.js:2076 |
| `waveask` | `opts`=[2-4件 Equip.roll 货摆台面]、`full`(总台/孤注小台)、`gate{index,wave,toll}`(仅波9/15/21/27)、`gatePaid` | 总台：`cd_{0..3}`(带走=收手)、`wa_go`(继续深入)、`wa_cash`(收手离场)、`wa_pay`(交钱过闸)、`wa_pledge`(押血抵半)、`wa_bet`(押下一波)、`wa_redraw`(香火重抽)；孤注小台：`cd_*`+`wa_go`(接着浪) | room.js:2874（full 分支四区） | room.js:1991-2058 |
| `gift` | `item`(读狗开局馈赠装备，已自动上身) | `gift_ok`(收下=开打) | room.js:125（构造器，_leverGift 时） | room.js onClick gift 分支 |
| `equip` | `item`、`_keepDoors` | `eq_put`、`eq_drop` | room.js:1910 | room.js:2001-2013 |
| `bag` | 无（读 r.items） | `use{i}`、`bagClose` | room.js:2100 | room.js:2011；底栏 `bagBtn` |

非 modal 的「关间卡」：state=`clear` + `this.cards`（`_openDoors` :1863），点击 id `card{i}`（命中区非 UI.button，`_cardAt` :1162），进卡 `_enterCard`→`Main.onDoorEnter`。底栏 `idleBtn` 处理 :2089。

## 5. Save.data 字段表 + 版本迁移

| 字段 | 初值(fresh save.js:11-20) | 含义/写点 |
|---|---|---|
| `ver` | 3 | 无实际迁移消费 |
| `merit` | 0 | 元功德：命格重抽消费(Save.spendMerit，room_table.js/room.js 重抽处)、结算入账(Save.addMerit)；参悟解锁消费 2026-12-02 随参悟屏退役 |
| `bestLayer` | 0 | recordLayer(save.js:61)，菜单展示 |
| `sfx` | true | 音效开关 |
| `unlocks` | loadUnlocks()（读 localStorage `zyz_unlocks`：{ boss, fresh, freshId, freshTalent }） | 永久解锁账（2026-12-02）：打过关底妖王逐档解锁（Rogue.onBossCleared → Save.recordBoss；紫=第3关妖王 / 金=第6关妖王 / 红=通关；试炼局不记）；`Save.tierOpen(tier)` 按档给命格/心法开门（白绿蓝恒开，转职系心法只认转职）；`fresh`=刚解锁那档，`freshId`=那一档里解锁当刻掷定的一张（Save.recordBoss；过关面板/结算屏报名字+效果），下一局平民开局三选一必出这同一张（MenuUI.openDraft 兑现后才清，氪佬/DU狗局不碰它）；`freshTalent`=同一档里掷定的一张心法，下一局头一次心法三选一首张必是它（Talents.draw3 兑现后才清，试炼局不碰它）。旧字段 unlockedTalents/unlockedOrigins 随参悟屏退役 |
| `codex` | [] | 图鉴已录 id |
| `daily` | `{date:'',amount:0}` | 今日香火：挂机累积/午夜 rollover/重抽消费 |
| `_lossStreak` | 0 | 跨局连败计数（垂怜抽卡 :origins.js:146） |
| `midrun` | null | 局内快照 `{v:8, cls, diff, layer, run(深拷), room(剥函数深拷|null|'layerend'), idle, ts}`(main.js:239-247) |
| `_carry`（运行期追加） | — | 上局收手挑的宝，开局自动上身即清（双写 localStorage） |
| `dev`（运行期追加） | — | 试炼场开关(menu.js:294) |

**localStorage key**：`pixel-arpg-save-v2`（CONFIG.SAVE_KEY）、`pixel-arpg-save-v1`（reset 兼容清理）、`zyz_carry`（收手跨局宝）。
**迁移**：Save 本体无版本迁移（load 恒 fresh，无存档模式）；版本闸在 `Main.resumeRun`：`midrun.v !== 8 → 作废重开`，旧 run 缺字段兜底(main.js:254-258)。

## 6. 被动生效模型（无事件总线，全是「查询式」直调）

命格/功法/天赋没有注册/派发，全在关键时机由执行方**主动读取**：

| 时机 | 调用方 → 被调 |
|---|---|
| 进新层 | `Rogue._enterLayer` → `Origins.onLayerStart`、`Talents.layerShenli/tempOn` (rogue.js:61-71) |
| 掷门牌 | `Rogue._doorSign` → `Events.random`(内容拍死)、`Origins.has('cangbao')` (rogue.js:100-106) |
| 每波配额 | `Rogue.waveQuota` → `Origins.has('huofu')` 多杀一只 (rogue.js:53) |
| 击杀 | `Rogue.gainKill` → `Equip.stats.gainPct`×`Origins.gainMult`×`Talents.count`、`Events.has('xueji')`、`Talents.vampHeal`、`_guiSouls++` (rogue.js:234-251) |
| 玩家受伤 | `Rogue.hurtPlayer` → `Talents.damageCut`、`Events.has('guixi'/'chiyang')`、`r.shield`、`Origins.has('tidie')` 免死 (rogue.js:266-283) |
| 属性取值（每帧/每刀） | room `_dealDamage/_attackMob/_castSkill` → `Talents.atk/maxHp/atkIntMult/cdMult/...`，内部查 `Events.has` 与 `Equip.stats`、`Origins.*` (room.js:682-1049) |
| 控场/反制 | `_hurtPlayer` → `Talents.ccCutMult/goldenStance`、`Origins.has('buhua'/'sangdan')`；妖速 → `weiya`/虚弱符 (room.js:1349-1353,1570-1639) |
| 清波掉落 | `_waveClear/_waveDrop` → `tianyan/caixing/budexian`、`Events.random/randomGuai`、`Equip.roll` (room.js:1753-1809) |
| 开宝箱 | `Rogue.openChest` → `cangbao` 双份、`Talents.count(22)` 拾荒 (rogue.js:285-292) |
| 升级/选牌 | room update :545-550 弹 talent modal → `Talents.onPick` |
| 命格选定/更替 | clickDraft→`Origins.choose`(menu.js:593)；层末重玩→同(room.js:2080)；choose 内立时结算(origins.js:154-164) |
| 成长蜕变 | room 建房 `_growthCheck`(:1847) 读 `gstage`（波 4/10/18/26 过坎）；战斗中 gstage 实时参与乘区 |
| 层末/通关/死亡 | `_bossCleared`→`Rogue.onBossCleared`→`Codex.unlock`；`finishRun`→`Codex.drainNew`/`Save.addMerit` |
| 挂机托管 | `_autoTick`(1187) 读 `Talents.speedMult`；伤害出口 `_outMult`=IDLE_DMG_MULT(0.7, room.js:719) |

## 7. 跨模块调用速查

- **Main→Rogue**：startRun/enterRoom/_enterLayer/gainMerit/finishRun/equipList/rollDoors (main.js:161-338)。
- **Main→Equip/Talents**：Equip.roll/putOn（氪佬三连抽/卡奴低端件/读狗高级件+送洗髓丹开局、carry main.js:169-187）、Talents.maxHp (:201,327)。
- **Rogue→**：Codex、Events、Origins、Talents、Equip、Save（行号见 §6 表）。
- **Room→Main**：onRunDeath/onRunWin/startNextLayer/cashOut/jumpToLayer/onDoorEnter/saveMidrun（见 §2 room 行）。
- **MenuUI→Main**：`Main.scene=`（menu.js:356,401,455,531,654,722,882）、`launchRun/launchTrial/startRoom/retryRoom/abandonRun`。
- **无人调用（退役/遗留）**：`BattleScene`、`Board`（仅互相）、`WorldScene`、`RoomScene.onHold`、`Rogue.eliteSetup/eliteEnd`、`heroMaxHp`、`CONFIG.eliteCfg`、scene `class/codex/enlighten/battle` 的入口（分发保留、入口缺失）。

## 8. 退役模块备忘（别浪费排查时间）

- **battle.js + board.js**：v7 消消精英房（`new BattleScene(cfg,hero,cb{onEnd})`、Board 消消棋盘纯逻辑）。cfg 来源 `Rogue.eliteSetup/eliteEnd` 也无调用方。整套保留接口备忘，功能下架。
- **world.js**：v4 旧世界场景，room.js 由其改造而来，无实例化点。
