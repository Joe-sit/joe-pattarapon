import { useEffect, useRef, useState } from 'react'
import { startIntro } from '@/joespresso/intro'
import { INTRO_SPEED, holdIntro, introGate, introSkip, releaseIntro } from '@/newhero/intro'
import { panelScreen } from '@/newhero/panelScreen'
import { useNewHeroReady } from '@/newhero/ready'
import { setGateOpen, setIntroDone } from '@/stores/intro'
import { headlineReady } from '@/sections/hero/headlineReady'
import { useSceneProgress } from '@/stores/ready'
import { preloadFinalAssets } from './final2026Assets'
import { BlobReveal } from '@/components/BlobReveal'
import { warmProgress, warmSettled } from '@/lib/WarmShaders'
import type { BlobRevealHandle } from '@/components/BlobReveal'

/**
 * ด่านโหลดของ /2026-final — จุดโหลดสามจุด *มอร์ฟ* เป็นบานพอร์ทัลของจอแรก
 *
 * ไม่ใช่ผ้าคลุมที่จางหายแล้วเจอหน้าเว็บ: ของที่คนดูจ้องอยู่ (จุดโหลด) คือของชิ้นเดียวกับที่
 * กลายเป็นบานหน้าต่าง — สามจุดคลี่ออกไปเป็นสามบาน พื้นเปิดออก *ใต้* ช่องที่กำลังคลี่
 * ตาจึงไม่มีเฟรมไหนที่เห็น "ของหายไปแล้วมีของใหม่มา" (วิธีเดียวกับสปแลชของ /new-hero ที่
 * ตัวหนังสือ JOE แข็งตัวเป็นแผ่นแล้วไถลไปลงบนบาน — ดู newhero/NewHeroSplash)
 *
 * เป้าของการมอร์ฟมาจากฉาก ไม่ได้เดา: `panelScreen` คือที่อยู่ของบานจริงบนจอเป็นพิกเซล
 * อ่านสดทุกเฟรม เพราะกล้องของอินโทรกำลังถอยออก บานจึงเลื่อน/ย่อระหว่างที่ช่องไล่ตาม
 *
 * ### ผืนเดียว เจาะเป็นช่อง ไม่ใช่สามแผ่นที่ถือลายคนละสำเนา
 *
 * ลายสีของฉาก (ดู MESH ข้างล่าง) เป็น **ผืนเดียวเต็มจอ** แล้วตัดให้เห็นเฉพาะสามช่องด้วย
 * `clipPath` ของ SVG — ทุกเฟรมเขียนแค่ x/y/width/height/rx ของ `<rect>` สามใบ
 *
 * ของเดิมเป็นสาม `<div>` ที่แต่ละใบถือลายเต็มจอของตัวเอง แล้วเลื่อนลายสวนกับตำแหน่งตัวเอง
 * เพื่อให้ลายดูตรึงกับจอ — ได้ภาพที่ถูก แต่เท่ากับแรสเตอร์ผืนเบลอเต็มจอสามใบ *ใหม่ทุกเฟรม*
 * ตอนที่ช่องเปลี่ยนขนาด วัดได้: กลางท่ามอร์ฟเฟรมละ 32.5ms (≈30fps) p90 50ms และมีค้าง
 * 167ms สองครั้ง — นั่นคือ "ไม่เนียน" ที่เห็น ไม่ใช่เรื่องท่า
 *
 * ผลพลอยได้: ช่องที่ถูกกล้องดันออกนอกจอไม่ต้องมีท่าจางทิ้งของตัวเองอีก มันหลุดกรอบก็คือ
 * ไม่มีอะไรให้เห็น (ของเดิมเป็นแผ่นทึบ ต้องจางมันทิ้งเองไม่ให้ค้างเป็นก้อนสีที่ขอบ)
 *
 * ### ลายไม่เบลอด้วย filter
 *
 * `filter: blur()` บนผืนเต็มจอคือ pass เพิ่มทุกเฟรม ไล่สีของ radial-gradient นุ่มพออยู่แล้ว
 * (สต็อปจบที่ transparent) — เอา blur ออกหมด เหลือเท่าที่ชั้นละเอียดต้องใช้จริง
 *
 * รอสองอย่างก่อนออกตัว: ไฟล์ของหน้าครบและใช้ได้จริง (ดู ./final2026Assets) และฉากรายงาน
 * ว่าวาดได้จริง (useNewHeroReady) — เนื้อหาของหน้า mount อยู่ข้างหลังตั้งแต่เฟรมแรก
 * ชั้นนี้แค่ทับไว้ ถ้ากั้น mount ฉากจะไม่เริ่มโหลดจนด่านเปิด ซึ่งด่านรอฉากอยู่ = ค้างกันเอง
 */

/** วินาทีที่ยอมรอ ก่อนออกตัวทั้งที่ยังไม่ได้สัญญาณ — กันหน้าค้างถ้ามีอะไรพัง */
const GIVE_UP_AFTER = 12000
/**
 * เส้นสุดท้ายเติมสุดปลายแล้วคลี่ต่อทันที ไม่มีจังหวะพัก (Joe 2026-12-23 "continue จาก loading ตัวสุดท้าย")
 * ECHO_LEN = วินาทีจริงที่ชั้นสีหลังบานแผ่ออกแล้วละลายเป็นฟ้าจนเต็มจอ (ดู components/BlobReveal ขั้นที่ 1) — เดินพร้อมท่าคลี่ ไม่ใช่ก่อนหน้า
 */
const ECHO_LEN = 1.2
/**
 * ความคืบหน้ารวมของทุกด่านที่รอจริง (0–1) — ไม่ใช่แค่ไบต์ของไฟล์ฉาก ซึ่งครบตั้งแต่ต้นแล้วยังต้องรอคอมไพล์อีกนาน
 * น้ำหนัก: ดาวน์โหลดไฟล์ฉาก (ต่อเนื่อง) · ไฟล์ของหน้า · ฉากพร้อมวาด · อุ่น shader ทุกแคนวาส (ต่อเนื่อง) · หัวเรื่องปั้นครบ · บานฉายพิกัดได้
 * shown = ค่าที่จุดแสดง ไล่ตามค่าจริงนุ่ม ๆ ไม่เคยแซงหน้า ไม่ถอยหลัง
 */
const LOAD_W = { bytes: 0.45, assets: 0.1, scene: 0.15, warm: 0.15, headline: 0.1, panels: 0.05 }
const loadView = { shown: 0, fullAt: 0 }
/** ความยาวของการมอร์ฟทั้งท่อน (วินาที) */
const MORPH = 1.6
/**
 * แต่ละช่องออกตัวเมื่อไร (สัดส่วนของ MORPH, ซ้าย → ขวา) — พร้อมกันทั้งสามใบ ห้ามเหลื่อม
 * สามใบอยู่บนระนาบเดียวกัน ขอบบน/ล่างต้องเรียงบนเส้นระยะเส้นเดียวกันทุกเฟรม ขนาดจึงไล่ใหญ่ → เล็กจากซ้ายไปขวา
 * เคยให้ใบขวาไปก่อน (0.05, 0.065, 0): ระหว่างคลี่มันโตเกินเส้น สูงล้นอีกสองใบ (Joe 2026-12-24 "บานขวาสุดขนาดมันเพี้ยน")
 * เส้นสุดท้ายยังคลี่ต่อทันทีที่เติมเต็ม เพราะทุกใบเริ่มที่ 0
 */
const START = [0, 0, 0]
/**
 * ฉากจริงไหลออกจากปากบาน (ดู components/BlobReveal ขั้นที่ 2) — แต่ละบานเริ่มเมื่อเกือบลงล็อก ยาวเท่านี้ของ MORPH
 * ด่านถอดตัวเมื่อบานสุดท้ายไหลจนเต็มจอ — ไม่มีการจางทั้งแผ่นตอนท้ายอีก
 */
const SPILL = 0.5
/** จำนวนช่อง — แถบโหลดสามเส้น แล้วกลายเป็นบาน */
const DOTS = 3
const spillAt = (i: number) => START[i] + 0.74 * 0.85
/** เส้นคลี่ของบาน: ไซน์ — ขยับให้เห็นตั้งแต่เฟรมแรก ๆ (กำลังสามค้างราว 0.2 วิ อ่านเป็นจังหวะหยุดหลังเส้นเต็ม) */
const unfold = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(x))
/**
 * ขนาดเส้นและระยะห่าง (พิกเซล) — เส้นบางสามเส้น เติมจากซ้ายไปขวา (Joe 2026-12-19 "เปลี่ยนเป็นเส้นบาง ๆ 3 เส้น")
 * เดิมเป็นกล่องมุมมน 28×28 ห่าง 18 (DOT_R 0.26 — ล้อบาน portal, Joe 2026-12-13)
 */
const DOT_W = 36
const DOT_H = 3
const DOT_GAP = 10
/** รัศมีมุม (สัดส่วนของด้านสั้น) — 0.5 = ปลายเส้นมนเต็ม */
const DOT_R = 0.5
/**
 * เริ่มโหลด: กล่องเดียวกลางจอ แล้วไหลแยกเป็นสามกล่องแบบของเหลว (Joe 2026-12-13)
 * ms ของนาฬิกาท่า (dt ตัดเพดาน — ดู split) · pop = กล่องเดียวพองขึ้น · at/len = ช่วงแยก · goo filter ให้เนื้อยืดเป็นคอคอดก่อนขาด
 */
