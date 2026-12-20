import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { clamp } from '@/joespresso/scene/utils'
import { KNOB_DESIGN, KNOB_DEV } from './Switch'
import { getTuner } from './tuner'
import { heroView } from './heroView'

/**
 * จิ๊กซอว์สองชิ้นลอยเกือบต่อกัน (Joe 2026-12-20 "เพิ่ม jigsaw แบบนี้หน่อย แต่เอาสีเรียบๆเข้ากับของเรา" + ภาพอ้างอิง)
 *
 * ทรงจากภาพอ้างอิง: ชิ้นหนา ขอบมนมาก ผิวด้าน · ชิ้นซ้ายมีปุ่มยื่นขวา (ร่องบน) ชิ้นขวามีร่องซ้าย (ปุ่มยื่นบน)
 * ปุ่มขวาของชิ้นซ้ายคือชิ้นที่จะเสียบร่องซ้ายของชิ้นขวา — เล่าว่าสองฝั่งประกอบกันพอดี
 * สีเรียบ ไม่ไล่สีแบบภาพอ้างอิง: ส้มฝั่ง design กับม่วงฝั่ง dev (สีปุ่มสวิตช์) = ออกแบบ + เขียนโค้ด ต่อกัน
 *
 * ทรง: เส้นรอบรูปสี่เหลี่ยมมุมมน ขอบแต่ละด้านเป็น เรียบ / ปุ่มยื่น / ร่อง (วงกลมตัดเส้นขอบ = คอคอดแบบจิ๊กซอว์)
 * อัดขึ้นรูปพร้อม bevel หนา (ExtrudeGeometry) แล้วจัดกลาง · เรขาคณิตล้วน ไม่มีไฟล์ต้องโหลด
 * ท่าว่าง: ลอยขึ้นลงเบา ๆ คนละจังหวะ
 * ชั้นหน้าสุด (Joe "เอา jigsaw เป็น foreground") — วางด้วย ForeJigsaw ข้างล่าง
 */

const SIDE = 1
const CORNER = 0.08
/** ปุ่ม: รัศมีวงกลม · ศูนย์ห่างเส้นขอบ (น้อยกว่ารัศมี = มีคอคอด) */
const KNOB_R = 0.21
const KNOB_D = 0.1
/* บางลง (Joe "jigsaw เอาบาง ๆ ลด extrusion") — เดิมหนา 0.3 + ขอบมน 0.09 สองข้าง ≈ ครึ่งของด้านชิ้น */
const DEPTH = 0.06
const BEVEL = { bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 5, curveSegments: 28 }

/**
 * เส้นรอบรูปของชิ้น · edges = [ล่าง, ขวา, บน, ซ้าย] แต่ละด้าน 0 เรียบ · 1 ปุ่มยื่น · −1 ร่อง
 * เดินทวนเข็มจากมุมซ้ายล่าง — ด้านขวามือของทางเดินคือด้านนอก
 */
function pieceShape(edges) {
  const h = SIDE / 2
  const c = CORNER
  const s = new THREE.Shape()
  /* มุมสี่มุม ตามลำดับการเดิน (ซ้ายล่าง → ขวาล่าง → ขวาบน → ซ้ายบน) */
  const P = [
    [-h, -h],
    [h, -h],
    [h, h],
    [-h, h],
  ]
  s.moveTo(-h + c, -h)
  for (let i = 0; i < 4; i += 1) {
    const [ax, ay] = P[i]
    const [bx, by] = P[(i + 1) % 4]
    const ex = Math.sign(bx - ax)
    const ey = Math.sign(by - ay)
    /* ด้านนอก = ขวามือของทิศเดิน */
    const nx = ey
    const ny = -ex
    const kind = edges[i]
    if (kind !== 0) {
      const mx = (ax + bx) / 2
      const my = (ay + by) / 2
      const half = Math.sqrt(KNOB_R * KNOB_R - KNOB_D * KNOB_D)
      const cx = mx + nx * KNOB_D * kind
      const cy = my + ny * KNOB_D * kind
      /* จุดที่วงกลมตัดเส้นขอบ (คอคอด) ก่อนและหลังจุดกลางด้าน */
      const p1x = mx - ex * half
      const p1y = my - ey * half
      s.lineTo(p1x, p1y)
      const s0 = Math.atan2(p1y - cy, p1x - cx)
      const s1 = Math.atan2(my + ey * half - cy, mx + ex * half - cx)
      /* ปุ่มยื่นอ้อมด้านนอก (ทวนเข็ม) · ร่องอ้อมเข้าใน (ตามเข็ม) */
      s.absarc(cx, cy, KNOB_R, s0, s1, kind < 0)
    }
    /* เข้ามุมถัดไปแบบมน */
    s.lineTo(bx - ex * c, by - ey * c)
    const [nx2, ny2] = P[(i + 2) % 4]
    const fx = Math.sign(nx2 - bx)
    const fy = Math.sign(ny2 - by)
    s.quadraticCurveTo(bx, by, bx + fx * c, by + fy * c)
  }
  return s
}

