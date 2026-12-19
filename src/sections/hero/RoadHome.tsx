import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { storySv2 } from '@/sections/skystory/beats'
import { DEVICE, ICON_OUT, codeHomeK, deviceMat, workBeats } from './workMotion'
import { HOME_ICON, roadPhase } from './roadWorld'
import { iconOut } from './RolodexStage'
import { WORKS } from './WorksGallery'
import { siReact, siTailwindcss, siThreedotjs, siTypescript } from 'simple-icons'

/**
 * เรื่องถนน: จอเครื่องกลายเป็นหน้าโฮมของมือถือ (ตาม GIF ref) — wallpaper ไล่ฟ้า ช่องแอปใสเรียงสามคอลัมน์
 * ไอคอนแอปจริงอันเดียวกลางแถวบน = favicon ของเว็บ (/favicon-512.png — แผ่นเดียวกับที่ RoadStage หงายเป็นหลังคา)
 *
 * วาดทับของบนจอเดิม (ไม่เทสต์ความลึก) ในแคนวาสของบนจอเครื่อง · ท่าตาม deviceMat (หน่วยท้องถิ่นของเครื่อง)
 */
const PX = 3
const COLS = 3
const ROWS = 6

/**
 * ไอคอนอยู่แถวไหนของตาราง (0 = แถวบน แบบเรื่องถนน) — บท Code ใช้แถว 2 (กลางจอ ใต้คำ Code ตัวใหญ่ ไม่โดนทับ)
 * homeIconY = กลางช่องของแถวนั้นในพิกัดท้องถิ่นของเครื่อง (y ขึ้น) — แถว 0 = HOME_ICON.y
 */
export const CODE_ICON_ROW = 2
export function homeIconY(row: number) {
  const s = HOME_ICON.s
  const gap = (DEVICE.hw * 2 - COLS * s) / (COLS + 1)
  return HOME_ICON.y - row * (s + gap * 1.25)
}

export function paintHome(iconRow = 0) {
  const w = DEVICE.hw * 2
  const h = DEVICE.hh * 2
  const cv = document.createElement('canvas')
  cv.width = w * PX
  cv.height = h * PX
  const g = cv.getContext('2d')!
  g.scale(PX, PX)
  g.beginPath()
  g.roundRect(0, 0, w, h, DEVICE.r)
  g.clip()
  /* wallpaper: ฟ้าสว่างซ้ายล่าง → น้ำเงินเข้มขวาบน */
  const bg = g.createLinearGradient(0, h, w, 0)
  bg.addColorStop(0, '#6fb6ec')
  bg.addColorStop(0.45, '#3a86d4')
  bg.addColorStop(1, '#1a4ea6')
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  /* ช่องแอปใส — เว้นช่องกลางแถวบน (ไอคอนจริงวางทับเป็นอีกแผ่น) */
  const s = HOME_ICON.s
  const gap = (w - COLS * s) / (COLS + 1)
  const top = DEVICE.hh - HOME_ICON.y - s / 2
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      if (j === iconRow && i === 1) continue
      const x = gap + i * (s + gap)
      const y = top + j * (s + gap * 1.25)
      g.fillStyle = `rgba(255,255,255,${(0.16 + 0.06 * ((i + j) % 2)).toFixed(2)})`
      g.beginPath()
      g.roundRect(x, y, s, s, s * 0.24)
      g.fill()
    }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

const M = new THREE.Matrix4()

