import { useEffect, useRef } from 'react'
import { PlayerArrow, PlayerHand } from './playerCursorArrow'

/**
 * เคอร์เซอร์แบบ multiplayer (ref Joe 2026-12-05: plnty.app) — วาดเอง ไม่ได้ใช้ไฟล์ของเขา
 *
 * หน้าตาทั้งหมดเป็นไฟล์ SVG ของ Joe (components/playerCursorArrow): ลูกศร (ไม่มีป้าย You แล้ว — Joe 2026-12-05) · มือแบ + You · มือนิ้วชี้
 * สถานะ: ปกติ = ลูกศร · ชี้ของกดได้ = มือนิ้วชี้ · กดค้าง = ยุบนิดหนึ่ง
 * มือแบ + You ไม่ใช้กับปุ่ม/ลิงก์ — มันอ่านเป็น "ลากได้" (Joe 2026-12-05: hover navbar แล้วเป็น drag)
 *
 * ซ่อนเคอร์เซอร์ระบบทั้งหน้า (html.player-cursor * { cursor: none }) — เฉพาะเมาส์จริง (pointer: fine)
 * ช่องพิมพ์ยังใช้ I-beam ของระบบ · "กดได้" ตัดสินจากชนิด element (กฎ cursor: none ทับค่าเดิมจนอ่านไม่ได้)
 * และจาก body.style.cursor ที่ฉาก 3D ตั้งตอนชี้ของกดได้ · tooltip "About me" ของตัวละครโผล่ = ซ่อนป้าย You
 */
const CLICKABLE = 'a, button, [role="button"], [role="link"], label, summary, select, .cursor-pointer, [data-cursor="pointer"], [style*="cursor: pointer"]'
/** ย่อทั้งชุด (ลูกศร มือ ป้าย) รอบจุดของเมาส์ — ไฟล์ของ Joe วาดมาใหญ่กว่าที่อยากเห็นบนจอ (Joe 2026-12-05: ลดลงหน่อย) */
const SCALE = 0.78
/**
 * morph ระหว่างลูกศรกับมือนิ้วชี้ (Joe 2026-12-06: เปลี่ยน state แล้วรูปต้อง morph เนียน ๆ ไม่ใช่สลับ)
 * ไฟล์ทั้งสองมีสามชั้นตรงกัน (ขอบดำนอก · พื้นขาว · ดำใน) — สุ่มจุดตามเส้นขอบแต่ละชั้นชั้นละ N จุด
 * (พิกัดเทียบจุดของเมาส์ของรูปนั้น) จับคู่จุดเริ่ม/ทิศให้ใกล้กันที่สุด แล้วไหลทุกจุดพร้อมกันแบบสปริงเด้งนิด
 * ตอนนิ่งใช้เส้นจริงของไฟล์ (คมเท่าเดิม) — ใช้รูปหลายเหลี่ยมเฉพาะระหว่าง morph
 */
const N = 120
const MORPH_MS = 280
const HOT = { arrow: [20, 10], hand: [22, 6] } as const
const FILLS = ['#191818', '#F9F9F8', '#191818']
type Pts = Float32Array
function samplePath(p: SVGPathElement, hx: number, hy: number): Pts {
  const out = new Float32Array(N * 2)
  const L = p.getTotalLength()
  for (let i = 0; i < N; i++) {
    const q = p.getPointAtLength((L * i) / N)
    out[i * 2] = q.x - hx
    out[i * 2 + 1] = q.y - hy
  }
  return out
}
/** เลื่อนจุดเริ่ม/กลับทิศของ b ให้ตรงกับ a มากที่สุด — morph จะไม่บิดไขว้ */
function align(a: Pts, b: Pts): Pts {
  let best = Infinity
  let bk = 0
  let bdir = 1
  for (const dir of [1, -1]) {
    for (let k = 0; k < N; k++) {
      let d = 0
      for (let i = 0; i < N; i++) {
        const j = (((k + dir * i) % N) + N) % N
        const dx = a[i * 2] - b[j * 2]
        const dy = a[i * 2 + 1] - b[j * 2 + 1]
        d += dx * dx + dy * dy
        if (d >= best) break
      }
      if (d < best) {
        best = d
        bk = k
        bdir = dir
      }
    }
  }
  const out = new Float32Array(N * 2)
  for (let i = 0; i < N; i++) {
    const j = (((bk + bdir * i) % N) + N) % N
    out[i * 2] = b[j * 2]
    out[i * 2 + 1] = b[j * 2 + 1]
  }
  return out
}
/** ออกตัวเร็ว เลยเป้านิดแล้วเข้าที่ (back ease) — ให้ความรู้สึกยืดหยุ่นแบบของนุ่ม */
const backOut = (t: number) => {
  const c = 1.9
  const u = t - 1
  return 1 + (c + 1) * u * u * u + c * u * u
}

const TEXT = 'input:not([type="button"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"]'

