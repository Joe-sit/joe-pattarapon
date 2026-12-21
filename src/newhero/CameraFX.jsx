import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { invalidate, useFrame, useThree } from '@react-three/fiber'
import { devK } from './devMode'

/**
 * เอฟเฟกต์กล้อง — วาดฉากลงบัฟเฟอร์ก่อน แล้วค่อยเอามาบิดตอนพ่นลงจอ
 *
 * ทำไมต้องผ่านบัฟเฟอร์: การบิดภาพแบบ fisheye เป็นการ "ย้ายพิกเซล" ซึ่งทำที่เมทริกซ์
 * ของกล้องไม่ได้ (เมทริกซ์ทำได้แค่การแปลงเชิงเส้น เส้นตรงยังเป็นเส้นตรงเสมอ)
 * ต้องมีภาพที่เรนเดอร์เสร็จแล้วก่อน จึงจะสุ่มพิกเซลจากตำแหน่งใหม่ได้
 *
 * บัฟเฟอร์ต้องมี stencil ด้วย — พอร์ทัลหน้าต่างของฉากนี้ใช้ stencil เป็นตัวจำกัดพื้นที่วาด
 * ถ้าบัฟเฟอร์ไม่มี ช่องหน้าต่างจะกลายเป็นทึบทั้งบาน
 */

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uTex;
  uniform float uFish;
  uniform float uSkewX;
  uniform float uSkewY;
  uniform float uZoom;
  uniform float uChroma;
  uniform float uAspect;
  uniform float uBulge;
  uniform float uBulgeR;
  uniform vec2 uBulgeC;
  uniform sampler2D uDepth;
  uniform float uNear;
  uniform float uFar;
  uniform vec2 uTexel;
  /** ส่วนของบัฟเฟอร์ที่วาดจริงเฟรมนี้ (ความละเอียดยืดหยุ่น — ดู dyn) */
  uniform vec2 uScale;
  uniform float uRim;
  uniform float uRimW;
  uniform float uRimSoft;
  uniform float uRimThresh;
  uniform float uRimMix;
  uniform vec2 uRimDir;
  uniform vec3 uRimColor;
  uniform float uExposure;
  uniform float uTone;
  uniform float uRimFall;
  uniform float uRimShade;
  uniform vec3 uRimL;
  uniform vec2 uProj;
  /**
   * แถวหน้าต่าง (วิวข้างในไม่ได้ rim) — uBehind = ระนาบหน้าบานใน view space (normal, ระยะ) · uUnproj = ถอด NDC → พิกัดกล้อง (รวม view offset)
   * uWinX/uWinY = แกนของระนาบ (จุดบนระนาบ → พิกัดบาน) · uWin = กลางบานแรก x, ระยะห่าง, กลาง y, จำนวน · uWinB = ครึ่งกว้าง, ครึ่งสูง, มุม
   */
  uniform vec4 uBehind;
  uniform vec4 uUnproj;
  uniform vec4 uWinX;
  uniform vec4 uWinY;
  uniform vec4 uWin;
  uniform vec3 uWinB;
  uniform float uNight;
  /**
   * rim แบบภาพประกอบ (โหมดเวกเตอร์ของ hero) — ใช้แทน rimGlow เมื่อ uMaskOn = 1
   * uMask = เงาตัวละครล้วน วาดด้วยกล้องเดียวกับฉาก (MSAA ขอบเนียน) · uMaskMix = ผสมสี rim เข้าผิวแค่ไหน
   */
  uniform sampler2D uMask;
  uniform float uMaskOn;
  uniform float uMaskMix;
  /** หลุดโฟกัสรอบตัวละคร (0 = ปิด) — นอกหน้ากากเบลอ/หรี่ · uFocusR = รัศมีเบลอเป็นพิกเซลของบัฟเฟอร์ */
  uniform float uFocus;
  uniform float uFocusR;

  /**
   * แปลง linear -> sRGB เอง
   *
   * บัฟเฟอร์เก็บค่าใน working space (linear) ส่วนจอรับค่าแบบ sRGB — วัสดุมาตรฐานของ three
   * แปลงให้ตอนวาดลงจอ แต่ ShaderMaterial ดิบ ๆ ไม่มีขั้นนั้น ปล่อยผ่านแล้วสีจะจัดเกินจริง
   * (เขียวเป็นนีออน ส้มเป็นแดง) — เป็นสูตรเดียวกับที่ three ใช้ ไม่ใช่ gamma 2.2 แบบประมาณ
   */
  vec3 toSRGB(vec3 c) {
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }

  /**
   * แปลงพิกัดจอ -> พิกัดที่จะไปสุ่มภาพ
   * k คุมความแรงของการบิดต่อสี (ใช้ทำ chromatic aberration: แต่ละสีบิดไม่เท่ากัน)
   */
  vec2 warp(vec2 uv, float k) {
    // ย้ายจุดกำเนิดมากลางจอ และแก้อัตราส่วนภาพ ไม่งั้นวงบิดจะเป็นวงรี
    vec2 c = uv - 0.5;
    c.x *= uAspect;

    // เอียงภาพ (skew) — เลื่อนแกนหนึ่งตามอีกแกน เส้นตั้งจึงลาดไปข้าง
    vec2 s = vec2(c.x + uSkewX * c.y, c.y + uSkewY * c.x);

    // fisheye: ยิ่งห่างจากกลางยิ่งถูกดันออก (บวก = นูน / ลบ = เว้า)
    float r2 = dot(s, s);
    s *= 1.0 + k * r2;

    /**
     * เลนส์นูนเฉพาะจุด — ขยายของที่อยู่ในวงรัศมีหนึ่ง ส่วนนอกวงไม่แตะเลย
     *
     * คนละเรื่องกับ fisheye ซึ่งบิดทั้งเฟรมจากจุดกึ่งกลางเสมอ อันนี้เลือกจุดได้
     * และมีขอบเขต จึงใช้ "เน้นเฉพาะจุด" ได้จริง เช่นดันหัวหรือมือให้ใหญ่เกินสัดส่วน
     *
     * ความแรงไล่ลงด้วย (1 - r^2)^2 ไม่ใช่ตัดตรง ๆ ที่ขอบวง — ตัดตรงจะเห็นเป็นเส้นวงกลม
     * คมรอบบริเวณที่ขยาย สูตรนี้ค่อย ๆ จางจนเป็นศูนย์พอดีที่ขอบ รอยต่อเลยไม่มี
     */
    if (uBulge != 0.0 && uBulgeR > 0.0001) {
      vec2 ctr = (uBulgeC - 0.5) * vec2(uAspect, 1.0);
      vec2 d = s - ctr;
      float r = length(d) / uBulgeR;
      if (r < 1.0) {
        float fall = 1.0 - r * r;
        // ดึงจุดที่สุ่มเข้าหาศูนย์กลาง = ภาพตรงนั้นถูกขยาย
        s = ctr + d * (1.0 - uBulge * fall * fall);
      }
    }

    s /= max(0.0001, uZoom);
    s.x /= uAspect;
    return s + 0.5;
  }

  /**
   * tone mapping แบบเดียวกับที่ three ใช้ตอนวาดลงจอ (ACES Filmic + exposure)
   *
   * three ใส่ tone mapping ให้เฉพาะตอนวาดลงจอเท่านั้น — วาดลงบัฟเฟอร์จะได้ค่าดิบ
   * ถ้าไม่ทำเองตรงนี้ พอเปิด post pass สีทั้งฉากจะเปลี่ยน (จัดกว่า สว่างกว่า)
   * ทั้งที่ไม่ได้แตะอะไรเลย สูตรและตัวเลขก๊อปจาก tonemapping_pars_fragment ของ three
   */
  vec3 fxRRTAndODTFit(vec3 v) {
    vec3 a = v * (v + 0.0245786) - 0.000090537;
    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return a / b;
  }
  vec3 acesFilmic(vec3 color) {
    const mat3 inMat = mat3(
      vec3(0.59719, 0.07600, 0.02840),
      vec3(0.35458, 0.90834, 0.13383),
      vec3(0.04823, 0.01566, 0.83777)
    );
    const mat3 outMat = mat3(
      vec3(1.60475, -0.10208, -0.00327),
      vec3(-0.53108, 1.10813, -0.07276),
      vec3(-0.07367, -0.00605, 1.07602)
    );
    color *= uExposure / 0.6;
    color = inMat * color;
    color = fxRRTAndODTFit(color);
    color = outMat * color;
    return clamp(color, 0.0, 1.0);
  }

  /** uv ของจอ → uv ในมุมบัฟเฟอร์ที่วาดจริง (หดไม่ให้ดึงสีนอกส่วนที่วาดเข้ามาที่ขอบ) */
  vec2 sc(vec2 uv) {
    return min(clamp(uv, 0.0, 1.0) * uScale, uScale - uTexel * 0.5);
  }

  /** depth buffer (0..1, ไม่เชิงเส้น) -> ระยะจริงจากกล้อง (หน่วยโลก) */
  float linDepth(vec2 uv) {
    float z = texture2D(uDepth, sc(uv)).x * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
  }

  /** ตำแหน่งใน view space ของพิกเซล — ย้อนจากความลึกเชิงเส้นกับมุมกล้อง */
  vec3 viewPos(vec2 uv) {
    float d = linDepth(uv);
    return vec3((uv - 0.5) * 2.0 * uProj * d, -d);
  }

  /**
   * พิกเซลนี้ได้ rim ไหม (0 = วิวในหน้าต่าง)
   *
   * ขอบบานคือรอยตัด stencil ไม่ใช่ขอบของวัตถุ แต่ความลึกกระโดดตรงนั้นเหมือนกัน rimGlow จึงให้แถบสว่างเป็นขั้น ๆ
   * พิกเซลแตกตลอดขอบซ้ายของทุกบาน (Joe 2026-12-21 "บานขวาสุด ตรงขอบซ้าย … มี rim แบบไม่เนียบ")
   * ขอบบานมีไฮไลต์ของกระจก (PortalGlass) ที่คิดจากระยะถึงขอบจริงอยู่แล้ว
   *
   * ในกรอบบาน: ต้องอยู่หน้าระนาบเกินพื้นหญ้าที่ยื่นออกมา (วัดได้ ≤ 4 หน่วย · ของที่ลอยหน้าฉากใกล้สุดคือจานสี 7.3) จึงได้ rim
   * นอกกรอบบาน: ได้ตามปกติ · กรอบเผื่อออก 0.06 หน่วย (~2px) ให้พิกเซลขอบที่ผสมกับฟ้านับเป็นในบาน
   */
  float rimAllow(vec2 uv, float d) {
    if (uWin.w < 0.5) return 1.0;
    vec3 r = vec3((uv * 2.0 - 1.0) * uUnproj.xy + uUnproj.zw, -1.0);
    float nr = dot(uBehind.xyz, r);
    float ahead = d * nr + uBehind.w;
    if (ahead > 7.0 || abs(nr) < 1e-4) return 1.0;
    vec3 h = r * (-uBehind.w / nr);
    vec2 q = vec2(dot(uWinX.xyz, h) + uWinX.w, dot(uWinY.xyz, h) + uWinY.w);
    float i = clamp(floor((q.x - uWin.x) / uWin.y + 0.5), 0.0, uWin.w - 1.0);
    vec2 e = abs(vec2(q.x - uWin.x - i * uWin.y, q.y - uWin.z)) - uWinB.xy + uWinB.z;
    float sd = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - uWinB.z;
    return sd > 0.06 ? 1.0 : smoothstep(5.0, 7.0, ahead);
  }

  /**
   * rim จากภาพ — "แสงที่เกาะผิวใกล้ขอบฝั่งไฟ" ไม่ใช่เส้นขอบ
   *
   * fresnel (มุมผิวกับสายตา) ใช้กับตัวละครทรงกล่องไม่ได้: หน้าแบน ค่าเท่ากันทั้งหน้า
   * ไม่ "ทั้งหน้าสว่าง" ก็ "ไม่ขึ้นเลย" ส่วนไฟ directional จากหลังก็สาดทั้งหน้าบน/หลัง
   *
   * สองส่วนที่แยก rim ออกจาก outline:
   *   1. ความแรงไล่จากเส้นรอบรูปเข้ามาในตัว (กว้าง uRimW px ลดตาม uRimFall)
   *      วัดจาก "ระยะถึงขอบในทิศไฟ": เดินจากพิกเซลไปทางไฟทีละก้าว ก้าวไหนตกขอบ
   *      (ความลึกกระโดดไกล) = พิกเซลนี้ห่างขอบเท่านั้นก้าว — ยิ่งใกล้ยิ่งสว่าง
   *   2. คูณด้วยผิวที่ "หันหาไฟ" จริง ๆ (normal จากอนุพันธ์ของตำแหน่ง view space)
   *      หน้าที่เอียงเข้าหาไฟจึงติดแสง หน้าที่หันหากล้องตรง ๆ ไม่ติด — เป็นแสง ไม่ใช่สโตรก
   *
   * uRimMix 1 = เฉพาะฝั่งไฟ, 0 = รอบตัวทุกด้าน
   */
  float rimGlow(vec2 uv) {
    float d0 = linDepth(uv);
    // พื้นหลัง (สุดระยะ) ไม่ใช่วัตถุ
    if (d0 > uFar * 0.98) return 0.0;
    float allow = rimAllow(uv, d0);
    if (allow <= 0.0) return 0.0;
    float t = uRimThresh * d0;
    float t2 = t * (1.0 + uRimSoft * 4.0);
    float glow = 0.0;
    /* 6 ก้าว ไม่ใช่ 10 — ช่วงกว้างเท่าเดิม (k = i/N) ก้าวห่างขึ้น แสงขอบแทบเหมือนเดิม
       แต่การอ่านความลึกต่อพิกเซลลดจาก 50 เหลือ 30 (พาสนี้เต็มจอทุกเฟรม) */
    const int N = 6;
    for (int i = 1; i <= N; i++) {
      float k = float(i) / float(N);
      vec2 px = uTexel * uRimW * k;
      float lit = linDepth(uv + uRimDir * px) - d0;
      float all = max(
        max(linDepth(uv + vec2(px.x, 0.0)) - d0, linDepth(uv - vec2(px.x, 0.0)) - d0),
        max(linDepth(uv + vec2(0.0, px.y)) - d0, linDepth(uv - vec2(0.0, px.y)) - d0)
      );
      float edge = smoothstep(t, t2, mix(all, lit, uRimMix));
      // น้ำหนักตามระยะถึงขอบ — ใกล้ขอบ = 1 ไกลออกไป = ค่อย ๆ หมด
      float w = pow(1.0 - (float(i) - 1.0) / float(N), uRimFall);
      glow = max(glow, edge * w);
    }
    // ผิวหันหาไฟแค่ไหน
    vec3 p = viewPos(uv);
    vec3 n = normalize(cross(dFdx(p), dFdy(p)));
    // ทิศของ cross ขึ้นกับลำดับอนุพันธ์ซึ่งกลับด้านได้ตามบัฟเฟอร์ — ผิวที่เห็นต้องหันหากล้อง (z บวก) เสมอ
    if (n.z < 0.0) n = -n;
    float facing = clamp(dot(n, uRimL), 0.0, 1.0);
    return allow * glow * mix(1.0, facing, uRimShade);
  }

  /**
   * rim จากหน้ากากเงาตัว — แถบสีเรียบเกาะ *เส้นรอบรูปนอกสุด* ฝั่งที่หันเข้าไฟ
   *
   * แบบตรวจความลึก (rimGlow) ตัดเป็นแถบคมแล้วใช้ไม่ได้ (ลองมาแล้ว 2026-12-05): ความลึกไม่ได้ลบรอยหยัก
   * แถบจึงเป็นขั้นบันได กว้างเท่ากันตลอดเหมือนสติกเกอร์ตกขอบ และติดขอบในตัวด้วย (ใต้คาง ตะเข็บกางเกง)
   *
   * ที่นี่: พิกเซลที่อยู่ในตัว (m0) แต่ห่างจากขอบไม่ถึง uRimW px *ในทิศไฟ* = แถบ
   * ความกว้างจริงจึงเท่ากับ uRimW × cos(มุมระหว่างทิศไฟกับแนวตั้งฉากขอบ) — หนาตรงขอบที่หันเข้าไฟ
   * แล้วเรียวหายเองตรงขอบที่ขนานกับไฟ · สุ่มทิศเดียว (เคยสุ่มสามทิศ ±25° ให้ปลายมน แต่แถบแคบลงเหลือ
   * ราวครึ่งของที่ตั้ง อ่านเป็นเส้นตัดขอบ ไม่ใช่แสง)
   * หน้ากากผ่าน MSAA มาแล้ว ตัดที่ครึ่งหนึ่งแล้วเกลี่ยแค่ fwidth = ขอบคมและเนียนทั้งสองฝั่งของแถบ
   */
  float maskRim(vec2 uv) {
    float m0 = texture2D(uMask, sc(uv)).r;
    if (m0 < 0.002) return 0.0;
    float o = texture2D(uMask, sc(uv + uRimDir * uTexel * uRimW)).r;
    float b = m0 * (1.0 - o);
    float aa = max(fwidth(b) * 0.75, 0.03);
    return smoothstep(0.5 - aa, 0.5 + aa, b);
  }

  void main() {
    vec2 uvG = warp(vUv, uFish);
    // นอกกรอบภาพ = ไม่มีข้อมูลให้สุ่ม คืนความโปร่งไป ไม่ใช่ยืดขอบให้เป็นริ้ว
    if (uvG.x < 0.0 || uvG.x > 1.0 || uvG.y < 0.0 || uvG.y > 1.0) {
      gl_FragColor = vec4(0.0);
      return;
    }
    vec3 col;
    if (uChroma > 0.0001) {
      vec2 uvR = warp(vUv, uFish * (1.0 + uChroma));
      vec2 uvB = warp(vUv, uFish * (1.0 - uChroma));
      col = vec3(texture2D(uTex, sc(uvR)).r, texture2D(uTex, sc(uvG)).g, texture2D(uTex, sc(uvB)).b);
    } else {
      col = texture2D(uTex, sc(uvG)).rgb;
    }
    // ความทึบของฉาก — ผ้าใบโปร่ง (hero แบบการ์ด) ที่ว่างต้องโปร่งตาม ไม่ใช่ดำ
    float alpha = texture2D(uTex, sc(uvG)).a;
    if (uRim > 0.0001) {
      if (uMaskOn > 0.5) {
        /**
         * แถบสีเรียบ ผสมแบบ screen กับสี rim — ผิวสว่างขึ้นในโทนเดิม (ผิวได้พีชสว่าง ยีนส์ได้ฟ้าสว่าง ผมดำได้ฟ้าเทา)
         * เคยใช้ mix เข้าหาสี rim ตรง ๆ: ผิว/เสื้อสีอ่อนกลายเป็นเทาหม่น อ่านเป็นเส้นตัดขอบ ไม่ใช่แสง
         */
        vec3 rc = uRimColor * clamp(maskRim(uvG) * uMaskMix, 0.0, 1.0);
        col = 1.0 - (1.0 - col) * (1.0 - rc);
      } else {
        // ผสมแบบ screen ไม่ใช่บวกตรง ๆ — ที่สว่างอยู่แล้วไม่กลายเป็นขาวตัน เนื้อสียังอยู่
        vec3 r = uRimColor * (rimGlow(uvG) * uRim);
        col = 1.0 - (1.0 - col) * (1.0 - clamp(r, 0.0, 1.0));
        alpha = max(alpha, clamp(max(r.r, max(r.g, r.b)), 0.0, 1.0));
      }
    }
    /*
     * ชี้ตัวละคร = ของอื่นหลุดโฟกัส (Joe 2026-12-20 "ตอน hover ตัวละครผมต้องการให้ unfocus object อื่น ๆ")
     * เบลอแบบจานกลม 24 จุด (เกลียวมุมทอง) นอกหน้ากากตัวละคร แล้วหรี่/ลดสีนิด ตัวละครคงคม
     * จุดที่ตกในตัวละครไม่นับ (ถ่วงด้วย 1 − หน้ากาก) — ไม่งั้นสีตัวละครฟุ้งออกมาเป็นขอบเรืองรอบตัว (Joe "hover focus ไม่เลิศ")
     */
    if (uFocus > 0.001) {
      float fm = texture2D(uMask, sc(uvG)).r;
      if (fm < 0.999) {
        vec3 acc = vec3(0.0);
        float wsum = 0.0;
        /* หมุนเกลียวต่อพิกเซลด้วยนอยส์ (interleaved gradient noise) — จุดสุ่มน้อยแล้วเห็นเป็นภาพซ้อนเป็นชั้น หมุนแล้วกลายเป็นเกรนละเอียดแทน */
        float jit = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        for (int i = 0; i < 24; i++) {
          float fi = float(i) + 0.5;
          float rr = sqrt(fi / 24.0) * uFocusR;
          float aa = fi * 2.39996 + jit;
          vec2 su = uvG + vec2(cos(aa), sin(aa)) * rr * uTexel;
          float w = 1.0 - texture2D(uMask, sc(su)).r;
          acc += texture2D(uTex, sc(su)).rgb * w;
          wsum += w;
        }
        vec3 bl = wsum > 0.01 ? acc / wsum : col;
        float lb = dot(bl, vec3(0.2126, 0.7152, 0.0722));
        bl = mix(bl, vec3(lb), 0.1 * uFocus) * (1.0 - 0.08 * uFocus);
        col = mix(bl, col, fm);
      }
    }
    // uTone 0 = ไม่ tone map (โหมดแบน) แค่คูณ exposure แล้วตัดที่ 1
    col = uTone > 0.5 ? acesFilmic(col) : clamp(col * uExposure, 0.0, 1.0);
    /*
     * dev mode (./devMode): ย้อมทั้งฉากเป็นกลางคืน — มืดลง อมน้ำเงิน ลดความอิ่มนิด ของที่สว่างจัดยังเรืองอยู่บ้าง
     * ทำที่ขั้นสุดท้ายนี้ เพราะวัสดุ cel คิดสีจากอัตราส่วนแสง หรี่ไฟอย่างเดียวไม่ทำให้มืด
     */
    if (uNight > 0.0001) {
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 night = mix(vec3(l), col, 0.62) * vec3(0.14, 0.17, 0.34) + vec3(0.6, 0.7, 1.0) * pow(l, 4.0) * 0.3 + vec3(0.002, 0.003, 0.01);
      col = mix(col, night, uNight);
    }
    gl_FragColor = vec4(toSRGB(col), alpha);
  }
