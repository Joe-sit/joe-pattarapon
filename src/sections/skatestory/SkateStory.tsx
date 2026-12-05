import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Cloud, Clouds } from '@react-three/drei'
import { SKILLS } from '@/sections/whatido/WhatIDo'
import { HeroRider, armPoseFromTuner, facePoseFromTuner } from '@/newhero/HeroRider'
import { HeroLights } from '@/newhero/heroLights'
import { DEFAULTS, getTuner, useTuner } from '@/newhero/tuner'
import { Gloss } from '@/newhero/NewHeroScene'
import { CameraFX } from '@/newhero/CameraFX'
import { deckTop } from '@/newhero/Skateboard'
import { baseKey, FRONT_LEG, getKeys, legFK, legIK, legWeight, type Key } from './skateKeys'

/**
 * What I do — ขี่แผ่นพุ่งกลางฟ้า (ref Joe 2026-12-05: คนยืนบนแผ่นใหญ่ มุมกล้องต่ำ · เอาองค์ประกอบ สีเป็นของเรา ไม่ใช้แบรนด์ใน ref)
 *
 *   บนซ้าย    หัวข้อใหญ่ชิดซ้าย + บรรทัดรองมีขีดหน้า (ชื่อทักษะจริงจากการ์ด)
 *   กลาง-ขวา  ตัวละคร HeroRider ตัวเดียวกับ hero ยืนบนสเกตบอร์ด เข่าย่อ แขนชู · กล้องต่ำใกล้เท้าหน้า เลนส์กว้าง เอียงภาพ
 *             (บอร์ด/เท้าหน้าใหญ่หน้าฉาก หัวเล็กด้านบน) — ท่า/กล้องใน skateKeys (กล้องวางเทียบหัว cam.onHead)
 *   รอบตัว    เหรียญทองปลิว (แทนใบเสร็จใน ref) · แฉกลม/เส้นความเร็ว 2D หลังตัว · เมฆ 3D ขอบจอ · เกรนทั้งฉาก
 *
 * ผูกกับการเลื่อน ย้อนได้: หัวข้อขึ้นทีละตัว → ตัวละครพุ่งขึ้นจากซ้ายล่างเข้าที่ + เหรียญหมุนเข้า → ค้างองค์ประกอบ (ดู RISE)
 * TODO(Joe, ยังไม่ทำ): จังหวะถัดไป = ยิงลำแสง (ref: คนส่องกล้องสองตา กรวยแสงเปิดเป็นอวกาศฟ้าเข้มมีของลอย) — รอสั่ง
 * ระบบท่าหลัก (skateKeys + SkateTimeline) ยังเป็นตัวคุมท่า/กล้อง — ส่วนของเรื่องสเกตเดิม (ลงบอร์ด จับบอร์ด ย่อก่อนพุ่ง การ์ด)
 * ยังอยู่ในโค้ด ไม่มีผลเมื่อชุดท่าไม่มีท่าของมัน
 *
 * ข้อความจริงเท่านั้น: การ์ด/บรรทัดรองใช้ชื่อและคำอธิบายจาก SKILLS (sections/whatido) — ย่อหน้าแนะนำยังไม่มี (INTRO ว่าง = ไม่วาด)
 */

/** ความสูงทั้ง section (หน่วยความสูงจอ) — ช่วงที่ตัวละครตรึงอยู่ = ความสูงนี้ลบหนึ่งจอ */
/* ฉากโปสเตอร์ (ดู RISE) — ช่วงตรึงยาว 1.2 จอ: หัวข้อ → ตัวละครลอยขึ้นจากเมฆ → ค้างองค์ประกอบ */
const SECTION_VH = 2.2
/** ม่านขาวรับช่วงจากม่านเมฆของ hero จางหมดเมื่อเลื่อนเข้ามาเท่านี้ (หน่วยจอ) */
const VEIL_VH = 0.18
const SKY = 'linear-gradient(180deg, #1f6fe0 0%, #3f8cf0 55%, #6aaaf5 100%)'
const INK = '#160f2a'

/** หัวเรื่อง — ประโยคเดียวกับที่ฟองคำพูดพิมพ์ก่อนเข้า What I do (sections/hero/BubbleTraveler: LINES[1]) */
const HEADLINE = ['Here is', 'what I do']
/** TODO(Joe): ย่อหน้าแนะนำใต้หัวเรื่อง (ref มีหนึ่งย่อหน้าชิดขวา) — ว่าง = ไม่วาด */
const INTRO = ''

const desc = (t: string) => SKILLS.find((k) => k.title === t)?.desc ?? ''
const isLorem = (s: string) => /lorem ipsum/i.test(s)
/**
 * การ์ดสี่ใบ — ตำแหน่งตาม ref: บนขวา · ขวา · ซ้าย · ล่างขวา
 * top = ระยะจากขอบบนของ section (หน่วยจอ) · x = ขอบซ้ายของการ์ด (สัดส่วนความกว้างกล่องเนื้อหา)
 */
/**
 * จังหวะเรื่อง (beat) — ทีละอย่าง ไม่โผล่พร้อมกันในจังหวะเดียว · ผูกกับการเลื่อน ย้อนได้
 *   หัวข้อ    จังหวะแรกอย่างเดียว (ตัวละครค้างท่าเปิด): แต่ละบรรทัดเลื่อนขึ้นจากใต้ขอบที่ซ่อนไว้ทีละบรรทัด
 *   การ์ด    ทีละใบตามลำดับงาน Research → Design → Code → Ship แต่ละใบมีช่วงของตัวเอง [from, to]:
 *            เข้า (จาง → ชัด, ยกขึ้น, ขยาย 0.88 → 1, เอียง → ตั้ง) · ค้างให้อ่าน (ลอยขึ้นช้า ๆ) ·
 *            ออก (ลอยขึ้นต่อ + จาง) ตอนใบถัดไปเข้า — บนจอมีไม่เกินสองใบช่วงสลับ
 *            วางสลับข้างให้ไม่บังตัวละครของท่าในช่วงนั้น (ดูท่าหลักใน skateKeys)
 *   x ขอบซ้ายการ์ด / y ขอบบนตอนกลางช่วง (สัดส่วนจอ)
 */
const CARDS = [
  { title: 'Research', body: desc('Research'), x: 0.58, y: 0.42, from: 0.27, to: 0.428 },
  { title: 'Design', body: desc('Design'), x: 0.7, y: 0.48, from: 0.41, to: 0.584 },
  { title: 'Code', body: desc('Coding'), x: 0.05, y: 0.42, from: 0.566, to: 0.74 },
  { title: 'Ship', body: '', x: 0.77, y: 0.45, from: 0.722, to: 0.913 },
].map((c) => ({ ...c, body: isLorem(c.body) ? '' : c.body }))
/** การ์ด: ช่วงเข้า/ออก (สัดส่วนความคืบหน้า) · ลอยขึ้นตลอดช่วงของมัน (สัดส่วนจอ) · ระยะเข้า/ออกแนวตั้ง */
/** การ์ดพักไว้ — Joe: ตอนนี้ทำแค่ท่ากำลังพุ่ง ยังไม่ต่อเรื่อง (ช่วงการ์ดเดิมผูกกับท่าสเกตที่เอาออก) */
const STORY_CARDS = false
const CARD_FADE = 0.05
const CARD_DRIFT = 0.1
const CARD_TRAVEL = 0.16
/**
 * จังหวะ 1 — หัวข้ออย่างเดียว (ยังไม่มีตัวละคร เส้นความเร็ว ควัน): หัวข้อใหญ่กลางจอ ตัวอักษรโผล่จากใต้ขอบบรรทัด
 * ทีละตัว เอียงแล้วตั้งตรง · ตัวแรกเริ่มที่ HEAD_IN[0] (ม่านขาวกำลังจาง) ตัวสุดท้ายเข้าที่ HEAD_IN[1]
 */
const HEAD_IN: Span = [0.04, 0.2]
/** ระยะของตัวอักษรหนึ่งตัว (สัดส่วนความคืบหน้า) — ที่เหลือของ HEAD_IN แบ่งเป็นระยะห่างระหว่างตัว */
const LETTER_DUR = 0.07
const HEAD_CHARS = HEADLINE.map((l) => [...l])
const HEAD_N = HEAD_CHARS.flat().filter((c) => c !== ' ').length
/**
 * What I do แบบโปสเตอร์ (ref: promex · Denis Svirgunov — Joe: เอาแค่องค์ประกอบ สีเป็นของเรา · main object big and bold)
 *   บนซ้าย    หัวข้อใหญ่ชิดซ้ายสองบรรทัด + บรรทัดรองมีขีดหน้า (ชื่อทักษะสี่อย่างจริงจากการ์ด)
 *   ขวา       ตัวละครใหญ่ มุมกล้องต่ำ เงยหน้ามองขึ้นซ้าย หัวล้นขอบขวา ตัวจมในเมฆ (ท่า pose ใน skateKeys)
 *   ซ้ายล่าง  เหรียญใหญ่เอียงเห็นสัน ลอยบนเมฆ อยู่หน้าตัวละคร ขอบล่างจมเมฆ
 *   เมฆ       ก้อนใหญ่ล่างจอ ทั้งหน้าและหลังตัวละคร เลื่อนช้าต่างระยะ (parallax)
 * จังหวะ (ความคืบหน้าของช่วงตรึง):
 *   HEAD_IN   หัวข้อขึ้นทีละตัว — ยังไม่มีตัวละคร
 *   RISE      ตัวละครลอยขึ้นจากใต้เมฆเข้าที่ (ท่า below → pose) · เหรียญหมุนลอยขึ้นตาม (COIN_RISE)
 *   ที่เหลือ   ค้างองค์ประกอบ กล้องดันเข้านิด (ท่า end) เมฆเลื่อน เหรียญแกว่ง
 */
const RISE: Span = [0.22, 0.55]
/** บรรทัดรองใต้หัวข้อ (ref: ขีดตั้ง + ข้อความเล็ก) — ชื่อทักษะจากการ์ด ไม่แต่งข้อความเอง */
const SUBLINE_IN: Span = [HEAD_IN[1] - 0.02, HEAD_IN[1] + 0.05]
/**
 * ก่อนพุ่งเข้ากล้อง (ท่า ACROSS → CHARGE) — ref Duo 2.37–2.73: ย่อเตรียม (anticipation) → ยืดแวบเดียว → พุ่ง
 *   สัดส่วนของทาง ACROSS→CHARGE: ย่อ 0.02–0.32 ปล่อยถึง 0.4 · ยืดพีกราว 0.42 คืนถึง 0.6 · ฝุ่นพุ่งเข้ากล้องตั้งแต่ 0.4
 *   fold ก้มตัว (องศา) · legUp ข้อเท้าเข้าหาสะโพก (หน่วย mascot) · drop จมทั้งตัว (หน่วยโลก) · squash/stretch สัดส่วนแกนตัว
 */
const ANTIC = { fold: 10, legUp: 0.45, drop: 0.1, squash: 0.1, stretch: 0.12 }

/** เกรน: noise ขาวดำจาก SVG (feTurbulence) ปูซ้ำ — ไม่มีไฟล์ภาพ */
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>",
)}")`
/** เครื่องมือ timeline จัดท่าเอง — dev เท่านั้น (production ไม่โหลดไฟล์นี้เลย) */
const SkateTimeline = import.meta.env.DEV ? lazy(() => import('./SkateTimeline')) : null

