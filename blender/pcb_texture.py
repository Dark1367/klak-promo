"""Рисует текстуру платы: дорожки, площадки свитчей, подписи. python blender/pcb_texture.py"""
import json, random, math
from PIL import Image, ImageDraw, ImageFont
W, H, SS = 2048, 824, 2
random.seed(75)
P = json.load(open('blender/keys.json'))
im = Image.new('RGB', (W*SS, H*SS), (17, 21, 20)); d = ImageDraw.Draw(im)
px = lambda x, y: ((x + 15.55) / 31.1 * W * SS, (6.25 - y) / 12.5 * H * SS)
U = W * SS / 31.1
F = lambda s: ImageFont.truetype('/usr/share/fonts/opentype/inter/InterDisplay-SemiBold.otf', int(s * U))
trace, pad, silk = (30, 40, 36), (186, 142, 74), (150, 158, 150)
# дорожки: от каждого свитча к контроллеру, повороты под 45 градусов
for c, x, y in P:
    for k in (-.38, .25):
        x0, y0 = x + k, y + .4
        lane = 4.95 + (sum(map(ord, c)) * 7 % 40) / 45
        run = min(.6, abs(lane - y0)); s = 1 if x0 < -3.2 else -1
        pts = [(x0, y0), (x0, lane - run), (x0 + s * run, lane), (-3.2 + (sum(map(ord, c)) % 9 - 4) * .09, lane)]
        d.line([px(*p) for p in pts], fill=trace, width=int(.055 * U), joint='curve')
rows = sorted({round(p[2], 2) for p in P})
for r in rows:
    d.line([px(-15.2, r - .72), px(15.2, r - .72)], fill=trace, width=int(.075 * U))
for i, (c, x, y) in enumerate(P):
    d.rounded_rectangle([*px(x - .78, y + .78), *px(x + .78, y - .78)], radius=.1 * U, outline=(58, 68, 62), width=int(.025 * U))
    for dx, dy, r in ((-.381, .254, .12), (.254, .508, .12), (-.508, 0, .11), (.508, 0, .11), (0, 0, .28)):
        a, b = px(x + dx, y + dy); q = r * U
        d.ellipse([a - q, b - q, a + q, b + q], fill=pad if r < .2 else (24, 30, 28), outline=pad, width=int(.03 * U))
        q *= .5
        if r < .2: d.ellipse([a - q, b - q, a + q, b + q], fill=(8, 9, 9))
    d.rounded_rectangle([*px(x - .2, y - .40), *px(x + .2, y - .60)], radius=.03 * U, fill=(214, 218, 208))   # светодиод
    d.text(px(x - .70, y - .52), f'SW{i + 1:02d}', font=F(.17), fill=silk)
d.text(px(-.95, -4.4), 'KLAK 75 PRO', font=F(.5), fill=(200, 255, 61))
d.text(px(-8.1, -4.6), 'HOT-SWAP  5-PIN', font=F(.24), fill=silk)
im.resize((W, H), Image.LANCZOS).save('public/textures/pcb.webp', quality=86, method=6)
