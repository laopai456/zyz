# -*- coding: utf-8 -*-
"""玩家可见文案扫描器：把历次拍板的文案规矩变成机器检查，改完文案跑一遍，新漏的当场抓。
用法:
  python scripts/copy_lint.py           # 全库扫描，输出【违例】(已拍板的规矩) +【待拍板】(悬而未决)
  python scripts/copy_lint.py --dump    # 另存全量玩家可见文案总账到 out/文案总账.txt（想通读时读它，不翻代码）
只查字符串字面量（注释/console 自动剔除）；wx/ 是构建产物不扫。
每条规则行内注明出处（日期=用户拍板日）；词单惯例=上轮报过没点名的保留，归入待拍板不再当违例。
"""
import re, sys, io, glob, os

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
CJK = re.compile(r'[\u4e00-\u9fff]')
STRIP = re.compile(r'\$\{[^}]*\}')          # 模板占位先抹掉再匹配，防 ${} 里的代码误伤


def extract(path):
    """简易词法：跟踪字符串/行注释/块注释/正则字面量，返回 [(起始行, 字符串内容)]。"""
    src = open(path, encoding='utf-8').read()
    out, i, n, line, st, prev, bline, buf = [], 0, len(src), 1, None, None, 0, []
    while i < n:
        c = src[i]
        if c == '\n':
            line += 1
            if st == 'line': st = None
            i += 1; continue
        if st is None:
            if src.startswith('//', i): st = 'line'; i += 2; continue
            if src.startswith('/*', i): st = 'block'; i += 2; continue
            if c == '/' and (prev is None or prev in '(,=:[!&|?{};+-*%<>~^'):
                j, cls = i + 1, False
                while j < n and src[j] != '\n':
                    ch = src[j]
                    if ch == '\\': j += 2; continue
                    if cls: cls = (ch != ']')
                    elif ch == '[': cls = True
                    elif ch == '/': break
                    j += 1
                i = j + 1; prev = '/'; continue
            if c in '\'"`': st = c; bline = line; buf = []; i += 1; continue
            if not c.isspace(): prev = c
            i += 1; continue
        if st == 'block':
            if src.startswith('*/', i): st = None; i += 2; continue
            i += 1; continue
        if c == '\\' and i + 1 < n: buf.append(src[i:i + 2]); i += 2; continue
        if c == st:
            s = ''.join(buf)
            if s: out.append((bline, s))
            st = None; prev = c; i += 1; continue
        buf.append(c); i += 1
    return out


# ---- 画不出来的旧界面（旧层末弹窗/缚妖阵，再启用前需先改；里头的旧词不算玩家可见） ----
DEAD = ['HP 已回满', 'HP 回满可再战', '缴钱过闸', '参 阵', '绕 阵', '参阵胜', '参阵败', '绕阵',
        '挂机托管 - 自动绕阵', '高阶消消乐', '妖市定律之八', '慷慨赴死', '探下一层', '骨签剩',
        '伏击平定', '点卡进下一关', '重玩-功德100', '命不够出', '以鼓励他们']

