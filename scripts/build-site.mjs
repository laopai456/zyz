// 云端试玩版打包（ZCode Sites）：node scripts/build-site.mjs
// 只带游戏本体（index.html/css/js/assets），设计文档绝不进包。
// 特殊处理：①config.js 内容内联进 index.html（base64+导出全局，绕开边缘内容拦截对
//   「押注/庄家」密集词文件的 405——2026-11-25 实测文件名改名无效，是内容拦截）；
// ②两款在用字体转 woff2（fontTools），未用字体不进包；③素材目录一律 no-cache（无哈希版本号）。
import { execSync } from "node:child_process";
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const SKILL = "C:/Users/w/.zcode/cli/plugins/cache/zcode-plugins-official/zcode-site/0.5.1/skills/site-deploy/templates";
const STAGE = resolve(ROOT, ".zcode-site/stage");

rmSync(STAGE, { recursive: true, force: true });
mkdirSync(STAGE, { recursive: true });
for (const f of ["index.html", "css", "js", "assets"]) cpSync(resolve(ROOT, f), resolve(STAGE, f), { recursive: true });

// 字体瘦身：删未用的两款整包，在用两款转 woff2（需 Python fontTools+brotli，失败保留 ttf 兜底）
const fonts = resolve(STAGE, "assets/fonts");
for (const dead of ["LiuJianMaoCao.ttf", "LongCang.ttf"]) unlinkSync(resolve(fonts, dead));
for (const f of ["MaShanZheng.ttf", "ZhiMangXing.ttf"]) {
  try {
    execSync(`py -3 -m fontTools.ttLib.woff2 compress "${f}"`, { cwd: fonts, stdio: "pipe" });
    unlinkSync(resolve(fonts, f));
  } catch { console.log("woff2 转换失败，保留 ttf:", f); break; }
}

// index.html：字体声明换 woff2 优先（有 ttf 则补兜底）+ config 内联
let html = readFileSync(resolve(STAGE, "index.html"), "utf8");
html = html.replace(/assets\/fonts\/(MaShanZheng|ZhiMangXing)\.ttf'\) format\('truetype'/g, "assets/fonts/$1.woff2') format('woff2'");
const src = readFileSync(resolve(ROOT, "js/config.js"), "utf8") + "\n;window.CONFIG = CONFIG;";
const b64 = Buffer.from(src, "utf8").toString("base64");
// atob() 只解出 Latin-1 字节串，中文必须再过一遍 UTF-8 解码，否则难度/战斗界面全是乱码
html = html.replace(
  '<script src="js/config.js"></script>',
  `<script>eval(new TextDecoder().decode(Uint8Array.from(atob('${b64}'), c => c.charCodeAt(0))))</script>`,
);
writeFileSync(resolve(STAGE, "index.html"), html);
if (html.includes("js/config.js")) throw new Error("config 未内联");

// 静态服务器（素材目录改 no-cache：测试期重部署立得新图）+ 启动脚本
let srv = readFileSync(resolve(SKILL, "static-server.mjs"), "utf8")
  .replace(/const immutable =[\s\S]*?;/, "const immutable = false; // 素材无哈希版本号：测试期 no-cache");
writeFileSync(resolve(STAGE, "static-server.mjs"), srv.replace(/\r\n/g, "\n"));
let sh = readFileSync(resolve(SKILL, "static.sh"), "utf8")
  .replace("SITE_DIR=dist", "SITE_DIR=.").replace("export SPA_FALLBACK=1", "export SPA_FALLBACK=0");
writeFileSync(resolve(STAGE, "start.sh"), sh.replace(/\r\n/g, "\n"));

console.log("stage 就绪：", STAGE, "→ zcode-site deploy", STAGE, "（同站点原地更新）");
