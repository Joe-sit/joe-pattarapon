import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { clamp } from '@/joespresso/scene/utils'
import { DEVICE } from '@/sections/hero/workMotion'
import { faceShot } from '@/sections/hero/FaceShot'
import { ScreenPlace } from './ScreenPlace'

/**
 * มือถือแก้วเครื่องเดิมของบท Research / Design / Code ลอยเอียงข้างมือตัวละคร
 * (Joe 2026-12-20 กระดาษ wireframe → "เปลี่ยน paper เป็น tilt phone device" → "เอา device phone ที่เคยทำไว้สิ อันที่เล่า research design code")
 *
 * ตัวเครื่อง: สัดส่วน/มุมมนเท่าเครื่องในเรื่อง (DEVICE ใน sections/hero/workMotion) · เนื้อแก้วใสขอบขาว ผิวมัน · dynamic island แก้วฝ้า
 * จอ: ภาพหน้าตัวละคร + ชั้นแสง echo สีรุ้ง ชุดเดียวกับจอเครื่องในบท Code และไอคอน Selected Work
 *     (faceShot — ปั้นจากฉาก favicon ด้วย FaceShotMaker ที่หน้าติดไว้ใต้ด่านโหลด) ยังไม่มีภาพ = จอไล่สีจาง ๆ
 *
 * ทางเข้า selected work: ชี้ = ป้าย Selected work ที่เคอร์เซอร์ (event hero-label → components/PlayerCursor) + มือนิ้วชี้ · เครื่องยกเข้าหากล้องและตั้งตรงขึ้นนิด
 * กด = เครื่องหมุนและเข้าใกล้คนดูเรื่อย ๆ จนอยู่กลางจอ แล้วกลายเป็นการ์ดใบหน้าของหน้าผลงาน (ดู WorkPhone ข้างล่าง · pages/WorksView)
 * วางด้วยพิกัดจอ (ForePhone → ScreenPlace ค่า pp*) — กล้องไหวตามเมาส์ เครื่องเลื่อนแบบของในฉาก
 */

/**
 * จอเป็นหน้าตัวละคร + echo สีรุ้ง (faceShot) หรือบล็อก placeholder สีเทา — ตอนนี้เทา (Joe "ใส่เป็นเทา ๆ ไปก่อน")
 * เทา = แบบเดียวกับกล่อง placeholder ในแผงผลงาน (pages/WorksView) · เปิดหน้าคืน = true (หน้าจะติด FaceShotMaker ตามค่านี้)
 */
export const PHONE_FACE = false

/** ตัวเครื่อง (สูง 1 หน่วย) — สัดส่วนเดียวกับ DEVICE */
const PH = 1
const PW = (DEVICE.hw / DEVICE.hh) * PH
const PR = (DEVICE.r / (DEVICE.hh * 2)) * PH
const DEPTH = 0.03
const BEVEL = 0.014
/** จอ: ขอบแก้วรอบจอบาง ๆ */
const INSET = 0.014
const SW = PW - INSET * 2
const SH = PH - INSET * 2
const SR = PR - INSET
const FRONT = DEPTH / 2 + BEVEL
/** ภาพชั้นบนจอลดเหลือเท่านี้ (จอบนหน้าแรกสูงราว 300px) */
const LW = 256
const LH = 512

function rr(g, x, y, w, h, r) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
}

/** ตัดมุมมนของภาพชั้น (นอกมุม = ใส) — ใช้กับทุกชั้น ชั้นที่ลอยออกจึงมีขอบเท่าจอ */
function roundCut(g) {
  g.globalCompositeOperation = 'destination-in'
  rr(g, 0, 0, LW, LH, (SR / SW) * LW)
  g.fillStyle = '#fff'
  g.fill()
  g.globalCompositeOperation = 'source-over'
}

/** จอก่อนภาพพร้อม: ไล่ฟ้าม่วงจาง ๆ */
function blankCanvas() {
  const c = document.createElement('canvas')
  c.width = LW
  c.height = LH
  const g = c.getContext('2d')
  const grad = g.createLinearGradient(LW, 0, 0, LH)
  grad.addColorStop(0, '#f4f6ff')
  grad.addColorStop(1, '#d9e0fa')
  g.fillStyle = grad
  g.fillRect(0, 0, LW, LH)
  roundCut(g)
  return c
}

