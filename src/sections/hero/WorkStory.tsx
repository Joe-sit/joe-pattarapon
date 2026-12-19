import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { frameDue } from '@/lib/FrameCap'
import { WarmShaders } from '@/lib/WarmShaders'
import { SKILLS } from '@/sections/whatido/WhatIDo'
import { StageLight } from './Headline3D'
import { DeviceHalo } from './DeviceHalo'
import { BenchScreen } from './BenchScreen'
import { FaceShotMaker } from './FaceShot'
import { FallSky, storyHour, type FallPose } from './FallSky'
import { BEAT, EMP_HOLD, RIPPLE_SV2, empHold, endOf, storySv2 } from '@/sections/skystory/beats'
import { SlingGate } from './SlingGate'
import { HoldHand } from './HoldHand'
import { GrassStage } from './GrassStage'
import { PlanetStage } from './PlanetStage'
import { MapInfo, MapStage } from './MapStage'
import { mapPhase } from './mapWorld'
import { RoadInfo, RoadStage } from './RoadStage'
import { CodeHome, RoadHome } from './RoadHome'
import { ICON_PX, roadCut, roadPhase } from './roadWorld'
import { AsciiWorks, asciiPhase } from './AsciiWorks'
import { DeskStage, deskPhase } from './DeskStage'
import { SwitcherStage } from './SwitcherStage'
import { FoldStage } from './FoldStage'
import { StickerBacking, StickerStage, stickerPhase } from './StickerStage'
import { RolodexStage, iconOut, rolodexPhase, rolodexSpan, rolodexWord, wordFont, worksPaper } from './RolodexStage'
import { SlingRider } from './SlingRider'
import { AsciiClouds, type CloudBlob } from '@/components/AsciiClouds'
import { DECK_WORKS } from './WorksGallery'
import { ISLAND } from './ResearchPlatform'
import { Headline3D, Headline3DField, kickHeadlines } from './Headline3D'
import { BRAND_ICONS } from '../stack/brand-icons'
import { CODE_HIT, HIT_FLY, FOV, camDist, clamp01, inOut, lerp, devHook, devScreen, headPose, isTall, smooth, workBeats, worksPostSm, worksWordLayout, worksUI, TILE_SLOTS, WORKS_HAND, WORKS_HOLD, WORKS_TEXT, STORY_FONT, GRASS_STORY, NO_CRASH, PLANET_STORY, MAP_STORY, ROAD_STORY, ASCII_STORY, DESK_STORY, SWITCHER_STORY, FOLD_STORY, STICKER_STORY, ROLO_STORY, ICON_OUT, CRASH_HIT, CODE_HOME, PLANET_EMERGE, GRASS_OPEN, CUT, matPhase, type WorkBeats } from './workMotion'

/**
 * เครื่องแก้วเป็นโต๊ะทำงาน — เรื่องต่อจาก "Here is what I do"
 *
 *   morph · lift  ฟองคำพูดหงาย ข้อความลอยออก คลี่เป็นจอมือถือแก้ว (./BubbleTraveler) มีแสงเรืองรอบเครื่อง (./DeviceHalo)
 *   research      ยังเป็นฟองหงาย แล้วจึงคลี่เป็นเครื่อง (ไอคอนลอยประจำบท — ./BenchTokens — เอาออกแล้ว)
 *   bench         เครื่องตั้งหน้าตรง ขยายเลื่อนไปขวา หัวเรื่องไปซ้าย ป้ายขั้นตอนโผล่ใต้หัวเรื่อง
 *   design · code · ship  ของบนจอ (./BenchScreen) ทำทีละขั้น ป้ายของขั้นนั้นติดไฟ คำอธิบายจริงจากข้อมูลของเว็บ
 *
 * ของบนจอวาดในแคนวาสนี้ (เพอร์สเปกทีฟ) ซึ่งอยู่ *ใต้* ตัวเครื่องแก้ว (z 51 < 52) — เห็นผ่านแก้วเป็นของในจอ
 * ทุกค่าคิดจากระยะเลื่อน อ่านในลูปเลื่อน เขียนลง ref — React ไม่ re-render ระหว่างเลื่อน
 */

/** จอถัดไปที่ดันเรื่องนี้ขึ้นไป (กองหน้าต่าง — sections/whatidocard) */
const NEXT_ID = 'what-i-do-windows'
/**
 * พื้นหลังวัสดุตามบท (กระดาษ blueprint ของ Research · พื้นดินเผาของ Design) — ปิด: Joe 2026-12-07 "BG story research design code เอาแบบเดิมกลับมา"
 * พื้นหลังกลับเป็นฟ้าพิกเซลแบบก่อน 35f73f3 (ฉากมืดของ Code ยังอยู่) · วัสดุบนเครื่อง/การ์ดยังเล่นตาม matPhase · เปิดกลับ = true
 */
const MAT_BG = false
/**
 * บท Code เป็นกลางคืน (Joe 2026-12-07 "พอ code เป็น night" แบบ agentes.chat) — ฉากมืดของบทไม่ทาดำ/แสงม่วง/เมฆ ASCII ทับแล้ว
 * ให้เห็นฟ้ากลางคืนของ FallSky (ดาว ดวงจันทร์) ข้างหลัง · ตอนหดเป็นไอคอน (ICON_OUT) การ์ดได้พื้นฟ้าคืน NIGHT_CARD แทนพื้นดำ
 * ปิด = ฉากดำแสงม่วงแบบเดิม
 */
const CODE_NIGHT = true
const NIGHT_CARD = 'linear-gradient(180deg, #050a1e 0%, #0a132e 20%, #101e42 42%, #172a54 64%, #203766 84%, #2c467a 100%)'

type Frame = { on: boolean; b: WorkBeats }

const desc = (t: string) => SKILLS.find((k) => k.title === t)?.desc ?? ''
/** ขั้นตอนใต้หัวเรื่อง — คำอธิบายจาก WhatIDo (Research ในข้อมูลยังเป็น Lorem รอเขียน — ไม่แสดง · Ship ยังไม่มี) */
const STEPS = [
  { key: 'research', label: 'Research', body: '' },
  { key: 'design', label: 'Design', body: desc('Design') },
  { key: 'code', label: 'Code', body: desc('Coding') },
  { key: 'ship', label: 'Ship', body: '' },
] as const


/** กล้องนิ่ง: ระนาบ z 0 = 1 px — แคนวาสของเครื่อง (ออร์โธ) ใส่เพอร์สเปกทีฟเองด้วยระยะเดียวกัน */
function Rig() {
  const { camera, size, invalidate } = useThree()
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = FOV
    cam.near = 10
    cam.far = size.height * 20
    cam.position.set(0, 0, camDist(size.height))
    cam.lookAt(0, 0, 0)
    cam.updateProjectionMatrix()
    invalidate()
  }, [camera, size, invalidate])
  return null
}

/**
 * วาดใน ticker ของ gsap — รอบเดียวกับที่ lenis เลื่อนสกรอลล์ (App ผูก lenis.raf ไว้กับ ticker ก่อน) จึงอ่านสกรอลล์ล่าสุดเสมอ
 * (invalidate ใน rAF ของตัวเอง = วาดเฟรมถัดไป บางเฟรมอ่านค่าก่อน lenis บางเฟรมหลัง → ตัวอักษร/เล่มงานกระตุกตอนสกรอลล์)
 * แคนวาสต้องเป็น frameloop="never" · ปิดเรื่องแล้ววาดต่ออีกสองสามเฟรมให้ภาพสุดท้ายเคลียร์
 */
function TickPump({ frame }: { frame: React.RefObject<Frame> }) {
  const advance = useThree((s) => s.advance)
  useEffect(() => {
    let tail = 0
    const cap = { last: 0 }
    const tick = () => {
      if (frame.current?.on) tail = 3
      else if (tail > 0) tail--
      else return
      /* เพดาน 60 fps (ticker เดินตามรอบจอ — จอ 144 Hz ขึ้นไปวาดเกินเท่าตัว) */
      if (!frameDue(cap, performance.now())) return
      /* microtask = หลัง callback ทั้งรอบของ ticker (รวม lenis.raf) จบ — ไม่ขึ้นกับลำดับที่ลงทะเบียน · advance รับวินาที */
      queueMicrotask(() => advance(performance.now() / 1000))
    }
    gsap.ticker.add(tick)
    return () => gsap.ticker.remove(tick)
  }, [frame, advance])
  return null
}

/** ระหว่างเรื่องเปิดอยู่ วาดต่อเนื่อง (ไฟสถานะ คลื่นวง แสงรอบเครื่องเคลื่อนตามเวลา) */
function Pump({ frame }: { frame: React.RefObject<Frame> }) {
  const { invalidate } = useThree()
  useEffect(() => {
    let raf = 0
    const cap = { last: 0 }
    const tick = (now: number) => {
      /* เพดาน 60 fps — invalidate ทุกรอบจอ = วาดตามรอบรีเฟรช (144 Hz ขึ้นไปเกินเท่าตัว) */
      if (frame.current?.on && frameDue(cap, now)) invalidate()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [frame, invalidate])
  return null
}

/** ฟ้าที่ร่วงผ่าน (เมฆจุด ทิวเขา — ./FallSky) เริ่มร่วงตอนฟองเริ่มหงาย จนส่งของเสร็จ */
const FALL_FROM = BEAT.lift[0]
const FALL_TO = endOf(BEAT.ship)

/**
 * คำใหญ่พื้นหลังทีละบท — เครื่องอยู่กลางจอเต็มตัวข้างหน้า (แทนป้ายขั้นตอนซ้าย) · แบบหน้า Apple: ตัวหนาแน่น ระยะชิด
 * เข้า = ลอยขึ้นจากต่ำนิด เบลอ → ชัด · ออก = จางขยายออก ก่อนคำถัดไปเข้า
 */
/**
 * พื้นหลังบท Code: ดำด้านบน แสงม่วงไล่ขึ้นจากมุมล่าง (ซ้ายม่วงน้ำเงิน · ขวาชมพูลาเวนเดอร์สว่าง)
 * เมฆตัวอักษร ASCII ลอยไปมาบนแสง — ชุดเดียวกับปกโปรไฟล์ Fastwork (components/AsciiClouds) สีลาเวนเดอร์
 * ก้อนอยู่มุมล่างสองฝั่ง (ที่แสงอยู่) กับมุมบนบาง ๆ · กลางจอเว้นให้เครื่อง
 */
const CODE_CLOUDS: CloudBlob[] = [
  { x: 0.1, y: 0.9, rx: 0.3, ry: 0.28, k: 1.15, ax: 0.07, ay: 0.05, wx: 0.19, wy: 0.15, ph: 0.4 },
  { x: 0.9, y: 0.88, rx: 0.32, ry: 0.3, k: 1.2, ax: 0.07, ay: 0.05, wx: 0.16, wy: 0.21, ph: 2.2 },
  { x: 0.86, y: 0.12, rx: 0.22, ry: 0.16, k: 0.7, ax: 0.06, ay: 0.04, wx: 0.22, wy: 0.18, ph: 4.1 },
  { x: 0.12, y: 0.16, rx: 0.18, ry: 0.14, k: 0.55, ax: 0.05, ay: 0.03, wx: 0.24, wy: 0.2, ph: 5.6 },
]
const CODE_CLOUD_MASK = (x: number) => 0.2 + 0.8 * Math.min(1, Math.abs(x - 0.5) / 0.22)

/**
 * ปลายบท Code: คำใหญ่ "Code" สลายเป็นตัวอักษร ASCII ตามระยะเลื่อน (บันไดเดียวกับเมฆ ASCII — components/AsciiClouds)
 *   ตัวทึบจางลง พร้อมกับเนื้อตัวอักษรกลายเป็นอักขระบนตาราง (ทึบ '@' ตรงเนื้อเต็ม · '.' ตรงขอบ)
 *   แล้วแต่ละช่องทยอยไล่บันไดลง (@ → # → + → : → .) ลอยขึ้นเฉียงนิดแล้วหาย — ช่องไหนก่อนหลังสุ่มแบบกำหนดผล
 * วาดลงแคนวาสเต็มจอในชั้นตัวทึบ (เจาะรูตามเครื่องเหมือนกัน — อักขระอยู่หลังเครื่อง)
 */
/** ช่วงสลายในบท Code (สัดส่วนของบท) — ยาว ให้เลื่อนดูอักขระพุ่งใส่จอได้เต็มที่ ก่อนฉากมืดจางออก (codeDark 0.93) */
/* เริ่มตอนเครื่องลอยมาชนคำ (workMotion CODE_HIT) */
const DIS_FROM = CODE_HIT
/** ฉากมืดเริ่มเปิดรูกลับเป็นฟ้าตอนไหนของบท Code */
const DARK_OUT = 0.9
const DIS_LEN = 0.32
const DIS_RAMP = ' .·:-=+*#%@'
const DIS_CELL = 9
const dhash = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return x - Math.floor(x)
}
/**
 * เส้นฐานของตัวอักษรตรงกับที่เบราว์เซอร์วาดใน DOM (line-height = ขนาดตัว): ครึ่งช่องว่างบรรทัด + ascent ของฟอนต์
 * — ตัวทึบในแคนวาสทับตัว DOM เป๊ะ ตอนสลับจึงไม่กระโดด
 */
function cssBaseline(g: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, text: string, lineH: number) {
  const mt = g.measureText(text)
  const a = mt.fontBoundingBoxAscent
  const d = mt.fontBoundingBoxDescent
  return (lineH - (a + d)) / 2 + a
}
type DisMask = { w: number; h: number; font: string; text: string; cov: Float32Array; cols: number; rows: number }
/** ความหนาแน่นของเนื้อตัวอักษรต่อช่อง — ถ่ายตัวอักษรจริง (ฟอนต์/ขนาดเดียวกับคำบนจอ) ลงแคนวาสแล้วเฉลี่ยต่อช่อง */
function disMask(el: HTMLElement, text: string, prev: DisMask | null): DisMask | null {
  const r = el.getBoundingClientRect()
  const cs = getComputedStyle(el)
  const font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  const w = Math.ceil(el.offsetWidth)
  const h = Math.ceil(el.offsetHeight)
  if (!w || !h || !r.width) return null
  if (prev && prev.w === w && prev.h === h && prev.font === font && prev.text === text) return prev
  const c = new OffscreenCanvas(w, h)
  /* willReadFrequently: เก็บแคนวาสไว้ฝั่ง CPU — อ่าน getImageData แล้วไม่ต้องรอดึงพิกเซลกลับจาก GPU */
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) return null
  g.font = font
  g.letterSpacing = cs.letterSpacing
  g.textBaseline = 'alphabetic'
  g.fillStyle = '#fff'
  g.fillText(text, 0, cssBaseline(g, text, h))
  const d = g.getImageData(0, 0, w, h).data
  const cols = Math.ceil(w / DIS_CELL)
  const rows = Math.ceil(h / DIS_CELL)
  const cov = new Float32Array(cols * rows)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) cov[Math.floor(y / DIS_CELL) * cols + Math.floor(x / DIS_CELL)] += d[(y * w + x) * 4 + 3] / 255
  for (let i = 0; i < cov.length; i++) cov[i] /= DIS_CELL * DIS_CELL
  return { w, h, font, text, cov, cols, rows }
}

