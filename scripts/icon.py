# Renders the Sakto home-screen icons into public/: three fried fishballs on a bamboo skewer over fryer glow.
# Usage: python3 -I scripts/icon.py public   (needs numpy and Pillow; a dev tool, not part of the build)
import sys, numpy as np
from PIL import Image

N = 2048  # supersampled; downscaled at the end
y, x = np.mgrid[0:N, 0:N].astype(np.float32) / N  # x right, y down, 0..1

def hexc(h):
    h = h.lstrip("#"); return np.array([int(h[i:i+2], 16) / 255 for i in (0, 2, 4)], np.float32)
def sstep(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    return a * (1 - t[..., None]) + b * t[..., None]

rng = np.random.default_rng(7)
def vnoise(scale, seed):
    g = np.random.default_rng(seed).random((scale + 2, scale + 2)).astype(np.float32)
    fx, fy = x * scale, y * scale
    ix, iy = fx.astype(int), fy.astype(int)
    tx, ty = fx - ix, fy - iy
    tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    a, b, c, d = g[iy, ix], g[iy, ix + 1], g[iy + 1, ix], g[iy + 1, ix + 1]
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty

def render(content_scale=1.0):
    # map so content can shrink about the centre (maskable safe zone)
    cx = (x - 0.5) / content_scale + 0.5
    cy = (y - 0.5) / content_scale + 0.5

    # --- background: night street, warm fryer glow from below
    top, bot = hexc("#0f0710"), hexc("#2a1206")
    col = mix(top[None, None, :].repeat(N, 0).repeat(N, 1), bot, sstep(0.0, 1.0, y) ** 1.4)
    glow_d = np.sqrt(((x - 0.5) * 1.0) ** 2 + ((y - 1.02) * 1.35) ** 2)
    col += hexc("#ff7012") * (0.62 * np.exp(-(glow_d / 0.36) ** 2))[..., None]
    halo = np.sqrt((x - 0.5) ** 2 + (y - 0.46) ** 2)
    col += hexc("#ffb347") * (0.07 * np.exp(-(halo / 0.30) ** 2))[..., None]
    # festive bokeh: a few soft bulbs, like the cart's string lights, far behind
    for bx, by, br, bc, a in [(0.12, 0.16, 0.05, "#ffc861", 0.26), (0.30, 0.07, 0.035, "#ff8a4a", 0.2),
                              (0.86, 0.12, 0.045, "#ffd27a", 0.24), (0.93, 0.34, 0.03, "#ff7a5a", 0.18),
                              (0.07, 0.42, 0.03, "#ffb85a", 0.16)]:
        d = np.sqrt((x - bx) ** 2 + (y - by) ** 2)
        col += hexc(bc) * (a * sstep(br, br * 0.55, d))[..., None]

    # --- skewer axis: from lower left to upper right
    p0, p1 = np.array([0.24, 0.90]), np.array([0.735, 0.105])
    axis = (p1 - p0) / np.linalg.norm(p1 - p0)
    nrm = np.array([-axis[1], axis[0]])  # points up-left
    rx, ry = cx - p0[0], cy - p0[1]
    along = rx * axis[0] + ry * axis[1]
    across = rx * nrm[0] + ry * nrm[1]
    L = np.linalg.norm(p1 - p0)

    # stick: radius tapering to a sharp point at the top
    sw = 0.019
    tip_start = L - 0.085
    rad = np.where(along < tip_start, sw, sw * np.clip((L - along) / (L - tip_start), 0, 1))
    inside = (along > 0.0) & (along < L) & (np.abs(across) < rad)
    edge = sstep(rad, rad - 0.0025, np.abs(across)) * sstep(0.0, 0.004, along) * sstep(L, L - 0.002, along)
    u = np.clip(across / np.maximum(rad, 1e-4), -1, 1)
    shade = 0.55 + 0.45 * np.sqrt(np.clip(1 - u * u, 0, 1)) + 0.18 * u  # lit from upper left
    bamboo = mix(hexc("#6a4219")[None, None, :].repeat(N, 0).repeat(N, 1), hexc("#d9ad62"), np.clip((shade - 0.5) * 1.5, 0, 1))
    grain = 0.06 * (vnoise(220, 3) - 0.5)
    bamboo *= (1 + grain)[..., None]
    nodes = sstep(0.006, 0.0, np.abs(((along - 0.06) % 0.205) - 0.1025) - 0.0)  # node rings
    bamboo *= (1 - 0.25 * nodes)[..., None]
    # stick shadow on background (soft, offset down-right)
    sx, sy = cx - 0.012, cy - 0.02
    s_al = (sx - p0[0]) * axis[0] + (sy - p0[1]) * axis[1]
    s_ac = (sx - p0[0]) * nrm[0] + (sy - p0[1]) * nrm[1]
    sh = sstep(0.04, 0.0, np.abs(s_ac)) * ((s_al > 0) & (s_al < L))
    col *= (1 - 0.35 * sh)[..., None]
    col = mix(col, bamboo, edge)

    # --- fishballs: lit golden spheres with fried texture
    light = np.array([-0.55, -0.62, 0.56]); light /= np.linalg.norm(light)
    view = np.array([0, 0, 1.0])
    half = light + view; half /= np.linalg.norm(half)
    bump = vnoise(28, 11) * 0.7 + vnoise(70, 12) * 0.3
    blotch = sstep(0.45, 0.8, vnoise(16, 14))
    fine = vnoise(150, 15)
    balls = [(0.25, 0.126), (0.49, 0.128), (0.73, 0.125)]
    for i, (a_, r) in enumerate(balls):
        c = p0 + axis * a_
        dx, dy = (cx - c[0]) / r, (cy - c[1]) / r
        d2 = dx * dx + dy * dy
        # soft contact shadow on whatever is behind and below
        sd = np.sqrt(((cx - c[0] - 0.018) / (r * 1.1)) ** 2 + ((cy - c[1] - 0.028) / (r * 1.1)) ** 2)
        col *= (1 - 0.5 * sstep(1.2, 0.75, sd))[..., None]
        m = d2 < 1.0
        z = np.sqrt(np.clip(1 - d2, 0, 1))
        gx_ = (np.roll(bump, -3, 1) - np.roll(bump, 3, 1)) * 2.2
        gy_ = (np.roll(bump, -3, 0) - np.roll(bump, 3, 0)) * 2.2
        px_ = (np.roll(fine, -2, 1) - np.roll(fine, 2, 1)) * 3.0
        py_ = (np.roll(fine, -2, 0) - np.roll(fine, 2, 0)) * 3.0
        nx, ny, nz = dx + 0.10 * gx_ + 0.05 * px_, dy + 0.10 * gy_ + 0.05 * py_, z
        nl = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
        nx, ny, nz = nx / nl, ny / nl, nz / nl
        ndl = nx * light[0] + ny * light[1] + nz * light[2]
        diff = np.clip((ndl + 0.25) / 1.25, 0, 1) ** 1.3  # wrapped light: soft terminator
        ndh = np.clip(nx * half[0] + ny * half[1] + nz * half[2], 0, 1)
        spec = 0.22 * ndh ** 10 + 0.45 * ndh ** 60
        rim = (1 - z) ** 2.5 * sstep(-0.1, 0.9, dy)  # warm bounce from the oil below
        ao = 0.65 + 0.35 * z
        dark, mid, lit = hexc("#4e1d07"), hexc("#bd6a22"), hexc("#f6bb62")
        t1 = np.clip(diff * 1.6, 0, 1)
        t2 = np.clip(diff * 1.6 - 0.6, 0, 1)
        surf = mix(mix(dark[None, None, :].repeat(N, 0).repeat(N, 1), mid, t1), lit, t2)
        surf = mix(surf, surf * hexc("#a2521a") * 1.25, 0.35 * blotch)  # browner fried patches
        surf *= ao[..., None]
        surf += hexc("#ff7a1c") * (0.7 * rim)[..., None]
        surf += hexc("#fff3da") * spec[..., None]
        aa = sstep(1.0, 0.985, np.sqrt(d2))
        col = mix(col, surf, aa * m)

    # --- steam wisps rising off the top ball
    for k, (ox, ph, a) in enumerate([(0.60, 0.0, 0.2), (0.69, 1.7, 0.15), (0.53, 3.1, 0.11)]):
        sx_ = ox + 0.035 * np.sin(y * 22 + ph) + 0.015 * np.sin(y * 51 + ph * 2)
        w = 0.012 + 0.03 * (0.33 - y).clip(0, 1)
        wisp = sstep(w, 0.0, np.abs(x - sx_)) * sstep(0.17, 0.08, y) * sstep(0.0, 0.05, y)
        col += hexc("#fff1df") * (a * wisp)[..., None]

    # --- the "sakto" glint at the tip
    gx, gy = p1[0] - 0.005, p1[1] + 0.008
    gx, gy = (gx - 0.5) * content_scale + 0.5, (gy - 0.5) * content_scale + 0.5
    ddx, ddy = (x - gx), (y - gy)
    star = np.exp(-(np.abs(ddx) / 0.0035) - (np.abs(ddy) / 0.045)) + np.exp(-(np.abs(ddy) / 0.0035) - (np.abs(ddx) / 0.045))
    star += 1.2 * np.exp(-((ddx ** 2 + ddy ** 2) / 0.0004))
    col += hexc("#fff6dc") * (0.9 * np.clip(star, 0, 1.4))[..., None]

    # vignette
    v = np.sqrt((x - 0.5) ** 2 + (y - 0.5) ** 2)
    col *= (1 - 0.35 * sstep(0.45, 0.85, v))[..., None]
    # gentle filmic tone curve
    col = 1 - np.exp(-np.clip(col, 0, None) * 1.35)
    col = col / (1 - np.exp(-1.35))
    return Image.fromarray((np.clip(col, 0, 1) ** (1 / 1.05) * 255 + 0.5).astype(np.uint8), "RGB")

out = sys.argv[1]
full = render(1.0)
mask = render(0.84)  # keeps the art inside the 80% safe circle that launchers crop to
for name, img, size in [("apple-touch-icon.png", full, 180), ("icon-192.png", full, 192), ("icon-512.png", full, 512),
                        ("icon-maskable-512.png", mask, 512)]:
    img.resize((size, size), Image.LANCZOS).save(f"{out}/{name}", optimize=True)
print("ok")
