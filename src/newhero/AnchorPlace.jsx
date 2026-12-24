import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { clamp } from '@/joespresso/scene/utils'
import { getTuner } from './tuner'
import { heroView } from './heroView'
import { heroAnchor } from './heroAnchor'
import { glide, introTime } from './intro'

/**
 * หัวเรื่อง HTML "UX/UI Designer" อยู่บนระนาบในฉาก 3D + สวิตช์ที่เกาะคำ Designer
 *
 * ระนาบหัวเรื่อง (Joe 2026-12-20 "ให้ headline มันไปอยู่ในฉาก… เหมือน object อื่น")
 * - ระนาบผ่านกลางคำ Designer ตอนกล้องพัก ห่างกล้อง bcAD หน่วย · เอียงได้ด้วย hlTiltX/Y แต่ตั้งไว้ 0/0 = ขนานจอ
 *   (เคยเอียง −17/−11 แล้ว skew แล้วเป็นตัว 3D — Joe "เอาแบบเดิมที่ยังไม่ skew และไม่ 3D") ตัวหนังสือแบน เลื่อนตามกล้องอย่างเดียว
 *   ตอนไม่เอียง หนึ่งพิกเซลของหน้า = หนึ่งพิกเซลบนจอพอดี
 * - ทุกเฟรมฉายสี่มุมของกล่องหัวเรื่อง (เต็มจอ) ผ่านกล้องจริง → homography → CSS matrix3d บนกล่อง
 *   เมาส์/อินโทร/เลื่อนจอ ขยับหัวเรื่องเหมือนของในฉากทุกอย่าง ตัวหนังสือยังเป็น HTML ฟอนต์เดิม คมเท่าเดิม
 * - สวิตช์วางบนระนาบเดียวกัน (จุด bcAX/bcAY ของกรอบคำ) หันตามแนวสายตา (หน้าตาเหมือนตอนอยู่กลางฉาก)
 * - สวิตช์อยู่หลังคำ (Joe "เอาสวิตช์ไว้หลังคำ"): ตัวหนังสือ HTML ซ้อนบนแคนวาสฉาก บังขอบล่างของรางเอง (เคยเป็นเส้นขอบตรงที่บัง — ถอดแล้ว)
 * ท่าพักของกล้อง = สูตรเดียวกับ CameraRig ไม่รวมเมาส์/อินโทร · ยังไม่มีคำ = ซ่อน
 */

/** ความกว้างของสวิตช์บนจอต่อหนึ่งหน่วยสเกล (หน่วยฉาก) — วัด: กว้าง ~225px ที่สเกล 1.7 ระยะ 17.5 */
const SWITCH_W = 2.61
const RAD = Math.PI / 180
const RQ = new THREE.Quaternion()
const RE = new THREE.Euler()
const RP = new THREE.Vector3()
const QR = new THREE.Quaternion()
const QP = new THREE.Quaternion()
const EP = new THREE.Euler()
const FWD = new THREE.Vector3(0, 0, -1)
const DIR = new THREE.Vector3()
const SV = new THREE.Vector3()
const SC = new THREE.Vector3()
const V0 = new THREE.Vector3()
const V1 = new THREE.Vector3()
const HV = new THREE.Vector3()
const CV = new THREE.Vector3()
const RM = new THREE.Matrix4()
const PM = new THREE.Matrix4()

/** ระนาบหัวเรื่องในพิกัดกล้องท่าพัก: จุดกลาง c (ตรงกลางคำ) · แกนขวา r · แกนขึ้น u · หน่วยฉากต่อพิกเซล per */
const PL = { c: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3(), per: 0, cx: 0, cy: 0 }

