import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { logoCanvas } from '@/joespresso/logoDraw'
import { REEL_IMAGES } from '@/sections/hero/showReel'

/**
 * แล็ปท็อปทรง MacBook ลอยค้างคอลัมน์ขวา แทนกล่องหัวเรื่อง (Joe 2026-12-20 "เปลี่ยนจากกล่องเป็น macbook")
 *
 * ทำเองทั้งเครื่อง: ตัวเครื่องอะลูมิเนียมเงิน · ขอบจอดำ · คีย์บอร์ดดำในร่อง · แทร็กแพด · บานพับ
 * ไม่มีโลโก้แอปเปิล (เครื่องหมายการค้า) — ฝาหลังเรียบ
 * จอ: หัวเรื่องชุดเดียวกับกล่อง + "Selected works" กับภาพปกงานจริง 3 ชิ้นแรกของ REEL_IMAGES (โหลดไว้ใต้ด่านแล้ว)
 *
 * หน่วยในไฟล์: กว้าง W ลึก D · ฐานหนา BT · ฝาเปิดเอนหลัง LID_TILT จากแนวตั้ง · จุดหมุนกลางฐาน
 * ภาพค้าง — วาดจอครั้งเดียว (วาดซ้ำเมื่อภาพ/ฟอนต์พร้อม) ไม่มีงานต่อเฟรม
 *
 * closed (Joe 2026-12-20 "เปลี่ยนกล่องเป็น macbook ตอนปิดงับจออยู่ และมี sticker แปะหลังจอ"): ฝาพับลงทับฐาน
 * หลังฝามีสติกเกอร์ของ Joe เอง — โลโก้ JOE วงส้ม · การ์ด UX/UI DESIGNER · ป้าย SELECTED WORKS · กรอบคำพูด HELLO
 */

const W = 3.0
const D = 2.1
const BT = 0.09
const LT = 0.05
const LH = 2.0
const LID_TILT = 16
const BEZEL = 0.07
/** อะลูมิเนียมเงินอมฟ้านิด ๆ แบบ MacBook — โลหะมากพอให้สะท้อนแผงไฟของฉากเป็นไล่เฉด ไม่แบนเทาเรียบ (Joe "macbook ไม่สวยเลย") */
const ALU = '#c3c8d0'
/** มุมโค้งของตัวเครื่อง (มองจากบน) · ขอบลาดรอบสัน */
const CORNER = 0.16
const BEVEL = 0.022
const DARK = '#15161a'
const NAVY = '#1d2433'
const ORANGE = '#ff6a1a'
const FONT = '"Open Runde", system-ui, sans-serif'
const SHOTS = REEL_IMAGES.slice(0, 3)

/** แผ่นสี่เหลี่ยมมุมมนกว้าง w สูง h (ระนาบ xy กลางที่ 0) */
function roundShape(w, h, r) {
  const s = new THREE.Shape()
  s.moveTo(-w / 2 + r, -h / 2)
  s.lineTo(w / 2 - r, -h / 2)
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r)
  s.lineTo(w / 2, h / 2 - r)
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2)
  s.lineTo(-w / 2 + r, h / 2)
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r)
  s.lineTo(-w / 2, -h / 2 + r)
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2)
  return s
}

/** ก้อนตัวเครื่อง: มุมโค้งใหญ่แบบ MacBook (RoundedBox มนได้ไม่เกินครึ่งความหนา มุมเลยเกือบเหลี่ยม) + ขอบลาด · หนาตามแกน z จาก −t ถึง 0 */
function slab(w, h, t) {
  const g = new THREE.ExtrudeGeometry(roundShape(w, h, CORNER), {
    depth: t - BEVEL * 2,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 4,
    curveSegments: 14,
  })
  g.translate(0, 0, -(t - BEVEL))
  return g
}

