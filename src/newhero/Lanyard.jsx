import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { SITE } from '@/config/site'
import { logoCanvas } from '@/joespresso/logoDraw'

/**
 * ป้ายห้อยคอพนักงานของตัวละคร (Joe 2026-12-19 "ป้ายห้อยคอ ... พริ้วโดนลมไปตาม movement")
 *
 * อยู่ในกลุ่ม root ของ Mascot (ลูกพี่น้องของโมเดล) — พิกัดทุกตัวเลขในไฟล์นี้เป็นหน่วยของโมเดล
 * วัดจากฉากจริง: ลำตัว (เสื้อ) x ±0.71 · y −2.24..−0.62 · z ±0.33 (หน้าอก +z) · คอ y −0.68..−0.5 รัศมี ~0.26
 *
 * ฟิสิกส์: Verlet — สายเป็นโซ่เส้นเดียว ข้างคอซ้าย → คลิปกลางอก → ข้างคอขวา (ปลายสองข้างตรึงกับคอ)
 * ป้ายเป็นลูกตุ้มห้อยจากคลิป (อนุภาคก้นป้าย) · ชนกับลำตัวแบบกล่อง (ดันออกด้านที่จมน้อยสุด)
 *
 * สองโหมด:
 *   freeze (ค่าเริ่ม) — ฉาก hero เป็นภาพค้าง (Joe: "ให้มันปริวไปด้านหลังแล้ว freeze ไว้เลย เพราะ scene นี้คือ freeze frame")
 *     แก้ท่าครั้งเดียวตอน mount ในพิกัดโมเดล: ลมปะทะหน้าตามทิศที่ตัวละครไถ แล้วค้างท่านั้นติดลำตัว ไม่มีงานต่อเฟรม
 *     ทิศไถวัดจากฉากจริง: ช่วงพุ่งของทางเข้า root เคลื่อนตามแกน +x ของตัวเอง (≈ 1, 0.1, 0) → "ด้านหลัง" = −x
 *   live — จำลองในพิกัดโลกทุกเฟรม (ความเฉื่อย + ลมกระโชกชุดเดียวกับเสื้อ) เก็บไว้เผื่อฉากที่ไม่ได้ค้าง
 *
 * หน้าตา (Joe "ขยายป้ายให้ใหญ่ขึ้นหน่อย ป้ายยังไม่เลิศ"): บัตรพนักงานจริงจัง — การ์ดพลาสติกมุมมนเคลือบเงา
 * หัวส้มมีโลโก้ JOE · รูปพอร์เทรตจริง · ชื่อจริง · ป้ายตำแหน่ง · หลังบัตรส้มโลโก้ขาว · สายพิมพ์โลโก้ซ้ำ · คลิปโลหะ + ห่วง
 * ข้อมูลบนบัตรจริงทั้งหมด (SITE · รูป public/photos/joe-portrait.jpg ที่หน้า What I do ใช้) — ไม่มีรหัส/บาร์โค้ดสมมุติ
 */

/** ลำตัวสำหรับชน (หน่วยโมเดล) */
const TORSO = { x0: -0.71, x1: 0.71, y0: -2.24, y1: -0.62, z0: -0.33, z1: 0.33 }
/**
 * หัว (รวมผม) สำหรับชน — วัดจากฉาก x −0.67..0.6 · y −0.55..0.76 · z −0.57..0.54
 * ท่าปลิวขึ้นบนซ้าย สายฝั่งขวาต้องข้ามมาอีกข้างของคอ ไม่มีกล่องนี้สายพาดทะลุคาง/หน้า — มีแล้วสายอ้อมไปหลังหัว
 * หัวหันตามเมาส์ได้นิดหน่อย ท่าค้างแก้ไว้ที่หัวตรง (ส่วนที่อ้อมหลังหัวอยู่ลึกพอ ไม่โผล่ทะลุตอนหัวหัน)
 */
