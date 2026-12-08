/* eslint-disable */
// Stepped Gradient Discs — Originkit

// Delivered by Originkit · stack: nextjs
"use client"

/**
 * PeonyRipple — stacked paper discs rippling outward over an off-centre,
 * electric gradient: a lavender wash running up to a cyan corner, pink along
 * the right edge, navy down the left, and a small red-orange core. No type;
 * the poster's lettering is left out on purpose.
 *
 * Refined from the user's SteppedGradientDiscs and refit to Attitude's
 * "Gradient Studies 47 — Attention" poster:
 *  - The colour is one frame-sized field that runs across the rings (anchors
 *    fit to the poster's pixels), not a target centred on the rings.
 *  - Each band is a sawtooth: darkest against the edge of the disc above it,
 *    brightening to its own outer edge, with a coloured (squared, never grey)
 *    shadow — the poster's paper relief.
 *  - Grain is a baked, clumped film-grain texture locked to the screen in CSS
 *    pixels. It never moves, so Speed no longer speeds it up.
 *  - The logo option is gone, as asked.
 */
import { useEffect, useRef, type CSSProperties } from "react"

// ── colour parsing ──────────────────────────────────────────────────────────

type RGB = [number, number, number]

const COLOR_CACHE = new Map<string, RGB | null>()

function parseColor(input: string | undefined, fallback: RGB): RGB {
    if (typeof input !== "string") return fallback
    let hit = COLOR_CACHE.get(input)
    if (hit === undefined) {
        hit = parseColorRaw(input)
        COLOR_CACHE.set(input, hit)
    }
    return hit ?? fallback
}

function parseColorRaw(raw: string): RGB | null {
    let s = raw.trim()
    // Framer colour tokens arrive as var(--token, <colour>).
    const v = /^var\(\s*--[^,]+,\s*(.+)\)$/.exec(s)
    if (v) s = v[1].trim()
    if (s[0] === "#") {
        const h = s.slice(1)
        const x = (a: string) => parseInt(a, 16) / 255
        let out: RGB
        if (h.length === 3 || h.length === 4) out = [x(h[0] + h[0]), x(h[1] + h[1]), x(h[2] + h[2])]
        else if (h.length === 6 || h.length === 8) out = [x(h.slice(0, 2)), x(h.slice(2, 4)), x(h.slice(4, 6))]
        else return null
        return out.every(Number.isFinite) ? out : null
    }
    const m = /^(rgba?|hsla?)\(([^)]*)\)$/i.exec(s)
    if (!m) return null
    const parts = m[2].split(/[\s,/]+/).filter(Boolean)
    if (parts.length < 3) return null
    const num = (p: string, scale: number) => (p.endsWith("%") ? (parseFloat(p) / 100) * scale : parseFloat(p))
    let rgb: RGB
    if (m[1].toLowerCase().startsWith("rgb")) {
        rgb = [num(parts[0], 255) / 255, num(parts[1], 255) / 255, num(parts[2], 255) / 255]
    } else {
        const hh = (((parseFloat(parts[0]) % 360) + 360) % 360) / 360
        const ss = num(parts[1], 1)
        const ll = num(parts[2], 1)
        const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss
        const p = 2 * ll - q
        const f = (t: number) => {
            t = (t + 1) % 1
            if (t < 1 / 6) return p + (q - p) * 6 * t
            if (t < 1 / 2) return q
            if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
            return p
        }
        rgb = [f(hh + 1 / 3), f(hh), f(hh - 1 / 3)]
    }
    return rgb.every(Number.isFinite) ? (rgb.map((c) => Math.min(1, Math.max(0, c))) as RGB) : null
}

// ── defaults ────────────────────────────────────────────────────────────────

/** The poster's numbers. Every Advanced field defaults to one of these. */
const DEFAULT_ADVANCED = {
    centerX: 50,
    centerY: 50,
    ringGap: 50,
    gapGrowth: 0,
    cycleMs: 2400,
    shadowWidth: 100,
    rim: 5,
    rimWidth: 6,
    birth: 60,
    pinkColor: "#FF67FE",
    magentaColor: "#F909FF",
    outerColor: "#3314B2",
    hotX: 44,
    hotY: 55,
    hotSize: 8,
    hotStrength: 90,
    breathe: 15,
    breatheMs: 7200,
    washColor: "#FFE7F9",
    wash: 70,
    washWidth: 15,
    cyanColor: "#50FFF8",
    cyan: 90,
    edgePinkColor: "#FFE7F9",
    edgePink: 75,
    glowColor: "#FF95F0",
    glow: 80,
    cornerColor: "#0E448F",
    corner: 60,
    leftShade: 60,
    saturation: 100,
    pull: 4,
    pointerGlow: 15,
    dome: 30,
    tapRipple: 60,
    grain: 14,
    vignette: 0,
}

const DEFAULT_PLACEMENT = { x: 0, y: 0, angle: 0, tilt: 0 }

const DEFAULTS = {
    background: "#0B4A90",
    baseColor: "#1000FF",
    accentColor: "#FF891D",
    depth: 60,
    scale: 106,
    hover: 100,
    speed: 50,
}

// ── geometry ────────────────────────────────────────────────────────────────

/** The reference frame (the intrinsic size). The composition is contained in it. */
const REF_ASPECT = 1200 / 800
/**
 * Ring Gap is in thousandths of the poster's width, which is 1.4
 * composition heights (the poster is 1000 × 714). Keeps the Advanced
 * numbers in the units they were first tuned in.
 */
