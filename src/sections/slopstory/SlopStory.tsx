import { lazy, Suspense, useEffect, useMemo, useRef } from 'react'
import { PIX_SKY_GLSL, pixSkyTime } from '@/newhero/pixelSky'
import { getTuner } from '@/newhero/tuner'
import { STORY_FONT } from '@/sections/hero/workMotion'
import { PlayerArrow } from '@/components/playerCursorArrow'
import type { SlopActor } from './SlopJoe3D'
import './slop.css'

/**
 * ช่วงคั่นก่อน What I do — "ยุคนี้เต็มไปด้วย AI slop และผมคือตัวที่ต่าง" (Joe 2026-12-06 · ref วิดีโอตาง่วงบนจอดำ
 * แล้วสีสาดเข้ามา ตาเบิกโพลง · ท่าเปลี่ยนเป็นรอยฉีกของ slateteams.com ตาม Joe 2026-12-06)
 *
 *   พิมพ์      รับม่านเมฆขาวของ hero · ฟองแชต "..." (ฟองที่เดินทางมากับเมฆ) กำลังพิมพ์อยู่กลางจอ
 *              (Joe 2026-12-07: เอากำแพงการ์ดออก)
 *   ไฟดับ      ม่านวงกลมหุบเข้ากลาง ขาว → ดำ ฟองดับเป็นอย่างสุดท้าย · การ์ดเขียวมุมมนโผล่ขึ้นทางขวา ตัว Joe 3D (ตัวเดียวกับ hero)
 *              อยู่ในการ์ด หัวล้นขอบบน — มือแตะปาก ชูการ์ดหน้าตาแบบที่ AI ทำขึ้นมาดูแบบไม่แน่ใจ ตาข้างโตข้างหรี่
 *              (Joe 2026-12-07: ภาพตัว Joe ในการ์ดเขียว ท่าสงสัย · ลื้อตัวถือมือถือ/กรอบเลือก/ของลอยรอบก่อนออก)
 *   ประโยค     ข้อความใหญ่ชิดซ้ายเผยทีละคำตามการเลื่อน — ทีละประโยค
 *   ต่าง        "I'm the differentiator." — หายสงสัย หันมามองคนดู ยิ้ม การ์ด AI หดหาย · เคอร์เซอร์ของ Joe พุ่งเข้าจากซ้าย
 *              ลากรอยฉีกทรงพัด (เล่นเองตามเวลา) ขอบเป็นแถบลายสีรุ้ง favicon ข้างในเป็นฟ้า
 *   ส่งต่อ      สีตกตะกอนเป็นฟ้าพิกเซลสูตรเดียวกับ What I do (newhero/pixelSky) — section ถัดไปรับต่อไม่มีรอย
 *
 * ทุกท่าคิดจากระยะเลื่อน (เลื่อนกลับ = ย้อน) ยกเว้นกะพริบตา/ลายไหลที่เดินตามเวลา · ห่างจอแล้วหยุดวาด
 */
export const SLOP_VH = 5
/* ตัว Joe 3D แยกโหลด (three + GLB) — ฉากนี้อยู่ใต้ hero ไม่ต้องรอตอนเปิดหน้า */
const SlopJoe3D = lazy(() => import('./SlopJoe3D'))
/* แผงจูนท่า (dev เท่านั้น) */
const SlopPosePanel = import.meta.env.DEV ? lazy(() => import('./SlopJoe3D').then((m) => ({ default: m.SlopPosePanel }))) : null

/**
 * ข้อความ — แก้ได้ที่นี่ที่เดียว · at = [เริ่มเผย, จบเผย, เริ่มออก, จบออก] เป็นสัดส่วนของระยะเลื่อน section
 */
