import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { HeroRider, armPoseFromTuner, facePoseFromTuner } from '@/newhero/HeroRider'
import { DEFAULTS, getTuner } from '@/newhero/tuner'
import { HeroLook, aimBone } from '@/newhero/HeroLook'

/**
 * ตัว Joe 3D (ตัวเดียวกับ hero) ท่าสงสัย — ฉาก AI slop (Joe 2026-12-07: ภาพตัว Joe ในการ์ดเขียว มือแตะปาก
 * ชูของขึ้นมามองแบบไม่แน่ใจ · ของในมือ = การ์ดหน้าตาแบบที่ AI ทำ มีประกาย AI ลอยรอบ แทนสบู่ฟองฟอดใน ref)
 *
 * ริกท่า skate ไม่มีบอร์ด ข้อต่อแขนไร้รอยต่อ (seamArms) — ส่งท่าแขน/ลำตัว/หน้าเอง:
 *   แขน A (ข้างเล็ง) ชูการ์ดขึ้นข้างตัว · แขน B กำปั้นแตะปาก (IK สองท่อนเล็งหาคาง — ดู aimBone)
 *   หน้า: ตาซ้ายโต ตาขวาหรี่ คิ้วขวาขมวด ลูกตาเหลือบไปที่การ์ด ปากจู๋ (ปากแท่งของ hero)
 * การ์ดไม่ได้ผูกกับกระดูกมือ (แกนของมือแต่ละท่าไม่ตายตัว) — ทุกเฟรมวางเหนือกลางมือ หันหน้าเข้ากล้อง
 *
 * หน้าตาเหมือนตัวใน hero ทุกชั้น — แขนบล็อก lumberjack + กำปั้น, ไฟ HeroLights, ผิวแบนตัดชั้นแสง (Gloss cel
 * ชุดเดียวกับ hero รวมโหมดเวกเตอร์), เส้นขอบแสง CameraFX, ไม่ tone map — ชุดเดียวกับ SkateStory
 *
 * SlopStory เป็นคนขับ: เขียน actor.pop ทุกเฟรม (differentiator = หันมามองคนดู ยิ้ม การ์ดหดหาย) แล้วสั่งวาด
 * ค่าท่าอยู่ใน POSE · dev มีแผงจูน (SlopPosePanel) เขียนทับสด ๆ และจำไว้ใน localStorage 'slop3d.v2'
 */
export type SlopActor = {
  /** 0..1 differentiator: หันมามองคนดู ยิ้ม ทิ้งการ์ด */
  pop: number
  /** สั่งวาดเฟรมถัดไป — Bridge ใส่ให้ */
  invalidate: () => void
}

/* HeroRider เป็น JSX — prop ท่าทางค่าตั้งต้นเป็น null ส่งวัตถุตรง ๆ ไม่ได้ */
const Rider = HeroRider as unknown as React.ComponentType<Record<string, unknown>>

const LEG = {
  L: { hipX: 0, hipY: 0.05, hipZ: 0.04, knee: 0.05, ankle: 0 },
  R: { hipX: 0, hipY: -0.05, hipZ: -0.04, knee: 0.05, ankle: 0 },
  spread: 0.1,
  stagger: 0,
}

