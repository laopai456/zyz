// 可见文案导出器：抓 js 源码里所有含中文的字符串字面量（玩家可见文案），出 CSV 给用户逐条标修改。
// 排除区=怪物名册（免检口径：BOSS_LIST / SKIN_META / MOB_TIER / DEBUT_NAMES）；注释/控制台日志一律不抓。
// 用法：node tools/copy-export.js  →  docs/文案导出-<日期>.csv
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FILES = [
  'js/core/config.js',
  'js/content/events.js',
  'js/content/talents.js',
  'js/content/origins.js',
  'js/content/equip.js',
  'js/content/codex.js',
  'js/game/room.js',
  'js/game/room_table.js',
  'js/game/menu.js',
  'js/game/main.js',
  'js/game/rogue.js',
];
// 怪物名免检（2026-11-27 用户定）：名册表整块不抓；DEBUT_HINTS（机制提示）在名册块外照抓
const EXCLUDE = {
  'js/core/config.js': ['BOSS_LIST: [', 'SKIN_META: {', 'MOB_TIER: {'],
  'js/game/room.js': ['const DEBUT_NAMES = {'],
};
const CJK = /[\u4e00-\u9fff]/;

// ---- 注释遮罩：按字符标记注释区（块注释 + 行注释），字符串态感知 ----
function maskComments(src) {
  const masked = new Uint8Array(src.length);
  const blockRe = /\/\*[\s\S]*?\*\//g;
  let m;
  while ((m = blockRe.exec(src))) {
    for (let i = m.index; i < m.index + m[0].length; i++) masked[i] = 1;
  }
  let inStr = null;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (c === '\\') { i++; continue; }
      if (c === inStr) inStr = null;
      continue;
    }
    if (c === '\'' || c === '"' || c === '`') { inStr = c; continue; }
    if (c === '/' && src[i + 1] === '/' && !masked[i]) {
      for (let j = i; j < src.length && src[j] !== '\n'; j++) masked[j] = 1;
    }
  }
  return masked;
}

// ---- 排除区：按起始标记找块（花括号/方括号配平），返回行号集合 ----
function excludeLines(lines, markers) {
  const out = new Set();
  if (!markers) return out;
  let active = null;
  let depth = 0;
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (active) {
      out.add(li);
      for (const ch of line) {
        if (ch === '{' || ch === '[') depth++;
        else if (ch === '}' || ch === ']') { depth--; if (depth <= 0) { active = null; break; } }
      }
      continue;
    }
    for (const mk of markers) {
      if (line.includes(mk)) {
        active = mk; depth = 0; out.add(li);
        for (const ch of line) {
          if (ch === '{' || ch === '[') depth++;
          else if (ch === '}' || ch === ']') { depth--; if (depth <= 0) { active = null; break; } }
        }
        break;
      }
    }
  }
  return out;
}

// ---- 字符串字面量抓取（单/双引号 + 模板串，模板串保留 ${...} 原样） ----
function extractStrings(src) {
  const masked = maskComments(src);
  const out = [];
  let i = 0;
  const n = src.length;
  let line = 1;
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (masked[i]) { i++; continue; }
    if (c === '\'' || c === '"') {
      const startLine = line;
      let j = i + 1, buf = '';
      while (j < n && src[j] !== c) {
        if (src[j] === '\\') { buf += src[j] + (src[j + 1] || ''); j += 2; continue; }
        if (src[j] === '\n') break;                       // 容错：单行字符串不跨行
        buf += src[j]; j++;
      }
      if (src[j] === c) out.push({ text: buf, line: startLine });
      i = j + 1;
      continue;
    }
    if (c === '`') {
      const startLine = line;
      let j = i + 1, buf = '', depth = 0;                 // depth = ${ 嵌套
      while (j < n) {
        if (src[j] === '\\') { buf += src[j] + (src[j + 1] || ''); j += 2; continue; }
        if (depth === 0 && src[j] === '`') break;
        if (depth === 0 && src[j] === '$' && src[j + 1] === '{') { depth = 1; buf += '${'; j += 2; continue; }
        if (depth > 0) {
          if (src[j] === '{') depth++;
          else if (src[j] === '}') { depth--; if (depth === 0) { buf += '}'; j++; continue; } }
          if (src[j] === '\n') line++;
          buf += src[j]; j++;
          continue;
        }
        if (src[j] === '\n') line++;
        buf += src[j]; j++;
      }
      out.push({ text: buf, line: startLine });
      i = j + 1;
      continue;
    }
    i++;
  }
  return out;
}

// ---- 主流程 ----
const rows = new Map();                                   // text -> { text, locs: [] }
for (const rel of FILES) {
  const full = path.join(ROOT, rel);
  const src = fs.readFileSync(full, 'utf8');
  const lines = src.split('\n');
  const excl = excludeLines(lines, EXCLUDE[rel]);
  for (const s of extractStrings(src)) {
    if (excl.has(s.line - 1)) continue;
    const text = s.text.trim();
    if (!text || !CJK.test(text)) continue;
    if (!rows.has(text)) rows.set(text, { text, locs: [] });
    const row = rows.get(text);
    if (row.locs.length < 99) row.locs.push(`${rel}:${s.line}`);
  }
}

// ---- CSV 落盘（UTF-8 BOM，Excel 直开不乱码） ----
const date = new Date().toISOString().slice(0, 10);
const outFile = path.join(ROOT, 'docs', `文案导出-${date}.csv`);
const esc = v => '"' + String(v).replace(/"/g, '""') + '"';
const parts = ['\uFEFF' + [esc('文案'), esc('修改结果'), esc('出处')].join(',')];
let multi = 0;
for (const row of rows.values()) {
  let loc = row.locs[0];
  if (row.locs.length > 1) { loc += ` 等${row.locs.length}处`; multi++; }
  parts.push([esc(row.text), esc(''), esc(loc)].join(','));
}
fs.writeFileSync(outFile, parts.join('\r\n'), 'utf8');
console.log(`rows=${rows.size} multi-loc=${multi} -> ${outFile}`);
for (const rel of FILES) {
  const c = [...rows.values()].filter(r => r.locs[0].startsWith(rel)).length;
  console.log(`  ${rel}: ${c}`);
}