const SPLIT = { pop: 260, at: 320, len: 1000 }
/** ปิดท่าแยก (Joe 2026-12-19 "เอา 3 dot ไปเลยแต่แรก"): ขึ้นเป็นสามกล่องเต็มขนาดตั้งแต่เฟรมแรก ไม่มี goo · เปิดกลับ = true */
const SPLIT_ON = false
/** สปริงหน่วง 0 → 1 เกินนิดแล้วนิ่ง */
const springOut = (u: number) => (u >= 1 ? 1 : 1 - Math.exp(-5.5 * u) * Math.cos(8.5 * u))
/** ทางแยกของกล่องข้าง: ครึ่งแรกยืดออกช้า ๆ ยังติดเป็นเนื้อเดียว ครึ่งหลังขาดแล้วดีดเข้าที่ */
const splitOut = (u: number) => (u < 0.5 ? 0.72 * inOutA(u / 0.5) : 0.72 + 0.28 * springOut((u - 0.5) / 0.5))
function inOutA(x: number) {
  const u = x < 0 ? 0 : x > 1 ? 1 : x
  return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2
}
/**
 * สีเนื้อของช่อง — ฟ้าในหน้าต่าง portal ตลอดทาง (SKY_TOP #69c4ef / แถบล่าง #b4e2f7 ใน newhero/Landscape)
 * Joe 2026-12-19: เส้นโหลด "สีฟ้าเดียวกับ sky in portal" แล้ว "ไม่เนียนตรงที่มันเป็นสีขาว" — เดิมคลี่เป็นแก้วขาวมีขอบ
 * แล้วค่อยละลายเผยฟ้า = ฟ้า → ขาว → ฟ้า ตอนนี้เป็นฟ้าเดียวกับข้างในบานตั้งแต่เส้นจนละลาย ไม่มีสีอื่นคั่น
 *
 * Joe 2026-12-20 "เอาเส้น loading สีขาว และ bg off white เล็กน้อย": ตอนรอเส้นเป็นขาวล้วนบนพื้นออฟไวต์ (GATE_PAPER) แล้วค่อยกลายเป็นฟ้าตอนคลี่
 * Joe 2026-12-23 ขอเปลี่ยนสี: ขาวจมไปกับพื้นออฟไวต์ → น้ำเงินของ hero (#3c6bde) โทนเดียวกับฟ้าที่มันจะกลายเป็น
 * ตอนรอ (GLASS_DARK): น้ำเงินล้วน · ตอนคลี่ (GLASS_LIGHT): ไล่แนวตั้งแบบฟ้าในบาน (บน SKY_TOP → ล่าง #b4e2f7)
 * สต็อปตามลำดับ: เนื้อ 3 สต็อป (offset 0 / 0.55 / 1) แล้วขอบ 2 สต็อป · [r,g,b,opacity] — ขอบไม่ได้วาดแล้ว (strokeWidth 0)
 * ไม่ import จาก Landscape: ลาก three.js เข้าบันเดิลของด่านโหลด
 */
const GLASS_DARK = [[60, 107, 222, 1], [60, 107, 222, 1], [60, 107, 222, 1], [255, 255, 255, 0.55], [18, 44, 120, 0.45]]
const GLASS_LIGHT = [[105, 196, 239, 1], [105, 196, 239, 1], [180, 226, 247, 1], [255, 255, 255, 0.55], [18, 44, 120, 0.45]]
/**
 * พื้นของด่าน: ออฟไวต์อ่อน ๆ · ใช้ทุกที่ที่เคยเป็นขาวของพื้น (ผ้าคลุม · แผ่นบังมุมจอ · สีพื้นรอบรูฟ้าใน BlobReveal)
 * ขอบนอกการ์ดของหน้าเป็นขาว — ผ้าคลุมไล่จากสีนี้เป็นขาวตอนเริ่มคลี่ (PAPER_TO_PAGE) ไม่กระโดดตอนถอดผ้า
 */
const GATE_PAPER = '#f4f3ef'
const GATE_PAPER_RGB = '244,243,239'
/** รางเปล่าของเส้น — เข้มกว่าพื้นนิดเดียว อมฟ้าให้เข้ากับเส้นที่เติมตามความคืบหน้า */
const GATE_TRACK = '#dadfe9'
/** ms ที่ผ้าคลุมไล่จาก GATE_PAPER เป็นขาวของหน้า (เวลาจริง เริ่มพร้อมท่าคลี่) */
const PAPER_TO_PAGE = 450
/** สีเริ่มของสต็อปเนื้อแก้ว (ตอนรอ) — มาร์กอัปอ่านจาก GLASS_DARK ชุดเดียวกับท่าคลี่ ไม่ใช่เลขซ้ำอีกที่ */
const glassRgb = (k: number) => `rgb(${GLASS_DARK[k][0]},${GLASS_DARK[k][1]},${GLASS_DARK[k][2]})`
/** สี/ทิศไล่ของเนื้อเปลี่ยนเป็นแบบฟ้าในบาน: เริ่ม/ยาวกี่วินาทีจริงนับจากเริ่มคลี่ */
const GLASS_TURN_AT = 0.03
const GLASS_TURN = 0.35
/**
 * ฟ้าที่ *เห็นจริง* ในบานของฉากตอนเนินยังไม่ขึ้น (วัดจากภาพ 2026-12-24: บน / กลาง / ล่าง ของบานซ้าย กลาง ขวา) — อ่อนกว่าสีตั้งต้นของฟ้า เพราะผ่านกระจกหน้าบานกับเกรดสี
 * บานซ้ายต่างจากอีกสองใบ (ใหญ่กว่า เห็นฟ้าลงไปต่ำกว่า และมีแถบสะท้อนพาด) แต่ละบานจึงมีไล่สีของตัวเอง
 * บานไล่เป็นสีนี้ให้เสร็จก่อนแก้วเริ่มใส (~0.7 วิ) วงที่ใสออกจึงเป็นฟ้าทับฟ้า ไม่เห็นรอยเปลี่ยน แล้วเนินค่อยดันขึ้น (inLandAt ใน newhero/tuner)
 */
const GLASS_AIR = [
  [[154, 212, 238], [181, 224, 241], [205, 232, 242]],
  [[154, 212, 238], [159, 214, 239], [165, 216, 238]],
  [[155, 212, 238], [159, 214, 239], [164, 215, 238]],
]
const GLASS_AIR_AT = 0.34
const GLASS_AIR_LEN = 0.34
/**
 * พื้นของด่าน = **ขาว** แล้วค่อยกลายเป็นท้องฟ้าของ hero
 *
 * ฟ้าของฉากคิดต่อพิกเซลในเชดเดอร์ (ดู Backdrop ใน NewHeroScene) เอามาทำซ้ำใน CSS ตรง ๆ
 * ไม่ได้ — ค่าที่นี่จึง *วัดจากภาพจริง* ของเฟรมหลังส่งไม้ต่อ: มุมซ้ายบน 29,98,169 ·
 * กลางบน 62,116,186 · รอบดวงอาทิตย์ (uv 0.62, 0.72) 100,152,214 · ล่างขวา 151,207,240 ·
 * ล่างสุด 184,220,243 — ประกอบกลับเป็นไล่สีทะแยงบวกแสงดวงอาทิตย์หนึ่งก้อน
 *
 * ขอบนอกการ์ดของหน้าเป็นสีขาวอยู่แล้ว (วัดได้ 255,255,255) พื้นขาวของด่านจึงตรงกับมันพอดี
 * ฟ้าถูกตัดด้วยกรอบมุมมนชุดเดียวกับ .v3-scene-frame ตอนยังไม่กาง
 */
const SKY = [
  'radial-gradient(54% 46% at 57% 20%, rgba(255,212,188,0.115) 0%, rgba(255,212,188,0.082) 46%, rgba(255,212,188,0) 100%)',
  'linear-gradient(176deg, #1d62a9 0%, #3c7ec4 38%, #7fb6e4 72%, #bcdff5 100%)',
].join(',')

/**
 * ลายรบกวนจิ๋วทับฟ้า — กัน **แถบสี** ของไล่สี CSS
 *
 * ไล่สีของเบราว์เซอร์ปัดเป็นสีละ 8 บิตโดยไม่มี dither: วัดจากคอลัมน์ฟ้าสูง 410px ได้ 33 สี
 * ขณะที่ฟ้าของฉาก (เชดเดอร์ มี dither อยู่ในตัว) ได้ 108 สี — ต่างกันสามเท่า เห็นเป็นแถบ
 * กว้างสิบกว่าพิกเซลพาดทั้งจอ ซึ่งเป็นเหตุที่ฟ้าตอนโหลด "ไม่เนียน" เทียบกับฟ้าหลังส่งไม้ต่อ
 *
 * ใช้ feTurbulence ของ SVG เป็นภาพพื้น ไม่ใช่บริบท WebGL ใบที่สอง: เบราว์เซอร์แรสเตอร์
 * ครั้งเดียวแล้วปูซ้ำ ต้นทุนต่อเฟรมเป็นศูนย์ และไม่ต้องแย่งโควตาบริบท GL กับฉาก
 */
const SKY_GRAIN =
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)'/%3E%3C/svg%3E")`

type Rect = { x: number; y: number; w: number; h: number }
type Pt = { x: number; y: number }

/**
 * เส้นรอบรูปของสี่เหลี่ยม *ด้านไม่ขนาน* มุมมน — ช่องของด่านนี้ใช้ทรงนี้ทั้งตอนเป็นจุดและตอนเป็นบาน
 *
 * ใช้ `<rect>` ไม่ได้: บานในฉากวางเฉียงในเพอร์สเปกทีฟ รูปบนจอจึงเป็นควอดที่สี่มุมไม่ตั้งฉาก
 * เฟรมสุดท้ายของการมอร์ฟต้องทับบานสนิท ไม่ใช่สี่เหลี่ยมตรงวางบนบานที่เอียง
 *
 * มุมเป็นส่วนโค้งวงกลมจริง (A) ไม่ใช่เส้นโค้งกำลังสอง — จุดตั้งต้นคือ *วงกลม* (สี่เหลี่ยมจัตุรัส
 * ที่รัศมีเท่าครึ่งด้าน) ถ้าใช้ Q วงจะออกมาเป็นสี่เหลี่ยมป้าน ๆ ไม่กลม
 */