const U = 1.4
/** The poster's first ring edge sits 1.48 gaps out from the centre. */
const RING_PHASE = 0.48
/** Lens distance for Tilt, in composition heights. */
const TILT_D = 2.2
/**
 * Past this radius (the reference frame's corner) the colour field eases
 * out radially toward its own outer colours instead of ending in hard
 * seams, so a zoom-out or a tall frame keeps going smoothly.
 */
const FIELD_R0 = 0.9
const FIELD_K = 0.35
/** Default amounts: at these the anchors weigh exactly what the fit gave. */
const AMOUNT_REF = { leftShade: 60, corner: 60, wash: 70, cyan: 90, edgePink: 75, glow: 80, hotStrength: 90 }

/**
 * Colour anchors, fit to the poster's pixels: [x, y, σ, log weight], with
 * x, y, σ in composition heights from the frame centre (x ±0.75, y ±0.5,
 * y down). Each one is painted by one colour control; the field blends
 * them by Gaussian weight.
 */
type Anchor = readonly [x: number, y: number, sigma: number, logWeight: number]
const ANCHOR: Record<string, Anchor> = {
    background: [-0.527, -0.07, 0.204, -0.454],
    corner: [-0.414, -0.464, 0.292, -0.851],
    outer: [-0.373, 0.388, 0.286, -2.292],
    base: [0.362, 0.573, 0.389, -1.299],
    baseRight: [0.567, 0.262, 0.19, 1.337],
    magenta: [-0.182, -0.123, 0.303, 0.042],
    pink: [0.346, 0.05, 0.264, 0.188],
    wash: [0.179, -0.153, 0.174, 1.566],
    cyan: [0.15, -0.316, 0.255, -0.591],
    edgePink: [0.562, 0.106, 0.186, 1.908],
    glow: [-0.309, -0.313, 0.141, 0.518],
}
/** Hot core at the Hot X / Hot Y defaults and Hot Size 8: σ and log weight. */
const HOT_SIGMA = 0.131
const HOT_LOGW = 0.494
/** A soft peach skirt below the hot core: offset from it, σ, log weight. Follows Hot X/Y/Size/Strength. */
const SKIRT_ANCHOR: Anchor = [0.023, 0.162, 0.183, -1.659]
const SKIRT: RGB = [0.98, 0.757, 0.62]
/**
 * Sawtooth shading, fit to the poster: colour^(1 + A·h) · (1 − B·h),
 * h = (1 − f)^P, at Depth 30. The power deepens saturation the way the
 * poster's coloured shadows do; B < 0 lifts it a hair at the very edge.
 */
const SHADE_A = 1.012
const SHADE_B = -0.036
const SHADE_P = 1.194
const N_ANCHORS = 13

/** Film grain: a baked tile, one texel per CSS pixel, locked to the screen. */
const GRAIN_N = 256
const GRAIN_CSS_PX = 1
const GRAIN_STORE = 36
/** Grain at 100%: luminance σ in midtones. 14% gives the poster's ≈5/255. */
const GRAIN_FULL = 0.12

/** The colour field is drawn at 1/FIELD_DIV resolution per axis, then upsampled. */
const FIELD_DIV = 4

/** Seconds a tap's ripple keeps travelling through the discs. */
const PRESS_LIFE = 2.5

/** Device pixels drawn at most, whatever the frame and DPR. */
const MAX_PX = 4_200_000
const QUALITY_FLOOR = 0.6

// ── props ───────────────────────────────────────────────────────────────────

export interface PeonyRipplePlacement {
    x: number
    y: number
    angle: number
    tilt: number
}

export interface PeonyRippleProps {
    /** Ground the gradient falls back to; also paints the navy down the left edge. */
    background?: string
    /** Violet across the lower half. */
    baseColor?: string
    /** The small hot core. */
    accentColor?: string
    /** Strength of each disc's shadow on the one below, %. */
    depth?: number
    /** How big the rings and gradient draw, %. Below 100 the field keeps going. */
    scale?: number
    placement?: Partial<PeonyRipplePlacement>
    /** How strongly the rings lean toward, and light under, the pointer, %. */
    hover?: number
    /** How fast the rings travel outward. Grain does not move. */
    speed?: number
    advanced?: Partial<typeof DEFAULT_ADVANCED>
    style?: CSSProperties
}

// ── grain ───────────────────────────────────────────────────────────────────

/**
 * Clumped film grain: fine Gaussian noise plus a 3×3-blurred second field,
 * so grains gather into small clusters the way silver does, with a faint
 * independent chroma channel. R = luminance grain, G = chroma grain, both
 * unit σ stored as 128 ± GRAIN_STORE. Seeded, so every load is the same.
 */
function bakeGrain(): Uint8Array {
    let seed = 0x2f6b9e13
    const rnd = () => {
        seed = (seed + 0x6d2b79f5) | 0
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(6.283185307 * rnd())
    const N = GRAIN_N
    const fine = new Float32Array(N * N)
    const coarse = new Float32Array(N * N)
    const chroma = new Float32Array(N * N)
    for (let i = 0; i < N * N; i++) {
        fine[i] = gauss()
        coarse[i] = gauss()
        chroma[i] = gauss()
    }
    const out = new Uint8Array(N * N * 4)
    const store = (v: number) => Math.max(0, Math.min(255, Math.round(128 + v * GRAIN_STORE)))
    for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
            let clump = 0
            for (let dy = -1; dy <= 1; dy++)
                for (let dx = -1; dx <= 1; dx++) clump += coarse[((y + dy + N) % N) * N + ((x + dx + N) % N)]
            // Nine unit-σ samples sum to σ 3; 0.8² + 0.6² = 1 keeps the mix at unit σ.
            const i = y * N + x
            out[i * 4] = store(0.8 * fine[i] + 0.6 * (clump / 3))
            out[i * 4 + 1] = store(chroma[i])
            out[i * 4 + 2] = 128
            out[i * 4 + 3] = 255
        }
    }
    return out
}