# ---- 规则表：(编号, 正则, 级别 violation|pending, 说明, 白名单子串) ----
DOT_OK = re.compile(r'[一二]转·|[白绿蓝紫金红彩]·|·(二重|三重|极意)|禁忌·|仙命·|妖咒·|精英·|符·')
RULES = [
    ('赌字', re.compile('赌'), 'v', '赌→DU代字（11-28 全库不上屏）', ['没人认领的赌注']),   # 标题随 12-09 A 案逐字过审
    ('旧模式名', re.compile('平民|氪佬'), 'v', '散修/仙二代/邪修改名残留（12-04）', []),
    ('灭杀技', re.compile('灭杀技'), 'v', '必杀技已定名（11-29）', []),
    ('px', re.compile(r'(?i)\d+\s*px|px'), 'v', '开发单位黑话（12-03 老周词单）', []),
    ('HP', re.compile(r'(?<![A-Za-z])HP(?![A-Za-z])'), 'v', 'HP→寿命/命（11-27 血字扫）', DEAD),
    ('无敌帧', re.compile('无敌帧'), 'v', '帧=开发词，12-09 改无敌时间', []),
    ('数学符号', re.compile(r'[<>≤≥]'), 'v', '写成「低于/高于」（12-09 你点的 15 号）', []),
    ('房', re.compile('本房|此房|清房'), 'v', '房=内部叫法（12-09 本房案）', []),
    ('守宝妖', re.compile('守宝妖|守园妖'), 'v', '背着宝物的妖（12-09 你点的 11 号）', []),
    ('底命', re.compile('底命'), 'v', '命三口径（12-09 改）', []),
    ('心指命', re.compile(r'\d+\s*心(?![法魔火神思情意想])|心\s*[+－-]\s*\d'), 'v', '心不许指命（11-27 七次）', []),
    ('寿命上限口径', re.compile(r'寿命[+＋]\s*\d'), 'v', '加上限要写「寿命上限+N」（11-27 三口径）', []),
    ('命不当实物', re.compile(r'(捡到|认领|滚出|吐出)一?条?命'), 'v', '获得命必须走载体或结果句（12-09 二十次）；吐出一物=付命拿物，合规', []),
    ('盾挡缺命', re.compile(r'盾挡\d+条(?!命)'), 'v', '盾挡N条命 补齐（12-10 改）', []),
    ('拾获', re.compile('拾获'), 'v', '捡到（12-10 统一）', []),
    ('折作', re.compile('折作'), 'v', '折成功德（12-10 统一）', []),
    ('击杀回复', re.compile('击杀回复'), 'v', '击杀回N条命（12-10 统一）', []),
    ('单字攻', re.compile(r'(?<!普)攻\s*[+＋]\s*\d'), 'v', '攻→攻击（12-10 改），攻击/普攻+N 不匹配', []),
    ('三选其一', re.compile('三选其一'), 'v', '三选一（12-10 改）', []),
    ('赌桌行话', re.compile('加注|抬阶|押层注|插针了|命上桌|空手上桌|押神|抽水'), 'v', '上桌族/行话退役（11-27 五、11-29 十五）', []),
    ('句读中点', None, 'v', '句读·退役一律横线-（11-29 十四次），名内·白名单除外', ['妖咒·']),
    ('重玩', re.compile('重玩'), 'v', '统一叫重抽（12-10 改）', DEAD),
    # ---- 待拍板（报过没点名的=保留，只挂账不报违例；新冒出来的同类会在这里出现） ----
    ('品质', re.compile('品质'), 'p', '品质 vs 五档名（凡品…仙品）——12-10 清单 28 号未拍', []),
    ('怪谈妖谭', re.compile('怪谈'), 'p', '妖谭常客卡名 vs 画面怪谈——12-10 清单 26 号未拍', []),
    ('词缀', re.compile('词缀'), 'p', '词缀=刷宝黑话，画面是精英·XX——12-10 清单 11 号未拍（注意词缀≠精英两套系统）', []),
    ('前摇零帧', re.compile('前摇|零帧'), 'p', '硬核玩家行话——12-10 清单 34 号未拍', []),
    ('氪', re.compile('氪|钞能力'), 'p', '氪=旧时代词，复活横幅/死亡句还挂着——12-10 清单 33 号未拍', []),
    ('Lv', re.compile(r'Lv\.'), 'p', 'Lv.=英文缩写——审读报过未点名', []),
    ('倍数含糊', re.compile(r'妖物0\.8倍|0\.8倍'), 'p', '什么的0.8倍没说——12-10 清单 35 号未拍', []),
    ('匣盖庄', re.compile('开匣|揭盖|债主笑纳'), 'p', '匣/盖/牌三样混着+笑纳文雅——12-10 清单 19 号未拍（规矩四行是你拍的别动）', []),
    ('以命抵半', re.compile('以命抵半'), 'p', '以…抵…文言四字钮——审读报过未点名', []),
    ('邀局', re.compile('邀局'), 'p', '邀局自造词——12-10 清单 27 号未拍', []),
    ('化为功德', re.compile('化为功德'), 'p', '折成功德统一方向未拍（文学句，可能保留）', []),
    ('斜杠层', re.compile(r'\d+%/层|\d+点/层|\+/层'), 'p', '/层算式腔——12-10 清单 9 号未拍', []),
    ('两讫', re.compile('两讫'), 'p', '11-29 已拍退役，鬼市那句是漏网挂账（上轮报过未点）', []),
    ('借寿词条', re.compile('击杀借寿'), 'p', '与「击杀回N条命」两样写法——借寿是留过的专名，统一方向未拍', []),
    ('每杀灵力', re.compile('每杀灵力'), 'p', '贪婪咒句压缩（贪婪/硬直/厄运是你亲点的咒名，句子待顺）', []),
    ('妖怪', re.compile('妖怪'), 'p', '妖物/妖怪混用——统一方向未拍（画面多数叫妖物）', []),
    ('全角中点', re.compile('・'), 'p', '难度卡标题里的・算句读还是名内——未拍', []),
]


def scan_dot(s):
    return [m for m in re.finditer('·', s) if not DOT_OK.search(s[max(0, m.start() - 3):m.end() + 3])]


def main():
    dump = '--dump' in sys.argv
    viol, pend, total = {}, {}, 0
    ledger = []
    for p in sorted(glob.glob('js/**/*.js', recursive=True)):
        for ln, s in extract(p):
            if not CJK.search(s):
                continue
            total += 1
            ledger.append((p, ln, s))
            text = STRIP.sub('¤', s)
            for name, pat, lvl, msg, allow in RULES:
                if name == '句读中点':
                    hit = bool(scan_dot(text)) and not any(a in s for a in allow)
                else:
                    hit = bool(pat.search(text)) and not any(a in s for a in allow)
                if not hit:
                    continue
                bucket = viol if lvl == 'v' else pend
                bucket.setdefault(name, (msg, []))[1].append((p, ln, s))
    if dump:
        os.makedirs('out', exist_ok=True)
        with open('out/文案总账.txt', 'w', encoding='utf-8') as f:
            for p, ln, s in ledger:
                f.write(f'{p}:{ln}: {s}\n')
        print(f'总账已写 out/文案总账.txt（{total} 条含中文的玩家可见字符串）')
        return
    print(f'扫描 {total} 条玩家可见字符串\n')
    for title, bucket in (('【违例】已拍板的规矩被违反', viol), ('【待拍板】悬而未决的挂账', pend)):
        print(f'==== {title} ====')
        if not bucket:
            print('  （无）')
        for name, (msg, hits) in bucket.items():
            print(f'  ▸ {name}: {msg}')
            for p, ln, s in hits[:8]:
                print(f'      {p}:{ln}: {s[:60]}')
            if len(hits) > 8:
                print(f'      …还有 {len(hits) - 8} 处')
    print('\n用法提示：改完文案跑一遍本脚本；新冒出来的待拍板条目=以前没报过的，值得一报。')


main()