/* เรื่อง rolodex: Selected Work เป็นบทที่สี่ในชุดเดียวกัน (คำใหญ่ขาว ตัวทึบหลังเครื่อง + เส้นขอบ) — จังหวะอยู่ที่ rolodexWord */
const SKILL_WORDS: { key: 'study' | 'design' | 'code' | 'works'; w: string }[] = [
  /* บทแรกเป็นคำ Design (Joe 2026-12-12 "Research ไม่เอาแล้ว ใช้คำว่า Design") — ต่อเนื่องกับหัวข้อช่วง slow motion (EMPATHY.head) */
  { key: 'study', w: 'Design' },
  { key: 'design', w: 'Design' },
  /* คีย์บทยังเป็น code (จังหวะ/ฉากเดิม) แต่เล่าเป็น Ship (Joe 2026-12-13) — งานจริงคอมไพล์ลงจอ แล้วเครื่องวางบนมือ */
  { key: 'code', w: 'Ship' },
  ...(ROLO_STORY ? [{ key: 'works' as const, w: 'Selected Work' }] : []),
]
/**
 * คำอธิบายเหนือคำใหญ่ของแต่ละบท (Joe 2026-12-06: "อยากให้เล่าเชิง description ด้วยว่า Research UX อะไรแบบนี้")
 * ป้ายหัวข้อ (สาขา) + หนึ่งประโยคว่าบทนี้ทำอะไร — ขึ้น/ลงพร้อมคำใหญ่ (ดูลูปคำใหญ่) · ข้อความร่าง Joe แก้ได้ที่นี่ที่เดียว
 * ปิด (SKILL_DESC_ON): Joe 2026-12-07 "เอา headline ออก" — เหลือแต่คำใหญ่ · เปิดกลับ = true
 */
const SKILL_DESC_ON = false
const SKILL_DESC: Partial<Record<'study' | 'design' | 'code', { kick: string; text: string }>> = {
  study: { kick: 'UX Research', text: 'Understanding people first — interviews, usability tests and data that turn guesses into clear problems.' },
  design: { kick: 'UX / UI Design', text: 'Shaping insights into flows, wireframes and polished interfaces people enjoy using.' },
  code: { kick: 'Front-end Development', text: 'Bringing a design into a real, functional application.' },
}
/**
 * ช่วงคั่นหลังบท Research (EMP_HOLD — skystory/beats · Joe 2026-12-12 "คั่นด้วย description เล่าไปในเชิงการ empathy user"):
 * เรื่องหยุดค้าง กล้อง close-up หมุนไปอีกมุม (workMotion benchPose) แล้วคำอธิบายนี้ขึ้นให้อ่าน · ข้อความร่าง Joe แก้ได้ที่นี่ที่เดียว
 */
/* ไม่มีป้ายหัวข้อ (Joe "เอา badge ออก มัน AI มาก") · หัวข้อสั้นเป็น punchline · เนื้อความสว่างทีละคำตามระยะเลื่อน (read progress) */
const EMPATHY = {
  /**
   * punchline สองท่อน (Joe 2026-12-12 "ใช้คำว่า Design · beat ต่อไปค่อยโผล่คำว่า for impact"):
   * คำ Design (head) ไหลจากคำใหญ่ไปซ้ายบน แล้ว tail ต่อท้ายทันทีในช่วง slow motion = "Design for impact" (Joe "for impact หมายถึงตั้งแต่ตอนนี้")
   */
  head: 'Design',
  /* "for impact" กระแทกขึ้นพร้อมระลอกน้ำที่แท่นแตะเครื่อง (RIPPLE_SV2 — Joe "ให้คำว่า impact ขึ้นพร้อม ripple ล้อกัน") */
  tail: 'for impact',
  /* ห้ามมีขีดยาว (em dash) ในข้อความบนหน้า — Joe: อ่านแล้วเป็น AI */
  /* ข้อความชั่วคราว — Joe จะเขียนเอง (Joe 2026-12-12 "ใส่เป็น lorem ipsum ไปก่อน") */
  text: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
}
const EMPATHY_WORDS = EMPATHY.text.split(' ')
/** ช่วงอ่าน (สัดส่วนของช่วงหยุด) — คำแรกสว่างตอน a · คำสุดท้ายสว่างตอน a + d */
const EMP_READ = [0.38, 0.38] as const
/**
 * หัวข้อเป็นตัวอักษร 3D แบบหัวเรื่อง hero (Joe 2026-12-12 "เอาเป็น 3D Text เหมือน hero") — Headline3DField ชุดเดียวกัน
 * "Design" ปั้นที่ขนาดคำใหญ่ของบท (EMP_BIG) แล้วย่อลงด้วย CSS ไปขนาดหัวข้อ (ย่อไม่แตก — ขยายแคนวาสจะเบลอ)
 * "for impact" ปั้นที่ขนาดหัวข้อ (EMP_HEAD) · ขนาด px คิดสูตรเดียวกับ clamp ของ CSS
 */
const EMP_FONT = "'Momo Trust Display', var(--v3-display)"
/**
 * มุมตัวอักษร 3D (องศา) — หันตรง ไม่มีแม่เหล็ก · ตอนเป็นคำใหญ่หันตรงก่อน แล้วค่อยเงย EMP_LEAN องศาไปพร้อมที่ย่อขึ้นเป็นหัวข้อ
 * (Joe "แก้มุมหันตรง" · "เงยเล็กน้อย" · "appear design ตอนแรกให้หันตรงก่อนแล้วค่อยเงย")
 */
const EMP_ROT = [0, 0, 0] as const
const EMP_LEAN = -8
/**
 * ทรง/ไฟของตัวอักษร 3D ช่วงนี้ (Joe "มนดูหนาไป และ shading ไม่ match env vibe"): ขอบมนบางกว่าหัวเรื่อง hero · ตัวบางลงนิด
 * ไฟชุด dusk (ฟ้าครามบน · ส้มสะท้อนล่าง) · เผื่อขอบแคนวาสมากขึ้น (หาง g ของคำใหญ่โดนตัด)
 */
const EMP_LOOK = { depth: 0.3, bevT: 0.018, bevS: 0.02, alb: 0.9, emis: 0.05 } as const
const EMP_PAD = 140
/** parallax หันตามเมาส์ (เรเดียนสูงสุด — Joe "ให้มันหันเบา ๆ ตามเมาส์") */
const EMP_PAR = 0.12
const empBig = (vw: number) => Math.min(350, Math.max(96, vw * 0.19))
const empHeadFs = (vw: number) => Math.min(140, Math.max(44, vw * 0.07))
const WORD_CLS = 'absolute top-[28%] left-1/2 leading-none font-bold tracking-[-0.055em] whitespace-nowrap text-white will-change-[transform,opacity,filter]'
/* CODE_FRONT: บท Code เป็นหัวเรื่องหน้าเครื่องระดับขอบฟ้า · ปิด = คำใหญ่หลังเครื่องแบบบทอื่น (ของเดิม) */
const wordStyle = (key: string) =>
  key === 'code' && CODE_FRONT
    ? { visibility: 'hidden' as const, fontFamily: STORY_FONT, fontSize: CODE_FONT, top: `${CODE_HEAD_Y * 100}%`, fontWeight: 500, letterSpacing: '-0.035em' }
    : key === 'works'
      ? /* เงานุ่ม: หัวเรื่องอยู่บนกำแพงรูปผลงาน (ICON_OUT) — อ่านออกบนรูปสว่าง */
        { visibility: 'hidden' as const, fontFamily: STORY_FONT, fontSize: wordFont(), top: '50%', textShadow: '0 2px 24px rgba(10,30,80,0.4)' }
      : { visibility: 'hidden' as const, fontFamily: STORY_FONT, fontSize: 'clamp(110px,23vw,420px)' }

/*
 * ── บท Code (ref: pay.ethena.fi hero "The Internet Money App") ──
 * พื้นมืด · ขอบดาวเคราะห์โค้งเรืองแสงครึ่งล่างของจอ · เครื่องยืนกลางจอ ท่อนล่างจมหายหลังขอบฟ้า
 * หัวเรื่องใหญ่ทับหน้าเครื่องตรงระดับขอบฟ้า · บรรทัดรอง · แคปซูลใต้บรรทัดรอง
 * ชั้นหน้า (CODE_FRONT): หัวเรื่อง/บรรทัดรอง/แคปซูล/ผงสลายอยู่เหนือเครื่องแก้ว — เครื่องพุ่งชนจากข้างหลังแล้วคำแตกออกมาหน้าจอ
 */
/* ปิดไว้ — บท Code กลับเป็นของเดิม (คำใหญ่หลังเครื่อง + เครื่องพุ่งชนคำ) · ทางออกแบบ ethena (ICON_OUT) ยังใช้ต่อหลังชน */
const CODE_FRONT = false
const CODE_FONT = 'clamp(96px,11vw,210px)'
/** กลางหัวเรื่อง (สัดส่วนความสูงจอ) — ต่ำกว่าขอบฟ้านิด แบบ ref */
const CODE_HEAD_Y = 0.56
/** ขอบฟ้า: ยอดวงดาวเคราะห์ (สัดส่วนความสูงจอ) · รัศมี (เท่าความกว้างจอ — วัดจากความโค้งใน ref) */
const PLANET = { top: 0.46, r: 0.72 }
/** บรรทัดรองของบท = คำอธิบายจริงของ Coding (sections/whatido SKILLS) */
const CODE_SUB = 'Bringing a design into real functional application.'
/** แคปซูล: stack ที่ใช้จริงกับงานนี้ (ชุดเดียวกับแป้นของ sections/stack/StackKeys) */
const CODE_STACK = ['React', 'TypeScript', 'three.js', 'GSAP'] as const

/*
 * ── ทางออกบท Code แบบ pay.ethena.fi (ICON_OUT — iconOut ใน ./RolodexStage) ──
 * ฉาก Code ทั้งจอ (ชั้นมืด + ดาว) หดเป็นการ์ดมุมมนกลางจอ → จัตุรัส → ไอคอนแอป (กว้าง ICON_PX = การ์ดใบแรกของ rolodex)
 * นอกการ์ดเป็นฟ้าของเรื่อง (ref เป็นขาว) · ข้างในกล้องถอยจากขอบฟ้าจนเห็นดาวทั้งลูก แล้วจางเป็น favicon ส่งต่อให้ปึก
 * คำ "Selected" / "Work" เข้ามาประกบไอคอน (ref: "The Internet [ไอคอน] Money App") · ถ่างออกตามปึกตอนกาง
 */
/** การ์ด ณ ความคืบหน้า io (px): สูงหดแบบทวีคูณ (ซูมสม่ำเสมอ) · กว้างหดไวกว่าจนเท่าสูงที่ io 0.6 แล้วเป็นจัตุรัส · มุมมนโตจนเท่าไอคอน */
function iconCard(io: number, W: number, H: number) {
  const I = ICON_PX * H
  const hAt = (x: number) => H * Math.pow(I / H, smooth(x))
  const h = hAt(io)
  const w = io >= 0.6 ? h : W * Math.pow(hAt(0.6) / W, smooth(io / 0.6))
  return { w, h, r: Math.min(w, h) * (0.03 + 0.195 * smooth(io)) }
}
/** ระยะเว้นระหว่างไอคอน/ปึกกับคำที่ประกบ (px) */
const flankPad = (W: number) => Math.max(W * 0.03, 26)
const brandFill = (name: string) => {
  const hex = BRAND_ICONS[name]?.hex ?? '#ffffff'
  /* โลโก้สีดำ (three.js) บนพื้นมืดของบทนี้มองไม่เห็น — ใช้ขาว */
  return hex.toLowerCase() === '#000000' ? '#ffffff' : hex
}

