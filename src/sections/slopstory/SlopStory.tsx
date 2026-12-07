import { useEffect, useRef } from 'react'
import { PIX_SKY_GLSL, pixSkyTime } from '@/newhero/pixelSky'
import { getTuner } from '@/newhero/tuner'
import { STORY_FONT } from '@/sections/hero/workMotion'
import { PlayerArrow } from '@/components/playerCursorArrow'
import './slop.css'

/**
 * ช่วงคั่นก่อน What I do — "ยุคนี้เต็มไปด้วย AI slop และผมคือตัวที่ต่าง" (Joe 2026-12-06 · ref วิดีโอตาง่วงบนจอดำ
 * แล้วสีสาดเข้ามา ตาเบิกโพลง · ท่าเปลี่ยนเป็นรอยฉีกของ slateteams.com ตาม Joe 2026-12-06)
 *
 *   ปั่น       รับม่านเมฆขาวของ hero · ฟองแชต "..." (ฟองที่เดินทางมากับเมฆ) กำลังพิมพ์ แล้วพ่นการ์ดหน้าตาเดียวกันเป๊ะ
 *              ออกมาเรื่อย ๆ ยิ่งนานยิ่งเร็ว จนท่วมจอ — AI slop ที่เห็นเป็นภาพ (Joe 2026-12-06: เดิมไม่มี story)
 *   ไฟดับ      จอดับลงทั้งกำแพงการ์ด (ขาว → ดำ การ์ดเหลือเป็นเงาเทาเข้ม) · ตาของ Joe (ตาแบบหน้าใน hero) ลืมขึ้นมองกำแพงนั้น
 *   ประโยค     ข้อความใหญ่เผยทีละคำตามการเลื่อน (คำที่ยังไม่ถึงจาง) — ทีละประโยค · ตามองซ้ายขวา กะพริบเป็นระยะ
 *              กำแพงถอยห่างช้า ๆ เห็นการ์ดเหมือนกันเพิ่มขึ้นไม่รู้จบ
 *   ต่าง        "I'm the differentiator." — เคอร์เซอร์ของ Joe พุ่งเข้าจากซ้ายลากรอยฉีกทรงพัดผ่านกำแพงการ์ด ขอบเป็นแถบลายสีรุ้ง favicon ข้างในเป็นฟ้า · ตาเบิกโพลง
 *   ส่งต่อ      สีตกตะกอนเป็นฟ้าพิกเซลสูตรเดียวกับ What I do (newhero/pixelSky) — section ถัดไปรับต่อไม่มีรอย
 *
 * ทุกท่าคิดจากระยะเลื่อน (เลื่อนกลับ = ย้อน) ยกเว้นกะพริบตา/ลายไหลที่เดินตามเวลา · ห่างจอแล้วหยุดวาด
 */
export const SLOP_VH = 5

/** ข้อความ — แก้ได้ที่นี่ที่เดียว · [เริ่มเผย, จบเผย, เริ่มออก, จบออก] เป็นสัดส่วนของระยะเลื่อน section */
const LINES: { text: string; at: readonly [number, number, number, number] }[] = [
  { text: 'Everything online is starting to look the same.', at: [0.22, 0.34, 0.37, 0.4] },
  { text: 'Same prompts. Same layouts. Same AI slop.', at: [0.41, 0.53, 0.56, 0.59] },
  { text: "I'm the differentiator.", at: [0.6, 0.68, 0.94, 0.985] },
]
/** รอยฉีก [เริ่ม, เปิดเต็มจอ] · ฟ้าเต็มจอ (ตา/ข้อความจางออก) [เริ่ม, จบ] · ตาเบิก [เริ่ม, ยาว] */
const FLOOD = [0.63, 0.95] as const
const SETTLE = [0.95, 0.985] as const
const POP = [0.64, 0.04] as const
/** ฟองพิมพ์ → พ่นการ์ดจนเต็มจอ [เริ่ม, เต็ม] · ไฟดับ [เริ่ม, ดำสนิท] · ตาลืม · กำแพงถอยห่าง */
const SPAWN = [0.03, 0.15] as const
const DIM = [0.14, 0.2] as const
const EYES_IN = [0.19, 0.23] as const
const BACK = [0.22, 0.6] as const