function pieceGeometry(edges) {
  const g = new THREE.ExtrudeGeometry(pieceShape(edges), { depth: DEPTH, ...BEVEL })
  g.center()
  g.computeVertexNormals()
  return g
}

/** ชิ้นซ้าย: ปุ่มขวา ร่องบน · ชิ้นขวา: ร่องซ้าย ปุ่มบน */
const PIECES = [
  { edges: [0, 1, -1, 0], color: KNOB_DESIGN[0], pos: [-0.78, -0.12, 0.1], rot: [0.32, 0.55, 0.42], bob: 0 },
  { edges: [0, 0, 1, -1], color: KNOB_DEV[0], pos: [0.74, 0.08, -0.1], rot: [0.12, -0.38, -0.06], bob: 1.7 },
]

export function Jigsaw(props) {
  const res = useMemo(
    () =>
      PIECES.map((p) => ({
        geo: pieceGeometry(p.edges),
        mat: new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.62, metalness: 0 }),
      })),
    [],
  )
  useEffect(
    () => () => {
      for (const r of res) {
        r.geo.dispose()
        r.mat.dispose()
      }
    },
    [res],
  )
  const refs = useRef([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < PIECES.length; i += 1) {
      const o = refs.current[i]
      if (!o) continue
      const p = PIECES[i]
      o.position.y = p.pos[1] + Math.sin(t * 0.9 + p.bob) * 0.04
      o.rotation.z = p.rot[2] + Math.sin(t * 0.7 + p.bob) * 0.03
    }
  })
  return (
    <group {...props}>
      {PIECES.map((p, i) => (
        <mesh
          key={i}
          ref={(o) => {
            refs.current[i] = o
          }}
          geometry={res[i].geo}
          material={res[i].mat}
          position={p.pos}
          rotation={p.rot}
        />
      ))}
    </group>
  )
}

const RAD = Math.PI / 180
const RQ = new THREE.Quaternion()
const RE = new THREE.Euler()
const RP = new THREE.Vector3()
const SV = new THREE.Vector3()
const SC = new THREE.Vector3()
const V0 = new THREE.Vector3()
const V1 = new THREE.Vector3()
const RM = new THREE.Matrix4()
const PM = new THREE.Matrix4()

/**
 * วางจิ๊กซอว์เป็นชั้นหน้าสุด (Joe 2026-12-20 "เอา jigsaw เป็น foreground")
 *
 * ตั้งด้วยพิกัดจอ: กลางชุดอยู่ที่ jgSX/jgSY (สัดส่วนผ้าใบจากซ้ายบน) ห่างกล้อง jgD หน่วย (ของอื่นในฉากห่าง ~16)
 * ชิ้นสูง jgH ของความสูงจอ — ใกล้กล้องมาก จึงใหญ่ ล้นขอบล่าง และเลื่อนแรงกว่าทุกชั้นเวลากล้องไหวตามเมาส์
 *
 * คิดจาก "ท่าพักของกล้อง" (สูตรเดียวกับ CameraRig ไม่รวมเมาส์/อินโทร) แล้ววางค้างในโลก ไม่ได้เกาะกล้อง
 * — กล้องขยับเมื่อไร ชิ้นที่ใกล้ที่สุดก็เลื่อนมากที่สุด เป็น parallax จริง · หันหน้าเข้ากล้อง แล้วหมุนเพิ่มตาม jgRot*
 */
export function ForeJigsaw({ children }) {
  const g = useRef()
  useFrame((state) => {
    const o = g.current
    if (!o || !o.parent) return
    const t = getTuner()
    const cam = state.camera
    const W = Math.max(1, state.size.width)
    const H = Math.max(1, state.size.height)
    const view = heroView.on ? heroView : null
    const fit = clamp(1.62 / (view ? view.fw / view.fh : W / H), 1, t.fitMax)
    RP.set(t.camX - (fit - 1) * 2.1, t.camY, t.camZ * fit)
    RE.set(-t.pitch * RAD, 0, 0, 'YXZ')
    RQ.setFromEuler(RE)
    const inv = cam.projectionMatrixInverse
    const d = t.jgD
    SV.set(t.jgSX * 2 - 1, 1 - t.jgSY * 2, 0.5).applyMatrix4(inv)
    SV.multiplyScalar(-d / SV.z)
    V0.set(0, 0, 0.5).applyMatrix4(inv)
    V0.multiplyScalar(-1 / V0.z)
    V1.set(0, 2 / H, 0.5).applyMatrix4(inv)
    V1.multiplyScalar(-1 / V1.z)
    const s = t.jgH * H * Math.abs(V1.y - V0.y) * d
    SV.applyQuaternion(RQ).add(RP)
    RM.compose(SV, RQ, SC.setScalar(s))
    o.parent.updateWorldMatrix(true, false)
    PM.copy(o.parent.matrixWorld).invert().multiply(RM)
    PM.decompose(o.position, o.quaternion, o.scale)
  })
  return <group ref={g}>{children}</group>
}
