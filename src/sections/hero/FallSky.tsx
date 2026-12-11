import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { worksUI } from './workMotion'
import { PIX_SKY_GLSL, pixSkyTime } from '@/newhero/pixelSky'
import { getTuner } from '@/newhero/tuner'
import { BEAT } from '@/sections/skystory/beats'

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
/** hour = เวลาของฟ้า (ชั่วโมง, เกิน 24 = เช้าวันถัดไป) — ดู storyHour */
export type FallPose = { on: boolean; iso: number; fall: number; prog: number; lift: number; hour: number }

/**
 * ── ฟ้าตามเวลา (Joe 2026-12-07: "research design เอาเป็น sunset และพอ code เป็น night" แบบ agentes.chat ที่ให้ไปศึกษา) ──
 * โครงเดียวกับฟ้าของ agentes (ไปดูซ้ำ 2026-12-07 — รอบแรกไล่ส้มทั้งครึ่งล่าง ไม่เหมือน):
 *   · จานสีหกจุดผูกกับชั่วโมง ไล่ระหว่างคีย์ด้วย smoothstep · ไล่สีในค่า sRGB
 *   · แต่ละแถวใช้แค่ช่วง 0.1 → 0.72 ของจานสี (โค้ง t^1.5) + คลื่นนุ่มตามแนวนอน — ฟ้าส่วนใหญ่เป็นโทนบน
 *     สีอุ่นปลายจานสีขึ้นเฉพาะรอบดวงอาทิตย์ (แสงเรือง = ดันตำแหน่งบนจานสีขึ้น ไม่ใช่บวกสีทับ)
 *   · dither Bayer 4×4 สลับระหว่างสองสีที่ติดกันในจานสี (grain 0.45) — ลายตารางชัดแบบของเขา
 *   · ดวงอาทิตย์/ดวงจันทร์ดวงใหญ่ ขอบคมเป็นพิกเซล รัศมี 5% ของด้านสั้น · ดาวจุดเดียว (บางดวงมีกากบาท) กะพริบ · เมฆหายตอนดึก
 * สีจานตั้งเองให้เข้ากับฟ้าน้ำเงินของเรา · กลางวัน (tod 0) = ฟ้าเดิมเป๊ะ ต่อกับ hero/ฟ้าของ section ไม่เห็นรอย
 */
