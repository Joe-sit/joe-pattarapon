import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { SKILLS } from '@/sections/whatido/WhatIDo'
import { HeroRider, armPoseFromTuner, facePoseFromTuner } from '@/newhero/HeroRider'
import { HeroLights } from '@/newhero/heroLights'
import { DEFAULTS, getTuner, useTuner } from '@/newhero/tuner'
import { Gloss } from '@/newhero/NewHeroScene'
import { CameraFX } from '@/newhero/CameraFX'
import { deckTop } from '@/newhero/Skateboard'
import { BASE_KEYS, baseKey, FRONT_LEG, getKeys, legFK, legIK, legWeight, type Key } from './skateKeys'

/**
 * What I do แบบ "สเกตเข้าหากล้อง" — โครงตามหน้า about ของ stormlikes.com (ยังไม่ปั้นของใหม่ วางผังอย่างเดียว)
 *
 * องค์ประกอบของ ref:
 *   หัว       หัวเรื่องตัวใหญ่ขอบบน + ย่อหน้าแนะนำชิดขวาใต้หัวเรื่อง — อยู่ในโฟลว์ เลื่อนพ้นจอไปตามปกติ
 *   กลาง      ตัวละครขี่สเกตตรึงกลางจอตลอด section — เริ่มหันข้างลอยกลางอากาศ เลื่อนลงแล้วค่อย ๆ หมุนมา
 *             หันหน้าเข้ากล้องและใหญ่ขึ้น ท้ายสุดพุ่งเข้าหาคนดู (ref มีเส้นความเร็วข้างหลัง + เส้นพื้น perspective)
 *   การ์ด     การ์ดสี่ใบกระจายรอบตัวละคร สลับซ้ายขวา เลื่อนขึ้นไปตามหน้า (ไม่ตรึง) — ผ่านหน้า/ทับขอบตัวละคร
 *
 * ตัวละครคือ HeroRider ตัวเดียวกับ hero (ไม่ได้ปั้นใหม่) ในแคนวาสของตัวเอง หมุน/ลงพื้น/ขยายตามระยะเลื่อน (ดู Rider)
 * เปิดตัว/ก่อนพุ่งตามคลิป Duo (ref ชุดที่สอง): พุ่งผ่านตัวเล็ก → ตัดภาพเป็นภาพใกล้ เมฆไหลผ่าน → ย่อเตรียมก่อนพุ่ง (ดู TEASE, ANTIC)
 * กองเมฆ หาง เมฆไหล ฝุ่น เส้นพื้น เป็น SVG แบน (ดู sky)
 *
 * ข้อความจริงเท่านั้น: การ์ดใช้คำอธิบายจาก SKILLS (sections/whatido) — Research ในข้อมูลยังเป็น Lorem รอ Joe เขียน
 * จึงไม่แสดง · Ship ยังไม่มีข้อความ · ย่อหน้าแนะนำยังไม่มี (INTRO ว่าง = ไม่วาด)
 */

/** ความสูงทั้ง section (หน่วยความสูงจอ) — ช่วงที่ตัวละครตรึงอยู่ = ความสูงนี้ลบหนึ่งจอ */
/* Joe: ตอนนี้มีแค่ท่ากำลังพุ่ง ยังไม่ต่อเรื่อง — ช่วงตรึงยาวหนึ่งจอพอ (ความคืบหน้า 1 = เลื่อน 1 จอ) */
const SECTION_VH = 2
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
const HEAD_IN: Span = [0.09, 0.285]
/** ระยะของตัวอักษรหนึ่งตัว (สัดส่วนความคืบหน้า) — ที่เหลือของ HEAD_IN แบ่งเป็นระยะห่างระหว่างตัว */
const LETTER_DUR = 0.096
/** ตอนอยู่กลางจอหัวข้อใหญ่กว่าตอนเข้าที่เท่านี้ */
const HEAD_BIG = 0.16
const HEAD_CHARS = HEADLINE.map((l) => [...l])
const HEAD_N = HEAD_CHARS.flat().filter((c) => c !== ' ').length
/**
 * จังหวะ 2 — โชว์ก่อนค่อยเห็นชัด (ref: คลิป Duo 0.27–1.27 วิ ไล่ทีละเฟรม)
 *   TEASE  ตัวละครตัวเล็กพุ่งจากหลังกองเมฆซ้ายล่าง เฉียงขึ้นหลุดจอขวาบน ความเร็วคงที่ (ref 6 เฟรม) ทิ้งหางโปร่งแสง
 *          เมฆแตกกระเซ็นตรงจุดพุ่ง ก้อนกระเซ็นหดเป็นเศษลอยค้าง · หัวข้อเลื่อนขึ้นที่ของมันช่วงเดียวกัน
 *          เหรียญเด้งออกจากกองเมฆลอยตามทางขึ้นขวา หมุนพลิก (ref 0.43–1.13)
 *   CUT    ฟ้าว่างครู่หนึ่ง (ref 5 เฟรม) แล้วตัดภาพทันที: ตัวละครใหญ่ท่าเปิด ยืดตัวแวบหนึ่ง (smear) · กองเมฆหาย ·
 *          เมฆก้อนใหญ่ไหลผ่านข้างหลังลงล่าง = กล้องขึ้นตามตัว ชะลอหยุดตอนลงบอร์ด · เหรียญลอยตามขึ้นมาจากซ้ายล่าง
 *          ท่าตัวละครหลังตัดภาพ: hover → spread (ย่อ หลับตายิ้ม กระพือแขน) → ยืดพุ่งเข้าท่า ollie — ดู skateKeys + moves
 *          ตอนพุ่ง เหรียญตามทางขึ้นขวาและโตขึ้นเข้าหากล้อง (ref 2.65–3.0)
 */
