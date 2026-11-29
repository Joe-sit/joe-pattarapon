/**
 * ท่าหลัก (key pose) ของสเกตใน What I do — pose-to-pose แบบงานแอนิเมชัน
 *
 * แต่ละท่ากำหนดครบทุกส่วนในที่เดียว ระหว่างท่าไหลด้วยการผ่อนแยกส่วน (ดู ease ใน SkateStory)
 * ตำแหน่ง/กล้องเป็นหน่วยโลก มุมเป็นองศา เว้นแต่ระบุ
 *
 *   at / hold  ความคืบหน้าของช่วงตรึง (0..1) ที่ถึงท่านี้ / ค้างท่านี้ต่ออีกเท่าไรก่อนไปท่าถัดไป
 *   hero       น้ำหนักท่า hero ที่ผสมอยู่ (1 = ลำตัว ขา แขน บอร์ด เหมือน hero ทุกค่า)
 *   front/back ข้อเท้าเทียบสะโพก (หน่วย mascot · z ไปหน้า, y ขึ้น) ผสมกับข้อเท้าท่า hero ตามน้ำหนัก hero
 *   board      มุมบอร์ด (บวกทับมุม hero × hero) · yaw 90 = หัวบอร์ดชี้ทางหน้าของตัว
 *              ตำแหน่งบอร์ดไม่มีให้ตั้ง — อยู่ใต้ฝ่าเท้าเสมอ (SkateStory วัดจากรองเท้าทุกเฟรม)
 *   headYaw    หัวเทียบลำตัว (เรเดียน) · eyes 1 = ตาดำเหลือบแบบ hero, 0 = กลางตา (มองคนดู)
 *   legHero    น้ำหนักท่า hero ของขาแยกจากทั้งตัว (ไม่ระบุ = ใช้ hero) — 0 = ขาใช้ front/back/spread ของท่านี้
 *   arm        ค่าทับท่าแขน (มุมเรเดียน, aimX/Y/Z เป็นทิศ) บนท่าแขน hero — ช่องที่ไม่ระบุคงค่า hero เสมอ
 *
 * dev: เครื่องมือ timeline (SkateTimeline) แก้ชุดท่าได้สด เก็บใน localStorage ของเบราว์เซอร์
 * กด "คัดลอกโค้ด" แล้ววางทับ BASE_KEYS ข้างล่างเมื่อพอใจ · production อ่าน BASE_KEYS อย่างเดียว
 */
export type Foot = { z: number; y: number }
export type Cam = { x: number; y: number; z: number; fov: number; lookX: number; lookY: number }
export type Vec3 = [number, number, number]
export type Key = {
  name: string
  at: number
  hold: number
  hero: number
  x: number
  y: number
  grow: number
  yaw: number
  pitch: number
  roll: number
  fold: number
  lean: number
  headPitch: number
  headYaw: number
  eyes: number
  front: Foot
  back: Foot
  spread: number
  legHero?: number
  board: Vec3
  arm: Record<string, number>
  cam: Cam
}

/**
 * ท่าหลักตาม ref (stormlikes ไล่ทีละเฟรม ช่วง 0–5 วิ · เวลา ref → ความคืบหน้าของช่วงตรึง):
 *   ollie(ค้าง) → land → turn → front → release → across → charge → end
 * ระหว่าง land ถึง release มือหน้าจับขอบหัวบอร์ด (SkateStory: landing) · ช่วงกลางสายไหลต่อเนื่องไม่หยุดที่ท่า (easeSeg)
 * มุมบอร์ด: yaw ของบอร์ด + yaw ของตัว ≈ 180 ขวางจอ · ≈ 135 เฉียงเข้ากล้องขวา · ≈ 90 หัวชี้กล้อง · z บวก = ปลายขวาจอกดลง
 * ตำแหน่งบนจอ (ref): ตัวไล่เข้ากลางจอต่อเนื่อง ไม่เลยกลางแล้วถอยกลับ — land 78% · turn 66% · front 27% · release 17% ของระยะ
 * ollie→กลางจอ · across ถึง end อยู่กลางจอพอดี (วัดจุดกลางพิกเซลตัวละครที่ 1920×950: 714→769→798→895→919→962)
 */