`


const MASK_MAT = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, toneMapped: false })
const CLEAR_C = new THREE.Color()

const BP = new THREE.Vector3()
const BN = new THREE.Vector3()
const BA = new THREE.Vector3()

/**
 * วาดหน้ากากเงาตัว: กิ่งตัวละครด้วยกล้องหลัก สีขาวล้วน ลงบัฟเฟอร์หน้ากาก
 *
 * วาดกิ่งตรง ๆ (gl.render(กิ่ง, กล้อง)) ไม่ได้ใช้ overrideMaterial — overrideMaterial ใช้ได้เมื่อรากเป็น Scene
 * เท่านั้น และย้ายกิ่งไปเข้า Scene ชั่วคราวไม่ได้ (ริกกำลังขยับอยู่) จึงสลับวัสดุทีละเมชแล้วคืน
 * (ทางเดียวกับ EchoTrail) · วาดหลังฉากหลัก matrixWorld ทุกชิ้นจึงเป็นของเฟรมนี้แล้ว
 * รายชื่อเมชไล่ใหม่ทุก 30 เฟรม — Mascot สลับ/เพิ่มชิ้นหลังโหลด (มือ หน้า รองเท้า)
 */
function drawMask(gl, camera, rt, root, list) {
  gl.setRenderTarget(rt)
  gl.getClearColor(CLEAR_C)
  const ca = gl.getClearAlpha()
  gl.setClearColor(0x000000, 0)
  gl.clear(true, false, false)
  if (root) {
    if (list.root !== root || list.n++ % 30 === 0) {
      list.root = root
      list.meshes.length = 0
      root.traverse((o) => {
        if (o.isMesh && o.material) list.meshes.push(o)
      })
    }
    const ms = list.meshes
    for (let i = 0; i < ms.length; i++) {
      list.mats[i] = ms[i].material
      ms[i].material = MASK_MAT
    }
    gl.render(root, camera)
    for (let i = 0; i < ms.length; i++) ms[i].material = list.mats[i]
  }
  gl.setClearColor(CLEAR_C, ca)
}

export function CameraFX({
  fish = 0,
  skewX = 0,
  skewY = 0,
  zoom = 1,
  chroma = 0,
  bulge = 0,
  bulgeR = 0.35,
  bulgeX = 0.5,
  bulgeY = 0.5,
  /** rim จากขอบภาพ — ความแรง, กว้าง (px), นุ่ม, เกณฑ์ความลึก, ฝั่งไฟ, มุมไฟบนจอ (องศา) */
  rim = 0,
  rimW = 2,
  rimSoft = 0.5,
  rimThresh = 0.04,
  rimMix = 1,
  rimAngle = 120,
  rimColor = '#fff3dc',
  /** ความชันของการไล่จากขอบ, น้ำหนักของ "ผิวหันหาไฟ", ไฟอยู่หลังตัวแค่ไหน */
  rimFall = 1.5,
  rimShade = 0.7,
  rimBack = 0.6,
  /** 1 = ACES ตามปกติ, 0 = ไม่ tone map (โหมดแบน) */
  tone = 1,
  /** ตัวคูณความแรง rim แบบ ref (อ่านทุกเฟรม ไม่ต้อง re-render) — ฉากที่หรี่ทั้งภาพเองต้องหรี่ rim ตาม ไม่งั้นขอบขาวลอยบนความมืด */
  rimK = /** @type {{ current: number } | null} */ (null),
  /**
   * แถวหน้าต่างของ hero: obj = กลุ่มที่ระนาบ xy คือหน้าบาน (หันหน้าตาม +z) · x0/gap/y/n = กลางบานแรก ระยะห่าง กลางแนวตั้ง จำนวน · w/h/r = ขนาดบาน
   * วิวในหน้าต่างไม่ได้ rimGlow (ดู rimAllow) · null = ได้ทั้งฉาก
   */
  rimBehind = /** @type {{ obj: THREE.Object3D | null, x0: number, gap: number, y: number, n: number, w: number, h: number, r: number } | null} */ (null),
  /**
   * rim แบบภาพประกอบ: { obj } = กิ่งตัวละครที่จะวาดเป็นหน้ากาก (อ่านทุกเฟรม — obj โผล่ทีหลังได้)
   * ให้มาเมื่อไร rim เกาะเฉพาะเส้นรอบรูปของกิ่งนั้น และ rim = สัดส่วนผสมสี (ดู maskRim) · null = rimGlow ทั้งฉาก
   */
  rimBody = /** @type {{ obj: THREE.Object3D | null } | null} */ (null),
  /**
   * หลุดโฟกัสรอบตัวละคร: focusBody = { obj } กิ่งที่คงคม · focusWant() = ความแรงที่ต้องการตอนนี้ 0..1 (อ่านทุกเฟรม)
   * ค่าจริงไล่ตามแบบหน่วง · 0 ทั้งคู่ = ไม่วาดหน้ากาก ไม่มีต้นทุน
   */
  focusBody = /** @type {{ obj: THREE.Object3D | null } | null} */ (null),
  focusWant = /** @type {(() => number) | null} */ (null),
}) {
  const { gl, scene, camera, size, viewport } = useThree()
  const self = useRef()

  const dpr = viewport.dpr
  const target = useMemo(() => {
    const t = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(size.width * dpr)),
      Math.max(1, Math.floor(size.height * dpr)),
      {
        stencilBuffer: true,
        depthBuffer: true,
        type: THREE.HalfFloatType,
        /**
         * MSAA ในบัฟเฟอร์ — ที่นี่คือที่เดียวที่ลบรอยหยัก (ผ้าใบปิด antialias เมื่อพาสนี้เปิด ดู NewHeroScene)
         * 2 ไม่ใช่ 4: ที่ dpr 1.25 ขึ้นไป 2 ตัวอย่างขอบเนียนพอ ประหยัด ~4ms/เฟรมไปจ่ายความละเอียดแทน
         * จอ dpr 1 (ฉากไม่เรนเดอร์เกินจอแล้ว — ดู NewHeroScene) ใช้ 4: พิกเซลน้อยกว่าเดิมมาก ขอบต้องเนียนด้วยตัวอย่างแทน
         */
        samples: dpr < 1.2 ? 4 : 2,
        /**
         * เก็บความลึกเป็น texture ด้วย — rim แบบตรวจขอบอ่านจากตรงนี้
         * ต้องเป็น Depth24Stencil8 เพราะบัฟเฟอร์นี้ใช้ stencil (พอร์ทัล) อยู่แล้ว
         */
        depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedInt248Type),
      },
    )
    t.depthTexture.format = THREE.DepthStencilFormat
    /**
     * resolve MSAA เฉพาะสีกับความลึก ไม่ resolve stencil
     *
     * stencil ใช้แค่ระหว่างวาด (พอร์ทัลจำกัดพื้นที่) หลังวาดเสร็จไม่มีใครอ่าน แต่ three resolve ให้ทุกเฟรม
     * บน Windows (ANGLE/D3D11) การ resolve stencil ของบัฟเฟอร์ MSAA ไม่มีทางลัดในฮาร์ดแวร์ — วัดที่
     * 1920×1080 บน RTX 5070: พาสหลัก 12.5ms → 5.5ms ต่อเฟรม (ส่วนต่างนี้ทั้งหมดคือการ resolve)
     * ความลึกยัง resolve ตามเดิม เพราะ rim แบบตรวจขอบอ่าน depthTexture
     */
    t.resolveStencilBuffer = false
    // บัฟเฟอร์นี้คือ "ภาพหลัก" ของเฟรม — ของที่ซ่อนตัวจากบัฟเฟอร์กระจก (เส้นขอบสวิตช์) ต้องยังวาดลงนี่
    t.userData = { ...t.userData, mainPass: true }
    t.texture.minFilter = THREE.LinearFilter
    t.texture.magFilter = THREE.LinearFilter
    return t
  }, [size.width, size.height, dpr])

  /**
   * หน้ากากเงาตัวละคร (rimBody) — ขนาดเท่าบัฟเฟอร์หลัก สีขาวล้วนบนดำ ไม่มีบัฟเฟอร์ความลึก (ต้องการแค่
   * รูปรวมของตัว ไม่สนว่าชิ้นไหนบังชิ้นไหน) · MSAA 4 = ขอบหน้ากากเนียน แถบ rim จึงไม่หยัก
   * จองเฉพาะตอนมี rimBody — ฉากอื่นที่ใช้ CameraFX ไม่จ่ายหน่วยความจำนี้
   */
  const hasBody = !!rimBody || !!focusBody
  /** ค่าหลุดโฟกัสปัจจุบัน (หน่วงตาม focusWant) · หน้ากากยังมีของค้างจากเฟรมก่อนไหม */
  const focusV = useRef(0)
  const maskDirty = useRef(false)
  const maskRT = useMemo(() => {
    if (!hasBody) return null
    const t = new THREE.WebGLRenderTarget(target.width, target.height, { depthBuffer: false, samples: 4 })
    t.texture.minFilter = THREE.LinearFilter
    t.texture.magFilter = THREE.LinearFilter
    return t
  }, [hasBody, target])
  useEffect(() => () => maskRT?.dispose(), [maskRT])
  const maskList = useRef({ root: null, meshes: [], mats: [], n: 0 })

  /** ฉากของ quad แยกจากฉากหลัก — ถ้าอยู่ในฉากเดียวกันมันจะถูกวาดลงบัฟเฟอร์ตัวเองด้วย */
  const post = useMemo(() => {
    const s = new THREE.Scene()
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTex: { value: null },
        uFish: { value: 0 },
        uSkewX: { value: 0 },
        uSkewY: { value: 0 },
        uZoom: { value: 1 },
        uChroma: { value: 0 },
        uAspect: { value: 1 },
        uBulge: { value: 0 },
        uBulgeR: { value: 0.35 },
        uBulgeC: { value: new THREE.Vector2(0.5, 0.5) },
        uDepth: { value: null },
        uNear: { value: 0.1 },
        uFar: { value: 100 },
        uTexel: { value: new THREE.Vector2(1 / 1024, 1 / 1024) },
        uScale: { value: new THREE.Vector2(1, 1) },
        uRim: { value: 0 },
        uRimW: { value: 2 },
        uRimSoft: { value: 0.5 },
        uRimThresh: { value: 0.04 },
        uRimMix: { value: 1 },
        uRimDir: { value: new THREE.Vector2(0, 1) },
        uRimColor: { value: new THREE.Color('#fff3dc') },
        uExposure: { value: 1 },
        uNight: { value: 0 },
        uTone: { value: 1 },
        uRimFall: { value: 1.5 },
        uRimShade: { value: 0.7 },
        uRimL: { value: new THREE.Vector3(0, 1, 0) },
        uProj: { value: new THREE.Vector2(1, 1) },
        uBehind: { value: new THREE.Vector4(0, 0, 1, 0) },
        uUnproj: { value: new THREE.Vector4(1, 1, 0, 0) },
        uWinX: { value: new THREE.Vector4() },
        uWinY: { value: new THREE.Vector4() },
        uWin: { value: new THREE.Vector4(0, 1, 0, 0) },
        uWinB: { value: new THREE.Vector3(1, 1, 0) },
        uMask: { value: null },
        uMaskOn: { value: 0 },
        uMaskMix: { value: 0 },
        uFocus: { value: 0 },
        uFocusR: { value: 0 },
      },
    })
    s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat))
    return { scene: s, cam, mat }
  }, [])

  useMemo(() => () => target.dispose(), [target])

  /*
   * ไม่ลดความละเอียดระหว่างอินโทรแล้ว (เดิมลดเหลือ 60% ตอนเฟรมช้า แล้วไต่กลับ) — คนดูเห็นชัดว่าทุกอย่างเริ่มเบลอ/หยัก
   * แล้วค่อยคมขึ้นกลางฉากเปิด = ภาพไม่ต่อเนื่อง · คุณภาพต้องคงที่ตั้งแต่เฟรมแรก
   */

  /**
   * priority 1 = เข้ามาแทนลูปวาดปกติของ r3f ทั้งหมด
   * ต้องสั่งวาดเองทั้งสองรอบ: รอบแรกลงบัฟเฟอร์ รอบสองพ่น quad ลงจอ
   */
  useFrame((_, dt) => {
    const m = post.mat.uniforms
    target.viewport.set(0, 0, target.width, target.height)
    target.scissorTest = false
    m.uScale.value.set(1, 1)
    m.uFish.value = fish
    m.uSkewX.value = skewX
    m.uSkewY.value = skewY
    m.uZoom.value = zoom
    m.uChroma.value = chroma
    m.uBulge.value = bulge
    m.uBulgeR.value = bulgeR
    // y ของจอนับจากบนลงล่าง ส่วน uv ของ texture นับจากล่างขึ้นบน — กลับให้ตรงกับที่ตาเห็น
    m.uBulgeC.value.set(bulgeX, 1.0 - bulgeY)
    m.uAspect.value = size.width / Math.max(1, size.height)
    m.uTex.value = target.texture
    m.uDepth.value = target.depthTexture
    m.uNear.value = camera.near
    m.uFar.value = camera.far
    m.uTexel.value.set(1 / target.width, 1 / target.height)
    m.uRim.value = rim * (rimK ? rimK.current : 1)
    m.uRimW.value = rimW * dpr
    m.uRimSoft.value = rimSoft
    m.uRimThresh.value = rimThresh
    m.uRimMix.value = rimMix
    // มุมบนจอ: 0 = ไฟมาจากขวา, 90 = จากบน (uv ของ texture นับล่างขึ้นบน จึงไม่ต้องกลับ y)
    m.uRimDir.value.set(Math.cos(rimAngle * Math.PI / 180), Math.sin(rimAngle * Math.PI / 180))
    m.uRimColor.value.set(rimColor)
    m.uExposure.value = gl.toneMappingExposure
    m.uTone.value = tone
    m.uNight.value = devK()
    m.uRimFall.value = rimFall
    m.uRimShade.value = rimShade
    // ทิศไฟ 3 มิติใน view space: ทิศบนจอ + ถอยไปหลังตัว (z ลบ = ไกลจากกล้อง)
    m.uRimL.value.set(m.uRimDir.value.x, m.uRimDir.value.y, -rimBack).normalize()
    const tanHalf = Math.tan((camera.fov * Math.PI) / 360)
    m.uProj.value.set(tanHalf * camera.aspect, tanHalf)
    /* หน้ากากใช้กับ rim เฉพาะเมื่อมี rimBody — หน้ากากที่มีไว้หลุดโฟกัสอย่างเดียวต้องไม่สลับ rim เป็นโหมดเวกเตอร์ */
    m.uMaskOn.value = maskRT && rimBody ? 1 : 0
    const want = focusWant ? focusWant() : 0
    focusV.current += (want - focusV.current) * (1 - Math.exp(-Math.min(dt, 0.1) * 6))
    if (Math.abs(want - focusV.current) < 0.002) focusV.current = want
    else invalidate()
    const fv = maskRT ? focusV.current : 0
    m.uFocus.value = fv
    m.uFocusR.value = 11 * dpr * fv
    m.uMaskMix.value = rim * (rimK ? rimK.current : 1)
    m.uMask.value = maskRT ? maskRT.texture : null

    // ซ่อนตัวเองไว้ก่อน ไม่ให้กลุ่มว่าง ๆ นี้ไปโผล่ในบัฟเฟอร์
    if (self.current) self.current.visible = false
    gl.setRenderTarget(target)
    gl.clear()
    gl.render(scene, camera)
    /* หลัง gl.render: เมทริกซ์โลกของเฟรมนี้อัปเดตแล้ว */
    const bo = rimBehind?.obj
    if (bo) {
      const e = camera.projectionMatrix.elements
      m.uUnproj.value.set(1 / e[0], 1 / e[5], e[8] / e[0], e[9] / e[5])
      BP.setFromMatrixPosition(bo.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
      BN.setFromMatrixColumn(bo.matrixWorld, 2).transformDirection(camera.matrixWorldInverse)
      m.uBehind.value.set(BN.x, BN.y, BN.z, -BN.dot(BP))
      /* แกน x/y ของระนาบใน view space หารความยาวกำลังสอง = ฉายจุดบนระนาบกลับเป็นพิกัดในกลุ่ม */
      for (const [k, u] of [
        [0, m.uWinX.value],
        [1, m.uWinY.value],
      ]) {
        BA.setFromMatrixColumn(bo.matrixWorld, k)
        const l2 = BA.lengthSq()
        BA.transformDirection(camera.matrixWorldInverse).multiplyScalar(1 / Math.sqrt(l2))
        u.set(BA.x, BA.y, BA.z, -BA.dot(BP))
      }
      m.uWin.value.set(rimBehind.x0, rimBehind.gap, rimBehind.y, rimBehind.n)
      m.uWinB.value.set(rimBehind.w / 2, rimBehind.h / 2, rimBehind.r)
    } else m.uWin.value.w = 0
    if (maskRT) {
      const root = rim > 0 && rimBody?.obj ? rimBody.obj : fv > 0 && focusBody?.obj ? focusBody.obj : null
      /* ไม่มีอะไรต้องวาดและหน้ากากว่างอยู่แล้ว = ข้าม (ไม่ล้างบัฟเฟอร์ทุกเฟรมเปล่า ๆ) */
      if (root || maskDirty.current) drawMask(gl, camera, maskRT, root, maskList.current)
      maskDirty.current = !!root
    }
    gl.setRenderTarget(null)
    gl.clear()
    gl.render(post.scene, post.cam)
    if (self.current) self.current.visible = true
  }, 1)

  return <group ref={self} />
}
