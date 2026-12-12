import { useEffect } from 'react'
import { lenisBox } from '@/lib/lenisBox'

/**
 * เลื่อนลงแล้ว snap ไปจุดถัดไป (Joe 2026-12-12 — "user จะได้ไม่ต้องเลื่อนเองเยอะ")
 *
 * จุด snap = หัวของแต่ละ section ใน ids · section ที่ส่ง stops มา (เรื่องเล่ายาว) ใช้จุดกลางเรื่องแทนหัว
 * (หน่วยเป็นจอที่เลื่อนเข้ามาใน section — เช่น What I do: พิมพ์ "Hello, I'm Joe" ครบ · "Here is what I do" ครบ)
 *
 * snap เฉพาะช่วงสั้น (สองจุดห่างกันไม่เกิน GAP จอ) — ช่วงยาวของเรื่องเล่าเลื่อนอิสระตามเดิม ไม่งั้นทุกจังหวะของ scrolly ถูกข้าม
 * snap ด้วย Lenis (lock = ระหว่างไหลไม่รับล้อเพิ่ม) ทางเดียวที่ Lenis ไม่ดึงกลับ · ทิศขึ้นไม่ snap — ย้อนอ่านเองได้
 */
const GAP = 2
/** วินาทีต่อหนึ่งจอที่ไหล (ช่วงยาวไหลนานขึ้นตามระยะ) */
const DUR_PER_VH = 0.75
const DUR_MIN = 1.2
/**
 * ออกตัวนุ่ม-เข้าที่นุ่ม (sine in-out) — ค่าเริ่มต้นของ Lenis เป็น expo out (พุ่งเต็มแรงตั้งแต่เฟรมแรก) อ่านเป็นกระชาก (Joe 2026-12-12)
 */
export const snapEase = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2

/**
 * แรงเฉื่อยของทัชแพด/ล้อยังยิง wheel ต่ออีกพักหลัง snap จบ — ถ้ารับทันทีมันพาไป snap จุดถัดไปอีกทอด (อ่านเป็นกระชากสองที)
 * จึงรอให้ล้อเงียบ QUIET ms ก่อนรับ snap ครั้งใหม่
 */
const QUIET = 220

export type SnapStops = Record<string, readonly number[]>

export function SectionSnap({
  ids,
  stops,
}: {
  ids: readonly string[]
  stops?: SnapStops
}) {
  useEffect(() => {
    let busy = false
    let lastWheel = 0
    let doneAt = 0
    const points = () => {
      const vh = window.innerHeight
      const out: number[] = []
      for (const id of ids) {
        const el = document.getElementById(id)
        if (!el) continue
        const top = el.getBoundingClientRect().top + window.scrollY
        const s = stops?.[id]
        if (s) for (const v of s) out.push(top + v * vh)
        else out.push(top)
      }
      return out.sort((a, b) => a - b)
    }
    const onWheel = (e: WheelEvent) => {
      const l = lenisBox.l
      const now = performance.now()
      const quiet = now - lastWheel > QUIET
      lastWheel = now
      /* หลัง snap จบ: ต้องมีช่วงเงียบก่อน (แรงเฉื่อยของการปัดครั้งเดิม) */
      if (doneAt && !quiet) return
      doneAt = 0
      if (busy || !l || e.deltaY <= 0 || e.ctrlKey || lenisBox.jumping) return
      const y = window.scrollY
      const vh = window.innerHeight
      const p = points()
      for (let i = 0; i < p.length - 1; i++) {
        if (y < p[i] - 1 || y >= p[i + 1] - 2) continue
        if (p[i + 1] - p[i] > vh * GAP) return
        const dur = Math.max(DUR_MIN, ((p[i + 1] - y) / vh) * DUR_PER_VH)
        busy = true
        l.scrollTo(p[i + 1], {
          duration: dur,
          easing: snapEase,
          lock: true,
          force: true,
          onComplete: () => {
            busy = false
            doneAt = performance.now()
          },
        })
        /* กันค้าง: ถ้า onComplete ไม่มา (ถูกขัดด้วย scrollTo อื่น) ปลดเองหลังเวลาไหล */
        window.setTimeout(
          () => {
            if (busy) doneAt = performance.now()
            busy = false
          },
          dur * 1000 + 200,
        )
        return
      }
    }
    window.addEventListener('wheel', onWheel, { passive: true })
    return () => window.removeEventListener('wheel', onWheel)
  }, [ids, stops])
  return null
}