const HEAD = { x0: -0.7, x1: 0.63, y0: -0.56, y1: 0.78, z0: -0.6, z1: 0.57 }
/**
 * คอ (สำหรับชน) — ประมาณจากโมเดล (คอ y −0.68..−0.5 ซ่อนใต้หัวที่ยื่นเกินลำตัว) กันสายลอดทะลุคอตอนลมดันไปหลัง
 */
const NECK = { x0: -0.26, x1: 0.26, y0: -0.7, y1: -0.5, z0: -0.24, z1: 0.24 }
/**
 * จุดตรึงสาย: ปกเสื้อหน้าคอ (หน้าอกใต้ขอบบนลำตัว) · ทางผ่านตอนวางตั้งต้น · คลิปกลางอก
 * Joe 2026-12-20 "lanyard ไม่เห็นจะคล้องที่คอเลย": เดิมตรึงข้างคอกลางลำตัว (z 0) ใต้หัวที่ยื่นเกินลำตัว
 * สายออกจากใต้หัวแล้วอ้อมหลังหัวทั้งเส้น กล้องไม่เห็นช่วงคอ — ย้ายมาตรึงที่ปกหน้า สายข้างขวาจึงพาดหน้าคอใต้คางก่อนปลิว
 */
const ANCHOR = { x: 0.2, y: -0.66, z: 0.345 }
const COLLAR = { x: 0.12, y: -1.0, z: 0.37 }
const CLIP0 = { x: 0, y: -1.55, z: 0.37 }
/** ปล้องต่อข้าง · ความยาวสายต่อข้าง (สายยาว — ปลิวแรงแล้วลากป้ายออกไปไกล) · ความกว้างสาย */
const SEG = 10
const N = SEG * 2 + 1
const MID = SEG
const STRAP_LEN = 2.0
const STRAP_W = 0.085
/** ป้าย: กว้าง · สูง · หนา · มุมมน · ระยะคลิปถึงขอบบนป้าย (Joe 2026-12-19 "lanyard ใหญ่ไป เอาสายยาว ๆ" — ย่อจาก 0.56×0.8) */
const CARD = { w: 0.44, h: 0.63, d: 0.026, r: 0.04, gap: 0.06 }
/** แรงโน้มถ่วง/ลม หน่วยโมเดลต่อวินาที² */
const GRAVITY = 14
const DAMP = 0.982
const ITER = 12

/**
 * ท่าค้าง (Joe "ปริวขึ้นไปด้านบนซ้ายจอ และหลังตัวละครเล็กน้อย"): ลมในพิกัดโมเดล −x (ซ้ายจอ = หลังทิศไถ) · +y ขึ้น · −z หลังตัวนิด
 * แรงลม ~2.9 เท่าแรงโน้มถ่วง · สายรับลมเต็มแรง (strapK 1) — สายห้อยด้วยน้ำหนักตัวเองจะดึงคลิปลงมาติดไหล่
 * ผลที่ได้ (แก้ใน Node ด้วยโค้ดชุดนี้): คลิป (−1.48, −0.04, −0.45) · ก้นป้าย (−1.97, 0.34, −0.75) = ข้างหัวฝั่งซ้ายจอ เยื้องหลังตัว
 * สายทั้งสองออกจากปกหน้าคอ เส้นขวาพาดหน้าคอใต้คางมาฝั่งซ้าย แล้วทั้งคู่ไล่ตามบ่าซ้ายอ้อมข้างหัวไปหลัง (ลม z −0.6: ตรึงที่ปกหน้าแล้ว
 * ต้องลมไปหลังแรงขึ้นจากเดิม −0.3 ป้ายถึงอยู่หลังตัวเท่าท่าเดิม) — สายต้องยาว (STRAP_LEN 2) คลิปถึงจะออกไปได้ไกลพ้นหัว
 * หน้าบัตรหันตามอก แล้วบิดรอบแกนตั้งของบัตร (yaw) −1.0 ให้หน้าป้ายหันเข้ากล้อง (Joe 2026-12-20 "หัน lanyard ให้เห็นป้ายชื่อเข้าหากล้องเล็กน้อย" · +0.15 เดิมเกือบตะแคง · บวกยิ่งหันหนี)
 */
