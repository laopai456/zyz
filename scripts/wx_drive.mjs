// 微信开发者工具自动化驱动：连接 automation 端口 → 截图 + 读取运行状态
// 用法：node scripts/wx_drive.mjs [ws端口默认9420] [截图输出路径]
import automator from 'miniprogram-automator';

const ws = 'ws://127.0.0.1:' + (process.argv[2] || '9420');
const out = process.argv[3] || 'D:/projects/zyz/out/wx_shot.png';

let mini = null;
for (let i = 0; i < 45 && !mini; i++) {
  try {
    mini = await automator.connect({ wsEndpoint: ws });
  } catch (e) {
    await new Promise(r => setTimeout(r, 2000));
  }
}
if (!mini) {
  console.error('✗ 连接 automation 端口失败（cli auto 起来了吗）');
  process.exit(1);
}
console.log('[ok] 已连接', ws);

await new Promise(r => setTimeout(r, 3000));   // 等编译+首帧稳定
await mini.screenshot({ path: out });
console.log('[ok] 截图 ->', out);

const info = await mini.evaluate(() => {
  const c = document.getElementById('game');
  const r = c && c.getBoundingClientRect ? c.getBoundingClientRect() : null;
  let sys = null;
  try {
    const s = wx.getSystemInfoSync();
    sys = { vw: s.windowWidth, vh: s.windowHeight, pr: s.pixelRatio };
  } catch (e) { /* ignore */ }
  return {
    screen: sys,
    shim: { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio },
    rect: r ? { left: r.left, top: r.top, w: r.width, h: r.height } : null,
    loopErr: window.__lastErr ? String(window.__lastErr && (window.__lastErr.message || window.__lastErr)) : '',
  };
});
console.log(JSON.stringify(info));
await mini.disconnect();
