# 斩妖行 × 重开模拟器融合：B案实施计划

## Context

用户想把《克苏鲁重开模拟器》的可移植爽点融入斩妖行（国风跑图肉鸽+消消精英房）。已定稿方向（B案）：**开局命格三选一**（构筑赌博感）+ **死亡线索图鉴**（死亡即进展）+ **怪谈事件子池**（克苏鲁味）。用户红线：怪谈是调味品必须是**加分项**——机制收益永远净正面，诡异只在文本和画面；乱码只出现在怪谈事件自身文本里；决策点（三选一/奇遇抉择）永远玩家手点，挂机不代点。

## 设计定稿

### 1. 开局命格（Origins）— 每次开 run 抽一次三选一，选 1
- 数据 10 条：白 5 / 绿 3 / 紫 2，颜色复用 `Equip.TIER_COLOR`（equip.js:10）
- 紫命格需功德解锁（沿用 `Talents.DATA[].unlock` 功德门槛惯例，在参悟屏解锁）
- 命格示例（效果全走现有修饰钩子）：白「福缘深厚」开局功德+80／白「铁胃」受伤-10%；绿「天煞孤星」攻+25% 受伤+10%（净赌赢的双刃）；绿「怪谈体质」怪谈事件出现率翻倍+怪谈图鉴额外线索；紫「不堕轮回」每层开始回血10%（需解锁）
- 带 **1 次免费重抽** 按钮（赌博感，零惩罚）
- 流程：选职业 → 新场景 `'draft'` 抽卡 → 点选 → 进第一层战斗房

### 2. 妖谭图鉴（Codex）— 死亡即进展
- 条目三类共约 27 条：妖王 20（`CONFIG.ROGUE.BOSS_LIST` 天生格子）+ 怪谈事件 6 + 特殊 1（通关100层）
- **遇到即解锁**（妖王击杀时、怪谈抉择结算时调 `Codex.unlock(id)`，立即 flush）——死亡不再纯亏损
- 图鉴卡：已解锁=妖王立绘（走现有 assets 立绘加载层，缺素材自动兜底）+名号+一句怪谈体文案；未解锁=暗卡+谜语提示
- 落幕结算屏显示「新录图鉴 N 条」；菜单加「妖谭图鉴」入口按钮（显示进度 x/27）

### 3. 怪谈事件子池 — 6 条，纯加分项
- 事件示例：「墙中磨牙声」贴耳听→随机悟功法+录图鉴／「纸人递信」收信→灵力+4+怪谈图鉴／「镜面多了一人」对视→功德+50（文本诡异，收益全是正的）
- 混入现有 `Events.random` 抽样：80% 普通池 / 20% 怪谈池（都过滤已见）；「怪谈体质」命格使其变 40%
- **乱码效果**：`U.corrupt(str, ratio)` 工具函数（按比例替换字符为怪僻 CJK 部首/制表符），仅作用于怪谈事件的标题和正文渲染（room.js 事件模态的换行循环处），全局画面**不动**
- 怪谈模态边框用紫色调区分（复用 TIER_COLOR[3]）

## 文件改动

| 文件 | 改动 |
|---|---|
| `js/origins.js`（新） | ORIGINS 数据（id/name/desc/tier/effect/getter）+ `Origins.draw3(run)` 加权抽取 + `Origins.byId`；修饰器出口供 Talents 组合 |
| `js/codex.js`（新） | CODEX 数据（id/name/flavor/hint/lihui槽/类型）+ `Codex.unlock(id)`/`has(id)`/`count()`/`unlockedList()`，写 `Save.data.codex` |
| `js/save.js` | `fresh()` 加 `codex: []`；`load()` 接受 ver 2→3 原地迁移（加字段、bump ver、flush）；SAVE_KEY 不变 |
| `js/talents.js` | 属性 getter 组合 `Origins.*`（atkMult/damageCut/maxHp/layerShenli 等入口，Origins 为 null 时零影响） |
| `js/events.js` | 追加 `GUAIPool`（6 条，字段同 POOL + `guai:true`）；`random(r)` 改双池加权抽样（权重从 CONFIG 读） |
| `js/config.js` | `ROGUE.ORIGINS` 命格效果参数、`ROGUE.GUAI_WEIGHT: 0.2`、怪谈事件房相关常量 |
| `js/rogue.js` | `startRun` 加 `origin: null`；`onBossCleared` 调 `Codex.unlock(bossSlot)`；`finishRun` 返回 `newCodex` 列表 |
| `js/utils.js` | `U.corrupt(str, ratio)` 乱码工具 |
| `js/main.js` | `_loop` 绘制分发和 pointerup 路由加 `'draft'`/`'codex'` 分支；`launchRun` 改为 startRun → `scene='draft'`，draft 选完再 `startRoom('combat')` |
| `js/menu.js` | 菜单加「妖谭图鉴」按钮；`drawDraft/clickDraft`（复用 `MenuUI._bg/_title`+`UI.button`+talent 卡片布局 room.js:840-852 样式+重抽按钮）；`drawCodex/clickCodex`（复用参悟网格 menu.js:172-193 模式） |
| `js/room.js` | 事件模态：`ev.guai` 时标题/正文过 `U.corrupt`、边框紫色；妖王击杀粒子/浮字加「图鉴已录」提示 |
| `index.html` | script 顺序插入 origins.js、codex.js（save.js 之后、menu.js 之前） |

**明确不做**：全局 SAN/入魔度数值轴、全局画面扭曲、挂机自动选命格/抉择（参与感红线）。

## 验证

1. `node serve.js`（已在跑，静态文件即时生效）打开 http://127.0.0.1:8123
2. 浏览器自动化（control-browser）走全流程：菜单→选职业→命格抽卡（验证重抽+紫命格锁定态）→进层战斗→事件房遇到怪谈（验证乱码文本+紫边框+图鉴解锁浮字）→故意送死→结算屏「新录图鉴」→菜单图鉴入口（验证立绘/暗卡/进度数）
3. 存档迁移：预置 v2 存档刷新页面，确认 codex 字段补齐且功德/最高层保留
4. 回归：升级三选一、奇遇跳层、精英消消、宝箱装备模态不受影响；挂机模式在命格/怪谈抉择处保持暂停手点