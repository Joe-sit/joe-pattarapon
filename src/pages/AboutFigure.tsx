import { Suspense, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame } from '@react-three/fiber'
import { HeroRider } from '@/newhero/HeroRider'
import { HeroLights } from '@/newhero/heroLights'

/**
 * ตัวละครสามมิติของหน้า About me — ตัวเดียวกับ hero (HeroRider) ยืนครึ่งตัวแทนภาพถ่าย (Joe 2026-12-05)
 *
 * วางแบบคนใน ref "Mina Lee": หน้าราว 43% ของความกว้าง หัวเริ่มราว 25% จากบน ตัวล้นขอบล่าง
 * หันตัวไปทางรีลแคปซูลด้านขวา · หัวตามเมาส์ทั้งหน้า (eventSource = กล่องของหน้า ไม่ใช่แค่แคนวาส)
 * แคนวาสไม่รับเมาส์เอง (pointer-events: none) — แคปซูลกับลิงก์ใต้มันยังกดได้
 *
 * กล้องออร์โธ zoom 1 = หน่วยฉากเท่าพิกเซล · ขนาดจัดจากการวัดกล่องครอบจริงแบบ HeroFigure
 */
const DESK = { fill: 1.2, headTop: 0.25, faceX: 0.43 }
/** จอแคบ: คนอยู่ครึ่งล่าง หน้ากลางจอ (รีลอยู่ครึ่งบน) */
const PHONE = { fill: 0.66, headTop: 0.52, faceX: 0.5 }
/** หันตัวเข้าหารีลด้านขวา (+x) */
const TURN = 0.3

export default function AboutFigure({ source }: { source: RefObject<HTMLDivElement | null> }) {
  const wrap = useRef<HTMLDivElement>(null)
  return (
    <div ref={wrap} className="about-figure pointer-events-none absolute inset-0 z-20">
      <Canvas
        orthographic
        eventSource={source as RefObject<HTMLElement>}
        eventPrefix="client"
        style={{ pointerEvents: 'none' }}
        camera={{ position: [0, 0, 400], zoom: 1, near: 1, far: 1200 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
      >
        <HeroLights shadows={false} />
        <Suspense fallback={null}>
          <Figure onReady={() => wrap.current?.classList.add('is-ready')} />
        </Suspense>
      </Canvas>
    </div>
  )
}

function Figure({ onReady }: { onReady: () => void }) {
  const fit = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const box = useRef(new THREE.Box3())
  const mid = useRef(new THREE.Vector3())
  /** ริกจัดท่าตัวเองอยู่สองสามสิบเฟรมแรก — วัดซ้ำจนนิ่ง แล้วหยุด (setFromObject เดินทุกเมช) */
  const settle = useRef(30)
  const sized = useRef('')
  const ready = useRef(false)
  useFrame(({ size }) => {
    const f = fit.current
    const b0 = body.current
    if (!f || !b0) return
    const key = `${size.width}x${size.height}`
    if (sized.current !== key) {
      sized.current = key
      settle.current = 30
    }
    if (settle.current <= 0) return
    settle.current -= 1
    b0.rotation.y = TURN
    f.scale.setScalar(1)
    f.position.set(0, 0, 0)
    f.updateWorldMatrix(true, true)
    const b = box.current.setFromObject(b0)
    const h = b.max.y - b.min.y
    if (h <= 0) return
    const L = size.width < 768 ? PHONE : DESK
    const s = (size.height * L.fill) / h
    b.getCenter(mid.current)
    f.scale.setScalar(s)
    /* พิกัดฉาก = พิกเซลจากกลางจอ (y ขึ้น) · ขอบบนของกล่อง (หัว) ไปอยู่ที่ headTop จากบน */
    f.position.set(size.width * (L.faceX - 0.5) - mid.current.x * s, size.height * (0.5 - L.headTop) - b.max.y * s, 0)
    if (settle.current === 0 && !ready.current) {
      ready.current = true
      onReady()
    }
  })
  return (
    <group ref={fit}>
      <group ref={body}>
        <HeroRider stand noBoard noLumber noWind />
      </group>
    </group>
  )
}
