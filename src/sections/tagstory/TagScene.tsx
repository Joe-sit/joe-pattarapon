import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'

/** สถานะจาก TagStory — enter = เด้งเข้า · p = ระยะเลื่อนในช่วง (0..1) · mx, my = เมาส์ (−1..1) */
export type TagState = { enter: boolean; p: number; mx: number; my: number }

/**
 * ผังวัดจากภาพต้นแบบ (736 × 736 px) — หน่วยฉาก 1 = 100 px ของภาพ · จุดกำเนิดกลางภาพ · y ขึ้น
 * rot = องศาตามเข็มนาฬิกาบนจอ (แบบ CSS) · z = ชั้นหน้า/หลัง (ใครทับใคร) · font = ขนาดตัวอักษร px ของภาพ
 */
type Kind = 'bubble' | 'pill' | 'label' | 'rect'
type Tag = { text: string; kind: Kind; x: number; y: number; w: number; h: number; rot: number; z: number; font: number; dx: number; mat: 'yellow' | 'silver' | 'frost' | 'blue'; delay: number }
const TAGS: Tag[] = [
  { text: 'Joe', kind: 'bubble', x: 305, y: 150, w: 250, h: 118, rot: 11, z: 0.1, font: 82, dx: -14, mat: 'yellow', delay: 0 },
  { text: 'UX/UI', kind: 'pill', x: 402, y: 280, w: 380, h: 108, rot: -8.5, z: -0.25, font: 82, dx: 0, mat: 'silver', delay: 0.12 },
  { text: '2+ Yrs', kind: 'label', x: 448, y: 425, w: 262, h: 120, rot: -1.5, z: 0.15, font: 72, dx: -12, mat: 'frost', delay: 0.24 },
  { text: 'EXP', kind: 'rect', x: 327, y: 526, w: 272, h: 118, rot: 12.5, z: -0.1, font: 82, dx: 0, mat: 'blue', delay: 0.32 },
]
const BALL = { x: 510, y: 155, r: 53, z: 0.45, delay: 0.08 }
const COIN = { x: 205, y: 415, r: 58, z: 0.35, delay: 0.2 }
const GEM = { x: 570, y: 485, r: 56, z: 0.5, delay: 0.36 }
/** กรอบรวมของผัง (px ของภาพ) — ใช้จัดกลางจอและย่อให้พอดี */
const BOX = { x0: 147, x1: 628, y0: 66, y1: 614 }
const ux = (x: number) => (x - 368) / 100
const uy = (y: number) => (368 - y) / 100
const deg = (d: number) => (-d * Math.PI) / 180

const ORIGIN = new THREE.Vector3()
const FONT = "'Open Runde', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif"
const BEVEL = 0.05
const DEPTH = 0.1

/** เส้นรอบป้าย (หน่วยฉาก ศูนย์กลางที่ 0) — หดเข้าเท่าขอบมน (bevel ขยายออกมาเท่านั้น) */
function tagShape(kind: Kind, w0: number, h0: number, rr = 0.15) {
  const w = w0 - BEVEL * 2
  const h = h0 - BEVEL * 2
  const x0 = -w / 2
  const x1 = w / 2
  const y0 = -h / 2
  const y1 = h / 2
  const s = new THREE.Shape()
  if (kind === 'pill') {
    const r = h / 2
    s.moveTo(x0 + r, y0)
    s.lineTo(x1 - r, y0)
    s.absarc(x1 - r, 0, r, -Math.PI / 2, Math.PI / 2, false)
    s.lineTo(x0 + r, y1)
    s.absarc(x0 + r, 0, r, Math.PI / 2, (Math.PI * 3) / 2, false)
    return s
  }
  const r = rr
  s.moveTo(x0 + r, y0)
  if (kind === 'bubble') {
    /* หางคำพูดที่มุมขวาล่าง ชี้ลง (ภาพต้นแบบ: ปลายหางจิ้มลงไปบนแคปซูลข้างล่าง) */
    s.lineTo(x1 - 0.8, y0)
    s.lineTo(x1 - 0.46, y0 - 0.3)
    s.lineTo(x1, y0 + 0.24)
  } else {
    s.lineTo(x1 - r, y0)
    s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false)
  }
  if (kind === 'bubble' || kind === 'label') {
    /* มุมขวาบนตัดเฉียง (ป้ายเหลืองกับป้ายฝ้าในภาพต้นแบบ) */
    const c = kind === 'bubble' ? 0.36 : 0.46
    s.lineTo(x1, y1 - c)
    s.lineTo(x1 - c * 0.78, y1)
  } else {
    s.lineTo(x1, y1 - r)
    s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false)
  }
  s.lineTo(x0 + r, y1)
  s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(x0, y0 + r)
  s.absarc(x0 + r, y0 + r, r, Math.PI, (Math.PI * 3) / 2, false)
  return s
}

