import * as THREE from 'three'

/**
 * ฟ้าพิกเซล dither (ref agentes.chat) — สูตรเดียว ใช้สองที่: ฟ้าของฉาก hero (Backdrop ใน NewHeroScene)
 * กับฟ้าของด่านโหลด (components/BlobReveal)
 *
 * ทำไมต้องแชร์: ตอนเปิดฉาก ด่านโหลดเผยฟ้าของมันก่อน แล้วฉากจริงไหลออกจากปากบานทับลงไป ถ้าสองที่วาดฟ้า
 * คนละสูตร จะเห็นฟ้าสองชั้นซ้อนกัน (Joe 2026-12-05: "appear sky มันต้องมีแค่ชั้นเดียว") — ที่นี่สองที่
 * ได้พิกเซลเดียวกันเป๊ะ: ช่องนับเป็น px ของ CSS จากมุมซ้ายบนของแคนวาส (ไม่ขึ้นกับความละเอียดบัฟเฟอร์)
 * และเวลาของแถบเมฆมาจากนาฬิกาของหน้า (performance.now) ไม่ใช่นาฬิกาของแต่ละแคนวาส
 *
 * ผลของ ps_sky เป็นค่าแบบ sRGB (0..1) — ผู้เรียกบวกของตัวเอง (ดาว รอยเมาส์) แล้วแปลงเป็นเชิงเส้นเอง
 */
export const PIX_SKY_HEX = ['#2c70d8', '#3880e8', '#60a0f8', '#90c0f8', '#a8cefc']

const lin = (hex) => {
  const c = new THREE.Color(hex)
  return `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`
}

export const PIX_SKY_GLSL = /* glsl */ `
float ps_hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float ps_vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 w = f * f * (3.0 - 2.0 * f);
  return mix(mix(ps_hash(i), ps_hash(i + vec2(1.0, 0.0)), w.x), mix(ps_hash(i + vec2(0.0, 1.0)), ps_hash(i + vec2(1.0, 1.0)), w.x), w.y);
}
/* fbm สองชั้น (ก้อนนุ่ม) — ปรับผลรวมให้เท่าของห้าชั้น เหมือนเมฆจุดเดิม */
float ps_fbm2(vec2 p) {
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  float v = 0.5 * ps_vnoise(p);
  p = rot * p * 2.03 + 7.13;
  v += 0.25 * ps_vnoise(p);
  return v * (0.969 / 0.75);
}
/* Bayer 4×4 (0..1) — ลำดับ dither คงที่ต่อช่อง ลายจึงเป็นตารางเรียบร้อยแบบแบบ */
float ps_bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float ps_bayer4(vec2 a) { return ps_bayer2(0.5 * a) * 0.25 + ps_bayer2(a); }
/* ไล่ห้าจุดสี (0 บน → 1 ล่าง) ค่าเชิงเส้น */
vec3 ps_ramp(float f) {
  f = clamp(f, 0.0, 1.0);
  vec3 c = mix(${lin(PIX_SKY_HEX[0])}, ${lin(PIX_SKY_HEX[1])}, smoothstep(0.0, 0.296, f));
  c = mix(c, ${lin(PIX_SKY_HEX[2])}, smoothstep(0.296, 0.616, f));
  c = mix(c, ${lin(PIX_SKY_HEX[3])}, smoothstep(0.616, 0.866, f));
  return mix(c, ${lin(PIX_SKY_HEX[4])}, smoothstep(0.866, 1.0, f));
}
/* ขอบแถบเมฆ: เส้นโค้งตามแนวนอน (ไซน์ยาวสองลูก + noise นุ่ม) เลื่อนช้า ๆ — คืนความสูง (0 บน) */
float ps_bank(float x, float base, float amp, float k, float t) {
  float w = sin(x * 2.1 * k + k * 3.7 + t) * 0.55 + sin(x * 4.3 * k - k * 1.3 - t * 0.6) * 0.25;
  w += (ps_vnoise(vec2(x * 3.0 * k + t * 0.5, k * 9.1)) - 0.5) * 0.9;
  return base + amp * w;
}
/**
 * สีฟ้าของช่องหนึ่ง (ค่าแบบ sRGB) — cell = ดัชนีช่อง (x ขวา, y ลง จากมุมซ้ายบนของแคนวาส)
 * px = ขนาดช่อง (px CSS) · H = ความสูงแคนวาส (px CSS) · T = เวลาของแถบเมฆ · par = parallax (−1..1)
 * dith = ตัวคูณความแรงลาย
 */
vec3 ps_sky(vec2 cell, float px, float H, float T, vec2 par, float dith) {
  vec2 c = (cell + 0.5) * px;
  float h = c.y / H;
  float x = c.x / H;
  float tt = T * 6.0;
  float lift = 0.0;
  lift += step(ps_bank(x - par.x * 0.012, 0.3 + par.y * 0.004, 0.05, 0.6, tt), h);
  lift += step(ps_bank(x - par.x * 0.03, 0.47 + par.y * 0.01, 0.06, 0.8, -tt * 0.8), h);
  lift += step(ps_bank(x - par.x * 0.055, 0.64 + par.y * 0.018, 0.07, 1.0, tt * 0.7), h);
  lift += step(ps_bank(x - par.x * 0.09, 0.8 + par.y * 0.028, 0.1, 1.5, -tt * 0.5), h) * 1.5;
  float f = h * 0.86 - 0.02 + lift * 0.035;
  float dn = smoothstep(0.42, 0.72, ps_fbm2(vec2(x * 1.3 + tt * 0.25 - par.x * 0.04, h * 3.4 + par.y * 0.03)));
  vec3 vs = pow(ps_ramp(f), vec3(1.0 / 2.2));
  vs += dn * 0.035;
  float amp = (0.012 + 0.06 * dn + 0.013 * lift) * dith;
  return vs + (ps_bayer4(cell) - 0.5) * amp;
}
/* เชิงเส้น → sRGB (สูตรเดียวกับ three / CameraFX) — ด่านโหลดเขียนลงจอตรง ๆ จึงต้องแปลงเอง */
vec3 ps_toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
`

/** เวลาของแถบเมฆ — นาฬิกาของหน้า ไม่ใช่ของแคนวาส (ด่านโหลดกับฉากต้องได้เฟสเดียวกันตอนส่งต่อ) */
export function pixSkyTime(drift) {
  return (performance.now() / 1000) * drift
}
