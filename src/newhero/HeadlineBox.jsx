import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { SITE } from '@/config/site'
import { logoCanvas } from '@/joespresso/logoDraw'

/**
 * กล่องพัสดุปิดฝา หัวเรื่องพิมพ์บนกล่อง — คอลัมน์ขวาของฉาก hero
 *
 * Joe 2026-12-20: "ฝั่งขวาเอาเป็นกล่อง มี headline แปะที่กล่องแบบนี้" · "พับฝากล่องให้ปิด"
 * · "ทำให้ขนาดกล่องและ dimension เท่านี้ และมีรายละเอียดเหมือนเค้า" · "ฝากล่องบนเอาให้มี text ว่า selected works"
 *
 * สัดส่วนกล่องพัสดุมาตรฐาน ยาว : กว้าง : สูง = 2 : 1.5 : 1 (ประมาณจากภาพอ้างอิง) ขอบมนรัศมี R
 * - ด้านยาว (±z): HELLO · UX/UI DESIGNER · บรรทัดเล็ก · สติกเกอร์โลโก้ JOE (แทนสติกเกอร์ดอกไม้ในภาพอ้างอิง)
 * - ด้านสั้น (±x): บล็อกตัวพิมพ์เล็กมุมขวาบน (ข้อมูลจริงจาก SITE) · ไอคอนขนส่ง 3 อัน · โลโก้มุมซ้ายล่าง
 * - ฝาบน (+y): รอยต่อฝาสองแผ่นกลางกล่องตามแนวยาว · SELECTED WORKS บนฝาแผ่นฝั่ง +z (ฝั่งหัวเรื่อง)
 *
 * โครง: หน้าเรียบ 6 แผ่น (ย่อเข้าจากขอบ R) + ขอบมน (ท่อ 12 เส้น + ลูกกลมมุม 8 ลูก รวมเป็นเรขาคณิตเดียว)
 * ไม่ใช้ RoundedBoxGeometry: UV ช่วงเรียบกลางหน้าของมันขึ้นกับเศษทศนิยม (กลับด้าน/ยุบได้) ภาพพิมพ์จะเพี้ยน
 * ภาพค้าง — วาดผิวครั้งเดียว (วาดซ้ำเมื่อฟอนต์ของหน้าโหลดเสร็จ) ไม่มีงานต่อเฟรม
 */

const L = 1.6
const S = 1.2
const H = 0.8
const R = 0.022
const KRAFT = '#c39a6b'
/** หมึกขาว (Joe 2026-12-20 "เอา text บนกล่องสีขาว") — ไฟฉากทำให้ขาวบนคราฟต์ออกครีม จึงมีแผนที่เรืองแสงเฉพาะตัวหนังสือช่วย (ดู canvasTex) */
const INK = '#ffffff'
/** แรงเรืองแสงของหมึก — พอให้ตัวหนังสือขาวแม้ด้านที่ไฟไม่ส่อง */
const INK_GLOW = 0.5
const ORANGE = '#ff6a1a'
const FONT = '"Open Runde", system-ui, sans-serif'
/** บีบตัวอักษรแนวนอนให้อ่านเป็นตัวหนาแคบแบบตัวพิมพ์ลังกระดาษ (ฟอนต์ของหน้ามีแต่ Open Runde) */
const SQ = 0.84
const HEADLINE = ['UX/UI', 'DESIGNER']
const SUBLINE = 'BASED IN BANGKOK, THAILAND'
const LID = 'SELECTED WORKS'
/** บล็อกตัวพิมพ์เล็กด้านสั้น — ข้อมูลจริงทั้งหมด: ชื่อ/ปีจาก SITE · ตำแหน่งและที่อยู่ชุดเดียวกับมุมขวาล่างของหน้า */
const FINE = [
  [SITE.name.toUpperCase(), HEADLINE.join(' '), SUBLINE],
  [`© ${SITE.copyrightYear} ${SITE.name.toUpperCase()}`],
]