const LINES: { text: string; at: readonly [number, number, number, number] }[] = [
  { text: 'Everything online is starting to look the same.', at: [0.22, 0.34, 0.37, 0.4] },
  { text: 'Same prompts. Same layouts. Same AI slop.', at: [0.41, 0.53, 0.56, 0.59] },
  { text: "I'm the differentiator.", at: [0.6, 0.68, 0.9, 0.96] },
]
/**
 * รอยฉีกเล่นเองตามเวลา (Joe 2026-12-06: "เล่นจบไปเลย ไม่ต้อง scroll transition") — เลื่อนถึง TEAR_AT แล้วยิงทีเดียวจนฟ้าเต็มจอ
 * เลื่อนกลับขึ้นเหนือ TEAR_BACK = ม้วนกลับเร็ว ๆ (เล่นใหม่ได้) · หน่วยเวลา ms
 */
const TEAR_AT = 0.69
const TEAR_BACK = 0.64
const TEAR = { run: 1400, openAt: 420, open: 1300, settleAt: 1550, settle: 500 } as const
const TEAR_MS = TEAR.settleAt + TEAR.settle
/** ตาเบิก [เริ่ม, ยาว] (สัดส่วนเลื่อน) · ตา/ข้อความจางออกท้าย section */
const POP = [0.64, 0.04] as const
/** ไฟดับ [เริ่ม, ดำสนิท] · ตาลืม */
const DIM = [0.14, 0.2] as const
const EYES_IN = [0.19, 0.23] as const
/** ความฟุ้งของขอบม่านไฟดับ (vh) */
const IRIS_SOFT = 16
const EYES_OUT = [0.9, 0.96] as const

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

