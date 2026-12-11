/**
 * One full-screen fragment shader draws the whole scene: the cart at night,
 * the pan of oil with rising bubbles, every fishball as a lit sphere, the
 * bamboo stick and the steam. One draw call per frame, no textures, no libraries.
 * Runs in the render worker where the browser allows it, otherwise on the page.
 */
import { KIKIAM_ASPECT, OIL_BOTTOM, OIL_TOP, STICK_X, WORLD_H, WORLD_W } from "./sim";
import {
  F_BALL_COUNT, F_BALL_SEEDS, F_BALLS, F_FESTIVE, F_GLOW, F_HEAT, F_RIPPLE, F_SPLASH, F_STACK, F_STACK_COUNT,
  F_STACK_SEEDS, F_TIME, F_TIP, MAX_BALLS, MAX_STACK, type Layout,
} from "./frame";

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2 uOrigin;
uniform float uScale;
uniform float uTime;
uniform float uHeat;
uniform float uTip;
uniform float uGlow;
uniform vec3 uRipple;
uniform float uSplash;
uniform float uFestive;
uniform vec4 uBalls[${MAX_BALLS}];
uniform float uBallSeed[${MAX_BALLS}];
uniform int uBallCount;
uniform vec4 uStack[${MAX_STACK}];
uniform float uStackSeed[${MAX_STACK}];
uniform int uStackCount;

const float W = ${WORLD_W.toFixed(1)};
const float OIL_TOP = ${OIL_TOP.toFixed(2)};
const float OIL_BOTTOM = ${OIL_BOTTOM.toFixed(2)};
const float STICK_X = ${STICK_X.toFixed(2)};
const float KIKIAM_LEN = ${(KIKIAM_ASPECT - 1).toFixed(2)};

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; }
  return v;
}

float surfaceY(float x) {
  return OIL_TOP + 0.05 * sin(x * 2.1 + uTime * 2.4) + 0.035 * sin(x * 4.7 - uTime * 3.1) * (0.6 + uHeat);
}

vec3 doneColor(float k) {
  vec3 raw = vec3(0.93, 0.86, 0.70);
  vec3 gold = vec3(0.88, 0.53, 0.15);
  vec3 burnt = vec3(0.17, 0.08, 0.04);
  vec3 c = mix(raw, gold, smoothstep(0.7, 1.02, k));
  c = mix(c, mix(gold, burnt, 0.35), smoothstep(1.72, 2.0, k));
  return mix(c, burnt, smoothstep(2.0, 2.4, k));
}

// Kwek-kwek: quail egg in bright orange batter.
vec3 kwekColor(float k) {
  vec3 raw = vec3(0.99, 0.66, 0.36);
  vec3 gold = vec3(0.96, 0.38, 0.07);
  vec3 burnt = vec3(0.2, 0.07, 0.03);
  vec3 c = mix(raw, gold, smoothstep(0.7, 1.02, k));
  c = mix(c, mix(gold, burnt, 0.35), smoothstep(1.72, 2.0, k));
  return mix(c, burnt, smoothstep(2.0, 2.4, k));
}

// Kikiam: pinkish grey-tan raw, deep reddish brown when done.
vec3 kikiamColor(float k) {
  vec3 raw = vec3(0.80, 0.63, 0.55);
  vec3 gold = vec3(0.56, 0.22, 0.09);
  vec3 burnt = vec3(0.12, 0.05, 0.03);
  vec3 c = mix(raw, gold, smoothstep(0.7, 1.02, k));
  c = mix(c, mix(gold, burnt, 0.4), smoothstep(1.72, 2.0, k));
  return mix(c, burnt, smoothstep(2.0, 2.4, k));
}

