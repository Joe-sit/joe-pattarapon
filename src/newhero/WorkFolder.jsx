import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { REEL_IMAGES } from '@/sections/hero/showReel'

/**
 * แฟ้มผลงาน — การ์ดปกงานจริงโผล่ขอบบนออกจากแฟ้ม (sneak peek ของ selected work)
 * (Joe 2026-12-20 "อยากได้ object ลอย sneak peek ถึง selected work" → เลือก "ทำแฟ้มการ์ดผลงาน")
 *
 * แผ่นหลังมีหูแฟ้ม (สีม่วงฟ้าเข้มกว่า) · การ์ดสามใบเสียบกางนิด ๆ · กระเป๋าหน้าเอนออกนิดให้เห็นช่อง ผิวไล่ขาว → ม่วงอ่อน
 * มีคำ Selected work — โทนเดียวกับกระดาษ wireframe/ลูกศรกระจกฝ้า (ชุดของเครื่องมือ UI)
 * การ์ด = ปกงานจริงสามชิ้นล่าสุด (REEL_IMAGES ลำดับเดียวกับ WORKS ใหม่สุดก่อน · ด่านโหลดดึงไว้แล้ว) ใบหน้าสุด = ใหม่สุด
 * เมาส์ชี้ = การ์ดยกขึ้นและกางออกอีก (หน่วง) · ยังไม่มีหน้า Work (ปุ่ม Work ในแถบบนก็ยังไม่ลิงก์) จึงยังไม่รับคลิก
 * หน่วย: แผ่นหลังสูง 1 · วางด้วยพิกัดจอ (ScreenPlace ค่า wf*)
 */

const FW = 1.3
const R = 0.06
const POCKET_H = 0.64
/** มุมเอนของกระเป๋าหน้า (เรเดียน) — ขอบบนยื่นออกจากแผ่นหลัง เห็นช่องที่การ์ดเสียบ */
const POCKET_LEAN = 0.12
const CARD_W = 0.94
const CARD_H = 0.56
const IMG_W = 0.88
const IMG_H = 0.478
/** ใบหลัง → ใบหน้า: x · y · z · เอียง (องศา) · ปก (ดัชนีใน REEL_IMAGES) */
const CARDS = [
  { x: -0.17, y: 0.16, z: 0.04, rz: 7, img: 2 },
  { x: 0.0, y: 0.2, z: 0.075, rz: -2, img: 1 },
  { x: 0.17, y: 0.15, z: 0.11, rz: -8, img: 0 },
]
const COVERS = CARDS.map((c) => REEL_IMAGES[c.img])
const BACK = '#a9b4ec'
const SIDE = '#c2caf2'
const INK = '#4b5a7d'
const EXTRUDE = { depth: 0.012, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 10 }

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

/** แผ่นหลัง: สี่เหลี่ยมมุมมน + หูแฟ้มซ้ายบน (ขอบขวาของหูลาดโค้ง) */
function backShape() {
  const x0 = -FW / 2
  const x1 = FW / 2
  const sh = new THREE.Shape()
  sh.moveTo(x0 + R, -0.5)
  sh.lineTo(x1 - R, -0.5)
  sh.quadraticCurveTo(x1, -0.5, x1, -0.5 + R)
  sh.lineTo(x1, 0.5 - R)
  sh.quadraticCurveTo(x1, 0.5, x1 - R, 0.5)
  sh.lineTo(-0.1, 0.5)
  sh.bezierCurveTo(-0.15, 0.5, -0.16, 0.58, -0.22, 0.58)
  sh.lineTo(x0 + R, 0.58)
  sh.quadraticCurveTo(x0, 0.58, x0, 0.58 - R)
  sh.lineTo(x0, -0.5 + R)
  sh.quadraticCurveTo(x0, -0.5, x0 + R, -0.5)
  return sh
}

/** ผิวกระเป๋าหน้า: ไล่ขาว (บนขวา) → ม่วงอ่อน (ล่างซ้าย) + คำ Selected work มุมล่างซ้าย */
function pocketCanvas() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = Math.round((1024 * POCKET_H) / FW)
  return c
}
function drawPocket(c) {
  const g = c.getContext('2d')
  const W = c.width
  const H = c.height
  const grad = g.createLinearGradient(W, 0, 0, H)
  grad.addColorStop(0, '#ffffff')
  grad.addColorStop(0.6, '#eef1fe')
  grad.addColorStop(1, '#d3dbf8')
  g.fillStyle = grad
  g.fillRect(0, 0, W, H)
  g.fillStyle = INK
  g.font = `700 ${Math.round(H * 0.15)}px "Open Runde", system-ui, sans-serif`
  g.textBaseline = 'alphabetic'
  g.fillText('Selected work', W * 0.07, H * 0.84)
}