/** PRNG คงที่ — ลายเนื้อกระดาษเหมือนเดิมทุกครั้งที่โหลด */
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** เนื้อคราฟต์: พื้นสีเดียว + จุดและเส้นใยจาง ๆ */
function paintKraft(g, w, h, seed) {
  const r = rng(seed)
  g.fillStyle = KRAFT
  g.fillRect(0, 0, w, h)
  const n = Math.round((w * h) / 90)
  for (let i = 0; i < n; i += 1) {
    g.fillStyle = r() < 0.5 ? 'rgba(90,55,20,0.07)' : 'rgba(255,240,215,0.07)'
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2)
  }
  g.lineWidth = 1
  for (let i = 0; i < n / 30; i += 1) {
    const x = r() * w
    const y = r() * h
    const a = r() * Math.PI
    const l = 6 + r() * 18
    g.strokeStyle = r() < 0.5 ? 'rgba(80,45,15,0.1)' : 'rgba(255,235,200,0.1)'
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
    g.stroke()
  }
}

/** พื้นผิว: คราฟต์ · หรือดำล้วนเมื่อวาดแผนที่เรืองแสง (mask) ที่มีแต่หมึก */
function base(g, w, h, seed, mask, kind = 'wall') {
  if (!mask) {
    paintKraft(g, w, h, seed)
    bakeShade(g, w, h, kind)
    return
  }
  g.fillStyle = '#000000'
  g.fillRect(0, 0, w, h)
}

/**
 * แสงเงาอบลงผิว (Joe 2026-12-20 "แสงกล่องไม่เลิศ") — ไฟฉากเป็นไฟนุ่มรอบทิศเป็นหลัก หน้าเรียบเลยได้สีเดียวทั้งแผ่น
 * ผนัง: บนสว่างนิด ล่างมืดลง (แสงจากฟ้า) · ฝา: หลังสว่างกว่าหน้า · ทุกด้านมืดลงนิดตามขอบข้าง ไม่ขึ้นกับมุมที่จูน
 * จางลงแล้ว (Joe 2026-12-20 "shading ไม่เข้ากับฉากปัจจุบันเลย") — เงาเข้มดูเป็นภาพถ่ายสินค้า ของอื่นในฉากเป็นดินน้ำมันสว่างนุ่ม
 */
function bakeShade(g, w, h, kind) {
  const v = g.createLinearGradient(0, 0, 0, h)
  if (kind === 'top') {
    v.addColorStop(0, 'rgba(255,244,225,0.1)')
    v.addColorStop(1, 'rgba(70,40,12,0.04)')
  } else {
    v.addColorStop(0, 'rgba(255,244,225,0.08)')
    v.addColorStop(0.55, 'rgba(255,244,225,0)')
    v.addColorStop(1, 'rgba(60,32,8,0.1)')
  }
  g.fillStyle = v
  g.fillRect(0, 0, w, h)
  const e = g.createLinearGradient(0, 0, w, 0)
  e.addColorStop(0, 'rgba(60,32,8,0.04)')
  e.addColorStop(0.12, 'rgba(60,32,8,0)')
  e.addColorStop(0.88, 'rgba(60,32,8,0)')
  e.addColorStop(1, 'rgba(60,32,8,0.04)')
  g.fillStyle = e
  g.fillRect(0, 0, w, h)
}

/** พิมพ์ข้อความหนึ่งบรรทัด (บีบแนวนอน squeeze เท่า) ด้วย fillStyle ปัจจุบัน */
function print(g, s, size, x, y, weight = 700, squeeze = SQ) {
  g.save()
  g.font = `${weight} ${size}px ${FONT}`
  g.scale(squeeze, 1)
  g.fillText(s, x / squeeze, y)
  g.restore()
}

/** ขนาดฟอนต์ที่ทำให้ข้อความกว้างเท่า width หลังบีบ */
function fitSize(g, s, width, weight = 700, squeeze = SQ) {
  g.font = `${weight} 100px ${FONT}`
  return Math.round((width * 100) / (g.measureText(s).width * squeeze))
}