// A lit piece. The seed's integer part says the kind (0 fishball, 2 kwek-kwek, 4 kikiam).
// d is the offset from its centre, r its vertical radius; returns colour and coverage.
vec4 fishball(vec2 d, float r, float k, float seed, float px, float inOil) {
  float kind = floor(seed + 0.001);
  float kwek = step(1.5, kind) * step(kind, 3.5);
  float kik = step(3.5, kind);
  seed = fract(seed);
  d /= mix(vec2(1.0), vec2(0.9, 1.1), kwek);
  vec2 q = d / r;
  float cover, z, edge;
  vec3 n;
  if (kik > 0.5) {
    // Kikiam: a puffy spindle, plump in the middle and tapering to a point at each end,
    // its skin blistered from the oil. Each piece floats at its own slight tilt.
    float ang = (seed - 0.5) * 0.5;
    float ca = cos(ang), sa = sin(ang);
    vec2 pk = vec2(ca * d.x + sa * d.y, -sa * d.x + ca * d.y);
    float a = (1.0 + KIKIAM_LEN - 0.1) * r; // half length
    float u = clamp(pk.x / a, -1.0, 1.0);
    float au = abs(u);
    float base0 = max(1.0 - pow(au, 2.2), 0.0);
    float h = 0.74 * r * pow(base0, 0.85) * (1.0 + 0.06 * (noise(vec2(u * 3.0, seed * 17.0)) - 0.5));
    // slope of the outline, for the distance and the normal
    float hp = 0.74 * r * 0.85 * pow(max(base0, 1e-3), -0.15) * 2.2 * pow(max(au, 1e-3), 1.2) * sign(u) / a;
    float sd = (abs(pk.y) - h) / sqrt(1.0 + hp * hp);
    sd = max(sd, abs(pk.x) - a);
    cover = 1.0 - smoothstep(-px, px, sd);
    if (cover <= 0.0) return vec4(0.0);
    float t = clamp(pk.y / max(h, 1e-4), -1.0, 1.0);
    z = sqrt(max(0.0, 1.0 - t * t));
    vec3 nl = normalize(vec3(-hp * z, t, z));
    n = vec3(ca * nl.x - sa * nl.y, sa * nl.x + ca * nl.y, nl.z);
    edge = max(abs(t), au);
    q = pk / r;
    // Blistered fried skin: puffs all over, no regular pattern.
    float blister = noise(q * vec2(4.5, 7.0) + seed * 23.0) - 0.5;
    blister += 0.5 * (noise(q * 12.0 + seed * 7.0) - 0.5);
    n = normalize(n + vec3(blister * 0.5, blister * 0.4, 0.0));
  } else {
    float dist = length(d);
    cover = 1.0 - smoothstep(r - px, r + px, dist);
    if (cover <= 0.0) return vec4(0.0);
    z = sqrt(max(0.0, 1.0 - dot(q, q)));
    n = normalize(vec3(q, z));
    edge = length(q);
    // Fried, bumpy skin.
    float bump = noise(q * 7.0 + seed * 31.0) - 0.5;
    n = normalize(n + vec3(bump * 0.35, bump * 0.25, 0.0));
  }
  vec3 base = mix(mix(doneColor(k), kwekColor(k), kwek), kikiamColor(k), kik);
  // Kikiam fries unevenly: darker patches where the skin puffed.
  // Kikiam puffs as it fries: lighter, crisp blisters on a darker skin.
  float puff = kik * smoothstep(0.58, 0.72, 0.6 * noise(q * vec2(3.6, 5.5) + seed * 41.0) + 0.4 * noise(q * 9.0 + seed * 3.0)) * smoothstep(0.6, 1.1, k);
  base = mix(base, base * vec3(1.35, 1.25, 1.1) + vec3(0.06, 0.03, 0.0), puff * 0.7);
  base *= 0.9 + 0.2 * noise(q * 3.0 + seed * 11.0);
  vec3 L = normalize(vec3(-0.45, 0.75, 0.55));
  float diff = max(dot(n, L), 0.0);
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float gloss = mix(0.75, 0.25, smoothstep(1.9, 2.4, k));
  float spec = pow(max(dot(n, H), 0.0), 42.0) * gloss;
  float rim = pow(1.0 - z, 2.5);
  vec3 col = base * (0.28 + 0.85 * diff) + vec3(1.0, 0.92, 0.75) * spec;
  col += vec3(1.0, 0.55, 0.15) * rim * (0.25 + 0.35 * inOil);
  // About-to-burn warning: a faint dark crust creeping in from the edge.
  col *= 1.0 - 0.35 * smoothstep(1.6, 1.95, k) * smoothstep(0.4, 1.0, edge);
  return vec4(col, cover);
}

