import { Suspense, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { HeroRider, armPoseFromTuner, facePoseFromTuner } from '@/newhero/HeroRider'
import { DEFAULTS, getTuner } from '@/newhero/tuner'
import { HeroLook, aimBone } from '@/newhero/HeroLook'

/**
 * ตัว Joe 3D (ตัวเดียวกับ hero) แอบมองลอดมู่ลี่ — ฉาก BlindStory (Joe 2026-12-07 ref โปสเตอร์คนแอบมองลอดมู่ลี่)
 * กล้องใกล้หน้า: เห็นแค่ตาในช่องมู่ลี่ (มู่ลี่วาดทับอยู่ชั้นบน — ./BlindStory) กับกำปั้นที่ดันใบมู่ลี่ขึ้น
 * กำปั้น = IK สองท่อนของแขนข้างที่อยู่ซ้ายจอ เล็งไปจุดที่ BlindStory บอก (ขอบบนของช่อง) · ตากลอกซ้ายขวาระหว่างแอบดู
 * แล้วหันมาสบตาคนดู ยิ้ม (look) · rise = หัวโผล่ขึ้นมาในช่อง (0 = อยู่ใต้กรอบ)
 * ผ้าใบ/ไฟ/ผิวชุดเดียวกับ hero (HeroLook)
 */
export type BlindActor = {
  /** 0..1 หัวโผล่ขึ้นมาในช่อง */
  rise: number
  /** 0..1 สบตาคนดู + ยิ้ม */
  look: number
  /** ตำแหน่งบนจอ (สัดส่วน 0..1 จากซ้ายบน): กลางระหว่างตา · กำปั้น */
  eyeX: number
  eyeY: number
  fistX: number
  fistY: number
  /** ความกว้างหัว (สัดส่วนความกว้างจอ) */
  headW: number
}

const Rider = HeroRider as unknown as React.ComponentType<Record<string, unknown>>
const LEG = {
  L: { hipX: 0, hipY: 0.05, hipZ: 0.04, knee: 0.05, ankle: 0 },
  R: { hipX: 0, hipY: -0.05, hipZ: -0.04, knee: 0.05, ankle: 0 },
  spread: 0.1,
  stagger: 0,
}
/** ตาอยู่ใต้กลางแผ่นหน้า (สัดส่วนความสูงแผ่นหน้า · ลบ = ต่ำกว่ากลาง — วัดจากจอจริง) — ใช้วางตาให้ตรงช่อง */
const EYE_UP = -0.13
/** หันตัวนิดเดียว (หน้าเกือบตรง) */
const TURN = 0.12

const V0 = new THREE.Vector3()
const V1 = new THREE.Vector3()
const V2 = new THREE.Vector3()
const S = new THREE.Vector3()
const E = new THREE.Vector3()
const H = new THREE.Vector3()
const T = new THREE.Vector3()
const ET = new THREE.Vector3()
const D = new THREE.Vector3()
const P = new THREE.Vector3()
const Q = new THREE.Quaternion()
const BOX = new THREE.Box3()
const M = new THREE.Matrix4()

type Arm = { sh: THREE.Object3D; el: THREE.Object3D; fist: THREE.Object3D }
type Rig = { head: THREE.Object3D; face: THREE.Mesh; arm: Arm }

/** ชิ้นที่ไกลจากศอกที่สุดใต้ศอก = มือ/กำปั้น */
function farthestMesh(elbow: THREE.Object3D) {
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
  return best as THREE.Object3D | null
}

/** จุดบนจอ (สัดส่วน) → จุดในโลกที่ความลึก z (กล้องมองตรงลง −z) */
function screenToWorld(cam: THREE.PerspectiveCamera, sx: number, sy: number, z: number, out: THREE.Vector3) {
  const dist = cam.position.z - z
  const h = 2 * dist * Math.tan((cam.fov * Math.PI) / 360)
  const w = h * cam.aspect
  return out.set(cam.position.x + (sx - 0.5) * w, cam.position.y + (0.5 - sy) * h, z)
}

function Figure({ actor }: { actor: BlindActor }) {
  const fit = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const rig = useRef<Rig | null>(null)
  /** ค่าที่วัดตอนสเกล 1: กลางระหว่างตาในพิกัดของ fit · ความกว้างหัว */
  const local = useRef<{ eye: THREE.Vector3; headW: number; headH: number } | null>(null)
  const settle = useRef(40)
  const arm = useMemo(() => ({ ...armPoseFromTuner(getTuner()), aimRotX: 0, aimRotY: 0, aimRotZ: 0, mugRotX: 0, mugRotY: 0, mugRotZ: 0, mugWristX: 0, mugWristY: 0, mugWristZ: 0 }), [])
  const torso = useMemo(() => ({ leanX: 0, leanZ: 0, foldX: 0.04, foldY: 0, foldZ: 0, headX: -0.02 }), [])
  const face = useMemo(() => ({ ...facePoseFromTuner(getTuner(), false), blinkEvery: 3.6, lookEvery: 0, pupilX: 0, pupilY: 0, smile: 0 }), [])
  const { camera } = useThree()

  useFrame(({ clock }) => {
    const f = fit.current
    const b0 = body.current
    if (!f || !b0) return
    const t = clock.elapsedTime
    const a = actor
    b0.rotation.y = TURN

    if (!rig.current) {
      let head: THREE.Object3D | null = null
      let fp: THREE.Mesh | null = null
      const bones: Record<string, THREE.Object3D> = {}
      b0.traverse((o) => {
        if (o.name === 'HeadGroup') head = o
        if (o.name === 'FacePlane') fp = o as THREE.Mesh
        if (o.name === 'PointShoulder' || o.name === 'PointElbow' || o.name === 'MugShoulder' || o.name === 'MugElbow') bones[o.name] = o
      })
      if (head && fp && bones.PointShoulder && bones.PointElbow && bones.MugShoulder && bones.MugElbow) {
        /* แขนที่ไหล่อยู่ซ้ายจอ (x น้อยกว่า) เป็นมือที่ดันมู่ลี่ */
        const left = bones.PointShoulder.getWorldPosition(V0).x < bones.MugShoulder.getWorldPosition(V1).x ? 'Point' : 'Mug'
        const el = bones[`${left}Elbow`]
        const fist = farthestMesh(el)
        if (fist) rig.current = { head, face: fp, arm: { sh: bones[`${left}Shoulder`], el, fist } }
      }
    }
    const rg = rig.current
    if (!rg) return

    /* วัดหัว/ตาที่สเกล 1 ซ้ำจนริกนิ่ง (สองสามสิบเฟรมแรก) */
    if (settle.current > 0) {
      settle.current -= 1
      f.scale.setScalar(1)
      f.position.set(0, 0, 0)
      f.updateWorldMatrix(true, true)
      BOX.setFromObject(rg.head)
      const hw = BOX.max.x - BOX.min.x
      const hh = BOX.max.y - BOX.min.y
      const pg = rg.face.geometry as THREE.PlaneGeometry
      rg.face.getWorldScale(V2)
      const fh = (pg.parameters?.height ?? 1) * V2.y
      rg.face.getWorldPosition(V0)
      rg.face.getWorldQuaternion(Q)
      V0.addScaledVector(V1.set(0, 1, 0).applyQuaternion(Q), fh * EYE_UP)
      M.copy(f.matrixWorld).invert()
      local.current = { eye: V0.clone().applyMatrix4(M), headW: hw, headH: hh }
    }
    const lc = local.current
    if (!lc) return

    /* สเกลให้หัวกว้าง headW ของจอ · ตาตรงจุด eye · ยังไม่โผล่ = ต่ำลงใต้ช่อง */
    const cam = camera as THREE.PerspectiveCamera
    screenToWorld(cam, 0, 0, 0, V0)
    screenToWorld(cam, 1, 0, 0, V1)
    const s = (Math.abs(V1.x - V0.x) * a.headW) / lc.headW
    f.scale.setScalar(s)
    screenToWorld(cam, a.eyeX, a.eyeY, 0, V2)
    f.position.copy(V2).addScaledVector(lc.eye, -s)
    f.position.y -= (1 - a.rise) * lc.headH * s * 2

    /* ตา: กลอกซ้ายขวาเป็นจังหวะ (ระแวง) → สบตาคนดู ยิ้ม */
    const dart = Math.tanh(Math.sin(t * 1.25) * 3) * 0.042
    face.pupilX = dart * (1 - a.look)
    face.pupilY = -0.008 * (1 - a.look)
    face.smile = 0.6 * a.look
    torso.headX = -0.02 + Math.sin(t * 0.8) * 0.008

    /* กำปั้นดันใบมู่ลี่: IK สองท่อน ไหล่ → ศอก → กำปั้น เล็งจุดขอบบนของช่อง (หน้าหน้านิด กำปั้นไม่จมหัว) */
    const w = Math.min(1, a.rise * 1.2)
    if (w > 0.001) {
      f.updateWorldMatrix(true, true)
      const am = rg.arm
      am.sh.getWorldPosition(S)
      am.el.getWorldPosition(E)
      BOX.setFromObject(am.fist).getCenter(H)
      const L1 = S.distanceTo(E)
      const L2 = E.distanceTo(H)
      rg.face.getWorldPosition(V0)
      screenToWorld(cam, a.fistX, a.fistY, V0.z + lc.headW * s * 0.35, T)
      D.copy(T).sub(S)
      const d = Math.min(D.length(), (L1 + L2) * 0.999)
      D.normalize()
      const ca = (L1 * L1 - L2 * L2 + d * d) / (2 * d)
      const hh = Math.sqrt(Math.max(0, L1 * L1 - ca * ca))
      /* ขั้วศอก: ลงล่าง + ออกข้างตัวฝั่งไหล่ */
      b0.getWorldPosition(V1)
      P.set(S.x - V1.x, 0, S.z - V1.z).normalize().multiplyScalar(0.8).add(V2.set(0, -1, 0))
      P.addScaledVector(D, -P.dot(D)).normalize()
      ET.copy(S).addScaledVector(D, ca).addScaledVector(P, hh)
      aimBone(am.sh, E, ET, w)
      BOX.setFromObject(am.fist).getCenter(H)
      aimBone(am.el, H, T, w)
    }
  })

  return (
    <group ref={fit}>
      <group ref={body}>
        <Rider noBoard noLean noWind noIdle seamArms legPose={LEG} torsoPose={torso} armPose={arm} facePose={face} />
      </group>
    </group>
  )
}

/** ผ้าใบชุดเดียวกับ hero (ดู HeroLook) · วาดต่อเนื่อง (ตากลอก กะพริบ) — BlindStory เมานต์เฉพาะตอนใกล้จอ */
export default function BlindJoe3D({ actor }: { actor: BlindActor }) {
  const gl = useMemo(() => ({ antialias: false, stencil: true, alpha: true, toneMappingExposure: DEFAULTS.exposure }), [])
  return (
    <Canvas dpr={[1, 1.5]} shadows="soft" flat camera={{ fov: 30, position: [0, 0, 10], near: 0.1, far: 100 }} gl={gl} style={{ pointerEvents: 'none' }}>
      <HeroLook>
        <Suspense fallback={null}>
          <Figure actor={actor} />
        </Suspense>
      </HeroLook>
    </Canvas>
  )
}