const FREEZE = { wind: [-1, 1.1, -0.6], acc: 40, strapK: 1, yaw: -1.0, steps: 900, dt: 1 / 120 }
/** โหมด live: ลมคูณแรงลมของเสื้อ (wind.amp ค่าเริ่ม 0.15 = WIND_AT_DEFAULT) · วาร์ปเกินนี้ (หน่วยโมเดล) = วางสายใหม่ */
const WIND_AT_DEFAULT = 8
const TELEPORT = 2.5

/** ส้มเดียวกับปุ่มสวิตช์ฝั่ง Design (newhero/Switch KNOB_DESIGN) · กรมท่าของตัวหนังสือหน้า */
const ORANGE = '#ff6a1a'
const INK = '#1d2433'
/** รูปบนบัตร — ด่านโหลดดึงไว้ก่อนแล้ว (final2026Assets) */
const BADGE_PHOTO = '/photos/joe-portrait.jpg'

const IDENTITY = new THREE.Matrix4()
const _m = new THREE.Matrix4()
const _mi = new THREE.Matrix4()
const _v = new THREE.Vector3()
const _c = new THREE.Vector3()
const _w = new THREE.Vector3()
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _up = new THREE.Vector3()
const _fw = new THREE.Vector3()
const _rt = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()

const FONT = '"Open Runde", system-ui, sans-serif'

/** หน้าบัตร — W×H px (สัดส่วนเท่าการ์ด) · photo = รูปที่ถอดรหัสแล้ว (null = เว้นกรอบไว้ก่อน) */
function drawFront(ctx, W, H, photo) {
  const u = W / 100
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  /* หัวบัตร: ส้ม + ช่องเสียบคลิป + โลโก้ขาว */
  const band = H * 0.24
  ctx.fillStyle = ORANGE
  ctx.fillRect(0, 0, W, band)
  ctx.fillStyle = 'rgba(29,36,51,0.28)'
  ctx.beginPath()
  ctx.roundRect(W / 2 - 13 * u, 4.5 * u, 26 * u, 4.2 * u, 2.1 * u)
  ctx.fill()
  const logo = logoCanvas(40 * u, '#ffffff')
  ctx.drawImage(logo, W / 2 - logo.width / 2, band * 0.42)
  /* รูป: สี่เหลี่ยมมนกลางบัตร ทับขอบหัวบัตรครึ่งหนึ่ง (ขอบขาวหนารอบรูป) */
  const ps = 46 * u
  const px = (W - ps) / 2
  const py = band - ps * 0.32
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.roundRect(px - 2.2 * u, py - 2.2 * u, ps + 4.4 * u, ps + 4.4 * u, 9 * u)
  ctx.fill()
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(px, py, ps, ps, 7.5 * u)
  ctx.clip()
  ctx.fillStyle = '#e9edf3'
  ctx.fillRect(px, py, ps, ps)
  if (photo) {
    /* cover: ครอบเต็มกรอบ เอียงไปทางบนของรูป (หน้าอยู่ค่อนบน) */
    const k = Math.max(ps / photo.naturalWidth, ps / photo.naturalHeight)
    const w = photo.naturalWidth * k
    const h = photo.naturalHeight * k
    ctx.drawImage(photo, px + (ps - w) / 2, py + (ps - h) * 0.3, w, h)
  }
  ctx.restore()
  /* ชื่อจริงสองบรรทัด · ตำแหน่งเป็นเม็ดยาส้ม */
  const [first, ...rest] = SITE.name.split(' ')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = INK
  ctx.font = `700 ${10.5 * u}px ${FONT}`
  ctx.fillText(first, W / 2, py + ps + 17 * u)
  ctx.font = `600 ${7.2 * u}px ${FONT}`
  ctx.fillStyle = 'rgba(29,36,51,0.62)'
  ctx.fillText(rest.join(' '), W / 2, py + ps + 26.5 * u)
  const role = 'UX/UI Designer'
  ctx.font = `700 ${6.2 * u}px ${FONT}`
  const tw = ctx.measureText(role).width
  const ph = 11 * u
  const pw = tw + 12 * u
  const pyy = py + ps + 33 * u
  ctx.fillStyle = ORANGE
  ctx.beginPath()
  ctx.roundRect(W / 2 - pw / 2, pyy, pw, ph, ph / 2)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.textBaseline = 'middle'
  ctx.fillText(role, W / 2, pyy + ph / 2 + 0.3 * u)
  /* ท้ายบัตร: แถบกรมท่าบาง ๆ */
  ctx.fillStyle = INK
  ctx.fillRect(0, H - 4 * u, W, 4 * u)
}

