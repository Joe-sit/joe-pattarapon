import { useEffect, useRef } from 'react'
import { PlayerArrow, PlayerHand } from './playerCursorArrow'

/**
 * เคอร์เซอร์แบบ multiplayer (ref Joe 2026-12-05: plnty.app) — วาดเอง ไม่ได้ใช้ไฟล์ของเขา
 *
 * หน้าตาทั้งหมดเป็นไฟล์ SVG ของ Joe (components/playerCursorArrow): ลูกศร + You · มือแบ + You · มือนิ้วชี้
 * สถานะ: ปกติ = ลูกศร + You · ชี้ของกดได้ = มือนิ้วชี้ (ป้าย You ซ่อน แบบ plnty) · กดค้าง = ยุบนิดหนึ่ง
 * มือแบ + You ไม่ใช้กับปุ่ม/ลิงก์ — มันอ่านเป็น "ลากได้" (Joe 2026-12-05: hover navbar แล้วเป็น drag)
 *
 * ซ่อนเคอร์เซอร์ระบบทั้งหน้า (html.player-cursor * { cursor: none }) — เฉพาะเมาส์จริง (pointer: fine)
 * ช่องพิมพ์ยังใช้ I-beam ของระบบ · "กดได้" ตัดสินจากชนิด element (กฎ cursor: none ทับค่าเดิมจนอ่านไม่ได้)
 * และจาก body.style.cursor ที่ฉาก 3D ตั้งตอนชี้ของกดได้ · tooltip "About me" ของตัวละครโผล่ = ซ่อนป้าย You
 */
const CLICKABLE = 'a, button, [role="button"], [role="link"], label, summary, select, .cursor-pointer, [data-cursor="pointer"], [style*="cursor: pointer"]'
/** ย่อทั้งชุด (ลูกศร มือ ป้าย) รอบจุดของเมาส์ — ไฟล์ของ Joe วาดมาใหญ่กว่าที่อยากเห็นบนจอ (Joe 2026-12-05: ลดลงหน่อย) */
const SCALE = 0.78
const TEXT = 'input:not([type="button"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"]'

export function PlayerCursor() {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return
    const el = root.current
    if (!el) return
    const st = { x: -100, y: -100, onEl: false, about: false, down: false, hide: true, text: false, raf: 0 }
    const draw = () => {
      st.raf = 0
      el.style.transform = `translate3d(${st.x}px, ${st.y}px, 0) scale(${SCALE})`
      /* ของ 3D ที่กดได้บอกผ่าน body.style.cursor — ฉากตั้งค่านี้ *หลัง* ตัวฟังของเรา (capture) จึงอ่านตอนวาด */
      const hand = st.onEl || st.about || document.body.style.cursor === 'pointer'
      /* ชี้ตัวละคร hero = มือนิ้วชี้ + ป้าย About me สไตล์เดียวกับป้าย You (แทน tooltip แยกตัวเดิม) */
      el.dataset.state = hand ? 'click' : 'pointer'
      /* ม่านเมฆเริ่มถม (เลื่อนเกิน 0.42 จอ) = พ้นตัวละครแล้ว ป้ายไม่ค้างลอยทับม่าน */
      el.dataset.about = st.about && !st.down && window.scrollY / Math.max(1, window.innerHeight) <= 0.42 ? '1' : '0'
      el.dataset.down = st.down ? '1' : '0'
      el.style.opacity = st.hide || st.text ? '0' : '1'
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
    /* tooltip About me ของตัวละคร hero (หน้า /2026-final ฟัง event เดียวกันนี้) */
    const about = (e: Event) => {
      st.about = !!(e as CustomEvent<{ on?: boolean }>).detail?.on
      kick()
    }
    const opt = { passive: true, capture: true }
    window.addEventListener('pointermove', move, opt)
    window.addEventListener('pointerdown', down, opt)
    window.addEventListener('pointerup', up, opt)
    document.addEventListener('pointerout', leave)
    window.addEventListener('hero-about', about)
    window.addEventListener('scroll', kick, { passive: true })
    return () => {
      document.documentElement.classList.remove('player-cursor')
      window.removeEventListener('pointermove', move, opt)
      window.removeEventListener('pointerdown', down, opt)
      window.removeEventListener('pointerup', up, opt)
      document.removeEventListener('pointerout', leave)
      window.removeEventListener('hero-about', about)
      window.removeEventListener('scroll', kick)
      if (st.raf) cancelAnimationFrame(st.raf)
    }
  }, [])

  /* วาดกล่องไว้เสมอ (ทึบ 0 ตาม CSS) — ถ้ารอ state ก่อนค่อยวาด effect จะหา element ไม่เจอแล้วไม่ติดตัวฟังเลย */
  return (
    <div ref={root} className="player-cursor-root" data-state="pointer" aria-hidden>
      {/* ลูกศร + ป้าย You = ไฟล์ของ Joe ทั้งชิ้น (ป้ายอยู่ในภาพแล้ว) */}
      <PlayerArrow className="pc pc-pointer" />
      {/* ชี้ของกดได้ = มือนิ้วชี้ (กดค้าง = ยุบนิดหนึ่ง) · มือแบ (PlayerPalm) = สัญลักษณ์ลาก เก็บไว้ใช้กับของที่ลากได้ */}
      <PlayerHand className="pc pc-click" />
      <span className="pc-chip">About me</span>
    </div>
  )
}
