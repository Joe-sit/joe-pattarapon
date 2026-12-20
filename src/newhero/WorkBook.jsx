import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { logoCanvas } from '@/joespresso/logoDraw'
import { CODE_SEGS, PEN_RING, PEN_SEGS } from './Switch'

/**
 * หนังสือหนาหน้ากระดาษหลากสีบานออกจากสัน สันพิมพ์ WORK ตัวโต + ริบบิ้นคั่นหน้าห้อย
 * (Joe 2026-12-20 "เปลี่ยน macbook เป็นหนังสือ แบบนี้ เปลี่ยนจากคำว่า guide เป็น WORK")
 *
 * ทรงตามภาพอ้างอิง ลายปกเป็นของ Joe เอง (ไม่ลอกภาพประกอบในภาพอ้างอิง):
 * วงส้มโลโก้ JOE · สี่เหลี่ยมม่วง </> (dev) · วงส้มแดงปากกา (design) — ไอคอนชุดเดียวกับสวิตช์ (Switch)
 *
 * หน่วยในไฟล์: สันอยู่ที่ x = 0 (หน้าสันหัน +x) · หน้าปกหัน +z · กว้าง W สูง H หนา T
 * ปก/หน้ากระดาษหมุนรอบเส้นบานพับที่สันของตัวเอง: ปกหน้า 0° · หน้ากระดาษไล่ไปหลังถึงปกหลัง (BACK_ANGLE)
 * ภาพค้าง — วาดผิวครั้งเดียว (วาดซ้ำเมื่อฟอนต์พร้อม) ไม่มีงานต่อเฟรม
 */

const W = 1.3
const H = 1.7
const T = 0.42
const BOARD = 0.035
const SPINE = 0.08
/** มุมกางปกหลัง — หน้ากระดาษไล่มุมระหว่างปกหน้า (0°) ถึงตรงนี้ · กว้างพอให้เห็นหน้าสีบานเป็นพัดแบบภาพอ้างอิง */
const BACK_ANGLE = -60
const COVER = '#ecc9c3'
const COVER_EDGE = '#dcb2ab'
const SPINE_COL = '#c79490'
const SPINE_INK = '#c0402c'
const BACK = '#7d2b2b'
/** หน้ากระดาษเรียงจากหน้าไปหลัง — แดงเข้มเป็นใบสุดท้ายของพัด (ปกหลังปิดซ่อนอยู่หลังปกหน้า ไม่กางออกให้เห็นเป็นแผ่นใหญ่) */
const PAGES = ['#f4a6d7', '#c88af5', '#a95ee6', '#e8705e', '#ec9548', '#f2b066', BACK]
const RIBBON = '#e0584c'
const ORANGE = '#ff6a1a'
const PURPLE = '#a565ee'
const CORAL = '#e8604c'
const FONT = '"Open Runde", system-ui, sans-serif'
const RAD = Math.PI / 180

function canvasTex(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return { g: c.getContext('2d'), tex, w, h }
}

/** ไอคอนเส้น (หน่วย SVG 24) วาดลงผ้าใบที่กลาง cx, cy ขนาด size */
function drawIcon(g, segs, ring, cx, cy, size) {
  const k = size / 24
  g.save()
  g.translate(cx - size / 2, cy - size / 2)
  g.strokeStyle = '#ffffff'
  g.lineWidth = 1.6 * k
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.beginPath()
  for (const [x1, y1, x2, y2] of segs) {
    g.moveTo(x1 * k, y1 * k)
    g.lineTo(x2 * k, y2 * k)
  }
  if (ring) {
    g.moveTo((ring.x + ring.r) * k, ring.y * k)
    g.arc(ring.x * k, ring.y * k, ring.r * k, 0, Math.PI * 2)
  }
  g.stroke()
  g.restore()
}

/** ปกหน้า: พื้นชมพูอ่อน · วงส้มโลโก้ · สี่เหลี่ยมม่วง </> · วงส้มแดงปากกา */
function paintCover({ g, w, h }) {
  if (!g) return
  g.fillStyle = COVER
  g.fillRect(0, 0, w, h)
  const r = w * 0.27
  g.fillStyle = ORANGE
  g.beginPath()
  g.arc(w * 0.5, h * 0.33, r, 0, Math.PI * 2)
  g.fill()
  const logo = logoCanvas(r * 1.4, '#ffffff')
  g.drawImage(logo, w * 0.5 - logo.width / 2, h * 0.33 - logo.height / 2)
  const s = w * 0.28
  const x0 = w * 0.16
  const y0 = h * 0.64
  g.fillStyle = PURPLE
  g.beginPath()
  g.roundRect(x0, y0, s, s, s * 0.22)
  g.fill()
  drawIcon(g, CODE_SEGS, null, x0 + s / 2, y0 + s / 2, s * 0.78)
  g.fillStyle = CORAL
  g.beginPath()
  g.arc(w * 0.7, y0 + s / 2, s * 0.56, 0, Math.PI * 2)
  g.fill()
  drawIcon(g, PEN_SEGS, PEN_RING, w * 0.7, y0 + s / 2, s * 0.74)
}