/** หลังบัตร — ส้มทั้งแผ่น โลโก้ขาวกลาง */
function drawBack(ctx, W, H) {
  ctx.fillStyle = ORANGE
  ctx.fillRect(0, 0, W, H)
  const logo = logoCanvas(W * 0.56, '#ffffff')
  ctx.drawImage(logo, (W - logo.width) / 2, (H - logo.height) / 2)
}

/** สาย: ส้ม + โลโก้ขาวเล็กวิ่งตามสาย (u = ตามความยาว · วนซ้ำด้วย repeat) */
function drawStrap(ctx, W, H) {
  ctx.fillStyle = ORANGE
  ctx.fillRect(0, 0, W, H)
  const logo = logoCanvas(H * 1.6, '#ffffff')
  ctx.globalAlpha = 0.95
  ctx.drawImage(logo, (W - logo.width) / 2, (H - logo.height) / 2)
  ctx.globalAlpha = 1
}

/** แผ่นหน้า/หลังบัตร = ทรงสี่เหลี่ยมมน UV 0..1 เต็มแผ่น (ShapeGeometry ให้ UV เป็นพิกัดดิบ ต้องแปลงเอง) */
function cardFace(w, h, r) {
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

/** ท่าวางตั้งต้นในพิกัดโมเดล: ข้างคอ → ขอบบ่าหน้า → คลิป (เฉลี่ยตามความยาว) */
function restLocal(i, out) {
  const side = i < SEG ? -1 : 1
  const k = i < SEG ? i / SEG : (N - 1 - i) / SEG
  const pts = [
    [ANCHOR.x * side, ANCHOR.y, ANCHOR.z],
    [COLLAR.x * side, COLLAR.y, COLLAR.z],
    [CLIP0.x, CLIP0.y, CLIP0.z],
  ]
  const l1 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2])
  const l2 = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1], pts[2][2] - pts[1][2])
  const d = k * (l1 + l2)
  if (d <= l1) {
    const u = d / l1
    return out.set(...pts[0].map((v, j) => v + (pts[1][j] - v) * u))
  }
  const u = (d - l1) / l2
  return out.set(...pts[1].map((v, j) => v + (pts[2][j] - v) * u))
}

/** ดันจุดออกจากกล่อง B (หน่วยโมเดล) ด้านที่จมน้อยสุด — m/mi = โมเดล↔พิกัดที่จำลอง (freeze = เมทริกซ์เอกลักษณ์) */
function pushOut(pt, r, B, m, mi) {
  _c.copy(pt).applyMatrix4(mi)
  const lo = [B.x0 - r, B.y0 - r, B.z0 - r]
  const hi = [B.x1 + r, B.y1 + r, B.z1 + r]
  for (let k = 0; k < 3; k += 1) if (_c.getComponent(k) <= lo[k] || _c.getComponent(k) >= hi[k]) return
  let axis = 0
  let to = lo[0]
  let best = Infinity
  for (let k = 0; k < 3; k += 1) {
    const v = _c.getComponent(k)
    if (v - lo[k] < best) [best, axis, to] = [v - lo[k], k, lo[k]]
    if (hi[k] - v < best) [best, axis, to] = [hi[k] - v, k, hi[k]]
  }
  _c.setComponent(axis, to)
  pt.copy(_c.applyMatrix4(m))
}
function collide(pt, r, m, mi) {
  pushOut(pt, r, TORSO, m, mi)
  pushOut(pt, r, HEAD, m, mi)
  pushOut(pt, r, NECK, m, mi)
}

