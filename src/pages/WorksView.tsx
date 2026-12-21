import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import { PHOTO, PRINT } from '@/newhero/printShape'

/**
 * หน้าผลงาน (Selected work) — กดโพลารอยด์ในฉาก hero แล้วแผ่นแปลงร่างเป็นการ์ดใบหน้า ใบอื่นซ้อนโผล่บน/ล่าง
 * (Joe 2026-12-20 "กดแล้วให้มันไปหน้าผลงานแล้วแสดงผลงาน layout นี้ · shape morph to card" + ภาพอ้างอิงการ์ดซ้อนแนวตั้ง · 2026-12-21 มือถือ → โพลารอยด์)
 *
 * จังหวะเปิด: โพลารอยด์ในฉาก (newhero/WorkPolaroid) หมุนหนึ่งรอบพร้อมเข้าใกล้คนดูจนอยู่กลางจอ หันตรง (Joe "story motion … continue seamless")
 *   แล้วส่ง hero-works { open: true, rect } — rect = กรอบแผ่นบนหน้าเว็บ · แผ่นซ่อนตามไปสามเฟรม
 *   → การ์ดแปลงร่าง (morph) ทับกรอบนั้นพอดี หน้าตาเดียวกัน (กระดาษไล่สีเดียวกัน + รูปในช่องเดียวกัน) แล้วยืดเป็นการ์ดใบหน้ากลางจอ
 *     รูปไม่หาย: ไหลจากช่องรูปโพลารอยด์ไปลงช่องรูปของการ์ด
 *   พื้นหลังยังเป็นฉาก hero เดิม (Joe "BG หลังยังควรเป็น hero เดิม") — ไม่มีแผงทึบ
 *   → แปลงเสร็จ: สลับเป็นการ์ดจริงในกอง (หน้าตาเดียวกัน) ตัวหนังสือจางขึ้น ใบบน/ล่างกางออกจากหลังใบหน้า
 * จังหวะปิด (ปุ่ม Back / Esc): กองหุบเข้าหลังใบหน้า → การ์ดแปลงร่างหดกลับเป็นโพลารอยด์ → ส่ง hero-works { open: false }
 *   แผ่นในฉากโผล่ตรงนั้นแล้วบินย้อนกลับที่เดิม
 *
 * เนื้อการ์ดยังเป็น placeholder สีเทาตามที่ Joe ขอ (วงกลม + แถบหัวข้อ + บรรทัด · กล่องรูปไอคอนจาง)
 * เลื่อนเปลี่ยนใบ: ล้อเมาส์ / ลูกศรขึ้นลง / คลิกใบที่โผล่
 */

type Rect = { cx: number; cy: number; w: number; h: number; angle: number; r: number }

const COUNT = 6
const ASPECT = 1.78
const CARD_R = 24
/** ms: แปลงร่าง · กองกาง/หุบ · หน่วงล้อเมาส์ต่อหนึ่งใบ */
const MORPH_MS = 780
const STACK_MS = 380
const WHEEL_MS = 520

/** ขนาดการ์ดใบหน้า (สูตรเดียวกับ .v3-wcard ใน CSS) */
function frontRect(): Rect {
  const w = Math.min(window.innerWidth * 0.44, 620)
  const h = w / ASPECT
  return { cx: window.innerWidth / 2, cy: window.innerHeight / 2, w, h, angle: 0, r: CARD_R }
}

const styleOf = (r: Rect): CSSProperties => ({
  left: r.cx - r.w / 2,
  top: r.cy - r.h / 2,
  width: r.w,
  height: r.h,
  rotate: `${r.angle}deg`,
  borderRadius: r.r,
})

/** ช่องรูปของการ์ด (% ของการ์ด) — ตรงกับ .v3-wcard-body (ขอบ 6% ของความกว้าง) + .v3-wcard-img (กว้าง 40% ของเนื้อใน ชิดขวา มุม 16px) */
const PAD = 6
const IMG_W = (100 - PAD * 2) * 0.4
const CARD_PHOTO: CSSProperties = {
  left: `${100 - PAD - IMG_W}%`,
  top: `${PAD * ASPECT}%`,
  width: `${IMG_W}%`,
  height: `${100 - PAD * ASPECT * 2}%`,
  borderRadius: 16,
}
/** ช่องรูปของโพลารอยด์ (newhero/printShape) */
const printPhoto = (r: Rect): CSSProperties => ({
  left: `${(PHOTO.x / PRINT.w) * 100}%`,
  top: `${PHOTO.y * 100}%`,
  width: `${(PHOTO.s / PRINT.w) * 100}%`,
  height: `${PHOTO.s * 100}%`,
  borderRadius: PHOTO.r * r.h,
})

/** ไอคอนรูปภาพ placeholder */
function PhotoIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="15.5" cy="9" r="1.8" />
      <path d="M3.5 17.5 9 12l4.5 4.5 2.5-2.5 4.5 4" />
    </svg>
  )
}

type Phase = 'closed' | 'opening' | 'open' | 'closing'