export const BASE_KEYS: Key[] = [
  /* ref 1.00 · ลอยเอนหลัง กำปั้นหลังชูขึ้นซ้ายบน บอร์ดหงายหน้าแผ่นขึ้น (ไม่คว่ำ) ใต้เท้า เชิดหัวขวาบนแบบ ollie */
  {
    name: 'ollie', at: 0, hold: 0.14, hero: 1,
    x: -1.6, y: -0.7, grow: 1.15, yaw: 40, pitch: -15, roll: 45,
    fold: 0, lean: 0, headPitch: 0, headYaw: 0.2, eyes: 1,
    front: { z: 0, y: 0 }, back: { z: 0, y: 0 }, spread: 0,
    board: [0, 140, 0],
    arm: { aimX: 0.5, aimY: -1, aimZ: 0.3, mugShZ: -3, mugShX: -0.3, mugElX: 0.3 },
    cam: { x: -0.4, y: 0.9, z: 7, fov: 30, lookX: -0.4, lookY: 0 },
  },
  /* ref 3.17 · บอร์ดกลับใต้เท้าใน 2 เฟรม หน้า 3/4 ไปขวา กำปั้นยังชู มือหน้าเริ่มคว้าบอร์ด */
  {
    name: 'land', at: 0.17, hold: 0, hero: 0,
    x: -1.63, y: -0.4, grow: 1.15, yaw: 45, pitch: 0, roll: 0,
    fold: 12, lean: 0, headPitch: 0, headYaw: -0.4, eyes: 0.3,
    front: { z: 0.6, y: -1.75 }, back: { z: -0.6, y: -1.75 }, spread: 0,
    board: [0, 125, 0],
    arm: { aimX: 0.5, aimY: -1, aimZ: 0.4, mugShZ: -2.7, mugShX: -0.3, mugElX: 0.3 },
    cam: { x: -0.4, y: 0.9, z: 7, fov: 30, lookX: -0.4, lookY: 0 },
  },
  /* ref 3.27 · ย่อเข่าสูง หันเข้ากล้อง บอร์ดเฉียงหัวลงขวาล่าง มือจับขอบหัวบอร์ด */
  {
    name: 'turn', at: 0.24, hold: 0, hero: 0,
    x: -1.47, y: -0.35, grow: 1.3, yaw: 35, pitch: 8, roll: 0,
    fold: 25, lean: 0, headPitch: -10, headYaw: -0.35, eyes: 0.2,
    front: { z: 0.5, y: -1.45 }, back: { z: -0.4, y: -1.25 }, spread: 0,
    board: [0, 110, 15],
    arm: { aimX: 0.5, aimY: -1, aimZ: 0.5, mugShZ: -2.7, mugShX: -0.3, mugElX: 0.3 },
    cam: { x: -0.4, y: 0.7, z: 6.8, fov: 30, lookX: -0.4, lookY: 0 },
  },
  /* ref 3.50 · หน้าเกือบตรง ตัวใหญ่ขึ้น บอร์ดเฉียงลงขวาล่างชันขึ้น ยังจับบอร์ด */
  {
    name: 'front', at: 0.34, hold: 0, hero: 0,
    x: -1.22, y: -0.4, grow: 1.45, yaw: 15, pitch: 5, roll: 0,
    fold: 25, lean: 0, headPitch: -15, headYaw: -0.15, eyes: 0,
    front: { z: 0.5, y: -1.5 }, back: { z: -0.4, y: -1.25 }, spread: 0,
    board: [0, 120, 22],
    arm: { aimX: 0.4, aimY: -1, aimZ: 0.6, mugShZ: -3.1, mugShX: -0.2, mugElX: 0.2 },
    cam: { x: -0.3, y: 0.5, z: 6.5, fov: 32, lookX: -0.3, lookY: 0 },
  },
  /* ref 3.63 · ปล่อยมือ แขนกางออก บอร์ดเฉียงตื้นลง */
  {
    name: 'release', at: 0.44, hold: 0, hero: 0,
    x: -1.03, y: -0.5, grow: 1.3, yaw: 8, pitch: 0, roll: 0,
    fold: 20, lean: 0, headPitch: -10, headYaw: 0, eyes: 0,
    front: { z: 0.45, y: -1.5 }, back: { z: -0.4, y: -1.4 }, spread: 0,
    board: [0, 150, 10],
    arm: { aimX: 1, aimY: -0.7, aimZ: 0.2, mugShZ: -1.6, mugShX: -0.2, mugElX: 0 },
    cam: { x: -0.2, y: 0.3, z: 6.2, fov: 34, lookX: -0.2, lookY: -0.1 },
  },
  /* ref 3.80 · หน้าตรง บอร์ดขวางจอ ขาขนานกว้างเท่าสะโพก แขนกางทรงตัว (เส้นพื้นโผล่) */
  {
    name: 'across', at: 0.54, hold: 0, hero: 0,
    x: -0.6, y: -0.45, grow: 1.15, yaw: 0, pitch: 0, roll: 0,
    fold: 15, lean: 0, headPitch: -8, headYaw: 0, eyes: 0,
    front: { z: 0.05, y: -1.5 }, back: { z: -0.05, y: -1.5 }, spread: 0,
    board: [0, 180, 0],
    arm: { aimX: 1, aimY: -0.4, aimZ: 0.3, mugShZ: -1.5, mugShX: 0, mugElX: 0 },
    cam: { x: 0, y: 0.1, z: 6, fov: 36, lookX: 0, lookY: -0.25 },
  },
  /* ref 4.13 · พุ่งเข้ากล้อง เท้าหน้ายื่น บอร์ดหัวชี้กล้อง กล้องต่ำใกล้ · ตัวกลางจอพอดี (กล้อง x 0, ตัว x −0.5 ชดเชยจุดศูนย์ของโมเดล — วัดกับเส้นกลางจอ) */
  {
    name: 'charge', at: 0.74, hold: 0, hero: 0,
    x: -0.5, y: -0.3, grow: 0.95, yaw: 0, pitch: 0, roll: 0,
    fold: 20, lean: 0, headPitch: -15, headYaw: 0, eyes: 0,
    front: { z: 0.9, y: -1.6 }, back: { z: -0.5, y: -1.55 }, spread: 0,
    board: [0, 90, 0],
    arm: { aimX: 1, aimY: -0.3, aimZ: 0.2, mugShZ: -1.5, mugShX: 0, mugElX: 0 },
    cam: { x: 0, y: -1.4, z: 2.4, fov: 62, lookX: 0, lookY: -0.15 },
  },
  /* ท่าเดียวกับ charge ใกล้ขึ้นช้า ๆ จนจบช่วงตรึง */
  {
    name: 'end', at: 1, hold: 0, hero: 0,
    x: -0.5, y: -0.3, grow: 1, yaw: 0, pitch: 0, roll: 0,
    fold: 20, lean: 0, headPitch: -15, headYaw: 0, eyes: 0,
    front: { z: 0.9, y: -1.6 }, back: { z: -0.5, y: -1.55 }, spread: 0,
    board: [0, 90, 0],
    arm: { aimX: 1, aimY: -0.3, aimZ: 0.2, mugShZ: -1.5, mugShX: 0, mugElX: 0 },
    cam: { x: 0, y: -1.4, z: 2.4, fov: 62, lookX: 0, lookY: -0.15 },
  },
]

