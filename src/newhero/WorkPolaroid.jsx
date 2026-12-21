import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { clamp } from '@/joespresso/scene/utils'
import { devMode } from './devMode'
import { GRAY, PAPER, PHOTO, PRINT } from './printShape'
import { ScreenPlace } from './ScreenPlace'
import { getTuner } from './tuner'

/**
 * โพลารอยด์ลอยเอียงข้างมือตัวละคร — ทางเข้า Selected work
 * (Joe 2026-12-21 "เปลี่ยน device phone เป็น polaroid" — มือถือตัวก่อนอยู่ใน git 117b20c src/newhero/WorkPhone.jsx)
 *
 * แผ่นกระดาษแข็งขอบขาว ขอบล่างหนา สัดส่วนฟิล์ม 600 (./printShape) · รูปยังเป็น placeholder เทา + ไอคอนรูปภาพ (Joe "ใส่เป็นเทา ๆ ไปก่อน")
 * ด้านหลังเป็นแผ่นเข้มแบบหลังฟิล์มจริง — เห็นตอนหมุนกลางทาง
 *
 * ชี้ = ป้าย Selected work ที่เคอร์เซอร์ (event hero-label → components/PlayerCursor) + มือนิ้วชี้ · แผ่นยกเข้าหากล้องและตั้งตรงขึ้นนิด
 * กด = แผ่นหมุนหนึ่งรอบพร้อมเข้าใกล้คนดูเรื่อย ๆ จนอยู่กลางจอ แล้วกลายเป็นการ์ดใบหน้าของหน้าผลงาน (pages/WorksView)
 * วางด้วยพิกัดจอ (ForePolaroid → ScreenPlace ค่า pp*) — กล้องไหวตามเมาส์ แผ่นเลื่อนแบบของในฉาก
 */

/** หนา · ขอบลบมน (หน่วยความสูงแผ่น) */
const DEPTH = 0.01
const BEVEL = 0.003
const FRONT = DEPTH / 2 + BEVEL + 0.0008
const TEX_H = 1024
const TEX_W = Math.round(TEX_H * PRINT.w)

function rr(g, x, y, w, h, r) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
}

/** ไล่สีเส้นเดียวกับ CSS linear-gradient ในกล่อง x y w h · (dx, dy) = ทิศของแกนไล่สี (y ลง ยาวหนึ่ง) */
function cssGradient(g, x, y, w, h, dx, dy, [from, to]) {
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2
  const cx = x + w / 2
  const cy = y + h / 2
  const grad = g.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half)
  grad.addColorStop(0, from)
  grad.addColorStop(1, to)
  return grad
}

/** ไอคอนรูปภาพเส้นจาง — เส้นเดียวกับ svg ใน .v3-wcard-img (viewBox 24) */
function photoIcon(g, cx, cy, s) {
  g.save()
  g.translate(cx - s / 2, cy - s / 2)
  g.scale(s / 24, s / 24)
  g.strokeStyle = 'rgba(154,163,184,0.8)'
  g.lineWidth = 1.4
  g.lineCap = 'round'
  g.lineJoin = 'round'
  rr(g, 3, 4, 18, 16, 3)
  g.stroke()
  g.beginPath()
  g.arc(15.5, 9, 1.8, 0, Math.PI * 2)
  g.stroke()
  g.beginPath()
  g.moveTo(3.5, 17.5)
  g.lineTo(9, 12)
  g.lineTo(13.5, 16.5)
  g.lineTo(16, 14)
  g.lineTo(20.5, 18)
  g.stroke()
  g.restore()
}

function canvasTexture(draw, aniso) {
  const c = document.createElement('canvas')
  c.width = TEX_W
  c.height = TEX_H
  draw(c.getContext('2d'))
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = aniso
  return t
}

/** ช่องรูปในพิกัดภาพ */
const PX = PHOTO.x * TEX_H
const PY = PHOTO.y * TEX_H
const PS = PHOTO.s * TEX_H
const PRAD = PHOTO.r * TEX_H

/** ด้านหน้า: กระดาษไล่สี (to bottom left) + รูป placeholder (150deg) — เส้นไล่สีคิดแบบ CSS ให้ตรงกับการ์ดฝั่ง DOM */
function drawFront(g) {
  const n = Math.hypot(TEX_W, TEX_H)
  g.fillStyle = cssGradient(g, 0, 0, TEX_W, TEX_H, -TEX_H / n, TEX_W / n, PAPER)
  g.fillRect(0, 0, TEX_W, TEX_H)
  const a = (150 * Math.PI) / 180
  rr(g, PX, PY, PS, PS, PRAD)
  g.fillStyle = cssGradient(g, PX, PY, PS, PS, Math.sin(a), -Math.cos(a), GRAY)
  g.fill()
  photoIcon(g, PX + PS / 2, PY + PS / 2, PS * 0.28)
}