function roundPath(p: Pt[], radius: number) {
  const n = p.length
  let d = ''
  for (let i = 0; i < n; i += 1) {
    const cur = p[i]
    const prev = p[(i - 1 + n) % n]
    const next = p[(i + 1) % n]
    const d1 = Math.hypot(prev.x - cur.x, prev.y - cur.y) || 1
    const d2 = Math.hypot(next.x - cur.x, next.y - cur.y) || 1
    const r = Math.min(radius, d1 / 2, d2 / 2)
    const a = { x: cur.x + ((prev.x - cur.x) / d1) * r, y: cur.y + ((prev.y - cur.y) / d1) * r }
    const b = { x: cur.x + ((next.x - cur.x) / d2) * r, y: cur.y + ((next.y - cur.y) / d2) * r }
    d += `${i === 0 ? 'M' : 'L'}${a.x.toFixed(1)},${a.y.toFixed(1)}`
    d += `A${r.toFixed(1)},${r.toFixed(1)} 0 0 1 ${b.x.toFixed(1)},${b.y.toFixed(1)}`
  }
  return `${d}Z`
}

/** สี่มุมของจุด (จัตุรัส) เรียงลำดับเดียวกับสี่มุมของบาน: ซ้ายบน → ขวาบน → ขวาล่าง → ซ้ายล่าง */
function dotCorners(r: Rect): Pt[] {
  return [
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
    { x: r.x, y: r.y + r.h },
  ]
}

/**
 * ทรงอุ่นเนื้อแก้ว (ดู RIM_WARM ใน JSX) — เส้นขนาดจริงของด่าน + ทรงนูนใหญ่แบบตอนคลี่เป็นบาน
 * ขนาดสำคัญ: ทรงเล็กกับทรงใหญ่ GPU วาดคนละวิธี (คนละ pipeline) — ทรงใหญ่ไล่สีเกิดครั้งแรกตอนคลี่
 */
const RIM_WARM_LINE = roundPath(dotCorners({ x: 8, y: 8, w: DOT_W, h: DOT_H }), DOT_H * DOT_R)
const RIM_WARM_BIG = (() => {
  let d = ''
  for (let k = 0; k < 48; k += 1) {
    const a = (k / 48) * Math.PI * 2
    d += `${k ? 'L' : 'M'}${(90 + 80 * Math.cos(a)).toFixed(1)},${(70 + 50 * Math.sin(a)).toFixed(1)}`
  }
  return `${d}Z`
})()

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
/** ไล่เข้า-ออกชุดเดียวกับที่ของในฉากใช้ — จังหวะการเคลื่อนเป็นภาษาเดียวกัน */
const inOut = (x: number) => {
  const u = clamp01(x)
  return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2
}

/** ที่ยืนของเส้นที่ i ตอนยังโหลด — แถวเดียวกลางจอ · sw/sh = สเกลกว้าง/สูงรอบกลางช่อง */
function dotRect(i: number, sw = 1, sh = 1): Rect {
  const span = DOTS * DOT_W + (DOTS - 1) * DOT_GAP
  const w = DOT_W * sw
  const h = DOT_H * sh
  return {
    x: window.innerWidth / 2 - span / 2 + i * (DOT_W + DOT_GAP) + (DOT_W - w) / 2,
    y: window.innerHeight / 2 - h / 2,
    w,
    h,
  }
}

/**
 * บานที่จะเป็นเป้า — **เอาใบขวาสุดเท่าจำนวนจุด** แล้วเรียงซ้ายไปขวา
 *
 * เคยคัดจาก "เห็นบนจอกี่เปอร์เซ็นต์" ซึ่งใช้ไม่ได้: ตอนเริ่มมอร์ฟกล้องยัง dolly อยู่ใกล้ ใบ
 * ซ้าย ๆ จึงใหญ่มหึมาและล้นจอ ค่าที่วัดได้จะเปลี่ยนไปทุกรอบที่โหลด — บางรอบผ่านเกณฑ์สามใบ
 * บางรอบสองใบ แล้วจุดที่สามก็ไม่มีบานให้ลง (ยุบหายไปเฉย ๆ แล้วบานจริงโผล่มาตอนส่งไม้ต่อ)
 *
 * แถบหน้าต่างเรียงจากซ้าย (ไกล/ใหญ่) ไปขวา (ใกล้/เล็ก) ใบขวาสุดคือใบที่อยู่ในจอตอนกล้อง
 * เข้าที่แล้ว — เกณฑ์นี้ให้ผลเดิมทุกรอบ ไม่ขึ้นกับว่ากล้องอยู่ตรงไหนตอนมอร์ฟเริ่ม
 */
function pickPanels() {
  const all = panelScreen.ready ? panelScreen.rects : []
  return all
    .map((r, i) => ({ i, x: r.x }))
    .sort((a, b) => b.x - a.x)
    .slice(0, DOTS)
    .sort((a, b) => a.x - b.x)
    .map((q) => q.i)
}