/* ---------- ขา: IK สองท่อน (ใช้ทั้งตัวละครและเครื่องมือ timeline) ---------- */

/**
 * ระยะท่อนขาตาม Mascot.jsx: สะโพก→เข่า = THIGH_LEN − THIGH_TOP · เข่า→ข้อเท้า = SHIN_LEN + 0.4 (LEG_LEN 1.92)
 * ตรวจกับท่า hero แล้ว: ข้อเท้า (1.264, −0.817) แก้กลับได้ hipX −117.5° knee 98° ตรงค่า tuner
 */
export const THIGH_A = 1.92 * 0.52 - 0.07
export const SHIN_B = 1.92 * 0.48 + 0.4
/** ขาหน้าของตัวละคร (เท้าที่หัวบอร์ด) — front = ขานี้ back = อีกข้าง */
export const FRONT_LEG: 'L' | 'R' = 'R'

/**
 * IK ขาสองท่อนในระนาบขา: ข้อเท้าเทียบสะโพก (z ไปหน้า, y ขึ้น · หน่วย mascot) → [hipX, knee] เรเดียน
 * ท่อนขาชี้ทิศ (−sin θ, −cos θ) ในแกน (z, y) — แบบเดียวกับ rotation.x ของริก · เข่างอไปหน้าเสมอ (knee บวก)
 */
