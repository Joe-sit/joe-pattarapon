import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { FontLoader, type Font } from 'three/examples/jsm/loaders/FontLoader.js'
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import * as THREE from 'three'
import { WarmShaders } from '@/lib/WarmShaders'
import { introSince } from '@/newhero/intro'
import { getTuner } from '@/newhero/tuner'

/**
 * หัวเรื่อง 3D ของจอแรก: "UI" ตัวอ้วนอัดขึ้นรูป → พลิกเป็น "UX" · ป้าย "Designer" ห้อยใต้ตัวอักษรด้วยเชือกสองเส้น
 * (Joe 2026-12-19 ภาพอ้างอิงตัว UI 3D ไล่สีเขียว→เหลือง→ขาว "ทำ headline นี้ 3D และให้มันเปลี่ยน UI -> UX และห้อย Designer")
 *
 * แคนวาสของตัวเอง (โปร่ง ซ้อนบนฉาก hero) วางด้วย CSS ในคอลัมน์ขวา — ผังตามจอได้ด้วย HTML ไม่ต้องคิดกรอบภาพของกล้องฉาก
 * วาดตามสั่ง (demand): ขอเฟรมเฉพาะตอนโผล่/พลิก/ป้ายแกว่ง · ค้าง = ไม่วาด
 *
 * ตัวอักษร: ฟอนต์ Momo Trust Display (typeface JSON ชุดเดียวกับหัวเรื่อง 3D เดิม) · หน้าไล่สีตามจุดยอด (vertex color)
 * ในกรอบของทั้งคำ ไล่จากมุมซ้ายบน (เขียว) ลงขวาล่าง (ขาว) ต่อเนื่องข้ามตัว · แรเงาแบบหัวเรื่อง 3D เดิม (ดู ALBEDO)
 * ตัวที่สอง = การ์ดพลิก: I ด้านหน้า X ด้านหลัง (หมุนไว้ 180°) หมุนทั้งคู่รอบแกนตั้ง → เห็นสันตัวอักษรตอนพลิก
 */

const FONT_URL = '/fonts/momo-trust-display.json'
/**
 * ขนาดตัวอักษร · ความหนา · ขอบมน (หน่วยฉาก) — สัดส่วนเดียวกับหัวเรื่อง 3D เดิม (tuner hlDepth/hlBevT/hlBevS เป็นหน่วย em)
 * หนา 0.42 em · ขอบหนา 0.035 em · ขอบกว้าง 0.05 em
 */
const SIZE = 1.6
const DEPTH = 0.42 * SIZE
const BEVEL_T = 0.035 * SIZE
const BEVEL_S = 0.05 * SIZE
/**
 * แรเงาแบบหัวเรื่อง 3D เดิม (Joe "shading เอาให้เหมือน headline bring your idea to life อันก่อน"):
 * วัสดุด้าน ไม่ผ่านตัวแมปโทน ไม่รับ env · ความสว่างเนื้อ 0.64 = ด้านหน้าที่รับแสงเต็ม (~1.56 เท่า) ได้สีไฟล์พอดี
 * ด้านข้าง/ล่างได้แสงน้อยกว่าจึงไล่เงาเอง · ไฟชุดเดียวกับ Headline3DField (ambient 1.35 + key 1.75 + fill 0.6)
 */
/** ในฉาก hero ไฟอ่อนกว่าชุดของหัวเรื่องเดิม — 0.64 ออกเทา · ดันขึ้นให้ด้านหน้าขาวจริง ด้านข้างยังไล่เงาเอง */
const ALBEDO = 0.95
const ROUGH = 0.32
/** ไล่สีหน้าตัวอักษร: [ตำแหน่ง 0..1 จากซ้ายบนไปขวาล่าง, สี] — จากภาพอ้างอิง */
/* ขาวล้วน (Joe 2026-12-19 "เอาสีขาวนะ headline") — แบบหัวเรื่อง 3D เดิม · ชุดไล่สีเดิม: #14b456 → #b4e535 → #eef48e → #ffffff */
const STOPS: [number, string][] = [
  [0, '#ffffff'],
  [1, '#ffffff'],
]
const ORANGE = '#ff6a1a'
const INK = '#ffffff'
/** จังหวะ: ค้าง UI · พลิก · ค้าง UX (นานกว่า — คำที่อยากให้จำ) · พลิกกลับ (วินาที) */
const HOLD_UI = 1.8
const FLIP = 0.7
const HOLD_UX = 3.4
const CYCLE = HOLD_UI + FLIP + HOLD_UX + FLIP
/** ท่าเอียงของทั้งคำ (เรเดียน) — ด้านขวาถอยลึก เห็นสันซ้ายแบบภาพอ้างอิง */
const TILT: [number, number, number] = [0.14, -0.42, 0.02]

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/** ตัวอักษรหนึ่งตัว: ศูนย์กลางแนวนอนที่ x = 0 · เส้นฐานที่ y = 0 · ความหนากึ่งกลางที่ z = 0 */
function glyph(font: Font, ch: string) {
  const g = new TextGeometry(ch, {
    font,
    size: SIZE,
    depth: DEPTH,
    curveSegments: 12,
    bevelEnabled: true,
    bevelThickness: BEVEL_T,
    bevelSize: BEVEL_S,
    bevelSegments: 2,
  })
  g.computeBoundingBox()
  const b = g.boundingBox as THREE.Box3
  g.translate(-(b.min.x + b.max.x) / 2, 0, -DEPTH / 2)
  g.computeBoundingBox()
  return g
}

