// ============================================================
// 8-bit 合成音效：WebAudio 振荡器+噪声，零素材依赖
// 首次用户手势时初始化（浏览器自动播放策略）；Sfx.enabled 可静音
// ============================================================
const Sfx = {
  ctx: null,
  enabled: true,

  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* 无音频环境 */ }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  },

  // 单音：freq 起始频率，slide=结束频率（0 表示不滑），dur 秒
  tone(freq, dur, type = 'square', vol = 0.07, slide = 0, delay = 0) {
    const c = this.ctx;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  },

  // 噪声爆点（打击/爆炸感）
  noise(dur = 0.08, vol = 0.05, delay = 0) {
    const c = this.ctx;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = buf;
    g.gain.setValueAtTime(vol, c.currentTime + delay);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + delay + dur);
    s.connect(g); g.connect(c.destination);
    s.start(c.currentTime + delay);
  },

  // k：只有 'die' 用——连斩内第几杀（0 起），逐杀升半音、最多升一个八度，断了从头数（2026-12-19 打击感包）
  play(name, k = 0) {
    if (!this.enabled) return;
    if (!this.ensure()) return;
    switch (name) {
      case 'atk':     this.tone(620, 0.06, 'square', 0.05, 380); break;
      case 'skill':   this.tone(740, 0.09, 'square', 0.06, 980); this.noise(0.06, 0.04); break;
      case 'heal':    this.tone(523, 0.1, 'sine', 0.06, 660); this.tone(784, 0.12, 'sine', 0.05, 0, 0.08); break;
      case 'die':     { const f = 440 * Math.pow(2, Math.max(0, Math.min(12, Math.floor(k) || 0)) / 12); this.tone(f, 0.14, 'square', 0.06, f / 4); this.noise(0.1, 0.05); break; }   // k=0 时与原音一模一样（440→110）
      case 'hurt':    this.tone(200, 0.16, 'sawtooth', 0.07, 80); break;
      case 'levelup': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.12, 'square', 0.06, 0, i * 0.09)); break;
      case 'chest':   [659, 830, 988].forEach((f, i) => this.tone(f, 0.1, 'square', 0.055, 0, i * 0.07)); break;
      case 'talent':  this.tone(587, 0.09, 'triangle', 0.06); this.tone(880, 0.12, 'triangle', 0.055, 0, 0.09); break;   // 选卡确认（2026-12-10 拍板③新 case）：双音上行 D5→A5 五度，三角波+两音音程与 chest 三音上行错开，不与开宝箱混淆
      case 'summon':  this.tone(110, 0.3, 'sawtooth', 0.07, 55); this.noise(0.18, 0.05); break;
      case 'event':   this.tone(587, 0.1, 'triangle', 0.055, 740); break;
      case 'click':   this.tone(880, 0.04, 'square', 0.04); break;
      case 'win':     [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.14, 'square', 0.06, 0, i * 0.11)); break;
      case 'lose':    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.07, 0, i * 0.16)); break;
    }
  },
};
