import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { PixelSkyLayer } from '@/components/PixelSkyLayer'
import type { TagState } from './TagScene'

const TagScene = lazy(() => import('./TagScene'))

/**
 * ช่วงคั่นก่อน What I do — ป้ายแนะนำตัวแบบสามมิติ (Joe 2026-12-07: ref ป้าย "New / Banking / New / Bank" ลอยซ้อนกัน "compose เป๊ะ")
 *   ป้ายเหลือง (หางคำพูด) = Joe · แคปซูลเงิน = UX/UI · ป้ายกระจกฝ้า = 2+ Yrs · ป้ายฟ้า = EXP
 *   ของประกอบตามภาพ: ลูกบอลหน้ายิ้ม · เหรียญเงิน (สัญลักษณ์บาท แทนวอนของภาพต้นแบบ) · เพชรเหลี่ยม
 * ตำแหน่ง/ขนาด/มุมทุกชิ้นวัดจากภาพต้นแบบ (ดู TagScene) · ป้ายเด้งเข้าทีละชิ้นตอนจอนี้เลื่อนถึง (นับตามเวลา ไม่ผูกกับการเลื่อน)
 * แล้วลอยแยกชั้นช้า ๆ ตามระยะเลื่อน · พื้นเป็นฟ้าพิกเซลของหน้า (PixelSkyLayer — ตัวเดียวกับ What I do) ต่อเข้าช่วงถัดไป (มู่ลี่ — sections/blindstory) เป็นฟ้าผืนเดียว
 * ฟองเดินทางจาก hero หลบระหว่างช่วงนี้แล้วโผล่ที่ What I do (ดู #tags ใน hero/BubbleTraveler)
 */
export function TagStory({ id }: { id: string }) {
  const root = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const state = useRef<TagState>({ enter: false, p: 0, mx: 0, my: 0 })
  const [near, setNear] = useState(false)

  useEffect(() => {
    const el = root.current
    if (!el) return
    let raf = 0
    let wasNear = false
    const read = () => {
      raf = 0
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight || 1
      const isNear = r.top < vh * 1.5 && r.bottom > -vh * 0.5
      if (isNear !== wasNear) setNear((wasNear = isNear))
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - vh)))
      state.current.p = p
      /* เด้งเข้าเมื่อขอบบนของช่วงขึ้นมาเกินครึ่งจอ · หุบออกก่อนสลับเป็น What I do (p 0.8) · ย้อนขึ้นไปพ้นจอแล้วหุบกลับ */
      state.current.enter = r.top < vh * 0.45 && p < 0.8
      /* ส่งไม้แบบช่วง AI slop: ช่วงถัดไป (มู่ลี่ เปิดสุด = ฟ้า) ซ้อนอยู่ใต้จอเรา (marginBottom −100svh) — p = 1 = ช่วงถัดไปตรึงพอดี
         ฟ้าสองชั้นสูตรเดียวกัน (PixelSkyLayer) ภาพตรงกันทุกพิกเซล ซ่อนจอเราในเฟรมเดียวจึงไม่เห็นรอยต่อ */
      const sg = stage.current
      if (sg) sg.style.visibility = p < 0.999 ? 'visible' : 'hidden'
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read)
    }
    const onMove = (e: PointerEvent) => {
      state.current.mx = (e.clientX / window.innerWidth) * 2 - 1
      state.current.my = (e.clientY / window.innerHeight) * 2 - 1
    }
    read()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  return (
    <section id={id} ref={root} className="relative h-[240svh]" style={{ marginBottom: '-100svh', zIndex: 10 }} aria-label="About Joe">
      <div ref={stage} className="sticky top-0 h-[100svh] w-full overflow-hidden">
        {/* ฟ้าพิกเซลของหน้า (vibe เดียวกับ hero / What I do) — แทนพื้นสตูดิโอเทาของภาพต้นแบบ */}
        <PixelSkyLayer className="absolute inset-0 size-full" />
        <h2 className="sr-only">Joe — UX/UI designer with 2+ years of experience</h2>
        {near && (
          <Suspense fallback={null}>
            <TagScene state={state} />
          </Suspense>
        )}
      </div>
    </section>
  )
}