export function SkateStory({ id }: { id?: string }) {
  const sec = useRef<HTMLElement>(null)
  const sub = useRef<HTMLParagraphElement>(null)
  /** แฉกลม/เส้นความเร็วหลังตัว — เลื่อนตามการเลื่อน (ดู WindStreaks) */
  const wind = useRef<SVGSVGElement>(null)
  const veil = useRef<HTMLDivElement>(null)
  /** หัวข้อ — จางเข้าทีละบรรทัดครั้งเดียวตอนม่านขาวใกล้หมด (เขียน DOM ตรง ไม่ผ่าน state) */
  const head = useRef<HTMLHeadingElement>(null)
  /** การ์ดในฉาก — ตำแหน่งเขียน DOM ตรงทุกเฟรมเลื่อน (ดู read) */
  const cards = useRef<(HTMLElement | null)[]>([])
  /** ความคืบหน้าของช่วงตรึง 0..1 — ตัวละคร (ในแคนวาส) อ่านทุกเฟรม */
  const prog = useRef(0)
  /** section อยู่ในจอ — แคนวาสวาดเฉพาะตอนนี้ */
  const [live, setLive] = useState(false)

  useEffect(() => {
    const el = sec.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setLive(e.isIntersecting), { rootMargin: '20% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  /* ความคืบหน้าของช่วงตรึง 0..1 → ตัวละคร (ref) + เส้นความเร็ว/เส้นพื้น (CSS var) · เขียน DOM ตรง ไม่ผ่าน state */
  useEffect(() => {
    const el = sec.current
    if (!el) return
    let raf = 0
    const read = () => {
      raf = 0
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight || 1
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - vh)))
      prog.current = p
      if (sub.current) sub.current.style.opacity = seg(p, SUBLINE_IN).toFixed(3)
      /* แฉกลมโผล่พร้อมตัวละคร แล้วไหลเฉียงลงขวาช้า ๆ (ทิศตรงข้ามกับที่ตัวพุ่งไป = ขึ้นซ้าย) */
      if (wind.current) {
        const w = seg(p, RISE)
        wind.current.style.opacity = w.toFixed(3)
        wind.current.style.transform = `translate3d(${(p * WIND_DRIFT).toFixed(1)}px, ${(p * WIND_DRIFT * 0.6).toFixed(1)}px, 0)`
      }
      const v = veil.current
      if (v) v.style.opacity = String(1 - smooth(-r.top / (vh * VEIL_VH)))
      /* การ์ดเลื่อนขึ้นตามความคืบหน้า (หลังท่าเปิดเรื่อง) */
      CARDS.forEach((c, i) => {
        const el = cards.current[i]
        if (!el) return
        const enter = seg(p, [c.from, c.from + CARD_FADE])
        const exit = seg(p, [c.to - CARD_FADE, c.to])
        const a = enter * (1 - exit)
        if (a <= 0.001) {
          el.style.opacity = '0'
          el.style.visibility = 'hidden'
          return
        }
        el.style.visibility = 'visible'
        const life = Math.min(1, Math.max(0, (p - c.from) / (c.to - c.from)))
        const y = c.y + (0.5 - life) * CARD_DRIFT + (1 - enter) * CARD_TRAVEL - exit * CARD_TRAVEL
        const side = c.x < 0.5 ? -1 : 1
        el.style.opacity = a.toFixed(3)
        el.style.transform = `translate3d(0, ${(y * vh).toFixed(1)}px, 0) scale(${(0.88 + 0.12 * enter).toFixed(3)}) rotate(${((1 - enter) * side * 6 - exit * side * 3).toFixed(2)}deg)`
      })
      /* หัวข้อ จังหวะ 1: ตัวอักษรทีละตัวขึ้นจากใต้ขอบบรรทัด (กล่องบรรทัดซ่อนส่วนเกิน) เอียงแล้วตั้งตรง */
      const h = head.current
      if (h) {
        const step = (HEAD_IN[1] - HEAD_IN[0] - LETTER_DUR) / Math.max(1, HEAD_N - 1)
        h.querySelectorAll<HTMLElement>('[data-ch]').forEach((ch, i) => {
          const a = seg(p, [HEAD_IN[0] + step * i, HEAD_IN[0] + step * i + LETTER_DUR])
          ch.style.transform = `translate3d(0, ${((1 - a) * 115).toFixed(1)}%, 0) rotate(${((1 - a) * 14).toFixed(2)}deg)`
          ch.style.opacity = Math.min(1, a * 1.6).toFixed(3)
        })
      }
    }
    const on = () => {
      if (!raf) raf = requestAnimationFrame(read)
    }
    read()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => {
      window.removeEventListener('scroll', on)
      window.removeEventListener('resize', on)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <section ref={sec} id={id} className="relative w-full" style={{ height: `${SECTION_VH * 100}svh`, background: SKY }} aria-label="What I do">
      {/* ── กลาง: ช่องตัวละครตรึงจอ ── */}
      <div className="sticky top-0 h-[100svh] w-full overflow-hidden">
        <div ref={veil} className="pointer-events-none absolute inset-0 z-10 bg-white" aria-hidden />
        {/* เกรนทั้งฉาก (ref: เนื้อพ่นสีเม็ดละเอียด ทำให้ตัวละคร เมฆ เหรียญ หัวข้อ เป็นภาพเดียวกัน) — ใต้ม่านขาว เหนือทุกชั้น */}
        <div className="pointer-events-none absolute inset-0 z-[6]" style={{ backgroundImage: GRAIN, opacity: 0.32, mixBlendMode: 'overlay' }} aria-hidden />
        <WindStreaks svgRef={wind} />
        {/* หัวข้อบนซ้าย ชิดซ้าย — อยู่หลังตัวละคร */}
        <header className="pointer-events-none absolute top-0 left-0 px-[clamp(20px,6vw,120px)] pt-[clamp(72px,12svh,140px)]">
          <h2
            ref={head}
            aria-label={HEADLINE.join(' ')}
            className="m-0 text-left leading-[0.86] font-bold tracking-[-0.03em] text-white uppercase"
            style={{ fontFamily: 'var(--v3-display)', fontSize: 'clamp(52px, 8.2vw, 150px)', filter: 'drop-shadow(0 8px 28px rgba(10,30,120,0.3))' }}
          >
            {HEAD_CHARS.map((cs, li) => (
              <span key={li} className="block overflow-hidden pb-[0.06em]" aria-hidden>
                {cs.map((c, ci) =>
                  c === ' ' ? (
                    <span key={ci}> </span>
                  ) : (
                    <span key={ci} data-ch className="inline-block origin-bottom-left will-change-transform" style={{ transform: 'translate3d(0, 115%, 0)', opacity: 0 }}>
                      {c}
                    </span>
                  ),
                )}
              </span>
            ))}
          </h2>
          <p ref={sub} className="mt-[clamp(14px,2.4svh,28px)] mb-0 flex items-center gap-4 text-[clamp(15px,1.35vw,22px)] text-white/90" style={{ opacity: 0 }}>
            <span className="h-[1.1em] w-[2px] bg-white/70" aria-hidden />
            {CARDS.map((c) => c.title).join(' · ')}
          </p>
          {INTRO && <p className="mt-4 max-w-[400px] text-[17px] leading-snug text-white/90">{INTRO}</p>}
        </header>
        {/* ตัวละครสเกต — HeroRider ตัวเดียวกับ hero (ลายเสื้อ ผม หน้า บอร์ด ค่าจูนชุดเดียวกัน) ไม่ได้ปั้นใหม่ */}
        <div className="absolute inset-0" aria-hidden>
          {/**
           * แสง/เงาชุดเดียวกับ hero (NewHeroScene) ทุกชั้น — ขาดชั้นไหนตัวละครก็หน้าตาคนละตัว:
           *   flat        ไม่ tone map (hero ปิด ACES เป็นค่าตั้งต้น · ACES ทำสีซีด) + exposure เท่ากัน
           *   shadows     เงาจริงจากไฟ key ของ HeroLights (เงาใต้คาง ใต้แขน บนขา)
           *   Gloss       cel shading 3 ชั้น + ผิวด้าน (โหมด flat ของ hero)
           *   CameraFX    ขอบ rim สว่างจากขอบภาพ (rimFx ของ hero) · บัฟเฟอร์ของมันลบรอยหยักเอง ผ้าใบจึงปิด antialias
           * ไม่เติมไฟหน้า/ambient เพิ่ม — เคยเติมแล้วทุกหน้าสว่างเท่ากัน เงาหาย ทรงแบน
           */}
          <Canvas
            frameloop={live ? 'always' : 'never'}
            dpr={[1, 1.5]}
            shadows="soft"
            flat
            camera={{ fov: 30, position: [0, 0.9, 7], near: 0.1, far: 100 }}
            onCreated={({ camera }) => camera.lookAt(0, 0, 0)}
            gl={{ antialias: false, stencil: true, alpha: true, toneMappingExposure: DEFAULTS.exposure }}
            style={{ pointerEvents: 'none' }}
          >
            <HeroLook>
              <Rider prog={prog} />
              <Coin3D prog={prog} />
              <Suspense fallback={null}>
                <SkyClouds prog={prog} />
              </Suspense>
            </HeroLook>
          </Canvas>
        </div>
        {/* การ์ดในฉาก: หน้าตัวละคร ใต้ม่านขาว (z-5 < ม่าน z-10) · ตำแหน่งแนวตั้งเขียนทุกเฟรมเลื่อน */}
        {STORY_CARDS && CARDS.map((c, i) => (
          <article
            key={c.title}
            ref={(el) => {
              cards.current[i] = el
            }}
            className="pointer-events-none absolute top-0 z-[5] flex min-h-[30svh] w-[clamp(240px,19vw,340px)] flex-col justify-between rounded-[26px] bg-[#f3efff] p-6 shadow-[0_12px_40px_rgba(10,30,120,0.18)] will-change-transform"
            style={{ left: `${c.x * 100}%`, transform: `translateY(${c.y * 100}svh)`, opacity: 0, visibility: 'hidden', color: INK }}
          >
            <h3 className="m-0 text-[clamp(36px,3.6vw,56px)] leading-none font-bold tracking-[-0.02em]" style={{ fontFamily: 'var(--v3-display)' }}>
              {c.title}
            </h3>
            {c.body && <p className="mt-8 mb-0 text-[16px] leading-snug text-[#5b5470]">{c.body}</p>}
          </article>
        ))}
      </div>
      {SkateTimeline && (
        <Suspense fallback={null}>
          <SkateTimeline sectionId={id ?? 'what-i-do'} />
        </Suspense>
      )}
    </section>
  )
}

/* ---------- แสงชุดเดียวกับ hero ---------- */

/** สีฟ้าของ hemisphereLight ใน hero (BG_MID ของ NewHeroScene) — ให้ด้านบนของตัวรับฟ้าสีเดียวกัน */
const HERO_SKY = '#5cb8ee'

/** ไฟ + cel shading + rim ของ hero อ่านจาก tuner ตัวเดียวกับ NewHeroScene (เงื่อนไขเปิด/ปิดเหมือนกันทุกตัว) */
function HeroLook({ children }: { children: React.ReactNode }) {
  const t = useTuner()
  const flat = t.flat > 0.5
  const cel = flat
    ? { edge: t.flatEdge, hiEdge: t.flatHiEdge, soft: t.flatSoft, shadow: t.flatShadow, lit: t.flatLit, hi: t.flatHi, tint: t.flatTint }
    : null
  return (
    <>
      <HeroLights skyTint={HERO_SKY} />
      <Gloss on={flat || t.gloss > 0.5} rough={flat ? 1 : t.glossRough} env={flat ? t.flatEnv : t.glossEnv} cel={cel}>
        {children}
      </Gloss>
      {t.rimFx > 0.5 && (
        <CameraFX
          rim={t.rimFxInt}
          rimW={t.rimFxW}
          rimSoft={t.rimFxSoft}
          rimThresh={t.rimFxThresh}
          rimMix={t.rimFxMix}
          rimAngle={t.rimFxAngle}
          rimFall={t.rimFxFall}
          rimShade={t.rimFxShade}
          rimBack={t.rimFxBack}
          tone={t.flatTone > 0.5 ? 1 : 0}
        />
      )}
    </>
  )
}

/* ---------- ตัวละคร ---------- */

/** ความสูงของตัวละคร (รวมบอร์ด) ที่ grow = 1 — หน่วยโลก */
const RIDER_H = 2.5
const RAD = Math.PI / 180
/** ท่าลำตัวใน Rider (Rider.jsx: body rotation) ของท่า hero — ผสมตามน้ำหนัก hero ของท่าหลัก */
const BODY_LEAN: [number, number, number] = [0.06, -0.35, -0.12]
/**
 * ข้อต่อแขน (armPoseFromTuner) เป็นชุดมุม Euler สามแกนต่อข้อ — ผสมระหว่างท่าหลักด้วย quaternion ทีละข้อ
 * (ผสมตัวเลขมุมตรง ๆ แล้วแขนบิดควงระหว่างทาง: ศอกฝั่งแก้วของ hero บิดอยู่ 84° ไล่ลงศูนย์ = หมุนเกือบครึ่งรอบ)
 * ทิศแขนชี้ (aimX/Y/Z) ผสมด้วย slerp ของทิศ · ช่องอื่น (ระยะเลื่อน, ขนาด) ผสมเป็นตัวเลข
 */
const ARM_JOINTS = [
  ['aimRotX', 'aimRotY', 'aimRotZ'],
  ['elbowX', 'elbowY', 'elbowZ'],
  ['wristX', 'wristY', 'wristZ'],
  ['mugRotX', 'mugRotY', 'mugRotZ'],
  ['mugShX', 'mugShY', 'mugShZ'],
  ['mugElX', 'mugElY', 'mugElZ'],
  ['mugWristX', 'mugWristY', 'mugWristZ'],
] as const
const ARM_AIM = ['aimX', 'aimY', 'aimZ'] as const
const ARM_SLERPED = new Set<string>([...ARM_JOINTS.flat(), ...ARM_AIM])
/** บอร์ด — ซ่อนไว้ (Joe: ไม่เอาท่าสเกตแล้ว ตอนนี้ท่ากำลังพุ่งอย่างเดียว) · ระบบวางบอร์ดใต้เท้ายังทำงาน เปิดคืนได้ทันที */
const SHOW_BOARD = true
/** แว่น (visor) ของฉากโปสเตอร์รอบก่อน — ปิดไว้ (Joe เปลี่ยนเป็นฉากขี่แผ่นพุ่งกลางฟ้า) · เปิดคืนได้ทันที */
const SHOW_VISOR = false
/** Rider จัดบอร์ดให้แนบเท้าเองช่วงแรก (วัดจากท่าบอร์ด) — รอให้จัดเสร็จก่อนค่อยแตะบอร์ด */
const SETTLE_FRAMES = 60

type Span = readonly [number, number]
/**
 * ลงบอร์ด — เท้าแตะแผ่นตอนบอร์ดเชิดลงมาแนบเท้า: ขาซับแรงกระแทก + มือคว้าขอบบอร์ด
 *   จุดแตะ    กลางช่วงจากจบท่า OLLIE ถึงท่า GRAB (บอร์ดผ่อนเร็วกว่าตัว พลิกกลับเสร็จราวนี้) — อ่านจากท่าหลักทุกเฟรม
 *   dur       ช่วงซับแรงทั้งหมด: ยุบเร็ว (15% แรก) → คืนช้า เด้งเลยนิดหนึ่ง
 *   legUp     ข้อเท้าเข้าหาสะโพกตอนยุบสุด (หน่วย mascot) · fold/nod ก้มตัว/ก้มหัว (องศา) · drop ทั้งตัวจมลง (หน่วยโลก)
 *   grabIn    ช่วงเอื้อมมือหลังเท้าแตะ · มือปล่อยหลังค้างท่า GRAB ก่อนถึงท่า APPROACH
 *   grabFold  ก้มตัวเพิ่มตอนจับ · maxLift ยกเข่าช่วยเอื้อมได้สูงสุด (หน่วย mascot) · reach สัดส่วนระยะแขนที่ใช้
 *             (< 1 = กำปั้นเลยขอบบอร์ดเข้าไปนิด เห็นเป็นกำ ไม่ใช่แตะ)
 */
const LAND = { dur: 0.06, legUp: 0.3, fold: 3, nod: 3, drop: 0.05, grabIn: 0.03, grabFold: 10, maxLift: 1.25, reach: 0.95 }
/** ศอกเหยียด (POSE0 ของ Mascot) — ตอนจับบอร์ดศอกเหยียดตรง ฝ่ามือจึงอยู่บนแนวที่เล็ง */
const ELBOW_STRAIGHT = 0.35
const LAND_OUT = { c: 0, g: 0 }

/** ซับแรง c (0..1, ติดลบนิด = เด้งเลย) และน้ำหนักมือจับ g (0..1) ที่ความคืบหน้า p */
function landing(ks: Key[], p: number) {
  const find = (...ns: string[]) => ks.find((k) => ns.includes(k.name))
  const o = find('ollie') ?? baseKey('ollie')
  /* ref: บอร์ดกลับใต้เท้าใน 2 เฟรมที่ท่า LAND แล้วมือจับหัวบอร์ดค้างไว้จนถึงท่า RELEASE (ชุดท่าเก่า: grab / approach) */
  const gk = find('land', 'grab')
  const ap = find('release', 'approach')
  /* ชุดท่าที่ไม่มีลงบอร์ด (ตอนนี้: ท่าพุ่งอย่างเดียว) — ไม่ซับแรง ไม่จับบอร์ด */
  if (!gk || !ap) {
    LAND_OUT.c = 0
    LAND_OUT.g = 0
    return LAND_OUT
  }
  const at = gk.at - (gk.at - (o.at + o.hold)) * 0.15
  const s = (p - at) / LAND.dur
  let c = 0
  if (s > 0 && s < 1) {
    const r = (s - 0.15) / 0.85
    c = s < 0.15 ? smooth(s / 0.15) : Math.exp(-4 * r) * Math.cos(Math.PI * 1.6 * r) * (1 - smooth((s - 0.85) / 0.15))
  }
  LAND_OUT.c = c
  LAND_OUT.g = seg(p, [at, at + LAND.grabIn]) * (1 - seg(p, [ap.at - 0.05, ap.at]))
  return LAND_OUT
}

/** หน้าการ์ตูน: เลื่อน (สัดส่วนความกว้างหน้า) / ย่อ เทียบค่า hero */
const FACE_SHIFT = { x: -0.08, scale: 0.9 }

/** ทาง ACROSS → CHARGE ที่ p เป็นสัดส่วน (0 = ท่า ACROSS, 1 = ท่า CHARGE, เกิน 1 ต่อไปถึงท้ายเรื่อง) — อ่านท่าที่ใช้จริง */
function runUp(ks: Key[], p: number) {
  const a = ks.find((k) => k.name === 'across')
  const b = ks.find((k) => k.name === 'charge')
  if (!a || !b) return -1
  return (p - a.at - a.hold) / Math.max(1e-4, b.at - a.at - a.hold)
}
/** กระพือแขนตอนเตรียมพุ่ง (ref Duo 2.37–2.60 ตีปีกสองที): ทิศแขนชี้ขึ้น-ลง (หน่วยทิศ) / ไหล่แขนอีกข้าง (เรเดียน) */
const FLAP = { aim: 0.6, mug: 0.7 }
const MOVE_OUT = { c: 0, s: 0, shut: 0, flap: 0 }
/**
 * ท่าทับบนท่าหลักตามความคืบหน้า p — ย่อ c, ยืด s, หลับตายิ้ม shut (0..1), กระพือแขน flap (−1..1):
 *   SPREAD (ref Duo 2.17–2.73)  ระหว่างค้างท่า: ย่อตัว ไหลลง หลับตายิ้ม กระพือแขนสองที →
 *                               ออกจากท่าค้าง: ยืดตัว ลืมตา พุ่งเข้าท่าถัดไป (OLLIE)
 *   ACROSS → CHARGE             ย่อเตรียม → ยืดแวบเดียว → พุ่งเข้ากล้อง
 */
function moves(ks: Key[], p: number) {
  const u = runUp(ks, p)
  let c = smooth((u - 0.02) / 0.3) * (1 - smooth((u - 0.32) / 0.08))
  let s = smooth((u - 0.34) / 0.08) * (1 - smooth((u - 0.42) / 0.18))
  MOVE_OUT.shut = 0
  MOVE_OUT.flap = 0
  const i = ks.findIndex((k) => k.name === 'spread')
  const sp = ks[i]
  const nx = ks[i + 1]
  if (sp && nx && sp.hold > 0) {
    const w = (p - sp.at) / sp.hold
    const v = (p - sp.at - sp.hold) / Math.max(1e-4, nx.at - sp.at - sp.hold)
    c = Math.max(c, smooth(w / 0.45) * (1 - smooth((w - 0.88) / 0.12)))
    s = Math.max(s, smooth(v / 0.25) * (1 - smooth((v - 0.25) / 0.55)))
    MOVE_OUT.shut = smooth((w - 0.15) / 0.2) * (1 - smooth((w - 0.92) / 0.08))
    const f = Math.min(1, Math.max(0, (w - 0.25) / 0.65))
    MOVE_OUT.flap = Math.sin(f * Math.PI * 4) * Math.sin(f * Math.PI)
  }
  MOVE_OUT.c = c
  MOVE_OUT.s = s
  return MOVE_OUT
}

const FIT_BOX = new THREE.Box3()
const FIT_SIZE = new THREE.Vector3()
const FIT_C = new THREE.Vector3()
/** ผสมท่าด้วย quaternion (ใช้ซ้ำทุกเฟรม ไม่จองใหม่) */
const Q_A = new THREE.Quaternion()
const Q_B = new THREE.Quaternion()
const E_A = new THREE.Euler()
const V_A = new THREE.Vector3()
const V_B = new THREE.Vector3()
/** มือจับบอร์ด (ใช้ซ้ำทุกเฟรม) */
const G_S = new THREE.Vector3()
const G_H = new THREE.Vector3()
const G_K = new THREE.Vector3()
const G_UP = new THREE.Vector3()
const G_T = new THREE.Vector3()
const G_T2 = new THREE.Vector3()
const G_D = new THREE.Vector3()
const G_Q = new THREE.Quaternion()
const G_BOX = new THREE.Box3()
const V_UP = new THREE.Vector3()
/**
 * หัวของท่า POSE ในพิกัดโลก — กล้อง (cam.onHead) เหรียญ และเมฆ วางเทียบจุดนี้ (องค์ประกอบโปสเตอร์ล็อกกับหน้า)
 * HEAD_LOCAL = หัวจริงของริกในสเปซกลุ่มตัวละคร (วัดทุกเฟรมจากภาพเฟรมก่อน) · ค่าตั้งต้นก่อนโมเดลโหลด = เหนือจุดกลางตัว
 */
const HEAD_LOCAL = new THREE.Vector3(0, 0.9, 0)
const HEAD_ANCHOR = new THREE.Vector3(0, 0.9, 0)
const V_ZERO = new THREE.Vector3()
const M_INV = new THREE.Matrix4()
const M_REL = new THREE.Matrix4()
const B_ONE = new THREE.Box3()
const B_ROT = new THREE.Box3()
const FOOT_BOX = new THREE.Box3()

/** กล่องรวมของชิ้น mesh ในสเปซที่กำหนด (ส่งเมทริกซ์ผกผันของสเปซนั้น) — ชิ้นของตัวละครเป็นกล่องธรรมดา ไม่ใช่ skinned */
function boxIn(out: THREE.Box3, meshes: THREE.Mesh[], spaceInv: THREE.Matrix4) {
  out.makeEmpty()
  for (const m of meshes) {
    const g = m.geometry
    if (!g.boundingBox) g.computeBoundingBox()
    if (!g.boundingBox) continue
    out.union(B_ONE.copy(g.boundingBox).applyMatrix4(M_REL.multiplyMatrices(spaceInv, m.matrixWorld)))
  }
  return out
}

/** ช่วงท่าที่ p อยู่ → [ท่าก่อน, ท่าถัดไป, u 0..1 เส้นตรง] — แต่ละส่วนของร่างกายเอา u ไปผ่อนเอง (ดู ease) */
function between(ks: Key[], p: number): [Key, Key, number] {
  for (let i = 0; i < ks.length - 1; i++) {
    const a = ks[i]
    const b = ks[i + 1]
    if (p <= b.at || i === ks.length - 2) {
      const start = a.at + a.hold
      return [a, b, Math.min(1, Math.max(0, (p - start) / Math.max(1e-4, b.at - start)))]
    }
  }
  return [ks[0], ks[0], 0]
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * จังหวะแยกส่วน (overlapping action) — ทั้งตัวไม่ขยับพร้อมกันเป๊ะ ไม่งั้นดูเป็นหุ่นแข็ง
 *   body   ตัว ขา ลำตัว ตำแหน่ง กล้อง — ค่อย ๆ ออก ค่อย ๆ เข้า
 *   head   หัว/ตา นำ: เสร็จก่อนตัว (ref: หัวหันมาก่อน)
 *   board  บอร์ดตบเร็วตอนต้นแล้วผ่อน (ref: บอร์ดตบลงในเฟรมเดียว)
 *   arm    แขนตามหลังตัวนิดหนึ่ง (เหวี่ยงตาม)
 */
const ease = {
  body: (u: number) => smooth(u),
  head: (u: number) => smooth(u / 0.65),
  board: (u: number) => 1 - (1 - Math.min(1, u / 0.8)) ** 3,
  arm: (u: number) => smooth((u - 0.15) / 0.85),
}
const EASE_OUT = { body: 0, head: 0, board: 0, arm: 0 }
/**
 * การผ่อนของช่วงระหว่างสองท่า — ref ไหลต่อเนื่องหลายท่าโดยไม่หยุดที่ท่ากลางทาง:
 *   ช่วงเดี่ยว (ออกจากท่าค้าง และเข้าท่าค้าง/ท่าสุดท้าย)  ผ่อนแยกส่วนตาม ease (หัวนำ แขนตาม บอร์ดตบ)
 *   ช่วงแรกของสาย (ออกจากท่าค้าง → ท่าถัดไปที่ไม่ค้าง)   ออกตัวจากนิ่ง ไปจบด้วยความเร็วคงที่  2u² − u³
 *   ช่วงกลางสาย                                         ความเร็วคงที่ (u) ไม่หยุดที่ท่า
 *   ช่วงท้ายสาย (→ ท่าค้าง/ท่าสุดท้าย)                   รับความเร็วคงที่ แล้วผ่อนเข้านิ่ง  u + u² − u³
 * ในสาย ทุกส่วนใช้ค่าเดียวกัน — หัวนำ/แขนตามแบบช่วงเดี่ยวทำให้ส่วนนั้นถึงก่อนแล้วรอ = หยุดที่ทุกท่า
 */
function easeSeg(ks: Key[], a: Key, b: Key, u: number) {
  const fromRest = a.hold > 0 || a === ks[0]
  const toRest = b.hold > 0 || b === ks[ks.length - 1]
  if (fromRest && toRest) {
    EASE_OUT.body = ease.body(u)
    EASE_OUT.head = ease.head(u)
    EASE_OUT.board = ease.board(u)
    EASE_OUT.arm = ease.arm(u)
    return EASE_OUT
  }
  const v = fromRest ? 2 * u * u - u * u * u : toRest ? u + u * u - u * u * u : u
  EASE_OUT.body = EASE_OUT.head = EASE_OUT.board = EASE_OUT.arm = v
  return EASE_OUT
}

/**
 * ตัวละครอ่านความคืบหน้า (prog) ทุกเฟรม — ไม่ผ่าน React
 * ขนาดจัดครั้งเดียวตอนโมเดลโหลดเสร็จ (Box3 ของตัวทั้งตัว ไม่หมุน) แล้วตั้งให้กลางตัวอยู่ที่จุดกำเนิด
 */
function Rider({ prog }: { prog: React.RefObject<number> }) {
  const g = useRef<THREE.Group>(null)
  const fit = useRef<THREE.Group>(null)
  const done = useRef(false)
  const frames = useRef(0)
  /** กลุ่มบอร์ด / ลำตัวใน Rider (ลูกที่หนึ่ง/สองของกลุ่ม sway ใต้กิ่ง userData.rider) — หาครั้งเดียว */
  const board = useRef<THREE.Object3D | null>(null)
  const body = useRef<THREE.Object3D | null>(null)
  /** ชิ้นรองเท้า (ลูกของ ankleL/ankleR ที่ Mascot ตั้งชื่อไว้) — หาครั้งเดียว */
  const feet = useRef<THREE.Mesh[] | null>(null)
  /** กล่องของบอร์ดในสเปซตัวบอร์ดเอง (ไม่หมุน) — วัดครั้งเดียว */
  const boardBox = useRef<THREE.Box3 | null>(null)
  /** หัวของริก (Mascot ตั้งชื่อ HeadGroup) — หาครั้งเดียว */
  const headObj = useRef<THREE.Object3D | null>(null)
  /** แว่น (visor) แปะกับหัว — สร้างครั้งเดียวเมื่อแผ่นหน้าพร้อม ทิ้งตอนเลิกใช้ */
  const visor = useRef<ReturnType<typeof buildVisor>>(null)
  useEffect(() => () => visor.current?.dispose(), [])
  /** แขนที่คว้าบอร์ด: ไหล่ (Mascot ตั้งชื่อ PointShoulder) + กลุ่มมือ (ลูกที่ไม่ใช่ mesh ของ PointElbow) — หาครั้งเดียว */
  const shoulder = useRef<THREE.Object3D | null>(null)
  const hand = useRef<THREE.Object3D | null>(null)
  /** ยกเข่าช่วยเอื้อมของเฟรมก่อน (หน่วย mascot) — หักออกจากตำแหน่งบอร์ดที่วัดได้ ไม่ให้ค่าไล่ตามตัวเองจนแกว่ง */
  const liftPrev = useRef(0)
  /** ซับแรงของเฟรมนี้ — ลูปหลักใช้จมทั้งตัว */
  const landC = useRef(0)

  /** วัตถุท่าที่ริกอ่าน — เขียนใบเดิมทุกเฟรม ลำดับ −900 = ก่อนริกอ่าน */
  const leg = useRef({
    spread: 0,
    stagger: 0,
    L: { hipX: 0, hipY: 0, hipZ: 0, knee: 0, ankle: 0 },
    R: { hipX: 0, hipY: 0, hipZ: 0, knee: 0, ankle: 0 },
  }).current
  const torso = useRef({ leanX: 0, leanZ: 0, foldX: 0, foldY: 0, foldZ: 0, headX: 0 }).current
  const follow = useRef<Record<string, number>>({}).current
  const arm = useRef<Record<string, number>>({}).current
  const face = useRef<Record<string, number>>({}).current
  /** ท่าแขนของท่าหลักสองท่าที่กำลังผสม (ใช้ซ้ำทุกเฟรม) */
  const armA = useRef<Record<string, number>>({}).current
  const armB = useRef<Record<string, number>>({}).current

  useFrame(({ camera }) => {
    const tt = getTuner()
    const [a, b, u] = between(getKeys(), prog.current ?? 0)
    const es = easeSeg(getKeys(), a, b, u)
    const t = es.body
    const th = es.head
    const ta = es.arm
    const hero = mix(a.hero, b.hero, t)

    /* ลำตัว: ท่า hero × น้ำหนัก hero + พับ/เอียงของท่าหลัก · หัวเงย/ก้มผ่าน headX (ไม่ถูกหนีบเหมือน follow) */
    torso.leanX = tt.leanX * RAD * hero
    torso.leanZ = (tt.leanZ * hero + mix(a.lean, b.lean, t)) * RAD
    torso.foldY = tt.foldY * RAD * hero
    torso.foldZ = tt.foldZ * RAD * hero
    torso.foldX = (tt.foldX * hero + mix(a.fold, b.fold, t)) * RAD
    torso.headX = (tt.headX * hero + mix(a.headPitch, b.headPitch, th)) * RAD

    /* ลงบอร์ด: ยุบตัว ก้มหัวตามแรง · ก้มเพิ่มตอนมือจับ */
    const ld = landing(getKeys(), prog.current ?? 0)
    landC.current = ld.c
    torso.foldX += (ld.c * LAND.fold + ld.g * LAND.grabFold) * RAD
    torso.headX += ld.c * LAND.nod * RAD
    /* ย่อเตรียมก่อนพุ่ง: ก้มตัว + ยกเข่า (ลำตัวจม/ยืดอยู่ในลูปหลัก · แขน/ตาข้างล่าง) */
    const an = moves(getKeys(), prog.current ?? 0)
    torso.foldX += an.c * ANTIC.fold * RAD

    /**
     * มือคว้าขอบบอร์ด (ขอบข้างที่ใกล้ไหล่ กลางแผ่น) — ระยะเกินแขน = ยกเข่าดึงบอร์ดขึ้นมาหามือ
     * คิดจากตำแหน่งจริงของเฟรมก่อน (ไหล่, มือ, บอร์ด) จึงถูกทุกท่า/ทุกมุมกล้อง ไม่ต้องจูนแยก
     * ตำแหน่งบอร์ดที่วัดได้รวมค่ายกของเฟรมก่อนไว้แล้ว — หักออกก่อนแก้สมการ ค่าจึงนิ่ง ไม่ไล่ตามตัวเอง
     */
    let lift = 0
    let grabbing = false
    const root = g.current
    if (ld.g > 0.001 && root && board.current && boardBox.current && body.current) {
      if (!shoulder.current) {
        shoulder.current = root.getObjectByName('PointShoulder') ?? null
        hand.current = root.getObjectByName('PointElbow')?.children.find((c) => !(c as THREE.Mesh).isMesh) ?? null
      }
      const sh = shoulder.current
      const hd = hand.current
      if (sh?.parent && hd) {
        sh.getWorldPosition(G_S)
        G_BOX.setFromObject(hd).getCenter(G_H)
        const reach = G_S.distanceTo(G_H) * LAND.reach
        const k = sh.parent.getWorldScale(G_K).y
        G_UP.set(0, 1, 0).applyQuaternion(body.current.getWorldQuaternion(G_Q))
        const bb = boardBox.current
        /* ref: มือจับหัวบอร์ด — ครึ่งแผ่นฝั่งที่ใกล้กล้อง (ฝั่งที่ชี้มาหาคนดู) ขอบข้างที่ใกล้ไหล่ · แขน mascot สั้นกว่าตัวการ์ตูนใน ref
         * ปลายสุดแผ่นต้องยกเข่าเกินที่ขาพับได้ — จับกลางครึ่งหน้าแทน */
        const mx = (bb.min.x + bb.max.x) / 2
        const hx = (bb.max.x - bb.min.x) * 0.2
        board.current.localToWorld(G_T.set(mx - hx, tt.bdRideY, 0))
        board.current.localToWorld(G_T2.set(mx + hx, tt.bdRideY, 0))
        const ex = G_T2.distanceToSquared(camera.position) < G_T.distanceToSquared(camera.position) ? mx + hx : mx - hx
        board.current.localToWorld(G_T.set(ex, tt.bdRideY, bb.max.z))
        board.current.localToWorld(G_T2.set(ex, tt.bdRideY, bb.min.z))
        if (G_T2.distanceToSquared(G_S) < G_T.distanceToSquared(G_S)) G_T.copy(G_T2)
        G_T.addScaledVector(G_UP, -liftPrev.current * k)
        G_D.subVectors(G_S, G_T)
        const du = G_D.dot(G_UP)
        const disc = du * du - G_D.lengthSq() + reach * reach
        const lam = disc >= 0 ? du - Math.sqrt(disc) : du
        lift = Math.min(LAND.maxLift, Math.max(0, lam / k)) * ld.g
        G_T.addScaledVector(G_UP, lift * k)
        grabbing = true
      }
    }
    liftPrev.current = lift

    /**
     * ขา: ข้อเท้าเป้าหมาย = ผสมเป้าของสองท่า (เท้าเดินเป็นเส้นตรง ไม่กวาดเป็นวง) แล้ว IK
     * ข้อเท้าท่า hero คิดย้อนจากมุม tuner (forward kinematics) แล้วผสมตามน้ำหนัก hero
     * ผลรวม hipX + knee + ankle คงที่ตลอด (tuner: ผลรวมคงที่ = ฝ่าเท้าขนานแผ่น)
     */
    /* ขาใช้น้ำหนัก hero ของตัวเอง (legHero) — ท่าที่เป็น hero ทั้งตัวก็จัดขาเองได้ */
    const la = legWeight(a)
    const lb = legWeight(b)
    const legHero = mix(la, lb, t)
    leg.spread = tt.legSpread * legHero + mix(a.spread, b.spread, t) * (1 - legHero)
    leg.stagger = tt.legStagger * legHero
    for (const side of ['L', 'R'] as const) {
      const hipX = side === 'L' ? tt.hipLX : tt.hipRX
      const knee = side === 'L' ? tt.kneeL : tt.kneeR
      const ankle = side === 'L' ? tt.ankleL : tt.ankleR
      const [hz, hy] = legFK(hipX * RAD, knee * RAD)
      const isFront = side === FRONT_LEG
      const fa = isFront ? a.front : a.back
      const fb = isFront ? b.front : b.back
      const ka = mix(fa.z, hz, la)
      const kb = mix(fb.z, hz, lb)
      const ya = mix(fa.y, hy, la)
      const yb = mix(fb.y, hy, lb)
      /* ซับแรง + ยกเข่าช่วยมือเอื้อม — ข้อเท้าไม่ขึ้นเกินระดับใต้สะโพก (-0.45) ขาจะพับทะลุตัว · ค่าติดลบ (เด้งเลย) ผ่านได้ */
      const y0 = mix(ya, yb, t)
      const add = ld.c * LAND.legUp + an.c * ANTIC.legUp + lift
      const [h, k] = legIK(mix(ka, kb, t), add < 0 ? y0 + add : y0 + Math.max(0, Math.min(add, -0.3 - y0)))
      const o = leg[side]
      o.hipX = h
      o.knee = k
      o.ankle = (hipX + knee + ankle) * RAD - h - k
      /* บิด/กางสะโพกของท่า hero ตามน้ำหนัก hero ของทั้งตัว — เริ่มจัดขาเองในท่า hero แล้วท่าไม่กระตุก */
      o.hipY = (side === 'L' ? tt.hipLY : tt.hipRY) * RAD * hero
      o.hipZ = (side === 'L' ? tt.hipLZ : tt.hipRZ) * RAD * hero
    }

    /* หัว: ไม่ตามเมาส์ในฉากนี้ (เมาส์อยู่ตรงไหนก็ได้ตอนเลื่อน หัวสะบัดไม่มีเหตุผล) — ทิศหัวมาจากท่าหลัก */
    follow.headYaw = 0
    follow.headPitch = 0
    follow.headRoll = 0
    follow.headEase = tt.hfEase
    follow.headBaseYaw = mix(a.headYaw, b.headYaw, th)
    follow.headBaseRoll = 0
    follow.headBasePitch = 0
    follow.headFollow = tt.hfFollow
    follow.headCurve = tt.hfCurve
    follow.headDead = tt.hfDead
    follow.headBounce = tt.hfBounce
    follow.headIdleBack = tt.hfIdleBack

    /**
     * แขน: ท่าของแต่ละท่าหลัก = ท่าแขน hero ทับด้วยค่าของท่านั้น (ไม่ไล่มุมของ hero ลงศูนย์ — ต้นเหตุแขนบิดควง)
     * ผสมสองท่า: ข้อต่อ = slerp ของ quaternion, ทิศแขนชี้ = slerp ของทิศ, ที่เหลือเป็นตัวเลข
     */
    const heroArm = armPoseFromTuner(tt)
    Object.assign(armA, heroArm, a.arm)
    Object.assign(armB, heroArm, b.arm)
    for (const n in armA) if (!ARM_SLERPED.has(n)) arm[n] = mix(armA[n], armB[n] ?? armA[n], ta)
    for (const [x, y, z] of ARM_JOINTS) {
      Q_A.setFromEuler(E_A.set(armA[x] ?? 0, armA[y] ?? 0, armA[z] ?? 0))
      Q_B.setFromEuler(E_A.set(armB[x] ?? 0, armB[y] ?? 0, armB[z] ?? 0))
      E_A.setFromQuaternion(Q_A.slerp(Q_B, ta))
      arm[x] = E_A.x
      arm[y] = E_A.y
      arm[z] = E_A.z
    }
    V_A.set(armA.aimX, armA.aimY, armA.aimZ).normalize()
    V_B.set(armB.aimX, armB.aimY, armB.aimZ).normalize()
    Q_A.setFromUnitVectors(V_A, V_B)
    Q_B.identity().slerp(Q_A, ta)
    V_A.applyQuaternion(Q_B)
    arm.aimX = V_A.x
    arm.aimY = V_A.y + an.flap * FLAP.aim
    arm.aimZ = V_A.z
    arm.mugShZ -= an.flap * FLAP.mug

    /* มือจับบอร์ด: แขนเล็งหาขอบบอร์ด (สเปซแม่ของไหล่ — ทิศที่ริกใช้) · ปลดการหมุนทั้งแขน · ศอกเหยียด */
    const sh = shoulder.current
    if (grabbing && sh?.parent) {
      sh.parent.getWorldQuaternion(G_Q).invert()
      G_D.subVectors(G_T, G_S).applyQuaternion(G_Q).normalize()
      G_D.x *= (sh.userData.outward as number | undefined) ?? 1
      Q_A.setFromUnitVectors(V_A, G_D)
      Q_B.identity().slerp(Q_A, ld.g)
      V_A.applyQuaternion(Q_B)
      arm.aimX = V_A.x
      arm.aimY = V_A.y
      arm.aimZ = V_A.z
      arm.aimRotX *= 1 - ld.g
      arm.aimRotY *= 1 - ld.g
      arm.aimRotZ *= 1 - ld.g
      Q_A.setFromEuler(E_A.set(arm.elbowX, arm.elbowY, arm.elbowZ))
      Q_B.setFromEuler(E_A.set(0, 0, ELBOW_STRAIGHT))
      E_A.setFromQuaternion(Q_A.slerp(Q_B, ld.g))
      arm.elbowX = E_A.x
      arm.elbowY = E_A.y
      arm.elbowZ = E_A.z
    }

    /* ตาดำ: เหลือบแบบ hero (มองทางที่พุ่ง) → กลางตา (มองคนดู) ตามท่าหลัก */
    Object.assign(face, facePoseFromTuner(tt))
    const eyes = mix(a.eyes, b.eyes, th)
    face.pupilX = tt.fcPupilX * eyes
    face.pupilY = tt.fcPupilY * eyes
    /* หน้าทั้งชุดอยู่กลางผิวหน้าที่เห็นจริง (ระหว่างผมข้างสองฝั่ง) — ค่า hero เยื้องขวาและใหญ่ มุม 3/4 ของฉากนี้ตาขวาไปอยู่ใต้ผมข้าง */
    face.x = tt.fcX + FACE_SHIFT.x
    face.scale = tt.fcScale * FACE_SHIFT.scale
    /* ตาอยู่หลังแว่น (visor) — ไม่วาดตา/คิ้ว ไม่งั้นขอบล่างตาโผล่ใต้แว่นเป็นแถบขาว · ปากยังวาด (ref: ปากเด่นใต้แว่น) */
    if (SHOW_VISOR) {
      face.eye = 0
      face.brow = 0
    }
    face.shut = an.shut
  }, -900)

  useFrame(({ camera }) => {
    const o = g.current
    const f = fit.current
    if (!o || !f) return
    if (!done.current) {
      o.rotation.set(0, 0, 0)
      o.scale.setScalar(1)
      o.position.set(0, 0, 0)
      o.updateMatrixWorld(true)
      FIT_BOX.setFromObject(f)
      if (FIT_BOX.isEmpty()) return
      FIT_BOX.getSize(FIT_SIZE)
      if (FIT_SIZE.y < 1e-3) return
      const k = RIDER_H / FIT_SIZE.y
      FIT_BOX.getCenter(FIT_C)
      f.scale.setScalar(k)
      f.position.set(-FIT_C.x * k, -FIT_C.y * k, -FIT_C.z * k)
      done.current = true
    }
    const tt = getTuner()
    const [a, b, u] = between(getKeys(), prog.current ?? 0)
    const es = easeSeg(getKeys(), a, b, u)
    const t = es.body
    const tb = es.board
    /* หัวของท่า POSE (HEAD_ANCHOR): หัวจริงในสเปซกลุ่มตัว (เมทริกซ์ของเฟรมก่อนทั้งคู่ — ตรงกัน) → วางตามตำแหน่ง/มุม/ขนาดของท่า POSE */
    if (!headObj.current) headObj.current = f.getObjectByName('HeadGroup') ?? null
    if (headObj.current) o.worldToLocal(headObj.current.getWorldPosition(HEAD_LOCAL))
    if (SHOW_VISOR && !visor.current && headObj.current) {
      const fp = headObj.current.getObjectByName('FacePlane') as THREE.Mesh | undefined
      if (fp?.userData.basePos) visor.current = buildVisor(fp)
    }
    /* ภาพสะท้อนในแว่นเลื่อนตามการเลื่อนหน้า (เมฆในแว่นไหล) */
    if (visor.current) visor.current.tex.offset.x = (prog.current ?? 0) * VISOR.drift
    const pk = getKeys().find((k) => k.name === 'pose') ?? b
    Q_A.setFromEuler(E_A.set(pk.pitch * RAD, pk.yaw * RAD, pk.roll * RAD))
    HEAD_ANCHOR.copy(HEAD_LOCAL).multiplyScalar(pk.grow).applyQuaternion(Q_A).add(V_A.set(pk.x, pk.y, 0))
    const hero = mix(a.hero, b.hero, t)
    frames.current += 1
    if (!board.current) {
      f.traverse((c) => {
        if (!board.current && c.userData.rider) {
          board.current = c.children[0]?.children[0] ?? null
          body.current = c.children[0]?.children[1] ?? null
        }
      })
    }
    if (board.current) board.current.visible = SHOW_BOARD
    if (board.current && frames.current > SETTLE_FRAMES) {
      /* บอร์ด: มุมของท่าหลัก (บวกทับมุม hero ตามน้ำหนัก hero) · เขียนทุกเฟรม */
      /* ผสมด้วย quaternion (หมุนทางสั้นที่สุด) — ผสมมุมทีละแกนแล้วบอร์ดตีลังกาผ่านมุมแปลก ๆ ระหว่างท่า */
      Q_A.setFromEuler(E_A.set((tt.boardRotX * a.hero + a.board[0]) * RAD, (tt.boardRotY * a.hero + a.board[1]) * RAD, (tt.boardRotZ * a.hero + a.board[2]) * RAD))
      Q_B.setFromEuler(E_A.set((tt.boardRotX * b.hero + b.board[0]) * RAD, (tt.boardRotY * b.hero + b.board[1]) * RAD, (tt.boardRotZ * b.hero + b.board[2]) * RAD))
      board.current.quaternion.slerpQuaternions(Q_A, Q_B, tb)
      body.current?.rotation.set(BODY_LEAN[0] * hero, BODY_LEAN[1] * hero, BODY_LEAN[2] * hero)
      /**
       * บอร์ดอยู่ใต้ตัวละครทุกท่า (Joe) — ไม่ใช้ตำแหน่งบอร์ดของ hero (hero วางบอร์ดเยื้องหน้าตัวโดยตั้งใจ)
       * วัดในสเปซกลุ่ม sway (แม่ของบอร์ดกับลำตัว) ไม่ใช่สเปซโลก: ทั้งกลุ่มเอียง (roll ของท่า) "ใต้เท้า" ต้องเป็น
       * ใต้ตามแกนตัวละคร ไม่ใช่ใต้ตามจอ
       *   เท้า   กล่องของรองเท้าสองข้าง → กลางแนวนอน + ฝ่าเท้าที่ต่ำสุด
       *   บอร์ด  จุดยึดที่ต้องแตะฝ่าเท้า: บอร์ดหงาย = กลางหน้าแผ่น (deckTop) · บอร์ดตะแคง/คว่ำ (ท่าพลิก) = ยอดกล่อง
       *          ของบอร์ดที่หมุนแล้ว (ล้อ/ทรัคไม่ทะลุเท้า) · ผสมตามว่าหน้าแผ่นหงายแค่ไหน ไม่กระโดดระหว่างท่า
       *   + boardY ของ tuner = ระยะหน้าแผ่นถึงฝ่าเท้าชุดเดียวกับ hero
       */
      const sway = board.current.parent
      const bd = body.current
      if (bd && sway) {
        if (!feet.current) {
          const fs: THREE.Mesh[] = []
          for (const n of ['ankleL', 'ankleR']) bd.getObjectByName(n)?.traverse((c) => (c as THREE.Mesh).isMesh && fs.push(c as THREE.Mesh))
          if (fs.length) feet.current = fs
        }
        if (!boardBox.current) {
          const ms: THREE.Mesh[] = []
          board.current.traverse((c) => (c as THREE.Mesh).isMesh && ms.push(c as THREE.Mesh))
          board.current.updateWorldMatrix(true, true)
          boardBox.current = boxIn(new THREE.Box3(), ms, M_INV.copy(board.current.matrixWorld).invert())
        }
        const fm = feet.current
        const bb = boardBox.current
        if (fm && bb && !bb.isEmpty()) {
          bd.updateWorldMatrix(true, true)
          boxIn(FOOT_BOX, fm, M_INV.copy(sway.matrixWorld).invert())
          if (!FOOT_BOX.isEmpty()) {
            const bq = board.current.quaternion
            const bs = board.current.scale
            /*
             * ช่วงกลางของบอร์ด (ตามแนวยาว = แกน x ของบอร์ด) หมุนแล้ว → ยอดของมัน · ไม่ใช้กล่องทั้งแผ่น: บอร์ดเชิดหัว
             * ยอดกล่องทั้งแผ่นคือปลายหัว ตัวบอร์ดจะห้อยลงไปไกลจากเท้า
             */
            const cx = (bb.min.x + bb.max.x) / 2
            const c = (bb.max.x - bb.min.x) * 0.12
            B_ROT.copy(bb)
            B_ROT.min.x = cx - c
            B_ROT.max.x = cx + c
            B_ROT.applyMatrix4(M_REL.compose(V_ZERO, bq, bs))
            B_ROT.getCenter(V_A).setY(B_ROT.max.y)
            /* กลางหน้าแผ่นหลังหมุน */
            V_B.set(0, deckTop({ deckY: tt.bdRideY, deckThick: tt.bdThick } as Parameters<typeof deckTop>[0]) /* อ่านแค่สองช่องนี้ */, 0).applyMatrix4(M_REL)
            const up = V_UP.set(0, 1, 0).applyQuaternion(bq).y
            const w = smooth((up - 0.2) / 0.5)
            V_A.lerp(V_B, w)
            FOOT_BOX.getCenter(FIT_C)
            board.current.position.set(FIT_C.x - V_A.x, FOOT_BOX.min.y + tt.boardY * w - V_A.y, FIT_C.z - V_A.z)
          }
        }
      }
    }
    Q_A.setFromEuler(E_A.set(a.pitch * RAD, a.yaw * RAD, a.roll * RAD))
    Q_B.setFromEuler(E_A.set(b.pitch * RAD, b.yaw * RAD, b.roll * RAD))
    o.quaternion.slerpQuaternions(Q_A, Q_B, t)
    const pr = prog.current ?? 0
    const an = moves(getKeys(), pr)
    o.position.set(mix(a.x, b.x, t), mix(a.y, b.y, t) - landC.current * LAND.drop - an.c * ANTIC.drop, 0)
    /* ยืด/ย่อตามแกนตัว (สเกลของกลุ่มที่หมุนตามท่าแล้ว): ย่อเตรียม → ยืดตอนพุ่ง (moves) */
    const gr = mix(a.grow, b.grow, t)
    const st = -ANTIC.squash * an.c + ANTIC.stretch * an.s
    o.scale.set(gr * (1 - st / 2), gr * (1 + st), gr * (1 - st / 2))

    /* กล้อง: ตำแหน่ง/จุดเล็งของท่าหลัก ผสมเหมือนส่วนอื่น — คุมองค์ประกอบภาพทีละท่าได้ตรง ๆ */
    const cam = camera as THREE.PerspectiveCamera
    const ca = a.cam
    const cb = b.cam
    cam.fov = mix(ca.fov, cb.fov, t)
    /* onHead 1 = ตำแหน่ง/จุดเล็งเป็นระยะจากหัวของท่า POSE (HEAD_ANCHOR) — กล้องจัดหน้าได้ตรงไม่ต้องรู้ว่าหัวอยู่ไหนในโลก */
    const oh = mix(ca.onHead ?? 0, cb.onHead ?? 0, t)
    const hx = HEAD_ANCHOR.x * oh
    const hy = HEAD_ANCHOR.y * oh
    const hz = HEAD_ANCHOR.z * oh
    cam.position.set(mix(ca.x, cb.x, t) + hx, mix(ca.y, cb.y, t) + hy, mix(ca.z, cb.z, t) + hz)
    cam.lookAt(mix(ca.lookX, cb.lookX, t) + hx, mix(ca.lookY, cb.lookY, t) + hy, hz)
    /* เอียงกล้องรอบแนวที่มอง (cam.roll ของท่าหลัก) — ภาพทั้งโลกเอียงตามเข็ม */
    cam.rotateZ(camRoll(a, b, t) * RAD)
    cam.updateProjectionMatrix()

    /* ก่อน RISE จอมีแต่หัวข้อ — ไม่วาดตัว (ยกเว้นเฟรมแรก ๆ ใต้ม่านขาวทึบ ให้ shader คอมไพล์ก่อน ไม่กระตุก) */
    o.visible = pr >= RISE[0] || (pr === 0 && frames.current < 4)
  })
  return (
    <group ref={g} visible={false}>
      <group ref={fit}>
        {/* seamArms: ข้อต่อแขนไร้รอยต่อ — ฉากนี้มองตัวละครจากข้าง เห็นช่องที่ศอก/ไหล่ (hero ไม่เปิด ท่าแขนจูนกับริกเดิม) */}
        {/* ไม่ส่ง noLumber/noWind — แขนเหลี่ยม (lumberArms) กับลมที่เสื้อคือหน้าตาของตัวใน hero ปิดแล้วกลายเป็นแขนกลมของ GLB = คนละตัว */}
        <Suspense fallback={null}>
          <HeroRider torsoPose={torso as never} legPose={leg as never} followOverride={follow as never} armPose={arm as never} facePose={face as never} seamArms noIdle />
        </Suspense>
      </group>
    </group>
  )
}



/* ---------- วัสดุวาว (matcap) ---------- */

/**
 * matcap วาดเอง — ผิววาวแบบภาพประกอบ (ไฮไลต์บนซ้าย เงาลึกขอบ ขอบนอกสุดสว่างรับแสงหลัง แบบ rim ใน ref)
 * ไม่ต้องมี environment map · ไม่มีช่อง roughness Gloss จึงไม่แปลงเป็น cel แบน
 *   stops: [ตำแหน่ง 0..1 จากจุดไฮไลต์ถึงขอบ, สี]
 */
function matcap(stops: [number, string][], spec = 'rgba(255,255,255,0.9)') {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  if (!g) return null
  const base = g.createRadialGradient(104, 92, 6, 128, 128, 128)
  for (const [t, col] of stops) base.addColorStop(t, col)
  g.fillStyle = base
  g.fillRect(0, 0, 256, 256)
  const hi = g.createRadialGradient(92, 78, 0, 92, 78, 46)
  hi.addColorStop(0, spec)
  hi.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = hi
  g.fillRect(0, 0, 256, 256)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
/** ทองวาว: เหลืองสด → ส้มเข้มขอบ → ขอบนอกสุดสว่างอุ่น (rim) */
const GOLD_STOPS: [number, string][] = [[0, '#fff3c4'], [0.22, '#ffd24a'], [0.55, '#f3a414'], [0.82, '#a85c00'], [0.93, '#d98a12'], [1, '#ffd98a']]
/** พลาสติกฟ้าวาวของตัวแว่น */
const SHELL_STOPS: [number, string][] = [[0, '#dff1ff'], [0.25, '#8cc4ff'], [0.6, '#3f84e6'], [0.85, '#1f4fae'], [0.94, '#3a74d6'], [1, '#bfe2ff']]

/* ---------- แว่น (visor) — จุดเด่นที่สุดของฉาก ---------- */

/**
 * แว่นแผ่นหนาแบบ ref (โปสเตอร์ promex): กล่องขอบคมกว้างกว่าหน้า พาดทับตา หน้าแว่นสะท้อนท้องฟ้า+เมฆ
 * ขนาด/ตำแหน่งเทียบแผ่นหน้าการ์ตูน (FacePlane ของ Mascot: กว้าง W สูง H) — แปะกับหัวจึงตามทุกท่า
 *   w/h/d   กว้าง/สูง/หนา (สัดส่วน W, H, W) · y เลื่อนขึ้นจากกลางหน้า (สัดส่วน H) · sink จมเข้าหน้า (สัดส่วนความหนา)
 *   tilt    ก้มหน้าแว่นลงหากล้อง (องศา) — หัวเงย + กล้องต่ำ ไม่ก้มแล้วเห็นแต่ใต้ท้องแว่น · ref: เห็นหน้าแว่นเต็ม + ขอบบนสว่าง
 * ผิวแต่ละด้าน (ref: หน้าสะท้อนฟ้าสว่าง บนสว่างสุด ข้างเข้มกว่า):
 *   หน้า   ภาพสะท้อนวาดเอง (ฟ้าไล่สี เมฆนุ่มขอบชมพูอ่อน แสงพาดเฉียง) basic ไม่โดนไฟ — สว่างเด่นเสมอ · เลื่อนตามการเลื่อน
 *   บน    สีฟ้าซีดเกือบขาว (ขอบรับแสง) · ข้าง/ล่าง พลาสติกฟ้าวาว (matcap) · หลัง เข้ม
 */
const VISOR = { w: 1.5, h: 0.56, d: 0.3, y: 0.1, sink: 0.12, drift: 0.35, tilt: 26 }
const VISOR_COL = { top: '#e4f3ff', bottom: '#9fc2f2', back: '#163a78' }

/** ภาพสะท้อนบนหน้าแว่น — canvas ครั้งเดียว วนซ้ำแนวนอน (เลื่อน offset ตามการเลื่อนหน้า) */
function visorReflection() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 320
  const g = c.getContext('2d')
  if (!g) return null
  const sky = g.createLinearGradient(0, 0, 0, c.height)
  sky.addColorStop(0, '#d9efff')
  sky.addColorStop(0.35, '#9ccfff')
  sky.addColorStop(0.75, '#5b9cf0')
  sky.addColorStop(1, '#3a76d6')
  g.fillStyle = sky
  g.fillRect(0, 0, c.width, c.height)
  let s = 5
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const puff = (x: number, y: number, r: number) => {
    for (const dx of [-c.width, 0, c.width]) {
      /* ขอบล่างชมพูอ่อน (แสงสะท้อนอุ่นแบบ ref) แล้วขาวทับเยื้องขึ้น = เมฆมีปริมาตร */
      const warm = g.createRadialGradient(x + dx, y + r * 0.25, 0, x + dx, y + r * 0.25, r)
      warm.addColorStop(0, 'rgba(255,214,228,0.85)')
      warm.addColorStop(1, 'rgba(255,214,228,0)')
      g.fillStyle = warm
      g.beginPath()
      g.arc(x + dx, y + r * 0.25, r, 0, Math.PI * 2)
      g.fill()
      const white = g.createRadialGradient(x + dx, y, 0, x + dx, y, r * 0.9)
      white.addColorStop(0, 'rgba(255,255,255,0.95)')
      white.addColorStop(0.6, 'rgba(255,255,255,0.7)')
      white.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = white
      g.beginPath()
      g.arc(x + dx, y, r * 0.9, 0, Math.PI * 2)
      g.fill()
    }
  }
  /* แถวเมฆสะท้อนครึ่งล่าง (ref: เมฆในแว่นอยู่ต่ำ ฟ้าเหนือเมฆ) */
  for (let i = 0; i < 9; i++) {
    const cx = (i + rnd() * 0.6) * (c.width / 9)
    const cy = c.height * (0.6 + rnd() * 0.16)
    for (let k = 0; k < 4; k++) puff(cx + (rnd() - 0.5) * 90, cy - rnd() * 30, 34 + rnd() * 34)
  }
  /* แสงพาดเฉียงสองเส้น (เงาวาวของผิวแว่น) */
  g.save()
  g.globalCompositeOperation = 'lighter'
  for (const [x0, wdt, a] of [[300, 120, 0.22], [470, 46, 0.18]] as const) {
    const gr = g.createLinearGradient(x0, 0, x0 + wdt, 0)
    gr.addColorStop(0, 'rgba(255,255,255,0)')
    gr.addColorStop(0.5, `rgba(255,255,255,${a})`)
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.beginPath()
    g.moveTo(x0 + 120, 0)
    g.lineTo(x0 + 120 + wdt, 0)
    g.lineTo(x0 + wdt, c.height)
    g.lineTo(x0, c.height)
    g.closePath()
    g.fill()
  }
  g.restore()
  /* ขอบบนสว่าง (รับแสงจากด้านบน) */
  const lip = g.createLinearGradient(0, 0, 0, 26)
  lip.addColorStop(0, 'rgba(255,255,255,0.9)')
  lip.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = lip
  g.fillRect(0, 0, c.width, 26)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

/** สร้างแว่นแปะกับหัว (แม่ของ FacePlane) ตามขนาดแผ่นหน้า — คืนสิ่งที่ต้องอัปเดต/ทิ้งตอนเลิกใช้ */
function buildVisor(facePlane: THREE.Mesh) {
  const parent = facePlane.parent
  const geo0 = facePlane.geometry as THREE.PlaneGeometry
  const tex = visorReflection()
  if (!parent || !tex) return null
  const W = geo0.parameters.width
  const H = geo0.parameters.height
  const w = W * VISOR.w
  const h = H * VISOR.h
  const d = W * VISOR.d
  const geo = new THREE.BoxGeometry(w, h, d)
  /* ภาพสะท้อนกว้างกว่าหน้าแว่น (เห็นหนึ่งในสาม) — เลื่อนได้โดยไม่เห็นรอยวน */
  tex.repeat.set(0.42, 1)
  const front = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
  const shellTex = matcap(SHELL_STOPS)
  const top = new THREE.MeshBasicMaterial({ color: VISOR_COL.top, toneMapped: false })
  const side = new THREE.MeshMatcapMaterial({ matcap: shellTex, toneMapped: false })
  const bottom = new THREE.MeshMatcapMaterial({ matcap: shellTex, color: VISOR_COL.bottom, toneMapped: false })
  const back = new THREE.MeshBasicMaterial({ color: VISOR_COL.back })
  /* ลำดับด้านของ BoxGeometry: +x −x +y −y +z(หน้า) −z(หลัง) */
  const mesh = new THREE.Mesh(geo, [side, side, top, bottom, front, back])
  mesh.castShadow = true
  mesh.receiveShadow = false
  mesh.userData.keepColor = true
  mesh.userData.noMerge = true
  mesh.name = 'Visor'
  const holder = new THREE.Group()
  holder.position.copy(facePlane.userData.basePos ?? facePlane.position)
  holder.quaternion.copy(facePlane.userData.baseQuat ?? facePlane.quaternion)
  mesh.position.set(0, H * VISOR.y, d / 2 - d * VISOR.sink)
  mesh.rotation.x = VISOR.tilt * RAD
  holder.add(mesh)
  parent.add(holder)
  return {
    tex,
    dispose() {
      parent.remove(holder)
      geo.dispose()
      tex.dispose()
      shellTex?.dispose()
      for (const m of [front, top, side, bottom, back]) m.dispose()
    },
  }
}

/* ---------- แฉกลม / เส้นความเร็ว (2D หลังตัว) ---------- */

/**
 * ref: แฉกสีสดทรงหยดยาวปลายแหลม + เส้นบาง ๆ เฉียง แสดงความเร็ว — สีของเรา (ขาวฟ้าโปร่ง) · viewBox 1600×900 ตัดขอบ
 * แฉก: [x หัว, y หัว, ยาว, กว้าง, มุม (องศา, 0 = ชี้ขวา)] — หัวมนชี้ทางที่ตัวพุ่ง (ขึ้นซ้าย) หางแหลมลากลงขวา
 * เส้น: [x1, y1, x2, y2]
 */
const STREAKS: [number, number, number, number, number][] = [
  [880, 40, 330, 46, 38],
  [1010, 120, 240, 30, 38],
  [1380, 30, 300, 40, 40],
  [1500, 210, 180, 24, 40],
  [180, 640, 220, 30, 36],
]
const SPEED_LINES: [number, number, number, number][] = [
  [700, 40, 860, 170],
  [760, 0, 900, 110],
  [1440, 330, 1590, 450],
  [1380, 420, 1520, 530],
  [80, 520, 230, 640],
]
/** ไหลเฉียงลงขวาตลอดช่วงตรึงเท่านี้ (px) */
const WIND_DRIFT = 140
const WIND_FILL = 'rgba(214,238,255,0.55)'

function WindStreaks({ svgRef }: { svgRef: React.RefObject<SVGSVGElement | null> }) {
  return (
    <svg
      ref={svgRef}
      className="pointer-events-none absolute inset-0 h-full w-full will-change-transform"
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      style={{ opacity: 0 }}
    >
      {STREAKS.map(([x, y, len, wd, deg], i) => (
        <path
          key={i}
          transform={`translate(${x} ${y}) rotate(${deg})`}
          d={`M0 0 C0 ${-wd / 2} ${wd * 0.9} ${-wd / 2} ${wd} ${-wd / 2.4} L${len} 0 L${wd} ${wd / 2.4} C${wd * 0.9} ${wd / 2} 0 ${wd / 2} 0 0 Z`}
          fill={WIND_FILL}
        />
      ))}
      <g stroke="rgba(255,255,255,0.6)" strokeWidth={3} strokeLinecap="round">
        {SPEED_LINES.map(([x1, y1, x2, y2], i) => (
          <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
        ))}
      </g>
    </svg>
  )
}

/* ---------- โปสเตอร์ 3D: เหรียญ เมฆ ---------- */

/**
 * ทุกชิ้นวางเทียบหัวของท่า POSE (HEAD_ANCHOR — Rider วัดจากหัวจริงของริกทุกเฟรม) หน่วยโลก
 * องค์ประกอบจึงคงที่เทียบหัว ไม่ว่าจะจูนท่า/ขนาดตัวอย่างไร · ref: เหรียญใหญ่หน้าซ้ายล่างของหน้า เมฆนุ่มห่อรอบคอ/ไหล่ หน้าและหลังหัว
 */

/**
 * เหรียญทองปลิวรอบตัว (ref: ของปลิวกระจายรอบคนขี่แผ่น) — ทองแบบทั่วไป ขอบนูน ขอบลบมุม หน้าเว้า ดาวนูนสองหน้า ผิว matcap
 *   at   กลางเหรียญเทียบหัว (ขวา+, บน+, เข้ากล้อง+) · r รัศมี · face ทิศหน้าเหรียญ · spin รอบหมุนตลอดช่วงตรึง (ตามการเลื่อน)
 *   delay เข้าฉากช้ากว่ากันเท่านี้ (ความคืบหน้า)
 */
type CoinAt = { at: [number, number, number]; r: number; face: [number, number, number]; spin: number; delay: number }
const COINS: CoinAt[] = [
  { at: [1.1, 0.25, -0.3], r: 0.2, face: [-0.4, 0.3, 0.86], spin: 0.6, delay: 0 },
  { at: [1.65, -0.7, -0.6], r: 0.14, face: [0.5, 0.2, 0.84], spin: -0.8, delay: 0.03 },
  { at: [-1.05, -1.55, 0.15], r: 0.12, face: [0.2, 0.6, 0.77], spin: 0.9, delay: 0.05 },
  { at: [0.55, 0.85, -0.9], r: 0.12, face: [-0.7, -0.1, 0.7], spin: -0.7, delay: 0.02 },
  { at: [2.0, -1.65, -0.35], r: 0.17, face: [-0.3, 0.5, 0.81], spin: 0.7, delay: 0.06 },
]
const COIN3D = {
  /** ตอนเข้าฉาก: จมลงเท่านี้ (หน่วยโลก) หมุนรอบแกนตั้งกี่รอบ */
  sink: 0.9,
  spin: 1.25,
  /** ดาวสว่างกว่าตัวเหรียญนิด (คูณกับ matcap ทอง) */
  star: '#fff4d6',
}
/** เหรียญเข้าฉากช่วงนี้ — เริ่มหลังตัวละครนิดหนึ่ง (ตามกัน ไม่ขึ้นพร้อมกันเป๊ะ) */
const COIN_RISE: Span = [RISE[0] + 0.05, RISE[1] + 0.06]

/** หน้าตัดเหรียญ (รัศมี, สูง) หมุนรอบแกน y: หน้าเว้า → ขอบนูน → ขอบลบมุม → สัน → อีกด้านกลับกัน */
const COIN_PROFILE: [number, number][] = [
  [0, -0.06], [0.74, -0.06], [0.79, -0.11], [0.92, -0.11], [0.98, -0.08], [1, -0.035],
  [1, 0.035], [0.98, 0.08], [0.92, 0.11], [0.79, 0.11], [0.74, 0.06], [0, 0.06],
]

function starShape(outer: number, inner: number) {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer
    const a = Math.PI / 2 + (i * Math.PI) / 5
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  s.closePath()
  return s
}

function Coin3D({ prog }: { prog: React.RefObject<number> }) {
  const g = useRef<THREE.Group>(null)
  const gold = useMemo(() => matcap(GOLD_STOPS), [])
  useEffect(() => () => gold?.dispose(), [gold])
  const parts = useMemo(() => {
    const body = new THREE.LatheGeometry(
      COIN_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
      72,
    )
    const star = new THREE.ExtrudeGeometry(starShape(0.48, 0.21), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2 })
    star.rotateX(-Math.PI / 2)
    star.translate(0, 0.055, 0)
    const back = star.clone()
    back.rotateX(Math.PI)
    return { body, star, back }
  }, [])
  useEffect(() => () => Object.values(parts).forEach((p) => p.dispose()), [parts])
  useFrame(() => {
    const root = g.current
    if (!root) return
    const p = prog.current ?? 0
    COINS.forEach((c, i) => {
      const o = root.children[i]
      if (!o) return
      const e = seg(p, [COIN_RISE[0] + c.delay, COIN_RISE[1] + c.delay])
      o.visible = p >= COIN_RISE[0] + c.delay
      if (!o.visible) return
      /* หน้าเหรียญ (แกน y ของ lathe) → ทิศ face · หมุนรอบแกนตั้งของโลก: หมุนเร็วตอนเข้า แล้วหมุนช้าตามการเลื่อน */
      Q_A.setFromUnitVectors(V_UP.set(0, 1, 0), V_A.set(...c.face).normalize())
      const turn = (1 - e) * COIN3D.spin * Math.PI * 2 + p * c.spin * Math.PI * 2
      o.quaternion.copy(Q_A).premultiply(Q_B.setFromAxisAngle(V_UP.set(0, 1, 0), turn))
      o.position.set(HEAD_ANCHOR.x + c.at[0], HEAD_ANCHOR.y + c.at[1] - (1 - e) * COIN3D.sink, HEAD_ANCHOR.z + c.at[2])
      o.scale.setScalar(c.r)
    })
  })
  return (
    <group ref={g}>
      {COINS.map((_, i) => (
        <group key={i} visible={false}>
          <mesh geometry={parts.body}>
            <meshMatcapMaterial matcap={gold} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          <mesh geometry={parts.star}>
            <meshMatcapMaterial matcap={gold} color={COIN3D.star} toneMapped={false} />
          </mesh>
          <mesh geometry={parts.back}>
            <meshMatcapMaterial matcap={gold} color={COIN3D.star} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/**
 * เมฆนุ่ม (ref: เมฆพ่นสีนุ่ม ๆ ก้อนใหญ่) — drei Clouds: แผ่นภาพก้อนเมฆซ้อนกันหลายแผ่นหันเข้ากล้อง เรียงลึก-ตื้นเอง
 * ตัวละคร (ทึบ) บังก้อนหลังได้ ก้อนหน้าทับตัวได้ตามระยะจริง
 * ภาพก้อนเมฆวาดเองใน canvas (ไม่ดึงภาพ CDN ค่าเริ่มต้นของ drei) · วัสดุ basic: สีตามที่ตั้ง ไม่โดนไฟ (เงาเมฆทำด้วยชั้นสีฟ้าอ่อนข้างใต้)
 * speed 0 / growth 0 = ไม่ขยับตามเวลา (ขยับตามการเลื่อนเท่านั้น) · fade 0 = ไม่จางตอนใกล้กล้อง (กล้องฉากนี้อยู่ใกล้มาก)
 */
const CLOUD_TEX = (() => {
  if (typeof document === 'undefined') return ''
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  if (!g) return ''
  let s = 11
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const blob = (x: number, y: number, r: number, a: number) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r)
    gr.addColorStop(0, `rgba(255,255,255,${a})`)
    gr.addColorStop(0.72, `rgba(255,255,255,${a * 0.9})`)
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  blob(128, 134, 96, 0.95)
  for (let i = 0; i < 8; i++) {
    const a = rnd() * Math.PI * 2
    const d = 30 + rnd() * 34
    blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d * 0.75, 40 + rnd() * 30, 0.55)
  }
  return c.toDataURL('image/png')
})()
const CLOUD_TOP = '#ffffff'
const CLOUD_SHADE = '#bccdf0'
/**
 * ก้อนเมฆ: ตำแหน่งเทียบหัว [x, y, z] · ขอบเขตกระจาย [x, y, z] · ขนาดก้อนย่อย · จำนวน · seed · parallax (เลื่อนซ้ายตามการเลื่อน)
 * แต่ละก้อนวาดสองชั้น: เงาฟ้าอ่อนต่ำ/ลึกกว่านิด + ขาวด้านบน = มีปริมาตร
 */
type Mass = { at: [number, number, number]; spread: [number, number, number]; size: number; n: number; seed: number; drift: number }
const MASSES: Mass[] = [
  /* ref (ขี่แผ่นพุ่งกลางฟ้า): เมฆอยู่ขอบจอ ไม่บังตัว — ซ้ายกลาง · ล่างซ้าย · ขวากลาง · ล่างขวา · บนขวาก้อนเล็ก */
  { at: [-2.3, -0.7, -0.9], spread: [0.6, 0.18, 0.12], size: 0.9, n: 9, seed: 1, drift: 0.32 },
  { at: [-1.7, -2.5, 0.1], spread: [0.7, 0.16, 0.12], size: 0.95, n: 10, seed: 2, drift: 0.4 },
  { at: [2.2, -0.9, -0.8], spread: [0.6, 0.2, 0.12], size: 0.9, n: 9, seed: 3, drift: 0.34 },
  { at: [1.9, -2.4, 0.1], spread: [0.65, 0.16, 0.12], size: 0.95, n: 10, seed: 4, drift: 0.42 },
  { at: [1.7, 0.75, -1.3], spread: [0.35, 0.1, 0.08], size: 0.55, n: 6, seed: 5, drift: 0.2 },
]
/** ชั้นเงาของแต่ละก้อน: ต่ำลง/ลึกลง/ใหญ่ขึ้นเท่านี้ */
const SHADE_OFF = { y: -0.06, z: -0.04, size: 1.12 }

function SkyClouds({ prog }: { prog: React.RefObject<number> }) {
  const g = useRef<THREE.Group>(null)
  const masses = useRef<(THREE.Group | null)[]>([])
  useFrame(() => {
    const o = g.current
    if (!o) return
    const p = prog.current ?? 0
    o.position.copy(HEAD_ANCHOR)
    MASSES.forEach((m, i) => {
      const el = masses.current[i]
      if (el) el.position.set(m.at[0] - m.drift * p, m.at[1], m.at[2])
    })
  })
  if (!CLOUD_TEX) return null
  return (
    <group ref={g}>
      <Clouds texture={CLOUD_TEX} material={THREE.MeshBasicMaterial} limit={260}>
        {MASSES.map((m, i) => (
          <group key={i} ref={(el) => { masses.current[i] = el }}>
            <Cloud seed={m.seed * 7 + 3} segments={m.n} bounds={m.spread} volume={m.size * SHADE_OFF.size} color={CLOUD_SHADE} position={[0, SHADE_OFF.y, SHADE_OFF.z]} speed={0} growth={0} fade={0} concentrate="inside" />
            <Cloud seed={m.seed} segments={m.n} bounds={m.spread} volume={m.size} color={CLOUD_TOP} speed={0} growth={0} fade={0} concentrate="inside" />
          </group>
        ))}
      </Clouds>
    </group>
  )
}

/** มุมเอียงกล้อง (องศา) ระหว่างสองท่า */
function camRoll(a: Key, b: Key, t: number) {
  return mix(a.cam.roll ?? 0, b.cam.roll ?? 0, t)
}

/** smoothstep ของ p ในช่วง [a, b] */
function seg(p: number, [a, b]: Span) {
  return smooth((p - a) / (b - a))
}

function smooth(x: number) {
  const u = Math.min(1, Math.max(0, x))
  return u * u * (3 - 2 * u)
}