const TEASE: Span = [0.285, 0.36]
const CUT = 0.51
/** ทางพุ่ง (พิกัด viewBox 1600×900 ของชั้นเมฆ — จุดกลางตัว): หลังกองเมฆ → พ้นจอขวาบน · ขนาดตัว (grow) · เอียงไปทางที่พุ่ง (องศา) */
const STREAK = { from: [210, 900] as const, to: [1760, -220] as const, grow: 0.4, lean: -45, trail: 0.38, width: 62 }
/** ตัดภาพ: ยืดตามแกนตัวแล้วคืนในช่วงความคืบหน้านี้ */
const POP = { stretch: 0.14, dur: 0.036 }
/** เมฆไหลหลังตัดภาพ: ระยะไหลต่อความคืบหน้า 1 (viewBox) — ก้อนใกล้ไหลเร็วกว่า (ตัวคูณในแต่ละก้อน) · วนต่อเนื่อง */
const RISE = 5200
/**
 * ก่อนพุ่งเข้ากล้อง (ท่า ACROSS → CHARGE) — ref Duo 2.37–2.73: ย่อเตรียม (anticipation) → ยืดแวบเดียว → พุ่ง
 *   สัดส่วนของทาง ACROSS→CHARGE: ย่อ 0.02–0.32 ปล่อยถึง 0.4 · ยืดพีกราว 0.42 คืนถึง 0.6 · ฝุ่นพุ่งเข้ากล้องตั้งแต่ 0.4
 *   fold ก้มตัว (องศา) · legUp ข้อเท้าเข้าหาสะโพก (หน่วย mascot) · drop จมทั้งตัว (หน่วยโลก) · squash/stretch สัดส่วนแกนตัว
 */
const ANTIC = { fold: 10, legUp: 0.45, drop: 0.1, squash: 0.1, stretch: 0.12 }

/** เครื่องมือ timeline จัดท่าเอง — dev เท่านั้น (production ไม่โหลดไฟล์นี้เลย) */
const SkateTimeline = import.meta.env.DEV ? lazy(() => import('./SkateTimeline')) : null

