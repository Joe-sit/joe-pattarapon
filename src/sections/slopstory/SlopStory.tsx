import { useEffect, useRef } from 'react'
import { PIX_SKY_GLSL, pixSkyTime } from '@/newhero/pixelSky'
import { getTuner } from '@/newhero/tuner'
import { STORY_FONT } from '@/sections/hero/workMotion'
import { PlayerArrow } from '@/components/playerCursorArrow'

/**
 * ช่วงคั่นก่อน What I do — "ยุคนี้เต็มไปด้วย AI slop และผมคือตัวที่ต่าง" (Joe 2026-12-06 · ref วิดีโอตาง่วงบนจอดำ
 * แล้วสีสาดเข้ามา ตาเบิกโพลง · ท่าเปลี่ยนเป็นรอยฉีกของ slateteams.com ตาม Joe 2026-12-06)
 *
 *   ไฟดับ      รับม่านเมฆขาวของ hero แล้วจอดับเป็นดำ · ตาของ Joe (แคปซูลแบบหน้า favicon) ลืมขึ้นมาครึ่งเดียว เบื่อ ๆ
 *   ประโยค     ข้อความใหญ่เผยทีละคำตามการเลื่อน (คำที่ยังไม่ถึงจาง) — ทีละประโยค · ตามองซ้ายขวา กะพริบเป็นระยะ
 *   ต่าง        "I'm the differentiator." — เคอร์เซอร์ของ Joe พุ่งเข้าจากซ้ายลากรอยฉีกทรงพัด ขอบเป็นแถบลายสีรุ้ง favicon ข้างในเป็นฟ้า · ตาเบิกโพลง
 *   ส่งต่อ      สีตกตะกอนเป็นฟ้าพิกเซลสูตรเดียวกับ What I do (newhero/pixelSky) — section ถัดไปรับต่อไม่มีรอย
 *
 * ทุกท่าคิดจากระยะเลื่อน (เลื่อนกลับ = ย้อน) ยกเว้นกะพริบตา/ลายไหลที่เดินตามเวลา · ห่างจอแล้วหยุดวาด
 */
export const SLOP_VH = 5

/** ข้อความ — แก้ได้ที่นี่ที่เดียว · [เริ่มเผย, จบเผย, เริ่มออก, จบออก] เป็นสัดส่วนของระยะเลื่อน section */
const LINES: { text: string; at: readonly [number, number, number, number] }[] = [
  { text: 'Everything online is starting to look the same.', at: [0.05, 0.22, 0.27, 0.31] },
  { text: 'Same prompts. Same layouts. Same AI slop.', at: [0.32, 0.5, 0.55, 0.59] },
  { text: "I'm the differentiator.", at: [0.6, 0.68, 0.94, 0.985] },
]
/** รอยฉีก [เริ่ม, เปิดเต็มจอ] · ฟ้าเต็มจอ (ตา/ข้อความจางออก) [เริ่ม, จบ] · ตาเบิก [เริ่ม, ยาว] */
const FLOOD = [0.63, 0.95] as const
const SETTLE = [0.95, 0.985] as const
const POP = [0.64, 0.04] as const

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

/**
 * ตาข้างหนึ่ง = ตาของหน้าตัวละคร (favicon / FaceShot): แคปซูลตันแนวตั้งสีเดียว ไม่มีตาขาว ไม่มีลูกตา
 * สัดส่วนกว้าง ≈ 0.45 ของสูง (วัดจาก favicon-512: ราว 21 × 46 px) · อารมณ์เล่าด้วยหนังตาบน (clip ตัดจากบน —
 * ไม่ทาสีทับ พื้นหลังเปลี่ยนสีได้) การขยับซ้ายขวา และการยืด/หด
 */
function Eye({ id, refs }: { id: string; refs: { lid: (el: SVGRectElement | null) => void; body: (el: SVGRectElement | null) => void; g: (el: SVGGElement | null) => void } }) {
  return (
    <svg viewBox="-40 -60 80 120" className="h-full w-auto overflow-visible" aria-hidden>
      <defs>
        <clipPath id={id}>
          <rect ref={refs.lid} x="-60" y="-60" width="120" height="120" />
        </clipPath>
      </defs>
      <g ref={refs.g}>
        <g clipPath={`url(#${id})`}>
          <rect ref={refs.body} x="-22.5" y="-50" width="45" height="100" rx="22.5" fill="#f9f6ef" />
        </g>
      </g>
    </svg>
  )
}

