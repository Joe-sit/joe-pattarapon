import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { worksUI } from './workMotion'
import { PIX_SKY_GLSL, pixSkyTime } from '@/newhero/pixelSky'
import { getTuner } from '@/newhero/tuner'

/**
 * ฉากหลังของเวทีไอโซ: กำลังร่วงลงจากฟ้า — ภาษาภาพเดียวกับฟ้าของ hero (ฟ้าพิกเซล dither ดู newhero/pixelSky)
 *
 *   เมฆ    ก้อนพิกเซลแบบ agentes.chat (ps_clouds) ลอยไปทางขวาช้า ๆ · ร่วงลง = ก้อนเลื่อนขึ้น (ก้อนเล็กไกล ช้ากว่า)
 *   ภูเขา  ทิวเขาไกลสามชั้น (ridged noise) สีจมไปทางฟ้า ยอดพิมพ์จุดขาวเป็นหิมะ — โผล่จากขอบล่าง
 *          สูงขึ้นตามที่ร่วงลง (ชั้นใกล้ขึ้นมาก ชั้นไกลขึ้นน้อย)
 *
 * แผ่นเต็มจอแผ่นเดียว (หนึ่ง draw call) วาดหลังสุด
 *
 * ฟ้าพิกเซล dither แบบ hero (Joe 2026-12-05: "update sky ตามแบบ agentes.chat") — พื้นฟ้าสูตรเดียวกับ hero
 * (newhero/pixelSky) ทึบเต็มจอ ขึ้นตาม uIn ทับฟ้าไล่สีของ section · ทุกอย่างคิดเป็นช่องพิกเซล uPx จากมุมซ้ายบน
 * (ตารางเดียวกับฟ้าของ hero) · เมฆเป็นช่องขาวตัดด้วย Bayer 4×4 แทนจุดครึ่งโทน
 */
export type FallPose = { on: boolean; iso: number; fall: number; prog: number; lift: number }

const Z = -5000

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const FRAG = /* glsl */ `
  uniform float uFall;
  uniform float uProg;
  uniform float uIn;
  uniform float uAspect;
  uniform float uPx;
  uniform vec2 uRes;
  uniform float uLift;
  uniform float uDpr;
  uniform float uTime;
  uniform float uSkyT;
  uniform float uDith;
  /* ยามเย็น (Selected Work): เมฆอมพีชทอง ภูเขาม่วงหม่น หิมะอมส้ม */
  uniform float uDusk;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 w = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);
  }
  /* สันเขาแหลม: 1 − |2n − 1| ยกกำลังสอง → ยอดคม หุบมน */
  float ridge(float x, float seed) {
    float h = 0.0, a = 0.55, f = 1.0;
    for (int i = 0; i < 4; i++) {
      float n = 1.0 - abs(2.0 * vnoise(vec2(x * f + seed, seed)) - 1.0);
      h += a * pow(n, i == 0 ? 3.0 : 2.0);
      f *= 2.1;
      a *= 0.45;
    }
    return h;
  }
${PIX_SKY_GLSL}

  void main() {
    /* ช่องพิกเซล (x ขวา y ลง จากมุมซ้ายบน) — คิดทุกอย่างที่กลางช่อง ขอบภูเขา/เมฆจึงเป็นขั้นบันไดพิกเซล */
    /* uLift = ฉากถูกยกลง (px บัฟเฟอร์) — ช่องเลื่อนตาม ทั้งฟ้า เมฆ ภูเขาไปด้วยกัน (เดิมเลื่อนทั้งแผ่น) */
    vec2 cell = floor(vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y - uLift) / uPx);
    vec2 cc = (cell + 0.5) * uPx;
    vec2 uv = vec2(cc.x / uRes.x, 1.0 - cc.y / uRes.y);
    /* พื้นฟ้า: ทึบตาม uIn (ขึ้นทับฟ้าไล่สีของ section) · ยามเย็นถอดออก ฉากเย็นใช้ฟ้าของมันเอง */
    float skyA = smoothstep(0.0, 0.35, uIn) * (1.0 - uDusk);
    /* สะสมแบบ premultiplied — ผสมจากดำตรง ๆ ทำให้ขอบเมฆที่จางเป็นคราบเทา */
    vec3 pm = ps_sky(cell, uPx, uRes.y, uSkyT, vec2(0.0), uDith) * skyA;
    float alpha = skyA;

    /* ── ภูเขา (ไกลไปใกล้ ชั้นใกล้ทับ) ── */
    /* ข้ามทั้งภูเขาเหนือยอดสูงสุดที่เป็นไปได้ (ยอดชั้นไกล + แอมพลิจูด) — ครึ่งบนจอไม่ต้องคิด ridge 12 ครั้ง */
    for (int i = 0; i < 3; i++) {
      if (uv.y > mix(-0.08, 0.30, uProg) + 0.2) break;
      float fi = float(i);
      float top = mix(-0.08, 0.30 - fi * 0.075, uProg);
      float amp = 0.2 - fi * 0.03;
      float h = top - amp + amp * ridge(uv.x * uAspect * (1.15 + fi * 0.45), 3.7 + fi * 11.0) * 1.35;
      if (uv.y < h) {
        /* ไกล = จางไปทางฟ้า · ใกล้ = น้ำเงินเข้มขึ้นนิด */
        vec3 base = mix(vec3(0.56, 0.73, 0.98), vec3(0.27, 0.48, 0.88), fi / 2.0);
        base = mix(base, mix(vec3(0.62, 0.56, 0.62), vec3(0.36, 0.3, 0.42), fi / 2.0), uDusk);
        float a = 0.6 + fi * 0.2;
        /* หิมะ: จุดขาวหนาแน่นใกล้สัน บางลงตามความลึก — เฉพาะยอดที่สูงพอ */
        float snow = smoothstep(0.075, 0.0, h - uv.y) * smoothstep(top - amp * 0.55, top, h);
        /* หิมะกับไอหมอกตีนเขาเป็นเนื้อนุ่มแบบเมฆ ไม่ใช่จุด — ฉากหลังเงียบ */
        float d = smoothstep(0.0, 0.7, snow) * 0.85;
        d = max(d, smoothstep(h - 0.12, h - 0.34, uv.y) * 0.35);
        float am = a + (1.0 - a) * d;
        pm = mix(base, mix(vec3(0.96, 0.98, 1.0), vec3(1.0, 0.82, 0.62), uDusk), d) * am + pm * (1.0 - am);
        alpha = am + alpha * (1.0 - am);
      }
    }

    /**
     * ── เมฆก้อนพิกเซลแบบ agentes (newhero/pixelSky: ps_clouds) — ชุดเดียวกับพื้นฟ้าของ section (components/PixelSkyLayer)
     * เวลาเดียวกัน ตำแหน่งเดียวกัน ตอนขึ้นทับจึงไม่เห็นรอยต่อ · ร่วงลง = ก้อนเลื่อนขึ้นตาม uFall ──
     */
    vec2 ccs = cc / uDpr;
    vec4 cl = ps_clouds(ccs, cell, uRes / uDpr, uTime, uFall * uRes.y / uDpr * 0.9);
    if (cl.a > 0.0) {
      /* เย็น: ท้องเมฆอมเทาม่วง ยอดเมฆรับแดดทอง */
      vec3 c = mix(cl.rgb, mix(vec3(0.72, 0.62, 0.62), vec3(1.0, 0.84, 0.64), cl.r), uDusk);
      float a = cl.a * smoothstep(0.0, 0.35, uIn);
      pm = c * a + pm * (1.0 - a);
      alpha = a + alpha * (1.0 - a);
    }

    if (alpha < 0.003) discard;
    gl_FragColor = vec4(pm / alpha, alpha);
  }
`

