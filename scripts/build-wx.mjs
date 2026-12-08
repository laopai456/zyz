// ============================================================
// 构建微信小游戏工程 wx/
//   产物 1：wx/game.js = adapter + 18 个游戏文件按 index.html 顺序拼接（含引导尾行）
//   产物 2：wx/assets/  白名单素材（剔除闲置、webp→png、PNG 压缩）
// 用法：node scripts/build-wx.mjs [--no-compress]
// 红线：只写 wx/ 与 scripts/，不动 js/ 与浏览器版任何文件
// ============================================================
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync, statSync } from 'fs';
import { join, dirname, sep, relative } from 'path';
import { execSync, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const WX = join(ROOT, 'wx');
const AST = join(ROOT, 'assets');
const NOCOMPRESS = process.argv.includes('--no-compress');

const KB = 1024, MB = KB * 1024;
const fmt = n => (n >= MB ? (n / MB).toFixed(2) + 'M' : (n / KB).toFixed(1) + 'K');

// ---- 1. 清理：开发者工具脚手架残留 + 上次产物 ----
for (const p of ['js', 'audio', 'images', '.eslintrc.js', 'assets', 'game.js']) {
  rmSync(join(WX, p), { recursive: true, force: true });
}

// ---- 2. 拼 bundle（顺序即 index.html 的 script 顺序，加载顺序即依赖顺序）----
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const files = [...html.matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
if (files.length === 0) throw new Error('index.html 里没解析到 script 清单');

const parts = [
  '// ===== 自动生成：node scripts/build-wx.mjs，勿手改；源头在 js/ 与 wx/adapter.js =====',
  readFileSync(join(WX, 'adapter.js'), 'utf8').replace(/^\/\/ =+[\s\S]*?=+\n/, ''),   // 去掉 adapter 头注释重复
];
for (const f of files) {
  parts.push(';');
  parts.push('// ----- ' + f + ' -----');
  parts.push(readFileSync(join(ROOT, f), 'utf8'));
}
parts.push([
  '',
  ';',
  '// ===== 引导：游戏入口监听 DOMContentLoaded（main.js 末行），这里补发 =====',
  "window.dispatchEvent({ type: 'DOMContentLoaded' });",
  '',
].join('\n'));
const gameJs = join(WX, 'game.js');
// 真机适配两刀（2026-12-07 首次真机预览「显示不对」根修；js/ 源头零改动红线不破，只改拼出来的 wx/game.js）：
//   ① 剥 ？v=时间戳 缓存串：包内文件不可变用不上缓存串，而真机原生 Image 的 src 未必有可扒的存取器——
//      垫片剥不到查询串时，图片按「路径?数字」找包内文件=必然找不到（开发者工具是 Chromium 对象一定剥得到，所以工具里看不出毛病）
//   ② .webp 字面量一律改 .png：包内只有 png（部分机型不支持 webp），同上不依赖垫片改写
const bundled = parts.join('\n')
  .replace(/\?v=\$\{Date\.now\(\)\}/g, '')
  .replace(/\.webp/g, '.png');
writeFileSync(gameJs, bundled);
console.log('[bundle] adapter +', files.length, '个文件 -> wx/game.js', fmt(statSync(gameJs).size));

// ---- 3. 素材白名单拷贝（目录结构与现路径一致，代码零改）----
const PRUNE = new Set([
  'sprites/swordsman.png',            // 旧路径遗留，运行时不加载（672K）
  'sprites/monk.png',                 // 零引用旧立绘
  'sets/ref/sprites/swordsman.png',   // LOGICAL 表无此槽，闲置（186K）
]);
// 发布包不带借图（扒包即可见，侵权暴露面）：
//   boss_*（名册 20 张）只服务未开放的修罗/地狱档——凡间妖王=春典AI地头蛇魔/海嘴子魔+终局赢家镜像（config.js:21/53）；
//   mobsk_*（借皮 12 张）全库零引用死料；开档前需 AI 重出再进包
const PRUNE_PREFIX = ['sets/ref/sprites/boss_', 'sets/ref/sprites/mobsk_'];

function copyRel(rel) {
  if (PRUNE.has(rel) || PRUNE_PREFIX.some(p => rel.startsWith(p))) return false;
  const src = join(AST, rel), dst = join(WX, 'assets', rel);
  if (!existsSync(src)) { console.warn('[warn] 缺文件：', rel); return false; }
  mkdirSync(dirname(dst), { recursive: true });
  if (rel === 'manifest.json') {
    // 台账里的 .webp 记载一并落成 .png（bg 槽的 info.file 会被运行时拼进路径，真机包内只有 png）
    writeFileSync(dst, readFileSync(src, 'utf8').replace(/\.webp/g, '.png'));
    return true;
  }
  writeFileSync(dst, readFileSync(src));
  return true;
}

let nCopied = 0;
nCopied += copyRel('manifest.json') ? 1 : 0;
for (const name of readdirSync(join(AST, 'sets/ref/sprites'))) {
  if (name.toLowerCase().endsWith('.png')) nCopied += copyRel('sets/ref/sprites/' + name) ? 1 : 0;
}
// portraits 整目录不进包：room.js:2141 灭杀立绘兜底链 modeArt 恒在，portrait 兜底休眠（省 508K）
for (const name of readdirSync(join(AST, 'sets/ref/bg'))) {
  if (name.toLowerCase().endsWith('.jpg')) nCopied += copyRel('sets/ref/bg/' + name) ? 1 : 0;
}
for (const name of readdirSync(join(AST, 'sprites'))) {
  if (name.toLowerCase().endsWith('.png')) nCopied += copyRel('sprites/' + name) ? 1 : 0;
}
console.log('[assets] 白名单拷贝', nCopied, '个文件');

// ---- 3.5 标题字体子集（马善政毛笔楷书五字 3.6KB，wx.loadFont 加载；缺文件只影响标题字体不挡构建）----
{
  const fsrc = join(AST, 'fonts', 'title-subset.ttf');
  if (existsSync(fsrc)) {
    mkdirSync(join(WX, 'fonts'), { recursive: true });
    writeFileSync(join(WX, 'fonts', 'title-subset.ttf'), readFileSync(fsrc));
    console.log('[font] 标题字体子集 -> wx/fonts/title-subset.ttf', fmt(statSync(join(WX, 'fonts', 'title-subset.ttf')).size));
  } else {
    console.warn('[warn] 缺 assets/fonts/title-subset.ttf（标题回退系统衬线；再生成命令见 wx/adapter.js 注释）');
  }
}

// ---- 4. 模式人物图 webp -> png（部分机型不支持 webp）----
const pyConv = spawnSync('python', [
  join(ROOT, 'scripts', 'wx_convert_webp.py'),
  join(AST, 'modes'), join(WX, 'assets', 'modes'),
], { encoding: 'utf8' });
if (pyConv.status !== 0) {
  console.error(pyConv.stdout, pyConv.stderr);
  throw new Error('webp 转换失败：需要 Pillow（pip install pillow）');
}
console.log('[modes]', (pyConv.stdout || '').trim().split('\n').pop());

// ---- 5. PNG 压缩（pngquant 优先，缺席则 Pillow 256 色量化兜底；背景 JPG 不动）----
if (!NOCOMPRESS) {
  let tool = null;
  try { execSync('pngquant --version', { stdio: 'ignore' }); tool = 'pngquant'; } catch (e) { /* 未装 */ }
  const targets = ['sets/ref/sprites', 'sets/ref/portraits', 'sprites', 'modes']
    .map(d => join(WX, 'assets', d)).filter(d => existsSync(d));
  if (tool === 'pngquant') {
    for (const d of targets) {
      for (const name of readdirSync(d)) {
        if (!name.toLowerCase().endsWith('.png')) continue;
        try {
          execSync(`pngquant --force --quality=45-85 --speed 2 --ext .png "${join(d, name)}"`, { stdio: 'ignore' });
        } catch (e) { /* 该图压不动就保留原样 */ }
      }
    }
    console.log('[compress] pngquant 完成');
  } else {
    const pyQ = spawnSync('python', [join(ROOT, 'scripts', 'wx_quantize.py'), ...targets], { encoding: 'utf8' });
    console.log('[compress]', (pyQ.stdout || pyQ.stderr || '').trim());
  }
} else {
  console.log('[compress] 跳过（--no-compress）');
}

// ---- 6. 体积报告（主包上限 4MB）----
let total = statSync(gameJs).size;
const byDir = {};
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else {
      total += st.size;
      const rel = relative(join(WX, 'assets'), p).split(sep)[0];
      byDir[rel] = (byDir[rel] || 0) + st.size;
    }
  }
}
walk(join(WX, 'assets'));
console.log('---- 体积明细 ----');
for (const [k, v] of Object.entries(byDir).sort((a, b) => b[1] - a[1])) console.log('  ', k.padEnd(22), fmt(v));
console.log('[total] wx/ 主包合计', fmt(total), total <= 4 * MB ? '✓ 4MB 内' : '✗ 超 4MB，需分包或再压（见计划第二步）');