export function SlopStory({ id, className = '' }: { id?: string; className?: string }) {
  const root = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const bg = useRef<HTMLDivElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  /* ตัว Joe 3D (SlopJoe3D) — กล่องคุมโผล่/จาง · actor = ค่าที่ส่งให้ฉาก 3D ทุกเฟรม */
  const charRoot = useRef<HTMLDivElement>(null)
  const actor = useMemo<SlopActor>(() => ({ pop: 0, invalidate: () => {} }), [])
  const puller = useRef<HTMLDivElement>(null)
  const lineEls = useRef<(HTMLDivElement | null)[]>([])
  const wordEls = useRef<(HTMLSpanElement | null)[][]>([])
  const canvas = useRef<HTMLCanvasElement>(null)
  const flood = useFlood(canvas)

  useEffect(() => {
    const el = root.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let vis = false
    /* เวลาที่รอยฉีกเล่นไปแล้ว (ms) — เดินหน้าเมื่อเลื่อนเลย TEAR_AT · ถอยกลับ 2.5 เท่าเมื่อเลื่อนขึ้นเหนือ TEAR_BACK */
    let tearT = 0
    let armed = false
    let last = performance.now()
    const frame = (now: number) => {
      raf = vis ? requestAnimationFrame(frame) : 0
      const dt = Math.min(64, now - last)
      last = now
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight || 1
      const p = reduce ? 0.7 : clamp01(-r.top / Math.max(1, r.height - vh))
      /* จบแล้ว = What I do ข้างใต้ตรึงพอดี ภาพเดียวกัน — ซ่อนฉากเรา (ไม่งั้นมันเลื่อนขึ้นทับ) */
      /* opacity ไม่ใช่ visibility — ลูกข้างใน (แคนวาส/ตา) ตั้ง visibility เองทุกเฟรม จะลบล้างของแม่ */
      if (stage.current) stage.current.style.opacity = !reduce && -r.top >= r.height - vh - 1 ? '0' : ''

      /*
       * ไฟดับแบบม่านวงกลมหุบเข้ากลาง — ไม่ใช่จางทั้งจอพร้อมกันผ่านเทา: ขอบจอดับก่อน
       * วงแคบลงจนถึงฟอง "..." กลางจอ ฟองดับเป็นอย่างสุดท้าย · รัศมีหน่วย vh
       */
      const dim = span(p, DIM[0], DIM[1])
      const iris = (Math.hypot(50 * ((window.innerWidth || 1) / vh), 50) + IRIS_SOFT) * (1 - dim) - IRIS_SOFT
      if (bg.current) bg.current.style.backgroundImage = `radial-gradient(circle at 50% 50%, #fff ${iris.toFixed(2)}vh, #000 ${(iris + IRIS_SOFT).toFixed(2)}vh)`
      const bb = bubble.current
      if (bb) {
        const out = span(p, DIM[0] + 0.03, DIM[1])
        bb.style.visibility = out < 0.999 ? 'visible' : 'hidden'
        bb.style.opacity = (1 - out).toFixed(3)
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
        le.style.transform = `translate3d(0, ${(-outK * 4 + (1 - inK) * 2).toFixed(2)}vh, 0)`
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
       * การ์ดเขียว + ตัว Joe 3D: โผล่ขึ้นจากด้านล่างหลังไฟดับ · ท่าสงสัยชูการ์ด AI
       * differentiator = หายสงสัย มองคนดู ยิ้ม การ์ด AI หดหาย · จางออกท้าย section
       */
      const appear = span(p, EYES_IN[0], EYES_IN[1] + 0.03)
      const out = span(p, EYES_OUT[0], EYES_OUT[1])
      const pop = span(p, POP[0], POP[0] + POP[1])
      const cr = charRoot.current
      if (cr) {
        const v = appear * (1 - out)
        cr.style.visibility = v > 0.002 ? 'visible' : 'hidden'
        cr.style.opacity = Math.min(1, v * 1.5).toFixed(3)
        cr.style.transform = `translate3d(0, ${((1 - appear) * 18).toFixed(2)}vh, 0) scale(${(0.92 + 0.08 * appear).toFixed(3)})`
      }
      /* ฉาก 3D: เงยหน้าตอน differentiator · วาดเฉพาะตอนเห็นตัว */
      actor.pop = pop
      if (appear * (1 - out) > 0.002) actor.invalidate()

      /* รอยฉีก + ฟ้าเต็มจอ */
      const f = flood.current
      if (p >= TEAR_AT) armed = true
      else if (p < TEAR_BACK) armed = false
      tearT = reduce ? (p >= TEAR_AT ? TEAR_MS : 0) : Math.min(TEAR_MS, Math.max(0, tearT + (armed ? dt : -dt * 2.5)))
      /* ลูกศรของ Joe พุ่งจากนอกจอซ้ายผ่านกลางจอออกขวา (ลากรอยตาม) · รอยบานตามหลังจนเปิดทั้งจอ */
      const asp = (window.innerWidth || 1) / vh
      const run = clamp01(tearT / TEAR.run)
      /* พุ่งแบบ slate: ออกตัวไว ชะลอปลายนิดเดียว (easeInOutQuart เอียงไปข้างหน้า) */
      const ease = run < 0.4 ? 0.5 * Math.pow(run / 0.4, 3) * 0.6 : 0.3 + 0.7 * (1 - Math.pow(1 - (run - 0.4) / 0.6, 3))
      f.k = tearT > 0 ? Math.max(1e-3, run) : 0
      f.tipX = -0.06 * asp + 1.3 * asp * ease
      f.tipY = 0.47 + 0.06 * Math.sin(run * 5.2)
      const o = clamp01((tearT - TEAR.openAt) / TEAR.open)
      f.open = 1 - Math.pow(1 - o, 3)
      const pl = puller.current
      if (pl) {
        const on = f.k > 0 && f.tipX < asp * 1.08
        pl.style.visibility = on ? 'visible' : 'hidden'
        if (on) {
          /* หันปลายลูกศรไปทางที่พุ่ง (ลูกศรในไฟล์ชี้ขึ้นซ้าย = −135°) */
          const dy = 0.06 * 5.2 * Math.cos(run * 5.2)
          const ang = (Math.atan2(dy, 1.3 * asp + 0.2) * 180) / Math.PI + 135
          pl.style.transform = `translate3d(${(f.tipX * vh).toFixed(1)}px, ${(f.tipY * vh).toFixed(1)}px, 0) rotate(${ang.toFixed(1)}deg) scale(1.5)`
        }
      }
      f.settle = smooth((tearT - TEAR.settleAt) / TEAR.settle)
      f.draw()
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
  }, [flood, actor])

  return (
    /*
     * marginBottom −100svh + zIndex: What I do ซ้อนอยู่ *ใต้* จอสุดท้ายของเรา — ระหว่างนั้นฉากเราตรึงคลุมไว้
     * พอจบ (p = 1) What I do ตรึงพอดี เราซ่อนฉากตัวเองในเฟรมเดียว ภาพเหมือนกันทุกพิกเซล (ฟ้า + เมฆสูตรเดียวกัน) จึงไม่เห็นรอยสลับ
     */
    <section ref={root} id={id} className={`relative w-full ${className}`} style={{ height: `${SLOP_VH * 100}svh`, marginBottom: '-100svh', zIndex: 10 }}>
      <div ref={stage} className="sticky top-0 h-svh w-full overflow-hidden">
        <div ref={bg} className="absolute inset-0" style={{ backgroundColor: '#000' }} aria-hidden />
        {/* ฟองแชต "..." ที่กำลังพิมพ์ — ดับไปกับม่านไฟดับ */}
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
        {/*
          * การ์ดเขียวมุมมน (มุมล่างซ้ายเป็นน้ำฟ้า) + ตัว Joe 3D — กล่องสูงกว่าการ์ด หัวล้นขอบบนได้
          * แคนวาสถูกตัดเฉพาะขอบล่างของการ์ด (ตัวจบที่ขอบล่างแบบภาพไอคอน) — แขน/การ์ด AI ยื่นเลยขอบข้างได้แบบฟองสบู่ใน ref
          */}
        <div
          ref={charRoot}
          className="pointer-events-none absolute right-[12vw] bottom-[7vh] w-[var(--cs)] [--cs:min(36vw,58vh)]"
          style={{ height: 'calc(var(--cs) * 1.32)', opacity: 0, visibility: 'hidden', transformOrigin: '50% 100%' }}
          aria-hidden
        >
          <div className="absolute inset-x-0 bottom-0 h-[var(--cs)] overflow-hidden rounded-[22%] bg-[#9de03a]">
            <div className="absolute -bottom-[48%] -left-[34%] size-[86%] rounded-full bg-[#33d4f6]" />
          </div>
          {/* แคนวาสกว้างกว่าการ์ด 35% ต่อข้าง (ของในมือยื่นเลยขอบได้) · ขอบล่างแคนวาส = ขอบล่างการ์ด ตัวจึงจบที่ขอบล่าง */}
          <div className="absolute inset-y-0 -right-[35%] -left-[35%]">
            <Suspense fallback={null}>
              <SlopJoe3D actor={actor} />
            </Suspense>
          </div>
        </div>
        {SlopPosePanel && (
          <Suspense fallback={null}>
            <SlopPosePanel actor={actor} />
          </Suspense>
        )}
        {LINES.map((ln, i) => {
          const words = ln.text.split(' ')
          const word = (w: string, j: number) => (
            <span
              key={j}
              ref={(e) => {
                ;(wordEls.current[i] ??= [])[j] = e
              }}
              className="inline-block will-change-[transform,opacity]"
              style={{ opacity: 0.14 }}
            >
              {w}
            </span>
          )
          return (
            <div
              key={i}
              ref={(e) => {
                lineEls.current[i] = e
              }}
              className="absolute top-[20%] left-[7vw] w-[min(48vw,980px)] text-left leading-[1.06] font-bold tracking-[-0.045em] text-white will-change-[transform,opacity]"
              style={{ visibility: 'hidden', fontFamily: STORY_FONT, fontSize: 'clamp(40px,5.6vw,108px)', textShadow: '0 4px 30px rgba(0,0,0,0.35)' }}
            >
              {words.flatMap((w, j) => (j > 0 ? [' ', word(w, j)] : [word(w, j)]))}
            </div>
          )
        })}
        <h2 className="sr-only">{LINES.map((l) => l.text).join(' ')}</h2>
      </div>
    </section>
  )
}