const SKY_DAY = ['#2c70d8', '#357ce5', '#4b90f0', '#6eaaf8', '#94c2f8', '#a8cefc']
const SKY_SUNSET = ['#122a55', '#22497f', '#4373a6', '#cf9c76', '#f4a463', '#fcd492']
const SKY_DUSK = ['#0a1634', '#12244b', '#1b3663', '#2a4b72', '#566c84', '#bd8662']
const SKY_NIGHT = ['#050a1e', '#09122c', '#0f1d3e', '#15284f', '#1d3461', '#2a4376']
const SKY_DAWN = ['#162b54', '#2b538e', '#6090c2', '#d2c1a8', '#f7c794', '#fde8cd']
const sRGB = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}
const SKY_KEYS = (
  [
    [15, SKY_DAY],
    [18.3, SKY_SUNSET],
    [20, SKY_DUSK],
    [22.2, SKY_NIGHT],
    [28.6, SKY_NIGHT],
    [30.4, SKY_DAWN],
    [32.2, SKY_DAY],
  ] as const
).map(([h, hex]) => [h, hex.map(sRGB)] as const)
/** ดวงอาทิตย์ + แสงเรืองรอบดวง — ปิด (Joe 2026-12-07) · เปิดกลับ = true */
const SUN = false
const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** ชั่วโมงของฟ้าตามจังหวะเรื่อง (sv2 ตาราง BEAT): กลางวัน → Research/Design ตะวันตก → Code กลางคืน → จบบทกลับเช้า */
export function storyHour(sv2: number) {
  const s0 = BEAT.study[0]
  const c0 = BEAT.code[0]
  const c1 = c0 + BEAT.code[1]
  if (sv2 < s0 - 0.3) return 12
  if (sv2 < c0) return 12 + (18.3 - 12) * ss(s0 - 0.3, s0 + 0.1, sv2)
  if (sv2 < c1) return 18.3 + (23 - 18.3) * ss(c0, c0 + 0.22, sv2)
  return 23 + (32.2 - 23) * ss(c1, c1 + 0.4, sv2)
}
/** สถานะฟ้าของชั่วโมงหนึ่ง — เขียนลง uniform ตรง ๆ (ไม่สร้างออบเจกต์ต่อเฟรม) · สูตรตำแหน่ง/ขนาดดวง ดาว ตามที่ศึกษาจาก agentes */
function writeTod(u: Record<string, THREE.IUniform>, hour: number) {
  const pal = u.uPal.value as THREE.Vector3[]
  const k0 = SKY_KEYS[0]
  const kN = SKY_KEYS[SKY_KEYS.length - 1]
  if (hour <= k0[0]) pal.forEach((c, i) => c.copy(k0[1][i]))
  else if (hour >= kN[0]) pal.forEach((c, i) => c.copy(kN[1][i]))
  else
    for (let k = 0; k < SKY_KEYS.length - 1; k++) {
      const [ha, ca] = SKY_KEYS[k]
      const [hb, cb] = SKY_KEYS[k + 1]
      if (hour >= ha && hour <= hb) {
        const t = ss(0, 1, (hour - ha) / (hb - ha))
        pal.forEach((c, i) => c.copy(ca[i]).lerp(cb[i], t))
        break
      }
    }
  /* น้ำหนักฟ้าตามเวลา: 0 = ฟ้าเดิม (กลางวัน) · เริ่มหลังบ่ายสาม กลับเป็นฟ้าเดิมตอนสาย */
  u.uTod.value = hour <= 24 ? ss(15, 18.3, hour) : 1 - ss(30.4, 32.2, hour)
  /* ดาว (ค่ำ 19.4 → 21.2 · เช้า 28.6 → 30.2) */
  const night = hour > 24 ? 1 - ss(28.6, 30.2, hour) : ss(19.4, 21.2, hour)
  u.uNight.value = night
  /* ดวง: อาทิตย์โค้ง 6 → 19.4 น. · จันทร์มุมขวาบน 21.2 น. → ตีห้าครึ่ง · อาทิตย์ขึ้นกลางจอ · ช่วงพลบไม่มีดวง */
  const body = u.uBody.value as THREE.Vector4
  const col = u.uBodyCol.value as THREE.Vector3
  let sun = false
  if (hour > 31.2 || (hour >= 19.4 && hour <= 21.2) || hour <= 5.6) body.set(0, 0, 0, 0)
  else if (hour > 29.4) {
    sun = true
    body.set(0.5, Math.max(0.62, 1.02 - (hour - 29.4) * 0.18), 1, 0.42)
  } else if (hour > 24) body.set(0.84, 0.16, 1, 0.16)
  else if (hour > 21.2) body.set(0.84 - (hour - 21.2) * 0.02, 0.16, 1, 0.16)
  else {
    sun = true
    const n = (hour - 6) / 13
    /* โค้งเดียวกับ agentes แต่ขอบฟ้าต่ำลง (0.32 → 0.6): คำใหญ่ของบทกว้างเต็มจอที่ระดับ 28% — ที่ระดับเดิมดวงหลบหลังคำ ตอนเย็นจึงอยู่ข้างเครื่อง */
    body.set(0.06 + 0.88 * n, 0.6 - Math.sin(Math.PI * Math.min(1, Math.max(0, n))) * 0.4, 1, 0.42)
  }
  const eve = hour > 24 ? 1 : ss(16.5, 18.8, hour) + (1 - ss(6.6, 8.2, hour))
  if (sun) col.set(1, eve > 0.5 ? 222 / 255 : 250 / 255, eve > 0.5 ? 170 / 255 : 232 / 255)
  else col.set(238 / 255, 242 / 255, 1)
  /* ไม่มีดวงอาทิตย์ (Joe 2026-12-07 "ไม่เอาดวงอาทิตย์") — ถอดทั้งดวงและแสงเรือง ฟ้าเย็นเหลือแค่ไล่สีของจาน · ดวงจันทร์ยังอยู่ */
  if (sun && !SUN) body.z = 0
}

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
  /* ฟ้าตามเวลา (writeTod): น้ำหนัก · จานสีหกจุด (sRGB) · ดาว/กลางคืน · ดวง (x, y จากบน, มี, แรงเรือง) · สีดวง */
  uniform float uTod;
  uniform vec3 uPal[6];
  uniform float uNight;
  uniform vec4 uBody;
  uniform vec3 uBodyCol;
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
  /* สีบนจานสี: ตำแหน่ง u (0..1) แบ่งห้าช่วง · jit = dither Bayer ที่เลื่อนตำแหน่งในช่วง (สลับระหว่างสองสีที่ติดกัน) */
  vec3 palAt(float u, float jit) {
    float d = clamp(u, 0.0, 1.0) * 5.0;
    float k = min(floor(d), 4.0);
    float m = clamp(d - k + jit, 0.0, 1.0);
    vec3 a = uPal[0];
    vec3 b = uPal[1];
    if (k > 0.5) { a = uPal[1]; b = uPal[2]; }
    if (k > 1.5) { a = uPal[2]; b = uPal[3]; }
    if (k > 2.5) { a = uPal[3]; b = uPal[4]; }
    if (k > 3.5) { a = uPal[4]; b = uPal[5]; }
    return mix(a, b, floor(m * 256.0 + 0.5) / 256.0);
  }
  /* ดาวของช่องหนึ่ง: x = มีดาว · y = ดวงใหญ่ (มีกากบาท) · z = เฟสกะพริบ — สุ่มคงที่ ราวหนึ่งดวงต่อ 900 ช่อง ในเจ็ดสิบเปอร์เซ็นต์บน */
  vec3 starAt(vec2 c, float rows) {
    float on = step(0.9984, ps_hash(c * 1.37 + 0.5)) * step(c.y / rows, 0.7);
    return vec3(on, step(ps_hash(c + 9.1), 0.06), ps_hash(c + 3.3) * 6.2832);
  }

  void main() {
    /* ช่องพิกเซล (x ขวา y ลง จากมุมซ้ายบน) — คิดทุกอย่างที่กลางช่อง ขอบภูเขา/เมฆจึงเป็นขั้นบันไดพิกเซล */
    /* uLift = ฉากถูกยกลง (px บัฟเฟอร์) — ช่องเลื่อนตาม ทั้งฟ้า เมฆ ภูเขาไปด้วยกัน (เดิมเลื่อนทั้งแผ่น) */
    vec2 cell = floor(vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y - uLift) / uPx);
    vec2 cc = (cell + 0.5) * uPx;
    vec2 uv = vec2(cc.x / uRes.x, 1.0 - cc.y / uRes.y);
    /* พื้นฟ้า: ทึบตาม uIn (ขึ้นทับฟ้าไล่สีของ section) · ยามเย็นถอดออก ฉากเย็นใช้ฟ้าของมันเอง */
    float skyA = smoothstep(0.0, 0.35, uIn) * (1.0 - uDusk);
    /* สะสมแบบ premultiplied — ผสมจากดำตรง ๆ ทำให้ขอบเมฆที่จางเป็นคราบเทา */
    vec3 sky = ps_sky(cell, uPx, uRes.y, uSkyT, vec2(0.0), uDith);
    /* ── ฟ้าตามเวลา (โครงแบบ agentes — ดู writeTod) ── */
    vec2 G = uRes / uPx;
    if (uTod > 0.001) {
      float t = cell.y / G.y;
      float xf = cell.x / G.x;
      /* แถวใช้แค่ 0.1 → 0.72 ของจานสี + คลื่นนุ่มตามแนวนอน */
      float idx = 0.1 + 0.62 * pow(max(t, 0.0), 1.5);
      idx += 0.06 * sin(xf * 3.1 + uTime * 0.07) * cos(t * 2.3 - uTime * 0.05);
      /* แสงเรืองของดวง = ดันตำแหน่งบนจานสีขึ้น (ส้มทองรอบอาทิตย์ · ฟ้าจางรอบจันทร์) */
      if (uBody.z > 0.5) {
        float gx = (xf - uBody.x) * (G.x / G.y);
        float gy = t - uBody.y;
        idx += uBody.w * exp(-gx * gx / 0.05) * exp(-gy * gy / 0.05);
      }
      vec3 tv = palAt(idx, (ps_bayer4(cell) - 0.5) * 0.9);
      /* ดาว: จุดเดียว (ดวงใหญ่มีกากบาท 45%) กะพริบคนละจังหวะ */
      if (uNight > 0.001) {
        vec3 st = starAt(cell, G.y);
        float sa = st.x * uNight * (0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 1.3 + st.z)));
        for (int i = 0; i < 4; i++) {
          vec2 o = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) : i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
          vec3 nb = starAt(cell + o, G.y);
          sa = max(sa, nb.x * nb.y * 0.45 * uNight * (0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 1.3 + nb.z))));
        }
        tv = mix(tv, vec3(232.0, 240.0, 255.0) / 255.0, sa);
      }
      /* ดวงอาทิตย์/จันทร์: วงทึบขอบคมเป็นพิกเซล รัศมี 5% ของด้านสั้น (อย่างน้อย 6 ช่อง) · ขอบนอกสุดโปร่ง 45% */
      if (uBody.z > 0.5) {
        float e = max(6.0, floor(min(G.x, G.y) * 0.05 + 0.5));
        float o = length(cell - floor(uBody.xy * G + 0.5));
        tv = mix(tv, uBodyCol, o <= e - 0.5 ? 1.0 : o <= e + 0.6 ? 0.45 : 0.0);
      }
      sky = mix(sky, tv, uTod);
    }
    float warm = uTod * (1.0 - uNight);
    vec3 pm = sky * skyA;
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
        base = mix(base, mix(vec3(0.62, 0.56, 0.62), vec3(0.36, 0.3, 0.42), fi / 2.0), max(uDusk, warm * 0.8));
        base = mix(base, mix(vec3(0.1, 0.14, 0.27), vec3(0.05, 0.07, 0.16), fi / 2.0), uNight);
        float a = 0.6 + fi * 0.2;
        /* หิมะ: จุดขาวหนาแน่นใกล้สัน บางลงตามความลึก — เฉพาะยอดที่สูงพอ */
        float snow = smoothstep(0.075, 0.0, h - uv.y) * smoothstep(top - amp * 0.55, top, h);
        /* หิมะกับไอหมอกตีนเขาเป็นเนื้อนุ่มแบบเมฆ ไม่ใช่จุด — ฉากหลังเงียบ */
        float d = smoothstep(0.0, 0.7, snow) * 0.85;
        d = max(d, smoothstep(h - 0.12, h - 0.34, uv.y) * 0.35);
        float am = a + (1.0 - a) * d;
        vec3 snowC = mix(mix(vec3(0.96, 0.98, 1.0), vec3(1.0, 0.82, 0.62), max(uDusk, warm)), vec3(0.42, 0.5, 0.68), uNight);
        pm = mix(base, snowC, d) * am + pm * (1.0 - am);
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
      /* ฟ้าตามเวลา: เมฆขาวล้วนแบบ agentes · หายตอนดึก (ทึบตาม 1 − ดาว ตั้งแต่ 0.3 ขึ้นไป) */
      c = mix(c, vec3(1.0), uTod);
      float a = cl.a * smoothstep(0.0, 0.35, uIn) * smoothstep(0.3, 1.0, 1.0 - uNight);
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
        uniforms: { uFall: { value: 0 }, uProg: { value: 0 }, uIn: { value: 0 }, uAspect: { value: 1 }, uPx: { value: 3 }, uRes: { value: new THREE.Vector2(1, 1) }, uLift: { value: 0 }, uDpr: { value: 1 }, uTime: { value: 0 }, uSkyT: { value: 0 }, uDith: { value: 1 }, uDusk: { value: 0 }, uTod: { value: 0 }, uPal: { value: SKY_DAY.map(sRGB) }, uNight: { value: 0 }, uBody: { value: new THREE.Vector4() }, uBodyCol: { value: new THREE.Vector3(1, 1, 1) } },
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
    writeTod(u, p.hour)
    invalidate()
  })

  return <mesh ref={mesh} geometry={geo} material={mat} renderOrder={-10} visible={false} />
}