/** สติกเกอร์กลม: ขอบขาวไดคัท + วงส้ม + โลโก้ขาว เอียงนิดเหมือนแปะมือ */
function sticker(g, cx, cy, rad) {
  g.save()
  g.translate(cx, cy)
  g.rotate(-0.14)
  g.shadowColor = 'rgba(60,30,5,0.28)'
  g.shadowBlur = rad * 0.13
  g.shadowOffsetY = rad * 0.04
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.arc(0, 0, rad * 1.1, 0, Math.PI * 2)
  g.fill()
  g.shadowColor = 'transparent'
  g.fillStyle = ORANGE
  g.beginPath()
  g.arc(0, 0, rad, 0, Math.PI * 2)
  g.fill()
  const logo = logoCanvas(rad * 1.45, '#ffffff')
  g.drawImage(logo, -logo.width / 2, -logo.height / 2)
  g.restore()
}

/* ไอคอนขนส่ง (สัญลักษณ์มาตรฐานทั่วไป วาดเส้นเอง) — x, y = มุมซ้ายบน · s = ขนาด */
function iconUp(g, x, y, s) {
  g.beginPath()
  for (const ax of [x + s * 0.3, x + s * 0.7]) {
    g.moveTo(ax, y + s * 0.8)
    g.lineTo(ax, y + s * 0.1)
    g.moveTo(ax - s * 0.14, y + s * 0.26)
    g.lineTo(ax, y + s * 0.1)
    g.lineTo(ax + s * 0.14, y + s * 0.26)
  }
  g.moveTo(x + s * 0.12, y + s * 0.94)
  g.lineTo(x + s * 0.88, y + s * 0.94)
  g.stroke()
}
function iconGlass(g, x, y, s) {
  g.beginPath()
  g.moveTo(x + s * 0.26, y + s * 0.08)
  g.lineTo(x + s * 0.74, y + s * 0.08)
  g.quadraticCurveTo(x + s * 0.76, y + s * 0.52, x + s * 0.5, y + s * 0.54)
  g.quadraticCurveTo(x + s * 0.24, y + s * 0.52, x + s * 0.26, y + s * 0.08)
  g.moveTo(x + s * 0.5, y + s * 0.54)
  g.lineTo(x + s * 0.5, y + s * 0.9)
  g.moveTo(x + s * 0.3, y + s * 0.92)
  g.lineTo(x + s * 0.7, y + s * 0.92)
  g.stroke()
}
function iconUmbrella(g, x, y, s) {
  g.beginPath()
  g.moveTo(x + s * 0.08, y + s * 0.52)
  g.arc(x + s * 0.5, y + s * 0.52, s * 0.42, Math.PI, 0)
  g.closePath()
  g.moveTo(x + s * 0.5, y + s * 0.52)
  g.lineTo(x + s * 0.5, y + s * 0.84)
  g.arc(x + s * 0.4, y + s * 0.84, s * 0.1, 0, Math.PI)
  g.stroke()
}

/** ด้านยาว: HELLO · หัวเรื่องตัวใหญ่ · บรรทัดเล็ก · สติกเกอร์ */
function paintFront(g, w, h, mask) {
  base(g, w, h, 7, mask)
  const mx = w * 0.06
  g.save()
  g.fillStyle = INK
  const px = fitSize(g, HEADLINE[1], w * 0.5)
  const base2 = h * 0.72
  print(g, 'HELLO', Math.round(h * 0.075), mx, h * 0.15)
  print(g, HEADLINE[0], px, mx, base2 - px * 0.88)
  print(g, HEADLINE[1], px, mx, base2)
  print(g, SUBLINE, Math.round(h * 0.05), mx + 3, base2 + h * 0.11, 600, 1)
  g.restore()
  if (!mask) sticker(g, w * 0.78, h * 0.48, h * 0.17)
}