/**
 * ไล่สีตามจุดยอดในกรอบของทั้งคำ — ox = ตำแหน่งตัวนี้ในคำ · W/H = กว้าง/สูงของทั้งคำ
 * t = 0 มุมซ้ายบน → 1 มุมขวาล่าง (น้ำหนักแนวตั้งมากกว่า แบบภาพอ้างอิง)
 */
function paint(g: THREE.BufferGeometry, ox: number, W: number, H: number) {
  const pos = g.getAttribute('position')
  const col = new Float32Array(pos.count * 3)
  const stops = STOPS.map(([t, c]) => [t, new THREE.Color(c)] as const)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i += 1) {
    const x = (pos.getX(i) + ox) / W + 0.5
    const y = pos.getY(i) / H
    const t = clamp01(0.68 * (1 - y) + 0.32 * x)
    let k = 0
    while (k < stops.length - 2 && t > stops[k + 1][0]) k += 1
    const [t0, c0] = stops[k]
    const [t1, c1] = stops[k + 1]
    c.copy(c0).lerp(c1, clamp01((t - t0) / Math.max(1e-6, t1 - t0)))
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
}

/** ป้าย Designer: แผ่นมนส้ม · ตัวหนังสือวาดลงผ้าใบด้วยฟอนต์ของหน้า (Open Runde) */
function signTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  const draw = () => {
    const g = canvas.getContext('2d')
    if (!g) return
    g.clearRect(0, 0, canvas.width, canvas.height)
    g.fillStyle = ORANGE
    g.fillRect(0, 0, canvas.width, canvas.height)
    g.fillStyle = INK
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '700 150px "Open Runde", system-ui, sans-serif'
    g.fillText('Designer', canvas.width / 2, canvas.height / 2 + 8)
    tex.needsUpdate = true
  }
  draw()
  return { tex, draw }
}

/**
 * ตัวคำ UI/UX + ป้าย Designer — ใช้ได้ทั้งในแคนวาสของตัวเอง (UXHeadline) และในฉาก hero (newhero/NewHeroScene)
 * pop = ท่าเด้งขยายของตัวเอง · ในฉาก hero ปิด (Appear ของฉากเป็นคนพาโผล่ ท่าเดียวกับของชิ้นอื่น)
 */