/**
 * กำแพงการ์ด — การ์ด "หน้าตาแบบที่ AI ทำ" ใบเดียวกันทุกใบ (รูป + หัวข้อ + บรรทัด + ปุ่มแคปซูล) เรียงเป็นตาราง
 * หน่วยเป็น vh — จำนวนแถว/คอลัมน์พอคลุมจอ 16:9 ตอนถอยห่างสุด (ย่อเหลือ 0.6) · ลำดับโผล่ = ไกลจากฟองแค่ไหน
 * (บวกสุ่มนิดหน่อย ขอบที่ลามออกไปจะได้ไม่เป็นวงรีเป๊ะ)
 */
const CARD = { w: 18, h: 13.4, gx: 20, gy: 15.4 }
const COLS = 17
const ROWS = 11
const WALL = (() => {
  const rnd = makeRand(7)
  const cells = []
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = (c - (COLS - 1) / 2) * CARD.gx
      const y = (r - (ROWS - 1) / 2) * CARD.gy
      cells.push({ x, y, d: Math.hypot(x, y * 1.25) + rnd() * 14 })
    }
  }
  const rank = [...cells].sort((a, b) => a.d - b.d)
  /* at = ลำดับโผล่ (0..1) · r = ระยะจากกลางจอ (vh) ใช้กับม่านไฟดับ */
  return cells.map((c) => ({ x: c.x, y: c.y, at: rank.indexOf(c) / cells.length, r: Math.hypot(c.x, c.y) }))
})()