function canvasTex(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return { g: c.getContext('2d'), tex, w, h }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

/** จอ: พื้นกรมท่าไล่สี · โลโก้ · หัวเรื่อง · Selected works + ปกงานจริง */
function paintScreen({ g, w, h }, imgs) {
  if (!g) return
  const bg = g.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, '#24304a')
  bg.addColorStop(1, NAVY)
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  const mx = w * 0.07
  const logo = logoCanvas(w * 0.075, '#ffffff')
  g.drawImage(logo, mx, h * 0.08)
  g.fillStyle = '#ffffff'
  g.font = `700 ${Math.round(h * 0.15)}px ${FONT}`
  g.fillText('UX/UI Designer', mx, h * 0.38)
  g.globalAlpha = 0.75
  g.font = `500 ${Math.round(h * 0.045)}px ${FONT}`
  g.fillText('Based in Bangkok, Thailand', mx + 2, h * 0.47)
  g.globalAlpha = 1
  g.fillStyle = ORANGE
  g.font = `700 ${Math.round(h * 0.04)}px ${FONT}`
  g.fillText('SELECTED WORKS', mx + 2, h * 0.6)
  /* ปกงาน 3 ชิ้น สัดส่วน 1.84:1 (ปกจริง) เรียงแถวเดียว */
  const gap = w * 0.025
  const tw = (w - mx * 2 - gap * 2) / 3
  const th = tw / 1.84
  const ty = h * 0.65
  for (let i = 0; i < 3; i += 1) {
    const x = mx + i * (tw + gap)
    g.save()
    roundRect(g, x, ty, tw, th, h * 0.02)
    g.clip()
    g.fillStyle = '#2f3a55'
    g.fillRect(x, ty, tw, th)
    const im = imgs[i]
    if (im) {
      /* ครอบภาพให้เต็มช่อง (cover) */
      const k = Math.max(tw / im.width, th / im.height)
      const iw = im.width * k
      const ih = im.height * k
      g.drawImage(im, x + (tw - iw) / 2, ty + (th - ih) / 2, iw, ih)
    }
    g.restore()
  }
}

/** สติกเกอร์หนึ่งแผ่น: ทรง (path) ทึบขาวมีเงาใต้ = ขอบไดคัท แล้ววาดลายทับ · หมุนเอียงนิดแบบแปะมือ */
function stick(g, cx, cy, rot, shape, art) {
  g.save()
  g.translate(cx, cy)
  g.rotate(rot)
  g.shadowColor = 'rgba(20,24,40,0.22)'
  g.shadowBlur = 10
  g.shadowOffsetY = 4
  g.fillStyle = '#ffffff'
  shape(10)
  g.fill()
  g.shadowColor = 'transparent'
  art()
  g.restore()
}

