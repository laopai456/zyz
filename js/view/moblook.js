// ============================================================
// 妖物外观层（占位方案）：按关换色 + 微增肥 + 阶段光效
// ——正式素材（每关变体立绘/变形精灵）出库后整文件替换：
//    MobLook.sprite(base, stage) 改成查表返回对应阶段贴图即可，room.js 不用动
// ============================================================
const MobLook = {
  // 关2~10 阶段色（关1=原始形象不染色）：青绿→青→蓝→紫→金→橙→赤→猩红→绯红，压迫感逐关递进
  TINT: [null, '#2fbf6b', '#22b09e', '#3d7bfb', '#9a55ea', '#e8a33d', '#ff7a3d', '#f4522f', '#d9283c', '#ff2f5e'],
  tint(stage) { return this.TINT[Math.max(0, stage - 1)] || null; },

  // 变形占位：每关体型 +2%，封顶 1.18（高关妖物肉眼可见大一圈）
  grow(stage) { return Math.min(1.18, 1 + 0.02 * (stage - 1)); },

  _seq: 0, _cache: {},

  // 原始精灵按关染色（source-atop 只染精灵像素，不吃背景）；缓存避免每帧建画布
  sprite(base, stage) {
    if (!base || stage <= 1) return base;
    if (!base._mlKey) base._mlKey = 'k' + (++this._seq);
    const key = base._mlKey + '|' + stage;
    let cv = this._cache[key];
    if (cv) return cv;
    const rw = base._white ? base._white.width : base.width,   // 真实位图尺寸：width/height 被逻辑值覆盖过（_normalize 尾巴），_white 是覆盖前烘的所以是真的
          rh = base._white ? base._white.height : base.height;
    cv = document.createElement('canvas');
    cv.width = rw; cv.height = rh;
    const c = cv.getContext('2d');
    c.drawImage(base, 0, 0, rw, rh);               // 2026-12-03 修：原先拿逻辑值 24×24 当画布尺寸=染色时先压瘪8倍，关2起每只妖糊一档（用户抓到「妖怪像素变模糊」）
    c.globalCompositeOperation = 'source-atop';
    c.globalAlpha = 0.34;
    c.fillStyle = this.tint(stage);
    c.fillRect(0, 0, rw, rh);
    cv._white = base._white;                       // 受击闪白沿用原剪影
    Object.defineProperty(cv, 'width', { value: base.width });   // 逻辑尺寸覆盖回去，drawSprite 缩放数学不变
    Object.defineProperty(cv, 'height', { value: base.height });
    this._cache[key] = cv;
    return cv;
  },

  _rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  },

  // 特效占位：关4起脚下阶段色光圈；关8起两只环绕妖火
  aura(ctx, x, y, scale, stage) {
    if (stage < 4) return;
    const col = this.tint(stage);
    const r = 15 * scale + Math.sin(performance.now() / 200) * 2;
    const g = ctx.createRadialGradient(x, y - 3, 2, x, y - 3, r);
    g.addColorStop(0, this._rgba(col, 0.22));
    g.addColorStop(1, this._rgba(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y - 3, r, 0, Math.PI * 2); ctx.fill();
    if (stage >= 8) {
      const t = performance.now() / 300;
      ctx.fillStyle = this._rgba(col, 0.8);
      for (let i = 0; i < 2; i++) {
        const a = t + i * Math.PI;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 13 * scale, y - 9 + Math.sin(a) * 4, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },

  // 变种标识（用户定 2026-11-27）：异色皮怪脚下淡黑雾环+头顶灰字，第1关就有——
  // 只标品种不带状态语义（红雾/光圈/橙圈继续专属于词缀/精英/狂暴，两套语言不打架）；皮 id 以 _d 结尾即变种
  variantRing(ctx, x, y, scale) {
    const r = 13 * scale + Math.sin(performance.now() / 260) * 1.5;
    const g = ctx.createRadialGradient(x, y - 2, 1, x, y - 2, r);
    g.addColorStop(0, 'rgba(10,12,22,0.30)');
    g.addColorStop(1, 'rgba(10,12,22,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y - 2, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,12,22,0.30)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(x, y - 2, r * 0.7, r * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
  },
};
