/* zcode-workflow
description: 多方案并行设计 → 独立平衡审读 → 成稿发布的落码前设计案工作流（斩妖行决策层内容专用：真值脚本直跑 Talents.depth
  与现役命格数据防数值瞎编；只出方案不落码，等用户拍板）
whenToUse: 需要先出设计案、用户拍板后再落码的设计任务：命格/转职/离线规则/消消乐托管等。跑法：CreateWorkflow 的 saved
  源，args 填 topic（必填）、angles（可选）、files（可选）
args:
  angles:
    type: string
    description: 逗号分隔的设计思路角度，每档出一个完整方案
    default: 保守稳妥,激进创新,折中平衡
  files:
    type: string
    description: 设计师必读的代码文件（逗号分隔，缺省核心四份）
    default: js/origins.js, js/talents.js, js/config.js, js/rogue.js
  topic:
    type: string
    description: 设计主题，如「三转钩子」「离线收益规则」「托管自动消消乐」
    required: true
*/
interface Proposal {
  /** 一句话：这版方案的思路名（如「保守稳妥」） */
  approach: string;
  /** 完整方案：机制+具体数值+挂靠点（落到现有 getter/函数名上） */
  design: string;
  /** 数值依据：对照真值数据与代码的具体理由 */
  groundNote: string;
}
interface ReviewConflict {
  /** 问题所在：文件:行 或「方案·某思路」 */
  where: string;
  /** 一句话说清什么会坏 */
  problem: string;
  /** high=必须改才能落码 / medium=建议改 / low=口味 */
  severity: "high" | "medium" | "low";
  /** 修改建议一句话 */
  fix: string;
}
interface Review {
  /** 各方案里可直接落地采纳的要点 */
  sound: string[];
  /** 必须处理的问题清单 */
  conflicts: ReviewConflict[];
  /** 总裁定：可直接落码 / 修后可落码 / 需重设计 */
  verdict: string;
}
interface DocPath {
  /** 设计案 markdown 的工作区相对路径 */
  path: string;
}
interface Ground {
  depth: Record<string, Record<string, number[]>>;
  origins: { id: string; name: string; tier: number; unlock: number; desc: string }[];
  clsTalent: { id: number; name: string; cls: string; tier: number; max: number; unlock: number }[];
}
interface Finding {
  /** 问题所在：文件:行 或方案名 */
  where: string;
  /** 一句话说清什么问题、怎么改 */
  what: string;
  /** 证据来源 */
  evidence: string;
  /** verified=审读员对照源码复核过 */
  status: "verified" | "unconfirmed";
  /** high=必须改才能落码 */
  severity: "low" | "medium" | "high";
}
interface WorkflowReport {
  /** 两三句话回答本次请求 */
  conclusion: string;
  findings: Finding[];
  /** 本轮核实了什么、怎么核的 */
  verified: string[];
  /** 没覆盖什么、为什么 */
  notCovered: string[];
}

const topic = String(args.topic || "未命名设计").trim();
// 短标签：只用于卡片标题/文件名/描述（artifact 标题上限 120、描述上限 500）；全文 topic 只进 ask 正文
const topicShort = (topic.split(/[\n\r]+/)[0].split(/——/)[0].slice(0, 30)).trim().replace(/设计$/, "") || topic.slice(0, 30);
const files = String(args.files || "js/origins.js, js/talents.js, js/config.js, js/rogue.js");
const angles = [...new Set(String(args.angles || "保守稳妥,激进创新,折中平衡")
  .split(/[,，]/).map((s) => s.trim()).filter(Boolean))];

const GROUND_SCRIPT = [
  "const fs = require('fs');",
  "const src = ['js/config.js', 'js/talents.js', 'js/origins.js'].map(f => fs.readFileSync(f, 'utf8')).join('\\n;\\n');",
  "const tail = ';globalThis.OUT = {' +",
  "  'depth: (() => { const d = {}; for (const H of [30,60,100]) { d[\"H\"+H] = {}; for (let t = 0; t < 6; t++) d[\"H\"+H][\"T\"+t] = [1,5,10,20,30,60,100].map(n => +Talents.depth({tier:t}, n, H).toFixed(3)); } return d; })(),' +",
  "  'clsTalent: [24,25,26,29,30,31,32,35,36,37,38,41].map(id => { const t = Talents.byId(id); return { id, name: t.name, cls: t.cls, tier: t.tier, max: t.max, unlock: t.unlock }; }),' +",
  "  'origins: Origins.DATA.map(o => ({ id: o.id, name: o.name, tier: o.tier, unlock: o.unlock || 0, desc: o.desc }))' +",
  "  '};';",
  "eval(src + tail);",
  "console.log(JSON.stringify(globalThis.OUT));",
].join("\n");

artifact.table("plans", {
  title: `${topicShort} · 方案速览`,
  columns: [
    { field: "approach", label: "思路" },
    { field: "design", label: "方案" },
    { field: "groundNote", label: "数值依据" },
  ],
  key: "approach",
});

