"""Illustrations of the finished prints on a table, from the app's own film. Not photographs of real prints."""
import numpy as np
from PIL import Image, ImageFilter
rng = np.random.default_rng(4)
P = "teaser/"
W, H = 1920, 1080

def noise(w, h, sx, sy=None, seed=0):
    r = np.random.default_rng(seed); sy = sy or sx
    a = Image.fromarray(r.random((max(2, int(h / sy) + 2), max(2, int(w / sx) + 2))).astype("f4")).resize((w, h), Image.BICUBIC)
    a = np.asarray(a); return (a - a.min()) / (a.max() - a.min())
def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], "f4")
def ramp(d, stops):  # density 0..1 through a list of colors
    x = np.linspace(0, 1, len(stops)); c = np.stack([rgb(s) for s in stops])
    return np.stack([np.interp(d, x, c[:, k]) for k in range(3)], -1)
def grain(w, h, seed): return (noise(w, h, 2.2, seed=seed) - .5) * .5 + (noise(w, h, 7, seed=seed + 1) - .5) * .3 + (noise(w, h, 60, seed=seed + 2) - .5) * .3
def gray(name, size): return np.asarray(Image.open(P + name).convert("L").resize(size, Image.LANCZOS), "f4") / 255

def cyanotype():
    """After real prints: cloudy coating edges, blue washed into the whites, soft contact, tide marks."""
    iw, ih, m = 612, 792, 92; w, h = iw + 2 * m, ih + 2 * m
    film = np.ones((h, w), "f4"); film[m:m + ih, m:m + iw] = gray("film.jpg", (iw, ih))  # clear film lets light in: blue
    g = lambda a, r: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(r)), "f4") / 255
    lift = np.clip(noise(w, h, 210, seed=21) * 1.5 - .5, 0, 1)  # where the film stood off the paper, light crept under
    film = (g(film, .9) * (1 - lift) + g(film, 3.2) * lift)
    y, x = np.mgrid[0:h, 0:w].astype("f4")
    wx, wy = (noise(w, h, 55, seed=22) - .5) * 46, (noise(w, h, 55, seed=23) - .5) * 46  # the wet edge wanders
    near = np.minimum(np.minimum(y + wy, h - y + wy), np.minimum(x + wx, w - x + wx)) - 46
    near = near - 34 * np.clip(noise(w, h, 34, seed=24) - .55, 0, 1) * 2 - 10 * noise(w, h, 150, 5, 25)
    near = np.where(noise(w, h, 24, seed=26) > .83, near - 26, near)  # spots the brush missed
    coat = g(np.clip(near / 7 + .5, 0, 1), 1.6)
    rim = np.exp(-((near - 7) / 6) ** 2) * .16  # chemistry pools and dries darker along its edge
    wash = .84 + .16 * noise(w, h, 170, seed=27) + .07 * (noise(w, h, 300, 5, 28) - .5)
    d = film * coat * wash + rim * coat
    d += g(d, 5) * .07 + g(d, 22) * .10 + g(d, 70) * .05 * noise(w, h, 130, seed=29)  # blue that let go in the wash and settled in the whites
    tide = noise(w, h, 190, seed=30); d += np.exp(-((tide - .56) / .012) ** 2) * .07 * (near > -26) + np.exp(-((tide - .3) / .01) ** 2) * .05
    d = np.clip(d + grain(w, h, 17) * .09 * (.3 + d), 0, 1)
    c = ramp(d, ["#f1eee2", "#d3dfe3", "#9dbfd3", "#5c97bd", "#2a6da0", "#134f86", "#0c3a6b", "#0a2c55"])
    return c * (1 + grain(w, h, 18) * .08)[..., None]

def screenprint(ink, seed):
    iw, ih, m = 612, 792, 58; w, h = iw + 2 * m, ih + 2 * m
    a = np.zeros((h, w), "f4")
    g = Image.open(P + "screen.jpg").convert("RGB").resize((iw, ih), Image.LANCZOS); g = np.asarray(g, "f4")[..., 2] / 255
    a[m:m + ih, m:m + iw] = np.clip((.92 - g) / .62, 0, 1)
    lay = .9 + .1 * noise(w, h, 5, 240, seed) - .16 * np.clip(noise(w, h, 3, seed=seed + 1) - .82, 0, 1) * 5  # thin lines down the pull, pinholes
    a = np.clip(a * lay, 0, 1)[..., None]
    return (rgb("#f6f1e4") * (1 - a) + rgb(ink) * a) * (1 + grain(w, h, seed + 2) * .05)[..., None]

