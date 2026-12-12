/**
 * ตารางจังหวะของฟ้าเหนือหมอกใน What I do — ใช้ร่วมกันระหว่างฟองคำพูด (hero/BubbleTraveler) เรื่องร่างเครื่อง →
 * พอร์ทัล → โปรดักต์ (hero/WorkStory) กับฉาก (./SkyScene) หน่วยเป็น "จอที่เลื่อนเข้ามาใน section แล้ว" (sv2) ไม่ใช่สัดส่วน
 * ทุกบทได้ระยะเลื่อนของตัวเองเต็ม ๆ อ่านทันแม้เลื่อนเร็ว
 *
 * แต่ละบท = [เริ่ม, ยาว]
 */
export const BEAT = {
  greet: [0.05, 0.75], // พิมพ์ "Hello, I'm Joe"
  erase: [1.2, 0.3], // ค้างให้อ่านแล้วลบทีละตัว
  search: [1.3, 0.3], // ฟองคำพูดกลายเป็นช่องค้นหาแบบ Spotlight (หางหด แคปซูล แว่นขยาย เคอร์เซอร์)
  line2: [1.72, 0.58], // พิมพ์ "What I do best" — ข้อความแชตใหม่ (ฟองเด้งขึ้นหลังสวิตช์เลื่อนขึ้นไปเป็นข้อความเก่า — hero/BubbleTraveler CHAT) · ช่วงหยุดสวิตช์ ROLE_HOLD อยู่ที่ 1.6
  /*
   * ร่างเครื่อง → พอร์ทัล → โปรดักต์ (hero/WorkStory) — ฟองคำพูดค้าง "Here is what I do" ไว้แล้วคลี่เป็นเครื่อง
   */
  lift: [2.3, 1.25], // ฟองหงายลงเป็นแท่น ข้อความลอกออกจากผิวลอยขึ้นหาคนดู
  research: [3.55, 0.5], // ข้อความ "Here is what I do" หลุดลอยขึ้นพ้นจอไป (มีน้ำหนัก เร่งขึ้นเรื่อย ๆ) ฟองหงายค้างรอเครื่อง
  /* บท tell (ข้อความใหญ่ + ฟองเลื่อนซ้าย) ปิดไว้ — ช่วงเลยระยะเลื่อนทั้งหมด จึงไม่เกิด */
  tell: [99, 1],
  /* พื้นกระเบื้อง (./GroundStage) ปิดไว้ก่อน — ช่วงเลยระยะเลื่อนทั้งหมด จึงไม่โผล่ */
  ground: [99, 1],
  morph: [3.6, 1.05], // เริ่มตอน island งอกเสร็จ — แท่นกับแว่นขยายตีลังกาลงจอดบนจอเครื่อง (เครื่องซูมเข้ามาจนจอเต็มเฟรม) แล้วค่อยซูมออกเห็นทั้งเครื่อง
  bench: [4.65, 0.8], // ไม่ตั้งตรงแล้ว — เครื่องค้างมุมหงายหลังลงจอด เล่าทุกบทในมุมนี้ (BENCH.flat 0)
  /* Research จริง: island แท่นแบบ eddie.eco ประกอบขึ้นบนการ์ดล่างของจอเครื่อง (แว่นขยาย แท่งแก้ว ต้นไม้) — ./ResearchPlatform */
  /* Research: คำใหญ่ขึ้นตั้งแต่ island งอก จบตอนบล็อกเริ่มกระจาย (Design) */
  study: [3.5, 0.85],
  /* Design เริ่มพร้อมบล็อกกระจายออกจากแท่งเป็น widget (blockFlight — ฟองลงจอดบนหัวเครื่อง) */
  design: [4.3, 0.5], // วิดเจ็ตจริงลงทับกรอบ wireframe ของมัน — จบแล้ว Code ต่อทันที
  code: [4.8, 2.1], // โหมดมืด ต้นบทแสงสแกนเติมสี · เครื่องตั้งหน้าตรงเป็นแอปเสร็จ · ท้ายบทคำ Code สลายเป็น ASCII พุ่งใส่จอ (ยาว — ให้เวลาสลาย)
  /*
   * My Works: เล่มงานคลี่ (ต่อจากท้าย Code) → ระเบิดเป็นฉากภาพประกอบ (พื้นเหลือง ลำแสง ไทล์งาน) แล้วค้างให้เลือกดูงาน
   * จบที่แถวการ์ดผลงานทแยงขึ้นขวา (คลิกการ์ด = ขยายเต็มจอ) + คำ My Works เอียงตามแถว · ท้ายบทการ์ดออก แล้ว Ship ต่อ — hero/BenchScreen · hero/WorkStory
   */
  works: [6.9, 2.6],
  ship: [9.5, 1.0], // เครื่องควงหนึ่งรอบ ไฟสถานะเขียว คลื่นวงขยาย
} as const

