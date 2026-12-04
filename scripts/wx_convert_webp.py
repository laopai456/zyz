# -*- coding: utf-8 -*-
# 模式人物图 webp -> png 转换（部分手机机型 wx.createImage 不认 webp，构建期统一转 png）
# 用法：python scripts/wx_convert_webp.py <src_dir> <dst_dir>
import sys, os
from PIL import Image

def main():
    src, dst = sys.argv[1], sys.argv[2]
    os.makedirs(dst, exist_ok=True)
    n = 0
    for name in sorted(os.listdir(src)):
        if not name.lower().endswith('.webp'):
            continue
        im = Image.open(os.path.join(src, name))
        out = os.path.splitext(name)[0] + '.png'
        im.save(os.path.join(dst, out), 'PNG')
        print('webp->png:', name, '->', out, im.size)
        n += 1
    print('converted:', n)

if __name__ == '__main__':
    main()
