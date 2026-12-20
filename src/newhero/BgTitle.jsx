import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useDisposable } from '@/joespresso/scene/utils'
import { getTuner } from './tuner'
import { introTime } from './intro'

/**
 * หัวเรื่องพื้นหลังตัวโต "UX/UI" (Joe 2026-12-20 "ทำ big bold bg title ใส่ฉากไปว่า UX/UI")
 *
 * วาดเป็นชั้นถัดจากฟ้า ก่อนของทุกชิ้น: บานพอร์ทัล ตัวละคร ของลอย จึงบังตัวอักษรเอง เหมือนชื่อบนปกนิตยสาร
 * - ลำดับวาด: ฟ้าเป็นแผ่นทึบ renderOrder −1 → แผ่นนี้ −0.5 (ยังอยู่ในรอบของทึบ ไม่ใช่รอบโปร่ง ไม่งั้นวาดทับทุกอย่าง)
 *   ไม่ทดสอบ/ไม่เขียนความลึก — ของที่วาดทีหลังทับได้หมด · ผสมสีแบบ CustomBlending ไม่ต้องติดธง transparent
 * - วางในพิกัดจอ (NDC) ตรง ๆ ใน vertex shader: กลาง uxbX/uxbY (สัดส่วนของผ้าใบ จากซ้ายบน) กว้าง uxbW ของผ้าใบ
 * - ตัวอักษร: ฟอนต์หัวเรื่องของเว็บ (Open Runde ตัวหนา — --v3-display) วาดลงแคนวาส · วาดซ้ำเมื่อฟอนต์โหลดเสร็จ
 * อินโทร: จางขึ้นพร้อมลอยขึ้น (uxbRise px) จังหวะเดียวกับของลอย (enDelay+enDur+inPropAt+uxbAt)
 */

const TEXT = 'UX/UI'
const FONT = '"Open Runde", "Mona Sans", system-ui, sans-serif'
const WEIGHT = 700
/** ขนาดตัวบนแคนวาส (px) — ผ้าใบกว้างราว 1.6k พอสำหรับจอ 2x ที่กว้างเกือบเต็มจอ */
const PX = 560
const COLOR = '#ffffff'

/** วาดคำลงแคนวาสพอดีกรอบตัวอักษร คืนอัตราส่วนกว้าง/สูง */
function paint(canvas) {
  const font = `${WEIGHT} ${PX}px ${FONT}`
  let ctx = canvas.getContext('2d')
  ctx.font = font
  const m = ctx.measureText(TEXT)
  const pad = Math.round(PX * 0.04)
  const w = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + pad * 2
  const h = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + pad * 2
  canvas.width = w
  canvas.height = h
  ctx = canvas.getContext('2d')
  ctx.font = font
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = '#ffffff'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(TEXT, pad + m.actualBoundingBoxLeft, pad + m.actualBoundingBoxAscent)
  return w / h
}

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

export function BgTitle() {
  const mesh = useRef()
  const res = useMemo(() => {
    const canvas = document.createElement('canvas')
    const aspect = { v: paint(canvas) }
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.minFilter = THREE.LinearMipmapLinearFilter
    const geo = new THREE.PlaneGeometry(1, 1)
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uCenter: { value: new THREE.Vector2() },
        uHalf: { value: new THREE.Vector2() },
        uColor: { value: new THREE.Color(COLOR) },
        uOpacity: { value: 0 },
        uFade: { value: 0 },
      },
      vertexShader: /* glsl */ `
        uniform vec2 uCenter;
        uniform vec2 uHalf;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(uCenter + position.xy * 2.0 * uHalf, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uFade;
        varying vec2 vUv;
        void main() {
          float a = texture2D(uMap, vUv).a * uOpacity * mix(1.0 - uFade, 1.0, vUv.y);
          gl_FragColor = vec4(uColor, a);
          #include <colorspace_fragment>
        }
      `,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    })
    return { canvas, aspect, list: [tex, geo, mat], tex, geo, mat }
  }, [])
  useDisposable(res.list)

  /* ฟอนต์ของเว็บอาจยังไม่พร้อมตอนวาดครั้งแรก — รอแล้ววาดซ้ำ */
  useEffect(() => {
    let live = true
    document.fonts
      ?.load(`${WEIGHT} ${PX}px "Open Runde"`)
      .then(() => {
        if (!live) return
        res.aspect.v = paint(res.canvas)
        res.tex.dispose()
        res.tex.needsUpdate = true
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [res])

  useFrame((state) => {
    const t = getTuner()
    const u = res.mat.uniforms
    const W = Math.max(1, state.size.width)
    const H = Math.max(1, state.size.height)
    const it = t.intro > 0.5 ? introTime() : 1e4
    const k = it < 0 ? 0 : smooth((it - (t.enDelay + t.enDur + t.inPropAt + t.uxbAt)) / Math.max(0.05, t.uxbDur))
    /* กว้างเป็นสัดส่วนของผ้าใบ สูงตามอัตราส่วนของคำ (แปลงเป็น NDC ทั้งสองแกน) */
    const hw = t.uxbW
    const hh = ((t.uxbW * W) / res.aspect.v / H)
    u.uHalf.value.set(hw, hh)
    u.uCenter.value.set(t.uxbX * 2 - 1, 1 - t.uxbY * 2 - ((1 - k) * t.uxbRise * 2) / H)
    u.uOpacity.value = t.uxbOpacity * k
    u.uFade.value = t.uxbFade
  })

  return <mesh ref={mesh} geometry={res.geo} material={res.mat} renderOrder={-0.5} frustumCulled={false} />
}
