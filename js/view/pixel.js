// ============================================================
// 矢量立绘系统：角色/妖物全部改为 Canvas 矢量绘制，
// 启动时以 8 倍超采样烘焙成离屏画布（无外部素材依赖）。
// 对外 API 与旧像素系统完全一致：
//   Pixel.sprites.{taoist,mob_*,elite,tree,rock}
//   Pixel.portraits.{taoist}
//   Pixel.drawSprite(ctx, spr, x, y, scale, flash, squash)
// 风格：不休战队式的 Q 版质感——渐变上色 + 深色描边 + 高光 + 大眼睛
// ============================================================
const Pixel = {
  sprites: {},
  portraits: {},

  // 精灵壳（2026-12-07 真机「素材占满屏」根修）：不再对原生离屏画布 defineProperty 伪装逻辑尺寸——
  // 工具的画布是 JS 对象伪装百灵百验，真机是原生绑定伪装不上/原生 drawImage 不认假属性，
  // 精灵就按真实位图（8 倍超采样）画出来=占满整屏。改包纯 JS 壳：逻辑尺寸写在壳上（缩放数学用），
  // 真位图挂 _bm（drawImage 用），_white=受击闪白剪影。任何平台行为一致。
  wrapSprite(bm, white, lw, lh) {
    return { width: lw, height: lh, _bm: bm, _white: white || null };
  },

  // 超采样烘焙：painter 在 logicalW×logicalH 逻辑坐标里作画，
  // 实际位图放大 RES 倍保证任意缩放平滑；壳上暴露逻辑尺寸保持旧调用兼容
  bakeArt(logicalW, logicalH, painter) {
    const RES = 8;
    const cv = document.createElement('canvas');
    cv.width = logicalW * RES; cv.height = logicalH * RES;
    const c = cv.getContext('2d');
    c.scale(RES, RES);
    c.lineJoin = 'round'; c.lineCap = 'round';
    painter(c, logicalW, logicalH);
    // 受击闪白用的剪影（先烘焙再覆盖 width/height，保证拿到真实位图尺寸）
    const wt = document.createElement('canvas');
    wt.width = cv.width; wt.height = cv.height;
    const wc = wt.getContext('2d');
    wc.drawImage(cv, 0, 0);
    wc.globalCompositeOperation = 'source-in';
    wc.fillStyle = '#fff'; wc.fillRect(0, 0, wt.width, wt.height);
    return Pixel.wrapSprite(cv, wt, logicalW, logicalH);
  },

  // 以 (x,y) 为脚底中心绘制；flash>0 叠加白色剪影受击闪烁；
  // squash 纵向压扁时横向微膨胀（等体积呼吸感）；flip 水平翻转朝向
  drawSprite(ctx, spr, x, y, scale = 1, flash = 0, squash = 1, flip = false) {
    const bm = spr._bm || spr;                      // 精灵壳→真位图（原生画布不吃属性伪装，2026-12-07）
    const w = spr.width * scale * (1 + (1 - squash) * 0.6);
    const h = spr.height * scale * squash;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';            // 2026-12-03 补：默认 low 采样在大倍率缩放上又糊又躁（妖怪位图每帧重采样到屏上几十px）
    if (flip) { ctx.translate(x, y); ctx.scale(-1, 1); ctx.translate(-x, -y); }
    ctx.drawImage(bm, x - w / 2, y - h, w, h);
    if (flash > 0) {
      ctx.globalAlpha = Math.min(1, flash);
      ctx.drawImage(spr._white, x - w / 2, y - h, w, h);
    }
    ctx.restore();
  },

  // 状态染色（2026-12-08 用户拍「完全看不出怪物变色」加重）：按精灵自身形状烘一张色剪影（按色缓存），
  // 叠画在妖物身上=整个身子变色，一眼读出火/冰/毒/雷
  drawTint(ctx, spr, color, x, y, scale = 1, flip = false) {
    const t = spr._tints || (spr._tints = {});
    let cv = t[color];
    if (!cv) {
      const bm = spr._bm || spr;
      cv = document.createElement('canvas');
      cv.width = Math.max(1, bm.width); cv.height = Math.max(1, bm.height);
      const c = cv.getContext('2d');
      c.drawImage(bm, 0, 0);                        // 借位图自身的 alpha 形状
      c.globalCompositeOperation = 'source-in';     // 只留形状，整体灌色
      c.fillStyle = color;
      c.fillRect(0, 0, cv.width, cv.height);
      t[color] = cv;
    }
    const w = spr.width * scale, h = spr.height * scale;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (flip) { ctx.translate(x, y); ctx.scale(-1, 1); ctx.translate(-x, -y); }
    ctx.drawImage(cv, x - w / 2, y - h, w, h);
    ctx.restore();
  },

  init() {
    const OUT = '#2b2740';                       // 角色通用描边色

    // ================= 通用绘制小工具 =================
    function rr(c, x, y, w, h, r) {              // 圆角矩形 path
      r = Math.min(r, w / 2, h / 2);
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    }
    function lg(c, x1, y1, x2, y2, stops) {      // 线性渐变
      const g = c.createLinearGradient(x1, y1, x2, y2);
      for (const [p, col] of stops) g.addColorStop(p, col);
      return g;
    }
    function rg(c, x, y, r0, r1, stops) {        // 径向渐变
      const g = c.createRadialGradient(x, y, r0, x, y, r1);
      for (const [p, col] of stops) g.addColorStop(p, col);
      return g;
    }
    function shape(c, pathFn, fill, stroke, lw = 1.1) {
      c.beginPath(); pathFn();
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
    }
    function capsule(c, x1, y1, x2, y2, w, color, outline) {
      if (outline) {
        c.strokeStyle = outline; c.lineWidth = w + 1.8;
        c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
      }
      c.strokeStyle = color; c.lineWidth = w;
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    }
    // 大眼睛：眼白 + 虹膜 + 瞳孔 + 双高光（裁在眼白内）
    function eye(c, x, y, w, h, iris, o = {}) {
      c.beginPath();
      c.ellipse(x, y, w / 2, h / 2, o.tilt || 0, 0, Math.PI * 2);
      c.fillStyle = '#fff'; c.fill();
      c.strokeStyle = '#3a3248'; c.lineWidth = 0.6; c.stroke();
      c.save(); c.clip();
      const iy = y + h * 0.1;
      c.beginPath(); c.ellipse(x, iy, w * 0.36, h * 0.44, 0, 0, Math.PI * 2);
      c.fillStyle = iris; c.fill();
      c.beginPath(); c.ellipse(x, iy + h * 0.04, w * 0.17, h * 0.24, 0, 0, Math.PI * 2);
      c.fillStyle = '#23243c'; c.fill();
      c.beginPath(); c.ellipse(x - w * 0.13, y - h * 0.1, w * 0.14, h * 0.17, 0, 0, Math.PI * 2);
      c.fillStyle = '#fff'; c.fill();
      c.beginPath(); c.ellipse(x + w * 0.12, iy + h * 0.22, w * 0.08, h * 0.1, 0, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,255,255,0.85)'; c.fill();
      c.restore();
    }
    // 萌系大眼（克鲁赛德比例）：虹膜占满眼眶、上深下亮、双高光、粗上眼线
    function bigEye(c, x, y, w, h, cTop, cBot) {
      const rx = w / 2, ry = h / 2;
      c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      c.fillStyle = '#fff'; c.fill();
      c.strokeStyle = '#3a3248'; c.lineWidth = w > 8 ? 1.5 : 1.1; c.stroke();
      c.save(); c.clip();
      const ig = c.createLinearGradient(0, y - ry, 0, y + ry);
      ig.addColorStop(0, cTop); ig.addColorStop(1, cBot);
      c.beginPath(); c.ellipse(x, y + ry * 0.06, rx * 0.8, ry * 0.88, 0, 0, Math.PI * 2);
      c.fillStyle = ig; c.fill();
      c.beginPath(); c.ellipse(x, y + ry * 0.16, rx * 0.42, ry * 0.52, 0, 0, Math.PI * 2);
      c.fillStyle = '#20223a'; c.fill();
      c.beginPath(); c.ellipse(x - rx * 0.32, y - ry * 0.28, rx * 0.36, ry * 0.3, 0, 0, Math.PI * 2);
      c.fillStyle = '#fff'; c.fill();
      c.beginPath(); c.ellipse(x + rx * 0.3, y + ry * 0.44, rx * 0.22, ry * 0.18, 0, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.fill();
      c.restore();
      c.strokeStyle = '#3a3248'; c.lineWidth = w > 8 ? 2 : 1.4;   // 粗上眼线
      c.beginPath(); c.ellipse(x, y + ry * 0.06, rx, ry, 0, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
    }
    function blush(c, x, y, w, h, a = 0.35) {
      c.save(); c.globalAlpha = a;
      c.beginPath(); c.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
      c.fillStyle = '#ff8f9e'; c.fill(); c.restore();
    }
    function sparkle(c, x, y, r, color = '#fff', a = 0.85) {
      c.save(); c.globalAlpha = a; c.strokeStyle = color; c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x - r, y); c.lineTo(x + r, y);
      c.moveTo(x, y - r); c.lineTo(x, y + r);
      c.stroke(); c.restore();
    }

    // ================= 三职业共用身体 / 头部 =================
    // 袍身（肩→散摆）+ 腰带 + 靴；所有职业都是长袍遮腿，只露靴
    function heroBody(c, o) {
      const robe = () => {
        c.beginPath();
        c.moveTo(17.0, 25.2);
        c.bezierCurveTo(15.6, 31, 14.4, 36, 14.2, 41.4);
        c.lineTo(33.8, 41.4);
        c.bezierCurveTo(33.6, 36, 32.4, 31, 31.0, 25.2);
        c.bezierCurveTo(28.5, 23.6, 19.5, 23.6, 17.0, 25.2);
        c.closePath();
      };
      shape(c, robe, lg(c, 0, 24, 0, 42, [[0, o.robe[0]], [1, o.robe[1]]]), o.outline);
      c.save(); robe(); c.clip();                          // 下摆压暗
      c.fillStyle = 'rgba(0,0,0,0.10)'; c.fillRect(10, 37.6, 28, 5);
      c.restore();
      if (o.sash) {
        shape(c, () => rr(c, 13.4, 33.0, 21.2, 3.9, 1.9),
          lg(c, 0, 33, 0, 37, [[0, o.sash[0]], [1, o.sash[1]]]), o.outline, 0.9);
      }
      for (const bx of [17.4, 25.6]) {                     // 靴
        shape(c, () => rr(c, bx, 42.6, 5, 4.2, 1.6), o.boots, o.outline, 1);
      }
    }
    // 头 + 五官；hair 为类专属发型回调（画在头之后、五官之前）
    function heroHead(c, o) {
      shape(c, () => { c.ellipse(24, 14.2, 9.8, 9.9, 0, 0, Math.PI * 2); },
        rg(c, 21, 10, 2, 12, [[0, '#ffe3c1'], [1, '#efb27e']]), o.outline);
      o.hair(c, o.outline);
      if (o.eyes === 'open') {
        eye(c, 19.6, 19.3, 4.7, 5.3, o.iris);
        eye(c, 28.4, 19.3, 4.7, 5.3, o.iris);
      } else if (o.eyes === 'happy') {                     // 眯眯笑 ∩
        c.strokeStyle = '#3a3248'; c.lineWidth = 1.2;
        for (const ex of [19.6, 28.4]) {
          c.beginPath(); c.moveTo(ex - 2.1, 19.9);
          c.quadraticCurveTo(ex, 17.7, ex + 2.1, 19.9); c.stroke();
        }
      } else if (o.eyes === 'slim') {                      // 丹凤眼
        eye(c, 19.4, 19.5, 4.6, 4.1, o.iris, { tilt: 0.14 });
        eye(c, 28.6, 19.5, 4.6, 4.1, o.iris, { tilt: -0.14 });
        c.strokeStyle = '#4a3f5a'; c.lineWidth = 0.9;
        c.beginPath(); c.moveTo(17.2, 18.0); c.quadraticCurveTo(19.4, 16.8, 21.6, 18.0); c.stroke();
        c.beginPath(); c.moveTo(26.4, 18.0); c.quadraticCurveTo(28.6, 16.8, 30.8, 18.0); c.stroke();
      }
      blush(c, 16.6, 21.5, 3.2, 2, 0.32);
      blush(c, 31.4, 21.5, 3.2, 2, 0.32);
      if (o.mouth === 'smile') {
        c.strokeStyle = '#8a4a3a'; c.lineWidth = 1.1;
        c.beginPath(); c.moveTo(22.6, 22.2);
        c.quadraticCurveTo(24, 23.5, 25.4, 22.2); c.stroke();
      } else if (o.mouth === 'open') {                     // 开口笑
        shape(c, () => {
          c.moveTo(22.3, 22.0);
          c.quadraticCurveTo(24, 24.6, 25.7, 22.0);
          c.closePath();
        }, '#7a4030', '#5c2e22', 0.8);
        c.save(); c.clip();
        c.fillStyle = '#ff9a8a'; c.beginPath(); c.ellipse(24, 24.1, 1.7, 0.9, 0, 0, Math.PI * 2); c.fill();
        c.restore();
      }
    }
    // 头顶轮廓冷光（左上方向）——提升"立绘感"的最后一步
    function rimLight(c, cx, cy, r, a0 = Math.PI * 1.05, a1 = Math.PI * 1.75, color = 'rgba(255,255,255,0.4)') {
      c.save(); c.strokeStyle = color; c.lineWidth = 1.6;
      c.beginPath(); c.arc(cx, cy, r, a0, a1); c.stroke(); c.restore();
    }

    // ================= 道士 =================
    // 道士三模式换色皮（2026-12-01 用户拍：三难度=三人物，场上小豆丁跟着模式换装）
    //   base=主菜单默认(黑金官袍) normal=平民(灰蓝粗布旧布带木簪) whale=氪佬(金袍黑绦墨镜金链) lever=DU狗(灰黄破袍补丁倦眼草枝簪)
    const TAOIST_MODES = {
      base:   { robe: ['#46539e', '#262f5e'], sash: ['#f2cf6e', '#d9a12e'], sleeveR: '#3a4486', sleeveL: '#3d4a90',
                trim: 'rgba(232,178,58,0.9)', hairpin: '#e8b23a', pinBead: '#f2cf6e' },
      normal: { robe: ['#93a2c2', '#5a6a8e'], sash: ['#b8a888', '#8f7d5e'], sleeveR: '#8b9cbd', sleeveL: '#7f90b0',
                trim: null, hairpin: '#b08a5a', pinBead: '#c9a06a' },
      whale:  { robe: ['#f4cf6e', '#d9a12e'], sash: ['#3a3450', '#232032'], sleeveR: '#eec04a', sleeveL: '#e2ac36',
                trim: 'rgba(255,242,190,0.95)', hairpin: '#e8b23a', pinBead: '#fff0b0', glasses: true, chain: true },
      lever:  { robe: ['#b3aa86', '#7e7048'], sash: ['#6a5a40', '#524430'], sleeveR: '#a89f7c', sleeveL: '#9a8f6c',
                trim: null, hairpin: '#7a6a50', pinBead: null, patches: true, tired: true },
    };
    function paintTaoist(c, P = TAOIST_MODES.base) {
      heroBody(c, {
        robe: P.robe, sash: P.sash,
        boots: '#2e3450', outline: OUT,
      });
      if (P.patches) {                                     // DU狗：破袍补丁两块（压在袍身、袖下）
        for (const [qx, qy] of [[17.8, 28.4], [26.4, 37.2]])
          shape(c, () => rr(c, qx, qy, 4.2, 3.6, 0.8), '#5f5442', OUT, 0.6);
      }
      // 拂尘（左手）：柄 + 白丝穗
      capsule(c, 13.4, 34.6, 11.2, 25.4, 1.5, '#5a4030', OUT);
      c.save();
      c.strokeStyle = 'rgba(245,248,252,0.92)'; c.lineWidth = 0.9;
      for (const [dx, droop] of [[-2.2, 7.5], [-0.8, 8.6], [0.8, 8.2], [2.2, 7.0]]) {
        c.beginPath(); c.moveTo(11.2, 25.4);
        c.quadraticCurveTo(11.2 + dx, 30, 11.2 + dx * 1.6, 25.4 + droop + 4);
        c.stroke();
      }
      c.restore();
      shape(c, () => { c.ellipse(11.2, 24.9, 1.3, 1.1, 0, 0, Math.PI * 2); }, '#e8b23a', OUT, 0.8); // 穗环
      capsule(c, 30.4, 27.6, 33.2, 33.6, 3.4, P.sleeveR, OUT);             // 右臂袖
      shape(c, () => { c.ellipse(33.4, 34.6, 1.7, 1.6, 0, 0, Math.PI * 2); }, '#f2c59e', OUT, 0.9);
      capsule(c, 17.6, 27.6, 14.6, 33.6, 3.4, P.sleeveL, OUT);             // 左臂袖
      shape(c, () => { c.ellipse(14.0, 34.8, 1.8, 1.7, 0, 0, Math.PI * 2); }, '#f4cba2', OUT, 0.9);
      if (P.trim) {                                                        // 袍身金绦（平民/DU狗无）
        c.save(); c.strokeStyle = P.trim; c.lineWidth = 1;
        c.beginPath(); c.moveTo(19.4, 25.5); c.lineTo(19.4, 32.6);
        c.moveTo(28.6, 25.5); c.lineTo(28.6, 32.6); c.stroke(); c.restore();
      }

      heroHead(c, {
        outline: OUT, eyes: 'slim', iris: '#b07a2a',
        browColor: '#3a3450', mouth: null,
        hair(c2, OUTLINE) {
          shape(c2, () => {                                  // 道冠发盖：中分 + 美人尖
            c2.moveTo(15.0, 17.2);
            c2.bezierCurveTo(13.8, 8.2, 18.2, 3.6, 24, 3.6);
            c2.bezierCurveTo(29.8, 3.6, 34.2, 8.2, 33.0, 17.2);
            c2.lineTo(28.4, 12.6); c2.lineTo(24, 15.4); c2.lineTo(19.6, 12.6);
            c2.closePath();
          }, lg(c2, 0, 4, 0, 18, [[0, '#3a344e'], [1, '#232032']]), OUTLINE);
          shape(c2, () => { c2.ellipse(24, 3.6, 3.4, 3.1, 0, 0, Math.PI * 2); },   // 发髻
            lg(c2, 0, 0.6, 0, 6.8, [[0, '#4a4266'], [1, '#2a2440']]), OUTLINE, 1);
          capsule(c2, 19.8, 4.2, 28.4, 3.2, 1.3, P.hairpin, OUTLINE);              // 簪：氪佬金簪/平民木簪/DU狗草枝
          if (P.pinBead)
            shape(c2, () => { c2.ellipse(28.9, 3.1, 1, 1, 0, 0, Math.PI * 2); }, P.pinBead, OUTLINE, 0.7);
          // 八字须
          c2.strokeStyle = '#6b6478'; c2.lineWidth = 1.1;
          c2.beginPath(); c2.moveTo(22.5, 21.6); c2.quadraticCurveTo(21, 22.6, 20.4, 24.2); c2.stroke();
          c2.beginPath(); c2.moveTo(25.5, 21.6); c2.quadraticCurveTo(27, 22.6, 27.6, 24.2); c2.stroke();
          capsule(c2, 24, 23.2, 24, 26.6, 1.5, '#6b6478', OUTLINE);                // 山羊须
        },
      });
      if (P.chain) {                                       // 氪佬：颈下金链挂铜钱坠
        c.save(); c.strokeStyle = '#f2cf6e'; c.lineWidth = 1.3;
        c.beginPath(); c.moveTo(20.6, 24.8); c.quadraticCurveTo(24, 27.8, 27.4, 24.8); c.stroke(); c.restore();
        shape(c, () => { c.ellipse(24, 28.6, 1.6, 1.6, 0, 0, Math.PI * 2); }, '#f2cf6e', OUT, 0.8);
        c.save(); c.fillStyle = '#d9a12e';
        c.beginPath(); c.ellipse(24, 28.6, 0.55, 0.55, 0, 0, Math.PI * 2); c.fill(); c.restore();
      }
      if (P.glasses) {                                     // 氪佬：黑墨镜压住双眼（眼位 19.4/28.6, y19.5）
        shape(c, () => rr(c, 15.4, 17.2, 17.2, 4.4, 1.8), '#141220', OUT, 0.9);
        c.save(); c.fillStyle = 'rgba(255,255,255,0.28)';
        for (const lx of [19.8, 28.9]) { c.beginPath(); c.ellipse(lx, 19.3, 0.9, 0.7, 0, 0, Math.PI * 2); c.fill(); }
        c.restore();
      }
      if (P.tired) {                                       // DU狗：眼下倦圈
        c.save(); c.strokeStyle = 'rgba(58,44,72,0.6)'; c.lineWidth = 1.2;
        for (const ex of [19.4, 28.6]) { c.beginPath(); c.arc(ex, 22.2, 2.1, Math.PI * 0.12, Math.PI * 0.88); c.stroke(); }
        c.restore();
      }
      rimLight(c, 24, 14.2, 8.9);
    }

    // ================= 妖物四型（24×24） =================
    const MOB_OUT = {
      green: '#175430', red: '#6b1f16', purple: '#3c1e5c', gold: '#8a6a10',
    };
    function blobPath(c, cx = 12, top = 3.5, w = 8.5, bot = 22.5) {  // 圆润妖物身形
      c.beginPath();
      c.moveTo(cx - w, 13.5);
      c.bezierCurveTo(cx - w, top + 3, cx - w * 0.45, top, cx, top);
      c.bezierCurveTo(cx + w * 0.45, top, cx + w, top + 3, cx + w, 13.5);
      c.bezierCurveTo(cx + w, bot - 3, cx + w * 0.55, bot, cx, bot);
      c.bezierCurveTo(cx - w * 0.55, bot, cx - w, bot - 3, cx - w, 13.5);
      c.closePath();
    }
    const paintMob = {
      green(c) {                                           // 妖藤芽
        shape(c, () => blobPath(c), rg(c, 9, 8, 2, 14, [[0, '#8ce8a8'], [0.6, '#3bb26e'], [1, '#1f7a45']]), MOB_OUT.green);
        capsule(c, 12, 4.6, 12, 1.6, 1.2, '#1e8449', MOB_OUT.green);       // 顶茎
        for (const [lx, rot] of [[9.6, -0.55], [14.4, 0.55]])             // 双叶
          shape(c, () => { c.ellipse(lx, 2.2, 2.9, 1.5, rot, 0, Math.PI * 2); },
            lg(c, lx - 3, 1, lx + 3, 3.5, [[0, '#a4f296'], [1, '#4db56a']]), MOB_OUT.green, 0.8);
        eye(c, 9.6, 13.4, 4.2, 4.9, '#2b4a3e');
        eye(c, 14.4, 13.4, 4.2, 4.9, '#2b4a3e');
        blush(c, 7.2, 16.2, 2.6, 1.6); blush(c, 16.8, 16.2, 2.6, 1.6);
        c.strokeStyle = '#1d5c38'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(10.8, 16.8); c.quadraticCurveTo(12, 18, 13.2, 16.8); c.stroke();
        c.save(); blobPath(c); c.clip();                   // 底部压暗
        c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(2, 18.5, 20, 5); c.restore();
      },
      red(c) {                                             // 火魈
        for (const s of [-1, 1])                           // 双角
          shape(c, () => {
            c.moveTo(12 + s * 5.4, 6.6);
            c.quadraticCurveTo(12 + s * 8.6, 4.4, 12 + s * 9.2, 0.8);
            c.quadraticCurveTo(12 + s * 7.2, 2.6, 12 + s * 4.2, 4.6);
            c.closePath();
          }, lg(c, 12, 0, 12, 7, [[0, '#f6ecd2'], [1, '#d9c39a']]), '#8a6a4a', 0.8);
        shape(c, () => blobPath(c, 12, 3.2, 8.6, 21.8),
          rg(c, 9, 8, 2, 14, [[0, '#ff9a80'], [0.6, '#e05238'], [1, '#a83226']]), MOB_OUT.red);
        eye(c, 9.4, 12.6, 3.9, 4.4, '#8a2a1e');
        eye(c, 14.6, 12.6, 3.9, 4.4, '#8a2a1e');
        c.strokeStyle = '#5c1512'; c.lineWidth = 1.2;      // 怒眉
        c.beginPath(); c.moveTo(7.4, 9.6); c.lineTo(11.0, 11.0); c.stroke();
        c.beginPath(); c.moveTo(16.6, 9.6); c.lineTo(13.0, 11.0); c.stroke();
        shape(c, () => {                                   // 獠牙咧嘴
          c.moveTo(8.6, 16.2);
          c.quadraticCurveTo(12, 19.6, 15.4, 16.2);
          c.quadraticCurveTo(12, 17.6, 8.6, 16.2);
          c.closePath();
        }, '#5c1512', '#40100c', 0.7);
        c.fillStyle = '#fff';                              // 双獠牙
        c.beginPath(); c.moveTo(10.2, 16.6); c.lineTo(10.9, 18.4); c.lineTo(11.5, 16.8); c.closePath(); c.fill();
        c.beginPath(); c.moveTo(12.9, 16.8); c.lineTo(13.5, 18.4); c.lineTo(14.2, 16.6); c.closePath(); c.fill();
      },
      purple(c) {                                          // 影妖（尖帽幽影）
        shape(c, () => {                                   // 钟形罩袍 + 波浪下摆
          c.moveTo(12, 1.2);
          c.bezierCurveTo(6.5, 1.6, 3.4, 8, 3.0, 15.5);
          c.quadraticCurveTo(5.0, 17.8, 7.0, 15.8);
          c.quadraticCurveTo(9.0, 18.2, 11.0, 16.2);
          c.quadraticCurveTo(13.0, 18.4, 15.0, 16.2);
          c.quadraticCurveTo(17.0, 18.2, 19.0, 15.8);
          c.quadraticCurveTo(21.0, 17.8, 21.0, 15.5);
          c.bezierCurveTo(20.6, 8, 17.5, 1.6, 12, 1.2);
          c.closePath();
        }, lg(c, 0, 2, 0, 18, [[0, '#b57ed4'], [1, '#6d3a96']]), MOB_OUT.purple);
        shape(c, () => { c.ellipse(12, 10.2, 5.4, 4.4, 0, 0, Math.PI * 2); }, '#2a1740', null);  // 兜帽阴影
        c.save(); c.shadowColor = '#ffd166'; c.shadowBlur = 2.5;                 // 帽下妖瞳
        c.fillStyle = '#ffd166';
        c.beginPath(); c.ellipse(9.8, 10.2, 1.5, 1.0, -0.3, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(14.2, 10.2, 1.5, 1.0, 0.3, 0, Math.PI * 2); c.fill();
        c.restore();
        c.save(); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 0.9;
        c.beginPath(); c.arc(12, 11, 8.6, Math.PI * 1.15, Math.PI * 1.55); c.stroke(); c.restore();
      },
      gold(c) {                                            // 金魄
        shape(c, () => blobPath(c, 12, 4.4, 8.4, 22.4),
          rg(c, 9, 9, 2, 14, [[0, '#ffefA0'], [0.6, '#f2c23a'], [1, '#c08a12']]), MOB_OUT.gold);
        shape(c, () => {                                   // 三尖冠
          c.moveTo(7.6, 4.6); c.lineTo(8.4, 0.9); c.lineTo(10.2, 3.4);
          c.lineTo(12, 0.4); c.lineTo(13.8, 3.4); c.lineTo(15.6, 0.9);
          c.lineTo(16.4, 4.6); c.closePath();
        }, lg(c, 0, 0.4, 0, 4.8, [[0, '#ffe066'], [1, '#d9a12e']]), '#9a7410', 0.8);
        shape(c, () => { c.ellipse(12, 4.3, 0.9, 0.9, 0, 0, Math.PI * 2); }, '#e0483a', '#8a2018', 0.6); // 冠珠
        eye(c, 12, 13.0, 6.0, 6.4, '#b07a2a');             // 独目
        blush(c, 6.6, 16.0, 2.4, 1.5); blush(c, 17.4, 16.0, 2.4, 1.5);
        c.strokeStyle = '#8a6a10'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(10.8, 17.6); c.quadraticCurveTo(12, 18.7, 13.2, 17.6); c.stroke();
        sparkle(c, 4.4, 6.2, 1.6); sparkle(c, 19.8, 8.6, 1.3);
        c.save(); blobPath(c, 12, 4.4, 8.4, 22.4); c.clip();
        c.fillStyle = 'rgba(0,0,0,0.10)'; c.fillRect(2, 18.4, 20, 5); c.restore();
      },
      stone(c) {                                           // 石化妖（占位皮：灰岩身+裂纹，换素材流水线后续替换）
        shape(c, () => blobPath(c, 12, 4.6, 8.8, 22.2),
          rg(c, 9, 8, 2, 14, [[0, '#cfd6e2'], [0.6, '#98a2b5'], [1, '#5f6878']]), MOB_OUT.purple);
        c.strokeStyle = '#4a5162'; c.lineWidth = 1;        // 岩缝
        c.beginPath(); c.moveTo(8, 10); c.lineTo(11, 13); c.lineTo(9.5, 17); c.stroke();
        c.beginPath(); c.moveTo(15.5, 9); c.lineTo(13.5, 13.5); c.stroke();
        eye(c, 9.4, 12.8, 3.6, 4.2, '#3a4050');
        eye(c, 14.6, 12.8, 3.6, 4.2, '#3a4050');
        c.strokeStyle = '#3a4050'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(10.4, 17.4); c.lineTo(13.6, 17.4); c.stroke();
      },
      infect(c) {                                          // 感染妖（占位皮：毒胞身+脓点）
        shape(c, () => blobPath(c), rg(c, 9, 8, 2, 14, [[0, '#e59aff'], [0.6, '#b44ad0'], [1, '#6e2490']]), MOB_OUT.purple);
        for (const [px, py, pr] of [[8, 8, 1.6], [15.5, 6.5, 1.3], [16, 12, 1.5], [7, 15, 1.2]])
          shape(c, () => { c.arc(px, py, pr, 0, Math.PI * 2); }, '#e8b0f5', '#8a3aa8', 0.6);
        eye(c, 9.6, 12.6, 3.8, 4.4, '#4a1a60');
        eye(c, 14.4, 12.6, 3.8, 4.4, '#4a1a60');
        c.fillStyle = '#4a1a60';                           // 滴毒嘴
        c.beginPath(); c.moveTo(11, 17); c.quadraticCurveTo(12, 19.6, 13, 17); c.closePath(); c.fill();
      },
      hook(c) {                                            // 勾魂妖（占位皮：幽蓝身+白瞳+锁魂钩）
        shape(c, () => blobPath(c, 12, 2.8, 7.8, 21.6),
          rg(c, 9, 8, 2, 14, [[0, '#9fb4e8'], [0.6, '#4a5e96'], [1, '#232c4e']]), MOB_OUT.purple);
        eye(c, 9.4, 11.6, 3.4, 4.0, '#e8f0ff');
        eye(c, 14.6, 11.6, 3.4, 4.0, '#e8f0ff');
        c.strokeStyle = '#c8d8ff'; c.lineWidth = 1.4;      // 锁魂链钩
        c.beginPath(); c.moveTo(16.5, 14.5); c.quadraticCurveTo(20.5, 16, 19.5, 20); c.stroke();
        c.beginPath(); c.arc(19, 20.2, 1.4, 0.4, Math.PI * 1.35); c.stroke();
        c.strokeStyle = '#1a2240'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(10, 16.4); c.quadraticCurveTo(12, 18.2, 14, 16.4); c.stroke();
      },
      rot(c) {                                             // 腐烂妖（占位皮：矮胖毒沼身+鼓泡）
        shape(c, () => blobPath(c, 12, 6.5, 9.2, 22.8),
          rg(c, 9, 9, 2, 14, [[0, '#c2d070'], [0.6, '#8a9a3e'], [1, '#4e5c1e']]), MOB_OUT.gold);
        for (const [px, py] of [[8, 9], [14.5, 7.5], [16.5, 12]])
          shape(c, () => { c.arc(px, py, 1.3, 0, Math.PI * 2); }, 'rgba(210,230,140,0.85)', '#5c6e2a', 0.6);
        eye(c, 9.4, 13.4, 3.5, 4.0, '#2c3410');
        eye(c, 14.6, 13.4, 3.5, 4.0, '#2c3410');
        c.strokeStyle = '#2c3410'; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(9.5, 17.6); c.quadraticCurveTo(12, 19.4, 14.5, 17.6); c.stroke();
        c.save(); blobPath(c, 12, 6.5, 9.2, 22.8); c.clip();
        c.fillStyle = 'rgba(40,50,10,0.18)'; c.fillRect(2, 19, 20, 5); c.restore();
      },
      curse(c) {                                           // 诅咒妖（占位皮：紫黑身+独眼红瞳+符痕）
        shape(c, () => blobPath(c, 12, 3.6, 8.2, 22),
          rg(c, 9, 8, 2, 14, [[0, '#b48ae0'], [0.6, '#6e3aa8'], [1, '#341a58']]), MOB_OUT.purple);
        eye(c, 12, 11.5, 4.6, 4.6, '#d02840');             // 独眼
        c.fillStyle = '#1a0e2e';
        c.beginPath(); c.arc(12, 11.5, 1.6, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#d02840'; c.lineWidth = 1;        // 符痕
        c.beginPath(); c.moveTo(9.5, 17.5); c.lineTo(14.5, 17.5); c.moveTo(12, 16); c.lineTo(12, 19); c.stroke();
      },
    };

    // ================= 妖将 / 妖王（32×32） =================
    function paintElite(c) {
      const OUT2 = '#2a1440';
      for (const s of [-1, 1])                             // 巨角（先画，被身体压住根部）
        shape(c, () => {
          c.moveTo(16 + s * 4.4, 9.0);
          c.bezierCurveTo(16 + s * 9.5, 8.0, 16 + s * 12.5, 5.0, 16 + s * 13.5, 0.6);
          c.bezierCurveTo(16 + s * 10.5, 3.0, 16 + s * 7.5, 5.0, 16 + s * 4.0, 6.4);
          c.closePath();
        }, lg(c, 16, 0, 16, 9, [[0, '#f6ecd2'], [1, '#c9a97a']]), '#7a5a34', 0.9);
      shape(c, () => {                                     // 魁梧身形：宽肩→收腰
        c.moveTo(4.2, 12.5);
        c.bezierCurveTo(4.2, 7.0, 9.5, 3.2, 16, 3.2);
        c.bezierCurveTo(22.5, 3.2, 27.8, 7.0, 27.8, 12.5);
        c.lineTo(26.6, 23.5);
        c.bezierCurveTo(26.6, 28.6, 23.0, 31.0, 16, 31.0);
        c.bezierCurveTo(9.0, 31.0, 5.4, 28.6, 5.4, 23.5);
        c.closePath();
      }, lg(c, 0, 3, 0, 31, [[0, '#9a55c8'], [0.55, '#71389e'], [1, '#4a2270']]), OUT2, 1.1);
      c.save(); c.beginPath();                             // 胸甲压暗 + 金 V 纹
      c.moveTo(4.2, 12.5);
      c.bezierCurveTo(4.2, 7.0, 9.5, 3.2, 16, 3.2);
      c.bezierCurveTo(22.5, 3.2, 27.8, 7.0, 27.8, 12.5);
      c.lineTo(26.6, 23.5);
      c.bezierCurveTo(26.6, 28.6, 23.0, 31.0, 16, 31.0);
      c.bezierCurveTo(9.0, 31.0, 5.4, 28.6, 5.4, 23.5);
      c.closePath(); c.clip();
      c.fillStyle = 'rgba(20,8,40,0.35)'; c.fillRect(4, 3, 24, 9);
      c.strokeStyle = '#e8b23a'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(9.5, 8.5); c.lineTo(16, 15.5); c.lineTo(22.5, 8.5); c.stroke();
      c.restore();
      c.save(); c.shadowColor = '#ffd166'; c.shadowBlur = 2.5;   // 斜吊妖瞳
      c.fillStyle = '#ffd166';
      c.beginPath(); c.ellipse(12.2, 11.4, 2.5, 1.5, -0.35, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(19.8, 11.4, 2.5, 1.5, 0.35, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#1e1230';
      c.beginPath(); c.ellipse(12.2, 11.4, 0.8, 1.2, -0.35, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(19.8, 11.4, 0.8, 1.2, 0.35, 0, Math.PI * 2); c.fill();
      c.restore();
      shape(c, () => {                                     // 獠牙嘴
        c.moveTo(11.5, 17.0);
        c.quadraticCurveTo(16, 21.0, 20.5, 17.0);
        c.quadraticCurveTo(16, 18.8, 11.5, 17.0);
        c.closePath();
      }, '#3a1030', '#240a20', 0.8);
      c.fillStyle = '#fff';
      c.beginPath(); c.moveTo(13.2, 17.6); c.lineTo(13.9, 19.6); c.lineTo(14.6, 17.9); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(17.4, 17.9); c.lineTo(18.1, 19.6); c.lineTo(18.8, 17.6); c.closePath(); c.fill();
      for (const s of [-1, 1]) {                           // 手臂 + 爪
        capsule(c, 16 + s * 10.8, 13.5, 16 + s * 12.6, 21.5, 3.4, '#8244b0', OUT2);
        c.fillStyle = '#e8d8f2';
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.moveTo(16 + s * (11.4 + i * 1.3), 21.0);
          c.lineTo(16 + s * (11.1 + i * 1.4), 24.0);
          c.lineTo(16 + s * (12.2 + i * 1.2), 21.6);
          c.closePath(); c.fill();
        }
      }
    }

    // ================= 场景装饰 =================
    function paintTree(c) {
      shape(c, () => rr(c, 10.3, 14.5, 3.4, 8, 1.2), lg(c, 10, 14, 14, 23, [[0, '#9a6434'], [1, '#6b4222']]), '#3d2513', 1);
      for (const [tx, ty, tr] of [[12, 8.5, 6.2], [7.2, 12.0, 4.6], [16.8, 12.0, 4.6]])
        shape(c, () => { c.ellipse(tx, ty, tr, tr * 0.92, 0, 0, Math.PI * 2); },
          rg(c, tx - tr * 0.4, ty - tr * 0.4, 1, tr * 1.4, [[0, '#6fdc96'], [1, '#2f9e5c']]), '#1d6b3c', 1);
      c.save(); c.globalAlpha = 0.3; c.fillStyle = '#fff';
      c.beginPath(); c.ellipse(9.6, 7.2, 1.7, 1.2, -0.5, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    function paintRock(c) {
      shape(c, () => {
        c.moveTo(3.8, 20.5); c.lineTo(4.6, 13.0); c.lineTo(9.8, 8.2);
        c.lineTo(16.8, 8.8); c.lineTo(21.0, 14.0); c.lineTo(20.2, 20.5);
        c.closePath();
      }, lg(c, 0, 8, 0, 21, [[0, '#b4bec2'], [1, '#64747a']]), '#38434a', 1);
      c.save(); c.globalAlpha = 0.45; c.fillStyle = '#e2ebee';    // 顶面受光
      c.beginPath(); c.moveTo(6.2, 12.6); c.lineTo(10.2, 9.4); c.lineTo(15.6, 9.8); c.lineTo(12.4, 12.8); c.closePath(); c.fill();
      c.restore();
      c.strokeStyle = 'rgba(40,55,62,0.55)'; c.lineWidth = 0.8;
      c.beginPath(); c.moveTo(10.4, 13.2); c.lineTo(9.2, 17.4); c.stroke();
      c.beginPath(); c.moveTo(15.8, 12.4); c.lineTo(17.4, 16.8); c.stroke();
    }

    // ================= 半身立绘（64×64，选人卡 / 大招特写） =================
    function portraitBase(c, accent) {
      c.fillStyle = '#161b30'; c.fillRect(0, 0, 64, 64);   // 深底
      shape(c, () => { c.ellipse(32, 34, 27, 26, 0, 0, Math.PI * 2); },
        rg(c, 32, 34, 3, 27, [[0, accent + 'cc'], [0.65, accent + '55'], [1, accent + '00']]), null);
      c.save(); c.globalAlpha = 0.07; c.fillStyle = '#fff';// 斜向微光
      c.beginPath(); c.moveTo(-10, 64); c.lineTo(24, -10); c.lineTo(44, -10); c.lineTo(10, 64); c.closePath(); c.fill();
      c.restore();
    }
    // 半身像共用头部（比全身像眼睛更大更亮）
    function portraitHead(c, o) {
      shape(c, () => { c.ellipse(32, 27.5, 15.8, 15.6, 0, 0, Math.PI * 2); },
        rg(c, 26, 20, 3, 20, [[0, '#ffe3c1'], [1, '#efb27e']]), o.outline);
      o.hair(c, o.outline);
      if (o.eyes === 'open') {
        eye(c, 25.0, 31.6, 7.4, 8.4, o.iris);
        eye(c, 39.0, 31.6, 7.4, 8.4, o.iris);
        c.strokeStyle = o.browColor; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(21.2, 26.6); c.quadraticCurveTo(25.0, 24.8, 28.6, 26.4); c.stroke();
        c.beginPath(); c.moveTo(35.4, 26.4); c.quadraticCurveTo(39.0, 24.8, 42.8, 26.6); c.stroke();
      } else if (o.eyes === 'happy') {
        c.strokeStyle = '#3a3248'; c.lineWidth = 1.9;
        for (const ex of [25.0, 39.0]) {
          c.beginPath(); c.moveTo(ex - 3.2, 32.2);
          c.quadraticCurveTo(ex, 28.8, ex + 3.2, 32.2); c.stroke();
        }
        c.strokeStyle = o.browColor; c.lineWidth = 1.4;
        c.beginPath(); c.moveTo(21.6, 27.4); c.quadraticCurveTo(25.0, 25.8, 28.4, 27.2); c.stroke();
        c.beginPath(); c.moveTo(35.6, 27.2); c.quadraticCurveTo(39.0, 25.8, 42.4, 27.4); c.stroke();
      } else {                                             // slim 丹凤眼
        eye(c, 24.6, 31.8, 7.2, 6.2, o.iris, { tilt: 0.16 });
        eye(c, 39.4, 31.8, 7.2, 6.2, o.iris, { tilt: -0.16 });
        c.strokeStyle = '#4a3f5a'; c.lineWidth = 1.3;
        c.beginPath(); c.moveTo(20.6, 29.4); c.quadraticCurveTo(24.6, 27.2, 28.4, 29.2); c.stroke();
        c.beginPath(); c.moveTo(35.6, 29.2); c.quadraticCurveTo(39.4, 27.2, 43.4, 29.4); c.stroke();
      }
      blush(c, 20.6, 35.8, 5, 3, 0.32); blush(c, 43.4, 35.8, 5, 3, 0.32);
      if (o.mouth === 'smile') {
        c.strokeStyle = '#8a4a3a'; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(29.6, 38.6); c.quadraticCurveTo(32, 40.8, 34.4, 38.6); c.stroke();
      } else if (o.mouth === 'open') {
        shape(c, () => {
          c.moveTo(29.2, 38.2);
          c.quadraticCurveTo(32, 42.4, 34.8, 38.2);
          c.closePath();
        }, '#7a4030', '#5c2e22', 1);
        c.save(); c.clip();
        c.fillStyle = '#ff9a8a'; c.beginPath(); c.ellipse(32, 41.6, 2.6, 1.4, 0, 0, Math.PI * 2); c.fill();
        c.restore();
      }
      rimLight(c, 32, 27.5, 14.6, Math.PI * 1.02, Math.PI * 1.72, 'rgba(255,255,255,0.5)');
    }
    function portraitShoulders(c, o) {                     // 肩部衣袍
      shape(c, () => {
        c.moveTo(6, 64);
        c.bezierCurveTo(7, 52, 14, 45.5, 32, 45.5);
        c.bezierCurveTo(50, 45.5, 57, 52, 58, 64);
        c.closePath();
      }, lg(c, 0, 45, 0, 64, [[0, o.robe[0]], [1, o.robe[1]]]), o.outline, 1.2);
      if (o.trim) {
        c.strokeStyle = o.trim; c.lineWidth = 1.4;
        c.beginPath(); c.moveTo(26.5, 46.5); c.lineTo(32, 52.5); c.lineTo(37.5, 46.5); c.stroke();
      }
    }

    function paintPortraitTaoist(c) {
      const A = '#e8b23a';
      portraitBase(c, A);
      portraitShoulders(c, { robe: ['#46539e', '#262f5e'], outline: OUT, trim: A });
      portraitHead(c, {
        outline: OUT, eyes: 'slim', iris: '#b07a2a', browColor: '#3a3450', mouth: null,
        hair(c2, OUTLINE) {
          shape(c2, () => {
            c2.moveTo(17.6, 29.0);
            c2.bezierCurveTo(15.8, 15.0, 22.2, 9.2, 32, 9.2);
            c2.bezierCurveTo(41.8, 9.2, 48.2, 15.0, 46.4, 29.0);
            c2.lineTo(40.0, 22.4); c2.lineTo(32, 27.0); c2.lineTo(24.0, 22.4);
            c2.closePath();
          }, lg(c2, 0, 9, 0, 30, [[0, '#3a344e'], [1, '#232032']]), OUTLINE, 1.2);
          shape(c2, () => { c2.ellipse(32, 8.4, 5.4, 4.8, 0, 0, Math.PI * 2); },
            lg(c2, 0, 3.6, 0, 13.2, [[0, '#4a4266'], [1, '#2a2440']]), OUTLINE, 1.1);
          capsule(c2, 24.4, 9.0, 39.8, 7.2, 2, A, OUTLINE);
          shape(c2, () => { c2.ellipse(40.6, 7.0, 1.6, 1.6, 0, 0, Math.PI * 2); }, '#f2cf6e', OUTLINE, 0.9);
          c2.strokeStyle = '#6b6478'; c2.lineWidth = 1.6;
          c2.beginPath(); c2.moveTo(29.4, 35.4); c2.quadraticCurveTo(26.8, 37.2, 25.8, 40.2); c2.stroke();
          c2.beginPath(); c2.moveTo(34.6, 35.4); c2.quadraticCurveTo(37.2, 37.2, 38.2, 40.2); c2.stroke();
          capsule(c2, 32, 37.4, 32, 43.6, 2.2, '#6b6478', OUTLINE);
        },
      });
    }
    // ================= 潮玩小摆件（2026-12-01 用户拍：主菜单不放人物放道具——牌/骰/麻将/钱/虚拟币/潮鞋/刀皮贴纸/球类；12-04 用户拍骰子/纸牌修仙化=葫芦/符纸+按钮签筒） =================
    function paintPropFu(c) {                            // 符纸两张：后垫符 + 朱砂符文前排
      c.save(); c.translate(10.5, 17.5); c.rotate(-0.2);
      shape(c, () => rr(c, -6.5, -9, 13, 18, 2), '#e9d9a8', OUT, 1);
      c.restore();
      c.save(); c.translate(20, 15); c.rotate(0.14);
      shape(c, () => rr(c, -6.5, -9, 13, 18, 2), lg(c, -6.5, -9, 6.5, 9, [[0, '#f6e8bd'], [1, '#e8d49a']]), OUT, 1);
      c.strokeStyle = '#c8202a'; c.lineWidth = 1.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, -5.5); c.lineTo(0, 5.5); c.stroke();
      c.beginPath(); c.moveTo(-3, -3); c.lineTo(3, -1.2); c.moveTo(3, 1.2); c.lineTo(-3, 3); c.stroke();
      c.fillStyle = '#c8202a'; c.beginPath(); c.arc(0, 4.6, 1.2, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    function paintPropGourd(c) {                         // 葫芦：红身金塞系绳
      shape(c, () => { c.ellipse(16, 20, 9, 7.5, 0, 0, Math.PI * 2); },
        lg(c, 7, 13, 25, 27, [[0, '#e8574a'], [1, '#b3281f']]), OUT, 1.1);
      shape(c, () => { c.ellipse(16, 11.5, 5.2, 4.6, 0, 0, Math.PI * 2); },
        lg(c, 11, 7, 21, 16, [[0, '#f07a68'], [1, '#c8392e']]), OUT, 1);
      shape(c, () => rr(c, 13.6, 5.6, 4.8, 3.4, 1.2), '#e0a52e', OUT, 0.9);
      c.strokeStyle = '#e0a52e'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(16, 5.6); c.quadraticCurveTo(19.5, 2.8, 22, 4.4); c.stroke();
      c.fillStyle = 'rgba(255,232,160,0.55)';
      c.beginPath(); c.ellipse(12.8, 18.5, 1.6, 2.4, -0.5, 0, Math.PI * 2); c.fill();
    }
    function paintPropQiantong(c) {                      // 签筒：竹筒签束，一支签弹出
      c.strokeStyle = '#a8875a'; c.lineWidth = 1.6; c.lineCap = 'round';
      for (const [sx, sy, ex, ey] of [[11, 12, 9.4, 5.5], [16, 11, 16, 4], [21, 12, 22.6, 5.5]]) {
        c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
      }
      c.fillStyle = '#d9302a'; c.beginPath(); c.arc(16, 4, 1.1, 0, Math.PI * 2); c.fill();
      shape(c, () => {
        c.moveTo(9, 13); c.lineTo(23, 13); c.lineTo(21.6, 27); c.lineTo(10.4, 27); c.closePath();
      }, lg(c, 9, 13, 23, 27, [[0, '#e2cf9e'], [1, '#b3985f']]), OUT, 1.1);
      c.strokeStyle = '#8f753f'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(9.8, 18); c.lineTo(22.2, 18); c.moveTo(10.2, 22.5); c.lineTo(21.8, 22.5); c.stroke();
      shape(c, () => { c.ellipse(16, 13, 7, 2.2, 0, 0, Math.PI * 2); },
        lg(c, 9, 11, 23, 15, [[0, '#f2e4b8'], [1, '#cdb27a']]), OUT, 1);
      c.fillStyle = '#d9302a'; c.fillRect(10.2, 14.6, 11.6, 2.2);
      c.fillStyle = '#ffe08a'; c.fillRect(14.6, 14.6, 2.8, 2.2);
    }
    function paintPropQian(c) {                          // 单签：竹签一支朱砂头
      shape(c, () => rr(c, 13.6, 4, 4.8, 24, 2.2), lg(c, 13.6, 4, 18.4, 28, [[0, '#e2cf9e'], [1, '#b3985f']]), OUT, 1);
      c.fillStyle = '#d9302a'; c.beginPath(); c.arc(16, 7.5, 1.5, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#8f753f'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(14, 16); c.lineTo(18, 16); c.stroke();
    }
    function paintPropMahjong(c) {                       // 麻将两张：红中 + 垫牌
      c.save(); c.translate(10, 17); c.rotate(-0.15);
      shape(c, () => rr(c, -6, -10, 12, 20, 2.4), '#e9e2c8', OUT, 1);
      c.restore();
      c.save(); c.translate(20.5, 15.5); c.rotate(0.12);
      shape(c, () => rr(c, -6, -10, 12, 20, 2.4), lg(c, -6, -10, 6, 10, [[0, '#f7f2df'], [1, '#e6dfc2']]), OUT, 1);
      c.fillStyle = '#c8202a'; c.font = 'bold 12px "Microsoft YaHei", sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('中', 0, 0.5);
      c.restore();
    }
    function paintPropCoin(c) {                          // 金钱：金锭垫底 + 铜钱方孔
      shape(c, () => { c.ellipse(11, 24, 7.5, 3.2, 0, 0, Math.PI * 2); }, lg(c, 4, 21, 18, 27, [[0, '#f2cf6e'], [1, '#d9a12e']]), OUT, 1);
      shape(c, () => { c.ellipse(19, 14, 9, 9, 0, 0, Math.PI * 2); }, lg(c, 10, 5, 28, 23, [[0, '#ffe08a'], [1, '#e0a52e']]), OUT, 1.1);
      c.fillStyle = '#8a5a12'; c.fillRect(15.6, 10.6, 6.8, 6.8);
      c.fillStyle = '#ffe08a'; c.fillRect(16.8, 11.8, 4.4, 4.4);
    }
    function paintPropLingshi(c) {                       // 灵石：青碧晶石+亮棱两粒星
      shape(c, () => {
        c.moveTo(9, 24); c.lineTo(6, 15); c.lineTo(11, 7.5); c.lineTo(21, 7.5); c.lineTo(26, 15); c.lineTo(23, 24); c.closePath();
      }, lg(c, 6, 7.5, 26, 24, [[0, '#9df2df'], [1, '#27a08b']]), OUT, 1.1);
      shape(c, () => {
        c.moveTo(11, 7.5); c.lineTo(21, 7.5); c.lineTo(23.5, 12.5); c.lineTo(8.5, 12.5); c.closePath();
      }, '#d2fcf0', OUT, 0.9);
      c.fillStyle = '#eafffa';
      c.beginPath(); c.ellipse(13.5, 18.5, 1.5, 2.6, -0.4, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(6, 6, 0.9, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(26.5, 6, 0.7, 0, Math.PI * 2); c.fill();
    }
    function paintPropSticker(c) {                       // 贴纸：金圆底红星
      shape(c, () => { c.ellipse(16, 17, 9.5, 9.5, 0, 0, Math.PI * 2); }, '#ffdf6b', OUT, 1.1);
      c.fillStyle = '#d9302a'; c.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr2 = i % 2 ? 2.4 : 5.4, a = -Math.PI / 2 + i * Math.PI / 5;
        const px = 16 + Math.cos(a) * rr2, py = 17 + Math.sin(a) * rr2;
        if (i) c.lineTo(px, py); else c.moveTo(px, py);
      }
      c.closePath(); c.fill();
    }
    function paintPropSneaker(c) {                       // 球鞋：白底红面蓝跟标
      shape(c, () => {
        c.moveTo(4, 22); c.lineTo(4, 18); c.quadraticCurveTo(8, 17.5, 11, 14);
        c.quadraticCurveTo(14, 10.5, 19, 10.5); c.quadraticCurveTo(24, 10.5, 27, 15);
        c.quadraticCurveTo(28.5, 17.5, 28.5, 19); c.lineTo(28.5, 22); c.closePath();
      }, lg(c, 4, 10, 28, 22, [[0, '#e8574a'], [1, '#c8392e']]), OUT, 1.1);
      shape(c, () => rr(c, 3, 21.4, 26.5, 4.6, 2.2), '#f2f4f8', OUT, 1);
      c.strokeStyle = '#f2f4f8'; c.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        c.beginPath(); c.moveTo(14 + i * 3.4, 12.6 + i * 1.4); c.lineTo(17.5 + i * 3.4, 11.6 + i * 1.4); c.stroke();
      }
      c.fillStyle = '#2e6ad0'; c.fillRect(24.4, 11.2, 3, 3.4);
    }
    function paintPropKnife(c) {                         // CSGO刀皮：渐变刀刃 + 金柄钉 + 稀有金星
      shape(c, () => {
        c.moveTo(3.5, 20.5); c.quadraticCurveTo(6, 13, 13, 9.5); c.lineTo(21, 17.5);
        c.quadraticCurveTo(13, 19.5, 3.5, 20.5); c.closePath();
      }, lg(c, 4, 9, 21, 20, [[0, '#7de8ff'], [0.5, '#9a6bff'], [1, '#ff6bd5']]), OUT, 1);
      shape(c, () => rr(c, 19, 17, 9.5, 4.2, 1.6), '#5a4030', OUT, 0.9);
      c.fillStyle = '#f2cf6e';
      for (const px of [21.5, 25.5]) { c.beginPath(); c.ellipse(px, 19.2, 0.9, 0.9, 0, 0, Math.PI * 2); c.fill(); }
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr2 = i % 2 ? 1.6 : 3.6, a = -Math.PI / 2 + i * Math.PI / 5;
        const px = 26.5 + Math.cos(a) * rr2, py = 8.5 + Math.sin(a) * rr2;
        if (i) c.lineTo(px, py); else c.moveTo(px, py);
      }
      c.closePath(); c.fillStyle = '#f2cf6e'; c.fill();
    }
    function paintPropSoccer(c) {                        // 足球：白球黑五角
      shape(c, () => { c.ellipse(16, 16.5, 10.5, 10.5, 0, 0, Math.PI * 2); }, '#f4f6fb', OUT, 1.1);
      c.fillStyle = '#232030'; c.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / 5;
        const px = 16 + Math.cos(a) * 4.2, py = 14.5 + Math.sin(a) * 4.2;
        if (i) c.lineTo(px, py); else c.moveTo(px, py);
      }
      c.closePath(); c.fill();
      c.strokeStyle = '#232030'; c.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / 5 + Math.PI / 5;
        c.beginPath(); c.moveTo(16 + Math.cos(a) * 4.4, 14.5 + Math.sin(a) * 4.4);
        c.lineTo(16 + Math.cos(a) * 10, 14.5 + Math.sin(a) * 10); c.stroke();
      }
    }
    function paintPropBasketball(c) {                    // 篮球：橙球黑缝线
      shape(c, () => { c.ellipse(16, 17, 10.5, 10.5, 0, 0, Math.PI * 2); },
        lg(c, 6, 7, 26, 27, [[0, '#f09a3e'], [1, '#d96e1e']]), OUT, 1.1);
      c.strokeStyle = '#5c2e10'; c.lineWidth = 1.1;
      c.beginPath(); c.moveTo(16, 6.5); c.lineTo(16, 27.5); c.moveTo(5.5, 17); c.lineTo(26.5, 17); c.stroke();
      c.beginPath(); c.arc(4.5, 17, 9.5, -0.9, 0.9); c.stroke();
      c.beginPath(); c.arc(27.5, 17, 9.5, Math.PI - 0.9, Math.PI + 0.9); c.stroke();
    }

    // ================= 烘焙注册 =================
    const HERO = { taoist: (c) => paintTaoist(c) };
    for (const [name, fn] of Object.entries(HERO))
      this.sprites[name] = this.bakeArt(48, 48, fn);
    for (const [m, P] of Object.entries(TAOIST_MODES))   // 三模式换色皮：场上小豆丁按 Rogue.run.mode 取 taoist_{mode}，缺皮回 base
      if (m !== 'base') this.sprites['taoist_' + m] = this.bakeArt(48, 48, (c) => paintTaoist(c, P));
    const PROPS = {                                      // 潮玩散件（主菜单亮相+开局钮签筒用）
      prop_fu: paintPropFu, prop_gourd: paintPropGourd, prop_mahjong: paintPropMahjong,
      prop_coin: paintPropCoin, prop_lingshi: paintPropLingshi, prop_sticker: paintPropSticker,
      prop_sneaker: paintPropSneaker, prop_knife: paintPropKnife,
      prop_soccer: paintPropSoccer, prop_bball: paintPropBasketball,
      prop_qiantong: paintPropQiantong, prop_qian: paintPropQian,
    };
    for (const [name, fn] of Object.entries(PROPS))
      this.sprites[name] = this.bakeArt(32, 32, fn);
    for (const [name, fn] of Object.entries(paintMob))
      this.sprites['mob_' + name] = this.bakeArt(24, 24, fn);
    this.sprites.elite = this.bakeArt(32, 32, paintElite);
    this.sprites.tree = this.bakeArt(24, 24, paintTree);
    this.sprites.rock = this.bakeArt(24, 24, paintRock);
    this.portraits.taoist = this.bakeArt(64, 64, paintPortraitTaoist);
  },
};

