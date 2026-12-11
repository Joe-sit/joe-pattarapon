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
/**
 * โครงของฟ้า (ไม่รวมสี) — x = ตำแหน่งบนทางลาดสี (0 บน → 1 ล่าง รวมขั้นแถบเมฆ) · y = เนื้อแถบนุ่ม (dn) · z = จำนวนขั้นแถบ (lift)
 * แยกออกมาให้ฟ้าที่เปลี่ยนสีตามเวลา (sections/hero/FallSky — จานสีตามชั่วโมงแบบ agentes) ใช้โครงเดียวกันแต่ลงสีของตัวเอง
 */
vec3 ps_skyF(vec2 cell, float px, float H, float T, vec2 par) {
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
  return vec3(f, dn, lift);
}
vec3 ps_sky(vec2 cell, float px, float H, float T, vec2 par, float dith) {
  vec3 s = ps_skyF(cell, px, H, T, par);
  vec3 vs = pow(ps_ramp(s.x), vec3(1.0 / 2.2));
  vs += s.y * 0.035;
  float amp = (0.012 + 0.06 * s.y + 0.013 * s.z) * dith;
  return vs + (ps_bayer4(cell) - 0.5) * amp;
}
/**
 * เมฆก้อนพิกเซลแบบ agentes.chat (Joe 2026-12-05: "มันมี cloud แบบเค้าอยู่ เปลี่ยนไปใช้แบบเค้า")
 * ก้อน cumulus การ์ตูน: ท้องแบน (แคปซูลนอน) + ลูกพองสี่ลูกด้านบน · ขอบแตกเป็นเม็ดด้วย Bayer · โปร่งนิด ๆ
 * ท้องอมฟ้า ยอดขาว — ระยะทาง (sdf) เป็น px CSS · p = จากกลางท้องก้อน (x ขวา, y ขึ้น) · w = ความกว้าง
 */
float ps_puff(vec2 p, float w, float s) {
  float hb = w * 0.13;
  vec2 bq = abs(p - vec2(0.0, hb)) - vec2(w * 0.5 - hb, 0.0);
  float d = length(max(bq, 0.0)) - hb;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float e = abs(fi - 1.5) / 1.5;
    float cx = (fi - 1.5) / 1.5 * w * 0.29 + (ps_hash(vec2(s, fi)) - 0.5) * w * 0.1;
    float r = w * (0.15 + 0.1 * ps_hash(vec2(fi, s + 3.0))) * (1.0 - e * 0.3);
    d = min(d, length(p - vec2(cx, hb + r * (0.75 - e * 0.35))) - r);
  }
  /* ตัดท้องแบนเรียบ */
  return max(d, -p.y);
}
/**
 * เมฆทั้งฟ้า — คืน (สี sRGB, ความทึบ) · cc = กลางช่อง (px CSS จากมุมซ้ายบน) · cell = ดัชนีช่อง (ลาย dither)
 * res = ขนาดจอ (px CSS) · t = วินาที (ลอยไปทางขวาช้า ๆ) · rise = ระยะที่ก้อนเลื่อนขึ้น (px CSS — ฉากร่วงลง)
 * ก้อนกระจายเต็มจอแบบสุ่มคงที่ วนรอบเมื่อหลุดขอบ · ก้อนไกล (เล็ก) ลอยช้า จางกว่า
 */
vec4 ps_clouds(vec2 cc, vec2 cell, vec2 res, float t, float rise) {
  vec4 o = vec4(0.0);
  /* 4 ก้อน (Joe 2026-12-05: เมฆเยอะไปแย่งซีน What I do — เดิม 8) */
  for (int i = 0; i < 4; i++) {
    float fi = float(i) + 0.5;
    float k = ps_hash(vec2(fi, 3.1));
    /* จอแคบ (มือถือ) ก้อนเล็กลง — ก้อน 300 px บนจอ 390 px กินกลางจอทั้งก้อน */
    float w = mix(120.0, 300.0, k) * clamp(res.x / 1200.0, 0.5, 1.0);
    /*
     * อยู่แต่ขอบจอ (Joe 2026-12-07 "เมฆหลังควรกระจายไปอยู่ขอบ ๆ ตอนนี้มันกลางเยอะ"): ก้อนคู่อยู่ซ้าย ก้อนคี่อยู่ขวา
     * แต่ละก้อนลอยไปทางขวาในแถบของฝั่งตัวเอง (กว้าง 30% ของจอ + ส่วนที่ล้นขอบ) แล้ววนกลับ — จุดวนอยู่ที่ขอบด้านใน
     * ซึ่งจางหมดแล้ว (side ข้างล่าง) และนอกจอ จึงไม่เห็นก้อนโผล่/หาย · เดิมลอยข้ามทั้งจอ ผ่านกลางทุกก้อน
     */
    float band = res.x * 0.3 + w * 0.6;
    float bx = mod(ps_hash(vec2(fi, 7.7)) * band + t * mix(3.0, 9.0, k), band);
    float x = mod(float(i), 2.0) < 0.5 ? bx - w * 0.6 : res.x * 0.7 + bx;
    /* จางเข้า/ออกที่ปลายแถบ — ตอนวนกลับไม่มีก้อนกระโดด (ฝั่งซ้ายจางที่ขอบด้านใน · ฝั่งขวาจางเข้าที่ขอบด้านใน) */
    float life = smoothstep(0.0, 0.15, bx / band) * smoothstep(1.0, 0.8, bx / band);
    float spanY = res.y + w;
    float y = mod(ps_hash(vec2(fi, 5.2)) * spanY - rise * mix(0.55, 1.0, k), spanY) + w * 0.3;
    vec2 p = vec2(cc.x - x, y - cc.y);
    if (abs(p.x) > w * 0.62 || p.y < -2.0 || p.y > w * 0.6) continue;
    /* ขอบหยัก ๆ นิดหนึ่ง แล้วไล่ความทึบตามระยะเข้าเนื้อ ตัดด้วย Bayer = ขอบแตกเป็นเม็ดพิกเซล */
    float d = ps_puff(p, w, fi) + (ps_vnoise(cc / 11.0 + fi * 7.0) - 0.5) * 6.0;
    float cov = 1.0 - smoothstep(-10.0, 4.0, d);
    /* cov > ลำดับ (ไม่ใช่ ≥) — ช่องลำดับ 0 นอกก้อนจะได้ไม่ติดเป็นกรอบจุดรอบก้อน */
    /* จางลง และหายกลางจอ (ของในเรื่องอยู่กลางจอ) — เมฆเป็นฉากหลังเงียบ ๆ ที่ขอบ */
    float side = smoothstep(0.2, 0.36, abs(cc.x / res.x - 0.5));
    float a = step(ps_bayer4(cell) + 0.001, cov * side * life) * mix(0.35, 0.55, k);
    if (a <= 0.0) continue;
    vec3 c = mix(vec3(0.80, 0.88, 1.0), vec3(0.96, 0.975, 1.0), smoothstep(0.0, w * 0.32, p.y));
    o.rgb = c * a + o.rgb * (1.0 - a);
    o.a = a + o.a * (1.0 - a);
  }
  return vec4(o.a > 0.0 ? o.rgb / o.a : vec3(0.0), o.a);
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
