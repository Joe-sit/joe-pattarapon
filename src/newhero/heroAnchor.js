/**
 * กรอบของคำ "Designer" บนจอ (px ของ viewport) — หน้าเขียน ฉากอ่าน
 *
 * หัวเรื่องเป็น HTML ส่วนสวิตช์เป็นเมชใน 3D คนละชั้นกัน จะวางสวิตช์ให้เกาะคำพอดี (Joe 2026-12-20 ม็อกอัป
 * "UX/UI / Designer" สวิตช์คร่อมท้ายคำ) ฉากต้องรู้ว่าคำไปตกที่พิกเซลไหน — หน้าวัดเองแล้วเขียนลงที่นี่ (ดู HeroRole)
 * ฉากอ่านทุกเฟรมใน AnchorPlace · on = มีคำให้เกาะ (ปิดเมื่อหน้าถอดหัวเรื่องออก)
 */
/**
 * el / cx / cy — หัวเรื่องขยับแบบของในฉาก (Joe 2026-12-20 "ให้ headline มันไปอยู่ในฉากด้วยเวลาขยับ cursor มันจะได้เหมือน object อื่น")
 * el = กล่องห่อหัวเรื่องทั้งก้อน (เต็มจอ) ฉากเขียน transform ลงไปทุกเฟรม (ดู HeadlineParallax ใน ./AnchorPlace)
 * cx, cy = กลางคำตอนกล้องพัก (px viewport) — จุดที่ถูกวางไว้ในโลก แล้วฉายด้วยกล้องจริงทุกเฟรม
 */
/**
 * vw, vh = ขนาดกล่องหัวเรื่อง (เต็มจอ) — สี่มุมที่ฉายเป็นระนาบในฉาก (HeadlineParallax)
 * parts = สามท่อนของหัวเรื่อง (UX/UI · Designer · ย่อหน้า) — ฉากเล่นท่าโผล่ตามนาฬิกาอินโทร (Joe "appear headline ไม่เลิศ")
 */
/** @type {{ on: boolean, x: number, y: number, w: number, h: number, cx: number, cy: number, vw: number, vh: number, el: HTMLElement | null, parts: { el: HTMLElement | null, i: number }[] }} */
export const heroAnchor = { on: false, x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, vw: 0, vh: 0, el: null, parts: [] }
