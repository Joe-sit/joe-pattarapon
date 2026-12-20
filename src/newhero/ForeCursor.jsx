import { Suspense, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Cursor, CURSOR_TIP } from './Cursor'
import { getTuner } from './tuner'
import { introTime } from './intro'
import { charFocus } from './ridePose'

/**
 * ของชั้นหน้าสุด: เคอร์เซอร์ยักษ์ชี้ตัวละคร (Joe 2026-12-20 "composition มันขาด foreground")
 * เดิมลากกรอบ selection รอบตัวละคร — Joe "เอา selecting ออก" จึงเหลือแต่ลูกศร
 *
 * เกาะกล้อง ไม่ได้อยู่ในโลกของฉาก: ปลายลูกศรผูกกับกล่องครอบตัวละคร "บนจอ" (ขวาของตัว selTipX px
 * สูงจากขอบล่าง selTipY ของความสูงตัว) จอกว้างแคบแค่ไหนก็ชี้ตัวละครเสมอ แล้ววางลงระนาบหน้ากล้อง
 * ที่ระยะ selCurZ — ใกล้กว่าทุกอย่างในฉาก ใหญ่ (selCurH ของความสูงจอ) และล้นขอบล่าง = ชั้นหน้า
 * ก้อนลูกศรพิกเซลตัวเดียวกับเคอร์เซอร์นำสายตา (./Cursor)
 *
 * อินโทร: หลังตัวละครลงพื้น (enDelay+enDur+selAt) ไถลเข้ามาจากนอกจอขวาล่าง
 * ท่าว่าง: ค้าง → ขยับเข้าหาตัวละคร (selDrag) → คลิก → ค้าง → ถอยกลับ วนไป
 * ไม่มีตัวจับเหตุการณ์ r3f จึงไม่ยิงเรย์ใส่ — ชี้ตัวละครผ่านลูกศรได้ตามเดิม
 */

const RAD = Math.PI / 180
const V = new THREE.Vector3()
const C = new THREE.Vector3()
/** ยาวของท่าคลิก (วิ) นับจากลูกศรเข้าไปถึงตัว */
const CLICK = 0.3

/** กล่องครอบตัวละครบนจอ (NDC) จากกล่องของทุกเมชที่มองเห็น — ข้ามกิ่งซ่อนและกิ่ง noEcho (ป้ายห้อยคอ) */
function screenBox(root, cam, out) {
  out[0] = Infinity
  out[1] = Infinity
  out[2] = -Infinity
  out[3] = -Infinity
  root.updateWorldMatrix(true, true)
  const walk = (o) => {
    if (!o.visible || o.userData?.noEcho) return
    const g = o.geometry
    if (g && o.isMesh) {
      if (!g.boundingBox) g.computeBoundingBox()
      const b = g.boundingBox
      for (let i = 0; i < 8; i += 1) {
        V.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z)
          .applyMatrix4(o.matrixWorld)
          .project(cam)
        if (V.x < out[0]) out[0] = V.x
        if (V.y < out[1]) out[1] = V.y
        if (V.x > out[2]) out[2] = V.x
        if (V.y > out[3]) out[3] = V.y
      }
    }
    for (const c of o.children) walk(c)
  }
  walk(root)
  return out[0] < out[2] && out[1] < out[3]
}

/** จุดบนจอ (NDC) → พิกัดกล้องที่ระยะ d หน้ากล้อง (รองรับ view offset ของการ์ด) */
function toCam(cam, nx, ny, d, out) {
  out.set(nx, ny, 0.5).applyMatrix4(cam.projectionMatrixInverse)
  return out.multiplyScalar(-d / out.z)
}

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