export function Final2026Gate() {
  const progress = useSceneProgress()
  const sceneReady = useNewHeroReady()
  const [assetsReady, setAssetsReady] = useState(false)
  const [morphing, setMorphing] = useState(false)
  /** โหลดเสร็จจริงแล้ว — เส้นที่เหลือเติมจนสุด แล้วคลี่ต่อจากเส้นสุดท้าย */
  const [ready, setReady] = useState(false)
  const [gone, setGone] = useState(false)
  const veil = useRef<HTMLDivElement>(null)
  /** ชั้นท้องฟ้าที่ค่อย ๆ ขึ้นมาทับพื้นขาว */
  const sky = useRef<HTMLDivElement>(null)
  const blob = useRef<BlobRevealHandle>(null)
  /** เม็ดแก้ว — ทรงเดียวกับรูบนม่าน วาดทับรูให้เห็นเป็นแก้วใสตอนรอ แล้วละลายเผยฉากจริงตอนคลี่ */
  const glass = useRef<(SVGPathElement | null)[]>([])
  const glassSvg = useRef<SVGSVGElement>(null)
  /** สต็อปสีของเนื้อ บานละสามสต็อป [บาน × 3 + ลำดับใน GLASS_DARK] — ไล่จากฟ้าของเส้นเป็นฟ้าในบานตอนเริ่มคลี่ · glassGrad = ทิศไล่ของแต่ละบาน */
  const stops = useRef<(SVGStopElement | null)[]>([])
  const glassGrad = useRef<(SVGLinearGradientElement | null)[]>([])
  /** รูใสของแก้วแต่ละเม็ด (วงกลมขอบนุ่มในหน้ากาก) — แก้วละลายจากกลางบานออกไปหาขอบ ไม่จางทั้งแผ่น */
  const iris = useRef<(SVGCircleElement | null)[]>([])
  /** รางของจุด (เทาอ่อน) + กรอบตัดเนื้อแก้วจากล่างขึ้นตามความคืบหน้า — จุดเติมเต็มตามไบต์ที่โหลดได้จริง */
  const track = useRef<(SVGPathElement | null)[]>([])
  const fillClip = useRef<(SVGRectElement | null)[]>([])
  /** กลุ่มกล่อง (ราง + แก้ว) — goo filter ตลอดท่ารอ ถอดตอนเริ่มคลี่ (ดู SPLIT) */
  const goo = useRef<SVGGElement>(null)
  /**
   * นาฬิกาของท่าแยก — ช่วงแรกของหน้า main thread โหลดหนัก (เฟรมเว้นทีละหลายร้อย ms) นับ life ด้วย dt ที่ตัดเพดาน
   * เฟรมช้าก็เดินทีละขั้น ไม่กระโดดข้ามท่า · at = life ตอนเริ่มแยก (-1 ยังไม่เริ่ม)
   */
  const split = useRef({ born: 0, last: 0, life: 0, at: -1 })
  /**
   * อุ่นหน้ากากละลาย (melt) ตั้งแต่ตอนรอ — นับเฟรมที่ใส่ไว้แล้ว · -1 = อุ่นเสร็จ
   *
   * ครั้งแรกที่เบราว์เซอร์วาดหน้ากาก SVG + วงไล่สีรัศมีของ melt มันคอมไพล์ pipeline ของตัววาด
   * (Skia/Dawn ใน GPU process) ค้างทั้งจอ ~150ms — เดิมตกตรงตอนตัวละครเริ่มไถลออกจากบานพอดี
   * (Joe 2026-12-19 "กระตุกตอน slide ออกมา") จึงวาดหน้ากากชุดเดียวกันไว้ไม่กี่เฟรมระหว่างโหลด
   * ซึ่งเฟรมสะดุดอยู่แล้วและไม่มีอะไรเคลื่อนให้เห็น
   */
  const meltWarm = useRef(0)
  /**
   * ที่ยืนของช่องในเฟรมล่าสุดของท่ารอ — จุดตั้งต้นของการมอร์ฟ
   *
   * ไม่ใช่ `dotRect(i)` เฉย ๆ: ตอนรอ จุดเต้นอยู่ (ขนาดแกว่งถึง 1.3 เท่า) ถ้ามอร์ฟเริ่มจาก
   * ขนาดฐาน เฟรมแรกของท่าจะกระตุกกลับมาที่ขนาดฐานก่อนแล้วค่อยออกตัว
   */
  const at = useRef<Pt[][]>(
    Array.from({ length: DOTS }, (_, i) => dotCorners(typeof window === 'undefined' ? { x: 0, y: 0, w: DOT_W, h: DOT_H } : dotRect(i))),
  )

  /* กดอินโทรไว้ตั้งแต่เฟรมแรก — ต้องเกิดก่อนที่ฉากจะได้เฟรมแรกของตัวเอง */
  useEffect(() => {
    holdIntro()
    return () => releaseIntro()
  }, [])

  /**
   * ขอให้ฉากเริ่มฉายพิกัดบานตั้งแต่ยังโหลด — ถึงจังหวะมอร์ฟจะได้มีเป้าพร้อมอยู่แล้ว
   * และบานต้องข้ามท่าโผล่ของตัวเอง เพราะช่องของด่านนี้เป็นคนพามันขึ้น
   */
  useEffect(() => {
    panelScreen.want = true
    introSkip.windows = true
    introSkip.camera = true
    return () => {
      panelScreen.want = false
    }
  }, [])

  useEffect(() => {
    let alive = true
    void preloadFinalAssets().then(() => {
      if (alive) setAssetsReady(true)
    })
    return () => {
      alive = false
    }
  }, [])

  /**
   * ออกตัวเมื่อ *ทุกอย่าง* พร้อมจริง ไม่ใช่แค่ไบต์ครบ
   *
   * สี่ด่าน: ไฟล์ของหน้าครบ+ถอดรหัสแล้ว+ฟอนต์พร้อม (assetsReady) · ฉาก 3D วาดได้จริง
   * (sceneReady — แตก GLB และคอมไพล์ shader จบ) · หัวเรื่อง 3D ปั้น TextGeometry ครบทุก
   * บรรทัด (headlineReady) · และฉากฉายพิกัดบานออกมาแล้ว (panelScreen.ready — ไม่มีค่านี้
   * มอร์ฟก็ไม่มีเป้า ต้องตกไปทางถอยที่เป็นการจางออกเฉย ๆ)
   *
   * ด่านที่ห้า: ทุกแคนวาสอุ่น shader/เท็กซ์เจอร์ครบแล้ว (warmSettled — ดู lib/WarmShaders) ไม่งั้นของที่ซ่อนไว้
   * ถึงคิวโผล่กลางอินโทรแล้วค่อยคอมไพล์ = เฟรมกระตุกที่เห็น
   *
   * สามตัวแรกเป็น state/ธง ตัวหลังเป็นสโตร์ที่เขียนจากลูปวาดของฉาก — เช็คด้วย rAF ไม่ใช่
   * setInterval เพื่อให้เห็นค่าในเฟรมเดียวกับที่ฉากเขียน
   */
  useEffect(() => {
    if (!assetsReady || !sceneReady || morphing || ready) return undefined
    let raf = 0
    const look = () => {
      if (panelScreen.ready && headlineReady.armed && headlineReady.pending === 0 && warmSettled()) {
        setReady(true)
        return
      }
      raf = requestAnimationFrame(look)
    }
    raf = requestAnimationFrame(look)
    return () => cancelAnimationFrame(raf)
  }, [assetsReady, sceneReady, morphing, ready])



  /* ทางถอย: รอนานเกินไปก็เปิด ดีกว่าค้างอยู่อย่างนั้น */
  useEffect(() => {
    const id = setTimeout(() => setMorphing(true), GIVE_UP_AFTER)
    return () => clearTimeout(id)
  }, [])

  /** เขียนช่องที่ i เป็นเส้นรอบรูปจุดต่อจุด (ช่วงมอร์ฟ) — `corners` เก็บไว้ให้เชดเดอร์คิดกรอบ */
  /**
   * ม่านเจาะรู — ช่องทั้งสามเป็น "รู" บนม่านขาว (clip-path evenodd) คนดูมองทะลุไปเห็นฉาก 3D จริง
   *
   * เดิมในช่องเป็นลายจำลอง (ผืนไล่สีพิกเซล) แล้วสลับเป็นบานจริงตอนม่านจาง = ของในช่องเปลี่ยน
   * ทันทีตรงจุดส่งไม้ต่อ ต่อให้รูปทรงลงล็อกก็ยังเห็นรอย เจาะรูแทน ของในช่องคือบานจริงตั้งแต่
   * เฟรมแรกของการคลี่ ไม่มีอะไรถูกสลับเลย
   */
  const holeD = useRef<string[]>(Array.from({ length: DOTS }, () => ''))
  const cutVeil = (i: number, d: string) => {
    holeD.current[i] = d
    const el = veil.current
    if (!el) return
    const w = window.innerWidth
    const h = window.innerHeight
    el.style.clipPath = `path(evenodd, "M0 0H${w}V${h}H0Z ${holeD.current.join(' ')}")`
  }

  const putOutline = (i: number, line: Pt[], corners: Pt[]) => {
    const el = glass.current[i]
    if (!el) return
    at.current[i] = corners
    let d = ''
    for (let k = 0; k < line.length; k += 1) d += `${k ? 'L' : 'M'}${line[k].x.toFixed(1)},${line[k].y.toFixed(1)}`
    el.setAttribute('d', `${d}Z`)
    cutVeil(i, `${d}Z`)
  }

  /** เขียนช่องที่ i (รูบนม่าน + เม็ดแก้ว) */
  const put = (i: number, pts: Pt[], radius: number) => {
    const el = glass.current[i]
    if (!el) return
    at.current[i] = pts
    const d = roundPath(pts, Math.max(0, radius))
    el.setAttribute('d', d)
    cutVeil(i, d)
  }

  /** ท่ามอร์ฟ — เขียนลง DOM ตรง ๆ ทุกเฟรม ไม่ผ่าน state */
  useEffect(() => {
    if (!morphing) return undefined
    /* คลี่เป็นบาน = เลิกเป็นแถบความคืบหน้า: ถอดกรอบตัดเนื้อแก้ว ซ่อนราง */
    glass.current.forEach((el) => el?.removeAttribute('clip-path'))
    goo.current?.removeAttribute('filter')
    track.current.forEach((el) => el && (el.style.opacity = '0'))
    /**
     * ปล่อยอินโทรของฉากตอนเริ่มมอร์ฟ แล้วให้ช่อง *ไล่ตาม* บานที่กำลังเลื่อน
     *
     * เคยลองกั้นอินโทรไว้จนจบมอร์ฟเพื่อให้เป้านิ่ง — ใช้ไม่ได้: ท่าที่ฉากค้างอยู่ตอนถูกกั้น
     * ไม่ใช่ท่าตั้งต้นของอินโทร (วัดได้ บานใบกลางกว้าง 731px ตอนถูกกั้น แล้วกระโดดไป 200px
     * ทันทีที่ปล่อย เพราะกล้องเริ่มเดินจากท่าของตัวเอง) = รอยกระโดดตรงจุดส่งไม้ต่อพอดี
     *
     * ปล่อยก่อนแล้วไล่ตามจึงเป็นทางเดียวที่ไม่มีรอยกระโดด — เป้าอ่านสดทุกเฟรมและหน่วงตาม
     * (ดูข้างล่าง) ส่วนสิ่งที่ทำให้ "เห็นการ fade จาก loading เป็น portal" ไม่ใช่เรื่องนี้
     * มันคือพื้นที่จางระหว่างทาง + ผืนลายที่จางสลับกับบานจริง ซึ่งถอดออกแล้วทั้งคู่
     */
    /* ผ้าคลุมจางหมดตอนจบท่า — ริบบิ้นนอกหน้าต่างรอถึงตอนนั้นค่อยงอกออกจากปากบาน (ดู ribbonStart) */
    const picked = pickPanels()
    /*
     * ท่าคลี่เดินด้วยความเร็วเดียวกับอินโทร (INTRO_SPEED — ดู step) clearAt จึงเป็น MORPH ตรง ๆ ในนาฬิกาอินโทร
     * ถ้าท่าคลี่นับเวลาจริงอยู่ฝั่งเดียว ริบบิ้นจะเริ่มช้ากว่าตัวละคร ตัวละครค้างที่ต้นเส้นแล้วถูกลากตาม (Joe 2026-12-19)
     * ทางไม่มีบาน = จางด้วย CSS 420ms เวลาจริง → แปลงเป็นนาฬิกาอินโทร
     */
    introGate.clearAt = picked.length ? MORPH : 0.42 * INTRO_SPEED
    /* ผ้าคลุมไล่จากออฟไวต์เป็นขาวของหน้า — เห็นแค่ที่ขอบนอกการ์ด (ในการ์ดมีแคนวาสฟ้าทับ) ถอดผ้าตอนบานแรกไหลแล้วจึงไม่มีรอยสี */
    if (veil.current) {
      veil.current.style.transition = `background-color ${PAPER_TO_PAGE}ms ease`
      veil.current.style.backgroundColor = '#ffffff'
    }
    releaseIntro()
    startIntro()
    setIntroDone()

    /* ไม่มีบานให้เล็ง (ปิดฉาก/โหลดพลาด) = จางออกเฉย ๆ ต้องมีทางถอย ไม่ใช่ค้างรอเป้า */
    if (!picked.length) {
      const el = veil.current
      if (el) {
        el.style.transition = 'opacity 420ms ease'
        el.style.opacity = '0'
      }
      const id = setTimeout(() => setGone(true), 460)
      return () => clearTimeout(id)
    }

    /* ออกตัวจากสี่มุมที่จุดอยู่จริงในเฟรมสุดท้ายของท่ารอ ไม่ใช่ขนาดฐาน */
    const src = at.current.map((pts) => pts.map((q) => ({ ...q })))
    /** สี่มุมที่ *เขียนลงจอจริง* ในเฟรมล่าสุด — เป้าของเชดเดอร์และตัวส่องค่าตอนพัฒนา */
    const lastOut = at.current.map((pts) => pts.map((q) => ({ ...q })))
    /** ตัวส่องทางเดินตอนพัฒนา — ว่างเปล่าในโปรดักชัน */
    const trace: number[][] = []
    /** ขั้นที่ 2 ของม่าน: [กลาง x, กลาง y, รัศมีปากบาน, ความคืบหน้า] ต่อบาน (ดู BlobReveal) */
    const wins = new Float32Array(DOTS * 4)
    /** บานที่กำลังคลี่ ส่งให้ชั้นสีข้างหลัง: สี่มุม, รัศมีมุม, ระยะตามหลัง (ดู BlobReveal) */
    const panels = new Float32Array(DOTS * 10)
    const setPanel = (i: number, pts: Pt[], radius: number, tt: number) => {
      pts.forEach((q, m) => panels.set([q.x, q.y], i * 10 + m * 2))
      /* ชั้นสีเริ่มปูดจากเส้นสุดท้ายก่อน แล้วค่อยไล่ทันกันทุกเส้น */
      panels.set([radius, (DOTS - 1 - i) * 24 * (1 - inOut(tt / 0.3))], i * 10 + 8)
    }
    src.forEach((pts, i) => setPanel(i, pts, DOT_H / 2, 0))
    const end = Math.max(...START) + 0.74 * 0.85 + SPILL
    let raf = 0
    /** พื้นขาวของผ้าคลุมถอดไปแล้ว */
    let bare = false
    const t0 = performance.now()
    /** แก้วละลายจากกลางบาน: รัศมีรูใสโตจนพ้นมุมไกลสุด เริ่มตอนรูเกือบตรงบาน (ขอบเหลื่อมยังไม่ทันโผล่) */
    const melt = (i: number, pts: Pt[], u: number) => {
      const c = iris.current[i]
      if (!c) return
      let cx = 0
      let cy = 0
      for (const q of pts) {
        cx += q.x / pts.length
        cy += q.y / pts.length
      }
      let reach = 0
      for (const q of pts) reach = Math.max(reach, Math.hypot(q.x - cx, q.y - cy))
      const r = inOut((u - 0.8) / 0.2) * reach * 1.45
      /*
       * หน้ากากผูกกับเม็ดเฉพาะตอนละลายจริง และกรอบหน้ากากแคบแค่รอบบาน — หน้ากากเต็มจอสามใบ
       * แรสเตอร์ใหม่ทุกเฟรมตลอดท่ารอ+คลี่ วัดได้ 30fps คงที่ (ถอดหน้ากาก = 60fps)
       */
      const g = glass.current[i]
      if (r <= 0) {
        g?.removeAttribute('mask')
        return
      }
      const m = c.parentElement
      if (m) {
        let x0 = Infinity
        let y0 = Infinity
        let x1 = -Infinity
        let y1 = -Infinity
        for (const q of pts) {
          x0 = Math.min(x0, q.x)
          y0 = Math.min(y0, q.y)
          x1 = Math.max(x1, q.x)
          y1 = Math.max(y1, q.y)
        }
        m.setAttribute('x', (x0 - 4).toFixed(0))
        m.setAttribute('y', (y0 - 4).toFixed(0))
        m.setAttribute('width', (x1 - x0 + 8).toFixed(0))
        m.setAttribute('height', (y1 - y0 + 8).toFixed(0))
      }
      if (g && !g.hasAttribute('mask')) g.setAttribute('mask', `url(#v3-gate-melt-${i})`)
      c.setAttribute('cx', cx.toFixed(1))
      c.setAttribute('cy', cy.toFixed(1))
      c.setAttribute('r', r.toFixed(1))
    }
    const step = () => {
      const nowMs = performance.now()
      /* นับด้วยความเร็วอินโทร — ตารางของท่าคลี่ (MORPH, START, SPILL) ตรงกับฉากเหมือนก่อนเร่ง */
      const since = (nowMs - t0) / 1000
      const now = since * INTRO_SPEED
      const tt = now / MORPH
      const all = clamp01(tt)
      /* เส้นค่อย ๆ เปลี่ยนเป็นสีฟ้าในบานระหว่างพองออก */
      const turn = inOut((since - GLASS_TURN_AT) / GLASS_TURN)
      /* แล้วอ่อนลงเป็นฟ้าที่เห็นจริงในบานของฉาก (GLASS_AIR) ก่อนแก้วใส */
      const air = inOut((since - GLASS_AIR_AT) / GLASS_AIR_LEN)
      if (since < GLASS_AIR_AT + GLASS_AIR_LEN + 0.1) {
        stops.current.forEach((el, n) => {
          if (!el) return
          const k = n % 3
          const [a, b, real] = [GLASS_DARK[k], GLASS_LIGHT[k], GLASS_AIR[(n / 3) | 0][k]]
          const c = a.map((v, m) => {
            const lit = v + (b[m] - v) * turn
            return m < 3 ? lit + (real[m] - lit) * air : lit
          })
          el.setAttribute('stop-color', `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`)
          el.setAttribute('stop-opacity', c[3].toFixed(3))
        })
        /* ทิศไล่สี ทะแยง → แนวตั้ง (x2 1 → 0) — บานกว้างใหญ่ ไล่แบบฟ้าจริงคือบนเข้มล่างอ่อน */
        glassGrad.current.forEach((el) => el?.setAttribute('x2', (1 - turn).toFixed(3)))
      }

      /**
       * พื้นขาวกลายเป็นท้องฟ้า *ให้จบก่อนกลางท่า* แล้วจึงเปิดออกตอนท้ายสั้น ๆ
       *
       * พื้นยังทึบตลอดทาง แต่เปลี่ยนสีเป็นฟ้าของฉากระหว่างนั้น สิ่งที่เปลี่ยนตอนจางจึงเหลือแค่
       * ของในฉาก (พื้นหญ้า ถนน ตัวละคร) ไม่ใช่ทั้งพื้นหลังทั้งแผ่น
       *
       * หน้าต่างของการเปลี่ยนสีต้องจบ *ก่อน* ที่ผ้าคลุมจะเริ่มจาง ไม่ใช่ชนกัน: เคยตั้งไว้
       * 0.12–0.82 ขณะที่ผ้าคลุมเริ่มจางที่ 0.84 — ฟ้าเต็มที่อยู่ได้ 30ms แล้วละลายทันที
       * คนดูจึงไม่ได้เห็น "ขาวกลายเป็นฟ้า" เลย เห็นแค่ขาวแล้วเป็นฉาก ตอนนี้จบที่ 0.55
       * เหลือเวลาให้ฟ้าเต็มจออยู่จริงราวครึ่งวินาทีก่อนบานจะมาถึง
       */

      for (let i = 0; i < DOTS; i += 1) {
        const a = src[i]
        const idx = picked[i]
        const u = unfold((tt - START[i]) / 0.74)
        /**
         * แก้วของเม็ดนี้ค้างไว้จนรูเกือบลงล็อกกับบาน แล้วค่อยใส — ระหว่างทางรูยังไม่ตรงบาน
         * ถ้าใสเร็ว จะเห็นฟ้า/จุดเมฆรอบบานแทรกเข้ามาในรู พอใสตอนท้าย สิ่งที่เผยคือบานจริงพอดี
         */
        if (idx === undefined) {
          /* จุดที่ไม่มีบานรองรับ (บานบนจอน้อยกว่าจำนวนจุด) — ยุบหายเข้าหาใจกลางตัวเอง */
          const k = 1 - clamp01(now / (MORPH * 0.28))
          const cx = (a[0].x + a[2].x) / 2
          const cy = (a[0].y + a[2].y) / 2
          put(
            i,
            a.map((q) => ({ x: cx + (q.x - cx) * k, y: cy + (q.y - cy) * k })),
            Math.min(Math.hypot(a[1].x - a[0].x, a[1].y - a[0].y), Math.hypot(a[3].x - a[0].x, a[3].y - a[0].y)) * k * DOT_R,
          )
          continue
        }
        /**
         * เป้าเป็นค่า *สด* ของเฟรมนี้ ไม่ใช่ค่าที่จับไว้ตอนเริ่ม — บานกำลังเลื่อนตามกล้องที่
         * ถอยออก เล็งค่าเก่าแล้วช่องจะไปจอดที่ที่บานเคยอยู่ เฟรมสุดท้ายก็ไม่ทับกัน
         */
        /**
         * เป้าคือ **สี่มุมจริงของบาน** ไม่ใช่กรอบสี่เหลี่ยมที่ครอบมัน
         *
         * บานวางเฉียงในเพอร์สเปกทีฟ รูปบนจอเป็นสี่เหลี่ยมด้านไม่ขนาน ของเดิมมอร์ฟไปเป็น
         * กรอบครอบ (สี่เหลี่ยมมุมฉาก) เฟรมสุดท้ายจึงเป็นสี่เหลี่ยมตรงวางทับบานที่เอียง —
         * ขอบเหลื่อมกันทุกด้าน นั่นคือรอยต่อ 2D→3D ที่เห็น
         */
        /**
         * เป้าคือค่า *สดของเฟรมนี้* วางทับตรง ๆ ไม่หน่วง ไม่เดาล่วงหน้า
         *
         * ได้เพราะฉากรายงานท่าของเฟรมนี้จริงแล้ว (ดู PanelProbe — มันอัปเดตเมทริกซ์เองก่อน
         * ฉาย) เฟรมที่ฉากไม่ได้วาดใหม่ บานบนจอก็ยังเป็นภาพเดิม ช่องที่ค้างตามจึงตรงกับที่
         * ตาเห็นพอดี
         *
         * เคยหน่วงด้วย `1 - exp(-k·dt)` แล้วผสมกลับเข้าหาค่าดิบด้วย u³ ตอนท้าย เพราะ
         * ค่าที่อ่านได้เป็นขั้นบันได — แต่ขั้นบันไดนั้นมาจากการรายงานที่คลาดหนึ่งเฟรม ไม่ใช่
         * จากการเคลื่อนของฉาก แก้ที่ต้นทางแล้วตัวหน่วงก็ไม่ต้องมี (มันยังเพิ่มพจน์
         * 3u²u̇·ค่าที่ตามหลัง เข้าไปในความเร็วอีกชั้น = กระตุกที่มันควรจะกลบ)
         */
        const q = panelScreen.quads[idx]
        const b = panelScreen.rects[idx]
        if (!q || !b) continue
        const out = a.map((p0, m) => ({
          x: p0.x + (q[m].x - p0.x) * u,
          y: p0.y + (q[m].y - p0.y) * u,
        }))
        /**
         * มอร์ฟ *เส้นรอบรูป* ทีละจุด: วงกลมของจุด → เส้นขอบจริงของบานที่ฉากฉายมา
         *
         * เดิมวาดมุมเป็นส่วนโค้งวงกลมรัศมีเดียวบนสี่มุม แต่มุมบานเป็นโค้งกำลังสอง และบานเอียง
         * จึงบีบแต่ละมุมไม่เท่ากัน — เฟรมส่งไม้ต่อความโค้งไม่ลงล็อก เห็นเป็นมุมกระตุกตอนสลับ
         * จุดที่ k ของวงกลมจับคู่กับจุดที่ k ของบาน (มุมเดียวกัน ตำแหน่งบนโค้งเดียวกัน)
         */
        const line = panelScreen.outlines[idx]
        if (line) {
          const seg = panelScreen.outlineSeg
          const cx = (a[0].x + a[2].x) / 2
          const cy = (a[0].y + a[2].y) / 2
          /* ครึ่งกว้าง/ครึ่งสูง — ตั้งต้นเป็นเส้นแบน ไม่ใช่จัตุรัส */
          const Rx = (a[1].x - a[0].x) / 2
          const Ry = (a[3].y - a[0].y) / 2
          /* ทรงตั้งต้นเป็นสี่เหลี่ยมมุมมน: จุดบนโค้งมุมที่ c (ซ้ายบน → ขวาบน → ขวาล่าง → ซ้ายล่าง) รอบจุดศูนย์กลางมุมของมัน */
          const rr = Math.min(Rx, Ry) * 2 * DOT_R
          const pts = line.map((p1, k) => {
            const th = Math.PI - (Math.floor(k / (seg + 1)) + (k % (seg + 1)) / seg) * (Math.PI / 2)
            const mid = Math.PI - (Math.floor(k / (seg + 1)) + 0.5) * (Math.PI / 2)
            const x0 = cx + Math.sign(Math.cos(mid)) * (Rx - rr) + rr * Math.cos(th)
            const y0 = cy - Math.sign(Math.sin(mid)) * (Ry - rr) - rr * Math.sin(th)
            return { x: x0 + (p1.x - x0) * u, y: y0 + (p1.y - y0) * u }
          })
          lastOut[i] = out
          setPanel(i, out, rr + ((panelScreen.radii[idx] ?? Math.min(b.w, b.h) * 0.17) - rr) * u, tt)
          putOutline(i, pts, out)
          melt(i, out, u)
          wins.set([b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) / 2, inOut((tt - spillAt(i)) / SPILL)], i * 4)
          continue
        }
        /* รัศมีปลายทางมาจากฉาก (พิกเซลจริง) ไม่ใช่ 0.17 ของด้านสั้นของกรอบบนจอ — ดู panelScreen */
        const r0 = Math.min(a[1].x - a[0].x, a[3].y - a[0].y) * DOT_R
        const wantR = r0 + ((panelScreen.radii[idx] ?? Math.min(b.w, b.h) * 0.17) - r0) * u
        lastOut[i] = out
        setPanel(i, out, wantR, tt)
        /* วงกลม → มุมมนของบาน (สัดส่วนของด้านสั้น เหมือน Panel ในฉาก) */
        put(i, out, wantR)
        melt(i, out, u)
        wins.set([b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) / 2, inOut((tt - spillAt(i)) / SPILL)], i * 4)
      }

      /*
       * ม่านเปิดด้วยหน้ากากทั้งหมด (ดู components/BlobReveal): ชั้นสีแผ่จากขอบบานที่กำลังคลี่ → ฟ้าเต็มจอ → ฉากจริงไหลออกจากปากบาน
       * รอบบานละลายเป็นฟ้าหมดก่อนใบแรกเริ่มไหล (≈ 0.84s) — รูที่เผยฉากจึงเปิดบนฟ้าเสมอ ไม่ใช่บนชั้นสี
       * พื้นของม่านถอดก่อนแก้วเริ่มใส — จากนั้นนอกกรอบการ์ดคือขาวของหน้าเอง (สีเดียวกัน)
       */
      const gl = blob.current?.set(clamp01(since / ECHO_LEN), wins, panels) ?? false
      if (gl) {
        /*
         * ถอดทันทีที่สีถึงขาวของหน้าแล้ว (แคนวาสฟ้ายังทึบทั้งแผ่น แก้วยังปิดรู — ไม่มีใครเห็นตอนถอด) และต้องปิด transition ก่อน:
         * เดิมถอดตอนบานแรกไหล แล้ว transition 450ms ข้างบนทำให้ขาวค่อย ๆ จางต่อถึง ~1.3 วิ — ลอดออกมาที่รอยตัดรอบรูเป็นเส้นขาวบาง ๆ
         * รอบบาน กับฝ้าขาวในวงที่ฉากไหลออกมา (Joe 2026-12-24 "เห็นเส้นขาว ๆ ที่บานขวาสุด")
         */
        if (!bare && veil.current && since * 1000 >= PAPER_TO_PAGE + 40) {
          bare = true
          veil.current.style.transition = 'none'
          veil.current.style.background = 'transparent'
        }
      } else {
        /* ไม่มี WebGL: ทางเดิม — ฟ้า CSS จางขึ้น แล้วม่านจางทิ้งตอนท้าย */
        if (sky.current) sky.current.style.opacity = inOut((all - 0.05) / 0.5).toFixed(3)
        if (veil.current) veil.current.style.opacity = `${1 - inOut((all - 0.84) / 0.16)}`
      }


      if (import.meta.env.DEV) {
        /* ทางเดินที่ *เขียนลงจอจริง* ของช่องขวาสุด — วัดความเรียบข้ามลูปอื่นไม่ได้ ต้องเก็บที่นี่ */
        trace.push([+nowMs.toFixed(2), +all.toFixed(4), +lastOut[2][0].x.toFixed(2), +lastOut[2][0].y.toFixed(2)])
        /* ส่องได้จากข้างนอกว่าช่อง (cur) ตามเป้า (want) ห่างกันกี่พิกเซลในแต่ละเฟรม */
        ;(window as unknown as { __gate?: unknown }).__gate = {
          trace,
          u: +all.toFixed(3),
          since,
          cur: lastOut.map((q) => q.map((c) => [Math.round(c.x), Math.round(c.y)])),
          want: picked.map((idx) => panelScreen.quads[idx]?.map((c) => [Math.round(c.x), Math.round(c.y)])),
        }
      }
      if (gl ? tt < end : all < 1) {
        raf = requestAnimationFrame(step)
        return
      }
      /**
       * ส่งไม้ต่อ: ถอดผ้าคลุมกับผืนลายในเฟรมเดียว แล้วอินโทรของฉากเริ่มเดินจากตรงนั้น
       *
       * บานจริงอยู่ตรงสี่มุมที่ช่องเพิ่งลงพอดี และสีก็ถูกไล่เข้าหากันไว้แล้ว เฟรมนี้จึงเป็น
       * "ของชิ้นเดิมกลายเป็นของจริง" ไม่ใช่ของใหม่จางขึ้นมาแทน
       *
       * ถอดทั้งผ้าคลุมและผืนลายพร้อมกันในเฟรมเดียว ไม่มีการจางใด ๆ
       */
      setGone(true)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [morphing])

  /** ท่ารอ: จุดเต้นเป็นระลอก และโตทีละจุดตามไบต์ที่โหลดมาได้ */
  useEffect(() => {
    if (morphing || gone) return undefined
    let raf = 0
    let flowing = false
    const tick = (now: number) => {
      const S = split.current
      if (!S.born) S.born = S.last = now
      S.life += Math.min(now - S.last, 34)
      S.last = now
      if (S.at < 0 && S.life > SPLIT.at) S.at = S.life
      const life = S.life
      const sp = !SPLIT_ON ? 1 : S.at < 0 ? 0 : splitOut(clamp01((life - S.at) / SPLIT.len))
      const splitting = SPLIT_ON && (S.at < 0 || life < S.at + SPLIT.len)
      /* ความคืบหน้ารวมจริงของเฟรมนี้ — จุดเติมทีละจุดตามค่านี้ (จุดแรกเต็มก่อนแล้วค่อยจุดถัดไป) */
      const W = LOAD_W
      const target = ready
        ? 1
        : W.bytes * clamp01(progress) +
          (assetsReady ? W.assets : 0) +
          (sceneReady ? W.scene : 0) +
          W.warm * warmProgress() +
          (headlineReady.armed && headlineReady.pending === 0 ? W.headline : 0) +
          (panelScreen.ready ? W.panels : 0)
      const want = Math.min(target, ready ? 1 : 0.985)
      /* ระหว่างกล่องยังหลอมกันยังไม่เติม (เนื้อเติมของกล่องที่ซ้อนกันเหลื่อมเป็นก้อนแปลก ๆ) · แยกเสร็จแล้วไล่ตามแบบจำกัดเพดานต่อเฟรม ไม่พุ่งพรวด */
      /* โหลดครบแล้ว (ready) = เติมที่เหลือด้วยอัตราคงที่ จบใน ~0.4 วิ — เดิมไล่แบบลู่เข้า (ช้าลงเรื่อย ๆ) ค้างอีก ~1.2 วิทั้งที่ของพร้อมแล้ว (2026-12-19) */
      if (want > loadView.shown && !splitting) loadView.shown += ready ? Math.min(want - loadView.shown, 0.04) : Math.min((want - loadView.shown) * 0.09, 0.012)
      if (ready && 1 - loadView.shown < 0.004) loadView.shown = 1
      if (loadView.shown >= 1 && !loadView.fullAt) loadView.fullAt = now
      /* เติมเต็มแล้วจริง → คลี่ต่อเลย (ไม่มีท่าเด้งรับ/พองดูด — Joe 2026-12-13 "ดูเด้ง ๆ แปลก") */
      if (ready && loadView.shown >= 1 && !flowing) {
        flowing = true
        setMorphing(true)
      }
      for (let i = 0; i < DOTS; i += 1) {
        /**
         * เต้นด้วยขนาดของช่อง และ "โต" ตามไบต์จริงของไฟล์ฉาก (แบ่งเป็นสามขั้น)
         *
         * ความคืบหน้าอยู่ในขนาด ไม่ใช่ความทึบ เพราะลายเป็นผืนเดียวใบเดียว — จะทำให้จุดแต่ละ
         * จุดทึบไม่เท่ากันต้องแยกเป็นสามผืน ซึ่งเป็นต้นเหตุของเฟรมตกที่เพิ่งแก้ไป
         */
        /*
         * ความคืบหน้าอยู่ใน "เนื้อที่เติม" ของเส้น: สีฟ้าเติมจากซ้ายไปขวาบนรางจาง ทีละเส้น ตามความคืบหน้าจริง
         * ความหนาแค่เต้นเบา ๆ เป็นระลอก (ยังมีชีวิตตอนรอคอมไพล์หลังโหลดครบ)
         */
        const fill = clamp01(loadView.shown * DOTS - i)
        /*
         * เต้นรอเริ่มหลังแยกเสร็จ (ค่อย ๆ แรงขึ้น 0.4 วิ — เต้นระหว่างยังหลอมกันทำให้คอคอดดิ้น)
         * เต็มครบแล้วค่อย ๆ แผ่วลง 0.3 วิ ไม่หยุดฉับ (เคยตัดเป็น 0 ทันที ขนาดกระโดดกลับฐาน = สะดุด)
         */
        const calm = !SPLIT_ON ? inOut(life / 400) : S.at < 0 ? 0 : inOut((life - S.at - SPLIT.len) / 400)
        const still = loadView.fullAt ? 1 - inOut((now - loadView.fullAt) / 300) : 1
        const idle = 0.08 * calm * still * Math.sin(now / 320 - i * 0.7)
        const side = i - (DOTS - 1) / 2
        /* กล่องเดียวพองขึ้นจากศูนย์ · กล่องข้างเล็กกว่าตอนยังติดกัน แล้วโตเต็มเมื่อหลุดออกไป */
        const born1 = SPLIT_ON ? inOut(life / SPLIT.pop) : 1
        const grow = born1 * (side === 0 ? 1 : 0.55 + 0.45 * clamp01(sp * 1.25))
        const g0 = Math.max(0.001, grow)
        /* ความกว้างคงที่ (ระยะเติมอ่านง่าย) — เต้นแค่ความหนา */
        const r = dotRect(i, g0, g0 * (1 + idle))
        r.x -= side * (DOT_W + DOT_GAP) * (1 - sp)
        const rad = r.h * DOT_R
        put(i, dotCorners(r), rad)
        track.current[i]?.setAttribute('d', roundPath(dotCorners(r), rad))
        const c = fillClip.current[i]
        if (c) {
          const w = r.w * inOut(fill)
          c.setAttribute('x', (r.x - 1).toFixed(1))
          c.setAttribute('y', (r.y - 2).toFixed(1))
          c.setAttribute('height', (r.h + 4).toFixed(1))
          /* ยังไม่เติม = ไม่มีเลย (เผื่อ 1px เฉพาะตอนมีเนื้อแล้ว — ไม่งั้นเห็นขีดฟ้าบาง ๆ ที่หัวเส้นเปล่า) */
          c.setAttribute('width', (w > 0.5 ? w + 2 : 0).toFixed(1))
        }
        /*
         * อุ่น melt บนเส้นแรกเมื่อเนื้อขึ้นแล้ว (ไม่มีเนื้อ = ไม่มีอะไรให้วาดผ่านหน้ากาก)
         * วงใหญ่อยู่ใต้เส้น แตะขอบล่างแค่ 0.6px ตรงช่วงที่เติมแล้ว — ตรงนั้นเป็นขอบไล่สีของวง (เกือบขาว = แทบไม่บัง)
         * เส้นจึงหรี่ลงราว 10% บนแถบบางกว่าพิกเซล 8 เฟรม มองไม่เห็น
         */
        if (i === 0 && meltWarm.current >= 0 && fill > 0.6) {
          const ic = iris.current[0]
          const g = glass.current[0]
          const m = ic?.parentElement
          if (ic && g && m) {
            m.setAttribute('x', (r.x - 4).toFixed(0))
            m.setAttribute('y', (r.y - 4).toFixed(0))
            m.setAttribute('width', (r.w + 8).toFixed(0))
            m.setAttribute('height', (r.h + 8).toFixed(0))
            ic.setAttribute('cx', (r.x + r.w * 0.25).toFixed(1))
            ic.setAttribute('cy', (r.y + r.h + 20 - 0.6).toFixed(1))
            ic.setAttribute('r', '20')
            if (!g.hasAttribute('mask')) g.setAttribute('mask', 'url(#v3-gate-melt-0)')
            /*
             * ช่วงเดียวกันนี้ ผ้าขาวทึบ 99.8% แทน 100% — ผ้าทึบสนิทบังให้เบราว์เซอร์ข้ามการวาดของข้างใต้ทั้งหมด
             * ชั้น mix-blend (difference/saturation) ของมุมล่าง hero จึงถูกวาดครั้งแรกตอนผ้าใส = กลางท่าไถล
             * (คอมไพล์ ~45ms) · ต่างจากขาวล้วนไม่ถึงครึ่งระดับสี มองไม่เห็น
             */
            if (meltWarm.current === 0 && veil.current) veil.current.style.background = `rgba(${GATE_PAPER_RGB},0.998)`
            meltWarm.current += 1
            if (meltWarm.current > 8) {
              g.removeAttribute('mask')
              ic.setAttribute('r', '0')
              if (veil.current) veil.current.style.background = ''
              meltWarm.current = -1
            }
          }
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
    }
  }, [morphing, gone, progress, ready, assetsReady, sceneReady])

  /* บอกหน้าว่าม่านถอดแล้ว (ดู setGateOpen) — ของที่ต้องเล่นท่าโผล่ให้คนเห็นรอจังหวะนี้ */
  useEffect(() => {
    if (gone) setGateOpen()
  }, [gone])

  if (gone) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-9998" style={{ '--gate-paper': GATE_PAPER } as React.CSSProperties}>
      {/* พื้นทึบ — ชั้นล่างสุด เปิดออกใต้ช่องที่กำลังคลี่ */}
      <div
        ref={veil}
        className="absolute inset-0 bg-(--gate-paper)"
        style={{ pointerEvents: morphing ? 'none' : 'auto' }}
        aria-busy={!morphing}
        aria-live="polite"
      >
        {/* แสงฟ้าอ่อน ๆ รอบจุดโหลด — กลิ่นฟ้าของ hero บนพื้นขาว (จางทิ้งตอนคลี่ — ฟ้าจริงมาแทน) */}
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            opacity: morphing ? 0 : 1,
            background:
              'radial-gradient(28% 34% at 50% 50%, rgba(110,176,250,0.20) 0%, rgba(110,176,250,0.08) 55%, rgba(110,176,250,0) 100%), radial-gradient(18% 22% at 58% 46%, rgba(180,75,224,0.07) 0%, rgba(180,75,224,0) 100%)',
          }}
        />
        {/* พร้อมแล้ว → แสงบานออกจากกลางจอหนึ่งจังหวะ ฟ้า-ม่วงแบบ hero */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            opacity: ready && !morphing ? 1 : 0,
            transform: `scale(${ready ? 1.15 : 0.7})`,
            transition: 'opacity 700ms ease, transform 1400ms cubic-bezier(0.16, 1, 0.3, 1)',
            background:
              'radial-gradient(30% 30% at 50% 50%, rgba(110,176,250,0.28) 0%, rgba(110,176,250,0) 100%), radial-gradient(22% 26% at 44% 54%, rgba(180,75,224,0.14) 0%, rgba(180,75,224,0) 100%), radial-gradient(20% 24% at 57% 45%, rgba(47,107,224,0.16) 0%, rgba(47,107,224,0) 100%)',
          }}
        />
        {/* ฟ้าของ hero — ตัดด้วยกรอบมุมมนชุดเดียวกับการ์ดของฉาก ขอบนอกจึงยังเป็นขาวของหน้า */}
        <div
          ref={sky}
          className="absolute inset-0"
          style={{
            background: SKY,
            opacity: 0,
            clipPath:
              'inset(var(--v3-frame-gap) var(--v3-frame-gap) 0 round clamp(30px, 3.4vw, 56px))',
          }}
        >
          {/* ลายรบกวนกันแถบสีของไล่สี CSS (ดู SKY_GRAIN) — จางมาก แค่พอทำลายขั้นของสี */}
          <div
            className="absolute inset-0"
            style={{ background: SKY_GRAIN, opacity: 0.055, mixBlendMode: 'overlay' }}
          />
        </div>
        {/* ม่านเชดเดอร์ (ขาว → ฟ้า → ฉากจริง) ตัดกรอบมุมมนเดียวกับการ์ดของฉาก — อยู่ใต้เม็ดแก้ว */}
        <BlobReveal ref={blob} base={GATE_PAPER} style={{ clipPath: 'inset(var(--v3-frame-gap) var(--v3-frame-gap) 0 round clamp(30px, 3.4vw, 56px))' }} />
      </div>
      {/* เม็ดแก้ว — ตอนรอเป็นดำ (ไล่ดำเทาบนซ้ายลงดำสนิท) พอคลี่ไล่กลับเป็นแก้วขาวใส ขอบบนสว่าง ไม่มีเงา */}
      <svg
        ref={glassSvg}
        className="absolute inset-0 h-full w-full"
        aria-hidden
      >
        <defs>
          {/*
            เนื้อแก้วทึบเต็ม — รูใต้เม็ดคือฉากจริง ถ้าแก้วโปร่งแม้ 5% บานจริงที่ยังไม่ตรงตำแหน่ง (หญ้า เมฆลายจุด)
            จะทะลุขึ้นมาเป็นภาพซ้อนเหลื่อม ๆ ในเม็ดที่กำลังคลี่ — แก้วเปิดด้วยการละลายจากกลาง (ดู melt) แทน
          */}
          {Array.from({ length: DOTS }, (_, i) => (
            <linearGradient key={`g${i}`} ref={(n) => { glassGrad.current[i] = n }} id={`v3-gate-glass-${i}`} x1="0" y1="0" x2="1" y2="1">
              <stop ref={(n) => { stops.current[i * 3] = n }} offset="0" stopColor={glassRgb(0)} />
              <stop ref={(n) => { stops.current[i * 3 + 1] = n }} offset="0.55" stopColor={glassRgb(1)} />
              <stop ref={(n) => { stops.current[i * 3 + 2] = n }} offset="1" stopColor={glassRgb(2)} />
            </linearGradient>
          ))}
          <linearGradient id="v3-gate-rim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="1" stopColor="#122c78" stopOpacity="0.45" />
          </linearGradient>
          {/* รูใสขอบนุ่ม: กลางดำ (ซ่อนแก้ว) ไล่เป็นขาวที่ขอบวง */}
          {/* goo: เบลอแล้วตัด alpha — กล่องที่ใกล้กันหลอมเป็นเนื้อเดียว · วางภาพจริงทับให้สีในกล่องคม */}
          <filter id="v3-gate-goo" x="-50%" y="-100%" width="200%" height="300%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="b" />
            <feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8" result="g" />
            <feComposite in="SourceGraphic" in2="g" operator="over" />
          </filter>
          <radialGradient id="v3-gate-iris">
            <stop offset="0" stopColor="#000" />
            <stop offset="0.7" stopColor="#000" />
            <stop offset="1" stopColor="#fff" />
          </radialGradient>
          {Array.from({ length: DOTS }, (_, i) => (
            <clipPath key={`f${i}`} id={`v3-gate-fill-${i}`} clipPathUnits="userSpaceOnUse">
              <rect
                ref={(n) => {
                  fillClip.current[i] = n
                }}
                x="0"
                y="0"
                width="0"
                height="0"
              />
            </clipPath>
          ))}
          {Array.from({ length: DOTS }, (_, i) => (
            <mask key={i} id={`v3-gate-melt-${i}`} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
              <rect width="100%" height="100%" fill="#fff" />
              <circle
                ref={(n) => {
                  iris.current[i] = n
                }}
                r="0"
                fill="url(#v3-gate-iris)"
              />
            </mask>
          ))}
        </defs>
        {/* goo เปิดตลอดท่ารอ (กรอบ filter แค่รอบแถวกล่อง ต้นทุนต่ำ) — ถอดกลางท่ารอ ขอบ goo ที่เกินกล่อง ~2px จะหดฉับ · ถอดตอนเริ่มคลี่ */}
        {/*
          RIM_WARM: ทรงใหญ่ไล่สีของเนื้อแก้วเกิดครั้งแรกตอนคลี่ — ครั้งแรกที่ GPU วาดทรงแบบใหม่มันคอมไพล์ค้างทั้งจอ
          (ขอบแก้วเคยกระตุก ~100ms ตรงต้นท่าคลี่ — วัด 2026-12-19 · ขอบถอดไปแล้ว) จึงวาดเนื้อชุดเดียวกันไว้มุมจอตอนรอ
          แล้วทับด้วยขาว (ขาวเท่าผ้าคลุม มองไม่เห็น)
        */}
        {!morphing && (
          <g aria-hidden>
            <path d={RIM_WARM_LINE} fill="url(#v3-gate-glass-0)" />
            <path d={RIM_WARM_BIG} fill="url(#v3-gate-glass-0)" />
            <rect x={0} y={0} width={180} height={130} fill={GATE_PAPER} />
          </g>
        )}
        <g ref={goo} filter={SPLIT_ON ? 'url(#v3-gate-goo)' : undefined}>
        {Array.from({ length: DOTS }, (_, i) => (
          <path
            key={`t${i}`}
            ref={(n) => {
              track.current[i] = n
            }}
            d=""
            /* รางเปล่า = ฟ้า portal จาง ๆ (โทนเดียวกับเนื้อ — เดิม #e3ecf9 ฟ้าอมม่วงของ hero) */
            fill={GATE_TRACK}
          />
        ))}
        {Array.from({ length: DOTS }, (_, i) => (
          <path
            key={i}
            ref={(n) => {
              glass.current[i] = n
            }}
            d=""
            clipPath={`url(#v3-gate-fill-${i})`}
            /* ไม่มีขอบ: ขอบแก้วกลบเส้นหนา 3px และตอนคลี่เป็นกรอบสีอื่นคั่นระหว่างฟ้ากับฟ้าในบาน (Joe 2026-12-19) */
            fill={`url(#v3-gate-glass-${i})`}
          />
        ))}
        </g>
      </svg>
      {!morphing && <NavWarm />}
    </div>
  )
}

