import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { PIX_SKY_GLSL, pixSkyTime } from '@/newhero/pixelSky'
import { getTuner } from '@/newhero/tuner'

/**
 * ม่านของด่านโหลดเป็นเชดเดอร์ตัวเดียว — เปิดทุกชั้นด้วยหน้ากาก ไม่มีการจางทั้งแผ่นเลย
 *
 * 1. พื้น → ฟ้า: รอยเงาของบาน portal — ระหว่างที่เส้นโหลดคลี่เป็นบาน ชั้นสีแผ่ออกจาก *ขอบบานจริงของเฟรมนั้น* ซ้อนอยู่ข้างหลัง
 *    แบบเดียวกับชั้นสีหลังหัวใน favicon และรอยเงาท้ายตัวละคร · แล้วทุกชั้น *เปลี่ยนเป็นฟ้าของ hero ทั้งแผ่น* ทีละชั้นจากในออกนอก ขอบคมตลอด
 *    ฟ้าจึงเกิดจากชั้นสี ไม่ใช่ชั้นสีวิ่งผ่านหน้าฟ้า (Joe 2026-12-23 "ต้อง transition เป็น sky bg ในที่สุด")
 *    ท่าเดียวกับการคลี่ ไม่ใช่ฉากแยกที่เล่นก่อน: อุโมงค์ที่พุ่งออกจากเส้นสุดท้ายเคยกลืนเส้นทั้งแถว บานเริ่มคลี่ทีหลัง
 *    เห็นเป็นสองท่าต่อกันและบังการคลี่ ("ไม่ต่อเนื่อง · บัง morphing portal")
 * 2. ฟ้า → ฉากจริง: พอบานหน้าต่างลงล็อก รูทรงเดียวกันบานออกจาก *ปากบานแต่ละใบ* จนกินทั้งจอ
 *    ในรูคือหน้าเว็บจริงข้างใต้ (เมฆ หญ้า ริบบิ้น) — โลกไหลออกมาจากพอร์ทัล
 *
 * ทำไมฟ้าวาดที่นี่ ไม่ใช่ div ไล่สี CSS อีกชั้น: ขั้นที่ 2 ต้องเจาะรูบนฟ้า — div เจาะรูทรงอิสระไม่ได้
 * ของเดิมจึงจางทั้งแผ่นตอนท้าย ซึ่งเห็นเป็นภาพซ้อน (ฟ้าจริงมีเมฆลายจุดกับพื้น ฟ้าจำลองไม่มี)
 * ไล่สีทอดตามค่า CSS เดิมของด่าน (SKY ใน Final2026Gate) ทุกตัวเลข + dither กันแถบสี
 *
 * ฟ้าพิกเซล (pixSky ของฉาก hero เปิด): วาดสูตรเดียวกับฟ้าของฉากเป๊ะ (newhero/pixelSky) ที่ความละเอียด px ของ CSS
 * — ตอนฉากไหลออกจากปากบาน ฟ้านอกรูกับในรูเป็นพิกเซลชุดเดียวกัน เห็นฟ้าชั้นเดียว (Joe 2026-12-05)
 * ฉากคูณ exposure ก่อนแปลง sRGB (CameraFX) ที่นี่จึงคูณตาม · ไม่มีรอยเมาส์/parallax/ดาว — ฉากเองก็ยังไม่เปิดสามอย่างนี้จนเปิดฉากเสร็จ
 *
 * ผู้เรียกตัดกรอบมุมมนของการ์ดด้วย CSS เอง (นอกกรอบคือขาวของหน้า)
 * วาดเฉพาะตอนสั่ง set() · ไม่มี WebGL → set() คืน false ผู้เรียกตกไปใช้ทางเดิม (div ฟ้า + จาง)
 */
export type BlobRevealHandle = {
  /**
   * q = ขั้นที่ 1 (0..1) · wins = ขั้นที่ 2 ต่อบาน: [กลาง x, กลาง y, รัศมีปากบาน, ความคืบหน้า] × 3 (px ของจอ y ลง)
   * panels = บานที่กำลังคลี่ในเฟรมนี้ ใบละ 10 ค่า: สี่มุม (ซ้ายบน ขวาบน ขวาล่าง ซ้ายล่าง) × [x, y], รัศมีมุม, ระยะที่ชั้นสีของใบนี้ตามหลังใบอื่น (px ของจอ)
   */
  set: (q: number, wins?: ArrayLike<number>, panels?: ArrayLike<number>) => boolean
}