/** บล็อก placeholder บนจอ [u0, v0, u1, v1] (สัดส่วนจอ v ลง) · icon = มีไอคอนรูปภาพจางกลางบล็อก — ลำดับที่ลอยออก */
const GRAY_BLOCKS = [
  { box: [0.08, 0.075, 0.92, 0.125], icon: false },
  { box: [0.08, 0.16, 0.92, 0.46], icon: true },
  { box: [0.52, 0.5, 0.92, 0.7], icon: true },
  { box: [0.08, 0.5, 0.48, 0.7], icon: true },
  { box: [0.08, 0.74, 0.92, 0.8], icon: false },
  { box: [0.08, 0.83, 0.92, 0.89], icon: false },
]

/** ไอคอนรูปภาพเส้นจาง (กรอบ · ดวงอาทิตย์ · ภูเขา) ชุดเดียวกับกล่องในแผงผลงาน */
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

/** จอเทา: พื้นเทาอ่อน (ไม่ลอย) + บล็อกเทาไล่สีมุมมนทีละชั้น (ลอยออก) — แต่ละชั้นเต็มจอ วาดเฉพาะบล็อกของมัน */
function grayLayers() {
  const base = document.createElement('canvas')
  base.width = LW
  base.height = LH
  const bg = base.getContext('2d')
  const grad = bg.createLinearGradient(LW, 0, 0, LH)
  grad.addColorStop(0, '#f6f7fa')
  grad.addColorStop(1, '#e8eaf0')
  bg.fillStyle = grad
  bg.fillRect(0, 0, LW, LH)
  roundCut(bg)
  const parts = GRAY_BLOCKS.map(({ box: [u0, v0, u1, v1], icon }) => {
    const c = document.createElement('canvas')
    c.width = LW
    c.height = LH
    const g = c.getContext('2d')
    const x = u0 * LW
    const y = v0 * LH
    const w = (u1 - u0) * LW
    const h = (v1 - v0) * LH
    const fill = g.createLinearGradient(x, y, x + w, y + h)
    fill.addColorStop(0, '#e2e6ee')
    fill.addColorStop(1, '#ced4e0')
    rr(g, x, y, w, h, Math.min(14, h / 2))
    g.fillStyle = fill
    g.fill()
    if (icon) photoIcon(g, x + w / 2, y + h / 2, Math.min(w, h) * 0.32)
    return c
  })
  return { base, parts }
}

/**
 * แยกภาพจอเป็นชั้นตามแผนที่ชิ้น (faceShot.idx ช่องแดง: 0 พื้น · 20·k ชั้น echo k (1 = ในสุด) · 230/240/250 หน้า/ตา/ผม)
 * คืน { base, parts } — base = พื้น (ไม่ลอย) · parts = ชั้น echo นอกสุด → ในสุด แล้วหัว (ลำดับที่ลอยออก)
 * ภาพเต็ม 512 × 1024 ตัดสัดส่วนให้เท่าจอเครื่อง (ครอปข้างเท่ากัน) แล้วย่อเหลือ LW × LH
 */
function splitLayers() {
  const { color, idx, n } = faceShot
  const W = color.width
  const H = color.height
  const cd = color.getContext('2d').getImageData(0, 0, W, H).data
  const id = idx.getContext('2d').getImageData(0, 0, W, H).data
  const make = () => {
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const g = c.getContext('2d')
    return { c, g, img: g.createImageData(W, H) }
  }
  const base = make()
  const head = make()
  const bands = Array.from({ length: n }, make)
  for (let p = 0; p < W * H; p += 1) {
    const v = id[p * 4]
    let t = base
    if (v >= 230) t = head
    else if (v >= 20 && v % 20 === 0 && v / 20 <= n) t = bands[v / 20 - 1]
    const o = p * 4
    t.img.data[o] = cd[o]
    t.img.data[o + 1] = cd[o + 1]
    t.img.data[o + 2] = cd[o + 2]
    t.img.data[o + 3] = 255
  }
  /* ครอปภาพ 1:2 ให้เท่าสัดส่วนจอ (กว้างน้อยกว่า → ตัดซ้ายขวา) */
  const sw = Math.min(W, (H * SW) / SH)
  const sx = (W - sw) / 2
  const shrink = (l) => {
    l.g.putImageData(l.img, 0, 0)
    const c = document.createElement('canvas')
    c.width = LW
    c.height = LH
    const g = c.getContext('2d')
    g.drawImage(l.c, sx, 0, sw, H, 0, 0, LW, LH)
    roundCut(g)
    return c
  }
  return { base: shrink(base), parts: [...bands.reverse().map(shrink), shrink(head)] }
}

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