export function UXWord({ live = true, pop = true }: { live?: boolean; pop?: boolean }) {
  const font = useLoader(FontLoader, FONT_URL)
  const invalidate = useThree((s) => s.invalidate)
  /** แคนวาสวาดตามสั่งเท่านั้นที่ต้องนัดเฟรมเอง — ฉาก hero วาดทุกเฟรมอยู่แล้ว (นัดทุกเฟรม = setTimeout ล้น) */
  const demand = useThree((s) => s.frameloop) === 'demand'

  const parts = useMemo(() => {
    const U = glyph(font, 'U')
    const I = glyph(font, 'I')
    const X = glyph(font, 'X')
    const w = (g: THREE.BufferGeometry) => {
      const b = g.boundingBox as THREE.Box3
      return b.max.x - b.min.x
    }
    const gap = SIZE * 0.06
    const slot = Math.max(w(I), w(X))
    const W = w(U) + gap + slot
    const H = Math.max(...[U, I, X].map((g) => (g.boundingBox as THREE.Box3).max.y))
    /* ทั้งคำอยู่กลาง x = 0: U ซ้าย ช่องพลิกขวา */
    const uX = -W / 2 + w(U) / 2
    const fX = W / 2 - slot / 2
    paint(U, uX, W, H)
    paint(I, fX, W, H)
    /* X อยู่ด้านหลังการ์ด (หมุน 180° รอบแกนตั้ง) — ไล่สีในท่าที่หันมาหน้าแล้ว x จึงกลับด้าน */
    X.rotateY(Math.PI)
    const xPos = X.getAttribute('position')
    for (let i = 0; i < xPos.count; i += 1) xPos.setX(i, -xPos.getX(i))
    paint(X, fX, W, H)
    for (let i = 0; i < xPos.count; i += 1) xPos.setX(i, -xPos.getX(i))
    xPos.needsUpdate = true
    return { U, I, X, W, H, uX, fX, slot }
  }, [font])

  const sign = useMemo(() => {
    const t = signTexture()
    const w = parts.W * 0.92
    const h = SIZE * 0.36
    const body = new RoundedBoxGeometry(w, h, 0.07, 4, 0.05)
    const face = new THREE.PlaneGeometry(w - 0.02, h - 0.02)
    const rope = new THREE.CylinderGeometry(0.012, 0.012, 1, 8)
    return { ...t, w, h, body, face, rope }
  }, [parts])
  useEffect(() => {
    let alive = true
    document.fonts?.load('700 40px "Open Runde"').then(() => alive && (sign.draw(), invalidate()), () => {})
    return () => {
      alive = false
    }
  }, [sign, invalidate])

  const mats = useMemo(
    () => ({
      /* หน้า+ข้างวัสดุเดียวกัน (แบบหัวเรื่องเดิม) — สีไล่จากจุดยอด × ความสว่างเนื้อ ALBEDO */
      face: new THREE.MeshStandardMaterial({
        vertexColors: true,
        color: new THREE.Color().setScalar(ALBEDO),
        roughness: ROUGH,
        metalness: 0,
        envMapIntensity: 0,
        toneMapped: false,
      }),
      sign: new THREE.MeshStandardMaterial({
        color: new THREE.Color(ORANGE).multiplyScalar(ALBEDO),
        roughness: ROUGH,
        envMapIntensity: 0,
        toneMapped: false,
      }),
      signFace: new THREE.MeshBasicMaterial({ map: sign.tex, toneMapped: false }),
      rope: new THREE.MeshStandardMaterial({ color: '#1d2433', roughness: 0.6, toneMapped: false }),
    }),
    [sign],
  )
  useEffect(
    () => () => {
      for (const g of [parts.U, parts.I, parts.X, sign.body, sign.face, sign.rope]) g.dispose()
      sign.tex.dispose()
      for (const m of Object.values(mats)) m.dispose()
    },
    [parts, sign, mats],
  )

  const flip = useRef<THREE.Group>(null)
  /** ตัวหน้า/หลังของการ์ดพลิก — ซ่อนตัวที่หันหลังอยู่ (X กว้างกว่า I จะโผล่เป็น X กลับด้านรอบตัว I) */
  const front = useRef<THREE.Mesh>(null)
  const back = useRef<THREE.Mesh>(null)
  const signG = useRef<THREE.Group>(null)
  const word = useRef<THREE.Group>(null)
  /** เวลาเริ่มโชว์ (วินาทีของนาฬิกาแคนวาส) · ป้าย: มุมแกว่ง + ความเร็ว (สปริงหน่วง) · มุมพลิกก่อนหน้า (ไว้ส่งแรงให้ป้าย) */
  const st = useRef({ born: -1, swing: 0, swingV: 0, lastFlip: 0 })
  /** live ล่าสุด — useFrame อ่านจาก ref ไม่ใช่จาก closure ของ render */
  const liveRef = useRef(live)
  liveRef.current = live

  useEffect(() => {
    if (live) invalidate()
  }, [live, invalidate])

  useFrame(({ clock }, dt) => {
    const s = st.current
    const now = clock.elapsedTime
    if (!liveRef.current || !word.current || !flip.current || !signG.current) return
    if (s.born < 0) s.born = now
    const age = now - s.born
    let moving = false
    /* โผล่: ทั้งคำเด้งขยายจากเล็ก (0.9 วิ) */
    const pp = pop ? clamp01(age / 0.9) : 1
    const k = pp < 1 ? 1 - (1 - pp) ** 3 * Math.cos(pp * 7) : 1
    word.current.scale.setScalar(Math.max(0.001, k))
    if (pp < 1) moving = true
    /* พลิก I ⇄ X ตามรอบ — เริ่มนับหลังโผล่เสร็จ */
    const c = Math.max(0, age - 0.9) % CYCLE
    let f: number
    if (c < HOLD_UI) f = 0
    else if (c < HOLD_UI + FLIP) {
      f = ease((c - HOLD_UI) / FLIP)
      moving = true
    } else if (c < HOLD_UI + FLIP + HOLD_UX) f = 1
    else {
      f = 1 - ease((c - HOLD_UI - FLIP - HOLD_UX) / FLIP)
      moving = true
    }
    const ang = f * Math.PI
    flip.current.rotation.y = ang
    if (front.current) front.current.visible = ang < Math.PI / 2
    if (back.current) back.current.visible = ang >= Math.PI / 2
    /* ป้ายแกว่ง: ได้แรงจากความเร็วการพลิก แล้วสปริงหน่วงกลับนิ่ง */
    const d = Math.min(dt, 1 / 30)
    const kick = (ang - s.lastFlip) / Math.max(1e-4, d)
    s.lastFlip = ang
    s.swingV += (-34 * s.swing - 2.6 * s.swingV + kick * 0.9) * d
    s.swing += s.swingV * d
    signG.current.rotation.x = s.swing * 0.5
    signG.current.rotation.z = s.swing * 0.22
    if (Math.abs(s.swing) > 1e-3 || Math.abs(s.swingV) > 1e-3) moving = true
    if (moving) invalidate()
    else {
      /* ค้าง: ขอเฟรมถัดไปตอนถึงคิวพลิกครั้งหน้า */
      const next = c < HOLD_UI ? HOLD_UI - c : c < HOLD_UI + FLIP + HOLD_UX ? HOLD_UI + FLIP + HOLD_UX - c : 0
      if (demand) window.setTimeout(() => invalidate(), Math.max(16, next * 1000))
    }
  })

  const ropeLen = SIZE * 0.32
  const ropeX = parts.W * 0.3
  const capY = -ropeLen

  return (
    <group rotation={TILT}>
      <group ref={word} scale={pop ? 0.001 : 1}>
        <group position={[0, -parts.H / 2 + SIZE * 0.12, 0]}>
          <mesh geometry={parts.U} material={mats.face} position={[parts.uX, 0, 0]} />
          <group ref={flip} position={[parts.fX, 0, 0]}>
            <mesh ref={front} geometry={parts.I} material={mats.face} />
            <mesh ref={back} geometry={parts.X} material={mats.face} visible={false} />
          </group>
          {/* ป้าย Designer ห้อยใต้ตัวอักษร — จุดแขวนอยู่ใต้กึ่งกลางคำ ไม่หมุนตามการพลิก */}
          <group ref={signG} position={[0, -BEVEL_T, 0]}>
            {[-ropeX, ropeX].map((x) => (
              <mesh key={x} geometry={sign.rope} material={mats.rope} position={[x, -ropeLen / 2, 0]} scale={[1, ropeLen, 1]} />
            ))}
            <group position={[0, capY - sign.h / 2, 0]}>
              <mesh geometry={sign.body} material={mats.sign} />
              <mesh geometry={sign.face} material={mats.signFace} position={[0, 0, 0.0375]} />
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}

/**
 * ถึงคิวโชว์เมื่ออินโทรของฉากจบ (+ hlAfter ของแผงจูน ชุดเดียวกับหัวเรื่อง 3D เดิม) · ทางออกสำรอง 9 วิ
 */
function useShowAfterIntro() {
  const [live, setLive] = useState(false)
  useEffect(() => {
    let raf = 0
    const go = () => setLive(true)
    const tick = () => {
      if (getTuner().intro < 0.5 || introSince() >= getTuner().hlAfter) return go()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    const bail = window.setTimeout(go, 9000)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(bail)
    }
  }, [])
  return live
}

export function UXHeadline({ className = '' }: { className?: string }) {
  const live = useShowAfterIntro()
  return (
    <div className={className} aria-hidden>
      <Canvas
        frameloop="demand"
        dpr={[1, 1.75]}
        camera={{ position: [0, 0, 7.5], fov: 30, near: 0.1, far: 40 }}
        gl={{ antialias: true, alpha: true }}
        style={{ pointerEvents: 'none' }}
      >
        <WarmShaders />
        {/* ไฟชุดเดียวกับหัวเรื่อง 3D เดิม (Headline3DField lights="hero") — ตำแหน่งคือทิศ */}
        <ambientLight intensity={1.35} />
        <directionalLight position={[220, 320, 420]} intensity={1.75} />
        <directionalLight position={[-260, -140, 260]} intensity={0.6} />
        {/* ฟอนต์โหลดผ่าน useLoader (suspend) — ต้องมีขอบเขตของตัวเองในแคนวาส ไม่งั้นทั้ง root ค้าง/ปั้นซ้ำ */}
        <Suspense fallback={null}>
          <UXWord live={live} />
        </Suspense>
      </Canvas>
    </div>
  )
}