/** ด้านหลัง: กระดาษเทาอ่อน + แผ่นฟิล์มเข้ม */
function drawBack(g) {
  g.fillStyle = '#e4e7ee'
  g.fillRect(0, 0, TEX_W, TEX_H)
  rr(g, PX, PY, PS, PS, PRAD)
  g.fillStyle = '#343a4c'
  g.fill()
}

function printShape(inset) {
  const x = PRINT.w / 2 - inset
  const y = PRINT.h / 2 - inset
  const r = Math.max(0.001, PRINT.r - inset)
  const s = new THREE.Shape()
  s.moveTo(-x + r, -y)
  s.lineTo(x - r, -y)
  s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false)
  s.lineTo(x, y - r)
  s.absarc(x - r, y - r, r, 0, Math.PI / 2, false)
  s.lineTo(-x + r, y)
  s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(-x, -y + r)
  s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false)
  return s
}

/** ผิวหน้า/หลัง: รูปทรงมุมมนจริง (ไม่ใช่ alphaTest — ขอบเนียนตาม MSAA) · uv เต็มแผ่น */
function faceGeometry() {
  const geo = new THREE.ShapeGeometry(printShape(0), 8)
  const p = geo.getAttribute('position')
  const uv = geo.getAttribute('uv')
  for (let i = 0; i < p.count; i += 1) uv.setXY(i, p.getX(i) / PRINT.w + 0.5, p.getY(i) / PRINT.h + 0.5)
  return geo
}

/** เนื้อกระดาษ (เห็นแค่สัน) */
function bodyGeometry() {
  const geo = new THREE.ExtrudeGeometry(printShape(BEVEL), {
    depth: DEPTH,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 2,
    curveSegments: 8,
  })
  geo.translate(0, 0, -DEPTH / 2)
  return geo
}