export function ForeCursor({ thick = 0.25 }) {
  const root = useRef()
  const cur = useRef()
  const tip = useRef()
  const S = useMemo(() => ({ box: [0, 0, 0, 0], sm: null, loop: 0, press: 0 }), [])
  const pressAt = useMemo(() => () => S.press, [S])

  useFrame((state, dt) => {
    const g = root.current
    const c = cur.current
    if (!g || !c) return
    const t = getTuner()
    const cam = state.camera
    const body = charFocus.obj
    if (!body || !body.parent || !screenBox(body, cam, S.box)) {
      g.visible = false
      S.sm = null
      return
    }
    g.visible = true
    /* เกาะกล้อง — CameraRig ขยับกล้องใน useFrame ก่อนหน้านี้แล้ว เมทริกซ์ยังไม่อัปเดต ต้องสั่งเอง */
    cam.updateMatrixWorld()
    g.matrix.copy(g.parent.matrixWorld).invert().multiply(cam.matrixWorld)
    g.matrixWorldNeedsUpdate = true

    const W = Math.max(1, state.size.width)
    const H = Math.max(1, state.size.height)
    const px = 2 / W
    const py = 2 / H
    /* จุดเล็งข้างตัวละคร · หน่วงไว้ไม่ให้สั่นตามแขนที่แกว่ง */
    const b = S.box
    const wx = b[2] + t.selTipX * px
    const wy = b[1] + (b[3] - b[1]) * t.selTipY
    if (!S.sm) S.sm = [wx, wy]
    else {
      const k = 1 - Math.exp(-t.selEase * Math.min(dt, 0.1))
      S.sm[0] += (wx - S.sm[0]) * k
      S.sm[1] += (wy - S.sm[1]) * k
    }

    /* นาฬิกา: ไถลเข้ามาหลังตัวละครลงพื้น · ปิดอินโทร = อยู่ที่เลย */
    const it = t.intro > 0.5 ? introTime() : 1e4
    const u = it < 0 ? 0 : Math.min(1, Math.max(0, (it - (t.enDelay + t.enDur + t.selAt)) / Math.max(0.05, t.selDur)))
    const far = 1 - Math.pow(1 - u, 3)
    /* ท่าว่าง: ค้าง → เข้าหาตัว → คลิก → ค้าง → ถอย */
    S.loop = u >= 1 ? S.loop + Math.min(dt, 0.1) : 0
    const hold = Math.max(0.1, t.selHold)
    const slide = Math.max(0.1, t.selSlide)
    const ph = S.loop % (2 * (hold + slide))
    const w =
      ph < hold ? 0 : ph < hold + slide ? smooth((ph - hold) / slide) : ph < 2 * hold + slide ? 1 : 1 - smooth((ph - 2 * hold - slide) / slide)
    const pt = ph - hold - slide
    S.press = pt > 0 && pt < CLICK ? Math.sin((Math.PI * pt) / CLICK) : 0
    const tx = S.sm[0] + (t.selDragX * w + t.selFromX * (1 - far)) * px
    const ty = S.sm[1] - (t.selDragY * w + t.selFromY * (1 - far)) * py

    /* หมุนรอบปลายลูกศร · ก่อนถึงคิวย่อเหลือจุดที่ปลาย (ยังถูกวาด shader จึงคอมไพล์ตั้งแต่ใต้ด่านโหลด) */
    const d = t.selCurZ
    toCam(cam, 0, 0, 1, V)
    const k1 = Math.abs(toCam(cam, 0, py, 1, C).y - V.y)
    toCam(cam, u <= 0 ? S.sm[0] : tx, u <= 0 ? S.sm[1] : ty, d, c.position)
    c.rotation.set(t.selCurRotX * RAD, t.selCurRotY * RAD, t.selCurRotZ * RAD)
    c.scale.setScalar(u <= 0 ? 1e-4 : t.selCurH * H * k1 * d)
    tip.current?.position.set(-CURSOR_TIP.arrow[0], -CURSOR_TIP.arrow[1], 0)
  })

  return (
    <group ref={root} matrixAutoUpdate={false}>
      <group ref={cur}>
        <group ref={tip}>
          <Suspense fallback={null}>
            <Cursor kind="arrow" depth={thick} pressAt={pressAt} />
          </Suspense>
        </group>
      </group>
    </group>
  )
}