/** ด้านสั้น: บล็อกตัวพิมพ์เล็กมุมขวาบน · ไอคอนใต้บล็อก · โลโก้มุมซ้ายล่าง */
function paintSide(g, w, h, mask) {
  base(g, w, h, 11, mask)
  g.save()
  g.fillStyle = INK
  g.strokeStyle = INK
  const x0 = w * 0.5
  const fs = Math.round(h * 0.04)
  let y = h * 0.14
  for (const para of FINE) {
    for (const line of para) {
      print(g, line, fs, x0, y, 600, 1)
      y += fs * 1.45
    }
    y += fs * 0.9
  }
  const s = h * 0.085
  g.lineWidth = s * 0.08
  g.lineCap = 'round'
  g.lineJoin = 'round'
  iconUp(g, x0, y, s)
  iconGlass(g, x0 + s * 1.35, y, s)
  iconUmbrella(g, x0 + s * 2.7, y, s)
  const logo = logoCanvas(w * 0.16, INK)
  g.drawImage(logo, w * 0.07, h * 0.9 - logo.height)
  g.restore()
}

/** ฝาบน (แคนวาสบน = ฝั่ง −z · ล่าง = ฝั่ง +z): รอยต่อกลาง + SELECTED WORKS กลางฝาแผ่นฝั่ง +z อ่านตามแนวรอยต่อ */
function paintTop(g, w, h, mask) {
  base(g, w, h, 5, mask, 'top')
  const sy = h / 2
  if (!mask) seam(g, w, sy, h * 0.035)
  g.save()
  g.fillStyle = INK
  const px = fitSize(g, LID, w * 0.8)
  print(g, LID, px, w * 0.1, sy + h * 0.25 + px * 0.36)
  g.restore()
}

/** รอยต่อฝากลางกล่อง: เงานุ่มสองข้าง + เส้นมืดบาง */
function seam(g, w, sy, band) {
  const shade = g.createLinearGradient(0, sy - band, 0, sy + band)
  shade.addColorStop(0, 'rgba(70,40,10,0)')
  shade.addColorStop(0.5, 'rgba(70,40,10,0.25)')
  shade.addColorStop(1, 'rgba(70,40,10,0)')
  g.fillStyle = shade
  g.fillRect(0, sy - band, w, band * 2)
  g.fillStyle = 'rgba(55,30,8,0.6)'
  g.fillRect(0, sy - 1.5, w, 3)
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return { g: c.getContext('2d'), tex }
}

/** ผิวหนึ่งด้าน + (ถ้ามีหมึก) แผนที่เรืองแสงที่วาดเฉพาะหมึกด้วยฟังก์ชันเดียวกัน — ตัวหนังสือสองแผนที่จึงทับกันพอดี */
function canvasTex(w, h, paint, inked = false) {
  const main = makeCanvas(w, h)
  const glow = inked ? makeCanvas(w, h) : null
  const draw = () => {
    if (main.g) paint(main.g, w, h, false)
    main.tex.needsUpdate = true
    if (glow?.g) paint(glow.g, w, h, true)
    if (glow) glow.tex.needsUpdate = true
  }
  draw()
  return { tex: main.tex, glow: glow?.tex ?? null, draw }
}

/** ขอบมน: ท่อตามสันทั้ง 12 เส้น + ลูกกลม 8 มุม — ผิวท่อแตะระนาบหน้าพอดี รอยต่อเนียน */
function edgesGeometry() {
  const ex = L / 2 - R
  const ey = H / 2 - R
  const ez = S / 2 - R
  const tube = (len) => new THREE.CylinderGeometry(R, R, len, 12, 1, true)
  const parts = []
  for (const y of [-ey, ey]) for (const z of [-ez, ez]) parts.push(tube(L - 2 * R).rotateZ(Math.PI / 2).translate(0, y, z))
  for (const x of [-ex, ex]) for (const z of [-ez, ez]) parts.push(tube(H - 2 * R).translate(x, 0, z))
  for (const x of [-ex, ex]) for (const y of [-ey, ey]) parts.push(tube(S - 2 * R).rotateX(Math.PI / 2).translate(x, y, 0))
  for (const x of [-ex, ex]) {
    for (const y of [-ey, ey]) {
      for (const z of [-ez, ez]) parts.push(new THREE.SphereGeometry(R, 12, 8).translate(x, y, z))
    }
  }
  const g = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return g
}