export function FallSky({ pose }: { pose: React.RefObject<FallPose> }) {
  const { size, invalidate, viewport } = useThree()
  const mesh = useRef<THREE.Mesh>(null)
  const drift = useRef(0)
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: { uFall: { value: 0 }, uProg: { value: 0 }, uIn: { value: 0 }, uAspect: { value: 1 }, uPx: { value: 3 }, uRes: { value: new THREE.Vector2(1, 1) }, uLift: { value: 0 }, uDpr: { value: 1 }, uTime: { value: 0 }, uSkyT: { value: 0 }, uDith: { value: 1 }, uDusk: { value: 0 } },
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  )
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), [])
  useEffect(
    () => () => {
      mat.dispose()
      geo.dispose()
    },
    [mat, geo],
  )

  useFrame((_, dt) => {
    const p = pose.current
    const m = mesh.current
    if (!p || !m) return
    /* พื้นดำของวง Selected Work บังเต็มจอ = ไม่ต้องวาดฟ้า (shader เต็มจอทุกเฟรมเปล่า ๆ) */
    const on = p.on && p.iso > 0.001 && worksUI.dark < 0.999
    m.visible = on
    if (!on) {
      /* ซ่อนเพราะพื้นดำบัง ≠ ออกจากบท — เก็บระยะร่วงไว้ ฟ้ากลับมาไม่กระโดด */
      if (!(p.on && p.iso > 0.001)) drift.current = 0
      return
    }
    /* ร่วงเองช้า ๆ ตามเวลา — หยุดเลื่อนก็ยังร่วง (ผูกกับ iso: ก่อนเริ่มไม่สะสม) */
    drift.current += Math.min(dt, 0.1) * 0.05 * p.iso
    const W = size.width
    const H = size.height
    m.scale.set(W, H, 1)
    /* แผ่นอยู่กับที่ (ฟ้าทึบต้องเต็มจอ ไม่เปิดช่องว่าง) — การยกฉากลง (lift) เลื่อนช่องในเชดเดอร์แทน */
    m.position.set(0, 0, Z)
    const u = mat.uniforms
    u.uFall.value = p.fall * 0.55 + drift.current
    u.uProg.value = p.prog
    u.uDusk.value = worksUI.dusk
    u.uIn.value = p.iso
    u.uAspect.value = W / H
    /* ช่องพิกเซลขนาดเดียวกับฟ้าของ hero (px CSS × dpr = px บัฟเฟอร์) · นาฬิกาแถบเมฆเดียวกับ hero */
    const t = getTuner()
    u.uPx.value = Math.max(1, t.vecPx) * viewport.dpr
    u.uRes.value.set(W * viewport.dpr, H * viewport.dpr)
    u.uLift.value = p.lift * viewport.dpr
    u.uDpr.value = viewport.dpr
    u.uTime.value = performance.now() / 1000
    u.uSkyT.value = pixSkyTime(t.skyCloudDrift)
    u.uDith.value = t.vecDither
    invalidate()
  })

  return <mesh ref={mesh} geometry={geo} material={mat} renderOrder={-10} visible={false} />
}