/** ลูกศร: สามเหลี่ยมมุมมน ปลายแหลมที่จุดกำเนิด ชี้ขึ้นซ้าย · กว้าง 1 หน่วย */
const ARROW = [
  [0, 0, 0.05],
  [1, -0.19, 0.1],
  [0.43, -0.89, 0.1],
]
function arrowGeometry() {
  const sh = new THREE.Shape()
  const n = ARROW.length
  for (let i = 0; i < n; i += 1) {
    const [px, py] = ARROW[(i + n - 1) % n]
    const [x, y, r] = ARROW[i]
    const [nx, ny] = ARROW[(i + 1) % n]
    const la = Math.hypot(px - x, py - y)
    const lb = Math.hypot(nx - x, ny - y)
    const a = [x + ((px - x) / la) * r * 2, y + ((py - y) / la) * r * 2]
    const b = [x + ((nx - x) / lb) * r * 2, y + ((ny - y) / lb) * r * 2]
    if (i === 0) sh.moveTo(a[0], a[1])
    else sh.lineTo(a[0], a[1])
    sh.quadraticCurveTo(x, y, b[0], b[1])
  }
  sh.closePath()
  const depth = 0.1
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.045,
    bevelSegments: 6,
    curveSegments: 10,
  })
  geo.translate(0, 0, -depth / 2)
  /* ไกลจากปลายแหลม (ทั้งลงล่างและไปขวา) ยิ่งม่วงเทา — ผิวกระจกฝ้า (อบเป็นสีจุดยอด) */
  const p = geo.getAttribute('position')
  const col = new Float32Array(p.count * 3)
  const top = new THREE.Color('#ffffff')
  const low = new THREE.Color('#b6bdea')
  const tmp = new THREE.Color()
  for (let i = 0; i < p.count; i += 1) {
    const t = clamp(Math.hypot(p.getX(i), p.getY(i)) / 1.02, 0, 1)
    tmp.copy(top).lerp(low, t)
    col.set([tmp.r, tmp.g, tmp.b], i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return geo
}

/* ---------- กด = บินเข้าหาคนดูแล้วกลายเป็นการ์ด ---------- */

const PV = new THREE.Vector3()
/** มุมทั้งสี่ของแผ่น (ซ้ายบน → ขวาบน → ขวาล่าง → ซ้ายล่าง) */
const CORNERS = [
  [-PRINT.w / 2, PRINT.h / 2],
  [PRINT.w / 2, PRINT.h / 2],
  [PRINT.w / 2, -PRINT.h / 2],
  [-PRINT.w / 2, -PRINT.h / 2],
]

/**
 * กรอบแผ่นบนหน้าเว็บ (px viewport): กลาง · กว้าง/สูงตามขอบแผ่น · มุมเอียง (องศา) · รัศมีมุม — การ์ดฝั่ง DOM รับช่วงต่อจากตรงนี้
 * ฉายสี่มุมผ่านกล้องจริง
 */
function screenRect(group, camera, canvas) {
  group.updateWorldMatrix(true, false)
  const r = canvas.getBoundingClientRect()
  const [tl, tr, br, bl] = CORNERS.map(([x, y]) => {
    PV.set(x, y, FRONT).applyMatrix4(group.matrixWorld).project(camera)
    return [r.left + ((PV.x + 1) / 2) * r.width, r.top + ((1 - PV.y) / 2) * r.height]
  })
  const w = Math.hypot(tr[0] - tl[0], tr[1] - tl[1])
  const h = Math.hypot(bl[0] - tl[0], bl[1] - tl[1])
  return {
    cx: (tl[0] + tr[0] + br[0] + bl[0]) / 4,
    cy: (tl[1] + tr[1] + br[1] + bl[1]) / 4,
    w,
    h,
    angle: (Math.atan2(tr[1] - tl[1], tr[0] - tl[0]) * 180) / Math.PI,
    r: PRINT.r * h,
  }
}

/**
 * ท่าบิน (Joe "device มี story motion transition คือมันหมุนและความลึก depth เข้าใกล้จอคนดูเรื่อย ๆ แล้วค่อยกลายเป็นการ์ด … ทุกอย่างต้อง continue seamless")
 * วินาที · ระยะหน้ากล้องตอนจบ (หน่วยฉาก) · แผ่นสูงกี่ px ตอนจบ
 * ปลายทางคิดจากกล้องจริงทุกเฟรม (กลางหน้าต่าง หันตรงเข้าหาคนดู) — กล้องไหวตามเมาส์ ปลายทางบนจอก็ยังที่เดิม
 */
const FLY_T = 1.2
const FLY_D = 4
const endPx = () => Math.min(window.innerHeight * 0.56, (Math.min(window.innerWidth * 0.44, 620) / 1.78) * 1.35)
/** เร่งแล้วชะลอ (cubic in-out) */
const inOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2)
/** กระดาษรับแสงฉากตอนลอยอยู่: ความสว่างเนื้อ · เรืองในตัว */
const LIT = 0.9
const GLOW = 0.45
/**
 * ค่าเรืองตอนจบท่าบินที่ทำให้สีบนจอเท่าสีภาพพอดี: ขั้นตอนท้ายของฉาก (CameraFX) คูณ exposure ทับทุกพิกเซล จึงหารไว้ก่อน
 * ไม่มีขั้นตอนนั้น (ปิดเอฟเฟกต์จากแผงจูน) = วัสดุนี้ไม่ผ่าน exposure (toneMapped ปิด) ไม่ต้องหาร
 */
const trueGlow = (gl) => {
  const t = getTuner()
  return t.fx > 0.5 || t.rimFx > 0.5 || t.focusAmt > 0 ? 1 / Math.max(0.01, gl.toneMappingExposure) : 1
}
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const F_P0 = new THREE.Vector3()
const F_Q0 = new THREE.Quaternion()
const F_S0 = new THREE.Vector3()
const F_P = new THREE.Vector3()
const F_P1 = new THREE.Vector3()
const F_Q = new THREE.Quaternion()
const F_Q1 = new THREE.Quaternion()
const F_QS = new THREE.Quaternion()
const F_CAM = new THREE.Vector3()
const F_SV = new THREE.Vector3()
const F_M = new THREE.Matrix4()
const F_PI = new THREE.Matrix4()

/**
 * children = ของที่ลอยหน้าแผ่นแต่ไม่หมุนตามแผ่น (ลูกศร) — ชี้/กดติดเป็นก้อนเดียวกัน
 * กด: ลูกศรหาย · แผ่นหมุนหนึ่งรอบพร้อมเคลื่อนเข้าหากล้องจนอยู่กลางจอ หันหน้าตรง
 *   ถึงปลายทาง = ส่ง hero-works { open: true, rect } ให้การ์ดฝั่ง DOM วางทับกรอบเดียวกันพอดีแล้วแปลงร่างต่อ · แผ่นซ่อน
 * หน้าผลงานปิด: การ์ดหดกลับเป็นโพลารอยด์แล้วส่ง hero-works { open: false } → แผ่นโผล่ที่ปลายทางแล้วบินย้อนกลับที่เดิม
 */