export function SkateStory({ id }: { id?: string }) {
  const sec = useRef<HTMLElement>(null)
  const lines = useRef<SVGSVGElement>(null)
  /** ชั้นฟ้าหลังตัว (หาง + เมฆไหล) / หน้าตัว (กองเมฆ + กระเซ็น) — เขียนทุกเฟรมเลื่อน (ดู sky) */
  const back = useRef<SVGSVGElement>(null)
  const front = useRef<SVGSVGElement>(null)
  /** ชั้นเหรียญ: หน้าหัวข้อ หลังตัวละคร/กองเมฆ */
  const mid = useRef<SVGSVGElement>(null)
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
      /* เส้นพื้น perspective ใต้บอร์ดตอนหันหน้าพุ่งเข้าหา (แบบ ref stormlikes) · ชั้นเมฆ/หาง/ฝุ่น (แบบ ref Duo) */
      const svg = lines.current
      if (svg) svg.style.setProperty('--ground', T_GROUND ? seg(p, T_GROUND).toFixed(3) : '0')
      sky(p, back.current, mid.current, front.current, svg)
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
        /* จังหวะ 2: จากกลางจอ (ใหญ่) เลื่อนขึ้นที่ของมันระหว่างตัวละครพุ่งผ่าน — ระยะวัดจากกล่องเลย์เอาต์ (offset ไม่นับ transform) */
        const m = seg(p, [TEASE[0], CUT])
        const cy = h.offsetTop + ((h.offsetParent as HTMLElement | null)?.offsetTop ?? 0) + h.offsetHeight / 2
        h.style.transform = `translate3d(0, ${((vh / 2 - cy) * (1 - m)).toFixed(1)}px, 0) scale(${(1 + HEAD_BIG * (1 - m)).toFixed(3)})`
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
        <SkyBack svgRef={back} />
        {/* หัวข้อตรึงอยู่ข้างหลังตัวละคร (ref: ตัวละครทับตัวหนังสือ การ์ดเลื่อนผ่านหน้า) */}
        <header className="pointer-events-none absolute inset-x-0 top-0 px-[clamp(20px,6vw,120px)] pt-[clamp(80px,14svh,160px)]">
          <h2
            ref={head}
            aria-label={HEADLINE.join(' ')}
            className="m-0 text-center leading-[0.86] font-bold tracking-[-0.03em] text-white uppercase will-change-transform"
            style={{ fontFamily: 'var(--v3-display)', fontSize: 'clamp(56px, 10vw, 168px)', filter: 'drop-shadow(0 8px 28px rgba(10,30,120,0.3))' }}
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
          {INTRO && <p className="mx-auto mt-6 max-w-[400px] text-[17px] leading-snug text-white/90">{INTRO}</p>}
        </header>
        <GroundLines svgRef={lines} />
        <SkyMid svgRef={mid} />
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
            </HeroLook>
          </Canvas>
        </div>
        <SkyFront svgRef={front} />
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
const SHOW_BOARD = false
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

/** ref: เส้นพื้นโผล่ตอนหันตรงบอร์ดขวางจอ (ท่า ACROSS) */
const ACROSS = BASE_KEYS.find((k) => k.name === 'across')
/* ไม่มีท่า ACROSS (ตอนนี้: ท่าพุ่งอย่างเดียว) = ไม่มีเส้นพื้น */
const T_GROUND: Span | null = ACROSS ? [ACROSS.at - 0.06, ACROSS.at] : null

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
const Z_AXIS = new THREE.Vector3(0, 0, 1)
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
    face.shut = an.shut
  }, -900)

  useFrame(({ camera, size }) => {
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
    /* ยืด/ย่อตามแกนตัว (สเกลของกลุ่มที่หมุนตามท่าแล้ว): ยืดแวบตอนตัดภาพ (smear) · ย่อเตรียม → ยืดตอนพุ่งเข้ากล้อง */
    const gr = mix(a.grow, b.grow, t)
    const pop = pr >= CUT ? POP.stretch * (1 - seg(pr, [CUT, CUT + POP.dur])) : 0
    const st = pop - ANTIC.squash * an.c + ANTIC.stretch * an.s
    o.scale.set(gr * (1 - st / 2), gr * (1 + st), gr * (1 - st / 2))

    /* กล้อง: ตำแหน่ง/จุดเล็งของท่าหลัก ผสมเหมือนส่วนอื่น — คุมองค์ประกอบภาพทีละท่าได้ตรง ๆ */
    const cam = camera as THREE.PerspectiveCamera
    const ca = a.cam
    const cb = b.cam
    cam.fov = mix(ca.fov, cb.fov, t)
    cam.position.set(mix(ca.x, cb.x, t), mix(ca.y, cb.y, t), mix(ca.z, cb.z, t))
    cam.lookAt(mix(ca.lookX, cb.lookX, t), mix(ca.lookY, cb.lookY, t), 0)
    /* เอียงกล้องรอบแนวที่มอง — ภาพทั้งโลกเอียงตามเข็ม (ชั้นเมฆ/เหรียญ 2D เอียงเท่ากัน: ดู sky) */
    cam.rotateZ(camRoll(a, b, t) * RAD)
    cam.updateProjectionMatrix()

    /*
     * จังหวะ 2: ก่อน TEASE จอมีแต่หัวข้อ — ไม่วาดตัว (ยกเว้นเฟรมแรก ๆ ใต้ม่านขาวทึบ ให้ shader คอมไพล์ก่อน ไม่กระตุก)
     * TEASE: ตัวเล็กพุ่งตามทาง STREAK (พิกัดชั้นเมฆ → จุดบนระนาบ z = 0 ใต้กล้องจริง ตรงกับหาง/กองเมฆทุกสัดส่วนจอ)
     * พ้นจอแล้วไม่วาดจนถึง CUT (ฟ้าว่าง) · ตั้งแต่ CUT เป็นท่าหลักตามปกติ
     */
    o.visible = (pr >= TEASE[0] && pr <= TEASE[1]) || pr >= CUT || (pr === 0 && frames.current < 4)
    if (pr >= TEASE[0] && pr < CUT) {
      const s = Math.min(1, (pr - TEASE[0]) / (TEASE[1] - TEASE[0]))
      const k = Math.max(size.width / 1600, size.height / 900)
      const px = (size.width - 1600 * k) / 2 + mix(STREAK.from[0], STREAK.to[0], s) * k
      const py = (size.height - 900 * k) / 2 + mix(STREAK.from[1], STREAK.to[1], s) * k
      cam.updateMatrixWorld()
      V_A.set((px / size.width) * 2 - 1, 1 - (py / size.height) * 2, 0.5).unproject(cam).sub(cam.position)
      o.position.copy(cam.position).addScaledVector(V_A, -cam.position.z / V_A.z)
      o.scale.setScalar(STREAK.grow)
      o.quaternion.premultiply(Q_B.setFromAxisAngle(Z_AXIS, STREAK.lean * RAD))
    }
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



/* ---------- ฟ้า: กองเมฆ หาง เมฆไหล ฝุ่น · เส้นพื้น ---------- */

/**
 * ทุกชั้นวาดใน SVG เต็มจอ viewBox 1600×900 ตัดขอบ (slice) — พิกัดเดียวกับทางพุ่ง STREAK ที่ตัวละคร 3D ใช้ (Rider)
 *   SkyBack   หลังหัวข้อ/ตัวละคร: หางโปร่งแสงตอนพุ่ง · เมฆไหลผ่านลงล่างหลังตัดภาพ
 *   SkyFront  หน้าตัวละคร: กองเมฆล่างจอ (ตัวพุ่งออกจากหลังมัน) + ก้อนกระเซ็น/เศษเมฆตรงจุดพุ่ง — หายตอนตัดภาพ
 *   Ground    เส้นพื้น perspective ใต้บอร์ด (ท่า ACROSS) + ฝุ่นพุ่งเข้ากล้องตอนพุ่ง (ref Duo: เหรียญตามทางแล้วพุ่งเข้ากล้อง)
 * เมฆแบนสองสีแบบ ref: วงกลมซ้อนสีขาว ทับเงาฟ้าอ่อนที่เลื่อนลงนิด = ขอบล่างสีฟ้า
 */
const CLOUD_SHADE = '#bfdcfa'
/** ก้อนเมฆหนึ่งก้อน (cx, cy, r) กว้างราว 200 จุดกลาง (0, 0) */
const CLOUD: [number, number, number][] = [
  [-64, 16, 34], [-24, -6, 46], [28, -16, 54], [72, 8, 36], [2, 24, 42], [-44, 30, 28], [50, 30, 30],
]
/** เมฆไหลหลังตัดภาพ: x, y ตอนตัดภาพ, ขนาด, ความเร็ว (ก้อนใหญ่ใกล้ = เร็ว) — ref 1.27: ก้อนใหญ่ใต้ตัวซ้ายล่าง + ขอบก้อนบนขวา */
const DRIFT: [number, number, number, number][] = [
  [250, 780, 4.2, 1.15],
  [1280, -40, 2.6, 0.95],
  [420, -560, 3.2, 1.05],
  [1360, -960, 2.3, 0.98],
  [760, -1380, 2.9, 1.12],
  [1500, 420, 2.2, 0.9],
  [90, -1700, 2.6, 1],
]
/** สายเมฆวน: ช่วงตั้งแต่เหนือจอถึงใต้จอ (viewBox) — ก้อนใหญ่สุดสูงราว 460 จึงพ้นจอทั้งสองฝั่ง */
const DRIFT_TOP = -700
const DRIFT_SPAN = 2400
/** กองเมฆล่างจอ (ref ราว 30% ล่าง ใต้หัวข้อที่อยู่กลางจอ): ยอดแถวหน้าราว y 660 · ตัวละครโผล่พ้นยอดกองตรงทาง STREAK */
const BANK_TOP = 660
const BANK = Array.from({ length: 10 }, (_, i) => ({
  back: [i * 190 + 35, 722 + (i % 3) * 16, 112] as const,
  front: [i * 190 - 60, 780 + ((i * 7) % 3) * 12, 118] as const,
  base: [i * 190 - 20, 884 + (i % 2) * 12, 106] as const,
}))
/** จุดที่ทางพุ่งผ่านยอดกองเมฆ — ต้นทางของก้อนกระเซ็น */
const SPLASH_S = (STREAK.from[1] - BANK_TOP) / (STREAK.from[1] - STREAK.to[1])
/** ก้อนกระเซ็น (ref 0.33–0.9: ก้อนรีป๊อปขึ้น ลอยขึ้น หดเป็นจุด): dx, dy, rx, ry, หมุน, ระยะลอย, หน่วง */
const SPLASH: [number, number, number, number, number, number, number][] = [
  [-80, -6, 26, 40, -28, 150, 0.05],
  [-24, -34, 34, 26, 12, 230, 0],
  [34, -18, 24, 38, 30, 190, 0.03],
  [86, 4, 20, 28, -14, 130, 0.08],
  [-4, 14, 38, 26, 4, 100, 0.02],
  [-128, 18, 18, 24, -40, 110, 0.1],
]
/** เศษเมฆลอยตามทางพุ่ง: ระยะตามทาง, ระยะข้างทาง, รัศมี, หน่วง */
const BITS: [number, number, number, number][] = [
  [120, -60, 9, 0.05], [220, 40, 7, 0.1], [320, -20, 8, 0.15], [180, 90, 6, 0.2],
  [420, 70, 7, 0.12], [80, 120, 8, 0.25], [500, -90, 6, 0.2], [280, -130, 7, 0.3],
]
/** ฝุ่น (ก้อนเมฆเล็ก) พุ่งเข้ากล้อง: มุมออกจากใต้ตัว (องศา, 0 = ขวา 90 = ล่าง), เฟส, ความเร็ว */
const DUST: [number, number, number][] = [
  [8, 0, 1], [172, 0.35, 0.9], [40, 0.6, 1.1], [140, 0.15, 1], [25, 0.8, 0.85], [155, 0.5, 1.05], [62, 0.28, 0.95], [118, 0.72, 1.1],
]
const DUST_VP = [800, 600] as const
/** ฝุ่นเริ่มตอนปล่อยตัวจากท่าย่อ (สัดส่วนทาง ACROSS→CHARGE) · รอบต่อหนึ่งช่วงทาง */
const DUST_FROM = 0.4
const DUST_RATE = 3

/**
 * เหรียญ (ref Duo: เหรียญหมุนพลิกลอยตามทางที่ตัวไป) — เหรียญทองทั่วไป ดาวขาวกลาง รัศมี 40 (viewBox) ที่ขนาด 1
 * พลิกรอบแกนนอนของมันเอง: หน้าเหรียญย่อแกนตั้งตาม cos มุม · สันเหรียญ (สีเข้ม) โผล่ด้านหนึ่งตาม sin มุม
 */
const COIN = { rim: '#f2a900', face: '#ffc93c', edge: '#b97700', r: 40, thick: 9 }
const STAR = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 8 : 19
  const a = -Math.PI / 2 + (i * Math.PI) / 5
  return `${i ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`
}).join('') + 'Z'
/** กลุ่ม 1 — เด้งออกจากกองเมฆหลังตัวพุ่งผ่าน (ref 0.43–1.13): หน่วง (สัดส่วนช่วงกระเซ็น), มุมเบนจากทางพุ่ง (องศา), ระยะ, ขนาด, แกนพลิก (องศา), รอบหมุน */
const COIN_BURST: [number, number, number, number, number, number][] = [
  [0.04, -8, 1350, 0.8, 20, 2.5],
  [0.12, 7, 1250, 0.68, -30, 3],
  [0.2, -16, 1300, 0.9, 50, 2],
  [0.28, 11, 1150, 0.62, 0, 3.4],
  [0.36, -4, 1400, 0.75, -60, 2.2],
  [0.44, 15, 1100, 0.7, 30, 3],
  [0.5, -11, 1250, 0.82, 80, 2.6],
]
/** ช่วงบินของเหรียญกลุ่ม 1 (สัดส่วนช่วงกระเซ็น) — ความเร็วคงที่แบบ ref */
const COIN_FLY = 0.45
/** กลุ่ม 2 — ลอยตามขึ้นมาจากซ้ายล่างหลังตัดภาพ (ref 1.3–2.6) แล้วตามทางพุ่งขึ้นขวา โตเข้าหากล้อง (ref 2.65–3.0):
 *  x, y เริ่ม (ใต้จอ), y ตอนท่าค้างจบ, ขนาด, แกนพลิก, รอบหมุนทั้งช่วง */