/** ท่าโผล่ของเมนูในแถบบน (.v3-nav-enter) — สองรอบกลับไปกลับมา จบที่ต้นท่า (โปร่ง) */
const WARM_ENTER = 'v3-nav-enter 0.5s cubic-bezier(0.22, 1, 0.36, 1) 2 alternate both'

/**
 * อุ่นตัววาดของ GPU ให้แถบบน ซึ่งโผล่ครั้งแรกตอนม่านถอด = *กลางท่าไถลของตัวละคร* — วาดเอฟเฟกต์ชุดเดียวกัน
 * ไว้มุมจอตอนรอโหลด (ทึบ 0.5% บนพื้นขาว ต่างไม่เกิน 1 ระดับสี — 2% วัดได้ 250 ยังเป็นเงาจาง ๆ) ซึ่งไม่มีอะไรเคลื่อนให้เห็นสะดุด
 *
 * ครั้งแรกที่เบราว์เซอร์วาดเอฟเฟกต์ชนิดใหม่ มันคอมไพล์ pipeline ใน GPU process (Skia Graphite/Dawn)
 * ค้างทั้งจอ 35–90ms ต่อชนิด (Joe 2026-12-19 "กระตุกตอน slide" — trace เห็นชื่อ pipeline ตรง ๆ):
 *   · วงรี/วงกลมทึบใต้ขอบมนของแถบบน (AnalyticRRect + AnalyticClip) — กลีบโลโก้ตอนประกอบตัว
 *   · mask/clipPath ของโลโก้ · ชั้นเมนูที่จาง+เบลอเข้า (.v3-nav-enter) ใต้ clip-path มนของ .v3-nav-main
 * ชั้น mix-blend ของมุมล่าง hero อุ่นอีกทาง (ผ้าทึบ 99.8% ดู meltWarm) — ทำสำเนาแล้ว pipeline ไม่ตรงตัวจริง
 * ทรงล้อ ProgressLogo / .v3-nav-main ใน Portfolio2026FinalPage — เพิ่มเอฟเฟกต์ใหม่ที่นั่นแล้วกระตุก ให้มาเติมที่นี่
 */