/** สร้างสถานะจำลองที่ท่าวางตั้งต้น (พิกัดตาม m) */
function makeSim(m) {
  const sim = {
    p: Array.from({ length: N }, () => new THREE.Vector3()),
    q: Array.from({ length: N }, () => new THREE.Vector3()),
    b: new THREE.Vector3(),
    bq: new THREE.Vector3(),
    yaw: 0,
    yawV: 0,
    t: 0,
  }
  for (let i = 0; i < N; i += 1) {
    restLocal(i, sim.p[i]).applyMatrix4(m)
    sim.q[i].copy(sim.p[i])
  }
  sim.b.set(CLIP0.x, CLIP0.y - CARD.h - CARD.gap, CLIP0.z + 0.01).applyMatrix4(m)
  sim.bq.copy(sim.b)
  return sim
}

/**
 * หนึ่งก้าวของการจำลอง — ใช้ร่วมสองโหมด
 * env: m/mi (โมเดล↔พิกัดจำลอง) · scale (หน่วยจำลองต่อหน่วยโมเดล) · ax/ay/az ลม (หน่วยจำลอง/วิ²) · grav
 *      strapK = สายรับลมกี่เท่าของป้าย (live 0.35 ป้ายสะบัดเด่นกว่าสาย · freeze 1 สายเบาปลิวไปกับลมทั้งเส้น ไม่ห้อยดึงป้ายลง)
 */
function step(sim, h, env) {
  const { m, mi, scale, ax, ay, az, grav, strapK } = env
  const P = sim.p
  const Q = sim.q
  const h2 = h * h
  const aL = _a.set(-ANCHOR.x, ANCHOR.y, ANCHOR.z).applyMatrix4(m)
  const aR = _b.set(ANCHOR.x, ANCHOR.y, ANCHOR.z).applyMatrix4(m)
  /* ขยับอิสระ (สายรับลมน้อยกว่าป้าย — หน้าตัดเล็ก · ระลอกตามปล้องให้สายเป็นคลื่น ไม่ตึงเป็นเส้นตรง) */
  for (let i = 1; i < N - 1; i += 1) {
    const p = P[i]
    const q = Q[i]
    const k = strapK * (1 + 0.5 * Math.sin(sim.t * 6 + i * 0.8))
    _v.subVectors(p, q).multiplyScalar(DAMP)
    q.copy(p)
    p.add(_v)
    p.x += ax * k * h2
    p.y += (ay * k - grav) * h2
    p.z += az * k * h2
  }
  _v.subVectors(sim.b, sim.bq).multiplyScalar(DAMP)
  sim.bq.copy(sim.b)
  sim.b.add(_v)
  sim.b.x += ax * h2
  sim.b.y += (ay - grav) * h2
  sim.b.z += az * h2
  /* ข้อจำกัด: ระยะปล้อง · ระยะป้าย · ตรึงปลาย · ชนลำตัว */
  const seg = (STRAP_LEN / SEG) * scale
  const want = (CARD.h + CARD.gap) * scale
  for (let it = 0; it < ITER; it += 1) {
    P[0].copy(aL)
    P[N - 1].copy(aR)
    for (let i = 0; i < N - 1; i += 1) {
      const a = P[i]
      const b = P[i + 1]
      _v.subVectors(b, a)
      const len = _v.length() || 1e-6
      const diff = (len - seg) / len
      const wa = i === 0 ? 0 : 0.5
      const wb = i + 1 === N - 1 ? 0 : 0.5
      const sum = wa + wb || 1
      a.addScaledVector(_v, (diff * wa) / sum)
      b.addScaledVector(_v, (-diff * wb) / sum)
    }
    /* ป้ายหนักกว่าสาย: คลิปขยับ 30% ก้นป้ายขยับ 70% */
    const clip = P[MID]
    _v.subVectors(sim.b, clip)
    const len = _v.length() || 1e-6
    const diff = (len - want) / len
    clip.addScaledVector(_v, diff * 0.3)
    sim.b.addScaledVector(_v, -diff * 0.7)
    for (let i = 1; i < N - 1; i += 1) collide(P[i], 0.012, m, mi)
    collide(sim.b, 0.02, m, mi)
  }
  sim.t += h
}