/** ค่าท่า — มุมเป็นองศา · เลื่อนการ์ดเป็นหน่วยความกว้างหัว */
const POSE = {
  /* วางตัวในกรอบ: สูงทั้งตัว = fill × สูงแคนวาส · หัวเริ่มที่ headTop จากบน · กลางตัวที่ faceX ของกว้าง · หันตัว (เรเดียน) */
  fill: 1.4,
  headTop: 0.03,
  /* แคนวาสกว้าง 1.7 เท่าการ์ด (ยื่นข้างละ 35%) — กลางการ์ด = 0.5 */
  faceX: 0.47,
  turn: 0.25,
  headX: 0.08,
  /* แขน A (ชูการ์ด): ทิศต้นแขน + งอศอก/ข้อมือ */
  aimX: 0.3,
  aimY: -0.85,
  aimZ: 0.4,
  elbowX: -100,
  elbowY: 0,
  elbowZ: 0,
  wristX: 0,
  wristY: 0,
  wristZ: 0,
  /*
   * แขน B: ไหล่ + ศอก (ออยเลอร์ในสเปซลำตัว ต่อจากท่าพักที่ห้อยแนบตัว) — ไหล่ x บวก = แกว่งไปหน้า ลบ = ไปหลัง · z ลบ = กางออก
   * ท่ากำปั้นแตะปากยังหาค่าไม่ได้ (ไหล่หมุนแล้วแขนพุ่งเข้ากล้อง) — ห้อยไว้ก่อน จูนในแผงได้
   */
  mugShX: 0,
  mugShY: 0,
  mugShZ: -2,
  mugElX: 0,
  mugElY: 0,
  mugElZ: 0,
  /* การ์ดในมือ: เลื่อนจากกลางมือ · ขนาด · เอียง */
  objUp: 0.22,
  objFwd: 0.1,
  objSide: 0,
  objSize: 0.45,
  objTilt: -12,
  /* กำปั้นแตะปาก (IK แขน B): เปิด/ปิด · เป้าใต้กลางหน้า (×สูงหน้า) · ออกหน้า/ข้าง (×กว้างหน้า) · ศอกกางออก */
  ikOn: 1,
  ikDown: 0.3,
  ikOut: 0.35,
  ikSide: 0,
  ikPoleOut: 0.8,
}
type Pose = typeof POSE
const KEY = 'slop3d.v2'
const RAD = Math.PI / 180

/** ค่าที่ใช้จริง (แผงจูน dev เขียนทับสด ๆ — Figure อ่านทุกเฟรม) */
const LIVE: Pose = (() => {
  if (!import.meta.env.DEV) return { ...POSE }
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { ...POSE, ...JSON.parse(raw) } : { ...POSE }
  } catch {
    return { ...POSE }
  }
})()

function Bridge({ actor }: { actor: SlopActor }) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    actor.invalidate = () => invalidate()
    return () => {
      actor.invalidate = () => {}
    }
  }, [actor, invalidate])
  return null
}

/** ประกาย AI สี่แฉก (แบน หนานิด) */
function sparkleGeometry() {
  const sh = new THREE.Shape()
  sh.moveTo(0, 1)
  sh.bezierCurveTo(0.12, 0.28, 0.28, 0.12, 1, 0)
  sh.bezierCurveTo(0.28, -0.12, 0.12, -0.28, 0, -1)
  sh.bezierCurveTo(-0.12, -0.28, -0.28, -0.12, -1, 0)
  sh.bezierCurveTo(-0.28, 0.12, -0.12, 0.28, 0, 1)
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 10 })
  g.center()
  return g
}

/** ประกายรอบการ์ด: [x, y, ขนาด, เฟส] หน่วยการ์ด */
const SPARKS: [number, number, number, number][] = [
  [0.78, 0.62, 0.2, 0],
  [-0.72, 0.1, 0.13, 1.7],
  [0.62, -0.55, 0.11, 3.1],
  [-0.4, 0.82, 0.09, 4.4],
]

const V0 = new THREE.Vector3()
const V1 = new THREE.Vector3()
const V2 = new THREE.Vector3()

/* ---------- IK สองท่อน (กำปั้นแตะปาก) ---------- */
const IK_S = new THREE.Vector3()
const IK_E = new THREE.Vector3()
const IK_H = new THREE.Vector3()
const IK_T = new THREE.Vector3()
const IK_ET = new THREE.Vector3()
const IK_D = new THREE.Vector3()
const IK_P = new THREE.Vector3()
const IK_A = new THREE.Vector3()
const IK_QW = new THREE.Quaternion()

const BOX = new THREE.Box3()
const M = new THREE.Matrix4()
const UP = new THREE.Vector3(0, 1, 0)