/** ข้อความบนหน้าป้าย — วาดลงแคนวาสด้วยฟอนต์ของหน้า (Open Runde) วาดใหม่เมื่อฟอนต์โหลดเสร็จ */
function textTexture(t: Tag) {
  const W = 1024
  const H = Math.round((W * t.h) / t.w)
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  const k = W / t.w
  const draw = () => {
    const g = cv.getContext('2d')
    if (!g) return
    g.clearRect(0, 0, W, H)
    g.fillStyle = '#121212'
    g.font = `600 ${Math.round(t.font * k)}px ${FONT}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(t.text, W / 2 + t.dx * k, H / 2 + t.font * k * 0.04)
    tex.needsUpdate = true
  }
  draw()
  document.fonts?.load(`600 80px 'Open Runde'`).then(draw, () => {})
  return tex
}

/** เงานุ่มบนพื้นหลัง (ปลอม: รูปทรงเบลอบนแคนวาส) — เงาจริงจาก shadow map ขอบแข็งเกินแบบ และ PCSS ของ drei พังกับ three 0.182 */
function shadowTexture(pts: THREE.Vector2[], w: number, h: number) {
  const S = 160
  const pad = 0.6
  const cv = document.createElement('canvas')
  cv.width = Math.ceil((w + pad * 2) * S)
  cv.height = Math.ceil((h + pad * 2) * S)
  const g = cv.getContext('2d')
  if (g) {
    g.filter = `blur(${Math.round(S * 0.16)}px)`
    g.fillStyle = 'rgba(10, 36, 96, 0.34)'
    g.beginPath()
    pts.forEach((p, i) => {
      const X = (p.x + w / 2 + pad) * S
      const Y = (h / 2 - p.y + pad) * S
      if (i) g.lineTo(X, Y)
      else g.moveTo(X, Y)
    })
    g.closePath()
    g.fill()
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return { tex, w: w + pad * 2, h: h + pad * 2 }
}
const circlePts = (r: number) => Array.from({ length: 48 }, (_, i) => new THREE.Vector2(Math.cos((i / 48) * Math.PI * 2) * r, Math.sin((i / 48) * Math.PI * 2) * r))

/** สัญลักษณ์บนเหรียญ (บาท — ภาพต้นแบบเป็นวอนของธนาคารเกาหลี) */
function glyphTexture() {
  const cv = document.createElement('canvas')
  cv.width = 256
  cv.height = 256
  const g = cv.getContext('2d')
  if (g) {
    g.fillStyle = '#4d5157'
    g.font = `600 190px ${FONT}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('฿', 128, 136)
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** ชิ้นหนึ่งของผัง: ตำแหน่ง/มุม/ชั้น + จังหวะเด้ง + เงา */
type Piece = { obj: THREE.Object3D; shadow: THREE.Mesh; x: number; y: number; z: number; rz: number; delay: number; base: THREE.Euler }

function Scene({ state }: { state: React.RefObject<TagState> }) {
  const root = useRef<THREE.Group>(null)
  const tilt = useRef<THREE.Group>(null)
  const T = useRef(0)

  const res = useMemo(() => {
    const mats = {
      /* โทนของหน้า (Joe 2026-12-07 "ปรับให้เข้ากับ vibe"): บนฟ้าพิกเซลน้ำเงิน · ผิวเงาแบบเจลลี่ของตัวอักษร LIFE / ฟองแก้วใน hero */
      yellow: new THREE.MeshPhysicalMaterial({ color: '#ffd23f', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12, transmission: 0.12, thickness: 0.5 }),
      silver: new THREE.MeshPhysicalMaterial({ color: '#f7f9fd', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12 }),
      /* กระจกฝ้า: โปร่งแสงแทน transmission — พื้นหลังเป็น CSS ไม่อยู่ในฉาก transmission จึงเห็นแต่ขาวทึบ */
      frost: new THREE.MeshPhysicalMaterial({ color: '#d9e8ff', roughness: 0.12, transparent: true, opacity: 0.6, clearcoat: 1, clearcoatRoughness: 0.08, depthWrite: false }),
      /* ป้ายฟ้าของภาพต้นแบบกลืนกับฟ้า — เป็นส้มแบรนด์ (--v3-orange) */
      blue: new THREE.MeshPhysicalMaterial({ color: '#ff5a14', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12, transmission: 0.1, thickness: 0.4 }),
    }
    const shadowMat = (tex: THREE.Texture) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
    const tags = TAGS.map((t) => {
      const shape = tagShape(t.kind, t.w / 100, t.h / 100)
      const geo = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.06, bevelSize: BEVEL, bevelSegments: 5, curveSegments: 28 })
      geo.translate(0, 0, -DEPTH / 2)
      const text = textTexture(t)
      const sh = shadowTexture(shape.getPoints(24), t.w / 100 + 0.2, t.h / 100 + 0.4)
      return { t, geo, text, textGeo: new THREE.PlaneGeometry(t.w / 100, t.h / 100), sh, shMat: shadowMat(sh.tex) }
    })
    /* ลูกบอลหน้ายิ้มของภาพต้นแบบ → ไอคอนแอปหน้า Joe (favicon) ทรงสี่เหลี่ยมมนหนา หน้าไอคอนเป็นภาพ favicon */
    const bs = (BALL.r / 100) * 2
    const ballShape = tagShape('rect', bs, bs, bs * 0.2)
    const ballGeo = new THREE.ExtrudeGeometry(ballShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.06, bevelSize: BEVEL, bevelSegments: 5, curveSegments: 20 })
    ballGeo.translate(0, 0, -0.07)
    const ballMat = new THREE.MeshPhysicalMaterial({ color: '#cfd4dc', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15 })
    const ballTex = new THREE.TextureLoader().load('/favicon-512.png')
    ballTex.colorSpace = THREE.SRGBColorSpace
    ballTex.anisotropy = 4
    const iconMat = new THREE.MeshBasicMaterial({ map: ballTex, transparent: true, toneMapped: false })
    const iconGeo = new THREE.PlaneGeometry(bs, bs)
    /* เหรียญ: กลึงหน้าตัดขอบมน — หน้าเหรียญหันแกน y แล้วพลิกหาจอ */
    const cr = COIN.r / 100
    const ct = 0.07
    const prof: THREE.Vector2[] = [new THREE.Vector2(0.0001, -ct)]
    for (let i = 0; i <= 10; i++) {
      const a = -Math.PI / 2 + (i / 10) * Math.PI
      prof.push(new THREE.Vector2(cr - ct + Math.cos(a) * ct, Math.sin(a) * ct))
    }
    prof.push(new THREE.Vector2(0.0001, ct))
    const coinGeo = new THREE.LatheGeometry(prof, 64)
    const coinMat = new THREE.MeshPhysicalMaterial({ color: '#d4d7db', metalness: 0.8, roughness: 0.24, clearcoat: 0.3 })
    const glyph = glyphTexture()
    const glyphMat = new THREE.MeshBasicMaterial({ map: glyph, transparent: true, depthWrite: false })
    const glyphGeo = new THREE.PlaneGeometry(cr * 1.5, cr * 1.5)
    /* เพชร: กลึงแปดเหลี่ยม ผิวเรียบเป็นเหลี่ยม (flat) — โต๊ะบน ก้นแหลม */
    const gr = GEM.r / 100
    const gemGeo = new THREE.LatheGeometry(
      [new THREE.Vector2(0.0001, -0.9 * gr), new THREE.Vector2(gr, 0.04 * gr), new THREE.Vector2(gr, 0.14 * gr), new THREE.Vector2(0.6 * gr, 0.52 * gr), new THREE.Vector2(0.0001, 0.52 * gr)],
      8,
    )
    const gemMat = new THREE.MeshPhysicalMaterial({ color: '#b48cff', roughness: 0.12, transmission: 0.55, thickness: 0.8, ior: 1.6, flatShading: true, clearcoat: 1 })
    const ballSh = shadowTexture(ballShape.getPoints(12), bs, bs)
    const coinSh = shadowTexture(circlePts(cr), cr * 2, cr * 2)
    const gemSh = shadowTexture(circlePts(gr * 0.9), gr * 2, gr * 2)
    const shPlane = new THREE.PlaneGeometry(1, 1)
    return {
      mats,
      tags,
      ballTex,
      ballMat,
      ballGeo,
      iconMat,
      iconGeo,
      ballShape,
      coinGeo,
      coinMat,
      glyph,
      glyphMat,
      glyphGeo,
      gemGeo,
      gemMat,
      shPlane,
      ballSh: { ...ballSh, mat: shadowMat(ballSh.tex) },
      coinSh: { ...coinSh, mat: shadowMat(coinSh.tex) },
      gemSh: { ...gemSh, mat: shadowMat(gemSh.tex) },
    }
  }, [])
  useEffect(
    () => () => {
      Object.values(res.mats).forEach((m) => m.dispose())
      res.tags.forEach((g) => {
        g.geo.dispose()
        g.text.dispose()
        g.textGeo.dispose()
        g.sh.tex.dispose()
        g.shMat.dispose()
      })
      ;[res.ballTex, res.glyph, res.ballSh.tex, res.coinSh.tex, res.gemSh.tex].forEach((t) => t.dispose())
      ;[res.ballMat, res.iconMat, res.coinMat, res.glyphMat, res.gemMat, res.ballSh.mat, res.coinSh.mat, res.gemSh.mat].forEach((m) => m.dispose())
      ;[res.ballGeo, res.iconGeo, res.coinGeo, res.glyphGeo, res.gemGeo, res.shPlane].forEach((g) => g.dispose())
    },
    [res],
  )

  const pieces = useRef<Piece[]>([])
  const reg = (i: number, x: number, y: number, z: number, rz: number, delay: number, base: [number, number, number]) => (obj: THREE.Object3D | null) => {
    if (!obj) return
    const p = pieces.current[i] ?? ({} as Piece)
    p.obj = obj
    p.x = x
    p.y = y
    p.z = z
    p.rz = rz
    p.delay = delay
    p.base = new THREE.Euler(...base)
    pieces.current[i] = p
  }
  const regSh = (i: number) => (m: THREE.Mesh | null) => {
    if (!m) return
    const p = pieces.current[i] ?? ({} as Piece)
    p.shadow = m
    pieces.current[i] = p
  }

  useFrame((st, dt) => {
    const s = state.current
    const r = root.current
    const tl = tilt.current
    if (!s || !r || !tl) return
    /* เด้งเข้าตามเวลาเมื่อเลื่อนถึง · ถอยกลับเร็วกว่าเมื่อย้อนออก */
    T.current = Math.min(2.4, Math.max(0, T.current + (s.enter ? 1 : -2.2) * Math.min(dt, 0.05)))
    /* ย่อให้ทั้งผังพอดีจอ (สูง 78% · กว้าง 92%) */
    const vp = st.viewport.getCurrentViewport(st.camera, ORIGIN, st.size)
    const k = Math.min((vp.height * 0.78) / ((BOX.y1 - BOX.y0) / 100), (vp.width * 0.92) / ((BOX.x1 - BOX.x0) / 100))
    r.scale.setScalar(k)
    r.position.set(-ux((BOX.x0 + BOX.x1) / 2) * k, -uy((BOX.y0 + BOX.y1) / 2) * k + (s.p - 0.5) * vp.height * 0.05, 0)
    /* เอียงตามเมาส์เบา ๆ */
    tl.rotation.y += (s.mx * 0.14 - tl.rotation.y) * Math.min(1, dt * 4)
    tl.rotation.x += (s.my * 0.1 - tl.rotation.x) * Math.min(1, dt * 4)
    const t = st.clock.elapsedTime
    pieces.current.forEach((p, i) => {
      if (!p.obj) return
      const q = Math.min(1, Math.max(0, (T.current - p.delay) / 0.6))
      /* backOut — เกินนิดแล้วเข้าที่ */
      const c1 = 1.70158
      const e = q <= 0 ? 0 : 1 + (c1 + 1) * Math.pow(q - 1, 3) + c1 * Math.pow(q - 1, 2)
      const eo = 1 - Math.pow(1 - q, 3)
      const sc = Math.max(0.0001, e)
      const fy = Math.sin(t * 1.1 + i * 1.7) * 0.035
      /* ลอยแยกชั้นตามระยะเลื่อน — ชั้นหน้าขึ้นเร็วกว่า */
      const sy = (s.p - 0.3) * (0.15 + p.z * 0.6)
      p.obj.visible = q > 0
      p.obj.scale.setScalar(sc)
      p.obj.position.set(p.x + s.mx * p.z * 0.06, p.y + fy + sy - (1 - eo) * 0.6, p.z)
      p.obj.rotation.set(p.base.x, p.base.y, p.rz + p.base.z + (1 - eo) * (i % 2 ? 0.6 : -0.6) + Math.sin(t * 0.8 + i) * 0.015)
      const sh = p.shadow
      if (sh) {
        sh.visible = q > 0
        /* เงาตกซ้ายล่าง ห่างตามความสูงของชิ้นจากพื้น */
        sh.position.set(p.obj.position.x - 0.2 - p.z * 0.12, p.obj.position.y - 0.3 - p.z * 0.16, -0.9)
        sh.rotation.z = p.obj.rotation.z
        sh.scale.set(sh.userData.w * sc, sh.userData.h * sc, 1)
        ;(sh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, q * 1.4) * (1 - s.p * 0.4)
      }
    })
  })

  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 5, 7]} intensity={1.5} />
      <directionalLight position={[-5, -2, 4]} intensity={0.35} color="#dfe8ff" />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.2} color="#ffffff" position={[0, 5, 4]} scale={[10, 4, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#eef4ff" position={[-6, 0, 3]} rotation-y={Math.PI / 2.5} scale={[6, 6, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#fff6ea" position={[6, 1, 3]} rotation-y={-Math.PI / 2.5} scale={[6, 6, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#d9e3f2" position={[0, -5, 2]} rotation-x={-Math.PI / 2.5} scale={[10, 4, 1]} />
        {/* แผงหน้า (ด้านกล้อง) — ผิวเงิน/เหรียญที่หันหาจอสะท้อนทิศนี้ ไม่มีแผงนี้ออกเทาดำ */}
        <Lightformer form="rect" intensity={1.4} color="#f4f7fb" position={[1, 2, 9]} rotation-y={Math.PI} scale={[12, 8, 1]} />
      </Environment>
      <group ref={root}>
        <group ref={tilt}>
          {res.tags.map((g, i) => (
            <group key={g.t.text}>
              <mesh ref={regSh(i)} geometry={res.shPlane} material={g.shMat} userData={{ w: g.sh.w, h: g.sh.h }} visible={false} />
              <group ref={reg(i, ux(g.t.x), uy(g.t.y), g.t.z, deg(g.t.rot), g.t.delay, [0.04 * (i % 2 ? 1 : -1), 0.08 * (i % 2 ? -1 : 1), 0])} visible={false}>
                <mesh geometry={g.geo} material={res.mats[g.t.mat]} />
                <mesh geometry={g.textGeo} position-z={DEPTH / 2 + 0.06 + 0.003}>
                  <meshBasicMaterial map={g.text} transparent depthWrite={false} toneMapped={false} />
                </mesh>
              </group>
            </group>
          ))}
          <mesh ref={regSh(4)} geometry={res.shPlane} material={res.ballSh.mat} userData={{ w: res.ballSh.w, h: res.ballSh.h }} visible={false} />
          <group ref={reg(4, ux(BALL.x), uy(BALL.y), BALL.z, 0, BALL.delay, [0.18, -0.3, -0.1])} visible={false}>
            <mesh geometry={res.ballGeo} material={res.ballMat} />
            <mesh geometry={res.iconGeo} material={res.iconMat} position-z={0.07 + 0.06 + 0.003} />
          </group>
          <mesh ref={regSh(5)} geometry={res.shPlane} material={res.coinSh.mat} userData={{ w: res.coinSh.w, h: res.coinSh.h }} visible={false} />
          <group ref={reg(5, ux(COIN.x), uy(COIN.y), COIN.z, 0, COIN.delay, [-0.12, 0.34, -0.15])} visible={false}>
            <mesh geometry={res.coinGeo} material={res.coinMat} rotation-x={Math.PI / 2} />
            <mesh geometry={res.glyphGeo} material={res.glyphMat} position-z={0.072} />
          </group>
          <mesh ref={regSh(6)} geometry={res.shPlane} material={res.gemSh.mat} userData={{ w: res.gemSh.w, h: res.gemSh.h }} visible={false} />
          <mesh ref={reg(6, ux(GEM.x), uy(GEM.y), GEM.z, 0, GEM.delay, [0.75, 0, 0.65])} geometry={res.gemGeo} material={res.gemMat} visible={false} />
        </group>
      </group>
    </>
  )
}

/** แคนวาสของช่วงป้าย — มองตรงด้วยเลนส์แคบ (เกือบ orthographic เหมือนภาพต้นแบบ) · สีตรงค่า (flat: ไม่มี tone mapping) */
export default function TagScene({ state }: { state: React.RefObject<TagState> }) {
  return (
    <Canvas className="!absolute inset-0" flat dpr={[1, 2]} camera={{ position: [0, 0, 24], fov: 22, near: 1, far: 60 }} gl={{ antialias: true, alpha: true }}>
      <Scene state={state} />
    </Canvas>
  )
}