export function WorksView({ root }: { root: RefObject<HTMLDivElement | null> }) {
  const [phase, setPhase] = useState<Phase>('closed')
  const [active, setActive] = useState(0)
  /** การ์ดแปลงร่าง: กรอบตอนนี้ · มีทรานสิชันไหม (ตั้งท่าเริ่มต้องไม่มี) · print = หน้าตาโพลารอยด์หรือการ์ด */
  const [morph, setMorph] = useState<{ rect: Rect; anim: boolean; print: boolean } | null>(null)
  const from = useRef<Rect | null>(null)
  /** สวิตช์อยู่ฝั่ง dev — โพลารอยด์ในฉากเป็นดินปั้นสีเข้มสีเดียว การ์ดแปลงร่างจึงเริ่ม/จบด้วยสีนั้น */
  const [night, setNight] = useState(false)
  const timers = useRef<number[]>([])
  const wheelAt = useRef(0)

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms))
  }
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  /* เปิด: วางการ์ดแปลงร่างทับโพลารอยด์ แล้วเฟรมถัดไปปล่อยให้ไหลไปเป็นการ์ดใบหน้า */
  useEffect(() => {
    const onWorks = (e: Event) => {
      const d = (e as CustomEvent<{ open?: boolean; rect?: Rect; night?: boolean }>).detail
      if (!d?.open || !d.rect) return
      from.current = d.rect
      setNight(!!d.night)
      setActive(0)
      setMorph({ rect: d.rect, anim: false, print: true })
      setPhase('opening')
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          setMorph({ rect: frontRect(), anim: true, print: false })
        }),
      )
      later(() => {
        setPhase('open')
        setMorph(null)
      }, MORPH_MS)
    }
    window.addEventListener('hero-works', onWorks)
    return () => window.removeEventListener('hero-works', onWorks)
  }, [])

  useEffect(() => {
    const el = root.current
    if (!el) return
    if (phase === 'closed') delete el.dataset.works
    else el.dataset.works = '1'
  }, [phase, root])

  /* ปิด: กองหุบ → การ์ดแปลงร่างหดกลับเป็นโพลารอยด์ → แผ่นในฉากกลับมา */
  const close = useCallback(() => {
    if (phase !== 'open') return
    setPhase('closing')
    later(() => {
      setMorph({ rect: frontRect(), anim: false, print: false })
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (from.current) setMorph({ rect: from.current, anim: true, print: true })
        }),
      )
    }, STACK_MS)
    /* การ์ดหดเป็นโพลารอยด์แล้ว → แผ่นในฉากโผล่ที่เดิมแล้วบินกลับ · เก็บการ์ดช้าไปนิด (ซ้อนกันสองสามเฟรม ไม่มีเฟรมว่าง) */
    later(() => {
      window.dispatchEvent(new CustomEvent('hero-works', { detail: { open: false } }))
    }, STACK_MS + MORPH_MS)
    later(() => {
      setMorph(null)
      setPhase('closed')
    }, STACK_MS + MORPH_MS + 80)
  }, [phase])

  const step = useCallback((dir: number) => setActive((a) => Math.max(0, Math.min(COUNT - 1, a + dir))), [])

  useEffect(() => {
    if (phase !== 'open') return undefined
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      else if (e.key === 'ArrowDown') step(1)
      else if (e.key === 'ArrowUp') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, close, step])

  const onWheel = (e: React.WheelEvent) => {
    if (phase !== 'open' || Math.abs(e.deltaY) < 4) return
    const now = performance.now()
    if (now - wheelAt.current < WHEEL_MS) return
    wheelAt.current = now
    step(e.deltaY > 0 ? 1 : -1)
  }

  const shown = phase !== 'closed'
  return (
    <>
      <div className="v3-works" data-phase={phase} data-morph={morph ? '1' : '0'} inert={!shown} aria-hidden={!shown} onWheel={onWheel}>
        <div className="v3-works-stage">
          <div className="v3-wstack" data-in={phase === 'open' ? '1' : '0'}>
            {Array.from({ length: COUNT }, (_, i) => {
              const k = i - active
              return (
                <div
                  key={i}
                  className="v3-wcard"
                  data-k={Math.max(-3, Math.min(3, k))}
                  data-front={k === 0 ? '1' : '0'}
                  style={{ '--z': 10 - Math.abs(k) } as CSSProperties}
                  onClick={() => k !== 0 && phase === 'open' && setActive(i)}
                >
                  <div className="v3-wcard-body">
                    <div className="v3-wcard-text">
                      <div className="v3-wcard-head">
                        <span className="v3-ph-dot" />
                        <span className="v3-ph-bar" style={{ width: '46%' }} />
                      </div>
                      <span className="v3-ph-bar" style={{ width: '92%' }} />
                      <span className="v3-ph-bar" style={{ width: '84%' }} />
                      <span className="v3-ph-bar" style={{ width: '60%' }} />
                    </div>
                    <div className="v3-wcard-img">
                      <PhotoIcon />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
          <h2 className="v3-works-title">Selected work</h2>
          <button type="button" className="v3-works-back" onClick={close}>
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M19 12H5M11 6l-6 6 6 6" />
            </svg>
            Back
          </button>
        </div>
      </div>
      {/* การ์ดแปลงร่าง — มีเฉพาะช่วงเปิด/ปิด · ทรง/สีเดียวกับการ์ดใบหน้า (สลับกันได้ไม่เห็นรอยต่อ) */}
      {morph && (
        <div className={`v3-wmorph${morph.anim ? ' is-anim' : ''}`} data-print={morph.print ? '1' : '0'} data-night={night ? '1' : '0'} style={styleOf(morph.rect)} aria-hidden>
          <div className="v3-wmorph-photo" style={morph.print ? printPhoto(morph.rect) : CARD_PHOTO}>
            <PhotoIcon />
          </div>
        </div>
      )}
    </>
  )
}
