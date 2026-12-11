import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { PixelSkyLayer } from '@/components/PixelSkyLayer'
import { STORY_FONT } from '@/sections/hero/workMotion'
import type { BlindActor } from './BlindJoe3D'

const BlindJoe3D = lazy(() => import('./BlindJoe3D'))

/**
 * เรื่องแอบมองลอดมู่ลี่ (Joe 2026-12-07 ref โปสเตอร์คนแอบมองลอดมู่ลี่ — "ทำ story นี้" · วางหลังช่วงป้าย ก่อน What I do)
 * ข้อความเป็นของ Joe เอง (ไม่ใช้สโลแกนของแบรนด์ในโปสเตอร์) — แก้ที่ COPY ที่เดียว
 *
 * ชั้น (หลัง → หน้า): ฟ้าพิกเซล → ห้องมืด (หลังมู่ลี่) → ตัว Joe 3D ใกล้หน้า (./BlindJoe3D) → มู่ลี่ (แคนวาส 2D เว้นช่องรูปเลนส์) → ข้อความ
 * จังหวะ (p = ระยะเลื่อนในช่วงตรึง 0..1):
 *   0 → 0.1    มู่ลี่หุบปิดจากฟ้า (ต่อจากช่วงป้ายแบบภาพตรงกัน — ใบมู่ลี่เปิดสุดแทบมองไม่เห็น)
 *   0.1 → 0.25 หัวเรื่องขึ้นทีละบรรทัด
 *   0.24 → 0.36 กำปั้นดันใบมู่ลี่ขึ้นเป็นช่องเลนส์ ตา Joe โผล่ กลอกซ้ายขวา
 *   0.38 → 0.5 บรรทัดรอง (ส้ม) · 0.58 สบตาคนดู ยิ้ม · 0.62 "I design the way in."
 *   0.74 → 0.95 ช่องปิด Joe ลงไป ข้อความจาง มู่ลี่เปิดออกเป็นฟ้า → p = 1 สลับเป็น What I do (ฟ้าสูตรเดียวกัน ภาพตรงกัน)
 */
const COPY = {
  head: ['Your users are', 'already looking.'],
  sub: ["They just can't find", 'their way in yet.'],
  end: 'I design the way in.',
}
/** ใบมู่ลี่ทั้งจอ · สี (ผิวใบบน → ล่าง · ร่องระหว่างใบ · ขอบสว่างบนใบ) */
const SLATS = 13
const C_TOP = '#3567e6'
const C_BOT = '#2148c6'
const C_SEAM = '#13297c'
const C_LIP = 'rgba(150, 190, 255, 0.55)'
const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** ผังตามสัดส่วนจอ: แนวช่อง (y) · ตา (x) · หัวกว้าง · กำปั้น (x) · ช่องเปิดสูงสุดครึ่งหนึ่ง (สัดส่วนสูงจอ) */
function layout(W: number, H: number) {
  return W >= H ? { gy: 0.66, eyeX: 0.58, headW: 0.46, fistX: 0.24, A: 0.135 } : { gy: 0.6, eyeX: 0.56, headW: 0.86, fistX: 0.13, A: 0.09 }
}

/**
 * วาดมู่ลี่: ใบละแถบ ขอบบน/ล่างเป็นเส้นโค้งตามการดัน · c = ปิดแค่ไหน (0 = เปิด ใบบางเป็นเส้น) · o = ช่องเปิดแค่ไหน
 * ช่องรูปเลนส์ตรงแนว gy: ใบเหนือช่องดันขึ้น ใบใต้ช่องดันลง (ใกล้ช่องมาก ไกลช่องน้อย — ใบเบียดกัน) + ใบเหนือช่องโป่งขึ้นตรงกำปั้น
 * คืนขอบบนของช่องตรงกำปั้น (px) ให้ตั้งตำแหน่งกำปั้น
 */
