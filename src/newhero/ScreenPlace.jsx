import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { clamp } from '@/joespresso/scene/utils'
import { getTuner } from './tuner'
import { heroView } from './heroView'

const RAD = Math.PI / 180
const RP = new THREE.Vector3()
const RE = new THREE.Euler()
const RQ = new THREE.Quaternion()
const SV = new THREE.Vector3()
const SC = new THREE.Vector3()
const V0 = new THREE.Vector3()
const V1 = new THREE.Vector3()
const RM = new THREE.Matrix4()
const PM = new THREE.Matrix4()

/**
 * วางลูกที่จุดบนจอ — ค่าจากแผงจูนตามคำนำหน้า prefix: SX/SY (สัดส่วนจอ) · D (ห่างกล้องท่าพัก) · H (หนึ่งหน่วย = เท่าไรของความสูงจอ)
 * สูตรเดียวกับ ForeJigsaw: คิดจากกล้องท่าพัก (สูตร CameraRig ไม่รวมเมาส์/อินโทร) แล้ววางค้างในโลก
 * กล้องไหวตามเมาส์ ของเลื่อนแบบของในฉาก · ใช้กับกระดาษ wireframe (pp) และแฟ้มผลงาน (wf)
 */
export function ScreenPlace({ prefix, children }) {
  const g = useRef()
  useFrame((state) => {
    const o = g.current
    if (!o || !o.parent) return
    const t = getTuner()
    const cam = state.camera
    const W = Math.max(1, state.size.width)
    const H = Math.max(1, state.size.height)
    const view = heroView.on ? heroView : null
    const fit = clamp(1.62 / (view ? view.fw / view.fh : W / H), 1, t.fitMax)
    RP.set(t.camX - (fit - 1) * 2.1, t.camY, t.camZ * fit)
    RE.set(-t.pitch * RAD, 0, 0, 'YXZ')
    RQ.setFromEuler(RE)
    const inv = cam.projectionMatrixInverse
    const d = t[`${prefix}D`]
    SV.set(t[`${prefix}SX`] * 2 - 1, 1 - t[`${prefix}SY`] * 2, 0.5).applyMatrix4(inv)
    SV.multiplyScalar(-d / SV.z)
    V0.set(0, 0, 0.5).applyMatrix4(inv)
    V0.multiplyScalar(-1 / V0.z)
    V1.set(0, 2 / H, 0.5).applyMatrix4(inv)
    V1.multiplyScalar(-1 / V1.z)
    const s = t[`${prefix}H`] * H * Math.abs(V1.y - V0.y) * d
    SV.applyQuaternion(RQ).add(RP)
    RM.compose(SV, RQ, SC.setScalar(s))
    o.parent.updateWorldMatrix(true, false)
    PM.copy(o.parent.matrixWorld).invert().multiply(RM)
    PM.decompose(o.position, o.quaternion, o.scale)
  })
  return <group ref={g}>{children}</group>
}
