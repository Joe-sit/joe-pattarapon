import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

/**
 * แก้วมัคกาแฟลอยค้าง กาแฟพุ่งหกออกจากปากแก้ว (Joe 2026-12-20 "ทำแก้วกาแฟ mug แล้วมีกาแฟ spill ออกมาประกอบในฉากนี้")
 *
 * ฉาก hero เป็นภาพค้าง — ทุกอย่างคิดครั้งเดียวตอน mount ไม่มีงานต่อเฟรม ไม่มี texture (ไม่ต้องโหลดอะไรเพิ่มใต้ gate)
 *
 * พิกัดในไฟล์: แก้วสูง H = 1 ฐานแก้ววางตรงกลาง (จุดหมุนอยู่กลางแก้ว) · แก้วเอียงปากไปทาง −x ด้วย TILT
 * กาแฟคิดในกรอบของ root (ไม่เอียงตามแก้ว) ให้ +y เป็นทิศขึ้นของแรงโน้มถ่วง — สายกาแฟพุ่งออกตามแกนแก้วแล้วโค้งตกเป็นวิถีโปรเจกไทล์
 * - ผิวกาแฟในแก้ว: ระนาบเอียงเข้าหาปาก (กาแฟกำลังไหลออก) ไม่ตั้งฉากกับแกนแก้ว
 * - สายกาแฟ: ท่อหน้าตัดวงรีแบน กว้างตอนข้ามขอบปาก แล้วเรียวลงจนขาดเป็นหยด · ขอบของแผ่นโค้งตามขอบปากแก้วตอนข้ามขอบ
 * - หยด: InstancedMesh ชุดเดียว ยืดตามทิศที่กำลังวิ่ง
 */

const H = 1
const R = 0.4
const T = 0.05
const RI = R - T
const TILT = 0.85
const MUG = '#f5f2ec'
const COFFEE = '#5c3018'
const Z = new THREE.Vector3(0, 0, 1)

/** ผิวกาแฟในแก้ว (พิกัดแก้ว ฐาน y = 0): ปากฝั่ง −x สูงเกือบถึงขอบ ลาดลงไปฝั่งตรงข้าม */
const SURF_LIP = H - 0.035
const SURF_SLOPE = Math.tan(TILT * 0.55)
const surfY = (x) => SURF_LIP - (x + RI) * SURF_SLOPE

/** พิกัดแก้ว → พิกัด root (เลื่อนจุดหมุนมากลางแก้ว แล้วเอียง) */
const toRoot = (x, y, z) => new THREE.Vector3(x, y - H / 2, z).applyAxisAngle(Z, TILT)

/** วิถีกาแฟหลังข้ามขอบปาก: ออกตามแกนแก้ว (เบนออกนอกนิดหน่อย) แล้วตก */
const LIP = toRoot(-R - 0.02, H + 0.06, 0)
const V0 = new THREE.Vector3(-0.2, 1, 0).normalize().applyAxisAngle(Z, TILT).multiplyScalar(1.75)
const G = new THREE.Vector3(0, -3.4, 0)
const fly = (s) => LIP.clone().addScaledVector(V0, s).addScaledVector(G, 0.5 * s * s)
const flyDir = (s) => V0.clone().addScaledVector(G, s).normalize()

function flipUp(g) {
  const n = g.getAttribute('normal')
  let ny = 0
  for (let i = 0; i < n.count; i += 1) ny += n.getY(i)
  if (ny < 0) {
    const ix = g.getIndex().array
    for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]
    g.getIndex().needsUpdate = true
    g.computeVertexNormals()
  }
}