function makeRand(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** สีของกำแพง: สว่าง (บนจอขาว) → มืด (ไฟดับ) · [การ์ด, ขอบ, ชิ้นข้างใน] */
const WALL_LIGHT = [
  [244, 245, 248],
  [222, 225, 231],
  [227, 230, 236],
]
const WALL_DARK = [
  [17, 17, 20],
  [30, 30, 35],
  [27, 27, 31],
]
const WALL_VARS = ['--sc-card', '--sc-edge', '--sc-fill'] as const
const wallColor = (n: number, t: number) => {
  const a = WALL_LIGHT[n]
  const b = WALL_DARK[n]
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`
}
/** ความฟุ้งของขอบม่านไฟดับ (vh) */
const IRIS_SOFT = 16

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => {
  const t = clamp01(x)
  return t * t * (3 - 2 * t)
}
const span = (p: number, a: number, b: number) => smooth((p - a) / Math.max(1e-4, b - a))

const VS = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'
/**
 * รอยฉีก (ref Joe 2026-12-06: slateteams.com intro) — เคอร์เซอร์ของ Joe พุ่งเข้าจากซ้าย ลากรอยฉีกบนจอดำเป็นทรงพัด:
 * ปลายแหลมรวมที่ปลายลูกศร ยิ่งห่างลูกศรยิ่งบาน ขอบบน/ล่างเป็นคลื่น · ขอบรอยมีแถบลายซ้อนสองชั้นต่อข้าง
 * (บน: อิฐส้ม · เขียวจุด — ล่าง: เขียวจุด · ม่วงตารางชมพู — สีรุ้งรอบหัว favicon) · ข้างในรอย = ฟ้าพิกเซล + เมฆ
 * สูตรเดียวกับ What I do (เปิดเต็มจอแล้วส่งต่อไม่มีรอย)
 *
 * หน่วย: P = px ÷ ความสูงจอ (y ลง จากมุมซ้ายบน) · uTip = ปลายลูกศรในหน่วยเดียวกัน · uOpen = รอยบานแค่ไหน
 */
const FS = /* glsl */ `
precision highp float;
uniform vec2 uRes;
uniform vec2 uTip;
uniform float uOpen;
uniform float uSettle;
uniform float uTime;
uniform float uPx;
uniform float uSkyT;
uniform float uDith;
${PIX_SKY_GLSL}
void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 P = px / uRes.y;
  vec2 cell = floor(px / uPx);
  vec3 sky = ps_sky(cell, uPx, uRes.y, uSkyT, vec2(0.0), uDith);
  /* เมฆชุดเดียวกับ What I do (components/PixelSkyLayer: เวลาเดียวกัน ตำแหน่งเดียวกัน) — สลับฉากแล้วเมฆไม่โผล่ทีหลัง */
  vec4 cl = ps_clouds((cell + 0.5) * uPx, cell, uRes, uTime, 0.0);
  sky = mix(sky, cl.rgb, cl.a);
  if (uSettle >= 1.0) { gl_FragColor = vec4(sky, 1.0); return; }

  float s = uTip.x - P.x;
  if (s <= 0.0) discard;
  float ramp = min(s * 2.5, 1.0);
  /* แนวกลางรอยเป็นคลื่น S หลังลูกศร · ขอบบน/ล่างคลื่นของตัวเอง */
  float cy = uTip.y + sin(s * 3.2 + 0.8) * 0.07 * ramp - sin(0.8) * 0.07 * ramp * (1.0 - ramp);
  float h = pow(s, 0.8) * (0.38 + 3.4 * uOpen);
  float d = P.y - cy;
  bool top = d < 0.0;
  float e = abs(d);
  float edge = h + (top ? sin(s * 5.5 - 0.4) * 0.05 : sin(s * 4.4 + 1.6) * 0.06) * ramp;
  if (e >= edge) discard;
  /* แถบรวมต่อข้าง: ใกล้ปลายเป็นแถบล้วน (ยังไม่เห็นข้างใน) บานแล้วข้างในโผล่ */
  float bt = min(edge, 0.1 + 0.5 * h * (1.0 - 0.55 * uOpen));
  float outerW = bt * 0.6;
  float innerW = bt - outerW;
  vec3 col;
  float aa = 1.5 / uRes.y;
  if (e < edge - bt) {
    col = sky;
  } else if (e < edge - outerW) {
    /* แถบใน: เขียวจุด */
    vec2 g = fract(P * 46.0) - 0.5;
    float dot = 1.0 - smoothstep(0.1, 0.16, length(g));
    col = mix(vec3(0.20, 0.72, 0.42), vec3(0.08, 0.42, 0.22), dot);
  } else if (top) {
    /* บนนอก: อิฐส้มบนน้ำตาลส้ม (แถวเหลื่อมครึ่งก้อน) */
    float v = (edge - e) / max(outerW, 1e-4);
    vec2 q = vec2(s * 9.0, v * 2.0);
    float row = floor(q.y);
    q.x += mod(row, 2.0) * 0.5;
    vec2 f = fract(q) - 0.5;
    vec2 bq = abs(f) - vec2(0.36, 0.26);
    float brick = 1.0 - smoothstep(0.0, 0.04, length(max(bq, 0.0)) - 0.08);
    col = mix(vec3(0.55, 0.22, 0.07), vec3(1.0, 0.43, 0.12), brick);
  } else {
    /* ล่างนอก: ม่วงตารางชมพูเอียง */
    vec2 r = mat2(0.8, -0.6, 0.6, 0.8) * P * 16.0;
    vec2 gr = abs(fract(r) - 0.5);
    float line = 1.0 - smoothstep(0.42, 0.47, max(gr.x, gr.y));
    col = mix(vec3(0.36, 0.24, 0.96), vec3(1.0, 0.24, 0.5), line * 0.85);
  }
  /* ขอบนอกสุดคมแต่ไม่หยัก */
  float a = smoothstep(0.0, aa, edge - e);
  col = mix(col, sky, uSettle);
  gl_FragColor = vec4(col, max(a, uSettle));
}
`

function useFlood(canvas: React.RefObject<HTMLCanvasElement | null>) {
  /** k = รอยฉีกเดินไปแค่ไหน (0 = ยังไม่เข้า) · tip = ปลายลูกศร (หน่วยความสูงจอ) · open = บาน · settle = ฟ้าเต็มจอ */
  const api = useRef({ k: 0, tipX: -1, tipY: 0.5, open: 0, settle: 0, draw: () => {} })
  useEffect(() => {
    const cv = canvas.current
    const gl = cv?.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: false })
    if (!cv || !gl) return
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      return s
    }
    const vs = sh(gl.VERTEX_SHADER, VS)
    const fs = sh(gl.FRAGMENT_SHADER, FS)
    const prog = gl.createProgram()!
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      if (import.meta.env.DEV) console.error('SlopStory flood', gl.getShaderInfoLog(fs))
      return
    }
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const U = (n: string) => gl.getUniformLocation(prog, n)
    const u = { res: U('uRes'), tip: U('uTip'), open: U('uOpen'), settle: U('uSettle'), time: U('uTime'), px: U('uPx'), skyT: U('uSkyT'), dith: U('uDith') }
    api.current.draw = () => {
      const a = api.current
      /* บัฟเฟอร์ = px CSS (ช่องฟ้าพิกเซลตรงกับ What I do) */
      const w = Math.max(1, cv.clientWidth)
      const h = Math.max(1, cv.clientHeight)
      if (cv.width !== w || cv.height !== h) {
        cv.width = w
        cv.height = h
        gl.viewport(0, 0, w, h)
      }
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      cv.style.visibility = a.k > 0 || a.settle > 0 ? 'visible' : 'hidden'
      if (a.k <= 0 && a.settle <= 0) return
      const t = getTuner()
      gl.uniform2f(u.res, w, h)
      gl.uniform2f(u.tip, a.tipX, a.tipY)
      gl.uniform1f(u.open, a.open)
      gl.uniform1f(u.settle, a.settle)
      gl.uniform1f(u.time, performance.now() / 1000)
      gl.uniform1f(u.px, Math.max(1, t.vecPx))
      gl.uniform1f(u.skyT, pixSkyTime(t.skyCloudDrift))
      gl.uniform1f(u.dith, t.vecDither)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    return () => {
      api.current.draw = () => {}
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
    }
  }, [canvas])
  return api
}

/** ตาขาวครึ่งวงกลม ฐานแบนที่ y = 0 (รัศมี 50) */
const DOME = 'M-50 0A50 50 0 0 1 50 0Z'

/**
 * ตาข้างหนึ่ง = ตาของหน้าตัวละครใน hero (Mascot ท่า skate): ตาขาวครึ่งวงกลมบนเต็มดวง ฐานแบน + ลูกตาดำ 0.6 ของรัศมี
 * ศูนย์กลางอยู่ที่ฐาน ถูกตัดด้วยรูปตาขาว (เห็นครึ่งบน) · ไม่มีหนังตาตัดครึ่งวงกลม (Joe 2026-12-06: ครึ่งวงกลมต้องเต็ม)
 * อารมณ์เล่าด้วยลูกตาที่เหลือบซ้ายขวา และการยุบ/ยืดจากฐานแบบกระพริบของ hero
 */
function Eye({ id, refs }: { id: string; refs: { pupil: (el: SVGCircleElement | null) => void; g: (el: SVGGElement | null) => void } }) {
  return (
    <svg viewBox="-50 -70 100 72" className="h-full w-auto overflow-visible" aria-hidden>
      <defs>
        <clipPath id={`${id}-dome`}>
          <path d={DOME} />
        </clipPath>
      </defs>
      <g ref={refs.g}>
        <path d={DOME} fill="#ffffff" />
        <circle ref={refs.pupil} clipPath={`url(#${id}-dome)`} cx="0" cy="0" r="30" fill="#262424" />
      </g>
    </svg>
  )
}

