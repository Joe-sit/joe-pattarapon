import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MeshTransmissionMaterial, useFBO } from '@react-three/drei'

/**
 * แผ่นแคปซูล — หน้าตรงเป็นสเตเดียมมุมมนสุด และสันตามความหนาก็มนสุดเช่นกัน
 *
 * RoundedBoxGeometry ใช้รัศมีเดียวทุกทาง พอรางบางกว่าสูง รัศมีจะถูกจำกัดด้วยความหนา
 * ปลายรางเลยไม่เป็นครึ่งวงกลมอีกต่อไป — กลายเป็นกล่องมุมมนธรรมดา
 * วิธีนี้แยกสองเรื่อง: รูปร่างหน้าตัดคุมด้วย shape (มนสุด = ครึ่งความสูง)
 * ส่วนความมนตามความหนาคุมด้วย bevel ของ extrude — ได้ทั้งสองอย่างพร้อมกัน
 * ย่อ shape ลงเท่ากับ bevel ก่อน ขนาดรวมหลังปูดออกจึงเท่าที่สั่งพอดี
 */
function capsuleSlab(w, h, depth) {
  const b = Math.min(depth, h) * 0.499
  const iw = w - b * 2
  const ih = h - b * 2
  const r = ih / 2
  const sh = new THREE.Shape()
  const x = -iw / 2
  const y = -ih / 2
  sh.moveTo(x + r, y)
  sh.lineTo(x + iw - r, y)
  sh.absarc(x + iw - r, y + r, r, -Math.PI / 2, Math.PI / 2, false)
  sh.lineTo(x + r, y + ih)
  sh.absarc(x + r, y + r, r, Math.PI / 2, -Math.PI / 2, false)
  const g = new THREE.ExtrudeGeometry(sh, {
    depth: Math.max(1e-4, depth - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 5,
    curveSegments: 24,
  })
  g.translate(0, 0, -depth / 2)
  return g
}
import { useDisposable, LOW_END } from '@/joespresso/scene/utils'

/**
 * อบสีไล่ระดับลงไปในเรขาคณิตเป็นสีต่อจุดยอด
 *
 * ทำครั้งเดียวตอนสร้างทรง ไม่ต้องมี texture ให้โหลดหรือ uv ให้กังวล และใช้ได้กับทุกทรง
 * ทิศไล่คิดจากกล่องขอบเขตของทรงเอง สัดส่วนจึงถูกเสมอไม่ว่าจะย่อขยายแค่ไหน
 */
function bakeGradient(geo, from, to, dir = [1, -1, 0]) {
  geo.computeBoundingBox()
  const bb = geo.boundingBox
  const min = new THREE.Vector3(bb.min.x, bb.min.y, bb.min.z)
  const size = new THREE.Vector3().subVectors(bb.max, bb.min)
  const d = new THREE.Vector3(...dir).normalize()
  const pos = geo.attributes.position
  const a = new THREE.Color(from)
  const b = new THREE.Color(to)
  const c = new THREE.Color()
  const p = new THREE.Vector3()
  const arr = new Float32Array(pos.count * 3)
  // ช่วงของค่าที่ฉายลงบนทิศไล่ — ใช้ normalize ให้ t อยู่ใน 0..1 พอดีทั้งชิ้น
  const lo = -Math.abs(size.x * d.x) / 2 - Math.abs(size.y * d.y) / 2 - Math.abs(size.z * d.z) / 2
  const span = Math.max(1e-6, -lo * 2)
  for (let i = 0; i < pos.count; i += 1) {
    p.fromBufferAttribute(pos, i).sub(min).addScaledVector(size, -0.5)
    const t = Math.min(1, Math.max(0, (p.dot(d) - lo) / span))
    c.copy(a).lerp(b, t)
    arr[i * 3] = c.r
    arr[i * 3 + 1] = c.g
    arr[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  return geo
}

/**
 * สวิตช์เปิด/ปิด — แบบ UI toggle switch ที่ปั้นเป็นของสามมิติ
 *
 * ราง (track) เป็นแคปซูลแบนหันหน้าเข้าหาคนดู มุมมนเป็นครึ่งวงกลมพอดี (รัศมี = ครึ่ง
 * ความสูง) — นั่นคือสิ่งที่ทำให้อ่านออกว่าเป็นสวิตช์ ไม่ใช่กล่องมุมมน ปุ่ม (knob)
 * เป็นวงกลมทึบเลื่อน **ซ้าย-ขวา** ในราง ไม่ใช่โผล่ออกทางปลายแกนเข้าหาคนดู
 *
 * ทั้งรางและปุ่มมีความหนา ไม่ใช่แผ่นแบน — พอฉากหมุน/แสงเฉียงจะเห็นสันข้างทั้งคู่
 * และเห็นว่าปุ่มนูนพ้นหน้าราง เหมือนสวิตช์จริงที่ปุ่มจับได้
 *
 * ปั้นในกล่องหน่วยเดียว: หน้ารางหันไปทาง +z จุดกำเนิดกลางราง
 */

/**
 * ไล่สีของราง/ปุ่ม — คู่ละสองสี ไล่ตามแนวทแยงจากมุมบนซ้ายไปล่างขวา
 *
 * เก็บเป็นสีจริงสองตัว ไม่ใช่รูปไล่สี: อบเข้าไปเป็นสีต่อจุดยอด (vertex color) ได้เลย
 * ไม่ต้องพึ่ง uv ของ ExtrudeGeometry ซึ่งไม่ได้ไล่ตามที่ตาเห็นว่าเป็น "ยาวไปตามราง"
 */
/**
 * ตามภาพ ref: รางเป็นแก้วใสแทบไม่มีสี อมฟ้าม่วงจาง ๆ ตรงมุมล่างขวา (ที่หนาที่สุด)
 * ไม่ใช่แก้วสีเขียวอมเหลืองแบบก่อน — สีของฉากหลังต้องลอดผ่านมาเป็นตัวให้สีแทน
 */
const TRACK = ['#ffffff', '#dfe3ff']
/** ปุ่ม: แผ่นม่วงแบนด้าน หน้าสว่าง ผนังข้างเข้มลง — ไล่ตามความลึก ไม่ใช่ตามแนวทแยง */
const KNOB = ['#9b6cff', '#6b3fe6']
/**
 * ปุ่มสีส้มของฝั่ง Design (Joe 2026-12-19 "สีส้มนะ" — คู่กับไอคอนปากกา)
 * ส้มเดียวกับชิป Designer ในฟอง (ROLE_COLORS ใน sections/hero/BubbleTraveler: #ff6a1a)
 * ผนังข้าง = ส้มนั้นคูณเทาของการอบ (#b4b0c6) แบบที่ชิปทำ → สีออกมาเท่ากันทั้งสองที่
 */
export const KNOB_DESIGN = ['#ff6a1a', '#b44914']
/** ปุ่มฝั่ง dev (</> ม่วง) — ใช้เป็นหน้ารองของสวิตช์ที่สลับ dev ↔ design (ดู Switch alt) */
export const KNOB_DEV = KNOB
const ICON = '#ffffff'
/**
 * ซ่อนเส้นขอบเฉพาะตอนถูกวาดลงบัฟเฟอร์ของกระจก (transmission) ไม่ใช่ทุกบัฟเฟอร์
 *
 * สองข้อที่เคยพลาด:
 *   1. เช็คแค่ "ไม่ใช่จอ" — post pass ของกล้อง (CameraFX) ก็เป็นบัฟเฟอร์ เส้นขอบเลยหาย
 *      ทุกครั้งที่เปิดเอฟเฟกต์กล้อง/rim → บัฟเฟอร์หลักติดป้าย userData.mainPass ให้เว้นไว้
 *   2. แตะ material ที่ส่งมาโดยไม่ดูว่าเป็นของใคร — โหมด clay สลับทุกชิ้นให้ใช้วัสดุก้อนเดียว
 *      ปิด colorWrite ทีเดียวเลยดับทั้งฉาก → แตะเฉพาะวัสดุที่ติดป้าย OUTLINE_TAG ของตัวเอง
 */
export const OUTLINE_TAG = { switchOutline: true }
export function hideInBuffers(renderer, material) {
  if (!material.userData?.switchOutline) return
  const rt = renderer.getRenderTarget()
  material.colorWrite = rt === null || rt.userData?.mainPass === true
}

const OUTLINE = '#2b6b45'

/** วัสดุที่ทิ้งทุกพิกเซล — ใส่แทนรางตอนถ่ายฉากหลัง ตัวรางจึงไม่ติดไปในภาพของตัวเอง (ท่าเดียวกับ drei) */
const DISCARD = new THREE.ShaderMaterial({
  vertexShader: 'void main() { gl_Position = vec4(0.0); }',
  fragmentShader: 'void main() { discard; }',
})
const _frustum = new THREE.Frustum()
const _pv = new THREE.Matrix4()
const _sphere = new THREE.Sphere()

/**
 * บัฟเฟอร์ฉากหลังของรางกระจก — ถ่ายเอง แทนให้ drei ถ่ายทุกเฟรม
 *
 * MeshTransmissionMaterial ของ drei เรนเดอร์ทั้งฉากซ้ำลงบัฟเฟอร์ของตัวเองทุกเฟรม ไม่ว่าราง
 * จะอยู่ในจอหรือไม่ วัดที่ /2026-final (1920×1080): ~200 draw call ต่อเฟรม เท่ากับฉากหลักทั้งฉาก
 * ส่ง `buffer` ของเราเองเข้าไปแล้ว drei จะข้ามการถ่ายของมัน (มันถ่ายเฉพาะตอน buffer เป็นของมันเอง)
 *
 * ถ่ายเมื่อ:
 *   - รางอยู่ในกรอบกล้อง — นอกกรอบไม่มีใครเห็นภาพหักเห
 *   - เว้นเฟรม (ทุก 2 เฟรม) — ภาพหลังกระจกช้ากว่าจริงหนึ่งเฟรม ตามองไม่ออก ประหยัดครึ่งหนึ่ง
 *   - เฟรมแรกที่กลับเข้ากรอบ ถ่ายทันที ไม่รอรอบ — ไม่งั้นเห็นภาพค้างจากตอนที่ออกไป
 * glass = 0 ไม่ถ่ายเลย: transmission เป็นศูนย์ ภาพในบัฟเฟอร์ไม่ถูกใช้
 */
function useGlassBuffer(meshRef, resolution, enabled) {
  const fbo = useFBO(resolution)
  const tick = useRef(0)
  const stale = useRef(true)
  useFrame((state) => {
    const mesh = meshRef.current
    if (!enabled || !mesh || !mesh.geometry) return
    const { gl, scene, camera } = state
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
    _sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(mesh.matrixWorld)
    _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    _frustum.setFromProjectionMatrix(_pv)
    if (!_frustum.intersectsSphere(_sphere)) {
      stale.current = true
      return
    }
    tick.current += 1
    if (!stale.current && tick.current % 2 !== 0) return
    stale.current = false

    const material = mesh.material
    const prevTarget = gl.getRenderTarget()
    const prevTone = gl.toneMapping
    // ปิด tone map ตอนถ่าย ไม่งั้นภาพหลังกระจกถูก tone map ซ้ำสองรอบ (ท่าเดียวกับ drei)
    gl.toneMapping = THREE.NoToneMapping
    mesh.material = DISCARD
    gl.setRenderTarget(fbo)
    gl.render(scene, camera)
    mesh.material = material
    gl.setRenderTarget(prevTarget)
    gl.toneMapping = prevTone
  })
  return fbo.texture
}

/**
 * ปุ่มของสวิตช์ (แผ่นกลมม่วงหนา + ไอคอน `</>`) — แยกออกมาให้ที่อื่นใช้ปุ่มเดียวกันได้
 * (ฟองคำพูดตอนเป็นสวิตช์ Design ⇄ Developer — sections/hero/BubbleTraveler)
 *
 * kr = รัศมี · kd = ความหนา · icon = ขนาดไอคอนเทียบเส้นผ่านศูนย์กลาง (0 = ไม่มี)
 * iconRef = กลุ่มไอคอน `</>` (คนใช้หมุน/ย่อเองได้) · children = ของอื่นบนหน้าปุ่ม (พิกัดหน้าปุ่ม)
 * colors = [หน้า, หลัง] ที่อบลงจุด (ไล่ตามความหนา) · matRef = วัสดุของปุ่ม (อบเป็นเทาแล้วย้อมสีทับ = เปลี่ยนสีปุ่มได้ทั้งก้อน)
 */
/**
 * ไอคอนปากกา (design) — PenNib ของ Figma (Joe-Space 1700:3963 · Phosphor PenNib regular 24×24 เส้น 1.5)
 * ถอดเป็นเส้นกลางของ stroke ชุดเดียวกับ ICON_PEN ใน sections/hero/BubbleTraveler (ไอคอน Designer ในฟอง)
 * [x1, y1, x2, y2] หน่วย SVG 24×24 แกน y ลง · ตัวปากกา 5 เส้น · ร่องจากปลายถึงวง · ฝาบนขวา 3 เส้น
 */
export const PEN_SEGS = [
  [3.95, 20.05, 6.0, 6.75],
  [6.0, 6.75, 12.2, 4.6],
  [12.2, 4.6, 19.3, 11.7],
  [19.3, 11.7, 17.3, 17.75],
  [17.3, 17.75, 3.95, 20.05],
  [3.95, 20.05, 9.9, 14.1],
  [12.2, 4.6, 15.31, 1.5],
  [15.31, 1.5, 22.5, 8.69],
  [22.5, 8.69, 19.3, 11.7],
]
/** วงกลางของปากกา: กึ่งกลาง (หน่วย 24) · รัศมีถึงกลางเส้น (ใน 1.125 / นอก 2.625 ตาม Figma) */
export const PEN_RING = { x: 11.625, y: 12.375, r: 1.875 }
/** ไอคอน </> จากดีไซน์ซิสเทม (Figma 12761:158848) — ดูคำอธิบายใน SwitchKnob */
export const CODE_SEGS = [
  [6.72, 9.114, 3.257, 12], // < ท่อนบน
  [3.257, 12, 6.72, 14.886], // < ท่อนล่าง
  [17.28, 9.114, 20.743, 12], // > ท่อนบน
  [20.743, 12, 17.28, 14.886], // > ท่อนล่าง
  [16.058, 4.134, 7.943, 19.866], // ขีดทแยง
]

export function SwitchKnob({ ref, kr, kd, icon = 0.95, iconRef, colors = KNOB, matRef, glyph = 'code', children, ...props }) {
  const knob = useMemo(() => {
    const g = new THREE.CylinderGeometry(kr, kr, kd, 32)
    g.rotateX(Math.PI / 2)
    // ไล่จากหน้าปุ่ม (+z) ไปด้านหลัง สันข้างจึงเข้มกว่าหน้าเสมอ ไม่ว่ากล้องอยู่มุมไหน
    return bakeGradient(g, colors[0], colors[1], [0, 0, -1])
  }, [kr, kd, colors])

  /**
   * ไอคอน `</>` จากดีไซน์ซิสเทม (Figma 12761:158848)
   *
   * ถอดเป็นเส้นตรงห้าเส้นจากพิกัดจริงในไฟล์ SVG ขนาด 24x24 ไม่ได้กะเอาจากภาพ —
   * ปลายเส้นใน SVG เป็นหัวมน จึงปั้นด้วยแคปซูล ปลายมนของมันคือ round cap พอดี
   * เก็บพิกัดไว้ในหน่วย SVG ตรง ๆ แล้วค่อยแปลงตอนใช้ ถ้าวันหนึ่งไอคอนเปลี่ยน
   * ก็เทียบกับไฟล์ต้นทางได้ทันทีโดยไม่ต้องถอดเลขกลับ
   */
  const iconSize = kr * 2 * icon
  const bars = useMemo(() => {
    // icon 0 = ไม่มีไอคอน (ภาพ ref ปุ่มเป็นแผ่นม่วงเรียบ ๆ)
    if (icon <= 0) return []
    /** [x1, y1, x2, y2] ในระบบพิกัดของ SVG: จุดกำเนิดมุมบนซ้าย แกน y ชี้ลง · 'pen' = ปากกา (Joe 2026-12-19 "เปลี่ยนเป็น design icon") */
    const SEGS = glyph === 'pen' ? PEN_SEGS : CODE_SEGS
    const k = iconSize / 24
    const t = 0.75 * k
    return SEGS.map(([x1, y1, x2, y2]) => {
      const dx = (x2 - x1) * k
      // แกน y ของ SVG ชี้ลง ของฉากชี้ขึ้น — กลับทิศตอนแปลง ไม่ใช่ตอนกรอกพิกัด
      const dy = -(y2 - y1) * k
      const seg = Math.hypot(dx, dy)
      return {
        geo: new THREE.CapsuleGeometry(t, Math.max(0.0001, seg - t * 2), 4, 12),
        // แกนยาวของแคปซูลอยู่ตามแกน y หมุนรอบ z ให้ไปทับทิศของเส้น
        rot: Math.atan2(-dx, dy),
        pos: [((x1 + x2) / 2 - 12) * k, (12 - (y1 + y2) / 2) * k],
      }
    })
  }, [iconSize, icon, glyph])
  /** วงกลางของปากกา — ทอรัสหนาเท่าเส้นอื่น (ครึ่งความหนา stroke 0.75 หน่วย) */
  const ring = useMemo(() => {
    if (icon <= 0 || glyph !== 'pen') return null
    const k = iconSize / 24
    return {
      geo: new THREE.TorusGeometry(PEN_RING.r * k, 0.75 * k, 8, 32),
      pos: [(PEN_RING.x - 12) * k, (12 - PEN_RING.y) * k],
    }
  }, [iconSize, icon, glyph])

  useDisposable([knob, ...bars.map((b) => b.geo), ...(ring ? [ring.geo] : [])])
  return (
    <group ref={ref} {...props}>
      <mesh geometry={knob}>
        <meshBasicMaterial ref={matRef} vertexColors toneMapped={false} />
      </mesh>
      {/* ไอคอนบนหน้าปุ่ม — ยกพ้นหน้าปุ่มเล็กน้อยไม่ให้ z-fighting */}
      <group position={[0, 0, kd / 2 + kr * 0.02]}>
        <group ref={iconRef}>
          {bars.map((b, i) => (
            <mesh key={i} geometry={b.geo} position={[b.pos[0], b.pos[1], 0]} rotation={[0, 0, b.rot]}>
              <meshBasicMaterial color={ICON} toneMapped={false} />
            </mesh>
          ))}
          {ring && (
            <mesh geometry={ring.geo} position={[ring.pos[0], ring.pos[1], 0]}>
              <meshBasicMaterial color={ICON} toneMapped={false} />
            </mesh>
          )}
        </group>
        {children}
      </group>
    </group>
  )
}

export function Switch({
  /** ความยาวรางเทียบความสูง — 2 คือสัดส่วนของ toggle มาตรฐาน */
  len = 2,
  /** ครึ่งความสูงราง = รัศมีปลายมน */
  radius = 0.5,
  /** ตำแหน่งปุ่ม 0 = ปิด (ซ้าย) 1 = เปิด (ขวา) */
  pos = 1,
  /** ตำแหน่งปุ่มแบบอ่านทุกเฟรม (clock) => 0..1 — ทับ pos เมื่อมี (ใช้ทำท่าสับสวิตช์ในอินโทร) */
  posAt = null,
  /** ความทึบของราง 1 = ทึบ */
  opacity = 0.8,
  /** ขนาดไอคอนเทียบรัศมีปุ่ม */
  icon = 0.95,
  /** ความหนาเส้นขอบรอบนอก (หน่วยเดียวกับรัศมี) — 0 = ไม่มีขอบ */
  outline = 0,
  /** ความเข้มของเส้นขอบ */
  outlineAlpha = 0.9,
  /** วาดสันของ extrusion (วงหน้า/วงหลัง) ด้วยหรือไม่ */
  showEdges = true,
  /** เกณฑ์มุมที่นับว่าเป็น "สัน" (องศา) — ต่ำลงได้เส้นเยอะขึ้นรวมผิวโค้ง */
  edgeAngle = 25,
  /** ความเป็นกระจกของราง 0 = ทึบแบน 1 = ใสหักเหเต็มที่ */
  glass = 1,
  /** ความฝ้าของกระจก — ยิ่งมากของหลังยิ่งเบลอ (กระจกฝ้า) */
  blur = 0.45,
  /** ความหนาของก้อน (extrusion) เทียบรัศมี — ปุ่มหนาตามสัดส่วนไปด้วย */
  thickness = 1.3,
  /** ขนาดปุ่มเทียบครึ่งความสูงราง — 1 = ชนขอบบน-ล่างพอดี */
  knobSize = 1,
  /** แรงสะท้อนแผงไฟบนผิวแก้ว, ดัชนีหักเห, การแยกสี */
  env = 1,
  ior = 1.4,
  chroma = 0.03,
  /** ความหนาปุ่มเทียบความหนาราง */
  knobThick = 0.66,
  /** หน้าปุ่มล้ำพ้นผิวหน้าราง เทียบความหนาราง */
  knobProud = 0.01,
  /** กดแล้วทำอะไร — มีแล้วสวิตช์กดได้ (ชี้แล้วเป็นมือ) · ไม่มี = ของประดับ */
  onPress = null,
  /** ไอคอนบนปุ่ม: 'code' = </> · 'pen' = ปากกา (design) — ดู SwitchKnob */
  glyph = 'code',
  /** สีปุ่ม [หน้า, ผนังข้าง] — ค่าคงที่ระดับโมดูลเท่านั้น (ปุ่มอบสีใหม่เมื่อ reference เปลี่ยน) */
  knobColors = KNOB,
  /**
   * หน้ารองของปุ่มเมื่อปุ่มอยู่ฝั่งซ้าย { glyph, colors } (ค่าคงที่ระดับโมดูล) — มีแล้วปุ่มพลิกหน้าตอนผ่านกลางราง
   * (Joe 2026-12-20 "idle motion เอาให้มันเล่นสลับ dev -> design วนไป") · ต้องใช้คู่กับ posAt
   */
  alt = null,
  ...props
}) {
  const h = radius * 2
  const w = len * h
  /** รางหนาเกือบเท่าความสูง — สันข้างที่หนาคือสิ่งที่ทำให้เห็นว่ามันเป็นก้อนมีปริมาตร */
  const depth = radius * thickness

  /**
   * ราง — มนสุดทุกทาง ไม่ใช่แค่มุมในระนาบหน้า
   *
   * ของเดิม extrude แผ่นมุมมนออกไปตรง ๆ สันตามความหนาจึงเป็นเหลี่ยมคม พอวางปุ่มกลม
   * ไว้ข้างในแล้วรูปทรงไม่รับกัน — ปุ่มโค้งทุกด้าน รางโค้งด้านเดียว
   * มนสุดทั้งสองแกน: ปลายรางเป็นครึ่งวงกลมเต็ม และสันตามความหนาก็โค้งจนไม่มีเหลี่ยม
   * รูปทรงจึงรับกับปุ่มกลมที่อยู่ข้างใน
   */
  const track = useMemo(
    () =>
      bakeGradient(
        capsuleSlab(w, h, depth),
        TRACK[0],
        TRACK[1],
      ),
    [w, h, depth],
  )

  /**
   * ปุ่มโตเท่าความสูงราง — ขอบวงกลมชนขอบบน-ล่างของรางพอดี
   *
   * เล็กกว่านั้นจะเห็นแถบรางเป็นกรอบล้อมวงกลม ซึ่งไม่ตรงกับภาพอ้างอิง
   * วงกลมที่เต็มความสูงคือสิ่งที่ทำให้ปลายรางกับปุ่มเป็นวงเดียวกันเมื่อเลื่อนสุด
   */
  const kr = radius * knobSize
  /**
   * ปุ่มเป็นแผ่นกลมหนา **อยู่ในเนื้อราง** ไม่ใช่นูนพ้นหน้าออกมา
   *
   * ในภาพอ้างอิงเห็นสันข้างของปุ่มเป็นเสี้ยวเข้ม แปลว่าปุ่มมีความหนาและจมอยู่ในบล็อกใส
   * แต่ "หน้า" ของปุ่มต้องเสมอผิวหน้าราง ไม่ใช่จมลึกเข้าไป — มีกระจกฝ้าคั่นหน้าปุ่ม
   * เมื่อไรสีเขียวจะซีดจนไอคอนแทบหาย จึงยกหน้าปุ่มล้ำผิวรางนิดเดียว (0.01 ของความหนา)
   * พอให้ผิวรางสอบ depth ไม่ผ่านแล้วไม่ถูกวาดทับ แต่ตายังอ่านว่าเสมอกัน
   * และไม่มีวงแหวนขอบ — ในภาพอ้างอิงวงกลมเป็นแผ่นเรียบ ไม่มีกรอบ
   */
  const kd = depth * knobThick
  useDisposable([track])

  /**
   * สุดทางแล้วปุ่มยื่นพ้นปลายรางออกมาเล็กน้อย ตามภาพอ้างอิง
   *
   * หยุดที่ศูนย์กลางปลายมนพอดี ปุ่มจะจมอยู่ในรางสนิทจนอ่านเป็นวงกลมที่วาดอยู่บนราง
   * เลยออกมานิดหนึ่งแล้วเห็นว่าเป็นชิ้นแยกที่เลื่อนได้จริง
   */
  const travel = w / 2 - radius + radius * 0.3
  const knobX = (Math.min(1, Math.max(0, pos)) * 2 - 1) * travel
  const knobRef = useRef()
  const altRef = useRef()
  const trackRef = useRef()
  /** ดูที่มาของตัวเลขในคอมเมนต์ของ resolution ด้านล่าง (512 หยัก, 2048 แพงเกิน) */
  const glassBuffer = useGlassBuffer(trackRef, LOW_END ? 384 : 1024, glass > 0)
  useFrame(({ clock }) => {
    if (!posAt || !knobRef.current) return
    const v = Math.min(1.2, Math.max(-0.2, posAt(clock)))
    knobRef.current.position.x = (v * 2 - 1) * travel
    if (altRef.current) {
      /* พลิกหน้าแบบเหรียญ: บีบแกน x ลงจนบางที่กลางราง แล้วอีกหน้าคลี่ออก — ขวา = หน้าหลัก ซ้าย = หน้ารอง */
      altRef.current.position.x = knobRef.current.position.x
      const right = v >= 0.5
      const k = Math.max(0.02, Math.sqrt(Math.min(1, Math.abs(v - 0.5) * 2)))
      knobRef.current.visible = right
      altRef.current.visible = !right
      knobRef.current.scale.x = right ? k : 1
      altRef.current.scale.x = right ? 1 : k
    }
  })

  /**
   * เส้นขอบแบบ inverted hull — ก็อปทรงเดิม ขยายออกนิดหนึ่ง แล้ววาดเฉพาะหลังชิ้น
   *
   * วิธีนี้ได้เส้นที่ล้อมรอบเงา silhouette จริงของวัตถุทุกมุมกล้อง ต่างจากการวาดเส้นทับขอบ
   * ซึ่งต้องรู้ว่าขอบอยู่ตรงไหนก่อน ขยายเป็น "ระยะคงที่" ไม่ใช่สเกลเท่ากันทุกแกน —
   * ไม่งั้นด้านที่บางจะได้เส้นบางกว่าด้านที่หนามาก
   */
  // ปุ่มไม่ใส่ขอบ — เปลือกที่ครอบอยู่โผล่พ้นขอบวงกลมออกมาเป็นวงแหวนซ้อนอีกชั้น
  const hull = (dims) =>
    outline > 0 ? dims.map((v) => 1 + (outline * 2) / v) : null
  /**
   * เส้นขอบของรางกระจก — วาด "หลัง" กระจก และให้กระจกเขียน depth
   *
   * ถ้าวาดเปลือกก่อน มันจะกลายเป็นฉากหลังที่ transmission มองทะลุไปเห็น เนื้อรางเลยทึบ
   * เป็นสีเส้นขอบทั้งก้อน วาดทีหลัง (renderOrder) แล้วผิวหน้ากระจกที่เขียน depth ไว้จะบัง
   * เปลือกไว้หมดทุกที่ที่อยู่ในเงาของราง — เหลือโผล่แค่ขอบนอก ซึ่งคือเส้นที่ต้องการพอดี
   */
  const trackHull = hull([w, h, depth])
  /**
   * เส้นขอบของ "ทุกสัน" ไม่ใช่แค่เงา silhouette
   *
   * เปลือก inverted hull ให้เส้นรอบนอกอย่างเดียว แต่ของจริงเป็นก้อนหนา สันหน้ากับสันหลัง
   * ของการ extrude ต้องเห็นทั้งคู่ (มองผ่านกระจกเห็นขอบด้านไกลด้วย) EdgesGeometry
   * ดึงเฉพาะสันที่หักมุมเกินเกณฑ์ จึงได้วงหน้า-วงหลังโดยไม่ได้เส้นตารางของผิวโค้ง
   */
  const edges = useMemo(() => new THREE.EdgesGeometry(track, edgeAngle), [track, edgeAngle])

  /** กดได้: ทั้งรางและปุ่มรับคลิก · ชี้แล้วเคอร์เซอร์เป็นมือ (ของที่กดได้ทุกชิ้นต้องเป็น pointer) */
  const press = onPress
    ? {
        onClick: (e) => {
          e.stopPropagation()
          onPress()
        },
        onPointerOver: (e) => {
          e.stopPropagation()
          document.body.style.cursor = 'pointer'
        },
        onPointerOut: () => {
          document.body.style.cursor = ''
        },
      }
    : {}

  return (
    <group {...props} {...press}>
      <mesh ref={trackRef} geometry={track}>
        {/**
         * รางเป็นกระจกจริง — transmission ไม่ใช่แค่ opacity
         *
         * opacity อย่างเดียวได้แค่ "จาง" ของหลังไม่บิดและขอบไม่มีน้ำหนัก อ่านเป็นสติกเกอร์โปร่ง
         * transmission ทำให้แสงลอดผ่านแล้วหักเห ของที่อยู่หลังรางจึงเบี้ยวตามความหนา
         *
         * ใช้ MeshTransmissionMaterial ของ drei ไม่ใช่ meshPhysicalMaterial เพราะต้องการ
         * "เบลอของหลัง" แบบกระจก ไม่ใช่กระจกฝ้า: ของ three คุมความเบลอด้วย roughness
         * ซึ่งทำให้ผิวด้านไปด้วย เงาสะท้อนหายหมด ตัวนี้แยกสองเรื่องออกจากกัน —
         * roughness 0 ผิวยังเงาเหมือนแก้วขัดมัน ส่วน anisotropicBlur เบลอเฉพาะภาพที่ลอดผ่าน
         */}
        <MeshTransmissionMaterial
          vertexColors
          transmission={glass}
          thickness={depth * 0.9}
          ior={ior}
          roughness={0}
          anisotropicBlur={blur * 6}
          chromaticAberration={chroma}
          envMapIntensity={env}
          distortion={0}
          samples={6}
          /**
           * ความละเอียดของบัฟเฟอร์ที่กระจก "ถ่ายฉากหลังของตัวเอง" ลงไป
           *
           * 512 คือที่มาของรอยหยัก: ภาพนั้นถูกยืดกลับมาเต็มพื้นที่ของราง ขอบสีที่ตัดกันแรง
           * (ก้อนเขียว/ลูกบอลม่วงหลังกระจก) จึงกลายเป็นขั้นบันไดที่ตาจับได้ทันที และเพราะ
           * ior = 1 ไม่มีการหักเหมาช่วยกลบ สิ่งที่เห็นคือพิกเซลของบัฟเฟอร์ตรง ๆ
           * เคยตั้ง 2048 เพื่อให้ขั้นบันไดหมดจริง แต่ค่านี้คือ "เรนเดอร์ฉากทั้งฉากซ้ำอีกรอบ
           * ต่อเฟรม" ที่ความละเอียดนั้น — วัดแล้วเป็นครึ่งหนึ่งของ draw call ทั้งเฟรม
           * 1024 เหลือขั้นบันไดจาง ๆ ที่ขอบก้อนเขียวซึ่งแทบไม่มีใครเห็นเพราะรางเล็กและขยับ
           * ตลอด แลกกับค่าเรนเดอร์สี่เท่า — ไม่คุ้ม
           *
           * บัฟเฟอร์จริงถ่ายโดย useGlassBuffer (ขนาดตั้งที่นั่น) — drei ข้ามการถ่ายของมันเมื่อได้ buffer
           * จากข้างนอก ค่าตรงนี้จึงเหลือแค่ขนาดบัฟเฟอร์ของ drei ที่ไม่ได้ใช้ ตั้ง 1 ไม่ให้จองหน่วยความจำเปล่า
           */
          buffer={glassBuffer}
          resolution={1}
          attenuationDistance={depth * 9}
          attenuationColor={TRACK[1]}
          transparent
          opacity={opacity}
          depthWrite
        />
      </mesh>

      {trackHull && (
        <mesh
          geometry={track}
          scale={trackHull}
          renderOrder={2}
          /**
           * ซ่อนเส้นขอบตอนกระจกถ่ายภาพฉากหลังของตัวเอง
           *
           * MeshTransmissionMaterial เรนเดอร์ฉากลงบัฟเฟอร์ของตัวเองเพื่อเอามาเป็นภาพที่
           * มองทะลุ — เปลือกเส้นขอบที่ครอบรางอยู่ก็ติดไปด้วย เนื้อรางเลยกลายเป็นสีเส้นขอบ
           * ทั้งก้อน ปิด colorWrite เฉพาะรอบที่วาดลง render target (ไม่ใช่ลงจอ) มันจึงหาย
           * จากภาพที่กระจกมองเห็น แต่ยังวาดตามปกติในรอบจริง
           */
          onBeforeRender={(renderer, _scene, _camera, _geo, material) => {
            hideInBuffers(renderer, material)
          }}
        >
          <meshBasicMaterial
            userData={OUTLINE_TAG}
            color={OUTLINE}
            side={THREE.BackSide}
            transparent
            opacity={outlineAlpha}
          />
        </mesh>
      )}
      {outline > 0 && showEdges && (
        /**
         * สันของก้อนวาดทับกระจก (depthTest ปิด) — ตั้งใจให้เห็นขอบด้านไกลด้วย
         * ของจริงเป็นแก้วใส ขอบที่อยู่หลังเนื้อแก้วก็ต้องมองเห็น ไม่ใช่ถูกบัง
         */
        <lineSegments
          geometry={edges}
          renderOrder={3}
          onBeforeRender={(renderer, _s, _c, _g, material) => {
            hideInBuffers(renderer, material)
          }}
        >
          <lineBasicMaterial
            userData={OUTLINE_TAG}
            color={OUTLINE}
            depthTest={false}
            transparent
            opacity={outlineAlpha}
          />
        </lineSegments>
      )}
      {/* ปุ่มจมอยู่ในเนื้อราง หน้าปุ่มเกือบชิดหน้าราง */}
      <SwitchKnob ref={knobRef} kr={kr} kd={kd} icon={icon} glyph={glyph} colors={knobColors} position={[knobX, 0, depth / 2 - kd / 2 + depth * knobProud]} />
      {alt && (
        <SwitchKnob
          ref={altRef}
          kr={kr}
          kd={kd}
          icon={icon}
          glyph={alt.glyph}
          colors={alt.colors}
          visible={pos < 0.5}
          position={[knobX, 0, depth / 2 - kd / 2 + depth * knobProud]}
        />
      )}
    </group>
  )
}
