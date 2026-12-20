import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useTexture } from '@react-three/drei'
import { REEL_IMAGES } from '@/sections/hero/showReel'

/**
 * หนังสือผลงานลอยค้างข้างตัวละคร (Joe 2026-12-19 "หนังสือ rolodex แบบนี้ลอยค้าง ๆ ไว้ แล้วในหน้าจะเป็นหน้าปกผลงาน")
 *
 * ทรงตามภาพอ้างอิง: หนังสือกาง สันวิ่งตามแกน z (หน้า→หลัง) หน้ากระดาษแผ่ออกจากสันเป็นพัดในระนาบ x-y
 * แต่ละหน้าโค้งไปทางที่ล้ม (ปลายหน้าม้วนต่อ) · ปกแข็งสองข้างนอนรองใต้กองหน้า
 * ด้านบนของทุกหน้า = ภาพปกผลงานจริง 12 ชิ้น (ฉบับย่อของ WORKS — ดู sections/hero/showReel) ด้านล่าง = กระดาษ
 * ภาพไม่กลับด้านไม่ว่าหน้าจะล้มซ้ายหรือขวา: แกน u ของภาพวิ่งซ้าย→ขวาของจอเสมอ (หน้าซ้ายจากขอบเข้าสัน · หน้าขวาจากสันออกขอบ)
 * แกน v วิ่งจากใกล้กล้อง (+z) ไปไกล (−z) = หัวภาพอยู่ด้านไกล แบบมองหนังสือที่วางบนโต๊ะจากด้านหน้า
 *
 * ค้างนิ่ง (ฉาก hero เป็นภาพค้าง) — ไม่มีงานต่อเฟรม · หน่วยในไฟล์: หน้ากว้าง 1.1 (จากสัน) × ยาวตามสัน 0.6 = สัดส่วนภาพปก 1.84:1
 */

const PAGE_W = 1.1
const PAGE_D = 0.6
const SEGS = 14
/** มุมของแต่ละหน้า (เรเดียนจากแกน +x ทวนเข็ม) — หนาแน่นสองข้าง โปร่งตรงกลาง แบบหนังสือที่ถูกลมเปิด */
const ANGLES = [2.78, 2.6, 2.4, 2.18, 1.96, 1.74, 1.42, 1.18, 0.96, 0.74, 0.52, 0.34]
/** ความโค้งของหน้า (เรเดียนตลอดความกว้าง) — หน้ากลาง ๆ โค้งมากกว่า (ยืนตั้ง ปลายพับลง) */
const bendOf = (a) => 0.18 + 0.5 * Math.sin(a) ** 2
const PAPER = '#eef1fb'
/**
 * ภาพปกบนหน้ากระดาษ — ปิดไว้ก่อน หน้าเป็นเทาเรียบ (Joe 2026-12-19 "เอาแต่ละหน้าเป็นสีเทา ๆ ก่อน")
 * เปิดคืน = true (ภาพ/UV/ทิศภาพพร้อมแล้ว)
 */
const SHOW_COVERS = false
const PAGE_GRAY = '#c9cdd6'
const COVER = '#1d2433'

/** หน้าหนึ่งแผ่น: เส้นโค้งจากสันออกไป แล้วกวาดตามสัน · ด้านหน้า (ภาพ) หันขึ้นเสมอ */
function pageGeometry(a) {
  const left = a > Math.PI / 2
  /* ล้มไปทางไหน ม้วนต่อไปทางนั้น (มุมเพิ่มสำหรับหน้าซ้าย ลดสำหรับหน้าขวา) */
  const bend = bendOf(a) * (left ? 1 : -1)
  const pts = []
  let x = 0
  let y = 0
  pts.push([x, y])
  for (let i = 1; i <= SEGS; i += 1) {
    const ang = a + bend * ((i - 0.5) / SEGS)
    x += Math.cos(ang) * (PAGE_W / SEGS)
    y += Math.sin(ang) * (PAGE_W / SEGS)
    pts.push([x, y])
  }
  const pos = []
  const uv = []
  for (let i = 0; i <= SEGS; i += 1) {
    const s = i / SEGS
    const u = left ? 1 - s : s
    /* แถวใกล้ (+z, v = 0) กับแถวไกล (−z, v = 1) */
    pos.push(pts[i][0], pts[i][1], PAGE_D / 2, pts[i][0], pts[i][1], -PAGE_D / 2)
    uv.push(u, 0, u, 1)
  }
  const idx = []
  for (let i = 0; i < SEGS; i += 1) {
    const a0 = i * 2
    const b0 = a0 + 1
    const a1 = a0 + 2
    const b1 = a0 + 3
    idx.push(a0, a1, b0, b0, a1, b1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  /* หน้าภาพต้องหันขึ้น (+y) — ถ้าการเวียนได้นอร์มัลลง กลับลำดับสามเหลี่ยม */
  const n = g.getAttribute('normal')
  let ny = 0
  for (let i = 0; i < n.count; i += 1) ny += n.getY(i)
  if (ny < 0) {
    const ix = g.getIndex().array
    for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]
    g.getIndex().needsUpdate = true
    g.computeVertexNormals()
  }
  return g
}

export function PortfolioBook(props) {
  const maps = useTexture(REEL_IMAGES)
  useEffect(() => {
    for (const m of maps) {
      m.colorSpace = THREE.SRGBColorSpace
      m.anisotropy = 8
      m.needsUpdate = true
    }
  }, [maps])

  const pages = useMemo(() => ANGLES.map((a) => pageGeometry(a)), [])
  const cover = useMemo(() => {
    const g = new THREE.BoxGeometry(PAGE_W * 1.06, 0.035, PAGE_D * 1.08)
    g.translate((PAGE_W * 1.06) / 2, -0.0175, 0)
    return g
  }, [])
  const mats = useMemo(
    () => ({
      faces: SHOW_COVERS
        ? maps.map((map) => new THREE.MeshStandardMaterial({ map, roughness: 0.55, side: THREE.FrontSide }))
        : [new THREE.MeshStandardMaterial({ color: PAGE_GRAY, roughness: 0.7, side: THREE.FrontSide })],
      paper: new THREE.MeshStandardMaterial({ color: PAPER, roughness: 0.7, side: THREE.BackSide }),
      cover: new THREE.MeshStandardMaterial({ color: COVER, roughness: 0.6 }),
    }),
    [maps],
  )
  useEffect(
    () => () => {
      for (const g of pages) g.dispose()
      cover.dispose()
      for (const m of mats.faces) m.dispose()
      mats.paper.dispose()
      mats.cover.dispose()
    },
    [pages, cover, mats],
  )

  return (
    <group {...props}>
      {/* ปกแข็งสองข้าง นอนเกือบราบ รองใต้หน้า */}
      <mesh geometry={cover} material={mats.cover} rotation={[0, 0, 0.06]} />
      <mesh geometry={cover} material={mats.cover} rotation={[0, 0, Math.PI - 0.06]} />
      {pages.map((g, i) => (
        <group key={i}>
          <mesh geometry={g} material={mats.faces[i % mats.faces.length]} />
          <mesh geometry={g} material={mats.paper} />
        </group>
      ))}
    </group>
  )
}