/** ภาพปกพอดีกรอบแบบ cover (ตัดส่วนเกินกลางภาพ) — ปรับ uv ของระนาบเอง ไม่แตะเท็กซ์เจอร์ที่แชร์กับที่อื่น */
function coverPlane(tex) {
  const geo = new THREE.PlaneGeometry(IMG_W, IMG_H)
  const img = tex.image
  const ta = img && img.width && img.height ? img.width / img.height : IMG_W / IMG_H
  const pa = IMG_W / IMG_H
  let su = 1
  let sv = 1
  if (ta > pa) su = pa / ta
  else sv = ta / pa
  const uv = geo.getAttribute('uv')
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * su, 0.5 + (uv.getY(i) - 0.5) * sv)
  }
  return geo
}

const ease = (cur, to, k) => cur + (to - cur) * k

export function WorkFolder({ lift = 0.14, ...props }) {
  const maps = useTexture(COVERS)
  const hover = useRef(0)
  const amt = useRef(0)
  const cards = useRef([])

  const res = useMemo(() => {
    for (const m of maps) {
      m.colorSpace = THREE.SRGBColorSpace
      m.anisotropy = 8
      m.needsUpdate = true
    }
    const back = new THREE.ExtrudeGeometry(backShape(), { ...EXTRUDE, depth: 0.02 })
    const pocketShape = roundRect(new THREE.Shape(), -FW / 2, 0, FW / 2, POCKET_H, R)
    const pocket = new THREE.ExtrudeGeometry(pocketShape, { ...EXTRUDE, depth: 0.02 })
    const frame = new THREE.ExtrudeGeometry(roundRect(new THREE.Shape(), -CARD_W / 2, -CARD_H / 2, CARD_W / 2, CARD_H / 2, 0.035), EXTRUDE)
    frame.translate(0, 0, -0.006)
    const imgs = maps.map((m) => coverPlane(m))
    const canvas = pocketCanvas()
    drawPocket(canvas)
    const pocketTex = new THREE.CanvasTexture(canvas)
    pocketTex.colorSpace = THREE.SRGBColorSpace
    /* uv ของหน้า extrude = พิกัดรูปทรง (x −FW/2..FW/2, y 0..POCKET_H) → ยืดให้เต็ม 0..1 */
    pocketTex.repeat.set(1 / FW, 1 / POCKET_H)
    pocketTex.offset.set(0.5, 0)
    const backMat = new THREE.MeshStandardMaterial({ color: BACK, roughness: 0.45 })
    const pocketFace = new THREE.MeshStandardMaterial({ map: pocketTex, emissive: '#ffffff', emissiveMap: pocketTex, emissiveIntensity: 0.2, roughness: 0.5 })
    const pocketSide = new THREE.MeshStandardMaterial({ color: SIDE, roughness: 0.5 })
    const frameMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.12, roughness: 0.55 })
    const imgMats = maps.map((m) => new THREE.MeshStandardMaterial({ map: m, emissive: '#ffffff', emissiveMap: m, emissiveIntensity: 0.25, roughness: 0.5 }))
    return { back, pocket, frame, imgs, canvas, pocketTex, backMat, pocketFace, pocketSide, frameMat, imgMats }
  }, [maps])

  /* ฟอนต์ของหน้าอาจยังมาไม่ถึงตอน mount — วาดคำบนกระเป๋าใหม่เมื่อ Open Runde พร้อม */
  useEffect(() => {
    let alive = true
    void document.fonts?.load('700 48px "Open Runde"').then(() => {
      if (!alive) return
      drawPocket(res.canvas)
      res.pocketTex.needsUpdate = true
    })
    return () => {
      alive = false
    }
  }, [res])

  useEffect(
    () => () => {
      for (const g of [res.back, res.pocket, res.frame, ...res.imgs]) g.dispose()
      for (const m of [res.backMat, res.pocketFace, res.pocketSide, res.frameMat, ...res.imgMats]) m.dispose()
      res.pocketTex.dispose()
    },
    [res],
  )

  useFrame((_, dt) => {
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 9)
    amt.current = ease(amt.current, hover.current, k)
    const a = amt.current
    for (let i = 0; i < CARDS.length; i += 1) {
      const o = cards.current[i]
      if (!o) continue
      const c = CARDS[i]
      o.position.y = c.y + a * lift * (1 + 0.25 * i)
      o.position.x = c.x * (1 + a * 0.35)
      o.rotation.z = ((c.rz * (1 + a * 0.5)) * Math.PI) / 180
    }
  })

  return (
    <group
      {...props}
      onPointerOver={(e) => {
        e.stopPropagation()
        hover.current = 1
      }}
      onPointerOut={() => {
        hover.current = 0
      }}
    >
      <mesh geometry={res.back} material={res.backMat} position={[0, 0, -0.03]} />
      {CARDS.map((c, i) => (
        <group
          key={c.img}
          ref={(o) => {
            cards.current[i] = o
          }}
          position={[c.x, c.y, c.z]}
          rotation={[0, 0, (c.rz * Math.PI) / 180]}
        >
          <mesh geometry={res.frame} material={res.frameMat} />
          <mesh geometry={res.imgs[i]} material={res.imgMats[i]} position={[0, 0, 0.021]} />
        </group>
      ))}
      <group position={[0, -0.5, 0.17]} rotation={[POCKET_LEAN, 0, 0]}>
        <mesh geometry={res.pocket} material={[res.pocketFace, res.pocketSide]} />
      </group>
    </group>
  )
}
