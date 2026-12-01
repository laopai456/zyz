// 本地预览静态服务器：node serve.js 后浏览器打开 http://127.0.0.1:8123
// 附带 /ai-out/ 出图目录直览（每次 AI 出图自动出现在列表里，点开即原图）
// 2026-11-25 起同时监听局域网：手机同 Wi-Fi 可开 http://<本机IP>:8123 直玩；扫码页 /qr
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const lanIPs = () => {
  const out = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const ni of list || [])
      if (ni.family === 'IPv4' && !ni.internal) out.push(ni.address);
  return out;
};

const PUBLIC_URL = 'https://fx-moshilu-08rc.zai.site';   // 云端公网版（ZCode Sites 部署，2026-11-25）：任何能上网的手机都能开

const ROOT = __dirname;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.md': 'text/plain',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.ttf': 'font/ttf', '.woff': 'font/woff', '.webm': 'video/webm',
};

http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT)) { res.writeHead(404); res.end('not found'); return; }

  // /qr 扫码试玩页：本机浏览器打开它，手机扫码直玩（局域网地址由服务器现算；公网码优先读 public-url.txt 实时隧道）
  if (p === '/qr' || p === '/qr.html') {
    const tunFile = path.join(ROOT, 'public-url.txt');
    const tun = fs.existsSync(tunFile) ? fs.readFileSync(tunFile, 'utf8').trim() : '';
    const pub = tun || PUBLIC_URL;
    const pubLabel = tun ? '公网版 · 实时隧道（本机最新版）' : '公网版 · 云端（旧包）';
    const urls = lanIPs()
      .sort((a, b) => (b.endsWith('.1') ? -1 : 1) - (a.endsWith('.1') ? -1 : 1))   // 网关尾号.1 的多是虚拟网卡（VMware/WSL），排后面
      .map(ip => `http://${ip}:8123`);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>扫码试玩 · FX默示录</title>
<style>
body{background:#14161f;color:#dde;font-family:Microsoft YaHei;margin:0;padding:32px;text-align:center}
h2{color:#ffd166;margin:0 0 8px}
.tip{font-size:13px;color:#9aa3c4;margin-bottom:24px;line-height:1.8}
.card{display:inline-block;background:#1c2030;border:2px solid #3a4166;border-radius:12px;padding:18px 26px;margin:10px}
.qr{background:#fff;padding:10px;border-radius:8px;display:inline-block}
.u{font-size:13px;color:#7fd4e8;margin-top:10px;word-break:break-all}
.hint{font-size:12px;color:#8a94c4;margin-top:26px}
</style>
<h2>FX默示录 · 扫码试玩</h2>
<div class="tip">公网码任何手机都能扫（不限 Wi-Fi）；局域网码需要手机和电脑同一网络。每人手机各自有独立存档，互不影响。<br>测完把反馈（卡在哪/看不懂啥）发我就行。</div>
<div class="card"><div class="qr" id="qrpub"></div><div class="u">${pubLabel} · ${pub}</div></div>
${urls.length ? urls.map(u => `<div class="card"><div class="qr" id="qr${urls.indexOf(u)}"></div><div class="u">局域网 · ${u}</div></div>`).join('') : '<div class="tip">没找到局域网 IP——确认电脑已联网（Wi-Fi 或网线）。</div>'}
<div class="hint">二维码离线生成（vendor/qrcode.min.js，MIT），不出本机网段，不上公网。</div>
<script src="/vendor/qrcode.min.js"></script>
<script>
const pub = qrcode(0, 'M'); pub.addData(${JSON.stringify(pub)}); pub.make();
document.getElementById('qrpub').innerHTML = pub.createSvgTag({ cellSize: 4, margin: 4 });
${JSON.stringify(urls)}.forEach((u, i) => {
  const qr = qrcode(0, 'M'); qr.addData(u); qr.make();
  document.getElementById('qr' + i).innerHTML = qr.createSvgTag({ cellSize: 4, margin: 4 });
});
</script>`);
    return;
  }

  // /ai-out/ 出图目录直览：缩略图墙 + 单张删除（验收工作台）
  if (p === '/ai-out/' || p === '/ai-out') {
    const dir = path.join(ROOT, 'ai-out');
    const list = fs.existsSync(dir)
      ? fs.readdirSync(dir).filter(f => /\.(png|jpg|jpeg|gif)$/i.test(f))
          .map(f => ({ f, m: fs.statSync(path.join(dir, f)).mtimeMs }))
          .sort((a, b) => b.m - a.m)
      : [];
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!DOCTYPE html><meta charset="utf-8"><title>AI 出图工作台</title>
<style>
body{background:#14161f;color:#dde;font-family:Microsoft YaHei;margin:0;padding:24px}
h2{color:#ffd166;margin:0 0 6px}
.tip{font-size:12px;color:#8a94c4;margin-bottom:18px;line-height:1.8}
.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px}
.c{background:#1c2030;border:2px solid #3a4166;border-radius:10px;padding:10px}
.c img{width:100%;height:170px;object-fit:contain;display:block;cursor:zoom-in;
  background:repeating-conic-gradient(#2a2f45 0 25%,#22263a 0 50%) 0 0/20px 20px;border-radius:6px}
.n{font-size:12px;color:#7fd4e8;margin:8px 0 6px;word-break:break-all}
.row{display:flex;gap:8px}
.row a,.row button{flex:1;font-size:12px;padding:5px 0;border-radius:6px;cursor:pointer;text-align:center;text-decoration:none}
.row a{background:#242a40;color:#9aa3c4;border:1px solid #3a4166}
.row button{background:#3a2430;color:#ff8b9e;border:1px solid #6b3a4a;font-family:inherit}
.row button.arm{background:#8b2f3f;color:#fff;border-color:#c04a5e}
.bar{display:flex;align-items:center;gap:16px;background:#1c2030;border:1px solid #3a4166;
  border-radius:8px;padding:10px 14px;margin-bottom:16px;font-size:13px}
.bar label{display:flex;align-items:center;gap:6px;cursor:pointer;color:#9aa3c4}
.bar button{background:#3a2430;color:#ff8b9e;border:1px solid #6b3a4a;border-radius:6px;
  padding:6px 18px;font-size:13px;cursor:pointer;font-family:inherit}
.bar button:disabled{opacity:.4;cursor:default}
.bar button.arm{background:#8b2f3f;color:#fff;border-color:#c04a5e}
.c{position:relative}
.pick{position:absolute;top:16px;left:16px;width:22px;height:22px;cursor:pointer;z-index:2;accent-color:#c04a5e}
.empty{color:#8a94c4}
</style>
<h2>AI 出图工作台（ai-out/）</h2>
<div class="tip">新图在最上面 · 点缩略图看原图 · 勾选后「删除所选」批量删 · 「扔」连点两次删单张 · <b>_t = 已抠透明底</b>（棋盘格是透明区）</div>
<div class="bar">
  <label><input type="checkbox" id="all" onchange="toggleAll(this)"> 全选</label>
  <button id="batch" onclick="delBatch(this)" disabled>删除所选（0）</button>
</div>
<div class="g">
${list.map(({ f }) => `<div class="c" data-f="${f}">
<input type="checkbox" class="pick" onchange="count()">
<a href="/ai-out/${encodeURIComponent(f)}" target="_blank"><img src="/ai-out/${encodeURIComponent(f)}" loading="lazy" alt=""></a>
<div class="n">${f}</div>
<div class="row"><a href="/ai-out/${encodeURIComponent(f)}" target="_blank">原图</a>
<button onclick="del(this,'${f}')">扔</button></div>
</div>`).join('')}
</div>
${list.length ? '' : '<div class="empty">暂无出图</div>'}
<script>
function del(btn, f){
  if(!btn.classList.contains('arm')){
    btn.classList.add('arm'); btn.textContent='确认扔?';
    setTimeout(()=>{ btn.classList.remove('arm'); btn.textContent='扔'; }, 2500);
    return;
  }
  fetch('/ai-out/'+encodeURIComponent(f),{method:'DELETE'})
    .then(r=>{ if(r.ok) btn.closest('.c').remove(); });
}
const $ = id => document.getElementById(id);
const picked = () => [...document.querySelectorAll('.pick:checked')];
function count(){
  const n = picked().length, b = $('batch');
  b.disabled = !n;
  b.textContent = '删除所选（' + n + '）';
  $('all').checked = n > 0 && n === document.querySelectorAll('.pick').length;
}
function toggleAll(cb){
  document.querySelectorAll('.pick').forEach(c => c.checked = cb.checked);
  count();
}
function delBatch(btn){
  const boxes = picked();
  if(!boxes.length) return;
  if(!btn.classList.contains('arm')){
    btn.classList.add('arm'); btn.textContent = '确认删除 ' + boxes.length + ' 张？';
    setTimeout(()=>{ btn.classList.remove('arm'); count(); }, 3000);
    return;
  }
  btn.disabled = true;
  (async () => {
    for(const box of boxes){
      const f = box.closest('.c').dataset.f;
      const r = await fetch('/ai-out/' + encodeURIComponent(f), { method: 'DELETE' });
      if(r.ok) box.closest('.c').remove();
    }
    btn.classList.remove('arm');
    count();
  })();
}
</script>`);
    return;
  }

  // DELETE /ai-out/<file>：删除单张出图（仅限 ai-out 目录内的图片文件）
  if (req.method === 'DELETE' && p.startsWith('/ai-out/')) {
    const dir = path.join(ROOT, 'ai-out');
    const name = path.basename(p.slice('/ai-out/'.length));
    const victim = path.join(dir, name);
    if (!/\.(png|jpg|jpeg|gif)$/i.test(name) || !fs.existsSync(victim)) {
      res.writeHead(404); res.end('not found'); return;
    }
    fs.unlinkSync(victim);
    res.writeHead(200); res.end('deleted'); return;
  }

  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); res.end('not found'); return;
  }
  const ext = path.extname(file);
  const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
  if (ext === '.html' || ext === '.js') headers['Cache-Control'] = 'no-cache';   // 调试期：代码永不缓存（改完刷新即新）
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
}).listen(8123, '0.0.0.0', () => {
  console.log('本机:   http://127.0.0.1:8123');
  const ips = lanIPs().sort((a, b) => (b.endsWith('.1') ? -1 : 1) - (a.endsWith('.1') ? -1 : 1));
  ips.forEach(ip => console.log('局域网: http://' + ip + ':8123   （手机连同一 Wi-Fi 可直玩；尾号.1的多是虚拟网卡）'));
  console.log('扫码页: http://127.0.0.1:8123/qr   （本机打开 → 手机扫码，优先扫第一个）');
  if (!ips.length) console.log('（没检测到局域网 IP：确认已联网；只在本机玩不受影响）');
});