function drawBlinds(g: CanvasRenderingContext2D, W: number, H: number, c: number, o: number, fx: number) {
  g.clearRect(0, 0, W, H)
  const L = layout(W, H)
  /* เปิดสุด = ไม่เหลือใบเลย (ภาพเท่าฟ้าล้วน — สลับกับช่วงก่อน/หลังได้ไม่เห็นรอย) */
  const none = c < 0.003
  const pitch = H / SLATS
  const k = Math.round((L.gy * H) / pitch)
  const yG = k * pitch
  const A = L.A * H
  const STEP = Math.max(6, Math.round(W / 120))
  const xs: number[] = []
  for (let x = 0; x <= W + STEP; x += STEP) xs.push(Math.min(x, W))
  const lens = (x: number) => Math.pow(Math.max(0, Math.sin((Math.PI * (x / W + 0.1)) / 1.2)), 0.7)
  const push = (x: number) => Math.exp(-(((x - fx * W) / (W * 0.07)) ** 2))
  /* ใบที่ i: เลื่อน (−ขึ้น +ลง) ตาม x */
  const shift = (i: number, x: number) => {
    if (o <= 0) return 0
    const above = i < k
    const dist = above ? k - 1 - i : i - k
    const fall = Math.exp(-dist / 1.4)
    const base = o * A * lens(x) * fall
    return above ? -base - o * H * 0.035 * push(x) * Math.exp(-dist / 0.8) : base
  }
  const hb = (pitch / 2) * Math.pow(c, 0.8)
  const upEdge = (x: number) => (k - 0.5) * pitch + hb + shift(k - 1, x)
  const dnEdge = (x: number) => (k + 0.5) * pitch - hb + shift(k, x)

  /* ร่องระหว่างใบ (ทึบตามความปิด) — เว้นช่องเลนส์ */
  if (c > 0.002) {
    g.save()
    g.globalAlpha = c
    g.beginPath()
    g.rect(0, 0, W, H)
    if (o > 0.001) {
      xs.forEach((x, n) => (n ? g.lineTo(x, upEdge(x)) : g.moveTo(x, upEdge(x))))
      for (let n = xs.length - 1; n >= 0; n--) g.lineTo(xs[n], dnEdge(xs[n]))
      g.closePath()
    }
    g.fillStyle = C_SEAM
    g.fill('evenodd')
    g.restore()
  }
  /* ใบ: วาดจากไกลช่องเข้าหาช่อง ใบใกล้ช่องทับใบไกล (ใบเบียดกันตอนดัน) */
  const order: number[] = []
  for (let i = 0; i < k; i++) order.push(i)
  for (let i = SLATS; i >= k; i--) order.push(i)
  for (const i of none ? [] : order) {
    const yc = (i + 0.5) * pitch
    if (yc - pitch > H + A || yc + pitch < -A) continue
    g.beginPath()
    xs.forEach((x, n) => (n ? g.lineTo(x, yc - hb + shift(i, x)) : g.moveTo(x, yc - hb + shift(i, x))))
    for (let n = xs.length - 1; n >= 0; n--) g.lineTo(xs[n], yc + hb + shift(i, xs[n]))
    g.closePath()
    const s0 = shift(i, W * 0.5)
    const gr = g.createLinearGradient(0, yc - hb + s0, 0, yc + hb + s0)
    gr.addColorStop(0, C_TOP)
    gr.addColorStop(1, C_BOT)
    g.fillStyle = gr
    g.fill()
    /* ขอบสว่างบนใบ */
    g.beginPath()
    xs.forEach((x, n) => (n ? g.lineTo(x, yc - hb + shift(i, x) + 1) : g.moveTo(x, yc - hb + shift(i, x) + 1)))
    g.strokeStyle = C_LIP
    g.lineWidth = Math.max(1, pitch * 0.03)
    g.stroke()
  }
  return { up: upEdge(fx * W), gapY: yG }
}