export function RoadHome() {
  const g = useRef<THREE.Group>(null)
  const icon = useTexture('/favicon-512.png')
  const res = useMemo(() => {
    icon.colorSpace = THREE.SRGBColorSpace
    icon.anisotropy = 4
    const wall = paintHome()
    const opts = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false }
    return {
      wall,
      plane: new THREE.PlaneGeometry(1, 1),
      wallMat: new THREE.MeshBasicMaterial({ map: wall, ...opts }),
      iconMat: new THREE.MeshBasicMaterial({ map: icon, ...opts }),
    }
  }, [icon])
  useEffect(
    () => () => {
      res.wall.dispose()
      res.plane.dispose()
      res.wallMat.dispose()
      res.iconMat.dispose()
    },
    [res],
  )
  useFrame(() => {
    const gg = g.current
    if (!gg) return
    const story = document.getElementById('what-i-do')
    if (!story || !deviceMat.ok) {
      gg.visible = false
      return
    }
    const b = workBeats(storySv2(Math.max(0, -story.getBoundingClientRect().top / (window.innerHeight || 1))))
    /* ICON_OUT: ทางออกบท Code ไม่มีหน้าโฮมบนเครื่อง (เครื่องลอยพ้นจอทั้งจอ splash) — หน้าโฮมขึ้นตอนตัดกลับ (iconOut กลับเป็น 0) */
    const k = ICON_OUT && iconOut(b) > 0 ? 0 : roadPhase(b).home
    gg.visible = k > 0.002
    if (!gg.visible) return
    res.wallMat.opacity = k
    res.iconMat.opacity = k
    gg.matrix.copy(M.fromArray(deviceMat.e))
    gg.matrixWorldNeedsUpdate = true
  })
  return (
    <group ref={g} matrixAutoUpdate={false} visible={false}>
      <mesh geometry={res.plane} material={res.wallMat} scale={[DEVICE.hw * 2, DEVICE.hh * 2, 1]} position={[0, 0, 11]} renderOrder={50} />
      <mesh geometry={res.plane} material={res.iconMat} scale={[HOME_ICON.s, HOME_ICON.s, 1]} position={[HOME_ICON.x, HOME_ICON.y, 11]} renderOrder={51} />
    </group>
  )
}

/**
 * บท Design → Code (CODE_HOME ใน ./workMotion): จอเครื่องเป็นหน้าโฮมชุดเดียวกับเรื่องถนน/rolodex (wallpaper ไล่ฟ้า
 * ช่องแอปใสสามคอลัมน์) · ไอคอน Joe กลางจอ (แถว CODE_ICON_ROW — ไม่โดนคำ Code ตัวใหญ่ทับ)
 * Design = ประกอบหน้าโฮม: พื้นขึ้น → ช่องแอปเด้งเข้าทีละช่องไล่จากช่องไอคอนออกไป → ไอคอนลงกลางจอเป็นชิ้นสุดท้าย
 * Code = ครบทั้งหน้า ค้างจนชนคำ · ชิ้นแยกเป็นแผ่นละช่อง (ขยับเองได้) แทนภาพหน้าโฮมแผ่นเดียว
 * ทับวิดเจ็ตเดิมทั้งจอ แล้ว BenchScreen ซ่อนวิดเจ็ตเมื่อพื้นขึ้นเต็ม
 */
