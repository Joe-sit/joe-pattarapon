import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useDisposable } from '@/joespresso/scene/utils'

/**
 * ฟุ้งขาวรอบบานพอร์ทัล (Joe 2026-12-20 "ผมต้องการใส่ฟุ้ง ๆ ขาว ๆ ไปที่ด้านหลังรอบ ๆ portal window เพื่อทำให้มันโดด")
 *
 * แผ่นหลังบานหนึ่งแผ่นต่อบาน ใหญ่กว่าบานด้านละ spread หน่วย · ความทึบไล่ออกจากขอบบานแบบเกาส์ (soft = ความฟุ้ง
 * เป็นสัดส่วนของ spread) วัดระยะจากสี่เหลี่ยมมุมมนรูปเดียวกับบาน (รัศมี 0.17 ของด้านสั้น เท่า Panel) ฟุ้งจึงล้อมุมมน
 *
 * ลำดับวาด: ถัดจากฟ้า (renderOrder −1) ก่อนของทุกชิ้น — ไม่ทดสอบ/ไม่เขียนความลึก บาน ฉากในบาน ตัวละคร วาดทับได้หมด
 * อยู่ในรอบของทึบ (ผสมสีแบบ CustomBlending ไม่ติดธง transparent) ไม่งั้นรอบโปร่งวาดทีหลังทับทุกอย่าง (ท่าเดียวกับ BgTitle)
 * อยู่ในกลุ่มเดียวกับบาน (ใน Appear) จึงโผล่ เอียง ลอยขึ้น ตามบานเองตอนอินโทร
 */

const VERT = /* glsl */ `
  uniform vec2 uSize;
  varying vec2 vP;
  void main() {
    vP = position.xy * uSize;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 0.0, 1.0);
  }
`

const FRAG = /* glsl */ `
  uniform vec2 uHalf;
  uniform float uR;
  uniform float uS;
  uniform float uAmt;
  uniform float uSoft;
  varying vec2 vP;
  float sdRoundRect(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  void main() {
    float x = max(sdRoundRect(vP, uHalf, uR), 0.0) / uS;
    float g = exp(-(x * x) / (uSoft * uSoft));
    g *= 1.0 - smoothstep(0.8, 1.0, x);
    gl_FragColor = vec4(1.0, 1.0, 1.0, uAmt * g);
  }
`

export function PanelGlow({ w, h, z = 0, spread = 4, amt = 0.8, soft = 0.45 }) {
  const res = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1)
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uSize: { value: new THREE.Vector2(1, 1) },
        uHalf: { value: new THREE.Vector2(0.5, 0.5) },
        uR: { value: 0 },
        uS: { value: 1 },
        uAmt: { value: 0.8 },
        uSoft: { value: 0.45 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    })
    return { geo, mat, list: [geo, mat] }
  }, [])
  useDisposable(res.list)
  useLayoutEffect(() => {
    const u = res.mat.uniforms
    const s = Math.max(0.01, spread)
    u.uSize.value.set(w + 2 * s, h + 2 * s)
    u.uHalf.value.set(w / 2, h / 2)
    u.uR.value = Math.min(w, h) * 0.17
    u.uS.value = s
    u.uAmt.value = amt
    u.uSoft.value = Math.max(0.05, soft)
  }, [res, w, h, spread, amt, soft])
  return <mesh geometry={res.geo} material={res.mat} position={[0, 0, z]} renderOrder={-0.5} frustumCulled={false} />
}
