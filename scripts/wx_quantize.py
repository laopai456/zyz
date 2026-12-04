# -*- coding: utf-8 -*-
# PNG 压缩兜底：256 色自适应量化（pngquant 缺席时用），原位覆盖
# 用法：python scripts/wx_quantize.py <dir1> [dir2 ...]
import sys, os
from PIL import Image

def quantize_file(path):
    im = Image.open(path)
    before = os.path.getsize(path)
    if im.mode == 'RGB' or (im.mode == 'P' and 'transparency' not in im.info):
        q = im.convert('RGB').quantize(256, method=Image.MEDIANCUT)
    else:
        q = im.convert('RGBA').quantize(256, method=Image.FASTOCTREE)  # 保 alpha
    q.save(path, 'PNG', optimize=True)
    after = os.path.getsize(path)
    return before, after

def main():
    total_before = total_after = 0
    n = 0
    for d in sys.argv[1:]:
        for root, _dirs, files in os.walk(d):
            for name in files:
                if not name.lower().endswith('.png'):
                    continue
                p = os.path.join(root, name)
                try:
                    b, a = quantize_file(p)
                    total_before += b
                    total_after += a
                    n += 1
                except Exception as e:
                    print('skip', p, e)
    print(f'quantized: {n} files, {total_before} -> {total_after} bytes ({100 - total_after * 100 // max(1, total_before)}% saved)')

if __name__ == '__main__':
    main()