export function SlopStory({ id, className = '' }: { id?: string; className?: string }) {
  const root = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const bg = useRef<HTMLDivElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const wall = useRef<HTMLDivElement>(null)
  const cards = useRef<(HTMLDivElement | null)[]>([])
  const eyesBox = useRef<HTMLDivElement>(null)
  const puller = useRef<HTMLDivElement>(null)
  const lineEls = useRef<(HTMLDivElement | null)[]>([])
  const wordEls = useRef<(HTMLSpanElement | null)[][]>([])
  const canvas = useRef<HTMLCanvasElement>(null)
  const flood = useFlood(canvas)
  const eye = useRef({ pupil: [] as (SVGCircleElement | null)[], g: [] as (SVGGElement | null)[] })

  useEffect(() => {
    const el = root.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let vis = false
    /* กะพริบ: นาฬิกาสุ่มช่วง 2.4–4.6 วิ · กะพริบหนึ่งครั้ง 160 ms */
    let nextBlink = performance.now() + 1800
    /* ค่าโผล่ของการ์ดแต่ละใบที่เขียนล่าสุด — เขียน DOM เฉพาะใบที่เปลี่ยน */
    const shown = new Float32Array(WALL.length).fill(-1)
    const dimmed = new Float32Array(WALL.length).fill(-1)
    const frame = (now: number) => {
      raf = vis ? requestAnimationFrame(frame) : 0
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight || 1
      const p = reduce ? 0.7 : clamp01(-r.top / Math.max(1, r.height - vh))
      /* จบแล้ว = What I do ข้างใต้ตรึงพอดี ภาพเดียวกัน — ซ่อนฉากเรา (ไม่งั้นมันเลื่อนขึ้นทับ) */
      /* opacity ไม่ใช่ visibility — ลูกข้างใน (แคนวาส/ตา) ตั้ง visibility เองทุกเฟรม จะลบล้างของแม่ */
      if (stage.current) stage.current.style.opacity = !reduce && -r.top >= r.height - vh - 1 ? '0' : ''

      /*
       * ฟอง "..." พิมพ์อยู่กลางจอ (ต่อจากฟองที่เดินทางมากับเมฆ) แล้วยุบลงเป็นการ์ดใบแรก · การ์ดลามออกจากกลาง
       * ยิ่งนานยิ่งเร็ว (ยกกำลังสอง) — ปั่นไม่หยุด
       */
      const sp = span(p, SPAWN[0], SPAWN[1])
      /* ใบกลางโผล่ทันทีตอนฟองยุบ (ไม่งั้นมีช่วงจอขาวเปล่า) แล้วที่เหลือเร่งขึ้นเรื่อย ๆ */
      const rv = 0.07 * span(p, SPAWN[0] + 0.008, SPAWN[0] + 0.028) + sp * sp * 1.06
      const bb = bubble.current
      if (bb) {
        const send = span(p, SPAWN[0], SPAWN[0] + 0.025)
        bb.style.visibility = send < 0.999 ? 'visible' : 'hidden'
        bb.style.transform = `translate(-50%, -50%) scale(${(1 - send).toFixed(3)})`
      }
      for (let i = 0; i < WALL.length; i++) {
        const k = Math.round(clamp01((rv - WALL[i].at) / 0.06) * 100) / 100
        if (k === shown[i]) continue
        shown[i] = k
        const ce = cards.current[i]
        if (!ce) continue
        ce.style.visibility = k > 0 ? 'visible' : 'hidden'
        ce.style.opacity = k.toFixed(2)
        ce.style.transform = `translate(-50%, -50%) scale(${(0.55 + 0.45 * k).toFixed(3)})`
      }
      /*
       * ไฟดับแบบม่านวงกลมหุบเข้ากลาง — ไม่ใช่จางทั้งจอพร้อมกันผ่านเทา: ขอบจอดับก่อน การ์ดนอกวงกลายเป็นเงาเข้ม
       * วงแคบลงจนใบกลาง (ใบแรกที่ฟองพ่นออกมา) ดับเป็นใบสุดท้าย · รัศมีหน่วย vh เท่ากับพิกัดการ์ด
       */
      const dim = span(p, DIM[0], DIM[1])
      const iris = (Math.hypot(50 * ((window.innerWidth || 1) / vh), 50) + IRIS_SOFT) * (1 - dim) - IRIS_SOFT
      if (bg.current) bg.current.style.backgroundImage = `radial-gradient(circle at 50% 50%, #fff ${iris.toFixed(2)}vh, #000 ${(iris + IRIS_SOFT).toFixed(2)}vh)`
      for (let i = 0; i < WALL.length; i++) {
        const t = Math.round(clamp01((WALL[i].r - iris) / IRIS_SOFT) * 20) / 20
        if (t === dimmed[i]) continue
        dimmed[i] = t
        const ce = cards.current[i]
        if (ce) WALL_VARS.forEach((v, n) => ce.style.setProperty(v, wallColor(n, t)))
      }
      /* กำแพงถอยห่าง · จางไปกับฟ้าตอนตกตะกอน */
      const wl = wall.current
      if (wl) {
        wl.style.transform = `scale(${(1 - 0.4 * span(p, BACK[0], BACK[1])).toFixed(4)})`
        wl.style.opacity = (1 - span(flood.current.settle, 0.2, 0.8)).toFixed(3)
      }

      /* ข้อความ: เผยทีละคำ (คำที่ยังไม่ถึงจาง 0.14) · ทั้งประโยคลอยขึ้นจางออกตอนจบ */
      LINES.forEach((ln, i) => {
        const le = lineEls.current[i]
        if (!le) return
        const [a, b, c, d] = ln.at
        const inK = span(p, a - 0.02, a + 0.02)
        const outK = span(p, c, d)
        const v = inK * (1 - outK)
        le.style.visibility = v > 0.002 ? 'visible' : 'hidden'
        le.style.opacity = v.toFixed(3)
        le.style.transform = `translate(-50%, 0) translate3d(0, ${(-outK * 4 + (1 - inK) * 2).toFixed(2)}vh, 0)`
        const words = wordEls.current[i] ?? []
        const n = words.length
        words.forEach((w, j) => {
          if (!w) return
          const k = span(p, a + ((b - a) * j) / n, a + ((b - a) * (j + 1)) / n)
          w.style.opacity = (0.14 + 0.86 * k).toFixed(3)
          w.style.transform = `translate3d(0, ${((1 - k) * 0.12).toFixed(3)}em, 0)`
        })
      })

      /*
       * ตา (แบบหน้าตัวละครใน hero): ลืมขึ้นจากฐานหลังไฟดับ · เบื่อ = ลูกตาเหลือบซ้ายขวาช้า ๆ · "AI slop" = เหลือบช้าลง
       * ต่าง = ลูกตากลับมาจ้องตรง ยืดสูงแล้วเด้งเข้าที่ · ครึ่งวงกลมเต็มดวงตลอด (ยุบแค่ตอนกระพริบ/ลืม)
       */
      const appear = span(p, EYES_IN[0], EYES_IN[1])
      const slop = span(p, 0.5, 0.56)
      const pop = span(p, POP[0], POP[0] + POP[1])
      if (now > nextBlink + 150) nextBlink = now + 2400 + Math.random() * 2200
      const bk = now >= nextBlink ? Math.sin(((now - nextBlink) / 150) * Math.PI) : 0
      /* กระพริบแบบ hero: ยุบลงหาฐาน เหลืออย่างน้อย 0.12 */
      const open = Math.max(0.12, 1 - Math.max(1 - appear, bk))
      /* ลูกตาเลื่อนได้ไม่เกินขอบตาขาว (รัศมีตา 50 − ลูกตา 30) แบบ hero */
      const look = Math.sin(now / 1600) * 20 * (1 - pop) * (1 - slop * 0.6)
      /* ยืดตอนเบิก: เกินนิดแล้วกลับ (ทรงตายังเป็นครึ่งวงกลมเดิม) */
      const stretch = 1 + 0.22 * Math.sin(Math.PI * clamp01((p - POP[0]) / (POP[1] * 1.6)))
      eye.current.g.forEach((g) => g?.setAttribute('transform', `scale(1 ${(stretch * open).toFixed(3)})`))
      eye.current.pupil.forEach((pu) => pu?.setAttribute('cx', look.toFixed(2)))
      if (eyesBox.current) {
        const s = 1 + 0.12 * Math.sin(Math.PI * clamp01((p - POP[0]) / (POP[1] * 2))) + 0.08 * pop
        /* ตกตะกอนเป็นฟ้า = ตาจางหายไปกับสี (What I do ไม่มีตา) */
        eyesBox.current.style.opacity = (appear * (1 - span(flood.current.settle, 0.55, 0.95))).toFixed(3)
        eyesBox.current.style.transform = `translate(-50%, -50%) scale(${s.toFixed(3)})`
      }

      /* รอยฉีก + ฟ้าเต็มจอ */
      const f = flood.current
      f.k = span(p, FLOOD[0], FLOOD[1])
      /* ลูกศรของ Joe พุ่งจากนอกจอซ้ายผ่านกลางจอออกขวา (ลากรอยตาม) · รอยบานตามหลังจนเปิดทั้งจอ */
      const asp = (window.innerWidth || 1) / vh
      const run = clamp01(f.k / 0.8)
      const ease = run * run * (3 - 2 * run)
      f.tipX = -0.06 * asp + 1.3 * asp * ease
      f.tipY = 0.47 + 0.06 * Math.sin(run * 5.2)
      f.open = smooth((f.k - 0.38) / 0.62)
      const pl = puller.current
      if (pl) {
        const on = f.k > 0 && f.tipX < asp * 1.08
        pl.style.visibility = on ? 'visible' : 'hidden'
        if (on) {
          /* หันปลายลูกศรไปทางที่พุ่ง (ลูกศรในไฟล์ชี้ขึ้นซ้าย = −135°) */
          const dy = 0.06 * 5.2 * Math.cos(run * 5.2)
          const ang = (Math.atan2(dy, 1.3 * asp * 6 * run * (1 - run) + 0.2) * 180) / Math.PI + 135
          pl.style.transform = `translate3d(${(f.tipX * vh).toFixed(1)}px, ${(f.tipY * vh).toFixed(1)}px, 0) rotate(${ang.toFixed(1)}deg) scale(1.5)`
        }
      }
      f.settle = span(p, SETTLE[0], SETTLE[1])
      f.draw()
      if (eyesBox.current) eyesBox.current.style.visibility = f.settle > 0.98 ? 'hidden' : 'visible'
    }
    const io = new IntersectionObserver(([e]) => {
      vis = e.isIntersecting
      if (vis && !raf) raf = requestAnimationFrame(frame)
    })
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [flood])

  return (
    /*
     * marginBottom −100svh + zIndex: What I do ซ้อนอยู่ *ใต้* จอสุดท้ายของเรา — ระหว่างนั้นฉากเราตรึงคลุมไว้
     * พอจบ (p = 1) What I do ตรึงพอดี เราซ่อนฉากตัวเองในเฟรมเดียว ภาพเหมือนกันทุกพิกเซล (ฟ้า + เมฆสูตรเดียวกัน) จึงไม่เห็นรอยสลับ
     */
    <section ref={root} id={id} className={`relative w-full ${className}`} style={{ height: `${SLOP_VH * 100}svh`, marginBottom: '-100svh', zIndex: 10 }}>
      <div ref={stage} className="sticky top-0 h-svh w-full overflow-hidden">
        <div ref={bg} className="absolute inset-0" style={{ backgroundColor: '#000' }} aria-hidden />
        {/* กำแพงการ์ด AI slop — สีมาจาก --sc-* ของแต่ละใบ (ตั้งตามม่านไฟดับ) · อยู่ใต้รอยฉีก รอยจึงผ่ากำแพงออกไป */}
        <div ref={wall} className="absolute top-1/2 left-1/2 size-0" aria-hidden>
          {WALL.map((c, i) => (
            <div
              key={i}
              ref={(e) => {
                cards.current[i] = e
              }}
              className="absolute flex flex-col rounded-[1.4vh] border p-[1.2vh]"
              style={{
                left: `${c.x}vh`,
                top: `${c.y}vh`,
                width: `${CARD.w}vh`,
                height: `${CARD.h}vh`,
                visibility: 'hidden',
                backgroundColor: 'var(--sc-card)',
                borderColor: 'var(--sc-edge)',
              }}
            >
              <div className="h-[5.4vh] rounded-[0.8vh]" style={{ backgroundColor: 'var(--sc-fill)' }} />
              <div className="mt-[1.1vh] h-[0.9vh] w-[72%] rounded-full" style={{ backgroundColor: 'var(--sc-fill)' }} />
              <div className="mt-[0.7vh] h-[0.7vh] w-[48%] rounded-full" style={{ backgroundColor: 'var(--sc-fill)' }} />
              <div className="mt-auto h-[1.8vh] w-[34%] rounded-full" style={{ backgroundColor: 'var(--sc-edge)' }} />
            </div>
          ))}
        </div>
        {/* ฟองแชต "..." ที่กำลังพิมพ์ — ยุบเป็นการ์ดใบแรก */}
        <div ref={bubble} className="absolute top-1/2 left-1/2 flex h-[10vh] w-[22vh] items-center justify-center gap-[1.3vh] rounded-full border border-black/5 bg-white shadow-[0_10px_30px_rgba(40,60,120,0.12)]" style={{ transform: 'translate(-50%, -50%)' }} aria-hidden>
          {[0, 1, 2].map((n) => (
            <span key={n} className="slop-typing size-[1.5vh] rounded-full bg-[#3c6bde]" style={{ animationDelay: `${n * 160}ms` }} />
          ))}
          <span className="absolute bottom-[-0.6vh] left-[1.6vh] size-[2.2vh] rotate-45 rounded-[0.4vh] border-r border-b border-black/5 bg-white" />
        </div>
        <canvas ref={canvas} className="absolute inset-0 size-full" style={{ visibility: 'hidden', imageRendering: 'pixelated' }} aria-hidden />
        {/* ลูกศรที่ลากรอยฉีก = เคอร์เซอร์ของ Joe (ไฟล์เดียวกับเคอร์เซอร์ของหน้า) · จุดหมุน = ปลายลูกศร (20, 10) */}
        <div ref={puller} className="pointer-events-none absolute top-0 left-0 z-10" style={{ visibility: 'hidden', transformOrigin: '0 0' }} aria-hidden>
          <PlayerArrow className="absolute -top-[10px] -left-[20px] origin-[20px_10px]" />
        </div>
        {/* ตาสองข้างห่างกันแบบหน้าใน hero (ศูนย์กลางห่าง 3.2 เท่าของรัศมีตา) · กล่องสูง 72 หน่วย = 1.44 รัศมี → ช่องไฟ 0.85 ของความสูงกล่อง */}
        <div ref={eyesBox} className="absolute top-[30%] left-1/2 flex h-[var(--eh)] gap-[calc(var(--eh)*0.85)] [--eh:clamp(80px,14vh,170px)]" style={{ opacity: 0, transform: 'translate(-50%, -50%)' }} aria-hidden>
          {[0, 1].map((n) => (
            <Eye
              key={n}
              id={`slop-eye-${n}`}
              refs={{
                pupil: (e) => {
                  eye.current.pupil[n] = e
                },
                g: (e) => {
                  eye.current.g[n] = e
                },
              }}
            />
          ))}
        </div>
        {LINES.map((ln, i) => (
          <div
            key={i}
            ref={(e) => {
              lineEls.current[i] = e
            }}
            className="absolute top-[56%] left-1/2 w-[min(90vw,1200px)] text-center leading-[1.02] font-bold tracking-[-0.045em] text-white will-change-[transform,opacity]"
            style={{ visibility: 'hidden', fontFamily: STORY_FONT, fontSize: 'clamp(40px,6.4vw,112px)', textShadow: '0 4px 30px rgba(0,0,0,0.35)' }}
          >
            {ln.text.split(' ').map((w, j) => (
              <span
                key={j}
                ref={(e) => {
                  ;(wordEls.current[i] ??= [])[j] = e
                }}
                className="inline-block will-change-[transform,opacity]"
                style={{ opacity: 0.14 }}
              >
                {w}
                {' '}
              </span>
            ))}
          </div>
        ))}
        <h2 className="sr-only">{LINES.map((l) => l.text).join(' ')}</h2>
      </div>
    </section>
  )
}