const COIN_TRAIL: [number, number, number, number, number, number][] = [
  [300, 1000, 680, 1.3, 15, 2.2],
  [140, 1060, 790, 1, -35, 2.8],
  [470, 1120, 880, 0.85, 60, 1.8],
  [40, 1150, 640, 0.65, -10, 3.2],
  [250, 1200, 930, 0.55, 40, 2.5],
]
/** เหรียญกลุ่ม 2 ลอยขึ้นเข้าที่ภายในช่วงนี้หลังตัดภาพ (ความคืบหน้า) แล้วลอยขึ้นลงเท่านี้ (viewBox) */
const COIN_IN = 0.15
const COIN_BOB = 26

function CoinFace() {
  return (
    <g data-coin style={{ visibility: 'hidden' }}>
      <ellipse data-edge rx={COIN.r} ry={COIN.r} fill={COIN.edge} />
      <g data-face>
        <circle r={COIN.r} fill={COIN.rim} />
        <circle r={COIN.r * 0.78} fill={COIN.face} />
        <path d={STAR} fill="#fff" />
      </g>
    </g>
  )
}

/** วางเหรียญหนึ่งเหรียญ: ตำแหน่ง ขนาด แกนพลิก มุมพลิก (เรเดียน) */
function placeCoin(el: SVGGElement, x: number, y: number, size: number, axis: number, turn: number) {
  const c = Math.cos(turn)
  const sn = Math.sin(turn)
  el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${axis}) scale(${size.toFixed(3)})`)
  const edge = el.firstElementChild as SVGEllipseElement | null
  const face = el.lastElementChild as SVGGElement | null
  edge?.setAttribute('ry', (COIN.r * Math.abs(c) + (COIN.thick * Math.abs(sn)) / 2).toFixed(2))
  edge?.setAttribute('cy', ((COIN.thick * sn) / 2).toFixed(2))
  face?.setAttribute('transform', `scale(1 ${(Math.abs(c) < 0.02 ? 0.02 * Math.sign(c || 1) : c).toFixed(3)})`)
}

function SkyMid({ svgRef }: { svgRef: React.RefObject<SVGSVGElement | null> }) {
  return (
    <svg ref={svgRef} {...SVG_PROPS}>
      <g data-burst>
        {COIN_BURST.map((_, i) => (
          <CoinFace key={i} />
        ))}
      </g>
      <g data-tilt>
        <g data-trail-coins>
          {COIN_TRAIL.map((_, i) => (
            <CoinFace key={i} />
          ))}
        </g>
      </g>
    </svg>
  )
}

function CloudPuffs({ shade = CLOUD_SHADE }: { shade?: string }) {
  return (
    <>
      <g fill={shade}>
        {CLOUD.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y + 12} r={r} />
        ))}
      </g>
      <g fill="#fff">
        {CLOUD.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} />
        ))}
      </g>
    </>
  )
}

const SVG_PROPS = {
  className: 'pointer-events-none absolute inset-0 h-full w-full',
  viewBox: '0 0 1600 900',
  preserveAspectRatio: 'xMidYMid slice',
  'aria-hidden': true,
} as const

function SkyBack({ svgRef }: { svgRef: React.RefObject<SVGSVGElement | null> }) {
  return (
    <svg ref={svgRef} {...SVG_PROPS}>
      <g data-tilt>
        {DRIFT.map(([x, y, s], i) => (
          <g key={i} data-drift style={{ visibility: 'hidden' }} transform={`translate(${x} ${y}) scale(${s})`}>
            <CloudPuffs />
          </g>
        ))}
      </g>
      <line data-trail stroke="#fff" strokeWidth={STREAK.width} strokeLinecap="round" style={{ visibility: 'hidden' }} />
    </svg>
  )
}

function SkyFront({ svgRef }: { svgRef: React.RefObject<SVGSVGElement | null> }) {
  return (
    <svg ref={svgRef} {...SVG_PROPS}>
      <g data-bank>
        <g fill="#dcecfd">
          {BANK.map(({ back: [x, y, r] }, i) => (
            <circle key={i} cx={x} cy={y} r={r} />
          ))}
        </g>
        <g fill="#fff">
          {BANK.map(({ front: [x, y, r] }, i) => (
            <circle key={i} cx={x} cy={y} r={r} />
          ))}
        </g>
        <g fill="#9ccbf6">
          {BANK.map(({ base: [x, y, r] }, i) => (
            <circle key={i} cx={x} cy={y} r={r} />
          ))}
          <rect x={-200} y={900} width={2000} height={300} />
        </g>
      </g>
      <g fill="#fff">
        {SPLASH.map(([, , rx, ry], i) => (
          <ellipse key={i} data-blob rx={rx} ry={ry} style={{ visibility: 'hidden' }} />
        ))}
        {BITS.map(([, , r], i) => (
          <circle key={i} data-bit r={r} style={{ visibility: 'hidden' }} />
        ))}
      </g>
    </svg>
  )
}

function GroundLines({ svgRef }: { svgRef: React.RefObject<SVGSVGElement | null> }) {
  /* จุดหายใต้บอร์ด (800, 640) แผ่ออกไปขอบล่าง */
  const ground: [number, number, number, number][] = [
    [720, 680, 420, 900],
    [760, 690, 640, 900],
    [800, 700, 800, 900],
    [840, 690, 960, 900],
    [880, 680, 1180, 900],
    [600, 660, 300, 760],
    [1000, 660, 1300, 760],
  ]
  return (
    <svg ref={svgRef} {...SVG_PROPS} fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round">
      <g style={{ opacity: 'var(--ground, 0)' }}>
        <line x1={460} y1={645} x2={1140} y2={645} />
        {ground.map(([x1, y1, x2, y2], i) => (
          <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
        ))}
      </g>
      <g fill="#fff" stroke="none">
        {DUST.map((_, i) => (
          <g key={i} data-dust style={{ visibility: 'hidden' }}>
            <CloudPuffs />
          </g>
        ))}
      </g>
    </svg>
  )
}

const show = (el: SVGElement, on: boolean) => {
  el.style.visibility = on ? 'visible' : 'hidden'
  return on
}

/** ชั้นฟ้าทั้งหมดที่ความคืบหน้า p — เขียน DOM ตรงทุกเฟรมเลื่อน ย้อนได้ */
function sky(p: number, back: SVGSVGElement | null, mid: SVGSVGElement | null, front: SVGSVGElement | null, ground: SVGSVGElement | null) {
  const [t0, t1] = TEASE
  const [fx, fy] = STREAK.from
  const dx = STREAK.to[0] - fx
  const dy = STREAK.to[1] - fy
  const len = Math.hypot(dx, dy)
  const ux = dx / len
  const uy = dy / len
  /* มุมเอียงกล้องของตอนนี้ → ชั้นเมฆไหล/เหรียญตามตัวหมุนรอบกลางจอเท่ากัน (ภาพ 3D กับ 2D เอียงไปด้วยกัน) */
  const ks = getKeys()
  const [ka, kb, ku] = between(ks, p)
  const tilt = `rotate(${camRoll(ka, kb, easeSeg(ks, ka, kb, ku).body).toFixed(2)} 800 450)`
  for (const el of [back, mid]) el?.querySelector('[data-tilt]')?.setAttribute('transform', tilt)
  if (back) {
    /* หาง: หัวอยู่ที่ตัว · หางตามขึ้นไปหลังตัวผ่านครึ่งทาง · จางหมดก่อนตัดภาพ */
    const trail = back.querySelector<SVGLineElement>('[data-trail]')
    if (trail && show(trail, p > t0 && p < CUT)) {
      const head = Math.min(1, (p - t0) / (t1 - t0))
      const tail = Math.min(head, seg(p, [t0 + (t1 - t0) * 0.5, CUT]))
      trail.setAttribute('x1', (fx + dx * tail).toFixed(1))
      trail.setAttribute('y1', (fy + dy * tail).toFixed(1))
      trail.setAttribute('x2', (fx + dx * head).toFixed(1))
      trail.setAttribute('y2', (fy + dy * head).toFixed(1))
      trail.style.opacity = (STREAK.trail * (1 - seg(p, [t1, CUT]))).toFixed(3)
    }
    /* เมฆไหลลงต่อเนื่อง = กล้องพุ่งขึ้นตามตัว · พ้นใต้จอแล้ววนกลับขึ้นเหนือจอ (นอกจอทั้งสองฝั่ง ไม่เห็นตอนวน) */
    back.querySelectorAll<SVGGElement>('[data-drift]').forEach((el, i) => {
      const [x, y, s, v] = DRIFT[i]
      if (!show(el, p >= CUT)) return
      const yy = ((((y + RISE * v * (p - CUT) - DRIFT_TOP) % DRIFT_SPAN) + DRIFT_SPAN) % DRIFT_SPAN) + DRIFT_TOP
      el.setAttribute('transform', `translate(${x} ${yy.toFixed(1)}) scale(${s})`)
    })
  }
  if (front) {
    const bank = front.querySelector<SVGGElement>('[data-bank]')
    if (bank) show(bank, p < CUT)
    /* กระเซ็น: เริ่มตอนตัวพ้นยอดกองเมฆ — ป๊อปเกินแล้วคืน ลอยขึ้น หดเป็นจุด ค้างจนตัดภาพ */
    const tp = t0 + (t1 - t0) * SPLASH_S
    const q = (p - tp) / (CUT - tp)
    const sx = fx + dx * SPLASH_S
    const sy = fy + dy * SPLASH_S
    front.querySelectorAll<SVGEllipseElement>('[data-blob]').forEach((el, i) => {
      const [ox, oy, , , rot, rise, d] = SPLASH[i]
      const qi = (q - d) / (1 - d)
      if (!show(el, qi > 0 && p < CUT)) return
      const pop = backOut(Math.min(1, qi / 0.18)) * (1 - 0.78 * smooth((qi - 0.3) / 0.5))
      const up = rise * (1 - (1 - Math.min(1, qi)) ** 2)
      el.setAttribute('transform', `translate(${(sx + ox).toFixed(1)} ${(sy + oy - up).toFixed(1)}) rotate(${rot}) scale(${pop.toFixed(3)})`)
    })
    front.querySelectorAll<SVGCircleElement>('[data-bit]').forEach((el, i) => {
      const [along, side, , d] = BITS[i]
      const qi = (q - d) / (1 - d)
      if (!show(el, qi > 0 && p < CUT)) return
      const e = 1 - (1 - Math.min(1, qi)) ** 2
      el.setAttribute('cx', (sx + ux * along * e - uy * side * e).toFixed(1))
      el.setAttribute('cy', (sy + uy * along * e + ux * side * e).toFixed(1))
    })
  }
  if (mid) {
    /* เหรียญกลุ่ม 1: ออกจากจุดกระเซ็นทีละเหรียญ บินตรงขึ้นขวาความเร็วคงที่ หมุนพลิก · หายตอนตัดภาพ */
    const tp = t0 + (t1 - t0) * SPLASH_S
    const q = (p - tp) / (CUT - tp)
    const sx = fx + dx * SPLASH_S
    const sy = fy + dy * SPLASH_S
    const burst = mid.querySelector('[data-burst]')?.children
    if (burst)
      for (let i = 0; i < burst.length; i++) {
        const el = burst[i] as SVGGElement
        const [d, off, dist, size, axis, spins] = COIN_BURST[i]
        const qi = (q - d) / COIN_FLY
        if (!show(el, qi > 0 && qi < 1 && p < CUT)) continue
        const a = Math.atan2(uy, ux) + off * RAD
        placeCoin(el, sx + Math.cos(a) * dist * qi, sy + Math.sin(a) * dist * qi, size * Math.min(1, qi / 0.08), axis, qi * spins * Math.PI * 2)
      }
    /* เหรียญกลุ่ม 2: ลอยขึ้นจากใต้จอเข้าที่ใต้ซ้ายของตัว แล้วลอยตามขึ้นลงเบา ๆ หมุนพลิกต่อเนื่องจนจบ */
    const rise = Math.min(1, Math.max(0, (p - CUT) / COIN_IN))
    const trail = mid.querySelector('[data-trail-coins]')?.children
    if (trail)
      for (let i = 0; i < trail.length; i++) {
        const el = trail[i] as SVGGElement
        if (!show(el, p >= CUT)) continue
        const [x, y0, y1, size, axis, spins] = COIN_TRAIL[i]
        const t = p - CUT
        const y = y0 + (y1 - y0) * (1 - (1 - rise) * (1 - rise)) + Math.sin(t * 14 + i * 1.7) * COIN_BOB * rise
        placeCoin(el, x, y, size, axis, t * spins * Math.PI * 4)
      }
  }
  if (ground) {
    /* ฝุ่น: ออกจากใต้ตัว พุ่งออกขอบจอพร้อมโตขึ้น (เข้าหากล้อง) วนต่อไปจนจบเรื่อง */
    const u = runUp(getKeys(), p) - DUST_FROM
    const env = smooth(u / 0.1)
    ground.querySelectorAll<SVGGElement>('[data-dust]').forEach((el, i) => {
      if (!show(el, u > 0)) return
      const [deg, ph, v] = DUST[i]
      const k = (((ph + u * DUST_RATE * v) % 1) + 1) % 1
      const k2 = k * k
      const a = deg * RAD
      const d = 60 + 1000 * k2
      const x = DUST_VP[0] + Math.cos(a) * d
      const y = DUST_VP[1] + Math.sin(a) * d
      el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(0.06 + 1.1 * k2).toFixed(3)})`)
      el.style.opacity = (env * smooth(k / 0.12) * (1 - smooth((k - 0.7) / 0.3))).toFixed(3)
    })
  }
}

/** มุมเอียงกล้อง (องศา) ระหว่างสองท่า */
function camRoll(a: Key, b: Key, t: number) {
  return mix(a.cam.roll ?? 0, b.cam.roll ?? 0, t)
}

/** ป๊อปเกินนิดแล้วคืน (easeOutBack) */
function backOut(x: number) {
  const c = 1.7
  return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2
}

/** smoothstep ของ p ในช่วง [a, b] */
function seg(p: number, [a, b]: Span) {
  return smooth((p - a) / (b - a))
}

function smooth(x: number) {
  const u = Math.min(1, Math.max(0, x))
  return u * u * (3 - 2 * u)
}
