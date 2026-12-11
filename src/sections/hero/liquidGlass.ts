import * as THREE from 'three'

/**
 * ผิวแก้วของฟอง — ท่า Liquid Glass ของ Apple (iOS 26 / macOS Tahoe)
 *
 * สิ่งที่ทำให้ Liquid Glass เป็นแบบนั้น: เนื้อใสเกือบไม่ย้อมสี, ขอบสะท้อนแสงคมฝั่งที่หันหาไฟ (ซ้ายบน)
 * กับแสงสะท้อนอ่อนกว่าฝั่งตรงข้าม (ขวาล่าง — แสงที่วิ่งทะลุเนื้อแก้วไปออกอีกฝั่ง), เส้นขอบบางสว่างรอบตัว
 * และแถบเลนส์จาง ๆ ด้านในขอบที่ความโค้งหักเหภาพข้างหลังจนมืดลงนิด
 *
 * ทำไมไม่ใช่ MeshTransmissionMaterial: แก้วนั้นหักเหได้แค่ของในแคนวาสตัวเอง แคนวาสนี้ว่าง (ฟ้าอยู่อีกแคนวาส)
 * จึงต้องใช้สีฉากหลังสำรองคงที่ — ได้แผ่นสีทึบย้อมโทน ไม่ใช่แก้วใส ที่นี่เนื้อแก้วโปร่งจริงผ่านอัลฟาของแคนวาส
 * ฟ้าของหน้าจึงอยู่ข้างหลังจริง ส่วน "ความเป็นแก้ว" มาจากแสงที่ขอบทั้งหมด (คิดจากทิศผิวของขอบมน)
 *
 * paint = ทาจุดบอกหน้าเป็นสีแบนตอนจบ: จุดของหน้าที่เปิดอยู่ขาว ที่เหลือฟ้าอ่อน — ผิวของเมชเดิม
 */
