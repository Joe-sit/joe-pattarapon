import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { clamp } from '@/joespresso/scene/utils'
import { REEL_IMAGES } from '@/sections/hero/showReel'
import { WORKS } from '@/sections/hero/WorksGallery'

/**
 * การ์ดผลงานไล่เป็นแนวโค้งตามขอบขวาของจอ — sneak peek ของ selected work
 * (Joe 2026-12-20 ภาพอ้างอิงการ์ดกระจกสีหนา ๆ เรียงไล่ลงเป็นโค้ง "ลองเอา headline ออกไปก่อนแล้วขอบขวาทำ sneak peak work แบบนี้")
 *
 * ทรง/ท่าจากภาพอ้างอิง (ไม่ได้เอาไอคอน/ข้อความของภาพมา): แผ่นสี่เหลี่ยมมุมมนหนา ขอบลบมนสว่างกว่าหน้า ผิวมันมีเงาสะท้อน
 * หันหน้าไปทางซ้ายเห็นสันขวา/ล่าง · เรียงจากบนขวาโค้งเข้าทางซ้ายตรงกลางแล้วกลับไปล่างขวา ใบล่างอยู่หน้า ล้นขอบจอ
 * เนื้อหาเป็นงานจริง: ปกงาน (REEL_IMAGES ฉบับย่อ ด่านโหลดดึงไว้แล้ว) + ชื่องานและหมวดจาก WORKS (ลำดับเดียวกัน ใหม่สุดก่อน)
 * สีการ์ดไล่ ม่วง → คราม → น้ำเงิน → ส้ม → เขียว → เขียวน้ำทะเล (สีละใบ เพื่อแยกงาน ไม่ได้มีความหมายต่อหมวด)
 * เมาส์ชี้ใบไหน ใบนั้นเลื่อนออกทางซ้าย + ยกเข้าหากล้อง (หน่วง) · ยังไม่มีหน้า Work จึงยังไม่รับคลิก
 * หน่วย: การ์ดสูง H · วางด้วยพิกัดจอ (ScreenPlace ค่า wk*)
 */

const N = 6
const W = 1
const H = 1.12
const R = 0.12
const DEPTH = 0.1
const BEVEL = 0.035
const FRONT = DEPTH / 2 + BEVEL + 0.003
const COLORS = ['#a23cf0', '#7a34f2', '#3b34d8', '#f0841f', '#2fb54c', '#1f9fae']
const IMG_W = 0.84
const IMG_H = 0.46
const TXT_H = 0.34

function roundRect(sh, x0, y0, x1, y1, r) {
  sh.moveTo(x0 + r, y0)
  sh.lineTo(x1 - r, y0)
  sh.quadraticCurveTo(x1, y0, x1, y0 + r)
  sh.lineTo(x1, y1 - r)
  sh.quadraticCurveTo(x1, y1, x1 - r, y1)
  sh.lineTo(x0 + r, y1)
  sh.quadraticCurveTo(x0, y1, x0, y1 - r)
  sh.lineTo(x0, y0 + r)
  sh.quadraticCurveTo(x0, y0, x0 + r, y0)
  return sh
}