// ── shaders ─────────────────────────────────────────────────────────────────

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
#define N ${N_ANCHORS}
const float U = ${U.toFixed(4)};
const float PHASE = ${RING_PHASE.toFixed(4)};
const float TILT_D = ${TILT_D.toFixed(4)};
uniform vec2 uRes;      // drawing buffer, px
uniform float uS;       // composition height, buffer px
uniform float uPx;      // buffer px per CSS px
uniform vec2 uOffset;   // Placement offset, buffer px, y down
uniform vec4 uRot;      // cos/sin Angle, cos/sin Tilt
uniform float uScale;
uniform vec2 uCenter;   // ring centre, composition units, y down
uniform vec2 uMouse;    // pointer, buffer px, y down
uniform float uHover;   // pointer presence x Hover
uniform float uTime;
uniform float uGap;
uniform float uGrow;
uniform float uCycle;
uniform float uShadowW;
uniform float uRim;
uniform float uRimW;
uniform float uBirth;
uniform vec3 uShade;    // A, B (x Depth), P
uniform vec4 uAnc[N];   // centre xy, 1/sigma^2, log weight
uniform vec3 uCol[N];
uniform vec3 uGlowCol;
uniform float uSat;
uniform float uPull;
uniform float uPGlow;
uniform float uDome;    // paper dome under the pointer, x presence x Hover
uniform vec4 uPress;    // tap point (buffer px, y down), age s, amount
uniform float uGrain;
uniform float uVig;
uniform sampler2D uGrainTex;
uniform float uPass;    // 0: colour field into the low-res target, 1: final
uniform vec2 uFieldK;   // full-res px per field texel
uniform sampler2D uField;
out vec4 outColor;

// Screen -> scene. Placement turns about the ring centre (Angle, then the
// Tilt lens) and the offsets apply last; Scale zooms about the frame centre.
vec2 toWorld(vec2 px) {
    vec2 q = (px - 0.5 * uRes - uOffset) / uS - uCenter * uScale;
    q = vec2(uRot.x * q.x + uRot.y * q.y, -uRot.y * q.x + uRot.x * q.y);
    float y = q.y * TILT_D / max(TILT_D * uRot.z + q.y * uRot.w, 1e-3);
    q = vec2(q.x * (TILT_D - y * uRot.w) / TILT_D, y);
    return q / uScale + uCenter;
}

// Normalised Gaussian blend of the anchors (log-sum-exp, so a far zoom-out
// settles on the nearest anchor instead of underflowing to black).
vec3 field(vec2 p) {
    float r = length(p);
    float soft = 1.0;
    if (r > ${FIELD_R0.toFixed(3)}) {
        float e = r - ${FIELD_R0.toFixed(3)};
        p *= (${FIELD_R0.toFixed(3)} + e / (1.0 + e / ${FIELD_K.toFixed(3)})) / r;
        // Widen every anchor with distance too, so the outer field melts
        // into broad washes instead of sharpening into pie wedges.
        soft = 1.0 / (1.0 + e / ${FIELD_K.toFixed(3)});
        soft *= soft;
    }
    float lw[N];
    float m = -1e30;
    for (int i = 0; i < N; i++) {
        vec2 q = p - uAnc[i].xy;
        lw[i] = uAnc[i].w - dot(q, q) * uAnc[i].z * soft;
        m = max(m, lw[i]);
    }
    vec3 acc = vec3(0.0);
    float ws = 0.0;
    for (int i = 0; i < N; i++) {
        float w = exp(lw[i] - m);
        acc += w * uCol[i];
        ws += w;
    }
    return acc / ws;
}

// The paper stack domes up under the pointer like a fingertip pressing
// from below: the scene is magnified about the pointer, so the discs there
// spread apart and the colour bends with them. Monotonic while uDome < 1.
vec2 dome(vec2 p, vec2 m, out float b) {
    vec2 q = p - m;
    b = exp(-dot(q, q) / (0.22 * 0.22));
    return m + q * (1.0 - uDome * b);
}