void main() {
  float px = 1.2 / uScale;
  vec2 p = (gl_FragCoord.xy - uOrigin) / uScale;
  float sy = surfaceY(p.x);
  bool inOil = p.y < sy && p.y > OIL_BOTTOM;

  // Night street behind the cart: dark violet sky, warm near the pan.
  vec3 col = mix(vec3(0.16, 0.08, 0.04), vec3(0.035, 0.03, 0.07), smoothstep(OIL_TOP + 0.6, ${WORLD_H.toFixed(1)}, p.y));
  // Out-of-focus street lights far behind: one soft disc per cell, a few colours, slow twinkle.
  if (p.y > OIL_TOP + 1.2 && p.y < 13.0) {
    vec2 g = p * vec2(1.1, 1.3);
    vec2 cell = floor(g);
    float h = hash(cell + 17.0);
    if (h < 0.5) {
      vec2 c = cell + 0.5 + 0.3 * (vec2(hash(cell + 3.0), hash(cell + 8.0)) - 0.5);
      float rad = 0.16 + 0.16 * hash(cell + 5.0);
      float disc = 1.0 - smoothstep(rad * 0.7, rad, length(g - c));
      vec3 tint = h < 0.2 ? vec3(1.0, 0.62, 0.3) : h < 0.33 ? vec3(0.45, 0.8, 0.85) : h < 0.42 ? vec3(1.0, 0.45, 0.55) : vec3(1.0, 0.86, 0.6);
      float tw = 0.7 + 0.3 * sin(uTime * (0.6 + h * 2.0) + h * 40.0);
      float fade = smoothstep(OIL_TOP + 1.2, OIL_TOP + 3.0, p.y) * (1.0 - smoothstep(12.0, 13.0, p.y));
      col += tint * disc * tw * fade * 0.16;
    }
  }
  // String of bulbs sagging across the cart: Christmas colours in season, plain warm white otherwise.
  float wy = 13.55 - 0.5 * (1.0 - pow((p.x - W * 0.5) / 5.2, 2.0));
  col = mix(col, vec3(0.02), (1.0 - smoothstep(0.0, px * 1.5, abs(p.y - wy))) * 0.9);
  for (int i = 0; i < 7; i++) {
    float bx = 0.75 + float(i) * 1.25;
    float by = 13.55 - 0.5 * (1.0 - pow((bx - W * 0.5) / 5.2, 2.0)) - 0.2;
    vec3 warm = vec3(1.0, 0.78, 0.42);
    vec3 bc = mix(warm, i % 3 == 0 ? warm : i % 3 == 1 ? vec3(1.0, 0.32, 0.22) : vec3(0.42, 0.95, 0.5), uFestive);
    float flick = i == 4 ? 0.65 + 0.35 * step(0.15, fract(sin(floor(uTime * 7.0)) * 91.7)) : 1.0;
    float bd = length((p - vec2(bx, by)) * vec2(1.0, 0.8));
    col += bc * (exp(-bd * 9.0) * 1.6 + exp(-bd * 1.8) * 0.12) * flick;
  }
  // Back splash of the cart: steel panels just above the oil.
  col += vec3(0.02) * step(0.5, fract(p.y * 0.9)) * step(p.y, sy + 2.2) * step(sy + 0.4, p.y);

  // Steam above the oil, thicker as it boils.
  if (p.y > sy) {
    float rise = p.y - sy;
    float s = fbm(vec2(p.x * 0.8, rise * 0.6 - uTime * 0.7));
    float steam = smoothstep(0.45, 0.85, s) * exp(-rise * 0.45) * (0.18 + 0.4 * uHeat);
    col += vec3(0.9, 0.85, 0.8) * steam;
  }

  // The pan: steel under and around the oil.
  if (p.y <= OIL_BOTTOM) {
    float lip = smoothstep(OIL_BOTTOM - 0.6, OIL_BOTTOM, p.y);
    col = mix(vec3(0.07, 0.07, 0.08), vec3(0.32, 0.3, 0.3), lip * 0.6 + 0.1 * noise(p * vec2(0.6, 12.0)));
    col += vec3(1.0, 0.5, 0.15) * 0.12 * smoothstep(OIL_BOTTOM - 1.2, OIL_BOTTOM, p.y);
  }

  if (inOil) {
    float depth = (sy - p.y) / (OIL_TOP - OIL_BOTTOM);
    vec3 oil = mix(vec3(0.85, 0.5, 0.1), vec3(0.32, 0.13, 0.02), depth);
    // Caustic shimmer and heat.
    float caus = fbm(p * 1.6 + vec2(uTime * 0.4, -uTime * 0.9));
    oil += vec3(1.0, 0.7, 0.3) * pow(caus, 3.0) * 0.6;
    // Rising bubbles: one column per cell, more of them as the oil heats.
    vec2 cell = vec2(floor(p.x * 2.4), 0.0);
    float h = hash(cell + 3.0);
    if (h < 0.35 + 0.6 * uHeat) {
      float speed = 1.2 + 1.8 * h + 1.5 * uHeat;
      float by = OIL_BOTTOM + mod(uTime * speed + h * 20.0, OIL_TOP - OIL_BOTTOM + 0.5);
      float bx = (cell.x + 0.3 + 0.4 * hash(cell + 9.0)) / 2.4 + 0.05 * sin(uTime * 6.0 + h * 40.0);
      float br = 0.05 + 0.06 * hash(cell + 5.0);
      float bd = length(p - vec2(bx, by));
      float ring = smoothstep(br, br - px, bd) - smoothstep(br * 0.6, br * 0.6 - px, bd);
      oil += vec3(1.0, 0.9, 0.6) * ring * 0.7;
    }
    // Aim guide: a faint warm column where the stick will go.
    float guide = exp(-pow((p.x - STICK_X) * 3.2, 2.0)) * 0.08;
    oil += vec3(1.0, 0.8, 0.5) * guide;
    // Ripple from the last skewer.
    float age = uTime - uRipple.z;
    if (age > 0.0 && age < 0.6) {
      float rd = length(p - uRipple.xy);
      float wave = exp(-pow((rd - age * 3.0) * 7.0, 2.0)) * (1.0 - age / 0.6);
      oil += vec3(1.0, 0.85, 0.5) * wave * 0.45;
    }
    col = oil;
  }

  // Surface highlight.
  float sl = 1.0 - smoothstep(0.0, 0.06, abs(p.y - sy));
  col += vec3(1.0, 0.78, 0.4) * sl * 0.5;

  // Oil splash where the stick breaks the surface: a few hot droplets on short arcs.
  float sa = uTime - uSplash;
  if (sa > 0.0 && sa < 0.5) {
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      float side = mod(fi, 2.0) * 2.0 - 1.0;
      float vx = side * (0.6 + 0.35 * fract(fi * 0.618 + 0.2) * 3.0);
      float vy = 3.2 + 1.6 * fract(fi * 0.381 + 0.5);
      vec2 dp = vec2(STICK_X + 0.1 * side + vx * sa, OIL_TOP + vy * sa - 9.0 * sa * sa);
      float dr = (0.07 - 0.03 * fract(fi * 0.73)) * (1.0 - sa * 1.4);
      float drop = 1.0 - smoothstep(dr - px, dr + px, length(p - dp));
      col = mix(col, vec3(1.0, 0.78, 0.38), drop * (1.0 - sa * 2.0) * step(OIL_TOP - 0.05, dp.y));
    }
  }

  // Fishballs in the oil, seen through a slight heat wobble.
  vec2 wob = vec2(0.03 * sin(p.y * 7.0 + uTime * 3.0), 0.02 * sin(p.x * 5.0 + uTime * 2.0));
  for (int i = 0; i < ${MAX_BALLS}; i++) {
    if (i >= uBallCount) break;
    vec4 b = uBalls[i];
    vec4 fb = fishball(p + wob - b.xy, b.z, b.w, uBallSeed[i], px, 1.0);
    if (fb.a > 0.0) {
      vec3 tinted = mix(fb.rgb, fb.rgb * vec3(1.05, 0.8, 0.5), 0.35);
      col = mix(col, tinted, fb.a);
    }
  }

  // The bamboo stick, from its tip up and off screen.
  float sw = 0.085;
  float taper = clamp((p.y - uTip) / 0.45, 0.0, 1.0);
  float halfW = mix(0.012, sw, taper);
  float sd = abs(p.x - STICK_X) - halfW;
  if (p.y > uTip && sd < px) {
    float a = 1.0 - smoothstep(-px, px, sd);
    float u = (p.x - STICK_X) / sw;
    vec3 bamboo = vec3(0.86, 0.74, 0.5) * (0.75 + 0.35 * (1.0 - u * u)) - 0.08 * step(0.92, fract(p.y * 0.55));
    if (p.y < sy) bamboo = mix(bamboo, bamboo * vec3(1.0, 0.75, 0.4), 0.45);
    col = mix(col, bamboo, a);
  }

  // Pieces already on the stick.
  for (int i = 0; i < ${MAX_STACK}; i++) {
    if (i >= uStackCount) break;
    vec4 b = uStack[i];
    vec4 fb = fishball(p - b.xy, b.z, b.w, uStackSeed[i], px, b.y < sy ? 1.0 : 0.0);
    if (fb.a > 0.0) {
      vec3 c = fb.rgb + vec3(1.0, 0.8, 0.4) * uGlow * 0.35 * fb.a;
      col = mix(col, c, fb.a);
    }
  }

  // Dark side walls outside the 9-unit play width on wide screens.
  float side = max(-p.x, p.x - W);
  col *= 1.0 - 0.75 * smoothstep(0.0, 0.4, side);
  // Gentle film grain.
  col += (hash(gl_FragCoord.xy + uTime) - 0.5) * 0.015;
  outColor = vec4(pow(max(col, 0.0), vec3(0.95)), 1.0);
}
`;

export class GLScene {
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private lay: Layout = { scale: 1, originX: 0, originY: 0, width: 1, height: 1 };
  /** True when the browser draws WebGL on the CPU (no usable GPU), as on test servers and some old phones. */
  readonly software: boolean;

  constructor(private canvas: HTMLCanvasElement | OffscreenCanvas) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error("WebGL2 is not available");
    this.gl = gl;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
    this.software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
    this.prog = this.build();
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const name of [
      "uOrigin", "uScale", "uTime", "uHeat", "uTip", "uGlow", "uRipple", "uSplash", "uFestive",
      "uBalls", "uBallSeed", "uBallCount", "uStack", "uStackSeed", "uStackCount",
    ]) {
      this.u[name] = gl.getUniformLocation(this.prog, name);
    }
  }

  private build(): WebGLProgram {
    const gl = this.gl;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader error");
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link error");
    gl.useProgram(prog);
    return prog;
  }

  resize(lay: Layout): void {
    this.lay = lay;
    this.canvas.width = lay.width;
    this.canvas.height = lay.height;
    this.gl.viewport(0, 0, lay.width, lay.height);
  }

  /** Draw one packed frame (see frame.ts). */
  draw(f: Float32Array): void {
    const gl = this.gl;
    const u = this.u;
    gl.uniform2f(u.uOrigin!, this.lay.originX, this.lay.originY);
    gl.uniform1f(u.uScale!, this.lay.scale);
    gl.uniform1f(u.uTime!, f[F_TIME]!);
    gl.uniform1f(u.uHeat!, f[F_HEAT]!);
    gl.uniform1f(u.uTip!, f[F_TIP]!);
    gl.uniform1f(u.uGlow!, f[F_GLOW]!);
    gl.uniform3f(u.uRipple!, f[F_RIPPLE]!, f[F_RIPPLE + 1]!, f[F_RIPPLE + 2]!);
    gl.uniform1f(u.uSplash!, f[F_SPLASH]!);
    gl.uniform1f(u.uFestive!, f[F_FESTIVE]!);
    gl.uniform4fv(u.uBalls!, f, F_BALLS, MAX_BALLS * 4);
    gl.uniform1fv(u.uBallSeed!, f, F_BALL_SEEDS, MAX_BALLS);
    gl.uniform1i(u.uBallCount!, f[F_BALL_COUNT]!);
    gl.uniform4fv(u.uStack!, f, F_STACK, MAX_STACK * 4);
    gl.uniform1fv(u.uStackSeed!, f, F_STACK_SEEDS, MAX_STACK);
    gl.uniform1i(u.uStackCount!, f[F_STACK_COUNT]!);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