/** หลังฝา (พื้นโปร่ง): สติกเกอร์สี่แผ่น — ข้อความจริงชุดเดียวกับหัวเรื่อง · หัวภาพ = ฝั่งบานพับ */
function paintStickers({ g, w, h }) {
  if (!g) return
  g.clearRect(0, 0, w, h)
  const text = (s, size, x, y, color, weight = 700) => {
    g.fillStyle = color
    g.font = `${weight} ${size}px ${FONT}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(s, x, y)
  }
  /* โลโก้ JOE วงส้ม */
  const r = h * 0.16
  stick(g, w * 0.27, h * 0.33, -0.18, (p) => {
    g.beginPath()
    g.arc(0, 0, r + p, 0, Math.PI * 2)
  }, () => {
    g.fillStyle = ORANGE
    g.beginPath()
    g.arc(0, 0, r, 0, Math.PI * 2)
    g.fill()
    const logo = logoCanvas(r * 1.45, '#ffffff')
    g.drawImage(logo, -logo.width / 2, -logo.height / 2)
  })
  /* การ์ดหัวเรื่อง */
  const cw = w * 0.3
  const ch = h * 0.26
  stick(g, w * 0.66, h * 0.32, 0.09, (p) => roundRect(g, -cw / 2 - p, -ch / 2 - p, cw + p * 2, ch + p * 2, 18 + p), () => {
    g.fillStyle = NAVY
    roundRect(g, -cw / 2, -ch / 2, cw, ch, 18)
    g.fill()
    text('UX/UI', ch * 0.34, 0, -ch * 0.17, '#ffffff')
    text('DESIGNER', ch * 0.3, 0, ch * 0.2, ORANGE)
  })
  /* ป้าย SELECTED WORKS */
  const pw = w * 0.4
  const ph = h * 0.12
  stick(g, w * 0.62, h * 0.7, -0.06, (p) => roundRect(g, -pw / 2 - p, -ph / 2 - p, pw + p * 2, ph + p * 2, ph / 2 + p), () => {
    g.fillStyle = '#ffffff'
    roundRect(g, -pw / 2, -ph / 2, pw, ph, ph / 2)
    g.fill()
    g.fillStyle = ORANGE
    g.beginPath()
    g.arc(-pw / 2 + ph * 0.55, 0, ph * 0.18, 0, Math.PI * 2)
    g.fill()
    text('SELECTED WORKS', ph * 0.42, ph * 0.3, 2, NAVY)
  })
  /* กรอบคำพูด HELLO */
  const bw = w * 0.2
  const bh = h * 0.15
  const bubble = (p) => {
    roundRect(g, -bw / 2 - p, -bh / 2 - p, bw + p * 2, bh + p * 2, 16 + p)
    g.moveTo(-bw * 0.2, bh / 2 + p - 1)
    g.lineTo(-bw * 0.32, bh / 2 + bh * 0.42 + p)
    g.lineTo(-bw * 0.02, bh / 2 + p - 1)
    g.closePath()
  }
  stick(g, w * 0.24, h * 0.72, 0.14, bubble, () => {
    g.fillStyle = '#ffd23f'
    bubble(0)
    g.fill()
    text('HELLO', bh * 0.42, 0, 2, NAVY)
  })
}

/** คีย์บอร์ด: ปุ่มดำมุมมนเรียงหกแถวในร่องเทาเข้ม (สัดส่วนพื้นที่คีย์บอร์ดจริงโดยประมาณ) */
function paintKeys({ g, w, h }) {
  if (!g) return
  g.fillStyle = '#26272c'
  g.fillRect(0, 0, w, h)
  const rows = [14, 14, 14, 13, 12, 9]
  const gap = w * 0.006
  const rh = (h - gap * (rows.length + 1)) / rows.length
  rows.forEach((n, r) => {
    const y = gap + r * (rh + gap)
    const kw = (w - gap * (n + 1)) / n
    for (let i = 0; i < n; i += 1) {
      /* แถวล่างสุด: ปุ่มเว้นวรรคกว้างกลางแถว */
      let x = gap + i * (kw + gap)
      let ww = kw
      if (r === rows.length - 1 && i === 4) ww = kw * 2 + gap
      if (r === rows.length - 1 && i > 4) x += kw + gap
      if (r === rows.length - 1 && i === n - 1) continue
      g.fillStyle = DARK
      roundRect(g, x, y, ww, rh, rh * 0.14)
      g.fill()
    }
  })
}

export function Laptop({ closed = false, ...props }) {
  const tex = useMemo(() => ({ screen: canvasTex(1024, 640), keys: canvasTex(1024, 384), stickers: canvasTex(1024, 683) }), [])
  useEffect(() => {
    let alive = true
    const imgs = []
    const paint = () => {
      if (!alive) return
      paintScreen(tex.screen, imgs)
      paintKeys(tex.keys)
      paintStickers(tex.stickers)
      tex.screen.tex.needsUpdate = true
      tex.keys.tex.needsUpdate = true
      tex.stickers.tex.needsUpdate = true
    }
    paint()
    /* ปกงานอยู่ในแคชจากด่านโหลดแล้ว (final2026Assets) · ฟอนต์ของหน้ามาทีหลังได้ — วาดซ้ำเมื่อพร้อม */
    SHOTS.forEach((src, i) => {
      const im = new Image()
      im.src = src
      im.decode()
        .then(() => {
          imgs[i] = im
          paint()
        })
        .catch(() => {})
    })
    document.fonts?.load(`700 40px ${FONT}`).then(paint, () => {})
    return () => {
      alive = false
    }
  }, [tex])

  const mats = useMemo(
    () => ({
      alu: new THREE.MeshStandardMaterial({ color: ALU, metalness: 0.72, roughness: 0.26 }),
      dark: new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.4 }),
      pad: new THREE.MeshStandardMaterial({ color: '#c9ccd3', metalness: 0.4, roughness: 0.25 }),
      keys: new THREE.MeshStandardMaterial({ map: tex.keys.tex, roughness: 0.6 }),
      /* จอเรืองแสงเอง ไม่ขึ้นกับไฟฉาก */
      screen: new THREE.MeshBasicMaterial({ map: tex.screen.tex, toneMapped: false }),
      /* สติกเกอร์: พื้นโปร่ง ทับผิวฝา — ดันหน้าเข้าหากล้องนิดกันผิวกะพริบ */
      stickers: new THREE.MeshStandardMaterial({
        map: tex.stickers.tex,
        transparent: true,
        depthWrite: false,
        roughness: 0.5,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    }),
    [tex],
  )
  const geo = useMemo(
    () => ({
      keys: new THREE.PlaneGeometry(W * 0.84, D * 0.4),
      pad: new THREE.PlaneGeometry(W * 0.36, D * 0.27),
      bezel: new THREE.PlaneGeometry(W - 0.04, LH - 0.04),
      screen: new THREE.PlaneGeometry(W - BEZEL * 2, LH - BEZEL * 2.4),
      hinge: new THREE.CylinderGeometry(0.045, 0.045, W * 0.86, 16).rotateZ(Math.PI / 2),
      stickers: new THREE.PlaneGeometry(W - 0.12, LH - 0.12),
      /* ฐาน: แผ่นในระนาบ xy หนาตาม z แล้วพลิกนอน (หน้าบนหันขึ้น +y) · ฝา: ตั้งตามแกน y หนาไปทาง −z */
      base: slab(W, D, BT).rotateX(-Math.PI / 2).translate(0, BT / 2, 0),
      lid: slab(W, LH, LT).translate(0, LH / 2, 0),
    }),
    [],
  )
  useEffect(
    () => () => {
      for (const g of Object.values(geo)) g.dispose()
      for (const m of Object.values(mats)) m.dispose()
      tex.screen.tex.dispose()
      tex.keys.tex.dispose()
      tex.stickers.tex.dispose()
    },
    [geo, mats, tex],
  )

  const RAD = Math.PI / 180
  const top = BT / 2 + 0.002
  return (
    <group {...props}>
      {/* ฐาน */}
      <mesh geometry={geo.base} material={mats.alu} />
      <mesh geometry={geo.keys} material={mats.keys} position={[0, top, -D * 0.12]} rotation={[-Math.PI / 2, 0, 0]} />
      <mesh geometry={geo.pad} material={mats.pad} position={[0, top, D * 0.28]} rotation={[-Math.PI / 2, 0, 0]} />
      <mesh geometry={geo.hinge} material={mats.dark} position={[0, BT / 2, -D / 2 + 0.03]} />
      {/* ฝาจอ: บานพับขอบหลังของฐาน · เปิด = เอนหลัง LID_TILT · ปิด = พับ 90° ลงนอนทับฐาน (หลังฝาหันขึ้น) */}
      <group position={[0, BT / 2, -D / 2 + 0.03]} rotation={[closed ? Math.PI / 2 : -LID_TILT * RAD, 0, 0]}>
        <mesh geometry={geo.lid} material={mats.alu} />
        <mesh geometry={geo.bezel} material={mats.dark} position={[0, LH / 2, 0.001]} />
        <mesh geometry={geo.screen} material={mats.screen} position={[0, LH / 2 + BEZEL * 0.2, 0.002]} />
        {/* หลังฝา: หมุน x 180° = หน้าหันหลังฝา และหัวภาพชี้ลงฝั่งบานพับ — พับฝาแล้วอ่านตรงจากหน้าเครื่อง */}
        <mesh geometry={geo.stickers} material={mats.stickers} position={[0, LH / 2, -LT - 0.003]} rotation={[Math.PI, 0, 0]} />
      </group>
    </group>
  )
}
