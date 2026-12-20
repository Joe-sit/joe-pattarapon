import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { SVGLoader, type SVGResultPaths } from 'three/examples/jsm/loaders/SVGLoader.js'
import { REEL_IMAGES } from './showReel'

/** ค้างภาพละกี่ ms · เลื่อนเปลี่ยนภาพกี่ ms */
const HOLD = 2200
const SLIDE = 520
/** จอในฟองเล็กกว่าทรงฟองเท่านี้ (รอบกลางของรูป) — เหลือขอบแก้วใส ๆ รอบจอ */
const INSET = 0.86
const TEX_W = 512
/** สีพื้นจอก่อนภาพแรกพร้อม — ฟ้าอ่อนเดียวกับฉากหลังของกระจก (GLASS_BG) */
const IDLE = '#a6d4f4'

const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2)

/**
 * show reel ในฟองแก้วของหัวเรื่อง — จอแบนทรงเดียวกับฟอง วางกลางความหนาของแก้ว (z = ครึ่งความหนา)
 * ภาพเลื่อนขึ้นทีละใบแบบม้วนฟิล์ม แก้วข้างนอกหักเห/สะท้อนทับ จึงอ่านเป็นจอที่อยู่ "ใน" ฟอง
 *
 * อยู่ในกลุ่มพิกัด SVG ของฟอง (แกน y ลง พลิกด้วยกลุ่มแม่) — ทรงจาก path เดียวกับแก้ว ไม่ต้องวัดซ้ำ
 *
 * แคนวาสหัวเรื่องวาดตามคำขอ (frameloop demand) และกระจก transmission แพงทุกเฟรมที่วาด:
 * ค้างภาพ = ไม่วาดเลย · วาดเฉพาะช่วงเลื่อน ~0.5 วิ ต่อรอบ (ตั้งเวลาด้วย setTimeout แล้ว invalidate)
 */
export function BubbleReel({ paths, z, live }: { paths: SVGResultPaths[]; z: number; live: boolean }) {
  const invalidate = useThree((s) => s.invalidate)

  const { geo, aspect } = useMemo(() => {
    const shapes = paths
      .filter((p) => {
        const fill = p.userData?.style?.fill
        return fill && fill !== 'none'
      })
      .flatMap((p) => SVGLoader.createShapes(p))
    const g = new THREE.ShapeGeometry(shapes, 16)
    g.computeBoundingBox()
    const b = g.boundingBox ?? new THREE.Box3()
    const cx = (b.min.x + b.max.x) / 2
    const cy = (b.min.y + b.max.y) / 2
    g.translate(-cx, -cy, 0)
    g.scale(INSET, INSET, 1)
    g.translate(cx, cy, 0)
    g.computeBoundingBox()
    const b2 = g.boundingBox ?? b
    const w = Math.max(1e-6, b2.max.x - b2.min.x)
    const h = Math.max(1e-6, b2.max.y - b2.min.y)
    /* UV ครอบกรอบของจอพอดี — แกน y ของ SVG ชี้ลง: ขอบบนของรูป (y น้อย) = แถวบนของภาพ (v = 1) */
    const pos = g.getAttribute('position')
    const uv = g.getAttribute('uv')
    for (let i = 0; i < pos.count; i += 1) {
      uv.setXY(i, (pos.getX(i) - b2.min.x) / w, 1 - (pos.getY(i) - b2.min.y) / h)
    }
    uv.needsUpdate = true
    return { geo: g, aspect: w / h }
  }, [paths])
  useEffect(() => () => geo.dispose(), [geo])

  const reel = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = TEX_W
    canvas.height = Math.max(1, Math.round(TEX_W / aspect))
    const ctx = canvas.getContext('2d')
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    return { canvas, ctx, tex }
  }, [aspect])
  useEffect(() => () => reel.tex.dispose(), [reel])

  /** ภาพที่ถอดรหัสแล้ว (ช่องว่าง = ยังไม่พร้อม) · cur = ใบที่ค้างอยู่ · next/from = ใบที่กำลังเลื่อนเข้า/เวลาเริ่ม */
  const imgs = useRef<(HTMLImageElement | null)[]>([])
  const st = useRef({ cur: -1, next: -1, from: -1 })

  /** วาดภาพแบบเต็มจอ (cover) เลื่อนแนวตั้ง dy พิกเซล */
  const drawImg = (img: HTMLImageElement, dy: number) => {
    const { canvas, ctx } = reel
    if (!ctx) return
    const k = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight)
    const w = img.naturalWidth * k
    const h = img.naturalHeight * k
    ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2 + dy, w, h)
  }
  const paint = (p: number) => {
    const { canvas, ctx, tex } = reel
    if (!ctx) return
    const s = st.current
    ctx.fillStyle = IDLE
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    const cur = imgs.current[s.cur]
    const next = s.next >= 0 ? imgs.current[s.next] : null
    const e = ease(p)
    if (cur) drawImg(cur, next ? -e * canvas.height : 0)
    if (next) drawImg(next, (1 - e) * canvas.height)
    tex.needsUpdate = true
  }

  /* ถอดรหัสทุกใบตอน mount (ไฟล์อยู่ในแคชจากด่านโหลดแล้ว — ดู final2026Assets) · ใบแรกที่พร้อมขึ้นจอทันที */
  useEffect(() => {
    let alive = true
    REEL_IMAGES.forEach((url, i) => {
      const img = new Image()
      img.src = url
      img
        .decode()
        .then(() => {
          if (!alive) return
          imgs.current[i] = img
          if (st.current.cur < 0) {
            st.current.cur = i
            paint(0)
            invalidate()
          }
        })
        .catch(() => {
          /* ใบที่โหลดไม่ได้ถูกข้ามไปในรอบหมุน */
        })
    })
    paint(0)
    return () => {
      alive = false
    }
  }, [reel])

  /* หมุนภาพเฉพาะตอนฟองโชว์อยู่ · ผู้ใช้ที่ขอลดการเคลื่อนไหวเห็นภาพแรกนิ่ง ๆ */
  useEffect(() => {
    if (!live || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const id = window.setInterval(() => {
      const s = st.current
      if (s.cur < 0 || s.from >= 0) return
      const n = REEL_IMAGES.length
      for (let k = 1; k < n; k += 1) {
        const j = (s.cur + k) % n
        if (imgs.current[j]) {
          s.next = j
          s.from = performance.now()
          invalidate()
          return
        }
      }
    }, HOLD + SLIDE)
    return () => window.clearInterval(id)
  }, [live, invalidate])

  useFrame(() => {
    const s = st.current
    if (s.from < 0) return
    const p = Math.min(1, (performance.now() - s.from) / SLIDE)
    paint(p)
    if (p >= 1) {
      s.cur = s.next
      s.next = -1
      s.from = -1
      paint(0)
    }
    invalidate()
  })

  return (
    <mesh geometry={geo} position={[0, 0, z]}>
      {/* ภาพปกต้องเป็นสีเดิมของไฟล์ — ไม่รับแสง ไม่ผ่านตัวแมปโทน */}
      <meshBasicMaterial map={reel.tex} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  )
}