void main() {
    vec2 mW = toWorld(uMouse);
    float k = uHover;

    // Pass 0: the colour field is smooth everywhere, so it is worked out at
    // a quarter of the resolution and sampled back with bilinear filtering.
    if (uPass < 0.5) {
        vec2 up = gl_FragCoord.xy * uFieldK;
        vec2 p = toWorld(vec2(up.x, uRes.y - up.y));
        float b0;
        p = dome(p, mW, b0);
        vec3 col = field(p);
        vec2 pm = p - mW;
        col = mix(col, uGlowCol, uPGlow * k * exp(-dot(pm, pm) / (0.0502)));
        float L = dot(col, vec3(0.299, 0.587, 0.114));
        outColor = vec4(clamp(mix(vec3(L), col, uSat), 0.0, 1.0), 1.0);
        return;
    }

    vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    vec2 p = toWorld(px);
    float b;
    p = dome(p, mW, b);
    float lift = uDome * b;

    // Ring centre leans toward the pointer; the colour field stays put.
    vec2 c = uCenter;
    vec2 toM = mW - c;
    float lm = length(toM);
    c += toM / max(lm, 1e-4) * min(lm / (0.25 * U), 1.0) * uPull * U * k;

    // Band coordinate: bands travel outward one gap per cycle.
    float d = length(p - c) / U;
    float g = d * (1.0 - uGrow * min(d, 1.5)) / uGap;
    float s = g - PHASE - uTime / uCycle;
    // A tap sends a wave out through the stack: each disc is shoved outward
    // and settles back as the wavefront passes, fading as it travels.
    if (uPress.w > 0.0) {
        vec2 pp = toWorld(uPress.xy);
        float x = (length(p - pp) - 0.85 * uPress.z) / 0.1;
        s -= uPress.w * 1.6 * x * exp(-x * x) * exp(-1.4 * uPress.z);
    }
    float f = fract(s);
    float fw = max(fwidth(s), 1e-4);
    float inner = g - f;
    float fA = smoothstep(0.0, uBirth, inner);
    float fB = smoothstep(0.0, uBirth, inner + 1.0);
    // Sawtooth: the disc above shades this band hardest at its edge.
    // Under the dome the layers part: shadows between discs deepen and
    // each disc's edge catches more light.
    float h = pow(max(1.0 - f / uShadowW, 0.0), uShade.z) * fA * (1.0 + 0.8 * lift);
    float rimA = uRim + 0.35 * lift;
    float rim = rimA * fB * smoothstep(1.0 - uRimW, 1.0, f);
    // Antialias the step against the previous band's outer end.
    float e = smoothstep(0.0, fw * 1.5, f);
    h *= e;
    rim = mix(rimA * fA, rim, e);

    vec2 uv = gl_FragCoord.xy / uRes;
    vec3 col = texture(uField, uv).rgb;
    // Coloured paper shadow: a power deepens saturation instead of greying.
    col = pow(max(col, vec3(1e-4)), vec3(1.0 + uShade.x * h)) * (1.0 - uShade.y * h);
    col = mix(col, vec3(1.0), rim);

    float ar = uRes.x / uRes.y;
    vec2 vq = (uv - 0.5) * vec2(ar, 1.0);
    float vd = length(vq) / length(vec2(ar, 1.0) * 0.5);
    col *= 1.0 - uVig * smoothstep(0.35, 1.0, vd);

    // Static film grain in CSS pixels: strongest in the midtones, lightest
    // in the highlights, a whisper of colour.
    vec2 gr = texture(uGrainTex, gl_FragCoord.xy / (uPx * ${GRAIN_CSS_PX.toFixed(2)} * ${GRAIN_N.toFixed(1)})).rg;
    gr = (gr * 255.0 - 128.0) / ${GRAIN_STORE.toFixed(1)};
    float Lc = dot(col, vec3(0.299, 0.587, 0.114));
    float wl = 0.15 + 3.4 * Lc * (1.0 - Lc);
    col += uGrain * wl * (gr.x + vec3(0.12, -0.08, 0.1) * gr.y);

    outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`

// ── component ───────────────────────────────────────────────────────────────

function num(v: unknown, d: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, typeof v === "number" && Number.isFinite(v) ? v : d))
}

const UNIFORMS = [
    "uRes", "uS", "uPx", "uOffset", "uRot", "uScale", "uCenter", "uMouse", "uHover", "uTime", "uGap", "uGrow",
    "uCycle", "uShadowW", "uRim", "uRimW", "uBirth", "uShade", "uAnc", "uCol", "uGlowCol", "uSat", "uPull",
    "uPGlow", "uDome", "uPress", "uGrain", "uVig", "uGrainTex", "uPass", "uFieldK", "uField",
] as const
type UniformName = (typeof UNIFORMS)[number]

/**
 * @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight any
 * @framerIntrinsicWidth 1200
 * @framerIntrinsicHeight 800
 */
function __OriginkitBase_PeonyRipple(props: PeonyRippleProps) {
    const { background = DEFAULTS.background, style } = props
    const rootRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const propsRef = useRef(props)
    propsRef.current = props
    const wakeRef = useRef<() => void>(() => {})

    // Any prop change redraws (the loop sleeps when nothing moves).
    useEffect(() => wakeRef.current())

    useEffect(() => {
        const root = rootRef.current
        const canvas = canvasRef.current
        if (!root || !canvas) return
        const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

        let gl: WebGL2RenderingContext | null = null
        let prog: WebGLProgram | null = null
        let loc = {} as Record<UniformName, WebGLUniformLocation | null>
        let timer: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null
        const last = new Map<string, Float64Array>()
        const anc = new Float32Array(N_ANCHORS * 4)
        const ancSent = new Float32Array(N_ANCHORS * 4).fill(NaN)
        const cols = new Float32Array(N_ANCHORS * 3)
        const colsSent = new Float32Array(N_ANCHORS * 3).fill(NaN)
        const freeQueries: WebGLQuery[] = []
        const liveQueries: WebGLQuery[] = []
        let fieldTex: WebGLTexture | null = null
        let fieldFbo: WebGLFramebuffer | null = null
        let fieldHalf = false
        let fieldW = 0
        let fieldH = 0

        // Upload a uniform only when its value changed.
        const set = (name: UniformName, a: number, b = NaN, c = NaN, d = NaN) => {
            const l = loc[name]
            if (!gl || !l) return
            let prev = last.get(name)
            if (!prev) last.set(name, (prev = new Float64Array(4).fill(NaN)))
            if (prev[0] === a && Object.is(prev[1], b) && Object.is(prev[2], c) && Object.is(prev[3], d)) return
            prev[0] = a; prev[1] = b; prev[2] = c; prev[3] = d
            if (Number.isNaN(b)) gl.uniform1f(l, a)
            else if (Number.isNaN(c)) gl.uniform2f(l, a, b)
            else if (Number.isNaN(d)) gl.uniform3f(l, a, b, c)
            else gl.uniform4f(l, a, b, c, d)
        }

        const build = (): boolean => {
            const ctx = canvas.getContext("webgl2", {
                alpha: false,
                antialias: false,
                depth: false,
                stencil: false,
                powerPreference: "low-power",
                preserveDrawingBuffer: false,
            })
            if (!ctx || ctx.isContextLost()) return false
            gl = ctx
            const sh = (type: number, src: string) => {
                const s = ctx.createShader(type)!
                ctx.shaderSource(s, src)
                ctx.compileShader(s)
                if (!ctx.getShaderParameter(s, ctx.COMPILE_STATUS)) console.error("PeonyRipple shader:", ctx.getShaderInfoLog(s))
                return s
            }
            const vs = sh(ctx.VERTEX_SHADER, VERT)
            const fs = sh(ctx.FRAGMENT_SHADER, FRAG)
            prog = ctx.createProgram()!
            ctx.attachShader(prog, vs)
            ctx.attachShader(prog, fs)
            ctx.linkProgram(prog)
            ctx.deleteShader(vs)
            ctx.deleteShader(fs)
            if (!ctx.getProgramParameter(prog, ctx.LINK_STATUS)) {
                console.error("PeonyRipple link:", ctx.getProgramInfoLog(prog))
                gl = null
                return false
            }
            ctx.useProgram(prog)
            ctx.bindBuffer(ctx.ARRAY_BUFFER, ctx.createBuffer())
            ctx.bufferData(ctx.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), ctx.STATIC_DRAW)
            const a = ctx.getAttribLocation(prog, "aPos")
            ctx.enableVertexAttribArray(a)
            ctx.vertexAttribPointer(a, 2, ctx.FLOAT, false, 0, 0)
            loc = {} as Record<UniformName, WebGLUniformLocation | null>
            for (const n of UNIFORMS) loc[n] = ctx.getUniformLocation(prog, n)
            last.clear()
            ancSent.fill(NaN)
            colsSent.fill(NaN)

            ctx.activeTexture(ctx.TEXTURE0)
            ctx.bindTexture(ctx.TEXTURE_2D, ctx.createTexture())
            ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, GRAIN_N, GRAIN_N, 0, ctx.RGBA, ctx.UNSIGNED_BYTE, bakeGrain())
            ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR)
            ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR)
            ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.REPEAT)
            ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.REPEAT)
            ctx.uniform1i(loc.uGrainTex, 0)
            ctx.uniform1i(loc.uField, 1)
            // Half-float field where it can be rendered to, so the bilinear
            // upsample carries no 8-bit steps; RGBA8 otherwise (grain dithers it).
            fieldHalf = !!ctx.getExtension("EXT_color_buffer_float")
            fieldTex = ctx.createTexture()
            fieldFbo = ctx.createFramebuffer()
            fieldW = 0
            fieldH = 0

            timer = ctx.getExtension("EXT_disjoint_timer_query_webgl2")
            freeQueries.length = 0
            liveQueries.length = 0
            return true
        }

        // ── size ──
        let layoutW = 0
        let layoutH = 0
        let shown = 1
        let quality = 1
        const sizeCanvas = () => {
            if (layoutW <= 0 || layoutH <= 0) return
            const dpr = Math.min(window.devicePixelRatio || 1, 2)
            let k = dpr * shown * quality
            const cap = Math.sqrt(MAX_PX / (layoutW * layoutH))
            if (k > cap) k = cap
            const w = Math.max(1, Math.round(layoutW * k))
            const h = Math.max(1, Math.round(layoutH * k))
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w
                canvas.height = h
                // Resizing wipes the buffer; redraw now so it never shows blank.
                draw()
            }
        }
        const measureShown = () => {
            const r = root.getBoundingClientRect()
            if (layoutW <= 0 || r.width <= 0) return
            const next = Math.max(1, Math.min(2, r.width / layoutW))
            if (Math.abs(next - shown) / shown > 0.05) shown = next
        }
        const ro = new ResizeObserver((entries) => {
            const box = entries[0].contentRect
            layoutW = box.width
            layoutH = box.height
            measureShown()
            sizeCanvas()
            wake()
        })
        ro.observe(root)

        // ── pointer ── (handlers only record; the rect is read in the frame)
        let clientX = 0
        let clientY = 0
        let pointerDirty = false
        let tx = 0.5
        let ty = 0.5
        let over = 0
        let mx = 0.5
        let my = 0.5
        let hov = 0
        let pressPending = false
        let pressX = 0.5
        let pressY = 0.5
        let pressAge = PRESS_LIFE + 1
        const onMove = (e: PointerEvent) => {
            if (e.clientX === clientX && e.clientY === clientY && over === 1) return
            clientX = e.clientX
            clientY = e.clientY
            pointerDirty = true
            over = 1
            wake()
        }
        const onDown = (e: PointerEvent) => {
            onMove(e)
            pressPending = true
            pointerDirty = true
            wake()
        }
        const onLeave = () => {
            over = 0
            wake()
        }
        const onUp = (e: PointerEvent) => {
            if (e.pointerType === "touch") onLeave()
        }
        const onScroll = () => {
            if (over) {
                pointerDirty = true
                wake()
            }
        }
        root.addEventListener("pointermove", onMove)
        root.addEventListener("pointerdown", onDown)
        root.addEventListener("pointerleave", onLeave)
        root.addEventListener("pointerup", onUp)
        root.addEventListener("pointercancel", onLeave)
        window.addEventListener("scroll", onScroll, { passive: true, capture: true })

        // ── uniforms ──
        const anchor = (i: number, x: number, y: number, sigma: number, logW: number, weight: number, c: RGB) => {
            anc[i * 4] = x
            anc[i * 4 + 1] = y
            anc[i * 4 + 2] = 1 / Math.max(sigma * sigma, 1e-6)
            anc[i * 4 + 3] = weight > 0 ? logW + Math.log(weight) : -1e4
            cols[i * 3] = c[0]
            cols[i * 3 + 1] = c[1]
            cols[i * 3 + 2] = c[2]
        }
        let clock = 0
        const sizeField = (ctx: WebGL2RenderingContext, w: number, h: number) => {
            if (w === fieldW && h === fieldH) return
            fieldW = w
            fieldH = h
            ctx.activeTexture(ctx.TEXTURE1)
            ctx.bindTexture(ctx.TEXTURE_2D, fieldTex)
            const alloc = (half: boolean) =>
                half ? ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA16F, w, h, 0, ctx.RGBA, ctx.HALF_FLOAT, null)
                : ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA8, w, h, 0, ctx.RGBA, ctx.UNSIGNED_BYTE, null)
            alloc(fieldHalf)
            ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR)
            ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR)
            ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE)
            ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE)
            ctx.bindFramebuffer(ctx.FRAMEBUFFER, fieldFbo)
            ctx.framebufferTexture2D(ctx.FRAMEBUFFER, ctx.COLOR_ATTACHMENT0, ctx.TEXTURE_2D, fieldTex, 0)
            if (fieldHalf && ctx.checkFramebufferStatus(ctx.FRAMEBUFFER) !== ctx.FRAMEBUFFER_COMPLETE) {
                fieldHalf = false
                alloc(false)
            }
            ctx.bindFramebuffer(ctx.FRAMEBUFFER, null)
        }

        const draw = () => {
            if (!gl || gl.isContextLost() || layoutW <= 0) return
            const p = propsRef.current
            const adv = { ...DEFAULT_ADVANCED, ...(p.advanced ?? {}) }
            const pl = { ...DEFAULT_PLACEMENT, ...(p.placement ?? {}) }
            const W = canvas.width
            const H = canvas.height
            const S = Math.min(H, W / REF_ASPECT)
            const fw = Math.max(1, Math.ceil(W / FIELD_DIV))
            const fh = Math.max(1, Math.ceil(H / FIELD_DIV))
            sizeField(gl, fw, fh)
            set("uRes", W, H)
            set("uFieldK", W / fw, H / fh)
            set("uS", S)
            set("uPx", W / layoutW)
            const P = (key: keyof typeof DEFAULT_PLACEMENT, lo: number, hi: number) => num(pl[key], DEFAULT_PLACEMENT[key], lo, hi)
            const a = (key: keyof typeof DEFAULT_ADVANCED, lo: number, hi: number) =>
                num(adv[key], DEFAULT_ADVANCED[key] as number, lo, hi)
            const color = (v: unknown, key: string) =>
                parseColor(typeof v === "string" ? v : undefined, parseColor(key, [0, 0, 0]))
            set("uOffset", (P("x", -50, 50) / 100) * W, (P("y", -50, 50) / 100) * H)
            const ang = (P("angle", -180, 180) * Math.PI) / 180
            const tilt = (P("tilt", -60, 60) * Math.PI) / 180
            set("uRot", Math.cos(ang), Math.sin(ang), Math.cos(tilt), Math.sin(tilt))
            set("uScale", num(p.scale, DEFAULTS.scale, 10, 300) / 100)
            set("uCenter", (a("centerX", 0, 100) / 100 - 0.5) * REF_ASPECT, a("centerY", 0, 100) / 100 - 0.5)
            set("uMouse", mx * W, my * H)
            set("uHover", hov * (num(p.hover, DEFAULTS.hover, 0, 100) / 50))
            set("uTime", clock)
            set("uGap", a("ringGap", 15, 150) / 1000)
            set("uGrow", a("gapGrowth", 0, 30) / 100)
            set("uCycle", a("cycleMs", 400, 10000) / 1000)
            set("uShadowW", a("shadowWidth", 5, 100) / 100)
            set("uRim", a("rim", 0, 60) / 100)
            set("uRimW", a("rimWidth", 1, 30) / 100)
            set("uBirth", a("birth", 1, 100) / 100)
            const depth = num(p.depth, DEFAULTS.depth, 0, 60) / DEFAULTS.depth
            set("uShade", SHADE_A * depth, SHADE_B * depth, SHADE_P)

            // Amounts weigh their anchor relative to the fit: the default is ×1.
            const amt = (key: keyof typeof AMOUNT_REF) => a(key, 0, 100) / AMOUNT_REF[key]
            const br = 1 + (a("breathe", 0, 50) / 100) * Math.sin((2 * Math.PI * clock) / (a("breatheMs", 500, 20000) / 1000))
            const hotK = (a("hotSize", 1, 40) / DEFAULT_ADVANCED.hotSize) * br
            const hotW = amt("hotStrength")
            const base = color(p.baseColor, DEFAULTS.baseColor)
            const washCol = color(adv.washColor, DEFAULT_ADVANCED.washColor)
            const put = (i: number, an: Anchor, weight: number, c: RGB, sigmaK = 1) =>
                anchor(i, an[0], an[1], an[2] * sigmaK, an[3], weight, c)
            const A = ANCHOR
            put(0, A.background, amt("leftShade"), color(p.background, DEFAULTS.background))
            put(1, A.corner, amt("corner"), color(adv.cornerColor, DEFAULT_ADVANCED.cornerColor))
            put(2, A.outer, 1, color(adv.outerColor, DEFAULT_ADVANCED.outerColor))
            put(3, A.base, 1, base)
            put(4, A.baseRight, 1, base)
            put(5, A.magenta, 1, color(adv.magentaColor, DEFAULT_ADVANCED.magentaColor))
            put(6, A.pink, 1, color(adv.pinkColor, DEFAULT_ADVANCED.pinkColor))
            put(7, A.wash, amt("wash"), washCol, a("washWidth", 2, 50) / DEFAULT_ADVANCED.washWidth)
            put(8, A.cyan, amt("cyan"), color(adv.cyanColor, DEFAULT_ADVANCED.cyanColor))
            put(9, A.edgePink, amt("edgePink"), color(adv.edgePinkColor, DEFAULT_ADVANCED.edgePinkColor))
            put(10, A.glow, amt("glow"), color(adv.glowColor, DEFAULT_ADVANCED.glowColor))
            const hx = (a("hotX", 0, 100) / 100 - 0.5) * REF_ASPECT
            const hy = a("hotY", 0, 100) / 100 - 0.5
            const S1 = SKIRT_ANCHOR
            anchor(11, hx + S1[0], hy + S1[1], S1[2] * hotK, S1[3], hotW, SKIRT)
            anchor(12, hx, hy, HOT_SIGMA * hotK, HOT_LOGW, hotW, color(p.accentColor, DEFAULTS.accentColor))
            let dirtyA = false
            for (let i = 0; i < anc.length; i++) if (anc[i] !== ancSent[i]) { dirtyA = true; ancSent[i] = anc[i] }
            if (dirtyA) gl.uniform4fv(loc.uAnc, anc)
            let dirtyC = false
            for (let i = 0; i < cols.length; i++) if (cols[i] !== colsSent[i]) { dirtyC = true; colsSent[i] = cols[i] }
            if (dirtyC) gl.uniform3fv(loc.uCol, cols)
            set("uGlowCol", washCol[0], washCol[1], washCol[2])
            set("uSat", a("saturation", 50, 200) / 100)
            set("uPull", a("pull", 0, 15) / 100)
            set("uPGlow", a("pointerGlow", 0, 60) / 100)
            const hk = num(p.hover, DEFAULTS.hover, 0, 100) / 50
            set("uDome", Math.min(0.75, (a("dome", 0, 60) / 100) * hov * hk))
            const live = pressAge < PRESS_LIFE
            set("uPress", pressX * W, pressY * H, live ? pressAge : 0, live ? (a("tapRipple", 0, 100) / 100) * hk : 0)
            set("uGrain", (a("grain", 0, 100) / 100) * GRAIN_FULL)
            set("uVig", (a("vignette", 0, 100) / 100) * 0.8)

            let q: WebGLQuery | null = null
            if (timer && liveQueries.length < 4) {
                q = freeQueries.pop() ?? gl.createQuery()
                if (q) gl.beginQuery(timer.TIME_ELAPSED_EXT, q)
            }
            // Pass 0 into the field target (unbound from its sampler meanwhile:
            // reading and writing one texture is a feedback loop), pass 1 to screen.
            gl.activeTexture(gl.TEXTURE1)
            gl.bindTexture(gl.TEXTURE_2D, null)
            gl.bindFramebuffer(gl.FRAMEBUFFER, fieldFbo)
            gl.viewport(0, 0, fw, fh)
            set("uPass", 0)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
            gl.bindFramebuffer(gl.FRAMEBUFFER, null)
            gl.bindTexture(gl.TEXTURE_2D, fieldTex)
            gl.viewport(0, 0, W, H)
            set("uPass", 1)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
            if (timer && q) {
                gl.endQuery(timer.TIME_ELAPSED_EXT)
                liveQueries.push(q)
            }
        }

        // ── frame pacing ──
        // Draw every Nth vsync, N chosen so the rate is as close to 60 fps as
        // the display allows without going under it: evenly spaced frames on
        // 60/90/120/144/165 Hz alike. Nothing else (pointer, props) may draw
        // out of turn, or a fast mouse drives one draw per tick and the GPU
        // queue backs up — that was the freeze-then-jerk when the mouse stopped.
        const scratch = new Float64Array(9)
        const median9 = (src: Float64Array) => {
            scratch.set(src)
            scratch.sort()
            return scratch[4]
        }
        const gaps = new Float64Array(9).fill(1000 / 60)
        let gapN = 0
        let period = 1000 / 60
        let divisor = 1

        // ── resolution budget (GPU time, not tick gaps: Framer's editor janks) ──
        // Judged on the median of the last 9 frames, so a lone stall never
        // costs quality; a raise that gets reverted locks raises for good,
        // so the buffer never ping-pongs (each resize is a visible hitch).
        const gpuMs = new Float64Array(9)
        let gpuN = 0
        let samples = 0
        let raised = false
        let raiseLocked = false
        const budget = () => {
            if (!gl || !timer || !liveQueries.length) return
            const q = liveQueries[0]
            if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return
            liveQueries.shift()
            freeQueries.push(q)
            if (gl.getParameter(timer.GPU_DISJOINT_EXT)) return
            const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6
            if (++samples < 30) return // shader warm-up
            gpuMs[gpuN++ % 9] = ms
            if (gpuN < 9) return
            const med = median9(gpuMs)
            const frame = period * divisor
            let next = quality
            if (med > 0.9 * frame && quality > QUALITY_FLOOR) {
                if (raised) raiseLocked = true
                next = Math.max(QUALITY_FLOOR, quality * 0.85)
            } else if (med < 0.35 * frame && quality < 1 && !raiseLocked) {
                raised = true
                next = Math.min(1, quality / 0.85)
            }
            if (next !== quality) {
                quality = next
                gpuN = 0
                sizeCanvas()
            }
        }

        // ── loop ──
        let raf = 0
        let lastT = -1
        let ticks = 0
        let dirty = true
        let visible = !document.hidden
        let onScreen = true
        let lost = false
        let drawn = 0
        const tick = (now: number) => {
            raf = 0
            if (!visible || !onScreen || lost || !gl) {
                lastT = -1
                return
            }
            const waking = lastT < 0
            const gap = waking ? 0 : now - lastT
            lastT = now
            if (!waking && gap < 100) {
                gaps[gapN++ % 9] = gap
                if (gapN % 9 === 0) {
                    period = median9(gaps)
                    divisor = Math.max(1, Math.floor(1000 / 60 / period + 0.1))
                }
            }
            // Time-driven, so the speed is the same at any refresh rate. A long
            // stall (tab switch, debugger) is capped rather than leapt across.
            const dt = Math.min(gap / 1000, 0.1)
            const p = propsRef.current
            const rate = (num(p.speed, DEFAULTS.speed, 0, 100) / 50) * (reduced ? 0.25 : 1)
            clock = (clock + dt * rate) % 3600

            if (pointerDirty) {
                pointerDirty = false
                const r = root.getBoundingClientRect()
                if (r.width > 0 && r.height > 0) {
                    tx = (clientX - r.left) / r.width
                    ty = (clientY - r.top) / r.height
                }
            }
            if (pressPending) {
                pressPending = false
                pressX = tx
                pressY = ty
                pressAge = 0
            } else if (pressAge <= PRESS_LIFE) pressAge += dt
            // The spot under the cursor follows in ~80 ms; presence fades in ~150 ms.
            const kp = 1 - Math.exp(-dt / 0.08)
            const kh = 1 - Math.exp(-dt / 0.15)
            mx += (tx - mx) * kp
            my += (ty - my) * kp
            hov += (over - hov) * kh
            const settling = Math.abs(tx - mx) + Math.abs(ty - my) > 1e-4 || Math.abs(over - hov) > 1e-3
            if (!settling) {
                mx = tx
                my = ty
                hov = over
            }
            const moving = rate > 0 || settling || pressAge <= PRESS_LIFE

            budget()
            // Draw in this vsync slot only if something changed; pending
            // timer queries keep the loop ticking but never cause a draw.
            if (++ticks >= divisor || waking) ticks = 0
            if (ticks === 0 && (moving || dirty)) {
                if (++drawn % 30 === 0) {
                    measureShown()
                    sizeCanvas()
                }
                draw()
                dirty = false
            }
            if (moving || dirty) raf = requestAnimationFrame(tick)
            else {
                // Settled: sleep. Unread timer results are dropped rather than
                // waited on, so a query that never resolves cannot keep us awake.
                lastT = -1
                for (const q of liveQueries) gl.deleteQuery(q)
                liveQueries.length = 0
            }
        }
        // Keeps the loop alive; the frame itself waits for its vsync slot.
        const wake = () => {
            dirty = true
            if (!raf && visible && onScreen && !lost) raf = requestAnimationFrame(tick)
        }
        wakeRef.current = wake

        const io = new IntersectionObserver((entries) => {
            onScreen = entries[entries.length - 1].isIntersecting
            if (onScreen) wake()
        })
        io.observe(root)
        const onVis = () => {
            visible = !document.hidden
            if (visible) wake()
        }
        document.addEventListener("visibilitychange", onVis)
        const onLost = (e: Event) => {
            e.preventDefault()
            lost = true
            gl = null
        }
        const onRestored = () => {
            lost = false
            if (build()) {
                sizeCanvas()
                wake()
            }
        }
        canvas.addEventListener("webglcontextlost", onLost)
        canvas.addEventListener("webglcontextrestored", onRestored)

        // No WebGL2: the Background colour stays showing.
        if (build()) wake()

        return () => {
            if (raf) cancelAnimationFrame(raf)
            wakeRef.current = () => {}
            ro.disconnect()
            io.disconnect()
            root.removeEventListener("pointermove", onMove)
            root.removeEventListener("pointerdown", onDown)
            root.removeEventListener("pointerleave", onLeave)
            root.removeEventListener("pointerup", onUp)
            root.removeEventListener("pointercancel", onLeave)
            window.removeEventListener("scroll", onScroll, { capture: true })
            document.removeEventListener("visibilitychange", onVis)
            canvas.removeEventListener("webglcontextlost", onLost)
            canvas.removeEventListener("webglcontextrestored", onRestored)
        }
    }, [])

    return (
        <div
            ref={rootRef}
            style={{
                position: "relative",
                width: "100%",
                height: "100%",
                aspectRatio: "1200 / 800",
                overflow: "hidden",
                background,
                touchAction: "pan-y",
                ...style,
            }}
        >
            <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} />
        </div>
    )
}

const __originkitPresetProps = {
  "advanced": {
    "rim": 5,
    "cyan": 90,
    "glow": 80,
    "hotX": 44,
    "hotY": 55,
    "pull": 4,
    "wash": 70,
    "birth": 60,
    "grain": 0,
    "corner": 60,
    "breathe": 15,
    "centerX": 50,
    "centerY": 50,
    "cycleMs": 2400,
    "hotSize": 8,
    "ringGap": 50,
    "edgePink": 75,
    "rimWidth": 6,
    "vignette": 0,
    "breatheMs": 7200,
    "cyanColor": "#50FFF8",
    "gapGrowth": 0,
    "glowColor": "#FF95F0",
    "leftShade": 60,
    "pinkColor": "#FF67FE",
    "washColor": "#FFE7F9",
    "washWidth": 15,
    "outerColor": "#3314B2",
    "saturation": 100,
    "cornerColor": "#0E448F",
    "hotStrength": 90,
    "pointerGlow": 15,
    "shadowWidth": 100,
    "magentaColor": "#F909FF",
    "edgePinkColor": "#FFE7F9"
  }
};

export default function PeonyRipple(props: Record<string, unknown>) {
  return <__OriginkitBase_PeonyRipple {...(__originkitPresetProps as Record<string, unknown>)} {...props} />;
}