function Figure({ actor }: { actor: SlopActor }) {
  const fit = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const obj = useRef<THREE.Group>(null)
  const sparks = useRef<(THREE.Mesh | null)[]>([])
  const settle = useRef(40)
  const sized = useRef('')
  /* Mascot อ่าน armPose/torsoPose/facePose ใหม่ทุกเฟรม — เขียนค่าลงวัตถุเหล่านี้ได้เลย */
  const arm = useMemo(() => ({ ...armPoseFromTuner(getTuner()), aimRotX: 0, aimRotY: 0, aimRotZ: 0, mugRotX: 0, mugRotY: 0, mugRotZ: 0, mugWristX: 0, mugWristY: 0, mugWristZ: 0 }), [])
  const torso = useMemo(() => ({ leanX: 0, leanZ: 0, foldX: 0.04, foldY: 0, foldZ: 0, headX: LIVE.headX }), [])
  /* หน้าสงสัย: ตาซ้ายโต ตาขวาหรี่ (หนังตาบน) คิ้วขวาต่ำ-เอียงขมวด · ลูกตาเหลือบไปทางการ์ด · ปากแท่งของ hero (จู๋) */
  const face = useMemo(
    () => ({ ...facePoseFromTuner(getTuner(), false), blinkEvery: 4.2, lookEvery: 0, pupilX: 0.03, pupilY: -0.02, eyeScaleL: 1.18, eyeScaleR: 0.92, lidL: 0, lidR: 0.42, lidTilt: 0.18, browYR: -0.05, browTiltR: -0.32, smile: 0 }),
    [],
  )
  const card = useMemo(() => new RoundedBoxGeometry(1, 1.25, 0.08, 4, 0.1), [])
  const pill = useMemo(() => new RoundedBoxGeometry(0.34, 0.12, 0.03, 3, 0.06), [])
  const spark = useMemo(sparkleGeometry, [])
  useEffect(
    () => () => {
      card.dispose()
      pill.dispose()
      spark.dispose()
    },
    [card, pill, spark],
  )
  /** มือของแขน A = ชิ้นที่ไกลจากศอกที่สุดใต้ PointElbow (หาครั้งเดียวหลังโมเดลขึ้น) */
  const hand = useRef<{ mesh: THREE.Object3D; head: THREE.Object3D; headW: number } | null>(null)
  /** แขน B: ไหล่ ศอก กำปั้น (ชิ้นไกลศอกสุด) + แผ่นหน้า — สำหรับ IK กำปั้นแตะปาก */
  const mug = useRef<{ sh: THREE.Object3D; el: THREE.Object3D; fist: THREE.Object3D; face: THREE.Mesh } | null>(null)
  const lastTurn = useRef(NaN)

  useFrame(({ viewport: vp, clock, camera }) => {
    const f = fit.current
    const b0 = body.current
    const ob = obj.current
    if (!f || !b0 || !ob) return
    const t = clock.elapsedTime
    /* พื้นที่ที่กล้องเห็นที่ระนาบ z = 0 (หน่วยโลก) — ใช้วางตัว */
    const size = { width: vp.width, height: vp.height }
    const P = LIVE
    const pop = actor.pop
    const live = 1 - pop
    arm.aimX = P.aimX
    arm.aimY = P.aimY
    arm.aimZ = P.aimZ
    /* การ์ดขึ้นลงนิด ๆ เหมือนพลิกดู */
    arm.elbowX = (P.elbowX + Math.sin(t * 1.2) * 2.5 * live) * RAD
    arm.elbowY = P.elbowY * RAD
    arm.elbowZ = P.elbowZ * RAD
    arm.wristX = P.wristX * RAD
    arm.wristY = P.wristY * RAD
    arm.wristZ = (P.wristZ + Math.sin(t * 0.9) * 4 * live) * RAD
    arm.mugShX = P.mugShX * RAD
    arm.mugShY = P.mugShY * RAD
    arm.mugShZ = P.mugShZ * RAD
    arm.mugElX = P.mugElX * RAD
    arm.mugElY = P.mugElY * RAD
    arm.mugElZ = P.mugElZ * RAD
    /* differentiator: เงยหน้าตรง หายสงสัย ยิ้ม */
    torso.headX = (P.headX + Math.sin(t * 0.7) * 0.01) * live - 0.04 * pop
    face.lidR = 0.42 * live
    face.eyeScaleL = 1.18 * live + 1.08 * pop
    face.eyeScaleR = 0.92 * live + 1.08 * pop
    face.browYR = -0.05 * live
    face.browTiltR = -0.32 * live + 0.12 * pop
    face.smile = 0.6 * pop

    if (!hand.current) {
      let el: THREE.Object3D | null = null
      let hg: THREE.Object3D | null = null
      b0.traverse((o) => {
        if (o.name === 'PointElbow') el = o
        if (o.name === 'HeadGroup') hg = o
      })
      if (el && hg) {
        const elbow = el as THREE.Object3D
        elbow.getWorldPosition(V0)
        let best: THREE.Object3D | null = null
        let bd = -1
        elbow.traverse((o) => {
          if (!(o as THREE.Mesh).isMesh) return
          BOX.setFromObject(o).getCenter(V1)
          const d = V1.distanceTo(V0)
          if (d > bd) {
            bd = d
            best = o
          }
        })
        BOX.setFromObject(hg as THREE.Object3D)
        if (best) hand.current = { mesh: best, head: hg, headW: BOX.max.x - BOX.min.x }
      }
    }

    /* วัดกล่องครอบใหม่เมื่อจอเปลี่ยนขนาด/ค่าวางตัวเปลี่ยน (ริกจัดท่าอยู่สองสามสิบเฟรมแรก — วัดซ้ำจนนิ่ง) */
    const key = `${size.width.toFixed(3)}x${size.height.toFixed(3)}|${P.fill}|${P.headTop}|${P.faceX}`
    if (sized.current !== key || lastTurn.current !== P.turn) {
      sized.current = key
      lastTurn.current = P.turn
      settle.current = 40
    }
    if (settle.current > 0) {
      settle.current -= 1
      b0.rotation.y = P.turn
      f.scale.setScalar(1)
      f.position.set(0, 0, 0)
      f.updateWorldMatrix(true, true)
      const b = BOX.setFromObject(b0)
      const h = b.max.y - b.min.y
      if (h > 0) {
        const s = (size.height * P.fill) / h
        b.getCenter(V0)
        f.scale.setScalar(s)
        f.position.set(size.width * (P.faceX - 0.5) - V0.x * s, size.height * (0.5 - P.headTop) - b.max.y * s, 0)
      }
      if (settle.current > 0) actor.invalidate()
    }

    /* การ์ด: เหนือกลางมือ เลื่อนตามแกนตัว หันหน้าเข้ากล้อง เอียงนิด · ประกายลอยรอบ */
    const hd = hand.current
    if (hd) {
      f.updateWorldMatrix(true, true)
      BOX.setFromObject(hd.mesh).getCenter(V0)
      M.copy(f.matrixWorld).invert()
      V0.applyMatrix4(M)
      const w = hd.headW / f.scale.x
      const fwd = V2.set(Math.sin(P.turn), 0, Math.cos(P.turn))
      ob.position.copy(V0).addScaledVector(UP, P.objUp * w).addScaledVector(fwd, P.objFwd * w)
      ob.position.x += Math.cos(P.turn) * P.objSide * w
      ob.position.z -= Math.sin(P.turn) * P.objSide * w
      ob.scale.setScalar(w * P.objSize * (1 - 0.95 * pop))
      ob.lookAt(camera.position)
      ob.rotateZ((P.objTilt + Math.sin(t * 0.9) * 3 * live) * RAD)
      ob.visible = pop < 0.98
      /* ลูกตาเหลือบไปทางการ์ด (ซ้าย/ขวาของจอเทียบหัว) → มองคนดูตอน differentiator */
      hd.head.getWorldPosition(V1).applyMatrix4(M)
      const side = Math.max(-1, Math.min(1, (ob.position.x - V1.x) / w))
      face.pupilX = side * 0.035 * live + 0.005 * pop
      face.pupilY = -0.02 * live + 0.01 * pop
    }
    /*
     * กำปั้นแตะปาก (แขน B) — IK สองท่อน: ริกเขียนท่าพักให้ก่อน (useFrame ของ Mascot รันก่อนเรา)
     * แล้วหมุนไหล่ให้ศอกไปอยู่ตำแหน่งที่คำนวณจากกฎโคไซน์ (ศอกชี้ลง-ออกข้างตัว) แล้วหมุนศอกให้กำปั้นถึงคาง
     * เป้า = ใต้ปากหน้าแผ่นหน้า (ห่างจากหน้าออกมานิด กำปั้นไม่จมหัว) · differentiator = ปล่อยมือลงกลับท่าพัก
     */
    if (!mug.current) {
      let sh: THREE.Object3D | null = null
      let el: THREE.Object3D | null = null
      let fp: THREE.Mesh | null = null
      b0.traverse((o) => {
        if (o.name === 'MugShoulder') sh = o
        if (o.name === 'MugElbow') el = o
        if (o.name === 'FacePlane') fp = o as THREE.Mesh
      })
      if (sh && el && fp) {
        const elbow = el as THREE.Object3D
        elbow.getWorldPosition(V0)
        let best: THREE.Object3D | null = null
        let bd = -1
        elbow.traverse((o) => {
          if (!(o as THREE.Mesh).isMesh) return
          BOX.setFromObject(o).getCenter(V1)
          const d = V1.distanceTo(V0)
          if (d > bd) {
            bd = d
            best = o
          }
        })
        if (best) mug.current = { sh, el: elbow, fist: best, face: fp }
      }
    }
    const mg = mug.current
    const ikW = live * P.ikOn
    if (mg && ikW > 0.001) {
      f.updateWorldMatrix(true, true)
      mg.sh.getWorldPosition(IK_S)
      mg.el.getWorldPosition(IK_E)
      BOX.setFromObject(mg.fist).getCenter(IK_H)
      const L1 = IK_S.distanceTo(IK_E)
      const L2 = IK_E.distanceTo(IK_H)
      /* เป้า: กลางแผ่นหน้า เลื่อนลง (ปาก/คาง) + ออกหน้า · แกนของแผ่นหน้าในโลก */
      const fp = mg.face
      const pg = fp.geometry as THREE.PlaneGeometry
      fp.getWorldPosition(IK_T)
      fp.getWorldQuaternion(IK_QW)
      fp.getWorldScale(V2)
      const fh = (pg.parameters?.height ?? 1) * V2.y
      const fw = (pg.parameters?.width ?? 1) * V2.x
      IK_T.addScaledVector(IK_A.set(0, 1, 0).applyQuaternion(IK_QW), P.ikDown * -fh)
      IK_T.addScaledVector(IK_A.set(0, 0, 1).applyQuaternion(IK_QW), P.ikOut * fw)
      IK_T.addScaledVector(IK_A.set(1, 0, 0).applyQuaternion(IK_QW), P.ikSide * fw)
      /* ตำแหน่งศอก: กฎโคไซน์ + ขั้ว (ลง + ออกข้างตัวฝั่งไหล่) */
      IK_D.copy(IK_T).sub(IK_S)
      const d = Math.min(IK_D.length(), (L1 + L2) * 0.999)
      IK_D.normalize()
      const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d)
      const hh = Math.sqrt(Math.max(0, L1 * L1 - a * a))
      b0.getWorldPosition(V2)
      IK_P.set(IK_S.x - V2.x, 0, IK_S.z - V2.z).normalize().multiplyScalar(P.ikPoleOut).add(V2.set(0, -1, 0))
      IK_P.addScaledVector(IK_D, -IK_P.dot(IK_D)).normalize()
      IK_ET.copy(IK_S).addScaledVector(IK_D, a).addScaledVector(IK_P, hh)
      aimBone(mg.sh, IK_E, IK_ET, ikW)
      BOX.setFromObject(mg.fist).getCenter(IK_H)
      aimBone(mg.el, IK_H, IK_T, ikW)
    }

    sparks.current.forEach((m, i) => {
      if (!m) return
      const [x, y, sz, ph] = SPARKS[i]
      m.position.set(x + Math.sin(t * 0.8 + ph) * 0.05, y + Math.sin(t * 1.1 + ph) * 0.07, 0.12)
      m.rotation.z = Math.sin(t * 0.6 + ph) * 0.4
      m.scale.setScalar(sz * (0.85 + 0.15 * Math.sin(t * 1.7 + ph)))
    })
  })

  return (
    <group ref={fit}>
      <group ref={body}>
        <Rider noBoard noLean noWind noIdle seamArms legPose={LEG} torsoPose={torso} armPose={arm} facePose={face} />
      </group>
      {/* การ์ด "หน้าตาแบบที่ AI ทำ" — รูป + หัวข้อ + บรรทัด + ปุ่มเหลือง (ทุกการ์ดในยุคนี้หน้าตาแบบนี้) · ด้าน +z หันเข้ากล้อง */}
      <group ref={obj} visible={false}>
        <mesh geometry={card}>
          <meshStandardMaterial color="#ffffff" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.22, 0.045]}>
          <planeGeometry args={[0.8, 0.5]} />
          <meshStandardMaterial color="#c9d3ea" roughness={0.8} />
        </mesh>
        <mesh position={[-0.1, -0.15, 0.045]}>
          <planeGeometry args={[0.6, 0.07]} />
          <meshStandardMaterial color="#dfe3ee" roughness={0.8} />
        </mesh>
        <mesh position={[-0.2, -0.27, 0.045]}>
          <planeGeometry args={[0.4, 0.06]} />
          <meshStandardMaterial color="#dfe3ee" roughness={0.8} />
        </mesh>
        <mesh geometry={pill} position={[0.2, -0.46, 0.05]}>
          <meshStandardMaterial color="#f5b800" roughness={0.5} />
        </mesh>
        {SPARKS.map((_, i) => (
          <mesh
            key={i}
            geometry={spark}
            ref={(m) => {
              sparks.current[i] = m
            }}
          >
            <meshStandardMaterial color="#ffd23f" roughness={0.4} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

export default function SlopJoe3D({ actor }: { actor: SlopActor }) {
  return (
    /* ผ้าใบชุดเดียวกับ SkateStory: ไม่ tone map + exposure ของ hero · เงานุ่ม · CameraFX ลบรอยหยักเอง จึงปิด antialias */
    <Canvas
      frameloop="demand"
      dpr={[1, 1.5]}
      shadows="soft"
      flat
      camera={{ fov: 30, position: [0, 0, 10], near: 0.1, far: 100 }}
      gl={{ antialias: false, stencil: true, alpha: true, toneMappingExposure: DEFAULTS.exposure }}
      style={{ pointerEvents: 'none' }}
    >
      <Bridge actor={actor} />
      <HeroLook>
        <Suspense fallback={null}>
          <Figure actor={actor} />
        </Suspense>
      </HeroLook>
    </Canvas>
  )
}

/** แถวของแผงจูน: [คีย์, ป้าย, ต่ำสุด, สูงสุด, ก้าว] */
const ROWS: [keyof Pose, string, number, number, number][] = [
  ['fill', 'ขนาดตัว', 0.6, 4, 0.01],
  ['headTop', 'หัวสูง/ต่ำ', -0.4, 0.8, 0.005],
  ['faceX', 'ตัวซ้าย/ขวา', 0, 1, 0.005],
  ['turn', 'หันตัว', -1.6, 1.6, 0.01],
  ['headX', 'ก้มหัว', -0.4, 0.5, 0.01],
  ['aimX', 'แขนชูการ์ด: ทิศ x', -1, 1, 0.01],
  ['aimY', 'แขนชูการ์ด: ทิศ y', -1, 1, 0.01],
  ['aimZ', 'แขนชูการ์ด: ทิศ z', -1, 1, 0.01],
  ['elbowX', 'ศอก x°', -170, 170, 1],
  ['elbowY', 'ศอก y°', -170, 170, 1],
  ['elbowZ', 'ศอก z°', -170, 170, 1],
  ['wristX', 'ข้อมือ x°', -90, 90, 1],
  ['wristY', 'ข้อมือ y°', -90, 90, 1],
  ['wristZ', 'ข้อมือ z°', -90, 90, 1],
  ['mugShX', 'แขนแตะปาก: ไหล่ x°', -180, 180, 1],
  ['mugShY', 'แขนแตะปาก: ไหล่ y°', -180, 180, 1],
  ['mugShZ', 'แขนแตะปาก: ไหล่ z°', -180, 180, 1],
  ['mugElX', 'แขนแตะปาก: ศอก x°', -170, 170, 1],
  ['mugElY', 'แขนแตะปาก: ศอก y°', -170, 170, 1],
  ['mugElZ', 'แขนแตะปาก: ศอก z°', -170, 170, 1],
  ['objUp', 'การ์ด ขึ้น/ลง', -1, 2, 0.01],
  ['objFwd', 'การ์ด หน้า/หลัง', -1, 1, 0.01],
  ['objSide', 'การ์ด ซ้าย/ขวา', -1, 1, 0.01],
  ['objSize', 'การ์ด ขนาด', 0.1, 1.5, 0.01],
  ['objTilt', 'การ์ด เอียง°', -60, 60, 1],
  ['ikOn', 'แตะปาก (IK)', 0, 1, 1],
  ['ikDown', 'แตะปาก: ต่ำ', -0.5, 0.8, 0.01],
  ['ikOut', 'แตะปาก: ห่างหน้า', 0, 1, 0.01],
  ['ikSide', 'แตะปาก: ซ้าย/ขวา', -0.6, 0.6, 0.01],
  ['ikPoleOut', 'แตะปาก: ศอกกาง', -1, 3, 0.01],
]

/**
 * แผงจูนท่าตัว Joe ในฉาก AI slop — dev เท่านั้น (SlopStory กั้นด้วย import.meta.env.DEV)
 * ปรับแล้วเห็นผลทันที (Figure อ่าน LIVE ทุกเฟรม) · จำค่าไว้ในเบราว์เซอร์นี้ · "คัดลอกค่า" ส่งมาให้ตั้งเป็นค่าเริ่มต้น
 */
export function SlopPosePanel({ actor }: { actor: SlopActor }) {
  const [open, setOpen] = useState(false)
  const [, bump] = useState(0)
  const set = (k: keyof Pose, v: number) => {
    LIVE[k] = v
    try {
      localStorage.setItem(KEY, JSON.stringify(LIVE))
    } catch {
      /* ไม่มีที่เก็บ */
    }
    bump((n) => n + 1)
    actor.invalidate()
  }
  return (
    <div className="fixed bottom-4 left-4 z-[200] font-mono text-[11px] text-[#16213e]">
      {open ? (
        <div className="flex max-h-[80vh] w-[300px] flex-col gap-1 overflow-y-auto rounded-xl bg-white/95 p-3 shadow-xl">
          <div className="mb-1 flex items-center justify-between">
            <b>ท่า Joe (AI slop)</b>
            <button type="button" className="cursor-pointer px-1" onClick={() => setOpen(false)}>
              ×
            </button>
          </div>
          {ROWS.map(([k, label, min, max, step]) => (
            <label key={k} className="flex items-center gap-2">
              <span className="w-32 shrink-0">{label}</span>
              <input type="range" className="flex-1 cursor-pointer" min={min} max={max} step={step} value={LIVE[k]} onChange={(e) => set(k, +e.target.value)} />
              <span className="w-10 text-right tabular-nums">{LIVE[k].toFixed(step < 1 ? 2 : 0)}</span>
            </label>
          ))}
          <div className="mt-1 flex gap-2">
            <button type="button" className="cursor-pointer rounded-full bg-[#eef0f4] px-3 py-1" onClick={() => navigator.clipboard?.writeText(JSON.stringify(LIVE))}>
              คัดลอกค่า
            </button>
            <button
              type="button"
              className="cursor-pointer rounded-full bg-[#eef0f4] px-3 py-1"
              onClick={() => {
                Object.assign(LIVE, POSE)
                try {
                  localStorage.removeItem(KEY)
                } catch {
                  /* ไม่มีที่เก็บ */
                }
                bump((n) => n + 1)
                actor.invalidate()
              }}
            >
              คืนค่าเริ่มต้น
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="cursor-pointer rounded-full bg-white/90 px-3 py-1.5 shadow" onClick={() => setOpen(true)}>
          ท่า Joe (AI slop)
        </button>
      )}
    </div>
  )
}