type Layer = { a: Pts; h: Pts; dA: string; dH: string }
/**
 * จุดของ morph ทั้งสามชั้น — สุ่มครั้งเดียวต่อการโหลดหน้า (ไฟล์ SVG ไม่เปลี่ยน)
 *
 * getPointAtLength 720 ครั้ง + จับคู่จุด กิน ~90ms (dev ~180ms) ถ้าทำตอนติดตัวฟังหลังม่านเปิด
 * จะตกกลางท่าไถลของตัวละครพอดี (Joe 2026-12-19 "กระตุกตอน slide") — จึงทำไว้ตั้งแต่ตอนม่านโหลดยังบังอยู่
 */
let layerCache: Layer[] | null = null
function buildLayers(src: HTMLElement | null): Layer[] {
  if (layerCache) return layerCache
  const srcA = src ? Array.from(src.querySelectorAll<SVGPathElement>('.pc-src-arrow path')) : []
  const srcH = src ? Array.from(src.querySelectorAll<SVGPathElement>('.pc-src-hand path')) : []
  if (srcA.length !== 3 || srcH.length !== 3) return []
  layerCache = srcA.map((pa, i) => {
    const a = samplePath(pa, HOT.arrow[0], HOT.arrow[1])
    return { a, h: align(a, samplePath(srcH[i], HOT.hand[0], HOT.hand[1])), dA: pa.getAttribute('d') || '', dH: srcH[i].getAttribute('d') || '' }
  })
  return layerCache
}