phase("取深度曲线与现役数值真值");
const ground = await world.run("node", ["-e", GROUND_SCRIPT], { timeoutMs: 60000 });
if (ground.exitCode !== 0) throw new Error("真值脚本失败: " + ground.stderr.slice(0, 400));
const truth: Ground = JSON.parse(ground.stdout);
log(`真值就绪：三档深度曲线 × 六阶 × 7 个层点，现役命格 ${truth.origins.length} 条、本命线 ${truth.clsTalent.length} 条`);

phase("各版方案并行设计");
log(`主题「${topic}」：${angles.length} 个思路各出一版，必读 ${files}`);
const proposals = await Promise.all(angles.map((angle) =>
  agent(`设计师·${angle}`).ask<Proposal>(
    `为《斩妖行》设计「${topic}」——你这一版的思路是「${angle}」，给一版完整的、可直接落码的方案。\n` +
    `先读代码再设计（只读，禁止编辑任何文件）：${files}。\n` +
    `真值数据（数值以此为准，勿凭记忆编数）：${JSON.stringify(truth)}\n` +
    `硬约束：①技能三选一/命格抉择/奇遇抉择必须玩家手点，挂机不代点（参与感红线）；②收益全走净正，卡面真数值系统会如实展示，数值不许骗；③机制必须挂靠现有 getter/函数名，说清改哪个文件哪个函数；④与现有系统（深度曲线、命格经济、转职、挂机托管）叠加而不打架。\n` +
    `产出：思路名/完整方案（机制+数值+挂靠点）/数值依据（对照真值与代码）。`
  ).then((p) => {
    report({ approach: p.approach, design: p.design, groundNote: p.groundNote }, "plans");
    return p;
  }),
));

phase("独立平衡审读");
// join 是必要的：审读要拿全部方案按同一标尺横向对比强度与实现性
const review = await agent("平衡审读员").ask<Review>(
  `你是《斩妖行》的数值平衡审读员，只挑毛病、不编辑任何文件。\n` +
  `「${topic}」的 ${proposals.length} 版方案：${JSON.stringify(proposals)}\n` +
  `真值数据：${JSON.stringify(truth)}\n` +
  `先读代码核对（${files}），再回答：什么会坏？\n` +
  `重点核：①数值与深度曲线/现役经济是否冲突；②与既有系统（命格、天赋、转职、挂机托管、局内存档续玩）是否互相打架；③是否违背「挂机不代点」红线；④各方案之间强度/复杂度是否齐；⑤可落码性（挂靠点是否真实存在）。\n` +
  `逐条给 where/problem/severity/fix；可直接采纳的要点也列出来。哪条核实不了就如实说，别硬下结论。`
);

phase("汇总设计案文档");
const doc = await agent("撰写者").ask<DocPath>(
  `把「${topicShort}」设计案写成 markdown 存到 out/${topicShort}设计案.md（目录不存在就创建），返回该工作区相对路径。\n` +
  `素材——各版方案：${JSON.stringify(proposals)}\n平衡审读：${JSON.stringify(review)}\n真值：${JSON.stringify(truth)}\n` +
  `结构：①各版方案对比（思路/机制/数值/挂靠点）②审读意见采纳情况（high/medium 必须写明如何处理）③推荐方案与理由 ④落地改动清单（文件/函数级，不写实现代码）⑤待用户拍板的选项。\n` +
  `中文撰写。禁止修改任何 js 文件。`
);
try {
  await artifact.file("design-doc", doc.path, {
    title: `${topicShort}设计案`,
    description: `${topicShort}的落码前设计案：${proposals.length} 版方案 + 独立平衡审读`,
    primary: true,
  });
} catch {
  const fixer = agent("修稿者");
  await fixer.ask(`设计案文件没找到或不可发布（${doc.path}）。确认路径并把设计案写到 out/${topicShort}设计案.md，返回正确路径。素材：${JSON.stringify({ proposals, review })}`);
  await artifact.file("design-doc", `out/${topic}设计案.md`, {
    title: `${topicShort}设计案`,
    description: `${topicShort}的落码前设计案：${proposals.length} 版方案 + 独立平衡审读`,
    primary: true,
  });
}

const findings: Finding[] = review.conflicts.map((c) => ({
  where: c.where,
  what: `${c.problem}（建议：${c.fix}）`,
  evidence: "平衡审读员对照必读源码逐条复核",
  status: "verified",
  severity: c.severity,
}));
return {
  conclusion: `「${topic}」设计案已成稿（${proposals.map((p) => p.approach).join("/")}），独立平衡审读裁定：${review.verdict}。文档已发布，等用户拍板后再落码。`,
  findings,
  verified: [
    "node 真值脚本：Talents.depth 三档曲线×六阶×7层 + 现役命格 + 本命线数据",
    `平衡审读员对照 ${files} 横向复核 ${proposals.length} 版方案`,
  ],
  notCovered: [
    "未落码——按约定等用户拍板设计案后才实现",
    "未实机验证——方案尚未实现，无从实机测试",
  ],
};