function plane(a, t, cam, r) {
  const W = Math.max(1, r.width)
  const H = Math.max(1, r.height)
  const view = heroView.on ? heroView : null
  const fit = clamp(1.62 / (view ? view.fw / view.fh : W / H), 1, t.fitMax)
  RP.set(t.camX - (fit - 1) * 2.1, t.camY, t.camZ * fit)
  RE.set(-t.pitch * RAD, 0, 0, 'YXZ')
  RQ.setFromEuler(RE)
  const inv = cam.projectionMatrixInverse
  const d = t.bcAD
  PL.c.set(((a.cx - r.left) / W) * 2 - 1, 1 - ((a.cy - r.top) / H) * 2, 0.5).applyMatrix4(inv)
  PL.c.multiplyScalar(-d / PL.c.z)
  V0.set(0, 0, 0.5).applyMatrix4(inv)
  V0.multiplyScalar(-1 / V0.z)
  V1.set(0, 2 / H, 0.5).applyMatrix4(inv)
  V1.multiplyScalar(-1 / V1.z)
  PL.per = Math.abs(V1.y - V0.y) * d
  EP.set(t.hlTiltX * RAD, t.hlTiltY * RAD, 0, 'YXZ')
  QP.setFromEuler(EP)
  PL.r.set(1, 0, 0).applyQuaternion(QP)
  PL.u.set(0, 1, 0).applyQuaternion(QP)
  PL.cx = a.cx
  PL.cy = a.cy
}

/** จุดบนระนาบหัวเรื่องของพิกเซล (x, y) ของหน้า → พิกัดกล้องท่าพัก */
function planeCam(x, y, out) {
  return out
    .copy(PL.c)
    .addScaledVector(PL.r, (x - PL.cx) * PL.per)
    .addScaledVector(PL.u, -(y - PL.cy) * PL.per)
}
const toWorld = (v) => v.applyQuaternion(RQ).add(RP)

/* ---------- homography สี่จุด (สำหรับ CSS matrix3d) ---------- */

const HA = Array.from({ length: 8 }, () => new Float64Array(9))
/** H (3×3 แถวต่อแถว, h33 = 1) ที่พา src[i] → dst[i] · null = แก้ไม่ได้ */
function homography(src, dst, out) {
  for (let i = 0; i < 4; i += 1) {
    const [x, y] = src[i]
    const [u, v] = dst[i]
    HA[2 * i].set([x, y, 1, 0, 0, 0, -u * x, -u * y, u])
    HA[2 * i + 1].set([0, 0, 0, x, y, 1, -v * x, -v * y, v])
  }
  for (let c = 0; c < 8; c += 1) {
    let p = c
    for (let k = c + 1; k < 8; k += 1) if (Math.abs(HA[k][c]) > Math.abs(HA[p][c])) p = k
    if (Math.abs(HA[p][c]) < 1e-12) return null
    if (p !== c) [HA[p], HA[c]] = [HA[c], HA[p]]
    for (let k = 0; k < 8; k += 1) {
      if (k === c) continue
      const f = HA[k][c] / HA[c][c]
      if (f === 0) continue
      for (let j = c; j < 9; j += 1) HA[k][j] -= f * HA[c][j]
    }
  }
  for (let c = 0; c < 8; c += 1) out[c] = HA[c][8] / HA[c][c]
  out[8] = 1
  return out
}
/**
 * ท่าโผล่ของหัวเรื่อง (Joe "appear headline ไม่เลิศ") — เดิมเป็น CSS v3-in หน่วงตามเวลาจริง โผล่ตอนกล้องยังถอยอยู่ไกล
 * ตัวหนังสือจึงพองล้นขอบการ์ด แล้วกระโดดเข้าที่ · ตอนนี้ใช้นาฬิกาอินโทรของฉาก:
 * เริ่มก่อนสวิตช์โผล่นิดเดียว (HL_LEAD) ตอนกล้องเกือบพักแล้ว · ท่อนต่าง ๆ จางพร้อมลอยขึ้นทีละท่อน (HL_STAG) ยาว HL_DUR
 * แล้วสวิตช์ป๊อปขึ้นคร่อมคำตามจังหวะเดิมของมัน (Appear) · ไม่มีอินโทร = อยู่เต็มเลย
 */
const HL_LEAD = 0.2
const HL_DUR = 0.95
const HL_STAG = 0.1
const HL_RISE = 26
const HL_LAST = [-1, -1, -1, -1]
function entrance(a, t) {
  const it = t.intro > 0.5 ? introTime() : 1e4
  const at = t.enDelay + t.enDur + t.inPropAt + t.inPropGap - HL_LEAD
  for (let k = 0; k < a.parts.length; k += 1) {
    const { el: p, i } = a.parts[k]
    if (!p) continue
    /* เส้นเดียวกับบานของด่านโหลด (glide) — ความหน่วงเป็นภาษาเดียวกันทั้งอินโทร */
    const e = it < 0 ? 0 : glide((it - at - i * HL_STAG) / HL_DUR)
    if (Math.abs(e - HL_LAST[k]) < 1e-4) continue
    HL_LAST[k] = e
    p.style.opacity = e.toFixed(4)
    p.style.transform = e >= 1 ? '' : `translate3d(0, ${((1 - e) * HL_RISE).toFixed(2)}px, 0)`
  }
}