/** live = เริ่มทำงาน (ติดตัวฟัง ซ่อนเคอร์เซอร์ระบบ) · mount ไว้ก่อนได้ ระหว่างนั้นแค่เตรียมจุดของ morph */
export function PlayerCursor({ live = true }: { live?: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const src = useRef<HTMLDivElement>(null)
  const morphG = useRef<SVGGElement>(null)
  /** ป้ายที่เคอร์เซอร์ — ข้อความเปลี่ยนตามของที่ชี้ (ตัวละคร = About me · event hero-label ส่งข้อความมาเอง) */
  const chip = useRef<HTMLSpanElement>(null)

  /* เตรียมจุดของ morph ตอนเบราว์เซอร์ว่าง (ระหว่างม่านโหลด) — ถ้าเปิดใช้ก่อนเสร็จ ตัวข้างล่างทำเองทันที */
  useEffect(() => {
    if (layerCache || !window.matchMedia('(pointer: fine)').matches) return
    const run = () => buildLayers(src.current)
    /* Safari ไม่มี requestIdleCallback */
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(run, { timeout: 1500 })
      return () => window.cancelIdleCallback(id)
    }
    const id = setTimeout(run, 300)
    return () => clearTimeout(id)
  }, [])

  useEffect(() => {
    if (!live || !window.matchMedia('(pointer: fine)').matches) return
    const el = root.current
    if (!el) return
    const st = { x: -100, y: -100, onEl: false, about: false, down: false, hide: true, text: false, raf: 0 }
    /* morph: จุดของสามชั้น (ลูกศร / มือ ที่จับคู่แล้ว) · ตอนนี้อยู่ที่ไหน (0 ลูกศร … 1 มือ) · กำลังไปไหน */
    const g = morphG.current
    const paths = g ? Array.from(g.querySelectorAll('path')) : []
    const layers = buildLayers(src.current)
    const mo = { at: 0, from: 0, to: 0, t0: 0 }
    const paint = (now: number) => {
      if (!g || !layers.length) return false
      const k = Math.min(1, (now - mo.t0) / MORPH_MS)
      mo.at = mo.from + (mo.to - mo.from) * backOut(k)
      if (k >= 1) {
        /* นิ่ง = เส้นจริงของไฟล์ (คมเท่าเดิม) เลื่อนให้จุดของเมาส์อยู่ที่ 0,0 */
        const hand = mo.to > 0.5
        const [hx, hy] = hand ? HOT.hand : HOT.arrow
        g.setAttribute('transform', `translate(${-hx} ${-hy})`)
        layers.forEach((l, i) => paths[i].setAttribute('d', hand ? l.dH : l.dA))
        return false
      }
      g.removeAttribute('transform')
      const m = mo.at
      layers.forEach((l, i) => {
        let d = ''
        for (let j = 0; j < N; j++) {
          const x = l.a[j * 2] + (l.h[j * 2] - l.a[j * 2]) * m
          const y = l.a[j * 2 + 1] + (l.h[j * 2 + 1] - l.a[j * 2 + 1]) * m
          d += (j ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)
        }
        paths[i].setAttribute('d', d + 'Z')
      })
      return true
    }
    const draw = () => {
      st.raf = 0
      el.style.transform = `translate3d(${st.x}px, ${st.y}px, 0) scale(${SCALE})`
      /* ของ 3D ที่กดได้บอกผ่าน body.style.cursor — ฉากตั้งค่านี้ *หลัง* ตัวฟังของเรา (capture) จึงอ่านตอนวาด */
      const hand = st.onEl || st.about || document.body.style.cursor === 'pointer'
      /* ชี้ตัวละคร hero = มือนิ้วชี้ + ป้าย About me สไตล์เดียวกับป้าย You (แทน tooltip แยกตัวเดิม) */
      el.dataset.state = hand ? 'click' : 'pointer'
      const want = hand ? 1 : 0
      const now = performance.now()
      if (want !== mo.to) {
        /* เปลี่ยนกลางทาง = เริ่มจากรูปที่เห็นอยู่ตอนนี้ ไม่กระโดด */
        mo.from = mo.at
        mo.to = want
        mo.t0 = now
      }
      const moving = paint(now)
      /* ม่านเมฆเริ่มถม (เลื่อนเกิน 0.42 จอ) = พ้นตัวละครแล้ว ป้ายไม่ค้างลอยทับม่าน */
      el.dataset.about = st.about && !st.down && window.scrollY / Math.max(1, window.innerHeight) <= 0.42 ? '1' : '0'
      el.dataset.down = st.down ? '1' : '0'
      el.style.opacity = st.hide || st.text ? '0' : '1'
      if (moving) kick()
    }
    const kick = () => {
      if (!st.raf) st.raf = requestAnimationFrame(draw)
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      st.x = e.clientX
      st.y = e.clientY
      st.hide = false
      /* ซ่อนเคอร์เซอร์ระบบตอนเมาส์ขยับครั้งแรก ไม่ใช่ตอน mount — mount แล้วยังไม่รู้ตำแหน่ง จะมีช่วงที่จอไม่มีเคอร์เซอร์เลย */
      document.documentElement.classList.add('player-cursor')
      const t = e.target as Element | null
      st.text = !!t?.closest?.(TEXT)
      st.onEl = !!t?.closest?.(CLICKABLE)
      kick()
    }
    const down = () => {
      st.down = true
      kick()
    }
    const up = () => {
      st.down = false
      kick()
    }
    const leave = (e: PointerEvent) => {
      if (!e.relatedTarget) {
        st.hide = true
        kick()
      }
    }
    /* tooltip About me ของตัวละคร hero (หน้า /2026-final ฟัง event เดียวกันนี้)
       hero-label = ป้ายเดียวกันแต่ข้อความมากับ event (มือถือ wireframe = Selected work · newhero/WorkPhone) */
    const about = (e: Event) => {
      const d = (e as CustomEvent<{ on?: boolean; text?: string }>).detail
      st.about = !!d?.on
      if (st.about && chip.current) chip.current.textContent = d?.text ?? 'About me'
      kick()
    }
    const opt = { passive: true, capture: true }
    window.addEventListener('pointermove', move, opt)
    window.addEventListener('pointerdown', down, opt)
    window.addEventListener('pointerup', up, opt)
    document.addEventListener('pointerout', leave)
    window.addEventListener('hero-about', about)
    window.addEventListener('hero-label', about)
    window.addEventListener('scroll', kick, { passive: true })
    return () => {
      document.documentElement.classList.remove('player-cursor')
      window.removeEventListener('pointermove', move, opt)
      window.removeEventListener('pointerdown', down, opt)
      window.removeEventListener('pointerup', up, opt)
      document.removeEventListener('pointerout', leave)
      window.removeEventListener('hero-about', about)
      window.removeEventListener('hero-label', about)
      window.removeEventListener('scroll', kick)
      if (st.raf) cancelAnimationFrame(st.raf)
    }
  }, [live])

  /* วาดกล่องไว้เสมอ (ทึบ 0 ตาม CSS) — ถ้ารอ state ก่อนค่อยวาด effect จะหา element ไม่เจอแล้วไม่ติดตัวฟังเลย */
  return (
    <div ref={root} className="player-cursor-root" data-state="pointer" aria-hidden>
      {/* ต้นฉบับ (ไฟล์ของ Joe: ลูกศร · มือนิ้วชี้) — ซ่อนไว้ให้ effect อ่านเส้นไปสุ่มจุด · มือแบ (PlayerPalm) เก็บไว้ใช้กับของที่ลากได้ */}
      <div ref={src} className="pc-src">
        <PlayerArrow className="pc-src-arrow" />
        <PlayerHand className="pc-src-hand" />
      </div>
      {/* รูปที่เห็นจริง: สามชั้นเดียว morph ไปมาระหว่างลูกศรกับมือ (0,0 = จุดของเมาส์) · กดค้าง = ยุบนิดหนึ่ง */}
      <svg className="pc-morph" width="1" height="1" overflow="visible">
        <g ref={morphG}>
          {FILLS.map((c, i) => (
            <path key={i} fill={c} />
          ))}
        </g>
      </svg>
      <span ref={chip} className="pc-chip">
        About me
      </span>
    </div>
  )
}
