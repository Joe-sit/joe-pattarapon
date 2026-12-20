import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { makeRandom, useDisposable } from '@/joespresso/scene/utils'

/**
 * ก้อนเมฆหน้าสุด — กรอบนุ่ม ๆ ที่ขอบจอ ไม่ใช่เมฆในฉาก
 *
 * หน้าที่ของมันคือ "บังมุม" ให้ภาพดูมีชั้นหน้า/ชั้นหลัง (foreground framing) ตำแหน่งจึงยึด
 * กับกรอบภาพ ไม่ใช่กับโลก: ทุกเฟรมคำนวณขนาดกรวยภาพที่ระยะ clDist แล้ววางก้อนตามพิกัด
 * ปกติ (u, v ในช่วง -1..1 ของกรอบ) ก้อนจึงเกาะขอบจอเท่ากันทุกอัตราส่วน และไม่หลุดเฟรม
 * เวลากล้องแพน/ซูมตอนอินโทร
 *
 * รูปทรง = ลูกกลมหลายลูกเกาะกัน ไม่ใช่ก้อนเดียวที่ปั้นให้ฟู: ก้อนเดียวจะได้เงาเรียบผืนเดียว
 * ซึ่งอ่านเป็นหินมากกว่าเมฆ ส่วนหลายลูกซ้อนกันให้ขอบเป็นวง ๆ และมีร่องเงาระหว่างลูก
 * ซึ่งเป็นสิ่งที่ทำให้ตาอ่านว่า "ฟู"
 */

/** ลูกกลมหน่วยใบเดียว ใช้ร่วมทุกก้อนทุกลูก — ต่างกันแค่ scale ห้าม dispose (แชร์ระดับโมดูล) */
const PUFF = new THREE.SphereGeometry(1, 22, 14)

/**
 * ผังก้อน: [u, v, สเกล, seed]
 * u/v = พิกัดในกรอบภาพ (-1..1) ค่าที่เกิน 1 เล็กน้อย = โผล่มาครึ่งก้อนจากนอกจอ ซึ่งเป็น
 * สิ่งที่ทำให้มันอ่านเป็น "เมฆที่บังเลนส์" ไม่ใช่ก้อนที่ถูกวางไว้กลางจอ
 *
 * สองมุมบนไม่มีก้อน — โลโก้อยู่มุมบนซ้ายและเมนูอยู่มุมบนขวา ก้อนที่บังมุมบนจึงทับของที่
 * ต้องอ่านออก เหลือกรอบเฉพาะขอบล่างกับก้อนบนกลางที่โผล่มาจากนอกเฟรม
 */
const CLOUDS = [
  [-1.12, -0.86, 1.35, 3],
  [-0.72, -1.16, 1.0, 11],
  /* ฝั่งขวาสองก้อน ([1.16, -0.78] ขอบขวา · [0.74, -1.2] ขวาล่าง) ถอดออก — Joe 2026-12-19 "เอาเมฆขวาออก" */
  [0.1, 1.24, 1.1, 41],
]

/**
 * ลูกกลมในหนึ่งก้อน — ก้นแบน หลังเป็นตะปุ่มตะป่ำ (สุ่มคงที่จาก seed)
 *
 * เมฆการ์ตูนอ่านออกจากเส้นรอบรูปสองอย่าง: ก้นที่ค่อนข้างเรียบ กับหลังที่เป็นก้อนกลมโป่ง
 * ไม่เท่ากัน ถ้าเรียงลูกกลมรอบวงเท่า ๆ กันจะได้ก้อนกลมคล้ายพวงองุ่น ไม่ใช่เมฆ
 *
 * ทุกลูกจึงถูกวางบนแนวนอนเดียวกัน (y ต่ำสุดเท่ากัน) แล้วให้รัศมีต่างกันมาก ๆ ลูกใหญ่อยู่กลาง
 * ค่อยเล็กลงไปทางปลาย ด้านบนมีลูกเสริมซ้อนอีกชั้นให้หลังฟูขึ้นเป็นชั้น ๆ
 */