const SRC = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
]
const DST = [
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
]
const HM = new Float64Array(9)
const num = (n) => (Math.abs(n) < 1e-12 ? '0' : n.toPrecision(10))

export function HeadlineParallax() {
  useFrame((state) => {
    const a = heroAnchor
    const el = a.el
    if (!a.on || !el || a.vw <= 0) return
    const t = getTuner()
    entrance(a, t)
    const cam = state.camera
    const r = state.gl.domElement.getBoundingClientRect()
    plane(a, t, cam, r)
    cam.updateMatrixWorld()
    SRC[1][0] = a.vw
    SRC[2][0] = a.vw
    SRC[2][1] = a.vh
    SRC[3][1] = a.vh
    for (let i = 0; i < 4; i += 1) {
      toWorld(planeCam(SRC[i][0], SRC[i][1], HV))
      /* มุมไหนไปอยู่หลังกล้อง (ต้นอินโทรกล้องเข้าใกล้มาก) = ฉายไม่ได้ ค้างท่าเดิมไว้ (ตอนนั้นตัวหนังสือยังใส) */
      if (CV.copy(HV).applyMatrix4(cam.matrixWorldInverse).z > -0.05) return
      HV.project(cam)
      DST[i][0] = r.left + ((HV.x + 1) / 2) * r.width
      DST[i][1] = r.top + ((1 - HV.y) / 2) * r.height
    }
    const h = homography(SRC, DST, HM)
    if (!h) return
    el.style.transformOrigin = '0 0'
    el.style.transform = `matrix3d(${num(h[0])},${num(h[3])},0,${num(h[6])},${num(h[1])},${num(h[4])},0,${num(h[7])},0,0,1,0,${num(h[2])},${num(h[5])},0,1)`
  })
  return null
}

/**
 * วางสวิตช์บนระนาบหัวเรื่อง ที่จุด bcAX/bcAY ของกรอบคำ (Joe ม็อกอัป: สวิตช์คร่อมเหนือท้ายคำ)
 * ขนาด: กว้างบนจอ bcAW เท่าของความกว้างคำ · หันตาม "แนวสายตา" จากกล้องไปหาจุดนั้น ก่อนหมุนเพิ่มตาม rotation ของลูก
 * — ของริมจอถูกมองเฉียงกว่าของกลางจอ ~30° ถ้าคงมุมเทียบแกนกล้อง สวิตช์จะเห็นอีกด้าน (Joe "ทำไม toggle switch มันดูไม่เหมือนเดิม")
 * วางค้างในโลก ไม่เกาะกล้อง — กล้องไหวตามเมาส์ สวิตช์กับหัวเรื่องเลื่อนไปด้วยกันแบบของในฉาก
 */
export function AnchorPlace({ children }) {
  const g = useRef()
  useFrame((state) => {
    const o = g.current
    if (!o || !o.parent) return
    const a = heroAnchor
    if (!a.on || a.w <= 0) {
      o.visible = false
      return
    }
    o.visible = true
    const t = getTuner()
    const cam = state.camera
    const r = state.gl.domElement.getBoundingClientRect()
    plane(a, t, cam, r)
    planeCam(a.x + a.w * t.bcAX, a.y + a.h * t.bcAY, SV)
    const s = (t.bcAW * a.w * PL.per) / SWITCH_W
    QR.setFromUnitVectors(FWD, DIR.copy(SV).normalize()).premultiply(RQ)
    toWorld(SV)
    RM.compose(SV, QR, SC.setScalar(s))
    o.parent.updateWorldMatrix(true, false)
    PM.copy(o.parent.matrixWorld).invert().multiply(RM)
    PM.decompose(o.position, o.quaternion, o.scale)
  })
  return <group ref={g}>{children}</group>
}