/** ผ้าใบ + texture sRGB */
function canvasTex(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return { canvas, ctx: canvas.getContext('2d'), tex }
}

export function Lanyard({ wind = null, live = false }) {
  const group = useRef(null)
  const card = useRef(null)

  const strapGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(N * 2 * 3)
    const uv = new Float32Array(N * 2 * 2)
    const idx = []
    for (let i = 0; i < N; i += 1) {
      uv.set([i / (N - 1), 0, i / (N - 1), 1], i * 4)
      if (i < N - 1) {
        const a = i * 2
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setIndex(idx)
    return g
  }, [])

  /**
   * การ์ด: ตัวแผ่น (Extrude มุมมน ขอบมนเล็ก ๆ) + แผ่นหน้า/หลังลอยพ้นผิวนิดเดียวไว้แปะลาย
   * ทั้งหมดเลื่อนลงให้จุดหมุนอยู่ที่คลิป (ขอบบนกลาง) — ป้ายห้อยลงจากจุดนี้
   */
  const geos = useMemo(() => {
    const shape = cardFace(CARD.w, CARD.h, CARD.r)
    const bev = 0.008
    const body = new THREE.ExtrudeGeometry(shape, {
      depth: CARD.d - bev * 2,
      bevelEnabled: true,
      bevelThickness: bev,
      bevelSize: bev,
      bevelSegments: 3,
      curveSegments: 8,
    })
    body.translate(0, 0, -(CARD.d - bev * 2) / 2)
    const faceGeo = (z, flip) => {
      const g = new THREE.ShapeGeometry(cardFace(CARD.w - 0.004, CARD.h - 0.004, CARD.r - 0.002), 8)
      const pos = g.getAttribute('position')
      const uv = g.getAttribute('uv')
      for (let i = 0; i < pos.count; i += 1) uv.setXY(i, pos.getX(i) / CARD.w + 0.5, pos.getY(i) / CARD.h + 0.5)
      if (flip) g.rotateY(Math.PI)
      g.translate(0, 0, z)
      return g
    }
    const front = faceGeo(CARD.d / 2 + 0.0006, false)
    const back = faceGeo(-CARD.d / 2 - 0.0006, true)
    const drop = -CARD.h / 2 - CARD.gap
    for (const g of [body, front, back]) g.translate(0, drop, 0)
    /* คลิปโลหะ (แผ่นมนเล็ก) + ห่วงที่สายคล้อง */
    const clip = new THREE.CapsuleGeometry(0.022, 0.05, 4, 10)
    clip.scale(1.5, 1, 0.55)
    clip.translate(0, -CARD.gap * 0.55, 0)
    const ring = new THREE.TorusGeometry(0.03, 0.009, 8, 20)
    return { body, front, back, clip, ring }
  }, [])

  const tex = useMemo(() => {
    const px = 512
    const front = canvasTex(px, Math.round((px * CARD.h) / CARD.w))
    const back = canvasTex(256, Math.round((256 * CARD.h) / CARD.w))
    const strap = canvasTex(256, 48)
    /* โลโก้หนึ่งชุดต่อความยาวสายราว 0.42 หน่วย — สายรวม 2 ข้าง */
    strap.tex.wrapS = THREE.RepeatWrapping
    strap.tex.repeat.set((STRAP_LEN * 2) / 0.42, 1)
    return { front, back, strap }
  }, [])
  useEffect(() => {
    const { front, back, strap } = tex
    if (!front.ctx || !back.ctx || !strap.ctx) return undefined
    let alive = true
    let photo = null
    const paint = () => {
      if (!alive) return
      drawFront(front.ctx, front.canvas.width, front.canvas.height, photo)
      drawBack(back.ctx, back.canvas.width, back.canvas.height)
      drawStrap(strap.ctx, strap.canvas.width, strap.canvas.height)
      front.tex.needsUpdate = true
      back.tex.needsUpdate = true
      strap.tex.needsUpdate = true
    }
    paint()
    /* รูปอยู่ในแคชจากด่านโหลดแล้ว (final2026Assets) · ฟอนต์ของหน้ามาทีหลังได้ — วาดซ้ำเมื่อพร้อม */
    const img = new Image()
    img.src = BADGE_PHOTO
    img
      .decode()
      .then(() => {
        photo = img
        paint()
      })
      .catch(() => {})
    document.fonts?.load(`700 40px ${FONT}`).then(paint, () => {})
    return () => {
      alive = false
    }
  }, [tex])

  const mats = useMemo(() => {
    /* พลาสติกเคลือบเงา: เนื้อด้านนิด ๆ + ชั้นเคลือบใส (clearcoat) ให้ไฮไลต์คมแบบบัตร PVC */
    const coat = { roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12 }
    return {
      body: new THREE.MeshPhysicalMaterial({ color: '#f4f5f8', ...coat }),
      front: new THREE.MeshPhysicalMaterial({ map: tex.front.tex, ...coat }),
      back: new THREE.MeshPhysicalMaterial({ map: tex.back.tex, ...coat }),
      strap: new THREE.MeshStandardMaterial({ map: tex.strap.tex, roughness: 0.7, side: THREE.DoubleSide }),
      metal: new THREE.MeshStandardMaterial({ color: '#cfd3dc', roughness: 0.22, metalness: 0.9 }),
    }
  }, [tex])

  useEffect(
    () => () => {
      for (const g of [strapGeo, ...Object.values(geos)]) g.dispose()
      for (const t of Object.values(tex)) t.tex.dispose()
      for (const m of Object.values(mats)) m.dispose()
    },
    [strapGeo, geos, tex, mats],
  )

  /**
   * วาดสายกับป้ายจากสถานะจำลอง (พิกัดตาม m) ลงพิกัดโมเดล
   * สาย = ริบบิ้นแบนแนบอก (ทิศกว้าง = tangent × หน้าอก) · ป้าย = แกนตั้งคลิป−ก้นป้าย หน้าตามอก บิดด้วย yaw
   */
  const draw = (sim, m, mi, scale) => {
    const P = sim.p
    _fw.set(0, 0, 1).transformDirection(m)
    const pos = strapGeo.getAttribute('position')
    const arr = pos.array
    for (let i = 0; i < N; i += 1) {
      _v.subVectors(P[Math.min(N - 1, i + 1)], P[Math.max(0, i - 1)]).normalize()
      _w.crossVectors(_v, _fw)
      if (_w.lengthSq() < 1e-8) _w.set(1, 0, 0)
      _w.normalize().multiplyScalar((STRAP_W / 2) * scale)
      _a.copy(P[i]).add(_w).applyMatrix4(mi)
      _b.copy(P[i]).sub(_w).applyMatrix4(mi)
      arr.set([_a.x, _a.y, _a.z, _b.x, _b.y, _b.z], i * 6)
    }
    pos.needsUpdate = true
    strapGeo.computeVertexNormals()
    strapGeo.computeBoundingSphere()

    const clip = P[MID]
    _up.subVectors(clip, sim.b).normalize()
    _rt.crossVectors(_up, _fw)
    if (_rt.lengthSq() < 1e-8) _rt.set(1, 0, 0)
    _rt.normalize()
    _w.crossVectors(_rt, _up).normalize()
    _q.setFromAxisAngle(_up, sim.yaw)
    _rt.applyQuaternion(_q)
    _w.applyQuaternion(_q)
    const cm = card.current
    if (!cm) return
    cm.matrix.makeBasis(_rt, _up, _w).scale(_s.set(scale, scale, scale)).setPosition(clip)
    cm.matrix.premultiply(mi)
    cm.matrixWorldNeedsUpdate = true
  }

  /* freeze: แก้ท่าครั้งเดียวในพิกัดโมเดล แล้วค้างไว้ (สายกับป้ายเป็นลูกของ root = ขยับตามลำตัวทั้งก้อน) */
  useEffect(() => {
    if (live) return
    const sim = makeSim(IDENTITY)
    const [wx, wy, wz] = FREEZE.wind
    const wl = Math.hypot(wx, wy, wz)
    const env = {
      m: IDENTITY,
      mi: IDENTITY,
      scale: 1,
      ax: (wx / wl) * FREEZE.acc,
      ay: (wy / wl) * FREEZE.acc,
      az: (wz / wl) * FREEZE.acc,
      grav: GRAVITY,
      strapK: FREEZE.strapK,
    }
    for (let i = 0; i < FREEZE.steps; i += 1) step(sim, FREEZE.dt, env)
    sim.yaw = FREEZE.yaw
    draw(sim, IDENTITY, IDENTITY, 1)
  }, [live])

  /* live: จำลองในพิกัดโลกทุกเฟรม */
  const liveSim = useRef(null)
  const lastRoot = useRef(new THREE.Vector3())
  useFrame((_, rawDt) => {
    if (!live) return
    const root = group.current?.parent
    if (!root) return
    root.updateWorldMatrix(true, false)
    _m.copy(root.matrixWorld)
    _mi.copy(_m).invert()
    const scale = _s.setFromMatrixScale(_m).x
    const rootPos = _w.setFromMatrixPosition(_m)
    if (!liveSim.current || rootPos.distanceTo(lastRoot.current) > TELEPORT * scale) liveSim.current = makeSim(_m)
    lastRoot.current.copy(rootPos)
    const sim = liveSim.current
    const dt = Math.min(rawDt, 1 / 30)
    const amp = wind?.on === false ? 0 : (wind?.amp ?? 0.15)
    const dir = wind?.dir ?? 0.6
    /* ลมกระโชก: สองคลื่นช้าคูณกัน — ป้ายสะบัดเป็นจังหวะ ไม่ใช่เอียงค้าง */
    const gust = 0.55 + 0.45 * Math.sin(sim.t * 1.7) * Math.sin(sim.t * 0.63 + 1.1)
    const acc = (amp / 0.15) * WIND_AT_DEFAULT * gust * scale
    const env = { m: _m, mi: _mi, scale, ax: Math.cos(dir) * acc, ay: 0, az: Math.sin(dir) * acc, grav: GRAVITY * scale, strapK: 0.35 }
    step(sim, dt / 2, env)
    step(sim, dt / 2, env)
    /* บิดรอบแกนตั้ง: สปริงหน่วง + แรงบิดจากลมกระโชก */
    const torque = (amp / 0.15) * 9 * Math.sin(sim.t * 2.3 + Math.sin(sim.t * 0.9) * 2)
    sim.yawV += (-26 * sim.yaw - 3.2 * sim.yawV + torque) * dt
    sim.yaw += sim.yawV * dt
    draw(sim, _m, _mi, scale)
  })

  return (
    /* noEcho: รอยเงาตามตัว (EchoTrail) ถ่ายแค่ตัวละคร ไม่เอาป้ายห้อยคอ (Joe 2026-12-20) */
    <group ref={group} userData={{ noEcho: true }}>
      <mesh geometry={strapGeo} material={mats.strap} frustumCulled={false} />
      <group ref={card} matrixAutoUpdate={false}>
        <mesh geometry={geos.body} material={mats.body} />
        <mesh geometry={geos.front} material={mats.front} />
        <mesh geometry={geos.back} material={mats.back} />
        <mesh geometry={geos.clip} material={mats.metal} />
        <mesh geometry={geos.ring} material={mats.metal} rotation={[0, Math.PI / 2, 0]} />
      </group>
    </group>
  )
}