function NavWarm() {
  return (
    <div aria-hidden className="pointer-events-none absolute bottom-0 left-0 flex items-center gap-2 p-1">
      <span className="relative block h-9 w-24" style={{ clipPath: 'inset(0 round 12px)' }}>
        <span className="absolute -left-2 -top-2 size-5 rounded-full" style={{ background: 'rgba(29,36,51,0.005)' }} />
        <span className="absolute left-6 top-2 inline-block" style={{ animation: WARM_ENTER, color: 'rgba(29,36,51,0.005)' }}>
          Resume
        </span>
      </span>
      <svg width={74} height={30} viewBox="-10 -10 259 104" style={{ opacity: 0.005 }}>
        <defs>
          <mask id="v3w-mask" maskUnits="userSpaceOnUse" x="-10" y="-10" width="259" height="104">
            <rect x="-10" y="-10" width="259" height="104" fill="white" />
            <path d="M31 30H55V48A12 12 0 0 1 31 48Z" fill="black" />
            <rect x="185" y="22" width="31" height="10" rx="5" fill="black" />
          </mask>
          <clipPath id="v3w-clip">
            <rect x="-10" y="-10" width="200" height="104" />
          </clipPath>
        </defs>
        <g clipPath="url(#v3w-clip)">
          <g mask="url(#v3w-mask)">
            <path d="M0 0H81V43.5C81 65.8675 62.8675 84 40.5 84V84C18.1325 84 0 65.8675 0 43.5V0Z" />
          </g>
          <ellipse cx="122" cy="42" rx="20" ry="12" />
          <path d="M174 2H232V81H174V61H162V22H174Z" mask="url(#v3w-mask)" />
        </g>
      </svg>
    </div>
  )
}
