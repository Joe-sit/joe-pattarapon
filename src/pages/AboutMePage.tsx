import { Suspense, lazy, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router'
import { SITE } from '@/config/site'
import { WORKS } from '@/sections/hero/WorksGallery'
import './aboutme.css'

/** ตัวละคร 3D โหลดแยก — ตัวหนังสือกับรีลขึ้นก่อน ไม่ต้องรอโมเดล */
const AboutFigure = lazy(() => import('./AboutFigure'))

/**
 * หน้า About me (/about) — เข้าจากการคลิกตัวละครใน hero ของ /2026-final
 *
 * ท่าภาพแบบ ref "Mina Lee" (Joe 2026-12-05): ชื่อตัวบางซ้ายบน + บรรทัดรอง + ลิงก์ตัวพิมพ์ใหญ่
 * ตัวละคร 3D ตัวเดียวกับ hero กลางจอ (AboutFigure) · ขวา = แคปซูลเรียงเป็นรีลที่เลื่อนขึ้นเอง
 * ใบที่เลือกเป็นพื้นฟ้าอ่อน ใบล่างค่อย ๆ เบลอจางเหมือนหลุดระยะชัด
 *
 * แคปซูล = งานจริงทั้งหมดจาก WORKS เรียงจากเก่าไปใหม่ (ไม่ตั้งขั้นตอนขึ้นเอง)
 */

/** งานเก่า → ใหม่ (WORKS เรียงใหม่สุดก่อน) · ชื่อยาวตัดคำอธิบายหลังขีดออก */
const REEL = [...WORKS].reverse().map((w) => w.name.split(' - ')[0])
const N = REEL.length
/** ใบที่เลือกเริ่มที่ช่องสาม — เหนือมันมีสองใบแบบ ref */
const START = 2
const STEP_MS = 2400
/** หลังผู้ใช้เลือกเอง พักรีลอัตโนมัติไว้ก่อน */
const IDLE_MS = 6000

/**
 * หน้าตาของแต่ละใบตามระยะจากใบที่เลือก (d) — ค่าจาก ref
 * เหนือสองใบคมชัด · ล่างสองใบแรกคม แล้วเบลอ/จาง/เยื้องขวาทีละขั้น
 */
function pillLook(d: number): CSSProperties {
  if (d < -2 || d > 4) return { '--d': d, '--o': 0, '--b': '6px' } as CSSProperties
  const o = [1, 1, 1, 1, 0.72, 0.46, 0.24][d + 2]
  const b = [0, 0, 0, 0, 1.6, 3.2, 5][d + 2]
  const dx = [0, 0, 0, 0, 0.12, 0.55, 1.1][d + 2]
  return { '--d': d, '--o': o, '--b': `${b}px`, '--dx': `${dx}em` } as CSSProperties
}

const LINK = 'cursor-pointer text-[12px] font-semibold tracking-[0.2em] uppercase text-white/90 transition-opacity hover:opacity-70'

export default function AboutMePage() {
  const navigate = useNavigate()
  const root = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(START)
  const pausedUntil = useRef(0)

  /* รีลเลื่อนเอง — ผู้ใช้เลือกเอง/เลื่อนล้อ = พักไว้ครู่หนึ่ง */
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => {
      if (performance.now() < pausedUntil.current) return
      setActive((a) => (a + 1) % N)
    }, STEP_MS)
    return () => window.clearInterval(id)
  }, [])

  /* ล้อเมาส์/ลูกศรขึ้นลง = เลื่อนรีลทีละใบ (หน้านี้ไม่มีอะไรให้เลื่อนอย่างอื่น) */
  useEffect(() => {
    let last = 0
    const step = (dir: number) => {
      const now = performance.now()
      if (now - last < 420) return
      last = now
      pausedUntil.current = now + IDLE_MS
      setActive((a) => (a + dir + N) % N)
    }
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > 4) step(Math.sign(e.deltaY))
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') step(1)
      else if (e.key === 'ArrowUp') step(-1)
    }
    window.addEventListener('wheel', wheel, { passive: true })
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', key)
    }
  }, [])

  /* พาราแลกซ์ตามเมาส์: คนขยับนิดเดียว รีลขยับสวนทาง (เขียน CSS var ตรง ๆ ไม่ re-render) */
  useEffect(() => {
    const el = root.current
    if (!el || !window.matchMedia('(pointer: fine)').matches) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const move = (e: PointerEvent) => {
      const x = (e.clientX / window.innerWidth) * 2 - 1
      const y = (e.clientY / window.innerHeight) * 2 - 1
      el.style.setProperty('--ax', `${(x * 9).toFixed(1)}px`)
      el.style.setProperty('--ay', `${(y * 5).toFixed(1)}px`)
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => window.removeEventListener('pointermove', move)
  }, [])

  const pick = (i: number) => {
    pausedUntil.current = performance.now() + IDLE_MS
    setActive(i)
  }

  return (
    <div ref={root} className="about-page relative h-[100svh] w-full overflow-hidden">
      {/* เมนูบาง ๆ — สไตล์เดียวกับลิงก์ตัวพิมพ์ใหญ่ของหน้า */}
      <nav className="about-rise absolute inset-x-0 top-0 z-30 flex items-center justify-between px-[max(16px,6vw)] pt-[clamp(14px,3svh,28px)] [--about-delay:500ms]">
        <button type="button" onClick={() => navigate('/2026-final')} className="cursor-pointer" aria-label="Home">
          <img src="/favicon-192.png" alt="" className="size-[32px] rounded-[9px] shadow-[0_6px_16px_rgba(30,40,90,0.25)]" />
        </button>
        <div className="flex items-center gap-[clamp(14px,2.4vw,36px)]">
          <a href={`mailto:${SITE.email}`} className={LINK}>
            Contact
          </a>
          <a href={SITE.resumeUrl} target="_blank" rel="noreferrer" className={LINK}>
            Resume ↗
          </a>
        </div>
      </nav>

      {/* ตัวละคร 3D กลางจอ — หัวตามเมาส์ทั้งหน้า (เหตุการณ์มาจากกล่องของหน้า) */}
      <Suspense fallback={null}>
        <AboutFigure source={root} />
      </Suspense>

      {/* ซ้าย: ชื่อ · บรรทัดรอง · ลิงก์ */}
      <div className="absolute top-[11svh] left-[max(16px,6vw)] z-30">
        <h1
          className="about-rise m-0 leading-[1.04] font-light tracking-[-0.035em]"
          style={{ fontSize: 'clamp(46px, min(7.1vw, 12.4svh), 120px)' }}
        >
          {SITE.name.split(' ')[0]}
        </h1>
        <p className="about-rise mt-[0.5em] text-[clamp(17px,min(2vw,3.7svh),30px)] leading-[1.2] font-medium tracking-[-0.015em] [--about-delay:120ms]">
          UX/UI Designer, my work so far
        </p>
        <button
          type="button"
          onClick={() => navigate('/2026-final')}
          className={`about-rise mt-[clamp(18px,9svh,76px)] max-md:mt-[clamp(14px,3svh,28px)] flex items-center gap-3 ${LINK} [--about-delay:240ms]`}
        >
          See selected work
          <svg width="26" height="10" viewBox="0 0 26 10" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
            <path d="M0 5h25M21 1l4 4-4 4" />
          </svg>
        </button>
      </div>

      {/* ขวา: รีลแคปซูล — อยู่หลังตัวคน (ไหล่บังขอบใบล่างได้ เหมือนมีระยะลึก) · ช่องใบที่เลือกอยู่ที่ 36% ของความสูง */}
      <div className="about-reel-in absolute top-[36svh] left-[55vw] z-10 max-md:top-[38svh] max-md:left-[16px]">
        <ol className="about-reel relative m-0 list-none p-0" aria-label="Projects, oldest to newest">
          {REEL.map((name, i) => {
            let d = (((i - active) % N) + N) % N
            if (d > N / 2) d -= N
            return (
              <li key={name}>
                <button
                  type="button"
                  className="about-pill"
                  aria-current={d === 0}
                  tabIndex={d < -2 || d > 4 ? -1 : 0}
                  onClick={() => pick(i)}
                  style={pillLook(d)}
                >
                  {name}
                </button>
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}