function puffs(seed) {
  const rand = makeRandom(seed)
  const out = []
  /** แถวล่าง: ลูกใหญ่กลาง เล็กลงทางปลาย — ก้นทุกลูกอยู่ระดับเดียวกัน */
  const n = 5 + Math.floor(rand() * 2)
  for (let i = 0; i < n; i++) {
    // -1..1 จากกลางก้อน
    const u = (i / (n - 1)) * 2 - 1
    const r = (0.95 - 0.42 * u * u) * (0.86 + rand() * 0.28)
    const x = u * 0.92
    out.push({
      p: [x, r * 0.62, (rand() - 0.5) * 0.3],
      s: [r, r * (0.82 + rand() * 0.14), r * 0.92],
    })
  }
  /** แถวบน: ลูกเล็กกว่า ซ้อนเยื้องไปข้างหลัง ทำให้หลังก้อนเป็นชั้น ไม่ใช่โดมเดียว */
  const m = 2 + Math.floor(rand() * 2)
  for (let i = 0; i < m; i++) {
    const u = (rand() - 0.5) * 1.15
    const r = 0.42 + rand() * 0.3
    out.push({
      p: [u, 0.92 + r * 0.42 + rand() * 0.12, -0.12 - rand() * 0.24],
      s: [r, r * 0.9, r * 0.88],
    })
  }
  return out
}

/** ที่พักคำนวณเมทริกซ์ — ตัวเดียวใช้ซ้ำทุกลูกทุกเฟรม ไม่สร้างออบเจกต์ในลูป */
const CLOUD_OBJ = new THREE.Object3D()
const LUMP_OBJ = new THREE.Object3D()
const OUT_MAT = new THREE.Matrix4()

/**
 * dist = ระยะจากกล้อง (ยิ่งน้อยยิ่งใหญ่และยิ่งอยู่หน้า), scale = ตัวคูณขนาดรวม
 * drift = แอมพลิจูดการไหวเบา ๆ (หน่วยของกรอบภาพต่อรอบ) — 0 = นิ่งสนิท
 *
 * ทุกลูกของทุกก้อนเป็น InstancedMesh ใบเดียว: ลูกกลมใบเดียวกัน วัสดุใบเดียวกัน ต่างกันแค่
 * เมทริกซ์ — แยกเป็น mesh ละใบคือจ่าย draw call ห้าสิบครั้งต่อเฟรมเพื่อภาพเดิมเป๊ะ
 */