def transparency():
    film = gray("film.jpg", (612, 792)); rgba = np.zeros((792, 612, 4), "f4"); rgba[..., :3] = 18; rgba[..., 3] = (1 - film) * 238 + 12
    return Image.fromarray(rgba.astype("uint8"), "RGBA")

def table():
    y, x = np.mgrid[0:H, 0:W].astype("f4")
    c = rgb("#cfcabf") * (1 + (noise(W, H, 3, seed=40) - .5) * .05 + (noise(W, H, 500, 24, 41) - .5) * .07)[..., None]
    return c * (1.06 - .26 * np.hypot((x - 700) / W, (y - 300) / H))[..., None]

def lay(scene, sheet, cx, cy, deg, scale, lift=10):
    im = sheet if isinstance(sheet, Image.Image) else Image.fromarray(np.clip(sheet, 0, 255).astype("uint8")).convert("RGBA")
    im = im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS).rotate(deg, expand=True, resample=Image.BICUBIC)
    full = np.asarray(im)[..., 3]; shape = Image.fromarray(np.where(full > 8, 255, 0).astype("uint8")); at = (int(cx - im.width / 2), int(cy - im.height / 2))
    for blur, off, k in ((lift * 2.2, lift * 1.3, .26), (3, 2, .3)):
        sh = Image.new("L", scene.size); sh.paste(shape, (int(at[0] + off), int(at[1] + off * 1.2))); sh = sh.filter(ImageFilter.GaussianBlur(blur)).point(lambda v: int(v * k))
        scene.paste(Image.new("RGB", scene.size, "#1f1a12"), (0, 0), sh)
    scene.paste(im, at, im)

def light(scene):  # a window's slanted light and the shadow of leaves
    y, x = np.mgrid[0:H, 0:W].astype("f4"); u = x * .86 + y * .5
    bands = np.clip(np.sin(u / 118) * 2.2 + .9, 0, 1) * np.clip(1.25 - np.hypot(x - 820, y - 420) / 1250, 0, 1)
    leaf = np.clip((noise(W, H, 150, 60, 50) - .56) * 5, 0, 1)
    k = Image.fromarray(((bands * (1 - .55 * leaf)) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(22)); k = np.asarray(k, "f4")[..., None] / 255
    a = np.asarray(scene, "f4"); a = a * (.84 + .27 * k) + np.array([9, 5, -5]) * k
    return Image.fromarray(np.clip(a + rng.normal(0, 1.6, a.shape), 0, 255).astype("uint8"))

s = Image.fromarray(np.clip(table(), 0, 255).astype("uint8")); lay(s, transparency(), 560, 545, 3.2, 1.06, 4); lay(s, cyanotype(), 1310, 545, -2.6, 1.06, 9); light(s).save(P + "scene-cyanotype.jpg", quality=90)
s = Image.fromarray(np.clip(table(), 0, 255).astype("uint8"))
for ink, seed, cx, deg in (("#2459B8", 60, 470, 9), ("#1F8A4C", 70, 960, -1.5), ("#D8432B", 80, 1450, -8)): lay(s, screenprint(ink, seed), cx, 560 + abs(deg) * 5, deg, 1.0, 9)
light(s).save(P + "scene-screen.jpg", quality=90)

photo = Image.open("../public/samples/haru-and-me.jpg").convert("RGB").resize((600, 800), Image.LANCZOS); card = Image.new("RGB", (648, 848), "#fbfaf6"); card.paste(photo, (24, 24))
s = Image.fromarray(np.clip(table(), 0, 255).astype("uint8")); lay(s, card.convert("RGBA"), 580, 540, -3.4, 1.0, 8); lay(s, transparency(), 1340, 545, 2.4, 1.12, 4); light(s).save(P + "scene-photo.jpg", quality=90)

flat = lambda a: Image.fromarray(np.clip(a, 0, 255).astype("uint8"))
for name, sheet in (("print-cyanotype", flat(cyanotype())), ("print-screen", flat(screenprint("#1F8A4C", 70)))): sheet.resize((620, int(620 * sheet.height / sheet.width)), Image.LANCZOS).save(f"../public/samples/{name}.jpg", quality=82, optimize=True)
for src, name in (("film", "negative"), ("positive", "positive")): Image.open(P + src + ".jpg").convert("L").resize((510, 660), Image.LANCZOS).save(f"../public/samples/{name}.jpg", quality=80, optimize=True)