export function HeadlineBox(props) {
  const tex = useMemo(
    () => ({
      kraft: canvasTex(256, 256, (g, w, h) => paintKraft(g, w, h, 3)),
      front: canvasTex(1024, Math.round((1024 * H) / L), paintFront, true),
      side: canvasTex(768, Math.round((768 * H) / S), paintSide, true),
      top: canvasTex(1024, Math.round((1024 * S) / L), paintTop, true),
    }),
    [],
  )
  useEffect(() => {
    let alive = true
    const redraw = () => {
      if (!alive) return
      tex.front.draw()
      tex.side.draw()
      tex.top.draw()
    }
    document.fonts?.load(`700 100px ${FONT}`).then(redraw, () => {})
    return () => {
      alive = false
    }
  }, [tex])

  const mats = useMemo(() => {
    /* แสงรอบทิศ (Environment) เต็มเท่าของอื่นในฉาก — เคยลดเหลือ 0.55 กล่องเลยทึบหม่นกว่าเพื่อน (Joe "shading ไม่เข้ากับฉาก") */
    const paper = { roughness: 0.6, metalness: 0 }
    const inked = (t) => ({ emissiveMap: t.glow, emissive: '#ffffff', emissiveIntensity: INK_GLOW })
    return {
      front: new THREE.MeshStandardMaterial({ map: tex.front.tex, ...inked(tex.front), ...paper }),
      side: new THREE.MeshStandardMaterial({ map: tex.side.tex, ...inked(tex.side), ...paper }),
      top: new THREE.MeshStandardMaterial({ map: tex.top.tex, ...inked(tex.top), ...paper }),
      kraft: new THREE.MeshStandardMaterial({ map: tex.kraft.tex, ...paper }),
      edge: new THREE.MeshStandardMaterial({ color: KRAFT, ...paper }),
    }
  }, [tex])

  const geo = useMemo(
    () => ({
      long: new THREE.PlaneGeometry(L - 2 * R, H - 2 * R),
      short: new THREE.PlaneGeometry(S - 2 * R, H - 2 * R),
      top: new THREE.PlaneGeometry(L - 2 * R, S - 2 * R),
      edges: edgesGeometry(),
    }),
    [],
  )

  useEffect(
    () => () => {
      for (const g of Object.values(geo)) g.dispose()
      for (const m of Object.values(mats)) m.dispose()
      for (const t of Object.values(tex)) {
        t.tex.dispose()
        t.glow?.dispose()
      }
    },
    [geo, mats, tex],
  )

  /* ระนาบตั้งต้นหัน +z · แกน u ของภาพวิ่งไปทางขวาเมื่อมองจากนอกกล่องทุกด้าน · ฝาบน: หัวภาพอยู่ฝั่ง −z */
  return (
    <group {...props}>
      <mesh geometry={geo.long} material={mats.front} position={[0, 0, S / 2]} />
      <mesh geometry={geo.long} material={mats.front} position={[0, 0, -S / 2]} rotation={[0, Math.PI, 0]} />
      <mesh geometry={geo.short} material={mats.side} position={[L / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
      <mesh geometry={geo.short} material={mats.side} position={[-L / 2, 0, 0]} rotation={[0, -Math.PI / 2, 0]} />
      <mesh geometry={geo.top} material={mats.top} position={[0, H / 2, 0]} rotation={[-Math.PI / 2, 0, 0]} />
      <mesh geometry={geo.top} material={mats.kraft} position={[0, -H / 2, 0]} rotation={[Math.PI / 2, 0, 0]} />
      <mesh geometry={geo.edges} material={mats.edge} />
    </group>
  )
}