function paintWall() {
  const w = DEVICE.hw * 2
  const h = DEVICE.hh * 2
  const cv = document.createElement('canvas')
  cv.width = w * PX
  cv.height = h * PX
  const g = cv.getContext('2d')!
  g.scale(PX, PX)
  g.beginPath()
  g.roundRect(0, 0, w, h, DEVICE.r)
  g.clip()
  const bg = g.createLinearGradient(0, h, w, 0)
  bg.addColorStop(0, '#6fb6ec')
  bg.addColorStop(0.45, '#3a86d4')
  bg.addColorStop(1, '#1a4ea6')
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
/** ช่องแอปหนึ่งช่อง (ขาวมนแผ่นเดียว ใช้ร่วมทุกช่อง — ความใสเป็นของวัสดุแต่ละช่อง) */
function paintSlot() {
  const S = 128
  const cv = document.createElement('canvas')
  cv.width = S
  cv.height = S
  const g = cv.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.roundRect(2, 2, S - 4, S - 4, (S - 4) * 0.24)
  g.fill()
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
/** สุ่มคงที่ต่อช่อง (ทิศบิน ลำดับ มุมหมุน) */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
/** วงแสงรอบไอคอนตอนลงช่อง (ขอบสี่เหลี่ยมมนสีขาว) */
function paintRing() {
  const S = 256
  const cv = document.createElement('canvas')
  cv.width = S
  cv.height = S
  const g = cv.getContext('2d')!
  g.strokeStyle = '#ffffff'
  g.lineWidth = 10
  g.shadowColor = 'rgba(255, 255, 255, 0.9)'
  g.shadowBlur = 16
  g.beginPath()
  g.roundRect(24, 24, S - 48, S - 48, (S - 48) * 0.24)
  g.stroke()
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
/**
 * แถบแอปล่างจอแบบ iOS (dock — Joe 2026-12-07 "device ต้องมี app bar ด้านล่างด้วยนะเหมือน ios"): แผ่นฝ้าใสมนชิดขอบล่าง ช่องแอปสี่ช่อง
 * หน่วยท้องถิ่นของเครื่อง · inset = ห่างขอบจอ · มุมแถบซ้อนในมุมจอ (DEVICE.r) ไม่โผล่พ้น · แถวตารางที่ชนแถบไม่วาด
 */
const DOCK = { n: 4, s: 32, pad: 8, inset: 7, r: 20 }
const DOCK_H = DOCK.s + DOCK.pad * 2
const DOCK_W = DEVICE.hw * 2 - DOCK.inset * 2
const DOCK_Y = -DEVICE.hh + DOCK.inset + DOCK_H / 2
/** ขอบบนของแถบ (นับจากบนจอลงมา) */
const DOCK_TOP = DEVICE.hh * 2 - DOCK.inset - DOCK_H
/** แถบขึ้นจากล่างต้นบท Design [เริ่ม, ยาว] (สัดส่วนบท) */
const DOCK_IN = [0.04, 0.22] as const
function paintDock() {
  const PXD = 4
  const cv = document.createElement('canvas')
  cv.width = DOCK_W * PXD
  cv.height = DOCK_H * PXD
  const g = cv.getContext('2d')!
  g.scale(PXD, PXD)
  g.fillStyle = 'rgba(255, 255, 255, 0.22)'
  g.beginPath()
  g.roundRect(0.5, 0.5, DOCK_W - 1, DOCK_H - 1, DOCK.r)
  g.fill()
  g.strokeStyle = 'rgba(255, 255, 255, 0.35)'
  g.lineWidth = 1
  g.stroke()
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
/** ช่องแอปทั้งหมด (ยกเว้นช่องไอคอน) + ช่องใน dock: กลางช่อง (พิกัดท้องถิ่นของเครื่อง) · ขนาด · ความใสตั้งต้น · ลำดับเด้ง (0 = ใกล้ไอคอน) */
const CODE_SLOTS = (() => {
  const s = HOME_ICON.s
  const w = DEVICE.hw * 2
  const gap = (w - COLS * s) / (COLS + 1)
  const top = DEVICE.hh - HOME_ICON.y - s / 2
  const iy = homeIconY(CODE_ICON_ROW)
  const out: { x: number; y: number; s: number; a: number; d: number; fx: number; fy: number; fz: number; rz: number }[] = []
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      if (j === CODE_ICON_ROW && i === 1) continue
      /* แถวที่ล้นขอบล่างจอ (ภาพแผ่นเดียวเดิมตัดขอบซ่อนไว้ — แยกเป็นชิ้นแล้วจะหลุดออกนอกเครื่อง) */
      if (top + j * (s + gap * 1.25) + s > DOCK_TOP - 8) continue
      const x = gap + i * (s + gap) + s / 2 - DEVICE.hw
      const y = DEVICE.hh - (top + j * (s + gap * 1.25) + s / 2)
      const n = out.length
      /* จุดออกบิน: กระจายออกนอกจอตามทิศจากไอคอน + สุ่ม · หมุนตั้งต้น */
      const ang = Math.atan2(y - iy, x) + (hash(n) - 0.5) * 1.2
      out.push({ x, y, s, a: 0.16 + 0.06 * ((i + j) % 2), d: Math.hypot(x, y - iy), fx: Math.cos(ang) * (150 + hash(n + 9) * 90), fy: Math.sin(ang) * (150 + hash(n + 9) * 90) + 60, fz: 60 + hash(n + 3) * 80, rz: (hash(n + 5) - 0.5) * 2.4 })
    }
  /* ช่องใน dock: เรียงเท่ากันในแถบ · บินขึ้นจากใต้จอ */
  const dg = (DOCK_W - DOCK.n * DOCK.s) / (DOCK.n + 1)
  for (let i = 0; i < DOCK.n; i++) {
    const n = out.length
    const x = -DOCK_W / 2 + dg + DOCK.s / 2 + i * (DOCK.s + dg)
    out.push({ x, y: DOCK_Y, s: DOCK.s, a: 0.3, d: Math.hypot(x, DOCK_Y - iy), fx: (hash(n + 9) - 0.5) * 120, fy: -170 - hash(n + 9) * 80, fz: 60 + hash(n + 3) * 80, rz: (hash(n + 5) - 0.5) * 2.4 })
  }
  const dm = Math.max(...out.map((o) => o.d))
  /* ลำดับ: ใกล้ไอคอนก่อน + สุ่มนิด ไม่ให้ขึ้นเป็นวงเรียบ */
  out.forEach((o, n) => (o.d = Math.min(1, o.d / dm + (hash(n + 17) - 0.5) * 0.18)))
  return out
})()
/** จังหวะประกอบในบท Design (สัดส่วนบท): ช่องเด้งเข้า [เริ่ม, ช่วงไล่ระยะ, ยาวต่อช่อง] · ไอคอนลง [เริ่ม, ยาว] */
const SLOT_IN = [0.1, 0.42, 0.24] as const
const ICON_IN = [0.62, 0.26] as const
/** วงแสงขยายจากไอคอนตอนลงช่อง [เริ่ม, ยาว] (สัดส่วนบท Design) */
const RING_IN = [0.84, 0.16] as const
const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3)
const backOut = (x: number) => {
  const c = 1.70158
  const u = Math.min(1, Math.max(0, x)) - 1
  return 1 + (c + 1) * u * u * u + c * u * u
}

/**
 * บท Code (Joe 2026-12-13 "Code ไหลลงจอเติมแอป คู่กับ dock stack"):
 * อักขระไหลลงจากคำ Code ตัวใหญ่ลงจอ ตกลงช่องแอปทีละช่อง → ช่องกลายเป็นจอ terminal อักขระกองขึ้นจากล่าง (สีตามปกงานจริง)
 * → แสงสแกนกวาดลง เผยปกงานจริง (WORKS — ผลงานจริงของ Joe ไม่ใช่ของสมมุติ) · จากนั้น dock เติมเครื่องมือที่ใช้ทำเว็บนี้จริง
 * (React · TypeScript · three.js · Tailwind CSS — โลโก้จาก simple-icons ที่ติดตั้งอยู่แล้ว)
 * จังหวะเป็นสัดส่วนบท Code: ช่องที่ n คอมไพล์ [COMPILE.at + n × step, ยาว len] (ไล่อ่านซ้าย→ขวา บน→ล่าง) · dock [DOCK_FILL.at + i × step, len]
 * ทั้งหมดจบก่อนเครื่องเอียงลงวางบนมือ (PALM_IN ≈ 0.42 — workMotion)
 */
const GRID_N = CODE_SLOTS.length - DOCK.n
const COMPILE = { at: 0.06, step: 0.02, len: 0.12 }
const DOCK_FILL = { at: 0.3, step: 0.025, len: 0.07 }
/** อักขระตกต่อช่อง · ขนาดอักขระ (หน่วยเครื่อง) */
const DROP_N = 10
const DROP_S = 12
const GLYPHS = '01{}<>/;=+*#()[]'
/** แผ่นอักขระ 4×4 (ขาวบนใส) — ใช้ทั้งอักขระที่ตกและอักขระในช่องที่กำลังคอมไพล์ */
function paintGlyphs() {
  const S = 256
  const cv = document.createElement('canvas')
  cv.width = S
  cv.height = S
  const g = cv.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.font = 'bold 50px ui-monospace, Menlo, Consolas, monospace'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  ;[...GLYPHS].forEach((c, i) => g.fillText(c, (i % 4) * 64 + 32, Math.floor(i / 4) * 64 + 34))
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.NoColorSpace
  return tex
}
/** ไอคอนแอปใน dock: แผ่นมนสีแบรนด์ + โลโก้ (path 24×24 ของ simple-icons) · bg/fg = สีแผ่น/สีโลโก้ */
const DOCK_APPS = [
  { icon: siReact, bg: '#20232a', fg: '#' + siReact.hex },
  { icon: siTypescript, bg: '#' + siTypescript.hex, fg: '#ffffff' },
  { icon: siThreedotjs, bg: '#111111', fg: '#ffffff' },
  { icon: siTailwindcss, bg: '#0f172a', fg: '#' + siTailwindcss.hex },
]
function paintApp(app: (typeof DOCK_APPS)[number]) {
  const S = 128
  const cv = document.createElement('canvas')
  cv.width = S
  cv.height = S
  const g = cv.getContext('2d')!
  g.fillStyle = app.bg
  g.beginPath()
  g.roundRect(2, 2, S - 4, S - 4, (S - 4) * 0.24)
  g.fill()
  g.save()
  g.translate(S * 0.22, S * 0.22)
  g.scale((S * 0.56) / 24, (S * 0.56) / 24)
  g.fillStyle = app.fg
  g.fill(new Path2D(app.icon.path))
  g.restore()
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
const SLOT_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`
/**
 * ช่องแอปที่กำลังคอมไพล์ — ค่าสีดิบ sRGB เข้าออกตรง (เท็กซ์เจอร์ NoColorSpace · ไม่แปลงสีตอนเขียน) ให้ตรงกับแผ่น MeshBasic รอบ ๆ
 * uA = ความใสของช่องว่าง (placeholder) · uFill = แถวอักขระที่กองแล้ว (จากล่าง) · uScan = แสงสแกนเผยปก (จากบน) · uCrop = ตัดปกเป็นจัตุรัสกลางภาพ
 */
const SLOT_FS = /* glsl */ `
uniform sampler2D uMap;
uniform sampler2D uGlyph;
uniform vec4 uCrop;
uniform float uOp;
uniform float uA;
uniform float uFill;
uniform float uScan;
uniform float uTime;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rbox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  float d = rbox(vUv - 0.5, vec2(0.485), 0.235);
  float aa = fwidth(d);
  float mask = 1.0 - smoothstep(-aa, aa, d);
  float N = 8.0;
  vec2 cell = floor(vUv * N);
  vec2 lc = fract(vUv * N);
  float landed = step(cell.y + 1.0, uFill * (N + 1.0));
  float gi = floor(hash(cell + floor(uTime * 9.0 + hash(cell.yx) * 7.0)) * 16.0);
  vec2 guv = (vec2(mod(gi, 4.0), 3.0 - floor(gi / 4.0)) + lc) / 4.0;
  float ga = texture2D(uGlyph, guv).a;
  vec3 cc = texture2D(uMap, (cell + 0.5) / N * uCrop.xy + uCrop.zw).rgb;
  float comp = smoothstep(0.0, 0.12, uFill);
  vec3 col = mix(vec3(1.0), vec3(0.04, 0.08, 0.17), comp);
  float a = mix(uA, 0.92, comp);
  col = mix(col, min(vec3(1.0), cc * 1.3 + 0.12), ga * landed);
  float on = step(0.001, uScan);
  float line = 1.0 - uScan;
  float rev = smoothstep(line - 0.012, line + 0.012, vUv.y) * on;
  col = mix(col, texture2D(uMap, vUv * uCrop.xy + uCrop.zw).rgb, rev);
  a = mix(a, 1.0, rev);
  col += vec3(0.55, 0.85, 1.0) * exp(-pow((vUv.y - line) / 0.035, 2.0)) * on * step(uScan, 0.999) * 0.9;
  gl_FragColor = vec4(col, a * mask * uOp);
}
`
const DROP_VS = /* glsl */ `
attribute float aG;
attribute float aA;
varying vec2 vUv;
varying float vG;
varying float vA;
void main() {
  vUv = uv;
  vG = aG;
  vA = aA;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`
const DROP_FS = /* glsl */ `
uniform sampler2D uGlyph;
varying vec2 vUv;
varying float vG;
varying float vA;
void main() {
  vec2 guv = (vec2(mod(vG, 4.0), 3.0 - floor(vG / 4.0)) + vUv) / 4.0;
  gl_FragColor = vec4(0.82, 0.94, 1.0, texture2D(uGlyph, guv).a * vA);
}
`
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const lerpN = (a: number, b: number, t: number) => a + (b - a) * t
const DM = new THREE.Matrix4()
const DQ = new THREE.Quaternion()
const DP = new THREE.Vector3()
const DS = new THREE.Vector3()
const DE = new THREE.Euler()

export function CodeHome() {
  const g = useRef<THREE.Group>(null)
  const slotRefs = useRef<(THREE.Mesh | null)[]>([])
  const iconRef = useRef<THREE.Mesh>(null)
  const ringRef = useRef<THREE.Mesh>(null)
  const dockRef = useRef<THREE.Mesh>(null)
  const icon = useTexture('/favicon-512.png')
  const covers = useTexture(Array.from({ length: GRID_N }, (_, n) => WORKS[n % WORKS.length].img))
  const dropRef = useRef<THREE.InstancedMesh>(null)
  const appRefs = useRef<(THREE.Mesh | null)[]>([])
  const res = useMemo(() => {
    icon.colorSpace = THREE.SRGBColorSpace
    icon.anisotropy = 4
    const glyph = paintGlyphs()
    /* ปกงาน: สำเนาเท็กซ์เจอร์ (แคชของ useTexture ใช้ร่วมกับฉากอื่น — ไม่แตะ colorSpace ของต้นฉบับ) ค่าดิบ sRGB · ตัดจัตุรัสกลางภาพ */
    const coverTex = covers.map((t) => {
      const c = t.clone()
      c.colorSpace = THREE.NoColorSpace
      c.anisotropy = 4
      c.needsUpdate = true
      return c
    })
    const gridMats = coverTex.map((t) => {
      const im = t.image as { width: number; height: number }
      const ar = im.width / im.height
      const crop = ar > 1 ? new THREE.Vector4(1 / ar, 1, (1 - 1 / ar) / 2, 0) : new THREE.Vector4(1, ar, 0, (1 - ar) / 2)
      return new THREE.ShaderMaterial({
        vertexShader: SLOT_VS,
        fragmentShader: SLOT_FS,
        uniforms: { uMap: { value: t }, uGlyph: { value: glyph }, uCrop: { value: crop }, uOp: { value: 0 }, uA: { value: 0.2 }, uFill: { value: 0 }, uScan: { value: 0 }, uTime: { value: 0 } },
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
    })
    const n = GRID_N * DROP_N
    const dropGeo = new THREE.PlaneGeometry(1, 1)
    dropGeo.setAttribute('aG', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => Math.floor(hash(i * 3.7 + 1) * 16)), 1))
    const aA = new THREE.InstancedBufferAttribute(new Float32Array(n), 1)
    aA.setUsage(THREE.DynamicDrawUsage)
    dropGeo.setAttribute('aA', aA)
    const dropMat = new THREE.ShaderMaterial({ vertexShader: DROP_VS, fragmentShader: DROP_FS, uniforms: { uGlyph: { value: glyph } }, transparent: true, depthTest: false, depthWrite: false })
    const appTex = DOCK_APPS.map(paintApp)
    const appMats = appTex.map((t) => new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 }))
    const wall = paintWall()
    const slot = paintSlot()
    const ring = paintRing()
    const dock = paintDock()
    const opts = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false }
    return {
      wall,
      slot,
      plane: new THREE.PlaneGeometry(1, 1),
      wallMat: new THREE.MeshBasicMaterial({ map: wall, ...opts }),
      slotMats: CODE_SLOTS.map(() => new THREE.MeshBasicMaterial({ map: slot, ...opts })),
      iconMat: new THREE.MeshBasicMaterial({ map: icon, ...opts }),
      ring,
      ringMat: new THREE.MeshBasicMaterial({ map: ring, ...opts }),
      dock,
      dockMat: new THREE.MeshBasicMaterial({ map: dock, ...opts }),
      glyph,
      coverTex,
      gridMats,
      dropGeo,
      dropMat,
      aA,
      appTex,
      appMats,
    }
  }, [icon, covers])
  useEffect(
    () => () => {
      res.wall.dispose()
      res.slot.dispose()
      res.ring.dispose()
      res.ringMat.dispose()
      res.dock.dispose()
      res.dockMat.dispose()
      res.plane.dispose()
      res.wallMat.dispose()
      res.slotMats.forEach((m) => m.dispose())
      res.iconMat.dispose()
      res.glyph.dispose()
      res.coverTex.forEach((t) => t.dispose())
      res.gridMats.forEach((m) => m.dispose())
      res.dropGeo.dispose()
      res.dropMat.dispose()
      res.appTex.forEach((t) => t.dispose())
      res.appMats.forEach((m) => m.dispose())
    },
    [res],
  )
  useFrame(() => {
    const gg = g.current
    if (!gg) return
    const story = document.getElementById('what-i-do')
    if (!story || !deviceMat.ok) {
      gg.visible = false
      return
    }
    const b = workBeats(storySv2(Math.max(0, -story.getBoundingClientRect().top / (window.innerHeight || 1))))
    const k = codeHomeK(b)
    gg.visible = k > 0.002
    if (!gg.visible) return
    res.wallMat.opacity = k
    /* บท Code ขึ้นไป (design = 1) ทุกชิ้นครบ */
    const d = b.design
    /* dock: ขึ้นจากขอบล่างจอ */
    const dk = dockRef.current
    if (dk) {
      const q = Math.min(1, Math.max(0, (d - DOCK_IN[0]) / DOCK_IN[1]))
      dk.visible = q > 0.001
      res.dockMat.opacity = Math.min(1, q * 1.6) * k
      dk.position.y = DOCK_Y - 70 * (1 - easeOut(q))
    }
    CODE_SLOTS.forEach((sl, n) => {
      const m = slotRefs.current[n]
      if (!m) return
      const q = Math.min(1, Math.max(0, (d - SLOT_IN[0] - Math.max(0, sl.d) * SLOT_IN[1]) / SLOT_IN[2]))
      m.visible = q > 0.001
      const op = Math.min(1, q * 2.2) * k
      if (n < GRID_N) {
        const u = res.gridMats[n].uniforms
        const t0 = COMPILE.at + n * COMPILE.step
        u.uOp.value = op
        u.uA.value = sl.a
        u.uFill.value = clamp01((b.code - t0 - COMPILE.len * 0.12) / (COMPILE.len * 0.5))
        u.uScan.value = clamp01((b.code - t0 - COMPILE.len * 0.66) / (COMPILE.len * 0.3))
        u.uTime.value = performance.now() / 1000
      } else res.slotMats[n].opacity = sl.a * op
      /* บินเข้าจากนอกจอ (เข้าหากล้องนิด) หมุนเข้าที่ เกินแล้วคืน · ลงช่องแล้วยุบ-ยืดหนึ่งที */
      const e = easeOut(q)
      const o = backOut(q)
      m.position.set(sl.x + sl.fx * (1 - e), sl.y + sl.fy * (1 - e), 11 + sl.fz * (1 - e))
      m.rotation.z = sl.rz * (1 - o)
      const sq = q > 0.72 && q < 1 ? Math.sin(((q - 0.72) / 0.28) * Math.PI) * 0.14 : 0
      const sc = sl.s * Math.max(0.001, 0.55 + 0.45 * o)
      m.scale.set(sc * (1 + sq), sc * (1 - sq), 1)
    })
    const ic = iconRef.current
    if (ic) {
      const q = Math.min(1, Math.max(0, (d - ICON_IN[0]) / ICON_IN[1]))
      ic.visible = q > 0.001
      res.iconMat.opacity = Math.min(1, q * 2.5) * k
      /* หล่นจากเหนือจอ (ใกล้กล้อง ตัวใหญ่ เอียง) แล้วลงช่องกลางจอ · ยุบ-ยืดตอนกระทบ */
      const e = easeOut(q)
      const o = backOut(q)
      const iy = homeIconY(CODE_ICON_ROW)
      ic.position.set(HOME_ICON.x, iy + 230 * (1 - e), 11 + 140 * (1 - e))
      ic.rotation.z = -0.5 * (1 - o)
      const sq = q > 0.7 && q < 1 ? Math.sin(((q - 0.7) / 0.3) * Math.PI) * 0.2 : 0
      const sc = HOME_ICON.s * (1 + 0.5 * (1 - o))
      ic.scale.set(sc * (1 + sq), sc * (1 - sq), 1)
    }
    /* วงแสงขยายออกจากไอคอนตอนลงช่อง */
    const rg = ringRef.current
    if (rg) {
      const r = Math.min(1, Math.max(0, (d - RING_IN[0]) / RING_IN[1]))
      rg.visible = r > 0.001 && r < 0.999
      res.ringMat.opacity = (1 - r) * 0.9 * k
      rg.scale.setScalar(HOME_ICON.s * (1 + easeOut(r) * 1.6))
    }
    /* อักขระไหลจากคำ Code (เหนือจอ) ลงช่องที่กำลังคอมไพล์ — ตกแบบเร่ง จางตอนแตะช่อง */
    const dm = dropRef.current
    if (dm) {
      const c = b.code
      const live = c > COMPILE.at && c < COMPILE.at + (GRID_N - 1) * COMPILE.step + COMPILE.len
      dm.visible = live && k > 0.01
      if (dm.visible) {
        for (let n = 0; n < GRID_N; n++) {
          const sl = CODE_SLOTS[n]
          const t0 = COMPILE.at + n * COMPILE.step
          for (let j = 0; j < DROP_N; j++) {
            const i = n * DROP_N + j
            const st = t0 + (j / DROP_N) * COMPILE.len * 0.45
            const u = (c - st) / (COMPILE.len * 0.24)
            if (u <= 0 || u >= 1) {
              res.aA.setX(i, 0)
              DM.makeScale(0, 0, 0)
              dm.setMatrixAt(i, DM)
              continue
            }
            const e = u * u
            const hx = hash(i * 1.31 + 7)
            const hy = hash(i * 2.17 + 3)
            DP.set(
              sl.x + (hx - 0.5) * sl.s * 1.4 * (1 - e) + (hx - 0.5) * sl.s * 0.5 * e,
              lerpN(DEVICE.hh + 40 + hy * 160, sl.y + (hy - 0.5) * sl.s * 0.4, e),
              lerpN(40 + hy * 50, 12, e),
            )
            DQ.setFromEuler(DE.set(0, 0, (hx - 0.5) * 0.6 * (1 - e)))
            DS.setScalar(DROP_S * (1 + 0.4 * (1 - e)))
            DM.compose(DP, DQ, DS)
            dm.setMatrixAt(i, DM)
            res.aA.setX(i, Math.min(1, u * 5) * (1 - clamp01((u - 0.85) / 0.15)) * k)
          }
        }
        dm.instanceMatrix.needsUpdate = true
        res.aA.needsUpdate = true
      }
    }
    /* dock: เครื่องมือที่ใช้ทำเว็บนี้ เด้งขึ้นแทนช่องว่างทีละช่อง */
    DOCK_APPS.forEach((_, i) => {
      const m = appRefs.current[i]
      if (!m) return
      const sl = CODE_SLOTS[GRID_N + i]
      const q = clamp01((b.code - DOCK_FILL.at - i * DOCK_FILL.step) / DOCK_FILL.len)
      m.visible = q > 0.001 && k > 0.01
      if (!m.visible) return
      res.appMats[i].opacity = Math.min(1, q * 3) * k
      const o = backOut(q)
      m.position.set(sl.x, sl.y + 26 * (1 - easeOut(q)), 11.2)
      m.scale.setScalar(sl.s * Math.max(0.001, 0.4 + 0.6 * o))
    })
    gg.matrix.copy(M.fromArray(deviceMat.e))
    gg.matrixWorldNeedsUpdate = true
  })
  return (
    <group ref={g} matrixAutoUpdate={false} visible={false}>
      <mesh geometry={res.plane} material={res.wallMat} scale={[DEVICE.hw * 2, DEVICE.hh * 2, 1]} position={[0, 0, 11]} renderOrder={50} />
      <mesh ref={dockRef} geometry={res.plane} material={res.dockMat} scale={[DOCK_W, DOCK_H, 1]} position={[0, DOCK_Y, 11]} renderOrder={50.3} visible={false} />
      {CODE_SLOTS.map((sl, n) => (
        <mesh
          key={n}
          ref={(m) => {
            slotRefs.current[n] = m
          }}
          geometry={res.plane}
          material={n < GRID_N ? res.gridMats[n] : res.slotMats[n]}
          position={[sl.x, sl.y, 11]}
          renderOrder={50.5}
          visible={false}
        />
      ))}
      {DOCK_APPS.map((_, i) => (
        <mesh
          key={`app${i}`}
          ref={(m) => {
            appRefs.current[i] = m
          }}
          geometry={res.plane}
          material={res.appMats[i]}
          renderOrder={50.6}
          visible={false}
        />
      ))}
      <instancedMesh ref={dropRef} args={[res.dropGeo, res.dropMat, GRID_N * DROP_N]} renderOrder={50.7} frustumCulled={false} visible={false} />
      <mesh ref={ringRef} geometry={res.plane} material={res.ringMat} position={[HOME_ICON.x, homeIconY(CODE_ICON_ROW), 11]} renderOrder={50.8} visible={false} />
      <mesh ref={iconRef} geometry={res.plane} material={res.iconMat} position={[HOME_ICON.x, homeIconY(CODE_ICON_ROW), 11]} renderOrder={51} visible={false} />
    </group>
  )
}