export function SlopStory({ id, className = '' }: { id?: string; className?: string }) {
  const root = useRef<HTMLElement>(null)
  const bg = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const eyesBox = useRef<HTMLDivElement>(null)
  const puller = useRef<HTMLDivElement>(null)
  const lineEls = useRef<(HTMLDivElement | null)[]>([])
  const wordEls = useRef<(HTMLSpanElement | null)[][]>([])
  const canvas = useRef<HTMLCanvasElement>(null)
  const flood = useFlood(canvas)
  const eye = useRef({ lid: [] as (SVGRectElement | null)[], body: [] as (SVGRectElement | null)[], g: [] as (SVGGElement | null)[] })

  useEffect(() => {
    const el = root.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let vis = false
    /* กะพริบ: นาฬิกาสุ่มช่วง 2.4–4.6 วิ · กะพริบหนึ่งครั้ง 160 ms */
    let nextBlink = performance.now() + 1800
    const frame = (now: number) => {
      raf = vis ? requestAnimationFrame(frame) : 0
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight || 1
      const p = reduce ? 0.7 : clamp01(-r.top / Math.max(1, r.height - vh))
      /* จบแล้ว = What I do ข้างใต้ตรึงพอดี ภาพเดียวกัน — ซ่อนฉากเรา (ไม่งั้นมันเลื่อนขึ้นทับ) */
      /* opacity ไม่ใช่ visibility — ลูกข้างใน (แคนวาส/ตา) ตั้ง visibility เองทุกเฟรม จะลบล้างของแม่ */
      if (stage.current) stage.current.style.opacity = !reduce && -r.top >= r.height - vh - 1 ? '0' : ''

      /* ไฟดับ: ขาว (ต่อจากม่านเมฆ) → ดำ */
      const dark = span(p, 0.0, 0.05)
      if (bg.current) {
        const c = Math.round(255 * (1 - dark))
        bg.current.style.backgroundColor = `rgb(${c},${c},${c})`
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
       * ตา (แคปซูลของหน้าตัวละคร): โผล่ตอนไฟดับ · เบื่อ = หนังตาตกครึ่ง เหลือบซ้ายขวาช้า ๆ · "AI slop" = หรี่ลงอีก
       * ต่าง = เบิกเต็ม ยืดสูงแล้วเด้งเข้าที่ · สีขาวบนจอดำ → ดำ (สีตาจริงของหน้า) ตอนรอยฉีกบานถึงตา
       */
      const appear = span(p, 0.02, 0.07)
      const slop = span(p, 0.44, 0.52)
      const pop = span(p, POP[0], POP[0] + POP[1])
      if (now > nextBlink + 150) nextBlink = now + 2400 + Math.random() * 2200
      const bk = now >= nextBlink ? Math.sin(((now - nextBlink) / 150) * Math.PI) : 0
      /* 0 = ลืมเต็ม · 1 = ปิดสนิท */
      const shut = 1 - appear * (1 - (0.5 + 0.16 * slop) * (1 - pop))
      const lid = Math.max(shut, bk)
      const look = Math.sin(now / 1600) * 9 * (1 - pop) * (1 - slop * 0.6)
      /* ยืดตอนเบิก: เกินนิดแล้วกลับ (ทรงตายังเป็นแคปซูลเดิม) */
      const stretch = 1 + 0.22 * Math.sin(Math.PI * clamp01((p - POP[0]) / (POP[1] * 1.6)))
      /* ตาเปลี่ยนเป็นดำตอนรอยฉีกบานถึงตา (ฟ้าอยู่หลังตาแล้ว) */
      const ink = span(flood.current.k, 0.42, 0.6)
      const c = Math.round(249 - 229 * ink)
      eye.current.lid.forEach((lr) => {
        if (!lr) return
        /* หนังตาบน: ขอบบนของ clip เลื่อนลง (เห็นเฉพาะส่วนล่างของแคปซูล) */
        lr.setAttribute('y', (-60 + 112 * lid).toFixed(2))
      })
      eye.current.g.forEach((g, n) => {
        if (!g) return
        /* ข้างขวาต่ำกว่านิดแบบหน้า favicon (หน้าเอียง) */
        g.setAttribute('transform', `translate(${look.toFixed(2)} ${n === 1 ? 5 : 0}) scale(1 ${stretch.toFixed(3)})`)
      })
      eye.current.body.forEach((b) => b?.setAttribute('fill', `rgb(${c},${Math.round(246 - 226 * ink)},${Math.round(239 - 219 * ink)})`))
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
        <div ref={bg} className="absolute inset-0" style={{ backgroundColor: '#fff' }} aria-hidden />
        <canvas ref={canvas} className="absolute inset-0 size-full" style={{ visibility: 'hidden', imageRendering: 'pixelated' }} aria-hidden />
        {/* ลูกศรที่ลากรอยฉีก = เคอร์เซอร์ของ Joe (ไฟล์เดียวกับเคอร์เซอร์ของหน้า) · จุดหมุน = ปลายลูกศร (20, 10) */}
        <div ref={puller} className="pointer-events-none absolute top-0 left-0 z-10" style={{ visibility: 'hidden', transformOrigin: '0 0' }} aria-hidden>
          <PlayerArrow className="absolute -top-[10px] -left-[20px] origin-[20px_10px]" />
        </div>
        {/* ตาสองข้างห่างกันแบบหน้าตัวละคร (ระยะระหว่างตา ≈ 2 เท่าของความสูงตา) */}
        <div ref={eyesBox} className="absolute top-[30%] left-1/2 flex h-[clamp(110px,18vh,210px)] gap-[clamp(120px,20vh,240px)]" style={{ opacity: 0, transform: 'translate(-50%, -50%)' }} aria-hidden>
          {[0, 1].map((n) => (
            <Eye
              key={n}
              id={`slop-lid-${n}`}
              refs={{
                lid: (e) => {
                  eye.current.lid[n] = e
                },
                body: (e) => {
                  eye.current.body[n] = e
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