const WINS = 3
/**
 * สีชั้นรอยเงาของบาน นอก → ใน — ล้อรอยเงาตามตัวละคร (ECHO_COLORS ใน newhero/EchoTrail) กับ favicon (colors/bg ใน pages/FaviconLab)
 * สามชั้น คนละเฉดคนละน้ำหนัก (น้ำเงินเข้ม → เหลืองสว่าง → ชมพูสด) ให้ตัดกันชัด (Joe 2026-12-23)
 * ชั้นในสุดต้องเป็นชมพู: มันเปลี่ยนเป็นฟ้าเต็มจอให้เห็น ชมพู → ม่วง → ฟ้า สะอาด ส่วนเหลือง → ฟ้า ผ่านเทาหม่น
 * ก่อนหน้า: หกชั้นวนครบวงสีลายถี่จนเวียนหัว · น้ำเงิน → ม่วง → ชมพู ใกล้กันเกิน ชั้นกลืนกัน
 * ไม่ import: สองไฟล์นั้นลาก three.js เข้าบันเดิลของด่านโหลด
 */
const ECHO = [
  '#3c6bde', // เส้นโหลด (GLASS_DARK ใน Final2026Gate) — ต้องเท่ากัน ชั้นแรกปูดออกจากตัวเส้น
  '#ffd23f', // echo (ชั้นในสุดของ ECHO ใน sections/hero/BenchScreen)
  '#f73678', // favicon (พื้นหลัง)
]

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uQ;
uniform vec4 uWin[${WINS}];
uniform float uPix;
uniform float uPx;
uniform float uT;
uniform float uDith;
uniform float uExp;
/** บานที่กำลังคลี่: [ซ้ายบน, ขวาบน] [ขวาล่าง, ซ้ายล่าง] ต่อบาน (px ของ CSS) */
uniform vec4 uQuad[${WINS * 2}];
/** [รัศมีมุม, ระยะที่ชั้นสีของบานนี้ตามหลัง] ต่อบาน */
uniform vec2 uRim[${WINS}];
/** ครึ่งความกว้างของขอบนุ่มกันรอยหยัก (px ของ CSS) */
uniform float uAA;
/** สีพื้นรอบรูฟ้า — ต้องเท่าสีพื้นของผู้ใช้ (ผ้าคลุมของด่าน) ไม่งั้นเฟรมแรกเห็นรอยสี */
uniform vec3 uBase;
varying vec2 vUv;
${PIX_SKY_GLSL}

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 w = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = r * p * 2.03 + 3.1; a *= 0.5; }
  return v;
}

/* ฟ้าของด่าน = SKY ของ Final2026Gate: linear-gradient(176deg, …) + แสงดวงอาทิตย์ radial ที่ (57%, 20%) */
vec3 sky(vec2 px) {
  vec2 dir = vec2(0.069756, 0.997564);
  float len = abs(uRes.x * dir.x) + abs(uRes.y * dir.y);
  float t = clamp(dot(px - uRes * 0.5, dir) / len + 0.5, 0.0, 1.0);
  vec3 c0 = vec3(29.0, 98.0, 169.0) / 255.0;
  vec3 c1 = vec3(60.0, 126.0, 196.0) / 255.0;
  vec3 c2 = vec3(127.0, 182.0, 228.0) / 255.0;
  vec3 c3 = vec3(188.0, 223.0, 245.0) / 255.0;
  vec3 c = t < 0.38 ? mix(c0, c1, t / 0.38) : t < 0.72 ? mix(c1, c2, (t - 0.38) / 0.34) : mix(c2, c3, (t - 0.72) / 0.28);
  float d = length((px - uRes * vec2(0.57, 0.2)) / (uRes * vec2(0.54, 0.46)));
  float a = d < 0.46 ? mix(0.115, 0.082, d / 0.46) : mix(0.082, 0.0, clamp((d - 0.46) / 0.54, 0.0, 1.0));
  return mix(c, vec3(1.0, 212.0 / 255.0, 188.0 / 255.0), a);
}