export function legIK(z: number, y: number): [number, number] {
  const c = (z * z + y * y - THIGH_A ** 2 - SHIN_B ** 2) / (2 * THIGH_A * SHIN_B)
  const knee = Math.acos(Math.min(1, Math.max(-1, c)))
  const phi = Math.atan2(-z, -y)
  return [phi - Math.atan2(SHIN_B * Math.sin(knee), THIGH_A + SHIN_B * Math.cos(knee)), knee]
}

/** ย้อนของ legIK: มุมสะโพก/เข่า (เรเดียน) → ข้อเท้าเทียบสะโพก [z, y] */
export function legFK(hip: number, knee: number): [number, number] {
  return [-THIGH_A * Math.sin(hip) - SHIN_B * Math.sin(hip + knee), -THIGH_A * Math.cos(hip) - SHIN_B * Math.cos(hip + knee)]
}

/** น้ำหนักท่า hero ของขาในท่านี้ */
export const legWeight = (k: Key) => k.legHero ?? k.hero

/** ท่าหลักตามชื่อ (ค่าในไฟล์) — ใช้ตั้งจังหวะของส่วนอื่น (เส้นความเร็ว/เส้นพื้น) */
export function baseKey(name: string): Key {
  return BASE_KEYS.find((k) => k.name === name) ?? BASE_KEYS[0]
}

/* ---------- ชุดท่าที่ใช้อยู่ (dev แก้สดได้) ---------- */

const LS = 'skate.keys.v1'
const clone = (ks: Key[]): Key[] => JSON.parse(JSON.stringify(ks)) as Key[]
const byTime = (ks: Key[]) => [...ks].sort((a, b) => a.at - b.at)

/**
 * การแก้จากไฟล์ที่ต้องไปถึงชุดท่าที่จัดเก็บไว้ในเบราว์เซอร์ด้วย — ใช้ครั้งเดียวต่อ rev (จำ rev ล่าสุดไว้)
 *
 * ชุดท่าที่จัดเองใน Timeline ทับค่าในไฟล์ทั้งหมด แก้ BASE_KEYS ตามที่ Joe สั่งแล้วหน้าจอของเขาจะไม่เปลี่ยน
 * จนกว่าจะกดล้างเอง — แพตช์นี้แก้เฉพาะช่องที่สั่งเปลี่ยน ช่องอื่นที่จัดไว้ไม่แตะ
 */