export function EdgeClouds({ dist = 15, scale = 1, drift = 0.02, tint = '#ffffff', flat = false }) {
  const inst = useRef()
  /** ลูกทั้งหมดเรียงแบน ๆ พร้อมบอกว่าเป็นของก้อนไหน — ผังคงที่ สุ่มครั้งเดียวจาก seed */
  const lumps = useMemo(
    () => CLOUDS.flatMap(([, , , seed], ci) => puffs(seed).map((l) => ({ ci, ...l }))),
    [],
  )
  /**
   * ผิวเมฆไม่รับไฟของฉาก — ไล่เฉดจากทิศของผิวเอง
   *
   * ไฟของฉากตั้งไว้แรง (key 4) สำหรับของสีจัด พอเจอผิวขาวล้วน ค่าที่ได้เกิน 1 ทุกด้าน
   * ทั้งก้อนเลยถูกตัดเป็นขาวแบนแผ่นเดียว ไม่เหลือไล่เฉดให้ตาอ่านว่าเป็นทรงกลม
   * (ยังโดน cel pass ตัดเป็นชั้นซ้ำอีกที) เมฆจึงมีสูตรแสงของตัวเอง คุมคอนทราสต์ได้ตรง ๆ
   *
   * สามชั้นที่ทำให้อ่านเป็นก้อนฟู:
   *  · ยอดสว่าง ท้องอมฟ้า — ไล่ตาม n.y คือสิ่งที่บอกว่าแสงมาจากฟ้าด้านบน
   *  · ไฟเฉียงหนึ่งดวง (คงที่ในสายตา) ให้แต่ละลูกมีด้านสว่าง/ด้านเงาของตัวเอง รอยต่อ
   *    ระหว่างลูกจึงอ่านเป็นร่อง ไม่ใช่เส้นขอบ
   *  · ขอบก้อนสว่างขึ้นเล็กน้อย (fresnel) — ขนฟุ้งรับแสงรอบตัวแบบเมฆจริง
   */
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTop: { value: new THREE.Color(tint) },
          /* ร่องเงาเป็นฟ้าอิ่ม (เดิม #8fb2de ผสมขาวแล้วออกเทา) */
          uBot: { value: new THREE.Color('#9fc8f4') },
          uShade: { value: 1 },
          /**
           * 1 = ภาพเวกเตอร์แบน: สองสีตัดขอบ (ตัวขาว / ท้องฟ้าอ่อน) ไม่มีไล่เฉด ไม่มีขอบสว่าง
           * ท้องสีเดียวกับท้องเมฆบนฟ้าโหมดเวกเตอร์ (VEC_CLOUD_SHADE ใน NewHeroScene)
           */
          uFlat: { value: 0 },
          uFlatBot: { value: new THREE.Color('#c9e5fb') },
        },
        /**
         * เชดเดอร์ดิบไม่ได้จัดการ instancing ให้เอง — ต้องคูณ instanceMatrix เอง
         * (วัสดุมาตรฐานของ three แทรกให้อัตโนมัติ แต่ ShaderMaterial ไม่มีใครแทรกให้)
         *
         * normal ต้องหารด้วยสเกลก่อนหมุน เพราะแต่ละลูกถูกย่อไม่เท่ากันสามแกน ถ้าคูณ
         * instanceMatrix ตรง ๆ ทิศของผิวจะเบี้ยวตามการย่อ แล้วไล่เฉดจะผิดทั้งก้อน
         */
        vertexShader: `
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vec3 p = position;
            vec3 n = normal;
            #ifdef USE_INSTANCING
              vec3 sc = vec3(
                length(instanceMatrix[0].xyz),
                length(instanceMatrix[1].xyz),
                length(instanceMatrix[2].xyz)
              );
              mat3 rot = mat3(
                instanceMatrix[0].xyz / sc.x,
                instanceMatrix[1].xyz / sc.y,
                instanceMatrix[2].xyz / sc.z
              );
              p = (instanceMatrix * vec4(position, 1.0)).xyz;
              n = rot * (normal / sc);
            #endif
            vN = normalize(normalMatrix * n);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform vec3 uTop;
          uniform vec3 uBot;
          uniform float uShade;
          uniform float uFlat;
          uniform vec3 uFlatBot;
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            if (uFlat > 0.5) {
              vec3 fn = normalize(vN);
              /* ท้องเมฆ = ผิวที่หันลงเกินเกณฑ์ (เอียงตามไฟซ้ายบนนิด) — ขอบเกลี่ยแค่ fwidth */
              float fk = fn.y + fn.x * -0.25;
              float fa = fwidth(fk);
              gl_FragColor = vec4(mix(uFlatBot, uTop, smoothstep(-0.3 - fa, -0.3 + fa, fk)), 1.0);
              return;
            }
            /*
             * เมฆการ์ตูนลงเฉดคม (Joe 2026-12-07 "เมฆของจอไม่เลิศ" — แบบเดิมไล่ยาวทั้งก้อน ท้องเทาหม่น ลูกกลืนกันเป็นก้อนเดียว)
             * สามชั้นตัดขอบนุ่ม: ยอดขาว · กลางฟ้าจาง · ร่องเงาฟ้าอิ่ม (ไม่ใช่เทา) — แต่ละลูกได้เงาของตัวเอง
             * รอยต่อระหว่างลูกจึงเป็นลอนเมฆชัด ๆ แบบของอื่นใน hero ที่ลงเฉดคม · ขอบรับแสงฟ้าให้ก้อนไม่ทึบ
             */
            vec3 n = normalize(vN);
            /*
             * ไฟจากฟ้าตรง ๆ (ไม่เอียงซ้าย/ขวา) — ก้อนเกาะขอบจอ เห็นแค่ด้านที่หันเข้ากลางจอ ไฟเอียงข้างใดข้างหนึ่ง
             * จะทำให้ก้อนฝั่งหนึ่งขาวล้วน อีกฝั่งเทาทั้งก้อน · ไฟจากบน = ท้องของทุกลูกเป็นเสี้ยวเงาทับลูกข้างล่าง
             */
            vec3 L = normalize(vec3(0.0, 0.9, 0.35));
            float d = dot(n, L) * uShade;
            float lit = smoothstep(0.04, 0.2, d);
            float mid = smoothstep(-0.45, -0.25, d);
            vec3 col = mix(uBot, mix(uBot, uTop, 0.72), mid);
            col = mix(col, uTop, lit);
            /* ท้องก้อนหันลงพื้น — อมฟ้าขึ้นอีกนิด (แสงสะท้อนจากฟ้าด้านล่าง) */
            col = mix(col, uBot * 0.94, smoothstep(-0.2, -0.85, n.y) * 0.35);
            float fres = pow(1.0 - clamp(dot(n, normalize(vV)), 0.0, 1.0), 2.4);
            col = mix(col, uTop, fres * 0.45 * (1.0 - lit));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [tint],
  )
  useDisposable(mat)

  useFrame(({ camera, clock }) => {
    const im = inst.current
    if (!im) return
    mat.uniforms.uFlat.value = flat ? 1 : 0
    const h = 2 * dist * Math.tan((camera.fov * Math.PI) / 360)
    const w = h * camera.aspect
    const tt = clock.elapsedTime
    for (let i = 0; i < lumps.length; i++) {
      const l = lumps[i]
      const [u, v, s, seed] = CLOUDS[l.ci]
      // ไหวคนละจังหวะ — เฟสมาจาก seed ก้อนจึงไม่ขยับพร้อมกันเป็นแผง
      const du = Math.sin(tt * 0.13 + seed) * drift
      const dv = Math.cos(tt * 0.17 + seed * 0.7) * drift * 0.6
      CLOUD_OBJ.position
        .set(((u + du) * w) / 2, ((v + dv) * h) / 2, -dist)
        .applyQuaternion(camera.quaternion)
        .add(camera.position)
      CLOUD_OBJ.quaternion.copy(camera.quaternion)
      // ขนาดผูกกับความสูงของกรอบ ก้อนจึงกินพื้นที่จอเท่าเดิมทุกความละเอียด
      CLOUD_OBJ.scale.setScalar(s * scale * h * 0.11)
      CLOUD_OBJ.updateMatrix()
      LUMP_OBJ.position.set(l.p[0], l.p[1], l.p[2])
      LUMP_OBJ.scale.set(l.s[0], l.s[1], l.s[2])
      LUMP_OBJ.updateMatrix()
      OUT_MAT.multiplyMatrices(CLOUD_OBJ.matrix, LUMP_OBJ.matrix)
      im.setMatrixAt(i, OUT_MAT)
    }
    im.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh
      ref={inst}
      args={[PUFF, mat, lumps.length]}
      /* ก้อนเกาะกรอบภาพ ไม่ได้อยู่ในโลก — ให้คัลลิงตัดสินจากกล่องขอบเขตเดิมแล้วมันหายทั้งชุด */
      frustumCulled={false}
    />
  )
}