export function BlindStory({ id }: { id: string }) {
  const root = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const room = useRef<HTMLDivElement>(null)
  const joe = useRef<HTMLDivElement>(null)
  const heads = useRef<(HTMLSpanElement | null)[]>([])
  const subs = useRef<(HTMLSpanElement | null)[]>([])
  const end = useRef<HTMLParagraphElement>(null)
  const actor = useRef<BlindActor>({ rise: 0, look: 0, eyeX: 0.6, eyeY: 0.66, fistX: 0.33, fistY: 0.6, headW: 0.34 }).current
  const [near, setNear] = useState(false)

  useEffect(() => {
    const el = root.current
    const c = cv.current
    if (!el || !c) return
    const g = c.getContext('2d')
    if (!g) return
    let raf = 0
    let wasNear = false
    const show = (e: HTMLElement | null, v: number, up = 0.5) => {
      if (!e) return
      e.style.opacity = v.toFixed(3)
      e.style.transform = `translate3d(0, ${((1 - v) * up).toFixed(3)}em, 0)`
      e.style.visibility = v > 0.002 ? 'visible' : 'hidden'
    }
    const read = () => {
      raf = 0
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight || 1
      const vw = window.innerWidth || 1
      const isNear = r.top < vh * 1.5 && r.bottom > -vh * 0.5
      if (isNear !== wasNear) setNear((wasNear = isNear))
      if (!isNear) return
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - vh)))
      /* ส่งไม้แบบช่วงป้าย/AI slop: What I do ซ้อนอยู่ใต้จอเรา (marginBottom −100svh) — p = 1 ซ่อนจอเราในเฟรมเดียว */
      if (stage.current) stage.current.style.visibility = p < 0.999 ? 'visible' : 'hidden'
      const close = ss(0, 0.1, p) * (1 - ss(0.8, 0.95, p))
      const open = ss(0.24, 0.36, p) * (1 - ss(0.74, 0.84, p))
      const out = 1 - ss(0.76, 0.84, p)
      heads.current.forEach((e, i) => show(e, ss(0.1 + i * 0.05, 0.17 + i * 0.05, p) * out))
      subs.current.forEach((e, i) => show(e, ss(0.38 + i * 0.05, 0.45 + i * 0.05, p) * out))
      show(end.current, ss(0.62, 0.7, p) * out)
      if (room.current) room.current.style.opacity = close.toFixed(3)

      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const W = Math.round(vw * dpr)
      const H = Math.round(vh * dpr)
      if (c.width !== W || c.height !== H) {
        c.width = W
        c.height = H
      }
      const L = layout(vw, vh)
      const edge = drawBlinds(g, W, H, close, open, L.fistX)
      actor.rise = ss(0.22, 0.36, p) * (1 - ss(0.74, 0.86, p))
      actor.look = ss(0.58, 0.64, p)
      /* ยังไม่โผล่/ลงไปแล้ว = ซ่อนชั้นตัวละคร (หัวใหญ่บนจอแนวตั้ง ลงไม่พ้นกรอบ) */
      if (joe.current) joe.current.style.visibility = actor.rise > 0.001 ? 'visible' : 'hidden'
      actor.headW = L.headW
      actor.eyeX = L.eyeX
      actor.eyeY = edge.gapY / H + 0.01
      actor.fistX = L.fistX
      /* กำปั้นอยู่ใต้ขอบบนของช่องพอดี (ดันใบขึ้น) */
      actor.fistY = edge.up / H + 0.045
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read)
    }
    read()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [actor])

  return (
    <section id={id} ref={root} className="relative h-[400svh]" style={{ marginBottom: '-100svh', zIndex: 9 }} aria-label="Your users are already looking">
      <div ref={stage} className="sticky top-0 h-[100svh] w-full overflow-hidden">
        <PixelSkyLayer className="absolute inset-0 size-full" />
        {/* ห้องมืดหลังมู่ลี่ — เห็นผ่านช่องเท่านั้น · มู่ลี่เปิดออกตอนจบ ห้องจางเป็นฟ้า */}
        <div ref={room} className="absolute inset-0" style={{ background: 'radial-gradient(70% 60% at 55% 62%, #1b2f78 0%, #0c1848 70%)', opacity: 0 }} aria-hidden />
        {near && (
          <div ref={joe} className="absolute inset-0" style={{ visibility: 'hidden' }}>
            <Suspense fallback={null}>
              <BlindJoe3D actor={actor} />
            </Suspense>
          </div>
        )}
        <canvas ref={cv} className="absolute inset-0 size-full" aria-hidden />
        <div className="pointer-events-none absolute top-[11svh] left-[clamp(24px,8vw,140px)] max-w-[min(86vw,820px)]" style={{ fontFamily: STORY_FONT }}>
          <h2 className="m-0 text-[clamp(38px,5.4vw,84px)] leading-[1.04] font-bold tracking-[-0.02em] text-white">
            {COPY.head.map((l, i) => (
              <span
                key={l}
                ref={(e) => {
                  heads.current[i] = e
                }}
                className="block"
                style={{ visibility: 'hidden' }}
              >
                {l}
              </span>
            ))}
          </h2>
          <p className="m-0 mt-[0.5em] text-[clamp(22px,2.7vw,42px)] leading-[1.15] font-semibold text-[#f3ad6a]">
            {COPY.sub.map((l, i) => (
              <span
                key={l}
                ref={(e) => {
                  subs.current[i] = e
                }}
                className="block"
                style={{ visibility: 'hidden' }}
              >
                {l}
              </span>
            ))}
          </p>
        </div>
        <p ref={end} className="pointer-events-none absolute right-[clamp(24px,7vw,120px)] bottom-[9svh] m-0 text-[clamp(26px,3vw,46px)] font-bold tracking-[-0.01em] text-white" style={{ fontFamily: STORY_FONT, visibility: 'hidden' }}>
          {COPY.end}
        </p>
      </div>
    </section>
  )
}