/** สัน: WORK ตัวหนาใหญ่ อ่านจากล่างขึ้นบน (หมุน −90°) แบบสันหนังสือในภาพอ้างอิง */
function paintSpine({ g, w, h }) {
  if (!g) return
  g.fillStyle = SPINE_COL
  g.fillRect(0, 0, w, h)
  g.save()
  g.translate(w / 2, h / 2)
  g.rotate(-Math.PI / 2)
  g.fillStyle = SPINE_INK
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  let px = 100
  g.font = `800 ${px}px ${FONT}`
  px = Math.floor((px * h * 0.8) / g.measureText('WORK').width)
  px = Math.min(px, Math.floor(w * 0.95))
  g.font = `800 ${px}px ${FONT}`
  g.fillText('WORK', 0, px * 0.04)
  g.restore()
}

export function WorkBook(props) {
  const tex = useMemo(() => ({ cover: canvasTex(520, 680), spine: canvasTex(256, 1024) }), [])
  useEffect(() => {
    let alive = true
    const paint = () => {
      if (!alive) return
      paintCover(tex.cover)
      paintSpine(tex.spine)
      tex.cover.tex.needsUpdate = true
      tex.spine.tex.needsUpdate = true
    }
    paint()
    document.fonts?.load(`800 100px ${FONT}`).then(paint, () => {})
    return () => {
      alive = false
    }
  }, [tex])

  const mats = useMemo(() => {
    const m = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.62 })
    return {
      cover: new THREE.MeshStandardMaterial({ map: tex.cover.tex, roughness: 0.62 }),
      coverEdge: m(COVER_EDGE),
      spine: new THREE.MeshStandardMaterial({ map: tex.spine.tex, roughness: 0.62 }),
      spineBody: m(SPINE_COL),
      back: m(BACK),
      pages: PAGES.map((c) => m(c)),
      ribbon: m(RIBBON),
    }
  }, [tex])

  const geo = useMemo(() => {
    /* แผ่นปก/หน้ากระดาษ: บานพับอยู่ที่ x = 0 ยื่นไปทาง −x */
    const board = new THREE.BoxGeometry(W, H, BOARD).translate(-W / 2, 0, 0)
    const page = new THREE.BoxGeometry(W * 0.96, H * 0.96, 0.012).translate((-W * 0.96) / 2, 0, 0)
    const spine = new THREE.BoxGeometry(SPINE, H, T).translate(SPINE / 2, 0, 0)
    /* ริบบิ้น: ออกจากหัวสัน โค้งขึ้นนิดแล้วห้อยลงนอกสัน */
    const rib = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(
        [
          [SPINE * 0.5, H / 2 - 0.05, 0],
          [SPINE + 0.08, H / 2 + 0.1, 0.04],
          [SPINE + 0.18, H / 2 - 0.12, 0.07],
          [SPINE + 0.21, 0, 0.09],
          [SPINE + 0.19, -H * 0.32, 0.1],
        ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
      ),
      48,
      0.011,
      8,
      false,
    )
    return { board, page, spine, rib }
  }, [])

  useEffect(
    () => () => {
      for (const g of Object.values(geo)) g.dispose()
      for (const [k, m] of Object.entries(mats)) {
        if (k === 'pages') m.forEach((p) => p.dispose())
        else m.dispose()
      }
      tex.cover.tex.dispose()
      tex.spine.tex.dispose()
    },
    [geo, mats, tex],
  )

  /* ลำดับหน้าของ BoxGeometry: +x, −x, +y, −y, +z, −z */
  const E = mats.coverEdge
  const n = PAGES.length
  return (
    <group {...props}>
      <mesh geometry={geo.spine} material={[mats.spine, mats.spineBody, mats.spineBody, mats.spineBody, mats.spineBody, mats.spineBody]} />
      {/* ปกหน้า (ปิดอยู่) */}
      <mesh geometry={geo.board} material={[E, E, E, E, mats.cover, E]} position={[0, 0, T / 2 - BOARD / 2]} />
      {/* หน้ากระดาษบานไล่ไปหลัง — บานพับกระจายตามความหนาสัน */}
      {PAGES.map((c, i) => {
        const k = (i + 1) / (n + 1)
        return (
          <mesh
            key={c}
            geometry={geo.page}
            material={mats.pages[i]}
            position={[0, 0, T / 2 - BOARD - (T - BOARD * 2) * k]}
            rotation={[0, BACK_ANGLE * k * RAD, 0]}
          />
        )
      })}
      {/* ปกหลัง: ปิดอยู่ ซ่อนหลังปกหน้า (กางตามพัดแล้วเห็นเป็นแผ่นแดงใหญ่ข้างสัน — ภาพอ้างอิงไม่มี) */}
      <mesh geometry={geo.board} material={mats.back} position={[0, 0, -T / 2 + BOARD / 2]} />
      <mesh geometry={geo.rib} material={mats.ribbon} />
    </group>
  )
}