/** แผ่นการ์ด (ใช้ร่วมทุกใบ) · สีจุดยอดเป็นแสงไล่: มุมซ้ายบนสว่าง → ขวาล่างเข้ม (คูณกับสีวัสดุของแต่ละใบ) */
function cardGeometry() {
  const sh = roundRect(new THREE.Shape(), -W / 2 + BEVEL, -H / 2 + BEVEL, W / 2 - BEVEL, H / 2 - BEVEL, R)
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth: DEPTH,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 5,
    curveSegments: 12,
  })
  geo.translate(0, 0, -DEPTH / 2)
  const p = geo.getAttribute('position')
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i += 1) {
    const d = clamp((p.getX(i) / W - p.getY(i) / H + 1) / 2, 0, 1)
    const s = 1.12 - 0.36 * d
    col.set([s, s, s], i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return geo
}

/** หน้ากากมุมมนของรูปปก (alphaMap อ่านช่องเขียว) */
function maskTexture() {
  const c = document.createElement('canvas')
  c.width = 368
  c.height = 200
  const g = c.getContext('2d')
  g.fillStyle = '#000'
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = '#fff'
  g.beginPath()
  g.roundRect(0, 0, c.width, c.height, 22)
  g.fill()
  return new THREE.CanvasTexture(c)
}

/** ป้ายใต้รูป: หมวด (จาง) + ชื่องาน (หนา ตัดสองบรรทัด) ตัวขาว ชิดซ้าย */
function drawLabel(c, work) {
  const g = c.getContext('2d')
  const w = c.width
  const h = c.height
  g.clearRect(0, 0, w, h)
  g.fillStyle = 'rgba(255,255,255,0.72)'
  g.font = `700 ${Math.round(h * 0.15)}px "Open Runde", system-ui, sans-serif`
  g.textBaseline = 'alphabetic'
  g.fillText(work.category, 0, h * 0.2)
  g.fillStyle = '#ffffff'
  const size = Math.round(h * 0.25)
  g.font = `700 ${size}px "Open Runde", system-ui, sans-serif`
  const words = work.name.split(' ')
  const lines = []
  let cur = ''
  for (const word of words) {
    const next = cur ? `${cur} ${word}` : word
    if (g.measureText(next).width > w && cur) {
      lines.push(cur)
      cur = word
    } else cur = next
  }
  if (cur) lines.push(cur)
  if (lines.length > 2) {
    lines.length = 2
    lines[1] = `${lines[1].replace(/\s+\S*$/, '')}…`
  }
  lines.forEach((l, i) => g.fillText(l, 0, h * 0.52 + i * size * 1.12))
}

/** ตำแหน่ง/มุมพักของใบที่ i (0 บนสุด) — โค้งเข้าซ้ายตรงกลาง ใบล่างอยู่หน้า เอียงมากขึ้นไล่ลงมา */
function restOf(i) {
  const t = i / (N - 1)
  return {
    x: 0.25 - 0.85 * Math.sin(Math.PI * t),
    y: 2 - 4 * t,
    z: 0.5 * t,
    rz: ((-8 - 22 * t) * Math.PI) / 180,
  }
}
/**
 * หันหน้าไปทางซ้ายมาก (−68°): ชุดนี้อยู่ริมขวาของจอ กล้องมองเฉียงมาจากซ้ายราว 40° — หันน้อยกว่านี้จะเห็นสันซ้ายแทนสันขวา
 * สุทธิเทียบแนวสายตาจึงหันซ้ายราว 28° เห็นสันขวา/ล่างแบบภาพอ้างอิง
 */
const RX = (-14 * Math.PI) / 180
const RY = (-68 * Math.PI) / 180

export function WorkStack({ peek = 0.3, ...props }) {
  const covers = useTexture(REEL_IMAGES.slice(0, N))
  const hover = useRef(-1)
  const amt = useRef(Array.from({ length: N }, () => 0))
  const cards = useRef([])

  const res = useMemo(() => {
    for (const m of covers) {
      m.colorSpace = THREE.SRGBColorSpace
      m.anisotropy = 8
      m.needsUpdate = true
    }
    const geo = cardGeometry()
    const mask = maskTexture()
    const img = new THREE.PlaneGeometry(IMG_W, IMG_H)
    const txt = new THREE.PlaneGeometry(IMG_W, TXT_H)
    const items = COLORS.map((hex, i) => {
      const color = new THREE.Color(hex)
      const rim = color.clone().lerp(new THREE.Color('#ffffff'), 0.45)
      const face = new THREE.MeshPhysicalMaterial({
        color,
        vertexColors: true,
        roughness: 0.22,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
        emissive: color,
        emissiveIntensity: 0.18,
      })
      const side = new THREE.MeshPhysicalMaterial({ color: rim, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1, emissive: rim, emissiveIntensity: 0.22 })
      const cover = new THREE.MeshStandardMaterial({
        map: covers[i],
        alphaMap: mask,
        alphaTest: 0.5,
        roughness: 0.45,
        emissive: '#ffffff',
        emissiveMap: covers[i],
        emissiveIntensity: 0.3,
      })
      const canvas = document.createElement('canvas')
      canvas.width = 512
      canvas.height = Math.round((512 * TXT_H) / IMG_W)
      drawLabel(canvas, WORKS[i])
      const labelTex = new THREE.CanvasTexture(canvas)
      labelTex.colorSpace = THREE.SRGBColorSpace
      labelTex.anisotropy = 8
      const label = new THREE.MeshBasicMaterial({ map: labelTex, transparent: true, depthWrite: false })
      return { face, side, cover, canvas, labelTex, label }
    })
    return { geo, mask, img, txt, items }
  }, [covers])

  /* ฟอนต์ของหน้าอาจยังมาไม่ถึงตอน mount — วาดป้ายใหม่เมื่อ Open Runde พร้อม */
  useEffect(() => {
    let alive = true
    void document.fonts?.load('700 48px "Open Runde"').then(() => {
      if (!alive) return
      res.items.forEach((it, i) => {
        drawLabel(it.canvas, WORKS[i])
        it.labelTex.needsUpdate = true
      })
    })
    return () => {
      alive = false
    }
  }, [res])

  useEffect(
    () => () => {
      for (const g of [res.geo, res.img, res.txt]) g.dispose()
      res.mask.dispose()
      for (const it of res.items) {
        for (const m of [it.face, it.side, it.cover, it.label]) m.dispose()
        it.labelTex.dispose()
      }
    },
    [res],
  )

  useFrame((_, dt) => {
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 10)
    for (let i = 0; i < N; i += 1) {
      const o = cards.current[i]
      if (!o) continue
      amt.current[i] += ((hover.current === i ? 1 : 0) - amt.current[i]) * k
      const a = amt.current[i]
      const r = restOf(i)
      o.position.set(r.x - a * peek, r.y + a * 0.06, r.z + a * peek * 0.8)
    }
  })

  return (
    <group {...props}>
      {res.items.map((it, i) => {
        const r = restOf(i)
        return (
          <group
            key={WORKS[i].name}
            ref={(o) => {
              cards.current[i] = o
            }}
            position={[r.x, r.y, r.z]}
            rotation={[RX, RY, r.rz]}
            onPointerOver={(e) => {
              e.stopPropagation()
              hover.current = i
            }}
            onPointerOut={() => {
              if (hover.current === i) hover.current = -1
            }}
          >
            <mesh geometry={res.geo} material={[it.face, it.side]} />
            <mesh geometry={res.img} material={it.cover} position={[0, H / 2 - 0.07 - IMG_H / 2, FRONT]} />
            <mesh geometry={res.txt} material={it.label} position={[0, -H / 2 + 0.06 + TXT_H / 2, FRONT]} />
          </group>
        )
      })}
    </group>
  )
}
