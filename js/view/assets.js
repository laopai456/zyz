// ============================================================
// 素材加载层（三层替换链，方便占位素材批量换正版）：
//   ① assets/sets/{activeSet}/{kind}/{槽位}.png   ← 当前套件（占位/成稿），由
//      assets/manifest.json 的 activeSet 驱动，台账也记在该文件（出处/状态）
//   ② assets/{kind}/{槽位}.png                     ← 旧路径定稿家
//   ③ Pixel 矢量烘焙                               ← 永远兜底，游戏不会缺图
// 槽位见 LOGICAL（方形透明 PNG，脚底贴边，四周留白自动裁掉）。
// 换素材 = 换 sets/ 目录文件 + manifest 一行，零代码改动。
// 注意：自动裁透明边依赖 getImageData，file:// 下 canvas 会被
// 污染而抛错——此时跳过裁剪用整图（http://127.0.0.1 下正常）。
// ============================================================
const Assets = {
  LOGICAL: {
    sprites: { taoist: 48, elite: 32,
      mob_green: 24, mob_red: 24, mob_purple: 24, mob_gold: 24, tree: 24, rock: 24,
      boss_05: 40, boss_10: 40, boss_15: 40, boss_20: 40, boss_25: 40,
      boss_30: 40, boss_40: 40, boss_35: 40, boss_45: 40, boss_50: 40,
      boss_55: 40, boss_60: 40, boss_65: 40, boss_70: 40, boss_75: 40,
      boss_80: 40, boss_85: 40, boss_90: 40, boss_95: 40, boss_99: 40,
      mobsk_tree: 24, mobsk_mist: 24, mobsk_mummy: 24,
      mobsk_wolf: 24, mobsk_redbat: 24, mobsk_rat: 24,
      mobsk_drop: 24, mobsk_oneeye: 24, mobsk_wraith: 24,
      mobsk_skull: 24, mobsk_scarab: 24, mobsk_warlock: 24,
      mingui_ghost: 24, jiangshi_zombie: 24, zhiren_paper: 24,   // 鬼仙三仆从（AI原创自有版权，2026-12-01 用户选版）
      mobcq_shuiyu: 24, mobcq_feiyang: 24, mobcq_tutiaozi: 24,
      mobcq_shouma: 24, mobcq_jiaque: 24, mobcq_feie: 24,
      mobcq_feng: 24, mobcq_ma: 24, mobcq_yan: 24, mobcq_que: 24,
      mobcq_tutiaozi_d: 24, mobcq_shuiyu_d: 24, mobcq_feiyang_d: 24, mobcq_shouma_d: 24,
      mobcq_jiaque_d: 24, mobcq_feie_d: 24, mobcq_feng_d: 24, mobcq_ma_d: 24,
      mobcq_yan_d: 24, mobcq_que_d: 24,
      bosscq_ditoushe: 40, bosscq_haizuizi: 40,
      boss_yingjia: 40, mob_tiangu: 24, boss_xianzu: 40, boss_winner: 40 },   // 终关美女赢家+天狗召唤物+仙族跪缚像+赢家西装像（2026-12-09 用户拍）
    portraits: { taoist: 64 },
  },
  // 大招特写横图（整图直接用，不归一化）：assets/ult/{cls}.png——灭杀切屏槽，道士图未接入前回退立绘卡版
  ULT: {},
  ultImgs: {},

  // 模式人物图（assets/modes/{mode}.png 选人立绘 / {mode}_atk.png 战斗攻击切屏）：硬路径直载，缺图回退旧链
  modeArt: {},
  modeUnit: {},    // 攻击图烘出的场上单位版（44×58 画布+_white），room 主角绘制优先用它

  ASSET_SET: '',   // 当前素材套件名，由 manifest.activeSet 驱动；'' = 只用旧路径
  manifest: null,  // assets/manifest.json：槽位台账（出处/状态），发布前清点的唯一依据
  bgImgs: {},      // 地牢背景整图（bg/bg_XX，JPG 不透明，room 按 cover 裁绘；缺图回退棋盘格）

  load() {
    fetch('assets/manifest.json')
      .then(r => r.ok ? r.json() : null)
      .then(m => {
        this.manifest = m;
        if (m && m.activeSet) this.ASSET_SET = m.activeSet;
        console.log('素材套件:', this.ASSET_SET || '(旧路径)');
      })
      .catch(() => {})
      .finally(() => this._loadAll());
  },

  _loadAll() {
    for (const [name, size] of Object.entries(this.LOGICAL.sprites))
      this._load('sprites', name, size, size);
    for (const [name, size] of Object.entries(this.LOGICAL.portraits))
      this._load('portraits', name, size, size);
    // 地牢背景：台账里 kind=bg 的槽位逐张整图加载（JPG 无需归一化）
    if (this.manifest && this.ASSET_SET)
      for (const [slot, info] of Object.entries(this.manifest.slots || {}))
        if (slot.startsWith('bg/')) {
          const name = slot.slice(3);
          const img = new Image();
          img.onload = () => { this.bgImgs[name] = img; console.log('背景已接入:', name); };
          img.onerror = () => { /* 缺图 → room 回退棋盘格 */ };
          img.src = `assets/sets/${this.ASSET_SET}/bg/${info.file}?v=${Date.now()}`;
        }
    for (const cls of Object.keys(this.ULT)) {
      const img = new Image();
      img.onload = () => { this.ultImgs[cls] = img; console.log('大招图已接入:', cls); };
      img.onerror = () => { /* 无素材 → 回退立绘卡版切屏 */ };
      img.src = `${this._urls('ult', cls)[0]}?v=${Date.now()}`;
    }
    // 模式人物图：三模式×（立绘+攻击图）硬路径直载，缺图静默（选人面板/灭杀切屏自动回退）
    // 攻击图额外烘一份 44×58 场上单位版（含 _white 白剪影，受击闪白用）——场上主角直接是设计好的攻击形象
    for (const k of ['normal', 'whale', 'lever'])
      for (const suf of ['', '_atk', '_land', '_kowtow', '_kowtowUp']) {
        const img = new Image();
        img.onload = () => {
          this.modeArt[k + suf] = img;
          if (suf === '_atk') this._bakeModeUnit(k, img);
          console.log('模式人物图已接入:', k + suf);
        };
        img.onerror = () => { /* 缺图 → 选人面板/场上/灭杀切屏回退旧链 */ };
        img.src = `assets/modes/${k}${suf}.webp?v=${Date.now()}`;   // webp 480×640：六张共约250KB，公网/手机秒到（原768 PNG共4.5MB曾把手机端拖成豆丁兜底）
      }
    // 阵亡白色阿飘立绘（2026-12-09 用户拍「阵亡后变成白色阿飘那种形象」）：四套谢幕过场通用
    {
      const img = new Image();
      img.onload = () => { this.modeArt.ghost = img; console.log('模式人物图已接入: ghost'); };
      img.onerror = () => { /* 缺图 → 谢幕回退模式立绘 */ };
      img.src = `assets/modes/ghost.webp?v=${Date.now()}`;
    }
    // 转职全系形象（2026-12-09 用户拍「转职都应该更换形象，让人明显感觉到变化和成就感」）：一转(符修/鬼仙)+二转六流派，场上主角+切屏+转职卡预览同步换装
    for (const b of ['fu', 'gui', 'longhu', 'tianshi', 'beiming', 'jiangshi', 'zhiren', 'yanggui']) {
      const k = 'normal_' + b;
      const img = new Image();
      img.onload = () => { this.modeArt[k] = img; this._bakeModeUnit(k, img); console.log('模式人物图已接入:', k); };
      img.onerror = () => { /* 缺图 → 场上回退一转或初始攻击图 */ };
      img.src = `assets/modes/${k}.webp?v=${Date.now()}`;
    }
    // 必杀切屏仙人立绘（2026-12-10 用户令「仙人抚我顶，结发授长生」）：缺图回 room._xianCard 代码手绘兜底
    {
      const img = new Image();
      img.onload = () => { this.modeArt.xian = img; console.log('模式人物图已接入: xian'); };
      img.onerror = () => { /* 缺图 → 必杀切屏回代码手绘仙人 */ };
      img.src = `assets/modes/xian.webp?v=${Date.now()}`;
    }
    // 预载书法字体（canvas 绘制前必须已加载）
    if (document.fonts && document.fonts.load) {
      document.fonts.load('36px "LXGW WenKai"');
      document.fonts.load('bold 30px "LXGW WenKai"');
      document.fonts.load('36px "MaShanZheng"');
      document.fonts.load('15px "ZhiMangXing"');
    }
  },

  // 攻击图烘 44×58 场上单位版：8 倍超采样位图 + 白剪影（drawSprite 受击闪白依赖 _white），逻辑尺寸不变
  _bakeModeUnit(key, img) {
    if (typeof Pixel !== 'undefined' && Pixel.bakeArt) {
      this.modeUnit[key] = Pixel.bakeArt(44, 58, (c) => {
        c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
        c.drawImage(img, 0, 0, 44, 58);
      });
      return;
    }
    const cv = document.createElement('canvas'); cv.width = 44; cv.height = 58;
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = true;
    g.drawImage(img, 0, 0, 44, 58);
    const wc = document.createElement('canvas'); wc.width = 44; wc.height = 58;
    const wg = wc.getContext('2d');
    wg.drawImage(img, 0, 0, 44, 58);
    wg.globalCompositeOperation = 'source-in';
    wg.fillStyle = '#fff'; wg.fillRect(0, 0, 44, 58);
    cv._white = wc;
    this.modeUnit[key] = cv;
  },

  // 套件目录优先 → 旧路径回退
  _urls(kind, name) {
    const urls = [];
    if (this.ASSET_SET) urls.push(`assets/sets/${this.ASSET_SET}/${kind}/${name}.png`);
    urls.push(`assets/${kind}/${name}.png`);
    return urls;
  },

  _load(kind, name, lw, lh) {
    const urls = this._urls(kind, name);
    const img = new Image();
    let i = 0;
    img.onload = () => {
      try {
        const cv = this._normalize(img, lw, lh);
        if (kind === 'sprites') Pixel.sprites[name] = cv;
        else Pixel.portraits[name] = cv;
        console.log('AI素材已接入:', kind + '/' + name);
      } catch (e) {
        console.warn('素材接入失败，回退矢量:', name, e.message);
      }
    };
    img.onerror = () => {
      i += 1;
      if (i < urls.length) img.src = `${urls[i]}?v=${Date.now()}`;
      /* 全部缺 → 保持矢量 */
    };
    img.src = `${urls[0]}?v=${Date.now()}`;
  },

  // 裁透明边 → 等比缩进逻辑框 → 底部居中锚点 → 高清画布（逻辑尺寸覆盖保持旧缩放数学）
  _normalize(img, lw, lh) {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    if (!iw || !ih) throw new Error('empty image');
    let sx = 0, sy = 0, sw = iw, sh = ih;
    try {
      const m = document.createElement('canvas');
      m.width = iw; m.height = ih;
      const mc = m.getContext('2d');
      mc.drawImage(img, 0, 0);
      const d = mc.getImageData(0, 0, iw, ih).data;
      let minX = iw, minY = ih, maxX = -1, maxY = -1;
      for (let y = 0; y < ih; y++)
        for (let x = 0; x < iw; x++)
          if (d[(y * iw + x) * 4 + 3] > 16) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
      if (maxX > minX && maxY > minY) { sx = minX; sy = minY; sw = maxX - minX + 1; sh = maxY - minY + 1; }
    } catch (e) { /* file:// 污染：跳过裁剪 */ }

    const RES = 8;
    const scale = Math.min(lw / sw, lh / sh);
    const dw = Math.max(1, Math.round(sw * scale)), dh = Math.max(1, Math.round(sh * scale));
    const cv = document.createElement('canvas');
    cv.width = lw * RES; cv.height = lh * RES;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(img, sx, sy, sw, sh, (lw - dw) / 2 * RES, (lh - dh) * RES, dw * RES, dh * RES);
    // 受击闪白剪影（drawSprite 的 flash 依赖 _white）
    const wt = document.createElement('canvas');
    wt.width = cv.width; wt.height = cv.height;
    const wc = wt.getContext('2d');
    wc.drawImage(cv, 0, 0);
    wc.globalCompositeOperation = 'source-in';
    wc.fillStyle = '#fff'; wc.fillRect(0, 0, wt.width, wt.height);
    return Pixel.wrapSprite(cv, wt, lw, lh);   // 精灵壳：原生画布不吃属性伪装，真机按真位图画会大 8 倍占满屏（2026-12-07）
  },
};