/** ตัวแก้ว: lathe โปรไฟล์เดียวทั้งผนังนอก ขอบปากมน ผนังใน และก้นใน */
function mugGeometry() {
  const pts = []
  const arc = (cx, cy, r, a0, a1, n, skipFirst) => {
    for (let i = skipFirst ? 1 : 0; i <= n; i += 1) {
      const a = a0 + (a1 - a0) * (i / n)
      pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r))
    }
  }
  pts.push(new THREE.Vector2(0, 0))
  arc(R - 0.08, 0.08, 0.08, -Math.PI / 2, 0, 6)
  arc(R - T / 2, H - T / 2, T / 2, 0, Math.PI, 10)
  arc(RI - 0.07, 0.16, 0.07, 0, -Math.PI / 2, 6)
  pts.push(new THREE.Vector2(0, 0.09))
  return new THREE.LatheGeometry(pts, 56)
}

/** หูแก้ว: ท่อตามเส้นทรงหู ปลายทั้งสองจมในเนื้อผนัง (TubeGeometry ปลายเปิด — ซ่อนในผนัง) */
function handleGeometry() {
  const c = new THREE.CatmullRomCurve3(
    [
      [R - 0.03, 0.8],
      [R + 0.12, 0.82],
      [R + 0.27, 0.72],
      [R + 0.31, 0.52],
      [R + 0.25, 0.32],
      [R + 0.12, 0.23],
      [R - 0.03, 0.25],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
  )
  return new THREE.TubeGeometry(c, 48, 0.058, 14, false)
}

/** ผิวกาแฟในแก้ว: พัดจากจุดกลาง ขอบวิ่งตามผนังใน */
function surfaceGeometry() {
  const N = 56
  const r = RI - 0.004
  const pos = [0, surfY(0), 0]
  for (let i = 0; i < N; i += 1) {
    const a = (i / N) * Math.PI * 2
    const x = Math.cos(a) * r
    pos.push(x, surfY(x), Math.sin(a) * r)
  }
  const idx = []
  for (let i = 0; i < N; i += 1) idx.push(0, 1 + i, 1 + ((i + 1) % N))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  flipUp(g)
  return g
}

/** สายกาแฟ: จุดเริ่มจมใต้ผิวกาแฟในแก้ว → ข้ามขอบปาก → วิถีตก (คิดในกรอบ root) */
function streamGeometry() {
  const start = toRoot(-RI + 0.2, surfY(-RI + 0.2) - 0.06, 0)
  const rim = toRoot(-RI + 0.03, H + 0.03, 0)
  const ctrl = [start, rim, LIP]
  for (let s = 0.12; s <= 0.62; s += 0.1) ctrl.push(fly(s))
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal')
  const total = curve.getLength()
  /* ตำแหน่งขอบปากตามความยาวสาย (ประมาณจากระยะตรงของสองช่วงแรก) */
  const sLip = (start.distanceTo(rim) + rim.distanceTo(LIP)) / total

  const NS = 90
  const NR = 18
  const pos = []
  const tan = new THREE.Vector3()
  const side = new THREE.Vector3()
  const nrm = new THREE.Vector3()
  const p = new THREE.Vector3()
  for (let i = 0; i <= NS; i += 1) {
    const s = i / NS
    curve.getPointAt(s, p)
    curve.getTangentAt(s, tan)
    side.copy(Z).addScaledVector(tan, -tan.dot(Z)).normalize()
    nrm.crossVectors(side, tan).normalize()
    /* เกิดจากใต้ผิวกาแฟ (หัวเรียวปิดท่อ) · กว้างสุดตอนข้ามขอบ · เรียวลงจนปลายแหลม */
    const grow = THREE.MathUtils.smoothstep(s, 0, 0.12)
    /* ปลายสายมนเป็นก้อน (ไม่แหลมเป็นเส้น) — หน้าตัดค่อนข้างกลม เพราะกล้องมองสายจากด้านข้าง เห็นความหนามากกว่าความกว้าง */
    const tail = Math.sqrt(Math.max(0, 1 - s ** 5))
    const ripple = 1 + 0.14 * Math.sin(s * 13 + 0.6) * s
    const w = (0.23 - 0.08 * s) * grow * tail * ripple + 0.01 * grow
    const h = (0.13 - 0.05 * s) * grow * tail * ripple + 0.004 * grow
    /* ขอบแผ่นโค้งถอยตามขอบปากกลมตอนข้ามขอบ แล้วค่อยคลายเป็นแผ่นตรงเมื่อพ้นแก้ว */
    const hug = 1 - THREE.MathUtils.smoothstep(s, sLip, sLip + 0.22)
    const sway = 0.06 * Math.sin(s * 8.5 + 1.2) * s
    for (let j = 0; j < NR; j += 1) {
      const a = (j / NR) * Math.PI * 2
      const u = Math.cos(a)
      const lat = w * u
      const back = ((lat * lat) / (2 * R)) * hug
      pos.push(
        p.x + side.x * (lat + sway) + nrm.x * h * Math.sin(a) - tan.x * back,
        p.y + side.y * (lat + sway) + nrm.y * h * Math.sin(a) - tan.y * back,
        p.z + side.z * (lat + sway) + nrm.z * h * Math.sin(a) - tan.z * back,
      )
    }
  }
  const idx = []
  for (let i = 0; i < NS; i += 1) {
    for (let j = 0; j < NR; j += 1) {
      const a = i * NR + j
      const b = i * NR + ((j + 1) % NR)
      const c = a + NR
      const d = b + NR
      idx.push(a, c, b, b, c, d)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/**
 * หยดกาแฟ — [s ตามวิถี (เกิน 0.62 = หลุดจากปลายสาย), เยื้องข้าง z, เยื้องตั้งฉาก, รัศมี]
 * สามหยดแรกกระเด็นออกข้างตอนข้ามขอบปาก ที่เหลือเรียงต่อปลายสายเล็กลงเรื่อย ๆ
 */
const DROPS = [
  [0.06, 0.3, 0.16, 0.05],
  [0.14, -0.26, 0.2, 0.04],
  [0.26, 0.18, 0.26, 0.03],
  [0.74, 0.02, 0.02, 0.075],
  [0.88, -0.04, -0.03, 0.056],
  [1.0, 0.05, 0.02, 0.04],
  [1.1, -0.02, 0, 0.028],
]

export function CoffeeMug(props) {
  const geo = useMemo(
    () => ({
      mug: mugGeometry(),
      handle: handleGeometry(),
      surface: surfaceGeometry(),
      stream: streamGeometry(),
      drop: new THREE.SphereGeometry(1, 16, 12),
    }),
    [],
  )
  const mats = useMemo(
    () => ({
      mug: new THREE.MeshPhysicalMaterial({ color: MUG, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
      coffee: new THREE.MeshPhysicalMaterial({ color: COFFEE, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.06 }),
    }),
    [],
  )
  const drops = useMemo(() => {
    const m = new THREE.InstancedMesh(geo.drop, mats.coffee, DROPS.length)
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const mx = new THREE.Matrix4()
    for (let i = 0; i < DROPS.length; i += 1) {
      const [s, dz, dn, r] = DROPS[i]
      const dir = flyDir(s)
      const off = new THREE.Vector3(-dir.y, dir.x, 0).multiplyScalar(dn)
      const p = fly(s).add(off).add(new THREE.Vector3(0, 0, dz))
      q.setFromUnitVectors(up, dir)
      mx.compose(p, q, new THREE.Vector3(r, r * 1.55, r))
      m.setMatrixAt(i, mx)
    }
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
    return m
  }, [geo, mats])
  useEffect(
    () => () => {
      for (const g of Object.values(geo)) g.dispose()
      for (const m of Object.values(mats)) m.dispose()
      drops.dispose()
    },
    [geo, mats, drops],
  )

  return (
    <group {...props}>
      <group rotation={[0, 0, TILT]}>
        <group position={[0, -H / 2, 0]}>
          <mesh geometry={geo.mug} material={mats.mug} />
          <mesh geometry={geo.handle} material={mats.mug} />
          <mesh geometry={geo.surface} material={mats.coffee} />
        </group>
      </group>
      <mesh geometry={geo.stream} material={mats.coffee} />
      <primitive object={drops} />
    </group>
  )
}
