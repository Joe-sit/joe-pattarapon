import * as THREE from 'three'
import { HeroLights } from '@/newhero/heroLights'
import { useTuner } from '@/newhero/tuner'
import { Gloss } from '@/newhero/NewHeroScene'
import { CameraFX } from '@/newhero/CameraFX'

/** สีฟ้าของ hemisphereLight ใน hero — ด้านบนของตัวรับฟ้าสีเดียวกัน */
const HERO_SKY = '#5cb8ee'

/**
 * ไฟ + cel shading + rim ของ hero อ่านจาก tuner ตัวเดียวกับ NewHeroScene (เงื่อนไขเปิด/ปิดเหมือนกัน รวมโหมดเวกเตอร์แบน)
 * ใช้กับฉากที่เอาตัว Joe จาก hero มาเล่นเรื่องอื่น (slopstory · blindstory) — ผ้าใบต้องเป็นชุดเดียวกับ SkateStory:
 * flat (ไม่ tone map) + toneMappingExposure ของ hero + antialias ปิด (CameraFX ลบรอยหยักเอง)
 * ไม่เติมไฟหน้า/ambient เพิ่ม — เติมแล้วทุกหน้าสว่างเท่ากัน เงาหาย ทรงแบน (บทเรียนจาก SkateStory)
 */
export function HeroLook({ children }: { children: React.ReactNode }) {
  const t = useTuner()
  const flat = t.flat > 0.5
  const vec = flat && t.vector > 0.5
  const cel = vec
    ? { edge: t.vecEdge, hiEdge: t.vecHiEdge, soft: t.vecSoft, shadow: t.vecShadow, lit: t.flatLit, hi: t.vecHi, tint: t.vecTint, sat: t.vecSat }
    : flat
      ? { edge: t.flatEdge, hiEdge: t.flatHiEdge, soft: t.flatSoft, shadow: t.flatShadow, lit: t.flatLit, hi: t.flatHi, tint: t.flatTint }
      : null
  return (
    <>
      <HeroLights skyTint={HERO_SKY} />
      <Gloss on={flat || t.gloss > 0.5} rough={flat ? 1 : t.glossRough} env={flat ? t.flatEnv : t.glossEnv} cel={cel}>
        {children}
      </Gloss>
      {t.rimFx > 0.5 && (
        <CameraFX
          rim={t.rimFxInt}
          rimW={t.rimFxW}
          rimSoft={t.rimFxSoft}
          rimThresh={t.rimFxThresh}
          rimMix={t.rimFxMix}
          rimAngle={t.rimFxAngle}
          rimFall={t.rimFxFall}
          rimShade={t.rimFxShade}
          rimBack={t.rimFxBack}
          tone={t.flatTone > 0.5 ? 1 : 0}
        />
      )}
    </>
  )
}

const IK_P = new THREE.Vector3()
const IK_A = new THREE.Vector3()
const IK_B = new THREE.Vector3()
const IK_Q = new THREE.Quaternion()
const IK_QW = new THREE.Quaternion()
const IK_QP = new THREE.Quaternion()
const IK_REST = new THREE.Quaternion()

/**
 * หมุนกระดูกให้จุด from (โลก ลูกของกระดูก) ชี้ไปหา to (โลก) — หมุนในสเปซโลกแล้วแปลงกลับเป็นท่าภายในของกระดูก
 * w = น้ำหนัก (0 = ท่าเดิมของริก · 1 = เล็งเต็ม) · ใช้ทำ IK สองท่อน (ไหล่ → ศอก → มือ) ทับท่าที่ริกเขียนในเฟรมนั้น
 */
export function aimBone(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, w: number) {
  bone.getWorldPosition(IK_P)
  IK_A.copy(from).sub(IK_P).normalize()
  IK_B.copy(to).sub(IK_P).normalize()
  if (IK_A.lengthSq() < 1e-8 || IK_B.lengthSq() < 1e-8) return
  IK_Q.setFromUnitVectors(IK_A, IK_B)
  bone.getWorldQuaternion(IK_QW)
  IK_REST.copy(bone.quaternion)
  IK_QW.premultiply(IK_Q)
  if (bone.parent) bone.parent.getWorldQuaternion(IK_QP).invert()
  else IK_QP.identity()
  bone.quaternion.copy(IK_QP.multiply(IK_QW))
  if (w < 1) bone.quaternion.slerpQuaternions(IK_REST, bone.quaternion, w)
  bone.updateMatrixWorld(true)
}
