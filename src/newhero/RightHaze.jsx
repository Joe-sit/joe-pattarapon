import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useDisposable } from '@/joespresso/scene/utils'
import { getTuner } from './tuner'
import { heroView } from './heroView'

/**
 * ฝั่งขวาของ hero: ฟุ้งขาว + ลายเส้นตารางแบบพิมพ์เขียวจาง ๆ
 * (Joe 2026-12-20 "ฝั่งขวาผมต้องการให้ฟุ้ง ๆ สีขาว แล้วมี subtile bg pattern blueprint line")
 *
 * แผ่นเต็มผ้าใบชั้นเดียว วาดถัดจากฟ้า (renderOrder −0.8 · ฟ้า −1 · ฟุ้งรอบบาน −0.5) ของทุกชิ้นทับได้
 * ไม่ทดสอบ/ไม่เขียนความลึก ผสมสีแบบ CustomBlending ในรอบของทึบ (ท่าเดียวกับ BgTitle / PanelGlow)
 * - ฟุ้ง: ไล่จาก rhX0 (ใส) ถึง rhX1 (ขาวเต็ม rhAmt) ตามแนวนอน · จางออกก่อนถึงแถบเมนูด้านบน (rhTop) ตัวหนังสือขาวของเมนูจึงยังอยู่บนฟ้า
 * - ตาราง: เส้นบางทุก rhCell px (CSS) เส้นหลักทุก 4 ช่อง สีน้ำเงินของเว็บ (--v3-blue) ความเข้ม rhLine อยู่ในเขตฟุ้งเดียวกัน
 * ตัดมุมมนตามการ์ดแบบเดียวกับฟ้า (uClip/uClipR)
 */

const LINE = '#265ada'

const VERT = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
  }
`

const FRAG = /* glsl */ `
  uniform vec2 uRes;
  uniform float uDpr;
  uniform vec4 uClip;
  uniform float uClipR;
  uniform float uX0;
  uniform float uX1;
  uniform float uTop;
  uniform float uAmt;
  uniform float uLine;
  uniform float uCell;
  uniform vec3 uLineCol;
  void main() {
    if (uClipR >= 0.0) {
      vec2 hb = uClip.zw * 0.5;
      vec2 p = abs(gl_FragCoord.xy - (uClip.xy + hb));
      vec2 b = hb - uClipR;
      if (length(max(p - b, 0.0)) - uClipR > 0.0) discard;
    }
    vec2 uv = gl_FragCoord.xy / uRes;
    float m = smoothstep(uX0, uX1, uv.x) * (1.0 - smoothstep(uTop, uTop + 0.14, uv.y));
    vec2 px = gl_FragCoord.xy / uDpr;
    vec2 f = abs(fract(px / uCell + 0.5) - 0.5) * uCell;
    float minor = 1.0 - smoothstep(0.0, 1.0, min(f.x, f.y));
    float big = uCell * 4.0;
    vec2 F = abs(fract(px / big + 0.5) - 0.5) * big;
    float major = 1.0 - smoothstep(0.2, 1.3, min(F.x, F.y));
    float line = max(minor * 0.5, major) * uLine * m;
    float haze = uAmt * m;
    float a = line + haze * (1.0 - line);
    vec3 col = (uLineCol * line + vec3(1.0) * haze * (1.0 - line)) / max(a, 1e-4);
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }
`

const RES = new THREE.Vector2()

export function RightHaze() {
  const res = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1)
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uRes: { value: new THREE.Vector2(1, 1) },
        uDpr: { value: 1 },
        uClip: { value: new THREE.Vector4(0, 0, 1, 1) },
        uClipR: { value: -1 },
        uX0: { value: 0.58 },
        uX1: { value: 0.95 },
        uTop: { value: 0.76 },
        uAmt: { value: 0.85 },
        uLine: { value: 0.22 },
        uCell: { value: 44 },
        uLineCol: { value: new THREE.Color(LINE) },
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
  useFrame(({ gl }) => {
    const t = getTuner()
    const u = res.mat.uniforms
    const k = gl.getPixelRatio()
    const H = gl.domElement.clientHeight
    gl.getDrawingBufferSize(RES)
    u.uRes.value.copy(RES)
    u.uDpr.value = RES.y / Math.max(1, H)
    u.uClip.value.set(heroView.x * k, (H - heroView.y - heroView.h) * k, heroView.w * k, heroView.h * k)
    u.uClipR.value = heroView.on ? heroView.r * k : -1
    u.uX0.value = t.rhX0
    u.uX1.value = Math.max(t.rhX0 + 0.01, t.rhX1)
    u.uTop.value = t.rhTop
    u.uAmt.value = t.rhAmt
    u.uLine.value = t.rhLine
    u.uCell.value = Math.max(8, t.rhCell)
  })
  return <mesh geometry={res.geo} material={res.mat} renderOrder={-0.8} frustumCulled={false} />
}
