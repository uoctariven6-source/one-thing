#!/usr/bin/env python3
"""ONE THING PWA 아이콘 생성 (틸드/네온 없이 각진 모노크롬 + 테라코타 점 하나)."""
from PIL import Image, ImageDraw
import os

OUT = '/workspace/one-thing/public/icons'
os.makedirs(OUT, exist_ok=True)

INK = (17, 17, 17, 255)
PAPER = (246, 246, 243, 255)
ACCENT = (217, 132, 99, 255)  # #D98463 — 어두운 바탕 위의 절제된 포인트


def draw_icon(size, maskable=False):
    S = 4
    W = size * S
    img = Image.new('RGBA', (W, W), INK if maskable else (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if not maskable:
        r = int(W * 0.10)
        mask = Image.new('L', (W, W), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, W - 1, W - 1], radius=r, fill=255)
        bg = Image.new('RGBA', (W, W), INK)
        img.paste(bg, (0, 0), mask)
    # 글리프: 정사각 테두리 + 가운데 세로선 + 가운데 점(하나)
    scale = 0.78 if maskable else 1.0
    off = (1 - scale) / 2

    def pt(x, y):
        return ((x / 100.0 * scale + off) * W, (y / 100.0 * scale + off) * W)

    lw = max(2, int(W * (0.022 if maskable else 0.026)))
    x0, y0, x1, y1 = 24, 24, 76, 76
    p0, p1 = pt(x0, y0), pt(x1, y1)
    d.rectangle([p0[0], p0[1], p1[0], p1[1]], outline=PAPER, width=lw)
    cx, _ = pt(50, 0)
    top, bot = pt(50, 34)[1], pt(50, 66)[1]
    d.line([(cx, top), (cx, bot)], fill=PAPER, width=lw)
    dot = W * (0.075 if maskable else 0.085)
    cy = pt(50, 50)[1]
    d.rectangle([cx - dot / 2, cy - dot / 2, cx + dot / 2, cy + dot / 2], fill=ACCENT)
    return img.resize((size, size), Image.LANCZOS)


for sz in (180, 192, 512):
    draw_icon(sz, False).save(os.path.join(OUT, f'icon-{sz}.png'))
draw_icon(512, True).save(os.path.join(OUT, 'icon-maskable-512.png'))
print('icons written to', OUT)