/**
 * ยืดระยะเลื่อนช่วง Research → Design (ข้อความลอย ฟองพลิก island งอก ลงจอด บล็อกกระจาย สแกน) ให้ช้าลง SLOW_K เท่า
 * ตารางจังหวะข้างบนยังเป็นหน่วยเดิม (sv2 ของเรื่อง) — แปลงจาก "จอที่เลื่อนจริง" ด้วย storySv2 ก่อนใช้
 */
const SLOW: readonly [number, number] = [BEAT.lift[0], BEAT.code[0]]
const SLOW_K = 1.7
/**
 * ยืดช่วง Selected Work (บท works) — งาน compile ทีละชิ้น (hero/AsciiWorks) ต้องมีระยะเลื่อนพอให้อ่านทีละงาน
 * ไม่ยืด = งานละราว 0.15 จอ เลื่อนนิดเดียวผ่านไปแล้ว
 */
/* 2.8: กำแพงผลงาน (hero/RolodexStage) ต้องมีช่วงค้างให้มองรอบ ก่อน "เปิด" แล้วพับกลับ */
const WORKS_K = 2.8
/**
 * beat "ทำ 2 อย่าง" (Joe 2026-12-12 ref สวิตช์ Shop ⇄ Designer — "ทำไมไม่เล่าใน bubble เดิม"):
 * ฟองคำพูดตอนเป็นช่องค้นหาว่าง (ลบ Hello แล้ว ก่อนพิมพ์ "What I do best") กลายเป็นรางสวิตช์ Design ⇄ Developer
 * ปุ่มคือปุ่มของสวิตช์ใน hero (newhero/Switch — SwitchKnob) · ทั้งหมดอยู่ใน hero/BubbleTraveler — เรื่องหยุดค้างที่ sv2 = at ยาว len จอ
 * ทำเป็นช่วงยืดที่ช้ามาก (ยาว HOLD_EPS sv2 แต่กินระยะเลื่อน len จอ) — ตัวเลขของบทหลังจากนี้ไม่ต้องเลื่อน · ความคืบหน้า = roleHold
 */
export const ROLE_HOLD = { at: 1.6, len: 1.8 } as const
const HOLD_EPS = 0.002
/**
 * ช่วงคั่นหลังบท Research (Joe 2026-12-12): slow motion ระหว่างไปบท Design — island ค่อย ๆ ลงจอดบนการ์ดล่างของเครื่อง
 * แล้วระลอกน้ำค่อย ๆ แผ่ (เรื่องไม่หยุด แค่เดินช้ามาก) · กล้อง close-up หมุนไปอีกมุม + คำอธิบายเชิง empathy ให้อ่านระหว่างนี้
 * a..b = ช่วง sv2 ที่ช้า — ตั้งแต่คำ Research ขึ้นเต็มและเครื่องลอยขึ้นมารับแท่นแล้ว (Joe "ต้องเป็นตั้งแต่ beat นี้"): แท่นลงจอดบนเครื่อง
 *   + ระลอกแรก → island ลงการ์ดล่าง (ISLAND.handFrom→handTo) → ระลอกที่สองแผ่สุด · len = จอที่เลื่อนจริงตลอดช่วง
 * ทรงกล้อง: hero/workMotion benchPose · คำอธิบาย: hero/WorkStory · ระลอก: hero/BenchScreen · ความคืบหน้า = empHold
 */
