# -*- coding: utf-8 -*-
# 【2026-12-04 退役】logo字样「融合不了」用户拍回退原字体标题；脚本留档，捡回logo案时直接重跑即可
# 开屏标题 logo 加工（用户供设计稿 → assets/ui/title_logo.png）
# 用法: python scripts/make_title_logo.py [输入png] [输出png]
# 管线: ①抹右下水印区 ②alpha中值滤波去飞点毛刺 ③腐蚀2px+归一化卷积补色=去黑灰污染边
#       ④alpha高斯平滑=去毛边 ⑤裁内容bbox ⑥LANCZOS缩到输出宽 ⑦正式件+夜空底预览件(_preview.png,不入库)
import sys, os
import numpy as np
from PIL import Image, ImageFilter

SRC = sys.argv[1] if len(sys.argv) > 1 else r'C:\Users\w\Desktop\修仙字体设计(1).png'
DST = sys.argv[2] if len(sys.argv) > 2 else os.path.join('assets', 'ui', 'title_logo.png')
OUT_W = 420                       # 显示宽约186逻辑px的2倍+余量，高分屏不糊

im = Image.open(SRC).convert('RGBA')
a = np.array(im)
h, w = a.shape[:2]

# ① 水印区（右下角孤立小块）：整片 alpha 清零
a[int(h * 0.93):, int(w * 0.78):, 3] = 0

al = Image.fromarray(a[..., 3])

# ② 中值滤波：孤点/毛刺飞点清掉（大形状不变）
al = al.filter(ImageFilter.MedianFilter(5))

# ③ 腐蚀 2px 去污染环 + ④ 高斯平滑去毛边
al_e = al.filter(ImageFilter.MinFilter(5))
al_s = al_e.filter(ImageFilter.GaussianBlur(2.2))
alpha = np.array(al_s)

# 归一化卷积补色：边缘半透明像素的颜色取纯内部色的加权均值，黑灰污染边不再上屏
rgb = a[..., :3].astype(np.float64)
m = (np.array(al_e) > 128).astype(np.float64)

def nconv(ch, m, rad=6):
    gi = Image.fromarray(np.clip(ch, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rad))
    gm = Image.fromarray(np.clip(m * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rad))
    num = np.array(gi).astype(np.float64)
    den = np.array(gm).astype(np.float64) / 255.0
    return num / np.maximum(den, 1e-4), den

fills, den = [], None
for c in range(3):
    f, den = nconv(rgb[..., c], m)
    fills.append(f)
fill = np.stack(fills, axis=-1)
have = den > 1e-3
out_rgb = np.where(have[..., None], fill, rgb)

out = np.dstack([np.clip(out_rgb, 0, 255).astype(np.uint8), np.clip(alpha, 0, 255).astype(np.uint8)])
img = Image.fromarray(out, 'RGBA')

# ⑤ 裁内容 bbox（留 8px 余量）
ys, xs = np.nonzero(np.array(img)[..., 3] > 12)
x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
pad = 8
img = img.crop((max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + pad), min(h, y1 + pad)))

# ⑥ 缩放到输出宽
r = OUT_W / img.width
img = img.resize((OUT_W, round(img.height * r)), Image.LANCZOS)

# ⑧ 收边（12-04 匾额案定稿）：字上匾不再碰天空，要的就是干净剪影——颜色零改动，只留 0.8px 抗锯齿羽化
arr = np.array(img).astype(np.float64)
al_f = Image.fromarray(arr[..., 3].astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
rgb = arr[..., :3]
img = Image.fromarray(np.dstack([np.clip(rgb, 0, 255).astype(np.uint8), np.array(al_f).astype(np.uint8)]), 'RGBA')

os.makedirs(os.path.dirname(DST), exist_ok=True)
img.save(DST)
print('logo ->', DST, img.size, os.path.getsize(DST), 'bytes')

# ⑦ 预览：夜空底合成一张（_preview.png 在 .gitignore 里，不入库）
W, H = 360, 640
top = np.array([26, 34, 68]); bot = np.array([16, 20, 42])
gy = np.linspace(0, 1, H)[:, None, None]
grad = (top[None, None, :] * (1 - gy) + bot[None, None, :] * gy).astype(np.uint8)
bg = Image.fromarray(np.repeat(grad, W, axis=1), 'RGB').convert('RGBA')
lw = 186
lh = round(lw * img.height / img.width)
lg = img.resize((lw, lh), Image.LANCZOS)
bg.alpha_composite(lg, ((W - lw) // 2, 20))
bg.convert('RGB').save('_preview.png')
print('preview -> _preview.png')