/** จำนวนชั้นสี — ใบสุดท้ายอยู่ในสุด ชิดบาน */
const int RINGS = ${ECHO.length};
/** ชั้นถัดไปออกตัวช้ากว่ากันเท่าไร (สัดส่วนของ uQ) */
const float GAP = 0.09;
vec3 ringInk(int i) {
${ECHO.map((hex, i) => `  if (i == ${i}) return vec3(${hexRgb(hex).map((v) => v.toFixed(4)).join(', ')});`).join('\n')}
  return vec3(1.0);
}
/* ระยะถึงด้านหนึ่งของสี่เหลี่ยม (xy = เวกเตอร์สั้นสุดกำลังสอง, z = ฝั่งในของด้าน) */
void side(vec2 p, vec2 a, vec2 b, inout float d2, inout float inside) {
  vec2 e = b - a, w = p - a;
  vec2 v = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-4), 0.0, 1.0);
  d2 = min(d2, dot(v, v));
  inside = min(inside, e.x * w.y - e.y * w.x);
}
/* ระยะมีเครื่องหมายถึงบาน (สี่เหลี่ยมนูน มุมเรียงตามเข็มบนจอ) — มุมถูกหดเข้ามาเท่ารัศมีแล้วพองกลับ = มุมมนเท่าบานจริง */
float panel(vec2 p, vec4 a, vec4 b, float rad) {
  float d2 = 1e12, inside = 1e12;
  side(p, a.xy, a.zw, d2, inside);
  side(p, a.zw, b.xy, d2, inside);
  side(p, b.xy, b.zw, d2, inside);
  side(p, b.zw, a.xy, d2, inside);
  return (inside > 0.0 ? -1.0 : 1.0) * sqrt(d2) - rad;
}
float melt(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
vec3 heroSky(vec2 px) {
  if (uPix > 0.5) {
    /* ช่องนับเป็น px ของ CSS จากมุมซ้ายบน — ความละเอียดแคนวาสเท่าไรก็ได้ช่องชุดเดียวกับฟ้าของฉาก */
    vec3 v = ps_sky(floor(px / uPx), uPx, uRes.y, uT, vec2(0.0), uDith);
    return ps_toSRGB(clamp(pow(clamp(v, 0.0, 1.0), vec3(2.2)) * uExp, 0.0, 1.0));
  }
  /* dither ±1 ระดับสี — ไล่สียาวทั้งจอไม่เป็นแถบ */
  return sky(px) + (hash(gl_FragCoord.xy) - 0.5) / 255.0;
}

/* ชั้นที่ i กลายเป็นฟ้าไปแค่ไหน — ทั้งแผ่นพร้อมกัน ชั้นในก่อน (รอบบานเป็นฟ้าโล่งเร็วสุด) */
float turned(int i) {
  return smoothstep(0.0, 1.0, (uQ - 0.34 - float(RINGS - 1 - i) * 0.10) / 0.32);
}
vec3 echoSky(vec2 px) {
  /*
   * ขั้นที่ 1: F = ระยะจากขอบบานทั้งสามใบ (หลอมกันนุ่ม ๆ) ชั้นสีคือเส้นระยะเท่ากันที่ไหลออกจากขอบบาน
   * บานขยับหรือโตเท่าไร ทุกชั้นขยับตามทันที — บานกับพื้นหลังจึงเป็นท่าเดียวกันตลอด และไม่มีชั้นไหนขึ้นมาหน้าบาน
   * ระยะโตแบบ x^1.8: ปูดให้เห็นตั้งแต่เฟรมแรก แล้วเร่งต่อเนื่องจนพ้นจอ ไม่มีช่วงค้าง
   */
  float k0 = 1.0 + 30.0 * smoothstep(0.0, 0.3, uQ);
  float F = panel(px, uQuad[0], uQuad[1], uRim[0].x) + uRim[0].y;
${Array.from({ length: WINS - 1 }, (_, i) => `  F = melt(F, panel(px, uQuad[${i * 2 + 2}], uQuad[${i * 2 + 3}], uRim[${i + 1}].x) + uRim[${i + 1}].y, k0);`).join('\n')}
  /* ทุกชั้นวิ่งเร็วเท่ากันไม่ว่ามีกี่ชั้น — ชั้นแรกต้องเต็มจอก่อนมันกลายเป็นฟ้า */
  float span = 0.7;
  float reach = length(uRes) * 0.62;
  vec3 sk = uQ > 0.34 ? heroSky(px) : vec3(0.0);
  vec3 col = vec3(0.0);
  float left = 1.0;
  float dark = 1.0;
  /* วาดจากชั้นในสุดออกไป (หน้า → หลัง) เจอชั้นที่ทึบแล้วหยุด */
  for (int k = 0; k < RINGS; k++) {
    int i = RINGS - 1 - k;
    float x = clamp((uQ - float(i) * GAP) / span, 0.0, 1.0);
    if (x <= 0.0) continue;
    float R = reach * pow(x, 1.8);
    float D = F - R;
    /* ขอบคมตลอดทาง ไม่ฟุ้งตอนเปลี่ยนเป็นฟ้า — รอยต่อหายเองเมื่อสองข้างเป็นฟ้าเดียวกัน */
    float cov = 1.0 - smoothstep(-uAA, uAA, D);
    /*
     * สี → ฟ้า ผ่านชมพูอมม่วงสว่างแบบฟ้ายามเย็น ไม่ผสมตรง ๆ: เหลือง/ชมพูกับน้ำเงินเป็นคู่ตรงข้าม ผสมตรงกลางทางเป็นเทาหม่น
     */
    float m = turned(i);
    vec3 ink = ringInk(i);
    vec3 dusk = mix(ink, vec3(0.95, 0.82, 1.0), 0.58);
    ink = mix(mix(ink, dusk, m), mix(dusk, sk, m), m);
    col += ink * cov * left * dark;
    left *= 1.0 - cov;
    if (left < 0.004) break;
    /* เงาบนชั้นถัดออกไป เน้นรอยตัด — อยู่จนชั้นที่รับเงากลายเป็นฟ้า */
    float seen = 1.0 - turned(i > 0 ? i - 1 : 0);
    dark *= 1.0 - 0.30 * seen * exp(-max(D, 0.0) / (5.0 + R * 0.04)) * smoothstep(-uAA, uAA, D) * smoothstep(0.0, 24.0, R);
  }
  col += uBase * left * dark;
  /* เงาของบานบนพื้นหลัง — บานลอยเด่นอยู่หน้าสุดเสมอ จางหมดก่อนแก้วของบานเริ่มใส (~0.75 วิ) ฟ้าของฉากในรูไม่มีเงานี้ ถ้ายังเหลืออยู่จะเห็นเป็นแถบสว่างข้างบานจริง */
  col *= 1.0 - 0.18 * exp(-max(F, 0.0) / 16.0) * smoothstep(0.02, 0.2, uQ) * (1.0 - smoothstep(0.4, 0.63, uQ));
  return col;
}

void main() {
  /* px ของ CSS (y ลง) เสมอ ไม่ว่าแคนวาสละเอียดเท่าไร */
  vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uRes;
  float H = uRes.y;

  /* ขั้นที่ 2: รูบานออกจากปากบานแต่ละใบ — รวมกันด้วย max (ซ้อนกันไม่กลับเป็นทึบ) */
  float diag = length(uRes);
  float open = 0.0;
  for (int i = 0; i < ${WINS}; i++) {
    vec4 w = uWin[i];
    if (w.w <= 0.0) continue;
    vec2 q = px - w.xy;
    vec2 qv = q / max(length(q), 1e-4);
    float wb = fbm(qv * 1.5 + vec2(float(i) * 3.7 + w.w * 1.4, float(i) + w.w)) - 0.5;
    float rr = length(q) * (1.0 + wb * 0.38);
    float k = w.w * w.w;
    float Ri = mix(w.z * 0.55, diag * 1.25, k);
    float sf = H * (0.05 + 0.1 * w.w);
    open = max(open, 1.0 - smoothstep(Ri - sf, Ri, rr));
  }
  /* ข้ามงานที่ไม่เห็น: ในรูที่เปิดสุดไม่ต้องคิดสี · ฟ้าเต็มจอแล้วไม่ต้องคิดชั้นสี (จอ retina ช่วงท้ายเคยเหลือ ~48fps) */
  if (open >= 1.0) {
    gl_FragColor = vec4(0.0);
    return;
  }
  vec3 col = uQ >= 1.0 ? heroSky(px) : echoSky(px);
  float alpha = 1.0 - open;
  gl_FragColor = vec4(col * alpha, alpha);
}
`

/** hex #rrggbb → rgb 0..1 */
function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

export const BlobReveal = forwardRef<BlobRevealHandle, { style?: React.CSSProperties; base?: string }>(function BlobReveal(
  { style, base = '#ffffff' },
  ref,
) {
  const cvs = useRef<HTMLCanvasElement>(null)
  /** สีพื้น (ดู uBase) — อ่านทุกครั้งที่วาด ไม่ต้องสร้างโปรแกรมใหม่เมื่อเปลี่ยน */
  const baseRgb = useRef(hexRgb(base))
  baseRgb.current = hexRgb(base)
  const api = useRef<BlobRevealHandle['set']>(() => false)

  useImperativeHandle(ref, () => ({ set: (q, wins, panels) => api.current(q, wins, panels) }), [])

  useEffect(() => {
    const el = cvs.current
    if (!el) return
    const gl = el.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false })
    if (!gl) return
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type) as WebGLShader
      gl.shaderSource(s, src)
      gl.compileShader(s)
      return s
    }
    const prog = gl.createProgram() as WebGLProgram
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT))
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'aPos')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const uRes = gl.getUniformLocation(prog, 'uRes')
    const uQ = gl.getUniformLocation(prog, 'uQ')
    const uWin = gl.getUniformLocation(prog, 'uWin')
    const uPix = gl.getUniformLocation(prog, 'uPix')
    const uPx = gl.getUniformLocation(prog, 'uPx')
    const uT = gl.getUniformLocation(prog, 'uT')
    const uDith = gl.getUniformLocation(prog, 'uDith')
    const uExp = gl.getUniformLocation(prog, 'uExp')
    const uBase = gl.getUniformLocation(prog, 'uBase')
    const uQuad = gl.getUniformLocation(prog, 'uQuad')
    const uRim = gl.getUniformLocation(prog, 'uRim')
    const uAA = gl.getUniformLocation(prog, 'uAA')
    const win = new Float32Array(WINS * 4)
    const quad = new Float32Array(WINS * 8)
    const rim = new Float32Array(WINS * 2)
    api.current = (q, wins, panels) => {
      const t = getTuner()
      const pix = t.pixSky > 0.5
      /*
       * เต็มความละเอียดจอ (เพดาน 2) เท่ากันตั้งแต่ mount จนถอดม่าน — ขอบชั้นสีคม และแคนวาสไม่ถูกจองใหม่กลางท่า
       * (เคยลดลงตอนฟ้าเต็มจอ: จอ retina สะดุดหนึ่งเฟรม ~80ms ตรงนั้นพอดี) · ช่องของฟ้าพิกเซลคิดจาก px ของ CSS จึงเท่าฟ้าของฉากเสมอ
       */
      const res = Math.min(2, window.devicePixelRatio || 1)
      const w = Math.max(1, Math.round(el.clientWidth * res))
      const h = Math.max(1, Math.round(el.clientHeight * res))
      if (el.width !== w || el.height !== h) {
        el.width = w
        el.height = h
        /* ฟ้าพิกเซลวาดที่ px ของ CSS — จอความละเอียดสูงขยายแบบ pixelated ขอบช่องจึงคมเท่าฟ้าของฉาก */
        el.style.imageRendering = pix ? 'pixelated' : ''
      }
      const cw = Math.max(1, el.clientWidth)
      const ch = Math.max(1, el.clientHeight)
      win.fill(0)
      if (wins) for (let i = 0; i < Math.min(win.length, wins.length); i += 1) win[i] = wins[i]
      gl.viewport(0, 0, w, h)
      gl.uniform2f(uRes, cw, ch)
      gl.uniform1f(uAA, (0.75 * cw) / w)
      gl.uniform1f(uQ, q)
      gl.uniform4fv(uWin, win)
      gl.uniform1f(uPix, pix ? 1 : 0)
      gl.uniform1f(uPx, Math.max(1, t.vecPx))
      gl.uniform1f(uT, pixSkyTime(t.skyCloudDrift))
      gl.uniform1f(uDith, t.vecDither)
      gl.uniform1f(uExp, t.exposure)
      gl.uniform3f(uBase, ...baseRgb.current)
      for (let i = 0; i < WINS; i += 1) {
        for (let c = 0; c < 8; c += 1) quad[i * 8 + c] = panels ? panels[i * 10 + c] : c % 2 ? ch / 2 : cw / 2
        rim[i * 2] = panels ? panels[i * 10 + 8] : 0
        rim[i * 2 + 1] = panels ? panels[i * 10 + 9] : 0
        /* หดมุมเข้าหากลางบานเท่ารัศมี (เชดเดอร์พองกลับด้วยรัศมีเดียวกัน) */
        const mx = (quad[i * 8] + quad[i * 8 + 2] + quad[i * 8 + 4] + quad[i * 8 + 6]) / 4
        const my = (quad[i * 8 + 1] + quad[i * 8 + 3] + quad[i * 8 + 5] + quad[i * 8 + 7]) / 4
        for (let c = 0; c < 8; c += 2) {
          quad[i * 8 + c] -= Math.sign(quad[i * 8 + c] - mx) * rim[i * 2]
          quad[i * 8 + c + 1] -= Math.sign(quad[i * 8 + c + 1] - my) * rim[i * 2]
        }
      }
      gl.uniform4fv(uQuad, quad)
      gl.uniform2fv(uRim, rim)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      return true
    }
    /* เฟรมแรก = สีพื้นล้วน (ยังไม่เปิดรู) — ทับฉากไว้ตั้งแต่ก่อนมอร์ฟ */
    api.current(0)
    return () => {
      api.current = () => false
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
    }
  }, [])

  return <canvas ref={cvs} className="pointer-events-none absolute inset-0 h-full w-full" style={style} aria-hidden />
})