const PATCHES: { rev: number; apply: (ks: Key[]) => void }[] = [
  {
    /* แขนซ้ายจอของท่า ollie ใช้ท่า hero (ล้างค่าที่ตั้งเองของแขนแก้วทั้งแขน) */
    rev: 1,
    apply: (ks) => {
      const k = ks.find((x) => x.name === 'ollie')
      if (!k) return
      for (const n of Object.keys(k.arm)) if (n.startsWith('mug')) delete k.arm[n]
    },
  },
  {
    /* บอร์ดอยู่ใต้เท้าเสมอ — ล้างค่าเลื่อนบอร์ด (boardOff) ที่เคยตั้งไว้ทุกท่า */
    rev: 2,
    apply: (ks) => {
      for (const k of ks) delete (k as Key & { boardOff?: unknown }).boardOff
    },
  },
  {
    /* ชุดท่าใหม่ตาม ref ไล่ทีละเฟรม (Joe: ท่าทางตัวละครเอาให้เป๊ะ) — แทนชุดท่าที่เก็บไว้ทั้งชุด */
    rev: 3,
    apply: (ks) => {
      ks.splice(0, ks.length, ...clone(BASE_KEYS))
    },
  },
  {
    /* บอร์ดท่าเปิดต้องไม่คว่ำ (Joe) — หน้าแผ่นขึ้น เชิดหัวแบบ ollie */
    rev: 4,
    apply: (ks) => {
      const k = ks.find((x) => x.name === 'ollie')
      if (k) k.board = [0, 140, 0]
    },
  },
  {
    /* ท่า across ขาห่างเกิน (Joe) — ขาขนานกว้างเท่าสะโพก */
    rev: 5,
    apply: (ks) => {
      const k = ks.find((x) => x.name === 'across')
      if (k) k.spread = 0
    },
  },
  {
    /* จังหวะจบตัวต้องอยู่กลางจอ (Joe) — กล้องกลาง ตัว x −0.5 (วัดกับเส้นกลางจอที่ 1920×950) */
    rev: 6,
    apply: (ks) => {
      for (const k of ks)
        if (k.name === 'charge' || k.name === 'end') {
          k.x = -0.5
          k.cam = { ...k.cam, x: 0, lookX: 0 }
        }
    },
  },
  {
    /* ท่าก่อนจบไล่เข้ากลางจอให้สอดคล้องกับจังหวะจบ (Joe) — ไม่เลยกลางไปขวาแล้วถอยกลับ */
    rev: 7,
    apply: (ks) => {
      const X: Record<string, number> = { land: -1.63, turn: -1.47, front: -1.22, release: -1.03, across: -0.6 }
      for (const k of ks) if (k.name in X) k.x = X[k.name]
    },
  },
]

function load(): Key[] {
  if (!import.meta.env.DEV) return BASE_KEYS
  try {
    const raw = localStorage.getItem(LS)
    if (raw) {
      const ks = JSON.parse(raw) as Key[]
      if (Array.isArray(ks) && ks.length >= 2) {
        const rev = Number(localStorage.getItem(`${LS}.rev`) ?? 0)
        const todo = PATCHES.filter((pt) => pt.rev > rev)
        if (todo.length) {
          todo.forEach((pt) => pt.apply(ks))
          localStorage.setItem(LS, JSON.stringify(ks))
        }
        localStorage.setItem(`${LS}.rev`, String(PATCHES.length ? PATCHES[PATCHES.length - 1].rev : 0))
        return byTime(ks)
      }
    }
  } catch {
    /* localStorage ใช้ไม่ได้ (โหมดส่วนตัว/ถูกบล็อก) — ใช้ค่าในไฟล์ */
  }
  return clone(BASE_KEYS)
}

let current: Key[] = load()
const subs = new Set<() => void>()

/** ชุดท่าที่ตัวละครอ่านทุกเฟรม — production = BASE_KEYS เสมอ */
export function getKeys(): Key[] {
  return current
}

export function setKeys(next: Key[]) {
  current = byTime(next)
  try {
    localStorage.setItem(LS, JSON.stringify(current))
  } catch {
    /* เก็บไม่ได้ก็ยังแก้สดได้ แค่รีโหลดแล้วหาย */
  }
  subs.forEach((f) => f())
}

export function resetKeys() {
  try {
    localStorage.removeItem(LS)
  } catch {
    /* ไม่มีอะไรให้ลบ */
  }
  current = clone(BASE_KEYS)
  subs.forEach((f) => f())
}

export function subscribeKeys(f: () => void) {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}

/** โค้ด TypeScript ของชุดท่าปัจจุบัน — วางทับ BASE_KEYS ในไฟล์นี้ */
export function exportKeys(): string {
  const round = (v: unknown): unknown => {
    if (typeof v === 'number') return Math.round(v * 1000) / 1000
    if (Array.isArray(v)) return v.map(round)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)]))
    return v
  }
  return `export const BASE_KEYS: Key[] = ${JSON.stringify(round(current), null, 2)}\n`
}