export function WorkStory() {
  const frame = useRef<Frame>({ on: false, b: workBeats(0) })
  const fall = useRef<FallPose>({ on: false, iso: 0, fall: 0, prog: 0, lift: 0, hour: 12 })
  const [on, setOn] = useState(false)
  const layer = useRef<HTMLDivElement>(null)
  const steps = useRef<HTMLDivElement>(null)
  const bigWords = useRef<(HTMLDivElement | null)[]>([])
  /** คำอธิบายเหนือคำใหญ่ (SKILL_DESC) — ตามจังหวะคำใหญ่ของบทเดียวกัน */
  const bigDesc = useRef<(HTMLDivElement | null)[]>([])
  const empDesc = useRef<HTMLDivElement>(null)
  const empWords = useRef<(HTMLSpanElement | null)[]>([])
  /** กล่อง 3D "Design" (ปั้นที่ขนาดคำใหญ่) · กล่อง 3D "for impact" (ขนาดหัวข้อ) */
  const empHead = useRef<HTMLDivElement>(null)
  const empTail = useRef<HTMLDivElement>(null)
  /** มุมเงยของหัวข้อ 3D (เรเดียน) — ลูปเลื่อนขยับตามท่าย่อ (ดู EMP_LEAN) */
  const empLean = useRef({ x: 0 }).current
  /** "for impact" ถึงคิวโชว์ (ข้ามจังหวะระลอกน้ำแล้ว) — ตัวอักษรเล่นท่าโผล่ทีละตัวของหัวเรื่อง 3D เอง */
  const [impactOn, setImpactOn] = useState(false)
  const impactRef = useRef(false)
  /** ชั้นเส้นขอบหน้าวัตถุ — ตรงที่เครื่อง/island บังตัวทึบ คำยังอ่านได้เป็นเส้นขอบ */
  const bigLines = useRef<(HTMLDivElement | null)[]>([])
  /* คำพื้นหลัง My Works — ขึ้นตอนเล่มงานกำลังคลี่ (BenchScreen) */
  const worksWord = useRef<HTMLDivElement>(null)
  const wwSize = useRef('')
  /* ไทล์งานที่เปิดเต็มจออยู่ (−1 = ไม่มี) — ซิงก์เข้า worksUI ให้ฝั่ง 3D */
  const [openTile, setOpenTile] = useState(-1)
  const tilesBox = useRef<HTMLDivElement>(null)
  const tileBtns = useRef<(HTMLButtonElement | null)[]>([])
  useEffect(() => {
    worksUI.open = openTile
    if (openTile < 0) return
    const close = () => setOpenTile(-1)
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    const y0 = window.scrollY
    const scroll = () => {
      if (Math.abs(window.scrollY - y0) > 40) close()
    }
    window.addEventListener('keydown', key)
    window.addEventListener('scroll', scroll, { passive: true })
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('scroll', scroll)
    }
  }, [openTile])
  const bigFront = useRef<HTMLDivElement>(null)
  /* ปลายบท Code: คำสลายเป็น ASCII (แคนวาสในชั้นตัวทึบ) */
  const disCanvas = useRef<HTMLCanvasElement>(null)
  const disMaskRef = useRef<DisMask | null>(null)
  /** ตัวทึบทั้งชุด — เจาะรูตามกรอบเครื่อง (clip-path) ตรงที่เครื่องบังเหลือแต่เส้นขอบ */
  const bigSolid = useRef<HTMLDivElement>(null)
  /* ชั้นตัวคำ DOM (ไม่รวมแคนวาสสลาย) — เจาะรูด้วย clip-path ที่นี่ */
  const wordsClip = useRef<HTMLDivElement>(null)
  const dark = useRef<HTMLDivElement>(null)
  /** พื้นหลังของวัสดุตามบท (workMotion matPhase): กระดาษ blueprint · พื้นดินเผา — ทับฟ้า ใต้ฉากมืดของ Code */
  const bpBg = useRef<HTMLDivElement>(null)
  const clayBg = useRef<HTMLDivElement>(null)
  const blackout = useRef<HTMLDivElement>(null)
  const liftNow = useRef(0)
  /* บท Code: ชั้นหน้าเครื่อง (หัวเรื่อง/บรรทัดรอง/แคปซูล) · ดาวเคราะห์ในชั้นมืด · ชั้นเครื่องแก้ว (จางท่อนล่างหลังขอบฟ้า) */
  const codeTop = useRef<HTMLDivElement>(null)
  const codeSub = useRef<HTMLDivElement>(null)
  const planet = useRef<HTMLDivElement>(null)
  const glassLayer = useRef<HTMLElement | null>(null)
  /* ICON_OUT: เนื้อในชั้นมืด (ซูมออก) · favicon ในการ์ดตอนท้าย · ช่องว่างกลางคำ Selected Work (ชั้นตัวทึบ + ชั้นเส้นขอบ) */
  const darkIn = useRef<HTMLDivElement>(null)
  const iconFace = useRef<HTMLImageElement>(null)
  const worksGap = useRef<(HTMLSpanElement | null)[]>([])
  const worksPart = useRef<(HTMLSpanElement | null)[]>([])
  /* พื้นขาวของบท Selected Work — เหนือฟ้า ใต้ชั้นมืด (การ์ดฉาก Code ที่กำลังหดยังมืดอยู่บนพื้นขาว) */
  const paperBg = useRef<HTMLDivElement>(null)
  /* กล่องคำ Selected Work ก่อนแปลง (วัดใหม่เมื่อจอเปลี่ยนขนาด/ฟอนต์โหลดเสร็จ) — ใช้หาท่าหัวเรื่องซ้ายบน */
  const worksBox = useRef({ key: '', w: 0, h: 0, a: 0, c: 0, sp: 0 })
  const tileLabels = useRef<(HTMLSpanElement | null)[]>([])
  const tileArrows = useRef<(HTMLSpanElement | null)[]>([])
  const hitFlash = useRef<HTMLDivElement>(null)
  const benchCv = useRef<HTMLCanvasElement>(null)
  /** จังหวะชน: เวลาที่ข้าม CODE_HIT (ms) · ค่าบท Code เฟรมก่อน */
  const hitAt = useRef({ t: -1, prev: 0 })
  /* แรงกระแทกตอนชน — วิ่งทุกเฟรมตามเวลาจริงช่วง 0.8 วิ หลังชน (ส่วนที่ผูกสกรอลล์อัปเดตเฉพาะตอนเลื่อน ใช้ไม่ได้) */
  useEffect(() => {
    let raf = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const t = hitAt.current.t
      if (t < 0) return
      const hdt = (performance.now() - t) / 1000
      if (hdt > 0.85) return
      const vw = window.innerWidth
      const vh = window.innerHeight
      const lift = liftNow.current
      const shk = hdt < 0.6 ? Math.exp(-hdt * 8) * 11 : 0
      const sx = Math.sin(hdt * 83) * shk + Math.sin(hdt * 151 + 1.3) * shk * 0.4
      const sy = Math.sin(hdt * 97 + 0.7) * shk * 0.7
      /* ขยายเกินจอตามแรงสั่น (ขอบไม่หลุดเห็นของข้างหลัง) — ระยะสั่นสูงสุด ×2 ต่อด้านสั้นของจอ */
      const over = 1 + (shk * 1.5 * 2) / Math.min(vw, vh)
      if (layer.current) layer.current.style.transform = `translate3d(${sx.toFixed(1)}px, ${(lift + sy).toFixed(1)}px, 0) scale(${over.toFixed(4)})`
      const hx = devScreen.ok ? devScreen.cx : vw / 2
      const hy = devScreen.ok ? devScreen.cy - devScreen.hh * 0.75 - lift : vh * 0.3
      const fl = hitFlash.current
      if (fl) {
        fl.style.opacity = (Math.exp(-hdt * 11) * Math.min(1, hdt * 60)).toFixed(3)
        fl.style.transform = `translate(${hx.toFixed(0)}px, ${hy.toFixed(0)}px) translate(-50%, -50%) scale(${(8 + Math.pow(hdt, 0.5) * 70).toFixed(1)})`
        if (hdt > 0.8) fl.style.opacity = '0'
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])
  /**
   * คำ Code สลายเป็น ASCII แบบพุ่งหาคนดู (ทุกเฟรม — อักขระสลับตัววิบวับตามเวลาแม้หยุดเลื่อน)
   *   ช่วงแรก: เนื้อคำกลายเป็นตารางอักขระ (ทึบตรงเนื้อเต็ม) แล้วอักขระสลับตัวไปมาบนบันไดเดียวกันเหมือนกำลังถอดรหัส
   *   แต่ละช่องทยอยหลุด (ขอบก่อนเนื้อ) พุ่งออกจากกลางคำเข้าหากล้อง — ใหญ่ขึ้น กระจายออกพ้นจอ ไล่บันไดลงแล้วจาง
   */
  const drawDissolve = useCallback((time: number) => {
    const cv = disCanvas.current
    const b = frame.current.b
    const live = frame.current.on
    if (!cv) return
    const vw = window.innerWidth
    const vh = window.innerHeight
    /* แรงชน: ทันทีที่ชน คำแตกออกจากจุดชนตามเวลา (~0.35 วิ) แม้หยุดเลื่อน — จากนั้นระยะเลื่อนพาต่อ */
    const ht = hitAt.current.t
    const burst = ht >= 0 ? 0.16 * smooth((performance.now() - ht) / 350) : 0
    const dis = live ? Math.max((b.code - DIS_FROM) / DIS_LEN, b.code >= DIS_FROM ? burst : 0) : 0
    const g = cv.getContext('2d')
    if (!g) return
    const ci = SKILL_WORDS.findIndex((w) => w.key === 'code')
    const el = bigWords.current[ci]
    if (dis <= 0.001 || dis >= 0.999) {
      if (cv.dataset.on === '1') {
        g.clearRect(0, 0, cv.width, cv.height)
        cv.dataset.on = '0'
        if (el) el.style.clipPath = ''
      }
      return
    }
    cv.dataset.on = '1'
    if (!el) return
    /* ตัว DOM หลบ (ตัดทิ้งทั้งกล่อง) ในเฟรมเดียวกับที่แคนวาสวาดตัวทึบแทน — ไม่มีเฟรมว่าง */
    el.style.clipPath = 'inset(50% 50% 50% 50%)'
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    if (cv.width !== Math.round(vw * dpr) || cv.height !== Math.round(vh * dpr)) {
      cv.width = Math.round(vw * dpr)
      cv.height = Math.round(vh * dpr)
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, vw, vh)
    const text = el.textContent ?? ''
    const m = disMask(el, text, disMaskRef.current)
    disMaskRef.current = m
    if (!m) return
    const r = el.getBoundingClientRect()
    const sx = r.width / m.w
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    /*
     * จุดชน = ตรงที่เครื่อง (ลอยเข้าหากล้องเบา ๆ) แตะคำ: แนวกลางเครื่อง ระดับกลางคำ · ระยะของช่องจากจุดชน 0..1 ตามความกว้างคำ
     */
    const hx = devScreen.ok ? devScreen.cx : cx
    const hy = cy
    const hitD = (row: number, col: number) =>
      Math.min(1, Math.hypot(r.left + (col + 0.5) * DIS_CELL * sx - hx, r.top + (row + 0.5) * DIS_CELL * sx - hy) / (r.width * 0.6))
    /* สลับเนื้อทึบ → อักขระ เป็นวงขยายจากจุดชน (ขอบวงสุ่มนิด) */
    const swapAt = (row: number, col: number) => (hitD(row, col) * 0.85 + dhash(row * 131 + col, 9) * 0.15) * SWAP
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    /*
     * ช่วงแรก (0 → SWAP): ตัวทึบ (วาดซ้ำในแคนวาส ตรงตำแหน่งเดิม) สลับเป็นอักขระทีละช่อง สุ่มทั่วทั้งคำ ไม่ไล่เป็นแนว
     * ช่องที่ยังไม่สลับยังเป็นเนื้อทึบ — ลบช่องที่สลับแล้วออกจากเนื้อทึบ แล้ววาดอักขระแทน
     */
    const appear = 1
    const SWAP = 0.26
    if (dis < SWAP) {
      const cs = getComputedStyle(el)
      g.save()
      g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
      g.letterSpacing = cs.letterSpacing
      g.textAlign = 'left'
      g.textBaseline = 'alphabetic'
      g.fillStyle = '#fff'
      g.translate(r.left, r.top)
      g.scale(sx, sx)
      g.fillText(text, 0, cssBaseline(g, text, m.h))
      g.restore()
      g.save()
      g.globalCompositeOperation = 'destination-out'
      for (let row = 0; row < m.rows; row++)
        for (let col = 0; col < m.cols; col++) {
          if (swapAt(row, col) < dis) g.fillRect(r.left + col * DIS_CELL * sx - 0.5, r.top + row * DIS_CELL * sx - 0.5, DIS_CELL * sx + 1, DIS_CELL * sx + 1)
        }
      g.restore()
    }
    const fstep = Math.floor(time * 14)
    let lastFs = -1
    const fly: { x: number; y: number; x0: number; y0: number; k1: number; k0: number; size: number; lvl: number; a: number }[] = []
    for (let row = 0; row < m.rows; row++)
      for (let col = 0; col < m.cols; col++) {
        const c = m.cov[row * m.cols + col]
        if (c < 0.12) continue
        /* ช่องนี้สลับจากเนื้อทึบเป็นอักขระแล้วหรือยัง (สุ่มกำหนดผล — ตรงกับที่ลบเนื้อทึบด้านบน) */
        const wipe = swapAt(row, col) < dis ? 1 : 0
        if (!wipe) continue
        const id = row * 131 + col
        /* หลุดเมื่อไหร่: ขอบ (เนื้อบาง) ก่อน เนื้อเต็มทีหลัง */
        /* หลุดเป็นคลื่นจากจุดชน (ใกล้หลุดก่อน) + สุ่มนิด ขอบก่อนเนื้อ */
        const start = SWAP * 0.6 + hitD(row, col) * 0.32 + dhash(id, 1) * 0.16 * (0.5 + 0.5 * c)
        const p = Math.min(1, Math.max(0, (dis - start) / 0.44))
        if (p >= 1) continue
        /*
         * มิติจริงแบบเพอร์สเปกทีฟ: แต่ละช่องมีความลึก z พุ่งเข้าหากล้อง (ระยะโฟกัส F) แต่ละตัวลึกสุดไม่เท่ากัน
         * ฉายภาพ = กลางคำ + ตำแหน่ง × F/(F − z) — ใกล้กล้องยิ่งขยายและเหวี่ยงออกไวขึ้นเรื่อย ๆ (ไม่ใช่เชิงเส้น) เหมือนทะลุจอออกมา
         * มีหางความเร็ว (เส้นจากตำแหน่งเมื่อครู่) และตัวใกล้ ๆ เรืองนุ่ม (ระยะชัดตื้น)
         */
        const F = 1000
        /*
         * ทุกตัวพุ่งตรงเข้าหากล้อง (ทะลุจอออกมา) เร็วไม่เท่ากัน — ใกล้ไกลเหลื่อมกันเห็นมิติ · ความหนาเริ่มต้นของคำ ±40
         */
        const zEnd = F * (0.6 + 0.38 * dhash(id, 5))
        const z0 = (dhash(id, 7) - 0.5) * 80
        /* แรงชนดันออกจากจุดชน (ใกล้แรงกว่า) + เบี่ยงสุ่ม */
        const ex0 = r.left + (col + 0.5) * DIS_CELL * sx
        const ey0 = r.top + (row + 0.5) * DIS_CELL * sx
        const hd = Math.max(1, Math.hypot(ex0 - hx, ey0 - hy))
        const kick = (1 - hitD(row, col)) * 170 * p
        const bx = ex0 - cx + ((ex0 - hx) / hd) * kick + (dhash(id, 2) - 0.5) * 60 * p
        const by = ey0 - cy + ((ey0 - hy) / hd) * kick + (dhash(id, 3) - 0.5) * 40 * p
        /* ตำแหน่ง 3D ณ ความคืบหน้า q → ฉายลงจอ */
        const at3 = ASCII_STORY
          ? /*
             * เรื่อง ascii: ไม่พุ่งหาคนดู — แตกออกนิดแล้วหมุนวนเป็นก้นหอยรอบเครื่อง ถูกดูดเข้ากลางจอเครื่อง
             * (หมุนทางเดียวกันทั้งหมด เร็วไม่เท่ากัน) ใกล้จอยิ่งเล็กลง · k = สเกลขนาดตัว
             */
            (q: number) => {
              const ox = devScreen.ok ? devScreen.cx : cx
              const oy = devScreen.ok ? devScreen.cy - liftNow.current : cy
              const dx0 = ex0 - ox
              const dy0 = ey0 - oy
              const r0 = Math.hypot(dx0, dy0)
              const e = q * q * (3 - 2 * q)
              const bulge = 1 + 0.6 * Math.sin(Math.PI * Math.min(1, q * 1.5))
              const rr = r0 * bulge * Math.pow(1 - e, 1.25)
              const th = Math.atan2(dy0, dx0) + (1.3 + dhash(id, 4) * 1.2) * Math.PI * Math.pow(q, 1.15)
              return { x: ox + Math.cos(th) * rr, y: oy + Math.sin(th) * rr * 0.86, k: 1.15 - 0.75 * e }
            }
          : (q: number) => {
              const z = z0 + zEnd * Math.pow(q, 1.7)
              const kk = F / Math.max(60, F - z)
              return { x: cx + bx * kk, y: cy + by * kk, k: kk }
            }
        const P1 = at3(p)
        const P0 = at3(Math.max(0, p - 0.05))
        const k1 = P1.k
        const x = P1.x
        const y = P1.y
        if (x < -200 || x > vw + 200 || y < -200 || y > vh + 200) continue
        /* อักขระใหญ่เต็มช่อง (เนื้อคำแน่นเหมือนตัวทึบ) · ยิ่งเข้าใกล้กล้องยิ่งใหญ่ตามระยะจริง */
        const size = DIS_CELL * sx * 1.35 * k1
        /* ถอดรหัส: สลับตัววิบวับรอบระดับความทึบของช่อง · พุ่งออกแล้วไล่บันไดลง */
        const base = c * (DIS_RAMP.length - 1) * (1 - p * 0.7)
        const jit = (dhash(id, fstep) - 0.5) * 3 * (0.3 + p)
        const lvl = Math.max(1, Math.min(DIS_RAMP.length - 1, Math.round(base + jit)))
        /* ใกล้มากจนเกือบชนกล้อง = จางหาย (ไม่ให้ตัวยักษ์บังจอ) · ไกลเข้าไปในจอ = หรี่ตามระยะ (หมอกลึก) */
        /* ไม่จางเร็ว: ใหญ่ขึ้นเรื่อย ๆ จนเกือบชนกล้องค่อยจาง (ระยะใกล้มาก ๆ) — ช่วงท้ายสุดของการพุ่งเท่านั้น */
        const a = appear * wipe * (1 - smooth((k1 - 9) / 6)) * (1 - smooth((p - 0.9) / 0.1)) * (0.6 + 0.4 * c)
        if (a < 0.01) continue
        /* หลุดแล้วพุ่งเข้ากล้อง = วาดหลังเจาะรู (ทะลุออกหน้าเครื่อง) · ยังติดคำ = วาดตอนนี้ (โดนรูตามกรอบเครื่องตัด) */
        if (p > 0.08) {
          fly.push({ x, y, x0: P0.x, y0: P0.y, k1, k0: P0.k, size, lvl, a })
          continue
        }
        const near = Math.max(0, Math.min(1, (k1 - 1) / 4))
        const rgb = `${Math.round(255 - 45 * near)},${Math.round(255 - 75 * near)},255`
        /* หางความเร็ว: จากตำแหน่งเมื่อครู่มาถึงตอนนี้ — ยาวขึ้นตามความเร็วเข้าหากล้อง */
        if (Math.abs(k1 - P0.k) > 0.05) {
          g.strokeStyle = `rgba(${rgb},${(a * 0.35).toFixed(3)})`
          g.lineWidth = Math.max(1, size * 0.08)
          g.beginPath()
          g.moveTo(P0.x, P0.y)
          g.lineTo(x, y)
          g.stroke()
        }
        /*
         * ประสิทธิภาพ: ไม่ใช้ shadowBlur (เบลอต่อตัว ตัวยิ่งใหญ่ยิ่งแพง — ช่วงพุ่งเข้ากล้องเฟรมละหลายร้อย ms)
         * ขนาดปัดเป็นขั้น (ใหญ่ = ขั้นห่างขึ้น) แล้วตั้ง font เฉพาะตอนเปลี่ยน — แคชตัวอักษรของเบราว์เซอร์ใช้ซ้ำได้
         */
        const fs = size < 24 ? Math.round(size) : size < 80 ? Math.round(size / 4) * 4 : Math.round(size / 16) * 16
        if (fs !== lastFs) {
          g.font = `700 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`
          lastFs = fs
        }
        g.fillStyle = `rgba(${rgb},${a.toFixed(3)})`
        g.fillText(DIS_RAMP[lvl], x, y)
      }
    /* รูตามกรอบเครื่อง เจาะในแคนวาสเอง — ไม่ใช้ clip-path บนชั้นแคนวาสเต็มจอ (เปลี่ยนทุกเฟรม = repaint ทั้งจอ หน่วงหนัก)
       หัวเรื่องอยู่หน้าเครื่อง (CODE_FRONT) = ไม่มีรู */
    if (!CODE_FRONT && devScreen.ok && devScreen.hw > 1) {
      const { cx, cy, hw, hh } = devScreen
      g.globalCompositeOperation = 'destination-out'
      g.beginPath()
      g.roundRect(cx - hw, cy - hh - liftNow.current, hw * 2, hh * 2, Math.min(devScreen.r, hw, hh))
      g.fill()
      g.globalCompositeOperation = 'source-over'
    }
    /* เศษที่หลุดแล้ว: หน้าเครื่อง — มีหางความเร็ว ใกล้กล้องอมม่วง */
    for (const f of fly) {
      const near = Math.max(0, Math.min(1, (f.k1 - 1) / 4))
      const rgb = `${Math.round(255 - 45 * near)},${Math.round(255 - 75 * near)},255`
      if (Math.abs(f.k1 - f.k0) > 0.05) {
        g.strokeStyle = `rgba(${rgb},${(f.a * 0.35).toFixed(3)})`
        g.lineWidth = Math.max(1, f.size * 0.08)
        g.beginPath()
        g.moveTo(f.x0, f.y0)
        g.lineTo(f.x, f.y)
        g.stroke()
      }
      const fs = f.size < 24 ? Math.round(f.size) : f.size < 80 ? Math.round(f.size / 4) * 4 : Math.round(f.size / 16) * 16
      if (fs !== lastFs) {
        g.font = `700 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`
        lastFs = fs
      }
      g.fillStyle = `rgba(${rgb},${f.a.toFixed(3)})`
      g.fillText(DIS_RAMP[f.lvl], f.x, f.y)
    }
  }, [])

  /* รูของคำใหญ่ตามกรอบเครื่องทุกเฟรม (เครื่องขยับเองตามเวลาด้วย — อ่านตอนเลื่อนอย่างเดียวไม่พอ) */
  /* รูของคำใหญ่ตามกรอบเครื่อง — คำนวณในเฟรมเดียวกับที่เครื่องได้ท่าใหม่ (devHook) */
  useEffect(() => {
    devHook.fn = () => {
      if (!frame.current.on) return
      /* เจาะรูคำใหญ่ตามกรอบเครื่องทุกเฟรม (เครื่องขยับเองตามเวลา ไม่ใช่แค่ตอนเลื่อน) */
      const bs = wordsClip.current
      if (bs) {
        /* ICON_OUT: เครื่องลอยพ้นจอระหว่างฉากหดเป็นไอคอน (BubbleTraveler RISE_IO) — พ้นแล้วไม่เจาะรูคำ */
        if (devScreen.ok && devScreen.hw > 1 && !(ICON_OUT && iconOut(frame.current.b) > 0.5)) {
          const { cx, cy, hw, hh } = devScreen
          const r = Math.min(devScreen.r, hw, hh)
          const x0 = cx - hw
          const y0 = cy - hh - liftNow.current
          const w = hw * 2
          const h = hh * 2
          const hole = `M${(x0 + r).toFixed(1)} ${y0.toFixed(1)}h${(w - 2 * r).toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${r.toFixed(1)} ${r.toFixed(1)}v${(h - 2 * r).toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 -${r.toFixed(1)} ${r.toFixed(1)}h-${(w - 2 * r).toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 -${r.toFixed(1)} -${r.toFixed(1)}v-${(h - 2 * r).toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${r.toFixed(1)} -${r.toFixed(1)}z`
          bs.style.clipPath = `path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0Z ${hole}")`
        } else bs.style.clipPath = ''
      }
    }
    return () => {
      devHook.fn = null
    }
  }, [])

  useEffect(() => {
    let raf = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      drawDissolve(now / 1000)
      const vw = window.innerWidth
      const vh = window.innerHeight || 1
    const ww = worksWord.current
    if (ww) {
      /* ผังตัวอักษรบนจอ (px) — ตัวอักษร 3D จากป้ายในวิดเจ็ตลงจอดตรงนี้ · วัดใหม่เมื่อขนาดจอเปลี่ยน */
      const ly = worksWordLayout
      if (!ly.ok || wwSize.current !== `${vw}x${vh}`) {
        const spans = [...ww.querySelectorAll<HTMLSpanElement>('[data-l]')]
        const font = parseFloat(getComputedStyle(ww).fontSize)
        if (font > 0 && ww.offsetWidth > 0) {
          ly.font = font
          ly.ox = spans.map((sp) => sp.offsetLeft)
          ly.left = vw / 2 - ww.offsetWidth / 2
          ly.cy = vh / 2
          ly.ok = true
          wwSize.current = `${vw}x${vh}`
        }
      }
      /* รับช่วงต่อจากตัวอักษร 3D ตอนวิดเจ็ตฟ้าจางหมด (ตำแหน่ง/ขนาดเดียวกัน) · ออกตอนเล่มระเบิด (ขยายนิด + จาง) */
      /* ค่าหน่วงเดียวกับฝั่ง 3D (BenchScreen) — ส่งต่อตรงจังหวะ · ทำทุกเฟรม (ค่าหน่วงยังไหลหลังหยุดสกรอลล์) */
      const wp = worksPostSm.v
      /* ขึ้นเต็มทันทีข้างใต้ตัวอักษร 3D (ซึ่งค่อยจางทับ) — จางสวนกันจะซีดกลางทาง */
      const inW = wp >= WORKS_HAND[0] ? 1 : 0
      /* ค้างเป็นพื้นหลังตลอด section My Works · ออกพร้อมไทล์ท้ายบท */
      const outW = smooth((wp - WORKS_HOLD[1]) / (WORKS_HOLD[2] - WORKS_HOLD[1]))
      /* คำใหญ่อยู่ตลอดบท (ธีมเรา — คำใหญ่บนฟ้าแบบ Research/Design/Code) · ออกพร้อมวงการ์ดท้ายบท */
      const vw2 = frame.current.on && !NO_CRASH ? inW * (1 - outW) : 0
      ww.style.visibility = vw2 > 0.002 ? 'visible' : 'hidden'
      ww.style.opacity = vw2.toFixed(3)
      /*
       * ตอนวงการ์ดแจกออก: คำลอยขึ้นไปอยู่เหนือวง ย่อลง (วงกินกลางจอ) — ตัวอักษร 3D ลงจอดกลางจอก่อน แล้วคำ DOM ค่อยไหลขึ้น
       */
      /* ขึ้นพ้นวงก่อนการ์ดแจกเต็ม (วงการ์ดแจกช่วง worksPost ~0.2 → 0.6) — ไม่ให้ตัวอักษรโผล่ซอกการ์ด */
      const lw = smooth((wp - 0.12) / 0.36)
      ww.style.transform = `translate(-50%, -50%) translateY(${(lw * vh * -0.34).toFixed(1)}px) scale(${(1 - lw * 0.45 + outW * 0.08).toFixed(4)})`
    }
    /* ── ปุ่มไทล์งาน (DOM ทับตำแหน่งไทล์ 3D) — กดได้เฉพาะช่วงค้าง ── */
    const tb = tilesBox.current
    if (tb) {
      const hold = frame.current.on && worksUI.hold === 1 && !NO_CRASH
      tb.style.visibility = hold ? 'visible' : 'hidden'
      /* ชื่องาน/ลูกศรตั้ง visibility เองตอนค้าง (ชนะ hidden ของกล่องแม่) — พ้นช่วงค้างต้องซ่อนเอง ไม่งั้นค้างลอยทับด่านถัดไป */
      if (!hold) {
        tileLabels.current.forEach((el) => {
          if (el) el.style.visibility = 'hidden'
        })
        tileArrows.current.forEach((el) => {
          if (el) el.style.visibility = 'hidden'
        })
      }
      if (hold) {
        tileBtns.current.forEach((el, n) => {
          if (!el) return
          /* กล่องจริงบนจอของการ์ด 3D (BenchScreen ฉายมุมการ์ดทุกเฟรม) */
          const r = worksUI.rects[n]
          if (!r) return
          el.style.width = `${(r.x1 - r.x0).toFixed(1)}px`
          el.style.height = `${(r.y1 - r.y0).toFixed(1)}px`
          el.style.transform = `translate(${r.x0.toFixed(1)}px, ${r.y0.toFixed(1)}px)`
          /* ชื่องาน (ซ้ายล่าง) + ปุ่มลูกศร (ขวาล่าง) ตามจุดบนการ์ดโค้งที่ฉายมา · ขนาดตามสเกลการ์ดตรงนั้น */
          const lab = tileLabels.current[n]
          if (lab && r.lx !== undefined && r.ly !== undefined && r.rx !== undefined && r.lk !== undefined && r.x1 > r.x0) {
            const k = Math.min(1.2, Math.max(0.3, r.lk / 12))
            lab.style.visibility = (r.a ?? 1) > 0.01 ? 'visible' : 'hidden'
            lab.style.opacity = (r.a ?? 1).toFixed(3)
            lab.style.transform = `translate(${(r.lx - r.x0).toFixed(1)}px, ${(r.ly - r.y0).toFixed(1)}px) translateY(-100%) scale(${k.toFixed(3)})`
            const arr = tileArrows.current[n]
            if (arr) {
              arr.style.visibility = (r.a ?? 1) > 0.01 ? 'visible' : 'hidden'
              arr.style.opacity = (r.a ?? 1).toFixed(3)
              arr.style.transform = `translate(${(r.rx - r.x0).toFixed(1)}px, ${(r.ly - r.y0).toFixed(1)}px) translate(-100%, -100%) scale(${k.toFixed(3)})`
            }
          } else {
            if (lab) lab.style.visibility = 'hidden'
            const arr = tileArrows.current[n]
            if (arr) arr.style.visibility = 'hidden'
          }
        })
      }
      if (!hold && openTile !== -1) setOpenTile(-1)
    }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  const chips = useRef<(HTMLSpanElement | null)[]>([])
  const bodies = useRef<(HTMLParagraphElement | null)[]>([])

  useEffect(() => {
    let raf = 0
    let was = false
    const read = () => {
      raf = 0
      const story = document.getElementById('what-i-do')
      if (!story) return
      const vw = window.innerWidth
      const vh = window.innerHeight || 1
      const sr = story.getBoundingClientRect()
      const b = workBeats(storySv2(Math.max(0, -sr.top / vh)))
      const next = document.getElementById(NEXT_ID)
      const glue = next ? next.getBoundingClientRect().top : vh
      const hand = clamp01(-glue / (vh * 0.12))
      const lift = Math.min(0, glue - vh)
      /* เปิดตั้งแต่ฟองเริ่มหงาย (ฟ้าร่วง · การ์ดค้นคว้ารอบแท่น) */
      const live = b.lift > 0 && hand < 1 && sr.bottom > 0
      frame.current.b = b
      /* เรื่องพื้นหญ้า: ฉากหญ้าคลุมเต็มจอแล้ว — ซ่อนของบนจอเครื่องข้างใต้ (ไม่งั้นโผล่ตรงฟ้าโปร่งของฉากหญ้า) จนเครื่องกลับมาตอน Ship */
      if (benchCv.current) {
        /* เรื่องถนน: ตัดไปแผ่นไอคอนในแคนวาสถนนแล้ว — ซ่อนของบนจอเครื่อง (เครื่องล้นจอ ไอคอนรับไม้ต่อ) */
        /* เรื่อง ascii: อยู่ในจอเครื่องแล้ว (เครื่องคลุมทั้งหน้า) — ซ่อนของบนจอเครื่อง */
        benchCv.current.style.visibility =
          (GRASS_STORY && b.code >= GRASS_OPEN[0] + GRASS_OPEN[1] && b.ship <= 0) || ((ROAD_STORY || ROLO_STORY) && roadCut(roadPhase(b))) || (ASCII_STORY && asciiPhase(b).dolly > 0.999) || (DESK_STORY && deskPhase(b).opaque) || (STICKER_STORY && stickerPhase(b).gone) ? 'hidden' : ''
        /* เรื่องโลก: จอเครื่องล้างของบนจอออกตอนโลกเริ่มผุด (เห็นชัดว่าโลกออกมาจากจอ) · กลับมาพร้อมเครื่องตอนต้นบท Ship */
        benchCv.current.style.opacity = PLANET_STORY
          ? (1 - smooth((b.code - PLANET_EMERGE[0] + 0.03) / 0.07) * (1 - smooth(b.ship / 0.25))).toFixed(3)
          : ICON_OUT
            ? /* ของบนจอจางไปพร้อมตัวเครื่อง (BubbleTraveler devFade) */ (1 - smooth(((live ? iconOut(b) : 0) - 0.5) / 0.08)).toFixed(3)
            : ''
      }
      frame.current.on = live
      /* ทั้งชั้นเลื่อนขึ้นด้วย CSS ตอนจอถัดไปดันขึ้นมาแล้ว — ฟ้าไม่ต้องยกเอง (lift 0) */
      const fp = fall.current
      fp.on = live
      fp.iso = smooth((b.sv2 - FALL_FROM) / 0.4)
      fp.fall = Math.max(0, b.sv2 - FALL_FROM)
      fp.prog = clamp01((b.sv2 - FALL_FROM) / (FALL_TO - FALL_FROM))
      /* ฟ้าตามเวลา: Research/Design ตะวันตก · Code กลางคืน (FallSky storyHour) */
      fp.hour = storyHour(b.sv2)
      if (live !== was) {
        was = live
        setOn(live)
      }
      /*
       * จังหวะชน (เครื่องพุ่งชนคำ Code ตอน CODE_HIT): ข้ามไปข้างหน้า = จับเวลาจริง แล้วเล่นแรงกระแทกตามเวลา ไม่ใช่ตามระยะเลื่อน
       *   จอสั่น (สุ่มกำหนดผล ไล่จางเร็ว ~0.45 วิ) · แสงวาบขาวม่วงบานจากจุดชน · วงคลื่นกระแทกขยายออก
       * กระโดดไกล (เปิดหน้ากลางบท) ไม่นับเป็นการชน
       */
      const ha = hitAt.current
      const cNow = live ? b.code : 0
      /* เรื่องพื้นหญ้า: เครื่องไม่ชนคำ (มือมาจับแทน) — ไม่มีแรงกระแทก */
      if (CRASH_HIT && ha.prev < CODE_HIT && cNow >= CODE_HIT && cNow - ha.prev < 0.15) ha.t = performance.now()
      if (cNow < CODE_HIT - 0.05) ha.t = -1
      ha.prev = cNow
      /* จอสั่น/แสงวาบ/วงคลื่นเล่นตามเวลาใน loop ของมันเอง (ดู useEffect ของ hitAt) — ตรงนี้ตั้งแค่ระยะยก */
      if (layer.current && !(ha.t >= 0 && performance.now() - ha.t < 600)) layer.current.style.transform = lift ? `translate3d(0, ${lift.toFixed(1)}px, 0)` : ''

      /* ── บท Code: ฉากมืดลง (ทับฟ้ากับเมฆ) แสงออร่าม่วงที่ขอบบนกับขอบล่างของเครื่อง · กลับสว่างตอนจบบท ── */
      /* ── วัสดุตามบท (workMotion matPhase): พื้นกระดาษ blueprint (Research) → พื้นดินเผา (Design) — ฉากมืดของ Code ทับต่อ ── */
      if (MAT_BG) {
        const mp = matPhase(live ? b.sv2 : 0)
        const setBg = (el: HTMLDivElement | null, o: number) => {
          if (!el) return
          el.style.opacity = o.toFixed(3)
          el.style.visibility = o > 0.002 ? 'visible' : 'hidden'
        }
        setBg(bpBg.current, mp.blueBg)
        /* พื้นดินเทจากล่างขึ้นบน (ระดับเดียวกับดินในเครื่อง) · แตกแล้วจางให้ฉากมืดของ Code */
        setBg(clayBg.current, mp.fill > 0.002 ? 1 - mp.shatter : 0)
        if (clayBg.current) clayBg.current.style.clipPath = `inset(${((1 - mp.fill) * 100).toFixed(2)}% 0 0 0)`
      }
      const dk = dark.current
      if (dk) {
        /*
         * เข้า: มืดลงนุ่ม ๆ · ออก (กลับเป็นฟ้า): ไม่จางทั้งแผ่น — เจาะรูทรงอินทรีย์ขอบนุ่มบานออกจากกลางเครื่อง
         * ท่าเดียวกับด่านโหลด 3 จุดที่เผยฟ้า (components/BlobReveal ขั้นที่ 1) · รู = วงกลมขอบนุ่มหลายวงรอบจุดกลาง
         * รัศมี/ตำแหน่งแกว่งไม่เท่ากัน รวมกันด้วย mask-composite (ด้านนอกทุกวงเท่านั้นที่ยังมืด) จึงได้ขอบหยักเคลื่อนไหว
         */
        const kin = live ? smooth(b.code / 0.1) : 0
        /* เรื่อง ascii: ฉากมืดอยู่ต่อจนจบ Selected Work (ปกประกอบบนพื้นมืด) แล้วค่อยเปิดรูเป็นฟ้า */
        const ap = ASCII_STORY ? asciiPhase(b) : null
        /* เรื่อง desk: ฉากมืดอยู่ใต้ฉากโต๊ะจนส่งไม้กลับ แล้วหายทันที (ฉากโต๊ะยังทับอยู่ — ข้างใต้กลายเป็นฟ้ารอ) */
        const dp = DESK_STORY ? deskPhase(b) : null
        /* ICON_OUT: ไม่เปิดรูเป็นฟ้า — ทั้งชั้นหดเป็นไอคอนแทน (ดูข้างล่าง) อยู่จนถึงเฟรมตัดเข้าปึก */
        const io = live ? iconOut(b) : 0
        const q = ICON_OUT ? 0 : ap ? ap.open : dp ? (dp.sky ? 1 : 0) : smooth((b.code - DARK_OUT) / (1 - DARK_OUT))
        const show = kin > 0.002 && q < 0.999 && (ICON_OUT ? io < 0.999 && (b.code < 1 || io > 0) : ap ? ap.post < ap.end : dp ? !dp.sky : b.code < 1)
        dk.style.visibility = show ? 'visible' : 'hidden'
        const di = darkIn.current
        const face = iconFace.current
        if (ICON_OUT && di) {
          if (show && io > 0) {
            const cd = iconCard(io, vw, vh)
            const l = (vw - cd.w) / 2
            const t = (vh - cd.h) / 2
            dk.style.clipPath = `inset(${t.toFixed(1)}px ${l.toFixed(1)}px ${t.toFixed(1)}px ${l.toFixed(1)}px round ${cd.r.toFixed(1)}px)`
            /* CODE_NIGHT: ชั้นนี้โปร่ง (ฟ้าคืนอยู่ที่ FallSky) — พอหดเป็นการ์ดไอคอน ใส่พื้นฟ้าคืนให้การ์ด */
            if (CODE_NIGHT) dk.style.background = NIGHT_CARD
            /* กล้องถอย: ซูมออกรอบจุดที่ไหลจากกลางจอไปกลางดาว — จบที่ดาวทั้งลูกพอดีในไอคอน */
            const pR = Math.max(vw * PLANET.r, vh * 0.9)
            /* ถอยจนเห็นดาวทั้งลูกก่อน favicon จางเข้ามาแทน (แบบ ref — โลกทั้งใบอยู่ในไอคอน) */
            const g = smooth((io - 0.08) / 0.62)
            /* มีดาว (CODE_FRONT): ถอยจนดาวทั้งลูกอยู่ในไอคอน · ไม่มี: ทั้งฉาก (ดำ + แสงม่วง + เมฆ ASCII) ย่อลงเป็นฉากจิ๋วในไอคอน */
            const sc = Math.pow(CODE_FRONT ? (ICON_PX * vh * 0.86) / (2 * pR) : ICON_PX * 1.3, g)
            const px = vw / 2
            const py = CODE_FRONT ? vh / 2 + (vh * PLANET.top + pR - vh / 2) * g : vh / 2
            di.style.transform = `translate(${(vw / 2).toFixed(1)}px, ${(vh / 2).toFixed(1)}px) scale(${sc.toFixed(5)}) translate(${(-px).toFixed(1)}px, ${(-py).toFixed(1)}px)`
            if (face) {
              const fo = smooth((io - 0.7) / 0.22)
              face.style.visibility = fo > 0.002 ? 'visible' : 'hidden'
              face.style.opacity = fo.toFixed(3)
              face.style.width = `${cd.w.toFixed(1)}px`
              face.style.height = `${cd.h.toFixed(1)}px`
              face.style.transform = `translate(${l.toFixed(1)}px, ${t.toFixed(1)}px)`
            }
          } else {
            if (dk.style.clipPath) dk.style.clipPath = ''
            if (CODE_NIGHT) dk.style.background = 'transparent'
            if (di.style.transform) di.style.transform = ''
            if (face) face.style.visibility = 'hidden'
          }
        }
        if (show) {
          dk.style.opacity = kin.toFixed(3)
          if (q > 0.001) {
            const ox = devScreen.ok ? devScreen.cx : vw / 2
            const oy = devScreen.ok ? devScreen.cy - lift : vh / 2
            const diag = Math.hypot(vw, vh)
            const R = q * q * diag * 1.35
            const soft = 50 + R * 0.18
            const layers: string[] = []
            for (let i = 0; i < 7; i++) {
              const a = (i / 7) * Math.PI * 2 + q * 1.3
              const off = R * (0.22 + 0.08 * Math.sin(i * 1.7 + q * 4))
              const ri = R * (0.72 + 0.2 * Math.sin(i * 2.3 + q * 5.2))
              layers.push(`radial-gradient(circle at ${(ox + Math.cos(a) * off).toFixed(1)}px ${(oy + Math.sin(a) * off).toFixed(1)}px, transparent ${ri.toFixed(1)}px, #000 ${(ri + soft).toFixed(1)}px)`)
            }
            const m = layers.join(',')
            dk.style.maskImage = m
            dk.style.webkitMaskImage = m
            dk.style.maskComposite = 'intersect'
            ;(dk.style as CSSStyleDeclaration & { webkitMaskComposite: string }).webkitMaskComposite = 'source-in'
          } else if (dk.style.maskImage) {
            dk.style.maskImage = ''
            dk.style.webkitMaskImage = ''
          }
        }
      }

      /*
       * เรื่องพื้นหญ้า: ก่อนตัดเข้าฉากหญ้า (CUT) ฉาก Code หรี่ดำรอบเครื่อง — เหลือเครื่อง + มือบนความมืด = เฟรมแรกของฉากหญ้า
       * ค้างไว้เลยจังหวะตัดนิด (ฉากหญ้านับเฟรมใน rAF ของมันเอง ช้ากว่าได้หนึ่งเฟรม) แล้วปล่อย — ฉากหญ้าคลุมทึบแล้ว
       */
      const bo = GRASS_STORY && live && b.code < CUT[0] + 0.02 ? smooth((b.code - (CUT[0] - CUT[1])) / CUT[1]) : 0
      if (blackout.current) blackout.current.style.opacity = bo.toFixed(3)
      /* เรื่องแผนที่: ผงคำ Code ที่สลายอยู่จางหายตอนเมืองโผล่ (ไม่ลอยทับพื้นเมือง) */
      /* เรื่องถนน: จางตอนจอเครื่องเป็นหน้าโฮม (พื้นสว่างของฉากถนนกลบฉาก Code) */
      const fo = Math.max(bo, MAP_STORY && live ? Math.min(1, mapPhase(b).map * 1.6) : 0, ROAD_STORY && live ? Math.min(1, roadPhase(b).home * 1.4) : 0)
      /* เรื่อง rolodex: ไม่มีพื้นสว่างกลบ — ผงคำ Code จางตอนจอเป็นหน้าโฮม (ชั้นเส้นขอบคงไว้ — คำ Selected Work ใช้ต่อ) */
      const foR = ROLO_STORY && live ? Math.min(1, roadPhase(b).home * 1.4) : 0
      if (bigFront.current) bigFront.current.style.opacity = fo > 0 ? (1 - fo).toFixed(3) : ''
      const fd = Math.max(fo, foR)
      if (disCanvas.current) disCanvas.current.style.opacity = fd > 0 ? (1 - fd).toFixed(3) : ''

      /*
       * ── บท Code (แบบ hero ของ ethena) ──
       * ดาวเคราะห์ลอยขึ้นจากใต้จอตอนเข้าบท · ท่อนเครื่องใต้ขอบฟ้าจางลง (mask ชั้นเครื่องแก้ว + ของบนจอ) จนเหลือเงาจาง ๆ
       * พอเครื่องเริ่มพุ่งเข้าชน (CODE_HIT − HIT_FLY) เครื่องออกมาหน้าดาว — mask คลายเป็นทึบ
       */
      const cNow2 = live ? b.code : 0
      const pIn = smooth(cNow2 / 0.18)
      const pR = Math.max(vw * PLANET.r, vh * 0.9)
      const pTop = vh * PLANET.top + (1 - pIn) * vh * 0.55
      const pl = planet.current
      if (pl) {
        pl.style.width = `${(pR * 2).toFixed(1)}px`
        pl.style.height = `${(pR * 2).toFixed(1)}px`
        pl.style.transform = `translate3d(${(vw / 2 - pR).toFixed(1)}px, ${pTop.toFixed(1)}px, 0)`
      }
      if (!glassLayer.current) glassLayer.current = document.getElementById('bubble-layer')
      const ioC = live ? iconOut(b) : 0
      const front = ICON_OUT ? 0 : smooth((cNow2 - (CODE_HIT - HIT_FLY)) / 0.08)
      const maskOn = CODE_FRONT && cNow2 > 0 && cNow2 < 1 && front < 0.999 && ioC < 0.3
      const pm = maskOn
        ? `radial-gradient(circle ${(pR + 8).toFixed(1)}px at ${(vw / 2).toFixed(1)}px ${(pTop + lift + pR).toFixed(1)}px, rgba(0,0,0,${(1 - (1 - front) * pIn * 0.9).toFixed(3)}) ${(pR - 60).toFixed(1)}px, #000 ${(pR + 8).toFixed(1)}px)`
        : ''
      for (const m of [glassLayer.current, benchCv.current]) {
        if (!m || m.style.maskImage === pm) continue
        m.style.maskImage = pm
        m.style.webkitMaskImage = pm
      }
      /* บรรทัดรอง + แคปซูล: ตามหัวเรื่องมาติด ๆ · หลบก่อนเครื่องพุ่งชน */
      const cs = codeSub.current
      if (cs) {
        const kin = smooth((cNow2 - 0.06) / 0.14)
        /* ICON_OUT: หลบตอนต้นของการหด (แบบ ref — ปุ่ม/บรรทัดรองหายก่อน) · เดิม: ก่อนเครื่องพุ่งชน */
        const out = ICON_OUT ? smooth(ioC / 0.12) : smooth((cNow2 - (CODE_HIT - HIT_FLY - 0.04)) / 0.06)
        /* เฉพาะในบท Code (ขาออกของสำรับ iconOut กลับเป็น 0 แต่บทจบแล้ว — ไม่โผล่ซ้ำ) */
        const v = cNow2 > 0 && cNow2 < 1 && (ICON_OUT ? ioC < 0.12 : cNow2 < CODE_HIT) ? kin * (1 - out) : 0
        cs.style.visibility = v > 0.002 ? 'visible' : 'hidden'
        cs.style.opacity = v.toFixed(3)
        cs.style.transform = `translate(-50%, 0) translate3d(0, ${((1 - kin) * 3).toFixed(2)}vh, 0)`
        cs.style.filter = kin < 0.999 ? `blur(${((1 - kin) * 8).toFixed(1)}px)` : ''
      }
      /* พื้นขาวของบท Selected Work (แทนฟ้าเมฆลายจุด) */
      const pw = paperBg.current
      const paperK = live ? worksPaper(b) : 0
      if (pw) {
        pw.style.visibility = paperK > 0.001 ? 'visible' : 'hidden'
        pw.style.opacity = paperK.toFixed(3)
      }
      /* ชั้นหน้าขยับตามชั้นหลัก (ยกตามระยะเลื่อน / สั่นตอนชน) */
      if (codeTop.current && layer.current) codeTop.current.style.transform = layer.current.style.transform

      /* ── คำใหญ่พื้นหลังของบท (Research / Design / Code) ── */
      liftNow.current = lift
      SKILL_WORDS.forEach((sw, i) => {
        const el = bigWords.current[i]
        const ln = bigLines.current[i]
        if (!el || !ln) return
        if (sw.key === 'works') {
          const wd = rolodexWord(b)
          /* ไม่มีหัวเรื่องแล้ว — คำประกบจางหาย (ขยายนิด + เบลอ) ตอนการ์ดเริ่มคลี่ลงกำแพง · กลับมาตอนปึกหุบ */
          const gone = smooth(wd.head / 0.5)
          /* rolodex เริ่มกาง: สองคำหุบเข้าหาไอคอน (ช่องว่างหด + ย่อ + เบลอ) แล้วจางหายท้ายท่า */
          const fold = wd.fold
          const v = live && wd.in > 0 && wd.out < 1 ? wd.in * (1 - wd.out) * (1 - gone) * (1 - smooth((fold - 0.2) / 0.6)) : 0
          const vis = v > 0.002 ? 'visible' : 'hidden'
          el.style.visibility = vis
          ln.style.visibility = vis
          if (v <= 0.002) return
          /*
           * ท่าประกบ (แบบ ref): สองคำอยู่กลางจอ ช่องว่างตรงกลางกว้างเท่าการ์ด/ปึก + ระยะเว้น — ใจกลางช่องอยู่กลางจอพอดี
           * ขนาดกล่องคำ (ก่อนแปลง) วัดครั้งเดียวต่อขนาดจอ/ฟอนต์: a = "Selected" · c = "Work" · h = สูง
           */
          const bx = worksBox.current
          const bk = `${vw}x${vh}:${document.fonts.status}`
          if (bx.key !== bk) {
            bx.key = bk
            bx.a = worksPart.current[0]?.offsetWidth ?? 0
            bx.c = worksPart.current[1]?.offsetWidth ?? 0
            bx.h = el.offsetHeight
          }
          const FLANK_S = 0.34
          /* ช่วงปึกกางเต็ม (ทับคำ) = เปิดเส้นขอบ · นอกนั้นคำอยู่บนฟ้าเปล่า เส้นขอบทำตัวหนาเบลอ — ปิด */
          const rp = rolodexPhase(b)
          const deckOver = rp.staged ? smooth((rp.t - 0.45) / 0.12) * (1 - smooth(rp.unf / 0.3)) : 0
          const io = iconOut(b)
          const span = io < 0.999 ? iconCard(io, vw, vh).w : rolodexSpan(b) * vh
          /* ถ่างตามไอคอน/ปึก แต่คำต้องไม่ตกขอบจอ (ปึกกางเต็มกว้างกว่าที่ว่าง — คำจมหลังปึก เหลือเส้นขอบ แบบบท R/D/C) */
          const gapMax = vw * 0.9 - 2 * Math.max(bx.a, bx.c) * FLANK_S
          const gap = (Math.min(span + flankPad(vw) * 2, gapMax) / FLANK_S) * (1 - fold)
          const s = FLANK_S * (1 + Math.max(wd.out, gone) * 0.06) * (1 - 0.3 * fold)
          worksGap.current.forEach((g) => {
            if (g) g.style.width = `${gap.toFixed(1)}px`
          })
          /* ใจกลางกล่อง: เลื่อนให้ใจกลางช่องว่างอยู่กลางจอ */
          const cx = vw / 2 + ((bx.c - bx.a) / 2) * FLANK_S
          const cy = vh / 2 + (1 - wd.in) * vh * 0.06
          const tf = `translate(-50%, -50%) translate3d(${(cx - vw / 2).toFixed(1)}px, ${(cy - vh / 2).toFixed(1)}px, 0) scale(${s.toFixed(4)})`
          el.style.transform = tf
          ln.style.transform = tf
          /* บนพื้นขาว (worksPaper) คำเป็นหมึกเข้ม — บนฟ้าเป็นขาว */
          const pk = worksPaper(b)
          el.style.color = `rgb(${Math.round(255 - 240 * pk)}, ${Math.round(255 - 228 * pk)}, ${Math.round(255 - 194 * pk)})`
          el.style.textShadow = pk > 0.5 ? 'none' : ''
          const blur = Math.max((1 - wd.in) * 14, gone * 10, fold * 8)
          const bl = blur > 0.05 ? `blur(${blur.toFixed(1)}px)` : ''
          el.style.opacity = v.toFixed(3)
          /* เส้นขอบ (ขยาย 2 px): เปิดเฉพาะตอนปึกกางเต็มทับคำ (ICON_OUT) */
          ln.style.opacity = (ICON_OUT ? v * deckOver : v).toFixed(3)
          el.style.filter = bl
          ln.style.filter = bl
          return
        }
        const k = b[sw.key]
        /* Research ขึ้นตั้งแต่ island งอกเสร็จบนฟอง (ก่อนเครื่องมา) ค้างยาวจนจบบท study */
        /* Design ขึ้นหลัง slow motion ของ empathy (EMP_HOLD) จบ — ค้างตลอดช่วงยืด DESIGN_LEN แล้วจางก่อนบท Code นิดเดียว */
        const inK =
          sw.key === 'study'
            ? smooth((b.sv2 - (ISLAND.grow[0] + ISLAND.grow[1] - 0.05)) / 0.3)
            : sw.key === 'design'
              ? smooth((b.sv2 - EMP_HOLD.b) / 0.012)
              : smooth(k / 0.16)
        const outK = sw.key === 'design' ? smooth((b.sv2 - (BEAT.code[0] - 0.01)) / 0.01) : smooth((k - 0.86) / 0.14)
        /* Code ออกแบบสลายเป็น ASCII: ตัวทึบ/เส้นขอบจางเร็วตอนเริ่มสลาย อักขระรับช่วงต่อ (ดู dissolve ด้านล่าง) */
        const dis = sw.key === 'code' ? clamp01((k - DIS_FROM) / DIS_LEN) : 0
        /*
         * Code: ตัวทึบส่งต่อให้แคนวาสสลาย — การซ่อนตัว DOM ทำในเฟรมเดียวกับที่แคนวาสวาดตัวทึบแทน (drawDissolve)
         * ถ้าซ่อนตรงนี้ (ตอนเลื่อน) จะมีเฟรมที่ตัว DOM หายแล้วแคนวาสยังไม่วาด = คำกระพริบดำ
         */
        /* CODE_FRONT + ICON_OUT: หัวเรื่องหน้าเครื่องจางหาย (ย่อ + เบลอ) ตอนต้นของการหด แทนการสลาย */
        const ioW = sw.key === 'code' && CODE_FRONT && ICON_OUT && live ? smooth(iconOut(b) / 0.28) : 0
        const fade = sw.key === 'code' ? (CODE_FRONT && ICON_OUT ? ioW : dis >= 0.999 ? 1 : 0) : outK
        /* เส้นขอบ (ตรงที่เครื่องบัง) จางตามช่วงสลาย ไม่หายวาบ */
        const lineFade = sw.key === 'code' ? smooth(dis / 0.16) : fade
        const on = live && (sw.key === 'study' ? inK > 0 && k < 1 : k > 0 && k < 1)
        /* เรื่อง rolodex: คำ Code (ตัวทึบ/เส้นขอบ) จางไปกับผงสลายตอนจอเป็นหน้าโฮม */
        const keep = sw.key === 'code' ? 1 - foR : 1

        /* ช่วงคั่น empathy: กล้อง close-up เข้าเกาะ — คำ Research ถอยจาง (กลับมาตอนกล้องคลาย) */
        /* Design: คำใหญ่ของบทไม่ขึ้น — หัวข้อของช่วง empathy ("Design" → "Design for impact") เป็นคำของบทนี้แทน */
        /* บทแรก (Design) กับบท Design: คำ DOM ไม่ขึ้น — คำ 3D (empHead) เป็นคำของสองบทนี้ทั้งช่วง */
        const emp = sw.key === 'study' || sw.key === 'design' ? 0 : 1
        const v = on ? inK * (1 - fade) * keep * emp : 0
        const vl = on ? inK * (1 - lineFade) * keep * emp : 0
        el.style.visibility = v > 0.002 ? 'visible' : 'hidden'
        ln.style.visibility = vl > 0.002 ? 'visible' : 'hidden'
        /* ตั้งตำแหน่งเสมอแม้ซ่อน — แคนวาสสลายของ Code วัดกล่องคำนี้ (ถ้าข้าม ตอนเปิดหน้ากลางบทกล่องค้างผิดที่) */
        const tf = `translate(-50%, -50%) translate3d(0, ${((1 - inK) * 6).toFixed(2)}vh, 0) scale(${(sw.key === 'code' ? 1 - ioW * 0.1 : 1 + outK * 0.06).toFixed(4)})`
        el.style.transform = tf
        ln.style.transform = tf
        const blur = Math.max((1 - inK) * 14, ioW * 10)
        const bl = blur > 0.05 ? `blur(${blur.toFixed(1)}px)` : ''
        el.style.opacity = v.toFixed(3)
        ln.style.opacity = vl.toFixed(3)
        el.style.filter = bl
        ln.style.filter = bl
        /* คำอธิบาย: ขึ้นตามคำใหญ่ (ลอยขึ้น + เบลอหาย) · Code จางตั้งแต่คำเริ่มสลาย ไม่ค้างลอยตอนผงพุ่ง */
        const dd = bigDesc.current[i]
        if (dd) {
          const dv = sw.key === 'code' ? v * (1 - smooth(dis / 0.1)) : v
          dd.style.visibility = dv > 0.002 ? 'visible' : 'hidden'
          dd.style.opacity = dv.toFixed(3)
          dd.style.transform = `translate(-50%, 0) translate3d(0, ${((1 - inK) * 4).toFixed(2)}vh, 0)`
          dd.style.filter = bl
        }
      })
      /*
       * ── คำพื้นหลัง My Works: ขึ้นตอนเล่มงานเริ่มคลี่ (ลอยขึ้น + เบลอหาย แบบคำบทอื่น) ค้างระหว่างคลี่/ซูม
       *    ออกตอนเล่มระเบิด (ขยายนิด + จาง) — ช่วงเดียวกับ worksPost ใน BenchScreen
       */
      /* ── ช่วงคั่น empathy (EMPATHY): ขึ้นหลังกล้องเริ่ม close-up ค้างให้อ่าน ลงก่อนกล้องคลาย — จอนอนอยู่ขวา (เครื่องเลื่อนซ้าย) จอตั้งอยู่บน ── */
      /**
       * จัดวาง (Joe "headline วางยังไม่เลิศ"): punchline ใหญ่บรรทัดเดียวกลางบน — ขึ้นที่เดิมของคำ Research ที่ถอยไป (ลอยขึ้น + เบลอหาย แบบคำใหญ่)
       * เนื้อความเป็นก้อนเล็กแยก ขวาล่างข้างเครื่องที่ close-up อยู่ซ้าย · จอตั้ง: หัวข้อบน เนื้อความใต้หัวข้อ
       */
      const eh = empHold(b.sv2)
      const eTall = isTall(vw, vh)
      /**
       * หัวข้อใหญ่ซ้ายบน (Joe เลือก "หัวข้อใหญ่ซ้ายบน + เนื้อความใต้ปลายหัวข้อ"): ขึ้นช่วงต้น slow motion เป็น "Design"
       * ค้างต่อถึงบท Design จริง (หลัง EMP_HOLD.b) แล้ว " for impact" ไหลต่อท้าย · จางออกก่อนบท Code นิดเดียว
       */
      /**
       * หัวข้อ 3D (ดู EMP_FONT): คำ "Design" ตัวเดียวเล่นทั้งช่วง —
       *   ก่อน slow motion = คำใหญ่ของบท (กลางจอ ที่ 28% ของความสูง ลอยขึ้น + เบลอหายตอนเข้า แบบคำใหญ่เดิม)
       *   slow motion = ย่อ + เลื่อนขึ้นเป็นหัวข้อกลางบน · "for impact" กระแทกต่อท้ายพร้อมระลอกน้ำ แล้ว Design เลื่อนซ้ายให้ทั้งประโยคอยู่กลาง
       *   จางก่อนบท Code นิดเดียว
       */
      const eHead = empHead.current
      const eTail = empTail.current
      let headBottom = vh * 0.2
      let headCenterLeft = vw * 0.06
      const studyIn = smooth((b.sv2 - (ISLAND.grow[0] + ISLAND.grow[1] - 0.05)) / 0.3)
      if (eHead && eTail) {
        const hout = smooth((b.sv2 - (BEAT.code[0] - 0.01)) / 0.01)
        const hv = live ? studyIn * (1 - hout) : 0
        eHead.style.visibility = hv > 0.002 ? 'visible' : 'hidden'
        const dW = eHead.offsetWidth
        const dH = eHead.offsetHeight
        const tW = eTail.offsetWidth
        const tH = eTail.offsetHeight
        const sh = empHeadFs(vw) / empBig(vw)
        const gap = empHeadFs(vw) * 0.26
        const fullW = dW * sh + gap + tW
        headCenterLeft = (vw - fullW) / 2
        const headTop = vh * (eTall ? 0.06 : 0.09)
        /* "for impact" ขึ้นพร้อมระลอกน้ำรอบแรก (RIPPLE_SV2) — ท่าโผล่ทีละตัวของหัวเรื่อง 3D (show) · ระยะเลื่อนคุมแค่การเปิดที่ */
        const ik = clamp01((b.sv2 - RIPPLE_SV2) / 0.05)
        const reveal = smooth(ik / 0.35)
        const hit = live && b.sv2 >= RIPPLE_SV2
        if (hit !== impactRef.current) {
          impactRef.current = hit
          setImpactOn(hit)
        }
        /* ท่าคำใหญ่ (ก่อน slow motion) → ท่าหัวข้อ (กลางบน · Design ชดเชยให้ส่วนที่โผล่แล้วอยู่กลาง) */
        const m = inOut(clamp01((eh - 0.02) / 0.24))
        /* หันตรงตอนเป็นคำใหญ่ → เงยตามท่าย่อขึ้นเป็นหัวข้อ */
        const lean = ((EMP_LEAN * Math.PI) / 180) * m
        if (Math.abs(lean - empLean.x) > 1e-4) {
          empLean.x = lean
          kickHeadlines()
        }
        const bigL = vw / 2 - dW / 2
        const bigT = vh * 0.28 - dH / 2 + (1 - studyIn) * vh * 0.06
        const hdL = headCenterLeft + (1 - reveal) * (gap + tW) / 2
        const L = lerp(bigL, hdL, m)
        const T = lerp(bigT, headTop, m)
        const S = lerp(1, sh, m)
        if (hv > 0.002) {
          eHead.style.opacity = hv.toFixed(3)
          eHead.style.transform = `translate3d(${L.toFixed(1)}px, ${T.toFixed(1)}px, 0) scale(${S.toFixed(4)})`
          const blur = Math.max((1 - studyIn) * 14, hout * 10)
          eHead.style.filter = blur > 0.05 ? `blur(${blur.toFixed(1)}px)` : ''
        }
        eTail.style.visibility = hv > 0.002 && hit ? 'visible' : 'hidden'
        if (hv > 0.002 && hit) {
          const tL = L + dW * S + gap * m
          const tT = T + dH * S - tH
          eTail.style.opacity = hv.toFixed(3)
          eTail.style.transform = `translate3d(${tL.toFixed(1)}px, ${tT.toFixed(1)}px, 0)`
          eTail.style.filter = hout > 0.005 ? `blur(${(hout * 10).toFixed(1)}px)` : ''
        }
        headBottom = headTop + dH * sh
      }
      const ed = empDesc.current
      if (ed) {
        const ev = live ? smooth((eh - 0.34) / 0.1) * (1 - smooth((eh - 0.82) / 0.1)) : 0
        ed.style.visibility = ev > 0.002 ? 'visible' : 'hidden'
        if (ev > 0.002) {
          const tall = eTall
          ed.style.opacity = ev.toFixed(3)
          /* คอลัมน์ซ้ายใต้หัวข้อ ชิดแนวซ้ายของหัวข้อตอนเต็ม (เครื่องอยู่ครึ่งขวา) · จอตั้ง: ใต้หัวข้อเต็มกว้าง */
          const bw = tall ? Math.min(vw * 0.86, 520) : Math.min(vw * 0.34, 540)
          ed.style.width = `${bw.toFixed(1)}px`
          ed.style.left = `${(tall ? vw * 0.07 : Math.max(vw * 0.05, headCenterLeft)).toFixed(1)}px`
          ed.style.top = `${(headBottom + vh * (tall ? 0.02 : 0.035)).toFixed(1)}px`
          ed.style.textAlign = 'left'
          ed.style.transform = `translate3d(0, ${((1 - ev) * 3).toFixed(2)}vh, 0)`
          ed.style.filter = ev < 0.995 ? `blur(${((1 - ev) * 10).toFixed(1)}px)` : ''
          /* read progress: คำสว่างทีละคำตามระยะเลื่อน (ยังไม่ถึง = จาง) */
          const n = EMPATHY_WORDS.length
          const rp = clamp01((eh - EMP_READ[0]) / EMP_READ[1]) * (n + 2)
          empWords.current.forEach((w, i) => {
            if (w) w.style.opacity = (0.22 + 0.78 * smooth(rp - i)).toFixed(3)
          })
        }
      }
      /* ── ป้ายขั้นตอนใต้หัวเรื่อง: เผยจากล่างขึ้นบนพร้อมเครื่องตั้งตรง · ขั้นที่กำลังทำติดไฟ ── */
      const st = steps.current
      if (st) {
        const hp = headPose(vw, vh)
        const tall = isTall(vw, vh)
        /* ป้ายขั้นตอนซ่อนไว้ — คำใหญ่พื้นหลังทีละบทเล่าแทนแล้ว (เครื่องอยู่กลางจอ) */
        const k: number = 0
        st.style.visibility = k > 0.001 ? 'visible' : 'hidden'
        st.style.left = `${(vw / 2 + hp.x).toFixed(1)}px`
        /* ใต้ก้อนหัวเรื่อง (สองบรรทัด + ไอคอน — สูงราว 18% ของจอ) */
        /* หัวเรื่องลงไปเป็น wireframe ในจอแล้ว — ป้ายขึ้นมาอยู่ที่ของหัวเรื่องแทน */
        st.style.top = `${(vh / 2 + hp.y + vh * (tall ? 0.02 : 0.04)).toFixed(1)}px`
        st.style.clipPath = `inset(${((1 - k) * 100).toFixed(1)}% 0 0 0)`
        const ks = [b.study, b.design, b.code, b.ship]
        /* ขั้นปัจจุบัน = ขั้นท้ายสุดที่เริ่มแล้ว */
        let cur = -1
        ks.forEach((x, i) => {
          if (x > 0) cur = i
        })
        chips.current.forEach((c, i) => {
          if (!c) return
          c.dataset.on = String(i === cur)
          c.dataset.done = String(i < cur)
        })
        bodies.current.forEach((p, i) => {
          if (!p) return
          const v = i === cur ? smooth((ks[i] - 0.05) / 0.15) : 0
          p.style.visibility = v > 0.001 ? 'visible' : 'hidden'
          p.style.clipPath = `inset(${((1 - v) * 100).toFixed(1)}% 0 0 0)`
        })
      }
    }
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(read)
    }
    read()
    window.addEventListener('scroll', kick, { passive: true })
    window.addEventListener('resize', kick)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', kick)
      window.removeEventListener('resize', kick)
    }
  }, [])

  /* คำ Selected Work = สองท่อน + ช่องว่างกลางที่ปรับกว้างทุกเฟรม (ประกบไอคอน/ปึก) — ชั้นตัวทึบ (0) วัดขนาดท่อน · ชั้นเส้นขอบ (1) ตามช่องเดียวกัน */
  const worksText = (layerI: number) => (
    <>
      <span
        ref={(n) => {
          if (layerI === 0) worksPart.current[0] = n
        }}
      >
        Selected
      </span>
      <span
        ref={(n) => {
          worksGap.current[layerI] = n
        }}
        className="inline-block"
      />
      <span
        ref={(n) => {
          if (layerI === 0) worksPart.current[1] = n
        }}
      >
        Work
      </span>
    </>
  )

  return (
    <>
      <div ref={layer} className="pointer-events-none fixed inset-0 z-[51]" style={{ visibility: on ? 'visible' : 'hidden' }} aria-hidden>
        {/* ฉากหลัง: ร่วงลงจากฟ้า — แคนวาสออร์โธของตัวเอง ใต้ของบนจอ (ฉากเดิมของเวทีไอโซ เอากลับมาใช้) */}
        <Canvas
          className="!absolute inset-0"
          frameloop="demand"
          /* ฟ้าพิกเซลต้องคม — dpr 1 (ช่อง 3 px CSS) */
          dpr={1}
          orthographic
          camera={{ position: [0, 0, 2400], zoom: 1, near: 1, far: 8000 }}
          gl={{ antialias: false, alpha: true }}
          style={{ pointerEvents: 'none' }}
        >
          <WarmShaders />
          {/* frameloop demand: ต้องปลุกเอง — ไม่งั้นรอบแรกที่เปิด useFrame ของฟ้าไม่ได้วิ่ง เมฆไม่ขึ้น */}
          <Pump frame={frame} />
          <FallSky pose={fall} />
        </Canvas>
        {/* วัสดุตามบท: Research = กระดาษ blueprint น้ำเงินมีตาราง · Design = พื้นดินเผา (ตัวอักษรขาวยังอ่านออก) — ใต้ฉากมืดของ Code */}
        {MAT_BG && <div ref={bpBg} className="pointer-events-none absolute inset-0" style={{ opacity: 0, visibility: 'hidden', backgroundColor: '#1e4fa8', backgroundImage: 'linear-gradient(rgba(255,255,255,0.13) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.13) 1px, transparent 1px), linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)', backgroundSize: '120px 120px, 120px 120px, 24px 24px, 24px 24px' }} aria-hidden />}
        {MAT_BG && <div ref={clayBg} className="pointer-events-none absolute inset-0" style={{ opacity: 0, visibility: 'hidden', background: 'radial-gradient(120% 90% at 50% 40%, #c88a66 0%, #a9694a 70%, #93573b 100%)' }} aria-hidden />}
        {ICON_OUT && <div ref={paperBg} className="pointer-events-none absolute inset-0 bg-white" style={{ visibility: 'hidden' }} aria-hidden />}
        {/* บท Code: ดำ + แสงม่วงจากมุมล่าง + สัญลักษณ์ ASCII — เหนือฟ้า ใต้คำใหญ่กับเครื่อง */}
        <div
          ref={dark}
          className="pointer-events-none absolute inset-0 overflow-hidden"
          /* พื้นทึบดำของชั้นนอก — ตอนเนื้อในซูมออกเล็กกว่าการ์ด ขอบการ์ดยังมืดเต็ม (ไม่เห็นฟ้าทะลุ) */
          style={{ visibility: 'hidden', background: CODE_NIGHT ? 'transparent' : '#000' }}
          aria-hidden
        >
          {/* เนื้อของชั้น (พื้น + เมฆ ASCII + ดาว) — ICON_OUT: ซูมออกทั้งก้อนตอนหดเป็นไอคอน (ชั้นนอกตัดเป็นการ์ด) */}
          <div
            ref={darkIn}
            className="absolute inset-0 origin-top-left"
            style={{
              background: CODE_NIGHT
                ? 'transparent'
                : 'radial-gradient(70% 62% at 96% 104%, rgba(255,236,255,0.95), rgba(226,150,240,0.75) 28%, rgba(170,90,220,0.35) 55%, rgba(0,0,0,0) 78%), radial-gradient(62% 58% at 6% 100%, rgba(200,160,255,0.85), rgba(110,60,240,0.7) 30%, rgba(60,30,170,0.3) 58%, rgba(0,0,0,0) 80%), #000',
            }}
          >
          {/* หยุดวาดเองตอนชั้นนี้ซ่อน (นอกบท Code) */}
          {!CODE_NIGHT && <AsciiClouds blobs={CODE_CLOUDS} mask={CODE_CLOUD_MASK} rgb="214,190,255" alpha={[0.14, 0.5]} />}
          {/*
           * ดาวเคราะห์ (แบบ hero ของ ethena): วงใหญ่กว่าจอ ยอดวง = ขอบฟ้า · ขอบรับแสงเรืองขาวอมม่วง (สีของบทนี้) แรงทางขวา
           * ผิวมืดไล่เข้มลงล่าง + ลายจุด ASCII จาง ๆ ใต้ขอบ (ภาษาเดียวกับเมฆ ASCII ของบท) · ขนาด/ตำแหน่งตั้งทุกเฟรม
           */}
          {CODE_FRONT && (
            <div
              ref={planet}
              className="absolute top-0 left-0 rounded-full will-change-transform"
              style={{
                background: 'radial-gradient(55% 13% at 60% 0%, rgba(236,230,255,0.2), rgba(150,130,230,0.05) 60%, rgba(0,0,0,0) 100%), radial-gradient(circle at 50% 0%, #17161f 0%, #0b0b10 24%, #030305 52%)',
                boxShadow:
                  '0 0 0 1.5px rgba(238,232,255,0.7), 0 -3px 22px 3px rgba(226,214,255,0.55), 0 -18px 90px 26px rgba(160,130,255,0.34), 0 -40px 220px 60px rgba(120,90,240,0.18), inset 0 22px 50px -14px rgba(236,230,255,0.5)',
              }}
            >
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  backgroundImage: 'radial-gradient(rgba(214,190,255,0.22) 1px, transparent 1.6px)',
                  backgroundSize: '9px 9px',
                  maskImage: 'radial-gradient(circle at 50% 0%, #000 0%, rgba(0,0,0,0.5) 18%, transparent 34%)',
                  WebkitMaskImage: 'radial-gradient(circle at 50% 0%, #000 0%, rgba(0,0,0,0.5) 18%, transparent 34%)',
                }}
              />
            </div>
          )}
          </div>
        </div>
        {/* ICON_OUT: ไอคอนแอป (favicon) จางเข้ามาในการ์ดช่วงท้าย — ตัดเข้าแคนวาส rolodex ที่ขนาด/ตำแหน่งเดียวกันพอดี */}
        {ICON_OUT && <img ref={iconFace} src="/favicon-512.png" alt="" className="absolute top-0 left-0 will-change-transform" style={{ visibility: 'hidden' }} />}
        {/* คำใหญ่ของแต่ละบท (ตัวทึบ) — เหนือฟ้า ใต้ของบนจอ · เจาะรูตามกรอบเครื่อง: ในกรอบเครื่องเหลือแต่เส้นขอบ */}
        {/* คำอธิบายของบท (SKILL_DESC) — เหนือคำใหญ่ ตัวเล็กขาว อ่านได้ทั้งบนฟ้า blueprint ดินเผา และฉากมืด */}
        {SKILL_DESC_ON && SKILL_WORDS.map((sw, i) => {
          const d = sw.key === 'works' ? undefined : SKILL_DESC[sw.key]
          if (!d) return null
          return (
            <div
              key={`desc-${sw.key}`}
              ref={(el) => {
                bigDesc.current[i] = el
              }}
              className="pointer-events-none absolute top-[5.5%] left-1/2 flex w-[min(92vw,720px)] flex-col items-center gap-[0.5em] text-center text-white will-change-[transform,opacity,filter]"
              style={{ visibility: 'hidden', fontFamily: STORY_FONT, textShadow: '0 2px 16px rgba(10,30,80,0.35)' }}
            >
              <span className="rounded-full px-[0.9em] py-[0.25em] text-[clamp(11px,0.85vw,14px)] font-semibold tracking-[0.14em] uppercase ring-1 ring-white/50">{d.kick}</span>
              <p className="m-0 text-[clamp(14px,1.15vw,19px)] leading-snug text-white/90">{d.text}</p>
            </div>
          )
        })}
        {/* ช่วงคั่น empathy หลังบท Research (EMPATHY) — ตำแหน่ง/ความชัดตั้งในลูปเลื่อน */}
        {/**
         * หัวข้อ 3D (EMP_FONT) — กล่องวางที่มุมซ้ายบนแล้วเลื่อน/ย่อด้วย transform ทุกเฟรม · ตัวอักษร DOM ข้างในเป็นแค่ตัววัดกรอบ (ซ่อน)
         * mount ตั้งแต่โหลดหน้า (active ตลอด) — ปั้นตัวอักษรเสร็จใต้ม่านด่านโหลด (Final2026Gate รอ headlineReady ของทุกบล็อก)
         * ห้าม mount ตอนเลื่อนใกล้ถึง: Joe เจอคำ Design ยังปั้นไม่เสร็จตอนเลื่อนมาถึง — ทุกอย่างต้องพร้อมตั้งแต่ loading ก่อน hero
         */}
        <div
          ref={empHead}
          className="pointer-events-none absolute top-0 left-0 z-[2] origin-top-left will-change-[transform,opacity,filter]"
          style={{ visibility: 'hidden', fontFamily: EMP_FONT }}
          aria-label={`${EMPATHY.head} ${EMPATHY.tail}`}
        >
          <Headline3DField active offsetSize magnet={false} rotDeg={EMP_ROT} look={EMP_LOOK} lights="dusk" pad={EMP_PAD} parallax={EMP_PAR} lean={empLean}>
            <Headline3D text={EMPATHY.head} className="m-0 text-[clamp(96px,19vw,350px)] leading-none tracking-[var(--v3-track)] whitespace-nowrap" />
          </Headline3DField>
        </div>
        <div
          ref={empTail}
          className="pointer-events-none absolute top-0 left-0 z-[2] origin-[0%_80%] will-change-[transform,opacity,filter]"
          style={{ visibility: 'hidden', fontFamily: EMP_FONT }}
          aria-hidden
        >
          <Headline3DField active offsetSize magnet={false} rotDeg={EMP_ROT} look={EMP_LOOK} lights="dusk" pad={EMP_PAD} parallax={EMP_PAR} lean={empLean} show={impactOn}>
            <Headline3D text={EMPATHY.tail} className="m-0 text-[clamp(44px,7vw,140px)] leading-none tracking-[var(--v3-track)] whitespace-nowrap" />
          </Headline3DField>
        </div>
        <div
          ref={empDesc}
          className="pointer-events-none absolute z-[2] text-white will-change-[transform,opacity,filter]"
          style={{ visibility: 'hidden', fontFamily: STORY_FONT, textShadow: '0 2px 18px rgba(10,30,80,0.4)' }}
        >
          <p className="m-0 text-[clamp(17px,1.45vw,26px)] leading-relaxed">
            {EMPATHY_WORDS.map((w, i) => (
              <span
                key={i}
                ref={(el) => {
                  empWords.current[i] = el
                }}
                style={{ opacity: 0.22 }}
              >
                {w}{' '}
              </span>
            ))}
          </p>
        </div>
        <div ref={bigSolid} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div ref={wordsClip} className="absolute inset-0">
        {SKILL_WORDS.map((sw, i) =>
          /* หัวเรื่องบท Code / คำ Selected Work (ICON_OUT — กำแพงผลงานเต็มจอ ต้องอยู่หน้า) อยู่ชั้นหน้า (ดูท้ายไฟล์) */
          (CODE_FRONT && sw.key === 'code') || (ICON_OUT && sw.key === 'works') ? null : (
            <div
              key={sw.key}
              ref={(el) => {
                bigWords.current[i] = el
              }}
              className={WORD_CLS}
              style={wordStyle(sw.key)}
              aria-hidden
            >
              {sw.key === 'works' ? worksText(0) : sw.w}
            </div>
          ),
        )}
        </div>
        <div
          ref={worksWord}
          className="absolute top-1/2 left-1/2 text-[clamp(60px,11vw,210px)] leading-none font-bold tracking-[-0.055em] whitespace-nowrap text-white will-change-[transform,opacity]"
          style={{ visibility: 'hidden', fontFamily: STORY_FONT }}
        >
          {[...WORKS_TEXT].map((ch, n) => (ch === ' ' ? ' ' : <span key={n} data-l>{ch}</span>))}
        </div>
        </div>
        {/* หรี่ดำก่อนตัดเข้าฉากหญ้า — ทับฟ้า/ฉากมืด/คำทึบ ใต้จอเครื่อง (แคนวาสถัดไป) */}
        <div ref={blackout} className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: 0 }} aria-hidden />
        {/* เรื่องแผนที่: เมืองดินปั้นใต้ตัวเครื่อง (ใต้แคนวาสของบนจอเครื่องด้วย — จอเครื่องที่นอนบนพื้นยังเห็นของบนจอ) */}
        {MAP_STORY && <MapStage frame={frame} />}
        {/* เรื่องถนน: พื้นสว่าง + แผ่นไอคอน → หลังคา → ถนน (ใต้แคนวาสของบนจอเครื่อง — รับไม้ต่อตอนไอคอนเต็มจอ) */}
        {ROAD_STORY && <RoadStage frame={frame} />}
        {/* เรื่อง rolodex: ต้นเรื่องเดียวกับถนน (หน้าโฮม → ไอคอน) แล้วไอคอนระเบิดเป็นสำรับงาน — ใต้ของบนจอเครื่องเหมือนฉากถนน */}
        {ROLO_STORY && <RolodexStage frame={frame} />}
        {/* เรื่อง switcher: ตัวสลับแอปแบบ iOS — การ์ดผลงานลอดใต้ของบนจอเครื่อง (เครื่องคือการ์ดใบขวาสุด) */}
        {SWITCHER_STORY && <SwitcherStage frame={frame} />}
        {/* เรื่อง fold: แผงจอพับคลี่ออกจากหลังเครื่อง — ใต้ของบนจอเครื่อง (วิดเจ็ตทับพื้นจอแผง 0) */}
        {FOLD_STORY && <FoldStage frame={frame} />}
        {/* เรื่อง sticker: พื้นจอทึบใต้วิดเจ็ต (ก่อนลอก) */}
        {STICKER_STORY && <StickerBacking frame={frame} />}
        <Canvas ref={benchCv} className="!absolute inset-0" frameloop="never" dpr={[1, 1.25]} camera={{ fov: FOV, position: [0, 0, 1700] }} gl={{ antialias: true, alpha: true }} style={{ pointerEvents: 'none' }}
          /* ขาวต้องเป็นขาว: ตัวแมปโทนตั้งต้น (ACES) กดขาวลงเป็นเทาหม่น */
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.NeutralToneMapping
          }}
        >
          <Rig />
          <TickPump frame={frame} />
          <Suspense fallback={null}>
            <WarmShaders />
            <StageLight gain={1} />
            {/* หน่วยไฟของ three เป็นแบบกายภาพ — ค่าราว 1 ได้ขาวหม่นเทา วิดเจ็ตพาสเทลต้องสว่างกว่านั้น */}
            <hemisphereLight args={['#ffffff', '#dfe4ee', 2.2]} />
            <directionalLight position={[-500, 700, 1000]} intensity={2.6} />
            <DeviceHalo />
            <BenchScreen frame={frame} />
            {(ROAD_STORY || ROLO_STORY) && <RoadHome />}
            {/* บท Code: หน้าโฮมไอคอน Joe กลางจอ (CODE_HOME) */}
            {CODE_HOME && <CodeHome />}
            <SlingRider />
          </Suspense>
        </Canvas>
        {/*
          แคนวาสสลายคำ Code อยู่ *เหนือ* แคนวาสเครื่อง — เศษที่หลุดพุ่งเข้าหากล้องต้องทะลุออกมาหน้าเครื่อง
          (เนื้อที่ยังติดคำถูกเจาะรูตามกรอบเครื่องในแคนวาสเอง = ยังอยู่หลังเครื่อง)
        */}
        {/* เรื่อง sticker: แผ่นที่ลอก + ฝาโน้ตบุ๊ก — เหนือของบนจอเครื่อง ใต้ตัวเครื่องแก้ว */}
        {STICKER_STORY && <StickerStage frame={frame} bench={benchCv} />}
        {!CODE_FRONT && <canvas ref={disCanvas} className="absolute inset-0 size-full" />}
        {/* เรื่อง ascii: อักขระของคำ Code พุ่งกลับลงไปเรียงเป็นปกผลงาน แล้วคมชัดเป็นภาพจริง */}
        {ASCII_STORY && <AsciiWorks frame={frame} />}
        {/* เรื่อง desk: ถอยกล้องจากจอเห็นโต๊ะ Joe แล้วไปดูบอร์ดผลงาน */}
        {DESK_STORY && <DeskStage frame={frame} />}
        {/* แสงวาบตอนเครื่องชนคำ (นับเวลาจริงจากจังหวะชน — ไม่ผูกระยะเลื่อน) */}
        <div ref={hitFlash} className="pointer-events-none absolute top-0 left-0 size-[10px] rounded-full" style={{ opacity: 0, background: 'radial-gradient(circle, rgba(255,255,255,1) 0%, rgba(235,220,255,0.7) 14%, rgba(170,130,255,0.18) 38%, rgba(150,110,255,0) 60%)', mixBlendMode: 'screen' }} aria-hidden />
        {/* คำใหญ่ชั้นเส้นขอบ — เหนือ widget/island บนจอเครื่อง แต่ใต้ตัวเครื่องแก้ว (แคนวาสของฟอง) — คำจึงอยู่หลังเครื่องเสมอ
            ตรงที่ของบนจอบังตัวทึบ ยังเห็นรูปตัวอักษรเป็นเส้นขอบ */}
        {/*
         * เส้นขอบจากรูปทรงจริงของตัวอักษร: ตัวทึบ → ขยายออก 2 px → ลบตัวเดิมออก = เหลือขอบนอก
         * ไม่ใช้ -webkit-text-stroke — ฟอนต์ระบบมีเส้นโครงซ้อนกันข้างในตัวอักษร (เช่นขีดกลางตัว e) stroke จะวาดเส้นโครงในพวกนั้นด้วย
         */}
        <svg className="absolute size-0" aria-hidden>
          <filter id="ws-word-outline" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
            <feMorphology in="SourceAlpha" operator="dilate" radius="2" result="grow" />
            <feComposite in="grow" in2="SourceAlpha" operator="out" result="ring" />
            <feFlood floodColor="#ffffff" floodOpacity="0.9" />
            <feComposite in2="ring" operator="in" />
          </filter>
        </svg>
        <div ref={bigFront} className="pointer-events-none absolute inset-0 overflow-hidden" style={{ filter: 'url(#ws-word-outline)' }} aria-hidden>
          {SKILL_WORDS.map((sw, i) => (
            <div
              key={sw.key}
              ref={(el) => {
                bigLines.current[i] = el
              }}
              className={WORD_CLS}
              /* หัวเรื่องบท Code อยู่หน้าเครื่อง ไม่มีส่วนที่ถูกบัง — ไม่ต้องมีเส้นขอบ */
              style={(CODE_FRONT && sw.key === 'code') || (ICON_OUT && sw.key === 'works') ? { display: 'none' } : wordStyle(sw.key)}
            >
              {sw.key === 'works' ? worksText(1) : sw.w}
            </div>
          ))}
        </div>
      </div>
      {/*
       * บท Code — ชั้นหน้าเครื่องแก้ว (เหนือแคนวาสของฟอง z 52): หัวเรื่องใหญ่ระดับขอบฟ้า · บรรทัดรอง · แคปซูล stack
       * และผงสลายของหัวเรื่อง (ตอนชนคำแตกพุ่งออกมาหน้าจอ) — ขยับตามชั้นหลัก (ดูท้ายลูป)
       */}
      {(CODE_FRONT || ICON_OUT) && (
        <div ref={codeTop} className="pointer-events-none fixed inset-0 z-[53]" style={{ visibility: on ? 'visible' : 'hidden' }} aria-hidden>
          {SKILL_WORDS.map((sw, i) =>
            (CODE_FRONT && sw.key === 'code') || (ICON_OUT && sw.key === 'works') ? (
              <div
                key={sw.key}
                ref={(el) => {
                  bigWords.current[i] = el
                }}
                className={WORD_CLS}
                style={wordStyle(sw.key)}
              >
                {sw.key === 'works' ? worksText(0) : sw.w}
              </div>
            ) : null,
          )}
          {CODE_FRONT && <canvas ref={disCanvas} className="absolute inset-0 size-full" />}
          {CODE_FRONT && (
          <div
            ref={codeSub}
            className="absolute left-1/2 flex flex-col items-center text-center will-change-[transform,opacity,filter]"
            style={{ visibility: 'hidden', fontFamily: STORY_FONT, top: `calc(${CODE_HEAD_Y * 100}% + ${CODE_FONT} * 0.5 + 1.4vw)` }}
          >
            <p className="max-w-[30ch] text-[clamp(15px,1.3vw,22px)] leading-snug text-white/80">{CODE_SUB}</p>
            <div className="mt-[clamp(18px,2.2vw,36px)] flex items-center gap-[clamp(10px,1vw,16px)] rounded-full bg-white/10 px-[clamp(16px,1.6vw,26px)] py-[clamp(10px,0.9vw,14px)] ring-1 ring-white/20 backdrop-blur-md">
              {CODE_STACK.map((n) => (
                <span key={n} className="flex items-center gap-1.5 text-[clamp(12px,0.95vw,15px)] font-medium text-white/90">
                  <svg viewBox="0 0 24 24" className="size-[1.15em]" fill={brandFill(n)} aria-hidden>
                    <path d={BRAND_ICONS[n]?.path} />
                  </svg>
                  {n}
                </span>
              ))}
            </div>
          </div>
          )}
        </div>
      )}
      {/*
       * section My Works: ปุ่มไทล์งานทับตำแหน่งไทล์ 3D (ช่อง TILE_SLOTS) — hover ยกไทล์ · คลิกเปิดเต็มจอ
       * เปิดแล้ว: แผงรายละเอียด (ยังไม่มีเนื้อหางาน — บล็อกเทาว่างตามที่ตั้งไว้) + ปุ่มปิด · Esc / เลื่อนจอ = ปิด
       */}
      {/* ด่านหนังสติ๊กท้าย Selected Work → section ถัดไป (ตัวละครในเปล — SlingRider ในแคนวาสของบนจอ) */}
      {GRASS_STORY && <GrassStage frame={frame} />}
      {GRASS_STORY && <HoldHand frame={frame} />}
      {PLANET_STORY && <PlanetStage frame={frame} />}
      {MAP_STORY && <MapInfo />}
      {ROAD_STORY && <RoadInfo />}
      <SlingGate frame={frame} />
      {/* หน้า favicon เต็มจอเครื่อง — ปั้นครั้งเดียวนอกจอ ให้จอเครื่องเล่าเรื่อง Research/Design/Code (./FaceShot) */}
      <FaceShotMaker />
      <div ref={tilesBox} className="pointer-events-none fixed inset-0 z-[52]" style={{ visibility: 'hidden' }}>
        {openTile < 0 &&
          TILE_SLOTS.map((_, n) => (
            <button
              key={n}
              type="button"
              aria-label={`เปิดผลงานที่ ${n + 1}`}
              ref={(el) => {
                tileBtns.current[n] = el
              }}
              className="pointer-events-auto absolute top-0 left-0 cursor-pointer rounded-[14px] outline-none focus-visible:ring-4 focus-visible:ring-black/40"
              onPointerEnter={() => {
                worksUI.hover = n
              }}
              onPointerLeave={() => {
                if (worksUI.hover === n) worksUI.hover = -1
              }}
              onClick={() => {
                worksUI.hover = -1
                setOpenTile(n)
              }}
            >
              <span
                ref={(el) => {
                  tileLabels.current[n] = el
                }}
                className="pointer-events-none absolute top-0 left-0 origin-bottom-left text-[26px] leading-none font-medium tracking-[-0.02em] whitespace-nowrap text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.45)]"
                style={{ visibility: 'hidden', fontFamily: STORY_FONT }}
              >
                {DECK_WORKS[n % DECK_WORKS.length].name}
              </span>
              <span
                ref={(el) => {
                  tileArrows.current[n] = el
                }}
                className="pointer-events-none absolute top-0 left-0 grid size-7 origin-bottom-right place-items-center rounded-full bg-white/90 text-[#2f6bff] shadow-[0_4px_14px_rgba(20,60,160,0.25)]"
                style={{ visibility: 'hidden' }}
              >
                <svg width="11" height="11" viewBox="0 0 13 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M1 6h11M7.5 1.5 12 6l-4.5 4.5" />
                </svg>
              </span>
            </button>
          ))}
        {openTile >= 0 && (
          <div className="pointer-events-auto absolute top-[6vh] left-[4vw] h-[88vh] w-[92vw] animate-[ws-detail-in_0.35s_ease-out_0.3s_both] p-[min(5vw,56px)]">
            <button
              type="button"
              aria-label="ปิด"
              className="absolute top-5 right-5 grid size-12 cursor-pointer place-items-center rounded-full border-2 border-[#1c1820] bg-[#f7f2e3] text-[#1c1820]"
              onClick={() => setOpenTile(-1)}
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <div className="flex h-full flex-col gap-[3vh]">
              <div className="h-[6vh] w-[38%] rounded-full bg-white/35" />
              <div className="h-[2.4vh] w-[24%] rounded-full bg-white/25" />
              <div className="min-h-0 flex-1 rounded-[22px] bg-white/20" />
            </div>
          </div>
        )}
      </div>
      {/* ป้ายขั้นตอนใต้หัวเรื่อง — เหนือเครื่อง ใต้เคอร์เซอร์ */}
      <div
        ref={steps}
        className="pointer-events-none fixed z-[53] w-[min(86vw,420px)] -translate-x-1/2 text-center text-white"
        style={{ visibility: 'hidden' }}
        aria-hidden
      >
        <div className="flex flex-wrap justify-center gap-2">
          {STEPS.map((s, i) => (
            <span
              key={s.key}
              ref={(el) => {
                chips.current[i] = el
              }}
              className="rounded-full border border-white/40 px-3.5 py-1.5 font-mono text-[11px] tracking-[0.18em] text-white/70 uppercase transition-colors duration-300 data-[done=true]:text-white/90 data-[on=true]:border-white data-[on=true]:bg-white data-[on=true]:text-[#2052cd]"
            >
              {s.label}
            </span>
          ))}
        </div>
        {/* คำอธิบายซ้อนกันที่เดียว (absolute) — กล่องต้องสูงพอ ไม่งั้นถูกตัดด้วยกรอบเผยของกล่องนอก */}
        <div className="relative mt-5 min-h-[7rem]">
          {STEPS.map((s, i) =>
            s.body ? (
              <p
                key={s.key}
                ref={(el) => {
                  bodies.current[i] = el
                }}
                className="absolute inset-x-0 top-0 mx-auto max-w-[32ch] text-[clamp(15px,1.2vw,18px)] leading-[1.5] text-white/90 [text-shadow:0_1px_12px_rgba(20,60,160,0.45)]"
                style={{ visibility: 'hidden' }}
              >
                {s.body}
              </p>
            ) : null,
          )}
        </div>
      </div>
    </>
  )
}