export function makeLiquidGlass() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uFill: { value: 0.1 },
      uPaint: { value: 0 },
      // จุดบอกหน้าสามจุด: กลาง x, y, ครึ่งกว้าง, ครึ่งสูง (หน่วยท้องถิ่นของเมช) · uAct = หน้าที่เปิดอยู่ต่อจุด
      uC0: { value: new THREE.Vector4(1e5, 0, 0, 0) },
      uC1: { value: new THREE.Vector4(1e5, 0, 0, 0) },
      uC2: { value: new THREE.Vector4(1e5, 0, 0, 0) },
      uAct: { value: new THREE.Vector3(1, 0, 0) },
      // พาเนลแบบ Spotlight: กลาง x, y, ครึ่งกว้าง, ครึ่งสูง · รัศมีมุม — เนื้อแก้วย้อมกรมท่า ไม่จาง ไม่ถูกทา
      uPanel: { value: new THREE.Vector4(1e5, 0, 0, 0) },
      uPanelR: { value: 0 },
      // ความเป็นพาเนล 0..1 — สีกรมท่าซึมเข้ามาตามการพอง ไม่โผล่ทันที (ตอนเริ่มพองยังเป็นแก้วใสเดียวกับฟอง)
      uPanelTint: { value: 0 },
      uPaintA: { value: new THREE.Color('#f2f3f8') },
      uPaintB: { value: new THREE.Color('#8db3f4') },
      /* ฟองกลายเป็นกระเบื้องลูกโลก (เรื่องโลก): ทาทึบไล่ฟ้าเขียว → น้ำเงิน ตามแนวทแยงของตัวฟอง */
      uTile: { value: 0 },
      uTileA: { value: new THREE.Color('#38e3c4') },
      uTileB: { value: new THREE.Color('#3d6bff') },
      uTileSpan: { value: 100 },
      /* โหมดมืด (บท Code): เนื้อแก้วเป็นกระจกดำเงา ขอบสะท้อนขาวอมม่วงคมขึ้น */
      uDark: { value: 0 },
      /* จางทั้งแผ่น (ปลายบท Code: เครื่องหลบให้วิดเจ็ตฟ้าเต็มจอ — ขอบแก้วไม่พาดทับ) */
      uFade: { value: 1 },
      /* วัสดุตามบท (workMotion matPhase): blueprint · ดิน (ระดับเท uClayY หน่วยท้องถิ่น) · ร้าว · แตก · แสงไหล */
      uBlue: { value: 0 },
      uClay: { value: 0 },
      uClayY: { value: 1e5 },
      uCrack: { value: 0 },
      uShat: { value: 0 },
      uFlow: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec2 vLocal;
      varying vec3 vO;
      void main() {
        vN = normalize(normalMatrix * normal);
        vO = normal;
        vLocal = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uBlue;
      uniform float uClay;
      uniform float uClayY;
      uniform float uCrack;
      uniform float uShat;
      uniform float uFlow;
      uniform float uTime;
      varying vec3 vO;
      float lgHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      uniform float uFill;
      uniform float uPaint;
      uniform vec4 uC0;
      uniform vec4 uC1;
      uniform vec4 uC2;
      uniform vec3 uAct;
      uniform vec4 uPanel;
      uniform float uPanelR;
      uniform float uPanelTint;
      uniform vec3 uPaintA;
      uniform vec3 uPaintB;
      uniform float uTile;
      uniform vec3 uTileA;
      uniform vec3 uTileB;
      uniform float uTileSpan;
      uniform float uDark;
      uniform float uFade;
      varying vec3 vN;
      varying vec2 vLocal;
      // อยู่ในจุด/แคปซูลไหม (กล่องมนรัศมีเท่าครึ่งด้านสั้น) — เผื่อขอบมนของเมชนิดหน่อย
      float inPill(vec4 c) {
        float r = min(c.z, c.w);
        vec2 q = abs(vLocal - c.xy) - vec2(c.z - r, c.w - r);
        return step(length(max(q, 0.0)) - r, r * 0.06);
      }
      void main() {
        vec3 n = normalize(vN);
        // 0 = หน้าที่หันหากล้อง, 1 = ขอบที่หันออกข้าง
        float rim = clamp(1.0 - n.z, 0.0, 1.0);
        vec2 side = length(n.xy) > 1e-4 ? normalize(n.xy) : vec2(0.0);
        vec2 L = normalize(vec2(-0.55, 0.83)); // ไฟจากซ้ายบน (แกน y ของมุมมองชี้ขึ้น)
        float toward = max(dot(side, L), 0.0);
        float away = max(dot(side, -L), 0.0);
        // ขอบสะท้อนคมฝั่งไฟ + แสงทะลุออกฝั่งตรงข้าม
        float spec = pow(rim, 2.2) * (pow(toward, 2.5) * 0.95 + pow(away, 2.5) * 0.5);
        // เส้นขอบบางสว่างรอบตัว (ตรงที่ผิวหันออกข้างเกือบสุด)
        float line = smoothstep(0.82, 0.98, rim) * 0.35;
        // แถบเลนส์ด้านในขอบ — มืดลงนิดตรงที่ความโค้งเริ่ม
        float lens = smoothstep(0.08, 0.45, rim) * (1.0 - smoothstep(0.45, 0.9, rim)) * 0.1;

        float a = uFill + spec + line;
        vec3 col = vec3(1.0);
        // แถบเลนส์ผสมเป็นเงาน้ำเงินเข้มบาง ๆ
        col = mix(col, vec3(0.08, 0.18, 0.42), lens / max(a + lens, 1e-4));
        a = clamp(a + lens, 0.0, 1.0);
        /* โหมดมืด: เนื้อแก้วใสเกือบหมด เหลือแต่ขอบสะท้อนขาวอมม่วงคม — แก้วนี้วาดทับของบนจอ เนื้อทึบ/ย้อมดำทำให้ของในจอหม่นและสีเพี้ยนระหว่างเปลี่ยน */
        float hl = clamp(spec * 1.3 + line * 1.4, 0.0, 1.0);
        col = mix(col, vec3(0.94, 0.92, 1.0), uDark);
        a = mix(a, clamp(0.03 + hl, 0.0, 1.0), uDark);

        float i0 = inPill(uC0);
        float i1 = inPill(uC1);
        float i2 = inPill(uC2);
        // สีของจุดตามหน้าที่เปิดอยู่: เปิด = A (ขาว) ไม่เปิด = B (ฟ้าอ่อน) ไล่ตามการเลื่อน
        float act = i0 * uAct.x + i1 * uAct.y + i2 * uAct.z;
        // ในพาเนล: เนื้อแก้วกรมท่าโปร่งแบบหน้าต่าง Spotlight (ขอบสะท้อนยังอยู่) — ไม่จางตามฟอง ไม่ถูกทาเป็นจุด
        vec2 pq = abs(vLocal - uPanel.xy) - (uPanel.zw - uPanelR);
        float inPanel = step(length(max(pq, 0.0)) - uPanelR, uPanelR * 0.04 + 1.0) * step(0.001, uPanel.z);
        // จุดบอกหน้าอยู่บนผิวพาเนล (เนื้อเดียวกัน) — ทาจุดก่อน แล้วที่เหลือของพาเนลเป็นแก้วกรมท่า
        float inDots = max(i0, max(i1, i2));
        float pt = uPaint * inDots;
        vec3 navy = vec3(0.09, 0.17, 0.42);
        float pn = inPanel * (1.0 - pt) * uPanelTint;
        col = mix(col, mix(navy, vec3(1.0), clamp(spec + line, 0.0, 1.0)), pn);
        a = mix(a, clamp(0.62 + spec * 0.5 + line, 0.0, 1.0), pn);
        col = mix(col, mix(uPaintB, uPaintA, act), pt);
        a = mix(a, 1.0, pt);
        /* กระเบื้อง: ไล่สีตามแนวทแยง + ขอบที่หันออกข้างเข้มลง (ผนังกระเบื้อง) + ไฮไลต์ขอบฝั่งไฟ */
        float tg = clamp(0.5 + (vLocal.x * 0.8 - vLocal.y * 0.6) / max(uTileSpan, 1.0), 0.0, 1.0);
        vec3 tc = mix(uTileA, uTileB, smoothstep(0.1, 0.95, tg));
        tc = mix(tc, uTileB * 0.8, smoothstep(0.3, 0.9, rim));
        tc += vec3(spec * 0.6 + line * 0.5);
        col = mix(col, tc, uTile);
        a = mix(a, 1.0, uTile);
        /*
         * ── วัสดุตามบท (Joe 2026-12-05 storyboard แบบ 2 · จังหวะใน workMotion MAT) ──
         * หน้าที่หันหากล้อง (face) คือจอเครื่อง — ทุกวัสดุเปิดหน้านี้ไว้ ของบนจอ (การ์ดใน BenchScreen) ข้างใต้ต้องเห็น
         */
        /* หน้า/ขอบจาก normal ของตัววัตถุ (หน้าจอ = +z) — normal ฝั่งกล้องเพี้ยนตอนเครื่องหงาย + ใส่เพอร์สเปกทีฟเอง */
        float oz = abs(normalize(vO).z);
        float face = smoothstep(0.86, 0.97, oz);
        /* แสงไหลในแก้ว (Code): แถบเรืองวิ่งทแยงในเนื้อแก้ว เข้มที่สัน บางที่หน้า */
        float fl = smoothstep(0.88, 1.0, sin(vLocal.y * 0.045 + vLocal.x * 0.02 - uTime * 2.4));
        fl += smoothstep(0.93, 1.0, sin(vLocal.y * 0.08 - vLocal.x * 0.03 - uTime * 3.7 + 1.7)) * 0.6;
        fl *= (0.45 + 0.55 * (1.0 - face)) * uFlow;
        col = mix(col, vec3(0.55, 1.0, 0.93), clamp(fl, 0.0, 1.0));
        a = max(a, fl * 0.85);
        /* ดิน: ด้านทึบ แสงนุ่มจากซ้ายบน · หน้าจอโปร่ง (ดินแค่ขอบจอบาง ๆ) · เทจากล่างขึ้น (ใต้ uClayY = มีดิน) */
        /*
         * แตกทีละชิ้น (ชิ้น = เซลล์ voronoi) สุ่มลำดับ · ร้าว = ขอบเซลล์ ปรากฏทีละเส้นตาม uCrack
         * ข้ามทั้งก้อนเมื่อ uCrack/uShat เป็น 0 — ไม่งั้นบางเซลล์ (hash ชนเกณฑ์ที่ 0 บน ANGLE/D3D) ยังขึ้นเป็นเส้นเหลี่ยมบนจอ
         * แม้ปิดรอยร้าวแล้ว (Joe 2026-12-07 "เอาเส้นเหลี่ยมออกให้หมด") · ได้ข้ามลูป 9 รอบต่อพิกเซลด้วย
         */
        float gone = 0.0;
        float crk = 0.0;
        if (uCrack > 0.001 || uShat > 0.001) {
          vec2 g = vLocal / 24.0;
          vec2 ip = floor(g);
          vec2 fp = fract(g);
          float d1 = 9.0;
          float d2 = 9.0;
          vec2 cid = ip;
          for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
              vec2 o = vec2(float(i), float(j));
              vec2 r = o + vec2(lgHash(ip + o), lgHash(ip + o + 17.0)) - fp;
              float dd = dot(r, r);
              if (dd < d1) { d2 = d1; d1 = dd; cid = ip + o; } else if (dd < d2) { d2 = dd; }
            }
          }
          gone = uShat > 0.001 ? step(lgHash(cid + 5.3), uShat) : 0.0;
          crk = uCrack > 0.001 ? (1.0 - smoothstep(0.0, 0.07, sqrt(d2) - sqrt(d1))) * step(lgHash(cid * 1.7), uCrack * 1.15) : 0.0;
        }
        float fillM = 1.0 - smoothstep(uClayY - 2.0, uClayY + 2.0, vLocal.y);
        float cm = clamp(uClay, 0.0, 1.0) * fillM * (1.0 - gone);
        float lam = 0.5 + 0.5 * max(dot(n, normalize(vec3(-0.45, 0.6, 0.75))), 0.0);
        vec3 clayC = vec3(0.93, 0.76, 0.62) * lam;
        clayC = mix(clayC, vec3(1.0, 0.93, 0.62) * 1.25, crk * (1.0 - face * 0.6));
        col = mix(col, clayC, cm);
        a = mix(a, mix(1.0, 0.16 + crk * 0.7, face), cm);
        /* blueprint: เหลือแค่เส้นขาวตามขอบที่หันออกข้าง + เนื้อฟ้าจางมาก */
        /* เส้นตามขอบ bevel รอบหน้าจอ (คมเป็นเส้น) + ผนังข้างจาง ๆ */
        float bpl = smoothstep(0.45, 0.86, oz) * (1.0 - smoothstep(0.9, 0.97, oz)) + (1.0 - smoothstep(0.0, 0.45, oz)) * 0.25;
        col = mix(col, mix(vec3(0.62, 0.78, 1.0), vec3(1.0), bpl), uBlue);
        a = mix(a, 0.05 + bpl * 0.9, uBlue);
        gl_FragColor = vec4(col, a * uFade);
        // สีเทาของแบบเป็น sRGB — three แปลงเป็นเชิงเส้นตอนตั้งค่า ต้องแปลงกลับตอนออก ไม่งั้นเทาเข้มกว่าแบบ
        #include <colorspace_fragment>
      }`,
  })
}

/**
 * แก้วเดียวกับฟอง แต่ย้อมสี — วิดเจ็ตบนจอเครื่อง (./BenchScreen) ให้คุณภาพผิวเท่าฟองหัวเรื่อง
 *
 * แสงที่ขอบชุดเดียวกับ makeLiquidGlass ทุกตัวเลข (ขอบสะท้อนฝั่งไฟซ้ายบน แสงทะลุฝั่งตรงข้าม เส้นขอบบาง แถบเลนส์)
 * ต่างแค่เนื้อ: ย้อมสีของวิดเจ็ต และหนากว่าฟอง (body) จึงอ่านเป็นแผ่นสีพาสเทลใส ไม่ใช่พลาสติกทึบ
 * เนื้อหนาขึ้นนิดที่ขอบ (แก้วหนาตามความโค้ง) · โปร่งจริงผ่านอัลฟาของแคนวาส ฟ้าข้างหลังจึงทะลุมา
 */
export function makeTintGlass(color: THREE.ColorRepresentation, body: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    /* uFill: ระดับสี — เหนือระดับเติมแล้ว (หน่วยท้องถิ่นของแผ่น y · ไหลลงตามลำแสงสแกน) · uSpan ครึ่งความสูงแผ่น — บท Code วิดเจ็ตเติมสีเต็มใบ */
    uniforms: { uTint: { value: new THREE.Color(color) }, uBody: { value: body }, uDark: { value: 0 }, uFill: { value: 1e5 }, uSpan: { value: 1 }, uFillTop: { value: new THREE.Color(color) }, uFillBot: { value: new THREE.Color(color) }, uAlpha: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying float vY;
      void main() {
        vN = normalize(normalMatrix * normal);
        vY = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      uniform float uBody;
      uniform float uDark;
      uniform float uFill;
      uniform float uSpan;
      uniform vec3 uFillTop;
      uniform vec3 uFillBot;
      uniform float uAlpha;
      varying vec3 vN;
      varying float vY;
      void main() {
        vec3 n = normalize(vN);
        float rim = clamp(1.0 - n.z, 0.0, 1.0);
        vec2 side = length(n.xy) > 1e-4 ? normalize(n.xy) : vec2(0.0);
        vec2 L = normalize(vec2(-0.55, 0.83));
        float toward = max(dot(side, L), 0.0);
        float away = max(dot(side, -L), 0.0);
        float spec = pow(rim, 2.2) * (pow(toward, 2.5) * 0.95 + pow(away, 2.5) * 0.5);
        float line = smoothstep(0.82, 0.98, rim) * 0.35;
        float lens = smoothstep(0.08, 0.45, rim) * (1.0 - smoothstep(0.45, 0.9, rim)) * 0.1;

        float a = uBody * (0.85 + 0.3 * smoothstep(0.0, 0.6, rim));
        vec3 col = uTint;
        float hl = clamp(spec + line, 0.0, 1.0);
        col = mix(col, vec3(1.0), hl / max(a + hl, 1e-4));
        a += hl;
        col = mix(col, uTint * 0.5, lens / max(a + lens, 1e-4));
        a = clamp(a + lens, 0.0, 1.0);
        /* โหมดมืด: การ์ดกระจกดำย้อมสีจาง ๆ ขอบเรืองสีของมันเอง */
        vec3 dk = mix(vec3(0.07, 0.065, 0.11) + uTint * 0.07, mix(uTint, vec3(1.0), 0.45), clamp(hl * 1.2, 0.0, 1.0));
        col = mix(col, dk, uDark);
        a = mix(a, clamp(0.45 + hl, 0.0, 1.0), uDark);
        /* เติมสี: ใต้ระดับเป็นสีไล่ของวิดเจ็ต (บน → ล่าง) ขอบยังสะท้อนแสง · ผิวน้ำสีเป็นเส้นสว่างนุ่ม */
        vec3 vivid = mix(uFillBot, uFillTop, smoothstep(-uSpan, uSpan, vY));
        /* เติมจากบนลงล่าง: เหนือระดับ = เติมแล้ว (ระดับเลื่อนลงตามลำแสงสแกน) */
        float under = smoothstep(uFill - 1.5, uFill + 1.5, vY);
        vec3 fc = mix(vivid, vec3(1.0), clamp(hl * 0.9, 0.0, 1.0));
        col = mix(col, fc, under);
        a = mix(a, 1.0, under);
        float lip = exp(-(vY - uFill) * (vY - uFill) / 18.0) * step(-uSpan, uFill) * step(uFill, uSpan);
        col = mix(col, vec3(1.0), lip * 0.7);
        a = max(a, lip * 0.8) * uAlpha;
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
  })
}

/**
 * วิดเจ็ตแบบภาพประกอบ macOS Sonoma (Shortcuts) — แผ่นหนาทึบ หน้าไล่สีพ่นนุ่มหลายโทน เกรนฟิล์ม ขอบข้างเรืองเขียวมะนาว
 *
 * uniform ชุดเดียวกับ makeTintGlass (uDark · uFill · uSpan · uFillTop · uFillBot · uAlpha) — บท Code ใช้ต่อได้ไม่ต้องแก้
 * หน้าโหมดสว่างไล่จาก uFillBot → uFillTop (แนวทแยง) แทนแก้วใส
 */
export function makeChunkyTile(color: THREE.ColorRepresentation) {
  return new THREE.ShaderMaterial({
    transparent: true,
    toneMapped: false,
    uniforms: { uTint: { value: new THREE.Color(color) }, uDark: { value: 0 }, uFill: { value: 1e5 }, uSpan: { value: 1 }, uFillTop: { value: new THREE.Color(color) }, uFillBot: { value: new THREE.Color(color) }, uAlpha: { value: 1 }, uFaceTop: { value: new THREE.Color(color) }, uFaceBot: { value: new THREE.Color(color) }, uFaceMid: { value: new THREE.Color(color) }, uMap: { value: null as THREE.Texture | null }, uHasMap: { value: 0 }, uVivid: { value: 0 }, uHalf: { value: new THREE.Vector2(1, 1) }, uPortal: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uDotPx: { value: 9 }, uTime: { value: 0 }, uFlat: { value: 0 }, uEdge: { value: new THREE.Color(color) }, uEdgeW: { value: 0 }, uRad: { value: 0 }, uWait: { value: 0 }, uProg: { value: 0 }, uIris: { value: 2 }, uShine: { value: -9 }, uBlue: { value: 0 }, uClay: { value: 0 }, uClayTint: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vO;
      varying vec3 vP;
      void main() {
        vN = normalize(normalMatrix * normal);
        vO = normal;
        vP = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      uniform float uDark;
      uniform float uFill;
      uniform float uSpan;
      uniform vec3 uFillTop;
      uniform vec3 uFillBot;
      uniform float uAlpha;
      uniform vec3 uFaceTop;
      uniform vec3 uFaceBot;
      uniform vec3 uFaceMid;
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform float uVivid;
      uniform vec2 uHalf;
      uniform float uPortal;
      uniform vec2 uRes;
      uniform float uDotPx;
      uniform float uTime;
      uniform float uFlat;
      uniform vec3 uEdge;
      uniform float uEdgeW;
      uniform float uRad;
      uniform float uWait;
      uniform float uProg;
      uniform float uIris;
      uniform float uShine;
      varying vec3 vN;
      varying vec3 vO;
      varying vec3 vP;
      uniform float uBlue;
      uniform float uClay;
      uniform float uClayTint;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      void main() {
        /* ขอบข้าง = ผิวที่ไม่หันหน้า (normal ท้องถิ่นแกน z ต่ำ) — นับส่วนโค้งของ bevel ด้วย */
        float side = 1.0 - smoothstep(0.35, 0.85, abs(normalize(vO).z));
        float t = clamp(vP.y / max(uSpan, 1.0) * 0.5 + 0.5, 0.0, 1.0);
        float d = clamp((vP.y - vP.x * 0.55) / max(uSpan, 1.0) * 0.5 + 0.5, 0.0, 1.0);
        /*
         * หน้าแบบภาพประกอบ Sonoma: ไล่สีพ่นสามโทน (ล่าง → แถบกลาง → บน) เส้นแบ่งบิดตามนอยส์นุ่ม ๆ ไม่ใช่ไล่ทแยงตรง
         * สีเติมของบท Code (vivid) แยกจากหน้าโหมดสว่าง
         */
        vec3 vivid = mix(uFillBot, uFillTop, smoothstep(0.0, 1.0, d));
        float w = (vnoise(vP.xy * 0.018 + 3.1) - 0.5) * 0.42 + (vnoise(vP.xy * 0.05 + 7.7) - 0.5) * 0.12;
        float g3 = clamp(d + w, 0.0, 1.0);
        vec3 face = g3 < 0.5 ? mix(uFaceBot, uFaceMid, smoothstep(0.0, 0.5, g3)) : mix(uFaceMid, uFaceTop, smoothstep(0.5, 1.0, g3));
        if (uHasMap > 0.5) face = texture2D(uMap, clamp(vP.xy / (uHalf * 2.0) + 0.5, 0.0, 1.0)).rgb;
        float glow = exp(-dot(vP.xy - vec2(-0.5, 0.6) * uSpan, vP.xy - vec2(-0.5, 0.6) * uSpan) / (uSpan * uSpan * 1.4));
        face = mix(face, vec3(1.0), glow * 0.08 * (1.0 - uFlat));
        /*
         * แบบการ์ด rolodex (uFlat): สีเรียบสีเดียว · ขอบหนาสีโทนเดียวกันรอบหน้า (ระยะจากขอบสี่เหลี่ยมมน) · ไม่มีเกรน ไม่มีขอบเรือง
         */
        if (uFlat > 0.5) {
          if (uHasMap < 0.5) face = uFaceMid;
          if (uEdgeW > 0.0) {
            vec2 q = abs(vP.xy) - (uHalf - vec2(uRad));
            float sdr = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRad;
            float aa = max(fwidth(sdr), 0.5);
            face = mix(face, uEdge, smoothstep(-uEdgeW - aa, -uEdgeW + aa, sdr));
          }
        }
        /*
         * ไอคอนแอปกำลังติดตั้ง (หน้ามีภาพ): ไอคอนหม่นมืด + วงแหวนกับพายความคืบหน้ากลางไอคอน (เริ่ม 12 นาฬิกา ตามเข็ม)
         * เสร็จแล้วรูเปิดจากกลางออกไปถึงมุม (uIris) เผยสีจริง · แสงเงาวาบกวาดทแยงล่างซ้าย → ขวาบน (uShine)
         */
        if (uHasMap > 0.5) {
          vec2 pq = vP.xy / uHalf;
          float rr = length(pq);
          float aw = fwidth(rr) * 1.2;
          float wait = uWait * smoothstep(uIris - 0.06, uIris + aw, rr);
          float lum = dot(face, vec3(0.299, 0.587, 0.114));
          vec3 dimC = mix(face, vec3(lum), 0.6) * 0.36;
          float ang = atan(pq.x, pq.y);
          ang = ang < 0.0 ? ang + 6.2831853 : ang;
          float ring = 1.0 - smoothstep(0.03 - aw, 0.03 + aw, abs(rr - 0.37));
          float pie = (1.0 - smoothstep(0.29 - aw, 0.29 + aw, rr)) * step(ang, uProg * 6.2831853);
          dimC = mix(dimC, vec3(1.0), max(ring * 0.55, pie * 0.92));
          face = mix(face, dimC, wait);
          float sd = (pq.x + pq.y) * 0.5 - uShine;
          float sd2 = sd + 0.2;
          face += (exp(-sd * sd / 0.018) * 0.55 + exp(-sd2 * sd2 / 0.004) * 0.3) * step(-2.0, uShine);
        }
        /*
         * สันข้าง = สีหน้าเข้มลง (ไม่ใช่ทามะนาวทั้งสัน) · เส้นเรืองบาง ๆ ตรงขอบหน้า (bevel) ด้านล่าง/ขวา
         * ไล่เขียวมะนาว → ชมพูตามแนว แบบขอบไทล์ในภาพ ref
         */
        vec2 sd = length(vO.xy) > 1e-4 ? normalize(vO.xy) : vec2(0.0);
        float lowR = smoothstep(-0.2, 0.7, dot(sd, normalize(vec2(0.55, -0.85))));
        float lipB = smoothstep(0.45, 0.72, abs(normalize(vO).z)) * (1.0 - smoothstep(0.82, 0.97, abs(normalize(vO).z)));
        vec3 lime = mix(vec3(0.88, 1.0, 0.45), vec3(1.0, 0.78, 0.86), smoothstep(-1.0, 1.0, vP.x / max(uSpan, 1.0)));
        vec3 col = mix(face, uFlat > 0.5 && uEdgeW > 0.0 ? uEdge * 0.82 : face * 0.68, side);
        col = mix(col, lime, lipB * lowR * 0.95 * (1.0 - uFlat));
        /* เกรนฟิล์ม (พิกเซลจอ) */
        col += (hash(floor(gl_FragCoord.xy)) - 0.5) * 0.17 * (1.0 - uFlat);
        float a = 1.0;
        /* โหมดมืด: แผ่นมืดย้อมสีจาง ขอบเรือง (บท Code ก่อนสแกนเติมสี) */
        vec3 dk = mix(vec3(0.02, 0.018, 0.035) + uTint * 0.03, mix(uTint, vec3(1.0), 0.45), side * 0.8);
        col = mix(col, dk, uDark);
        a = mix(a, 0.5 + side * 0.4, uDark);
        /* เติมสี (บท Code): เหนือระดับ = หน้าไล่สีเต็ม */
        float under = smoothstep(uFill - 1.5, uFill + 1.5, vP.y);
        /* เติมแล้ว = หน้าแบบโหมดสว่าง (widget ชุดเดียวกัน) · uVivid → สีเติมล้วน (การ์ดฟ้าตอนขยายเต็มจอ ต่อเป็นท้องฟ้า) */
        col = mix(col, mix(mix(face, vivid, uVivid), face * 0.68, side * (1.0 - uVivid)), under * uDark);
        a = mix(a, 1.0, under);
        float lip = exp(-(vP.y - uFill) * (vP.y - uFill) / 18.0) * step(-uSpan, uFill) * step(uFill, uSpan);
        col = mix(col, vec3(1.0), lip * 0.7 * uDark);
        /*
         * portal (การ์ดฟ้า = หน้าต่างไปฟ้าของ section ถัดไป): หน้าการ์ดเป็นท้องฟ้าที่ *ตรึงกับจอ* (พิกัด gl_FragCoord)
         * ไล่สีเดียวกับ .ss-sky (#1f6fe0 → #3f8cf0 → #6aaaf5) + เมฆจุดครึ่งโทนแบบฟ้าของ hero — การ์ดขยายเท่าไร ฟ้าข้างในไม่ขยับ
         * = มองทะลุหน้าต่าง · เต็มจอแล้วการ์ดจางออก ฟ้าจริงข้างหลังเป็นภาพเดียวกัน ไม่มีรอยต่อ · สันการ์ดยังเป็นกรอบหน้าต่าง
         */
        if (uPortal > 0.001) {
          vec2 sp = gl_FragCoord.xy / uRes;
          float ty = 1.0 - sp.y;
          vec3 skyc = ty < 0.55 ? mix(vec3(0.0123, 0.1559, 0.7454), vec3(0.0513, 0.2623, 0.8714), ty / 0.55) : mix(vec3(0.0513, 0.2623, 0.8714), vec3(0.1441, 0.4020, 0.9131), (ty - 0.55) / 0.45);
          vec2 cp = vec2(sp.x * uRes.x / uRes.y, sp.y) * vec2(2.4, 5.6) + vec2(uTime * 0.02, 0.0);
          float cn = vnoise(cp) * 0.55 + vnoise(cp * 2.1 + 3.7) * 0.3 + vnoise(cp * 0.45 + 9.1) * 0.45;
          float cd = smoothstep(0.6, 0.76, cn) * mix(0.6, 1.0, smoothstep(0.08, 0.45, abs(sp.x - 0.5)));
          vec2 cell = fract(gl_FragCoord.xy / uDotPx) - 0.5;
          float rad = sqrt(cd) * 0.62;
          float dotv = 1.0 - smoothstep(rad - 0.06, rad + 0.02, length(cell));
          skyc = mix(skyc, mix(vec3(0.68, 0.78, 0.96), vec3(0.88), cd), dotv * 0.78);
          col = mix(col, mix(skyc, col, side), uPortal);
        }
        /*
         * ── วัสดุตามบท (workMotion matPhase) ──
         * ดิน: หน้าการ์ดเป็นดินด้าน (ไม่มีเกรน ไม่มีขอบเรือง) สีพาสเทล → สีจริงตาม uClayTint · สันข้างเข้มลง
         * blueprint: เหลือแค่เส้นขาวตามสัน/ขอบ bevel ของการ์ด เนื้อฟ้าจางมาก
         */
        float nz = abs(normalize(vO).z);
        float lamb = 0.6 + 0.4 * max(dot(normalize(vN), normalize(vec3(-0.45, 0.6, 0.75))), 0.0);
        vec3 pastel = mix(face, vec3(0.95, 0.88, 0.82), 0.55);
        vec3 clayF = mix(pastel, face, uClayTint) * lamb * mix(1.0, 0.72, side);
        col = mix(col, clayF, uClay);
        a = mix(a, 1.0, uClay);
        float bl = 1.0 - smoothstep(0.86, 0.97, nz);
        col = mix(col, mix(vec3(0.62, 0.78, 1.0), vec3(1.0), bl), uBlue);
        a = mix(a, 0.06 + bl * 0.9, uBlue);
        a = max(a, lip * 0.8) * uAlpha;
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
  })
}