/** ตัวเครื่อง: สี่เหลี่ยมมุมมนอัดหนา ขอบลบมน (ย่อรูปทรงเท่าขอบที่ยืดออก — ขนาดรวมพอดี PW × PH) */
function bodyGeometry() {
  const sh = roundRect(new THREE.Shape(), -PW / 2 + BEVEL, -PH / 2 + BEVEL, PW / 2 - BEVEL, PH / 2 - BEVEL, PR - BEVEL)
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth: DEPTH,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 5,
    curveSegments: 18,
  })
  geo.translate(0, 0, -DEPTH / 2)
  return geo
}

/** dynamic island: แคปซูลบาง ๆ บนจอ */
function islandGeometry() {
  const w = SW * 0.3
  const h = SH * 0.032
  const sh = roundRect(new THREE.Shape(), -w / 2, -h / 2, w / 2, h / 2, h / 2)
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 3, curveSegments: 12 })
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

const texOf = (c, aniso) => {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = aniso
  return t
}

const PV = new THREE.Vector3()
/** มุมทั้งสี่ของจอ (ซ้ายบน → ขวาบน → ขวาล่าง → ซ้ายล่าง) ในพิกัดเครื่อง */
const SCREEN_CORNERS = [
  [-SW / 2, SH / 2],
  [SW / 2, SH / 2],
  [SW / 2, -SH / 2],
  [-SW / 2, -SH / 2],
]

/**
 * กรอบจอบนหน้าเว็บ (px viewport): กลาง · กว้าง/สูงตามขอบจอ · มุมเอียง (องศา) · รัศมีมุม — การ์ดฝั่ง DOM รับช่วงต่อจากตรงนี้
 * ฉายสี่มุมของจอผ่านกล้องจริง
 */
function screenRect(group, camera, canvas) {
  group.updateWorldMatrix(true, false)
  const r = canvas.getBoundingClientRect()
  const p = SCREEN_CORNERS.map(([x, y]) => {
    PV.set(x, y, FRONT).applyMatrix4(group.matrixWorld).project(camera)
    return [r.left + ((PV.x + 1) / 2) * r.width, r.top + ((1 - PV.y) / 2) * r.height]
  })
  const [tl, tr, br, bl] = p
  const w = Math.hypot(tr[0] - tl[0], tr[1] - tl[1])
  const h = Math.hypot(bl[0] - tl[0], bl[1] - tl[1])
  return {
    cx: (tl[0] + tr[0] + br[0] + bl[0]) / 4,
    cy: (tl[1] + tr[1] + br[1] + bl[1]) / 4,
    w,
    h,
    angle: (Math.atan2(tr[1] - tl[1], tr[0] - tl[0]) * 180) / Math.PI,
    r: (SR / SH) * h,
  }
}

/**
 * ท่าบิน (Joe "device มี story motion transition คือมันหมุนและความลึก depth เข้าใกล้จอคนดูเรื่อย ๆ แล้วค่อยกลายเป็นการ์ด … ทุกอย่างต้อง continue seamless")
 * วินาที · ระยะหน้ากล้องตอนจบ (หน่วยฉาก) · จอสูงกี่ px ตอนจบ (ก่อนแปลงร่าง — การ์ดใบหน้าสูง frontH ใน pages/WorksView)
 * ปลายทางคิดจากกล้องจริงทุกเฟรม (กลางจอ หันตรงเข้าหาคนดู) — กล้องไหวตามเมาส์ ปลายทางบนจอก็ยังที่เดิมเป๊ะ
 */
