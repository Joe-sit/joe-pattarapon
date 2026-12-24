import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { getTuner } from './tuner'
import { glide, introSkip, introTime, outBack } from './intro'

/**
 * ห่อของหนึ่งชิ้นให้ "ปรากฏ" ตามนาฬิกาอินโทร — ขยายจากศูนย์ (เลยเป้านิดแล้วดีดกลับ)
 * และไถลเข้ามาจากออฟเซ็ต `from` (พิกัดท้องถิ่นของกลุ่มแม่) จนถึงตำแหน่งจริง
 *
 * at   = วินาทีที่เริ่มโผล่ นับจากอินโทรเริ่ม
 * rise = ระยะที่ลอยขึ้นมาจากข้างล่าง, tilt = มุมคว่ำเริ่มต้น (เรเดียน) ค่อย ๆ เงยจนตรง
 * dur  = ความยาว
 * over = ความแรงของการเลยเป้า (0 = เส้นเดียวกับที่บานของด่านโหลดคลี่ — glide ใน ./intro)
 * ปิดอินโทร (tuner intro = 0) = โผล่ทันทีที่ตำแหน่งจริง
 * hold = ชื่อธงใน introSkip ถ้าธงขึ้น ชิ้นนี้ข้ามท่าโผล่ (มีอย่างอื่นพามันขึ้นเวทีแล้ว)
 */
export function Appear({ at = 0, dur = 0.5, from = null, rise = 0, tilt = 0, over = 1.4, hold = null, children, ...props }) {
  const g = useRef()
  useFrame(() => {
    const o = g.current
    if (!o) return
    const t = getTuner()
    // มีอย่างอื่นพาขึ้นเวทีแล้ว (เช่นสปแลชมอร์ฟมาลง) = อยู่ที่ตำแหน่งจริงเลย ไม่เล่นท่าโผล่ซ้ำ
    if (t.intro < 0.5 || (hold && introSkip[hold])) {
      o.visible = true
      o.scale.setScalar(1)
      o.position.set(0, 0, 0)
      o.rotation.set(0, 0, 0)
      return
    }
    const u = (introTime() - at) / Math.max(0.01, dur)
    if (u <= 0) {
      /**
       * ยังไม่ถึงคิว: ย่อจนมองไม่เห็นแทนการซ่อน — ของยังถูกวาด shader จึงถูกคอมไพล์ตั้งแต่
       * เฟรมแรก ๆ ไม่ใช่มาสะดุดตอนโผล่จริง (ดูคำอธิบายใน intro.js)
       */
      o.visible = true
      o.scale.setScalar(1e-4)
      return
    }
    /**
     * เลยเป้า (over > 0): ease-out กำลังสามผสมกับการเลยเป้า ไม่ใช่สปริงแข็ง ๆ
     *
     * ป้อน u ที่หน่วงหัวแล้ว (smoothstep) เข้าไปแทน u ดิบ — ทั้ง outBack และ ease-out
     * กำลังสามมีความชันสูงสุดที่จุดเริ่ม (4.1 และ 3) ของจึงกระโดดจากศูนย์ไปเห็นเป็นก้อน
     * ภายในสองเฟรมแรก อ่านเป็น "ป๊อป" ไม่ใช่ "โต" ยิ่งชิ้นใหญ่อย่างบานหน้าต่างยิ่งชัด
     */
    const w = u >= 1 ? 1 : u * u * (3 - 2 * u)
    const e = u >= 1 ? 1 : over > 0 ? outBack(w, over) * 0.6 + (1 - Math.pow(1 - w, 3)) * 0.4 : glide(u)
    o.visible = true
    o.scale.setScalar(Math.max(1e-4, e))
    // ลอยขึ้นจากข้างล่าง (rise) พร้อมเงยจากท่าคว่ำ (tilt) — ให้เห็นความหนา/มิติตอนโผล่ ไม่ใช่ป๊อปแบน ๆ
    const k = 1 - e
    o.position.set((from ? from[0] : 0) * k, (from ? from[1] : 0) * k - rise * k, (from ? from[2] : 0) * k)
    o.rotation.set(tilt * k, 0, 0)
  })
  return (
    <group {...props}>
      <group ref={g}>{children}</group>
    </group>
  )
}