export const EMP_HOLD = { a: 4.0, b: 4.76, len: 3.4 } as const
/**
 * หลัง slow motion = บท Design จริง (คำ Design ขึ้นหลังข้อความ empathy จางหมด — hero/WorkStory) — ช่วงที่เหลือก่อนบท Code สั้นมาก (b → code)
 * จึงยืดให้กินระยะเลื่อน DESIGN_LEN จอ ให้คำ Design มีที่ค้างก่อนเข้า Code
 */
export const DESIGN_LEN = 1.3
/**
 * ระลอกน้ำรอบแรก: แท่นแตะหัวเครื่องตอนบท morph ถึง RIPPLE_AT (hero/BenchScreen) · คำ "impact" ขึ้นพร้อมระลอกนี้ (hero/WorkStory — ล้อกัน)
 */
export const RIPPLE_AT = 0.58
export const RIPPLE_SV2 = BEAT.morph[0] + BEAT.morph[1] * RIPPLE_AT
/** sv2 ที่ island แตะการ์ดล่าง (บท morph ถึง 0.995 — ระลอกรอบสองเริ่มแผ่จากตรงนี้) */
export const EMP_LAND = BEAT.morph[0] + BEAT.morph[1] * 0.995
/** ความคืบหน้าของช่วง slow motion (0..1) จาก sv2 ของเรื่อง */
export const empHold = (sv2: number) => Math.min(1, Math.max(0, (sv2 - EMP_HOLD.a) / (EMP_HOLD.b - EMP_HOLD.a)))
/** กล้อง close-up ของช่วงคั่น (0..1): เข้าช่วงแรก ค้างให้อ่าน คลายกลับช่วงท้าย */
export const empCam = (sv2: number) => {
  const h = empHold(sv2)
  const ease = (x: number) => {
    const u = Math.min(1, Math.max(0, x))
    return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2
  }
  return ease(h / 0.25) * (1 - ease((h - 0.8) / 0.2))
}
/** ช่วงที่ยืด [เริ่ม, จบ, เท่า] (หน่วย sv2 · เรียงตามลำดับ ไม่ทับกัน) */
const STRETCH: readonly (readonly [number, number, number])[] = [
  [ROLE_HOLD.at, ROLE_HOLD.at + HOLD_EPS, ROLE_HOLD.len / HOLD_EPS],
  /* ช่วงช้า (SLOW) แบ่งสองท่อนคร่อมช่วง slow motion ของ empathy */
  [SLOW[0], EMP_HOLD.a, SLOW_K],
  [EMP_HOLD.a, EMP_HOLD.b, EMP_HOLD.len / (EMP_HOLD.b - EMP_HOLD.a)],
  [EMP_HOLD.b, SLOW[1], DESIGN_LEN / (SLOW[1] - EMP_HOLD.b)],
  [BEAT.works[0], BEAT.works[0] + BEAT.works[1], WORKS_K],
]
/** จอที่เลื่อนจริงเพิ่มขึ้นจากการยืดทั้งหมด */
const SLOW_EXTRA = STRETCH.reduce((s, [a, b, k]) => s + (b - a) * (k - 1), 0)
/** จอที่เลื่อนจริง → sv2 ของเรื่อง (ช่วงยืดเดินช้าลง นอกช่วงเท่าเดิม) */
export function storySv2(raw: number) {
  let extra = 0
  for (const [a, b, k] of STRETCH) {
    const ra = a + extra
    if (raw <= ra) return raw - extra
    const len = (b - a) * k
    if (raw <= ra + len) return a + (raw - ra) / k
    extra += (b - a) * (k - 1)
  }
  return raw - extra
}