const FLY_T = 1.2
const FLY_D = 4
const endPx = () => {
  const frontW = Math.min(window.innerWidth * 0.44, 620)
  return Math.min(window.innerHeight * 0.56, (frontW / 1.78) * 1.35)
}
/** เร่งแล้วชะลอ (cubic in-out) — ตำแหน่ง/ขนาด · หมุนหนึ่งรอบรอบแกนตั้งใช้เส้นเดียวกัน */
const inOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2)
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const F_P0 = new THREE.Vector3()
const F_Q0 = new THREE.Quaternion()
const F_S0 = new THREE.Vector3()
const F_P = new THREE.Vector3()
const F_P1 = new THREE.Vector3()
const F_Q = new THREE.Quaternion()
const F_Q1 = new THREE.Quaternion()
const F_QS = new THREE.Quaternion()
const F_DIR = new THREE.Vector3()
const F_SV = new THREE.Vector3()
const F_M = new THREE.Matrix4()
const F_PI = new THREE.Matrix4()

/**
 * มือถือในฉาก · children = ของที่ลอยหน้าเครื่องแต่ไม่หมุนตามเครื่อง (ลูกศร) — ชี้/กดติดเป็นก้อนเดียวกัน
 * กด: ลูกศรหาย · เครื่องหมุนหนึ่งรอบพร้อมเคลื่อนเข้าหากล้องจนมาอยู่กลางจอ หันหน้าตรง ใหญ่ขึ้นเรื่อย ๆ (บล็อกบนจอจางระหว่างทาง)
 *   ถึงปลายทาง = ส่ง hero-works { open: true, rect } ให้การ์ดฝั่ง DOM (pages/WorksView) วางทับกรอบเดียวกันพอดีแล้วแปลงร่างต่อ · เครื่องซ่อน
 * แผงปิด: การ์ดหดกลับมาเป็นกรอบเดิมแล้วส่ง hero-works { open: false } → เครื่องโผล่ที่ปลายทางแล้วบินย้อนกลับที่เดิม
 */