export function WorkPolaroid({ rotation = [0, 0, 0], children }) {
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  const root = useRef()
  const tilt = useRef()
  const extra = useRef()
  const hover = useRef(0)
  const lift = useRef(0)
  /** dir: 1 บินเข้า · −1 บินกลับ · 0 นิ่ง · t 0..1 · held = อยู่ในโหมดผลงาน (แผ่นซ่อน/บิน) · hide = ซ่อนแผ่นอีกกี่เฟรม (−1 = ไม่นับ) */
  const fly = useRef({ dir: 0, t: 0, held: false, hide: -1 })

  const res = useMemo(() => {
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy())
    const face = faceGeometry()
    const body = bodyGeometry()
    const front = canvasTexture(drawFront, aniso)
    const back = canvasTexture(drawBack, aniso)
    /*
     * กระดาษด้าน (Lambert ไม่มีเงาสะท้อน) · ตอนลอยอยู่รับแสงฉาก ระหว่างบินค่อย ๆ เลิกรับแสง (สีเนื้อ → ดำ · เรือง → 1)
     * จบท่าบินจึงเหลือสีภาพล้วน ๆ ตรงกับไล่สี CSS ของการ์ดฝั่ง DOM
     */
    const frontMat = new THREE.MeshLambertMaterial({ map: front, emissive: '#ffffff', emissiveMap: front, toneMapped: false, fog: false })
    const backMat = new THREE.MeshLambertMaterial({ map: back, emissive: '#ffffff', emissiveMap: back, emissiveIntensity: GLOW, toneMapped: false, fog: false })
    backMat.color.setScalar(LIT)
    const edgeMat = new THREE.MeshLambertMaterial({ color: '#cdd2de', emissive: '#cdd2de', emissiveIntensity: 0.25, fog: false })
    return { face, body, front, back, frontMat, backMat, edgeMat }
  }, [gl])
  useEffect(
    () => () => {
      for (const k of ['face', 'body', 'front', 'back', 'frontMat', 'backMat', 'edgeMat']) res[k].dispose()
    },
    [res],
  )

  /* หน้าผลงานปิด (การ์ดหดกลับเป็นโพลารอยด์แล้ว) = แผ่นโผล่ที่ปลายทาง แล้วบินย้อนกลับ */
  useEffect(() => {
    const onWorks = (e) => {
      if (e.detail?.open) return
      const f = fly.current
      if (!f.held) return
      f.dir = -1
      f.t = 1
      if (root.current) root.current.visible = true
      invalidate()
    }
    window.addEventListener('hero-works', onWorks)
    return () => window.removeEventListener('hero-works', onWorks)
  }, [invalidate])

  useFrame((state, dt) => {
    const tg = tilt.current
    if (!tg) return
    const f = fly.current
    /* 0 = รับแสงฉากเต็ม · 1 = สีภาพล้วน (ช่วงท้ายของท่าบิน) */
    const flat = f.held ? clamp((inOut(f.t) - 0.45) / 0.45, 0, 1) : 0
    res.frontMat.color.setScalar(LIT * (1 - flat))
    res.frontMat.emissiveIntensity = GLOW + (trueGlow(gl) - GLOW) * flat
    if (f.dir !== 0) {
      f.t = clamp(f.t + (Math.min(dt, 0.05) * f.dir) / FLY_T, 0, 1)
      const u = inOut(f.t)
      const cam = state.camera
      /*
       * ปลายทาง = กลาง "หน้าต่าง" ไม่ใช่กลางแคนวาส — แคนวาสยาวเลยขอบล่างจอ และกล้องมี view offset
       * จึงถอดพิกัดจาก projectionMatrix ตรง ๆ (NDC ของกลางหน้าต่าง → พิกัดกล้องที่ระยะ FLY_D)
       * ผิวหน้าแผ่น (ไม่ใช่กลางเนื้อ) อยู่ที่ FLY_D พอดี ขนาดบนจอจึงตรง endPx
       */
      const box = gl.domElement.getBoundingClientRect()
      const m = cam.projectionMatrix.elements
      const nx = ((window.innerWidth / 2 - box.left) / box.width) * 2 - 1
      const ny = 1 - ((window.innerHeight / 2 - box.top) / box.height) * 2
      const s1 = (endPx() * ((2 * FLY_D) / (m[5] * box.height))) / PRINT.h
      cam.getWorldQuaternion(F_Q1)
      F_P1.set((FLY_D * (nx + m[8])) / m[0], (FLY_D * (ny + m[9])) / m[5], -(FLY_D + FRONT * s1))
        .applyQuaternion(F_Q1)
        .add(cam.getWorldPosition(F_CAM))
      F_P.lerpVectors(F_P0, F_P1, u)
      /* หมุนหนึ่งรอบรอบแกนตั้งของแผ่นระหว่างทาง (เริ่ม/จบที่ศูนย์ — ท่าเริ่มกับท่าจบตรงกันพอดี) */
      F_Q.slerpQuaternions(F_Q0, F_Q1, u).multiply(F_QS.setFromAxisAngle(Y_AXIS, Math.PI * 2 * u))
      F_M.compose(F_P, F_Q, F_SV.setScalar(F_S0.x + (s1 - F_S0.x) * u))
      tg.parent.updateWorldMatrix(true, false)
      F_PI.copy(tg.parent.matrixWorld).invert().multiply(F_M).decompose(tg.position, tg.quaternion, tg.scale)
      if (f.dir === 1 && f.t >= 1) {
        f.dir = 0
        const rect = screenRect(tg, cam, gl.domElement)
        window.dispatchEvent(new CustomEvent('hero-works', { detail: { open: true, rect, night: devMode.on } }))
        /* ซ่อนช้าไปสามเฟรม — การ์ดฝั่ง DOM (หน้าตาเดียวกันทับที่เดิม) ขึ้นก่อน ไม่มีเฟรมว่าง */
        f.hide = 3
      } else if (f.dir === -1 && f.t <= 0) {
        f.dir = 0
        f.held = false
        tg.position.set(0, 0, 0)
        tg.scale.setScalar(1)
        if (extra.current) extra.current.visible = true
      }
      return
    }
    if (f.hide >= 0) {
      f.hide -= 1
      if (f.hide < 0 && root.current) root.current.visible = false
    }
    if (f.held) return
    /* ชี้ = แผ่นยกเข้าหากล้อง + ตั้งตรงขึ้นนิด (หน่วง) */
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 8)
    lift.current += (hover.current - lift.current) * k
    const L = lift.current
    tg.rotation.set(rotation[0] * (1 - 0.3 * L), rotation[1] * (1 - 0.3 * L), rotation[2] * (1 - 0.3 * L))
    tg.position.z = 0.08 * L
  })

  const label = (on) => window.dispatchEvent(new CustomEvent('hero-label', { detail: { on, text: 'Selected work' } }))
  return (
    <group
      ref={root}
      name="work-polaroid"
      onPointerOver={(e) => {
        e.stopPropagation()
        if (fly.current.held) return
        hover.current = 1
        document.body.style.cursor = 'pointer'
        label(true)
      }}
      onPointerOut={() => {
        hover.current = 0
        document.body.style.cursor = ''
        label(false)
      }}
      onClick={(e) => {
        e.stopPropagation()
        const tg = tilt.current
        const f = fly.current
        if (f.held || !tg) return
        f.held = true
        f.dir = 1
        f.t = 0
        /* ท่าเริ่ม = ที่อยู่ตอนนี้ในโลก (รวมท่ายก/เอียงของ hover) */
        tg.updateWorldMatrix(true, false)
        tg.matrixWorld.decompose(F_P0, F_Q0, F_S0)
        hover.current = 0
        lift.current = 0
        label(false)
        document.body.style.cursor = ''
        if (extra.current) extra.current.visible = false
        invalidate()
      }}
    >
      <group ref={tilt} rotation={rotation}>
        <mesh geometry={res.body} material={res.edgeMat} />
        <mesh geometry={res.face} material={res.frontMat} position={[0, 0, FRONT]} />
        <mesh geometry={res.face} material={res.backMat} position={[0, 0, -FRONT]} rotation={[0, Math.PI, 0]} />
      </group>
      <group ref={extra}>{children}</group>
    </group>
  )
}

/** ลูกศรกระจกฝ้าหน้าแผ่น — ผิวมัน (clearcoat) ไล่สีจากจุดยอด */
export function GlassArrow(props) {
  const res = useMemo(() => {
    const geo = arrowGeometry()
    const mat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.32,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.25,
      emissive: '#eef0ff',
      emissiveIntensity: 0.06,
    })
    return { geo, mat }
  }, [])
  useEffect(
    () => () => {
      res.geo.dispose()
      res.mat.dispose()
    },
    [res],
  )
  return (
    <group {...props}>
      <mesh geometry={res.geo} material={res.mat} />
    </group>
  )
}

/** วางโพลารอยด์ + ลูกศรที่จุดบนจอ (ค่า pp* — ดู ScreenPlace) */
export function ForePolaroid({ children }) {
  return <ScreenPlace prefix="pp">{children}</ScreenPlace>
}