/** sv2 ของเรื่อง → จอที่เลื่อนจริง (กลับด้านของ storySv2) */
export function rawOf(sv: number) {
  let extra = 0
  for (const [a, b, k] of STRETCH) {
    if (sv <= a) return sv + extra
    if (sv <= b) return a + extra + (sv - a) * k
    extra += (b - a) * (k - 1)
  }
  return sv + extra
}
/** จอที่เลื่อนจริงตอนเรื่องเริ่มหยุดให้สวิตช์ */
export const ROLE_HOLD_RAW = rawOf(ROLE_HOLD.at)
/** ความคืบหน้าของ beat สวิตช์ (0..1) จากจอที่เลื่อนจริง — ก่อน/หลังช่วงหยุด = 0 / 1 */
export const roleHold = (raw: number) => Math.min(1, Math.max(0, (raw - ROLE_HOLD_RAW) / ROLE_HOLD.len))
/** ช่วงของ beat สวิตช์ (สัดส่วนของ roleHold) — ฟองยืดเป็นราง · ปุ่ม/ป้ายโผล่ · ไถลไปฝั่ง Developer · ปุ่ม/ป้ายหาย · ฟองกลับเป็นช่องค้นหา */
/* knobOut/shrink เลย 1 = ไม่หาย/ไม่หด — จบช่วงหยุดแล้วสวิตช์ค้างเป็นข้อความแชตเก่า (hero/BubbleTraveler CHAT) ฟองใหม่เด้งขึ้นข้างใต้ */
export const ROLE_PH = { grow: [0, 0.12], knobIn: [0.12, 0.12], slide: [0.36, 0.26], knobOut: [2, 0.1], shrink: [2, 0.1] } as const
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth01 = (x: number) => {
  const u = clamp01(x)
  return u * u * (3 - 2 * u)
}
/** ฟองเป็นรางสวิตช์แค่ไหน (0 = ช่องค้นหา · 1 = รางเต็มทรง) */
export const roleTrack = (h: number) => (h >= 1 ? 0 : smooth01((h - ROLE_PH.grow[0]) / ROLE_PH.grow[1]) * (1 - smooth01((h - ROLE_PH.shrink[0]) / ROLE_PH.shrink[1])))

/**
 * เรื่องพวงกุญแจ (หัวตัวละคร → โลโก้ → พวงกุญแจ) ต่อท้ายฟ้าใน section เดียวกัน — ปิดไว้ตอนนี้
 * ฟ้าจบที่เรื่องงานล้นมือแทน เปิดคืนได้ที่นี่ที่เดียว
 */
export const KEYCHAIN = false

/** ฟ้าเหนือหมอกยาวกี่จอ — เล่าจนส่งของเสร็จแล้วค้างหน้าสุดท้ายราวครึ่งจอ ก่อนจอถัดไปดันขึ้นไป */
export const SKY_VH = KEYCHAIN ? 4.2 : 11.95 + SLOW_EXTRA
/** เรื่องพวงกุญแจยาวกี่จอ */
export const STORY_VH = KEYCHAIN ? 9.12 : 0
/** จอที่เลื่อนได้ทั้งหมดของ section */
export const TOTAL_VH = SKY_VH + STORY_VH
/** ความสูง section = TOTAL_VH + 1 จอ (ดู SkyStory) */
export const SECTION_VH = TOTAL_VH + 1

/** แปลงจอที่เลื่อนเข้ามา → ระยะเลื่อนของ section (0..1) */
export const pOf = (sv2: number) => sv2 / TOTAL_VH
/** ความคืบหน้าในช่วง [เริ่ม, ยาว] */
export const at = (x: number, [a, d]: readonly [number, number]) => Math.min(1, Math.max(0, (x - a) / d))
/** จบบทไหน (ระยะเลื่อน) */
export const endOf = ([a, d]: readonly [number, number]) => a + d

/** ระยะเลื่อนของ section ที่กล้องออกจากฟ้าลงหมอก (ไม่มีเรื่องพวงกุญแจ = ไม่ออก) */
export const SKY_LEAVE = KEYCHAIN ? (SKY_VH - 0.3) / TOTAL_VH : 2