export function WorkPhone({ rotation = [0, 0, 0], children }) {
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  const root = useRef()
  const tilt = useRef()
  const extra = useRef()
  const hover = useRef(0)
  const lift = useRef(0)
  /** dir: 1 บินเข้า · −1 บินกลับ · 0 นิ่ง · t 0..1 · held = อยู่ในโหมดผลงาน (เครื่องซ่อน/บิน) · hide = ซ่อนเครื่องอีกกี่เฟรม (−1 = ไม่นับ) */
  const fly = useRef({ dir: 0, t: 0, held: false, hide: -1 })
  /** ภาพจอจาก faceShot พร้อมเมื่อไร (ver เปลี่ยน) — ถามทุก 250ms จนได้ แล้วเลิก · จอเทาไม่ต้องรอ */
  const [shotVer, setShotVer] = useState(faceShot.color ? faceShot.ver : 0)
  useEffect(() => {
    if (!PHONE_FACE || shotVer) return undefined
    const id = window.setInterval(() => {
      if (faceShot.color && faceShot.idx) setShotVer(faceShot.ver || 1)
    }, 250)
    return () => window.clearInterval(id)
  }, [shotVer])

  const res = useMemo(() => {
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy())
    const body = bodyGeometry()
    const glassFace = new THREE.PlaneGeometry(SW, SH)
    const island = islandGeometry()
    /* แก้วใส: ขาวโปร่งครึ่งหนึ่ง ผิวมันสะท้อนสภาพแวดล้อม — เห็นเป็นขอบแก้วรอบจอ (จอทึบอยู่หน้าผิวหน้าเครื่อง) */
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#f4f6ff',
      transparent: true,
      opacity: 0.55,
      roughness: 0.08,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      emissive: '#ffffff',
      emissiveIntensity: 0.18,
      depthWrite: false,
    })
    const islandMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, roughness: 0.15, clearcoat: 1, emissive: '#ffffff', emissiveIntensity: 0.3 })
    const layers = !PHONE_FACE ? grayLayers() : shotVer ? splitLayers() : { base: blankCanvas(), parts: [] }
    const baseTex = texOf(layers.base, aniso)
    /*
     * จอไม่รับแสง ไม่ผ่านตัวแมปโทน = สีตรงกับภาพเป๊ะ — การ์ดฝั่ง DOM ใช้ไล่สี CSS ชุดเดียวกัน สลับตัวตอนจบท่าบินจึงไม่เห็นรอย
     * สองหน้า: หมุนรอบตัวกลางทาง ด้านหลังเห็นจอทะลุแก้ว (ไม่ใช่แผ่นแก้วว่าง)
     */
    const baseMat = new THREE.MeshBasicMaterial({ map: baseTex, alphaTest: 0.5, toneMapped: false, side: THREE.DoubleSide })
    const bits = layers.parts.map((c) => {
      const map = texOf(c, aniso)
      const mat = new THREE.MeshBasicMaterial({
        map,
        toneMapped: false,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        side: THREE.DoubleSide,
      })
      return { map, mat }
    })
    return { body, glassFace, island, bodyMat, islandMat, baseTex, baseMat, bits }
  }, [gl, shotVer])
  useEffect(
    () => () => {
      for (const k of ['body', 'glassFace', 'island', 'bodyMat', 'islandMat', 'baseTex', 'baseMat']) res[k].dispose()
      for (const b of res.bits) {
        b.map.dispose()
        b.mat.dispose()
      }
    },
    [res],
  )

  /* แผงปิด (การ์ดหดกลับเป็นกรอบจอแล้ว) = เครื่องโผล่ที่ปลายทาง แล้วบินย้อนกลับ */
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
    if (f.dir !== 0) {
      f.t = clamp(f.t + (Math.min(dt, 0.05) * f.dir) / FLY_T, 0, 1)
      const u = inOut(f.t)
      /* ปลายทาง: กลางจอ ห่างกล้อง FLY_D หันหน้าตรง · ขนาดให้จอสูง endPx() บนจอ */
      const cam = state.camera
      cam.getWorldDirection(F_DIR)
      cam.getWorldPosition(F_P1).addScaledVector(F_DIR, FLY_D)
      cam.getWorldQuaternion(F_Q1)
      const perPx = (2 * FLY_D * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(1, state.size.height)
      const s1 = (endPx() * perPx) / SH
      F_P.lerpVectors(F_P0, F_P1, u)
      /* หมุนหนึ่งรอบรอบแกนตั้งของเครื่องระหว่างทาง (เริ่ม/จบที่ศูนย์ — ท่าเริ่มกับท่าจบตรงกันพอดี) */
      F_Q.slerpQuaternions(F_Q0, F_Q1, u).multiply(F_QS.setFromAxisAngle(Y_AXIS, Math.PI * 2 * u))
      F_M.compose(F_P, F_Q, F_SV.setScalar(F_S0.x + (s1 - F_S0.x) * u))
      tg.parent.updateWorldMatrix(true, false)
      F_PI.copy(tg.parent.matrixWorld).invert().multiply(F_M).decompose(tg.position, tg.quaternion, tg.scale)
      /* บล็อกบนจอจางช่วงท้าย — จบท่าบินจอว่างเท่าการ์ดฝั่ง DOM */
      const fade = 1 - clamp((u - 0.5) / 0.4, 0, 1)
      for (const b of res.bits) b.mat.opacity = fade
      if (f.dir === 1 && f.t >= 1) {
        f.dir = 0
        const rect = screenRect(tg, cam, gl.domElement)
        window.dispatchEvent(new CustomEvent('hero-works', { detail: { open: true, rect } }))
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
    /* ชี้ = เครื่องยกเข้าหากล้อง + ตั้งตรงขึ้นนิด (หน่วง) */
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
        <mesh geometry={res.glassFace} material={res.baseMat} position={[0, 0, FRONT + 0.001]} />
        {res.bits.map((b, i) => (
          <mesh key={i} geometry={res.glassFace} material={b.mat} position={[0, 0, FRONT + 0.003 + i * 0.0008]} />
        ))}
        <mesh geometry={res.island} material={res.islandMat} position={[0, SH / 2 - SH * 0.045, FRONT + 0.012]} />
        <mesh geometry={res.body} material={res.bodyMat} />
      </group>
      <group ref={extra}>{children}</group>
    </group>
  )
}

/** ลูกศรกระจกฝ้าหน้าเครื่อง — ผิวมัน (clearcoat) ไล่สีจากจุดยอด */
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

/** วางเครื่อง + ลูกศรที่จุดบนจอ (ค่า pp* — ดู ScreenPlace) */
export function ForePhone({ children }) {
  return <ScreenPlace prefix="pp">{children}</ScreenPlace>
}
