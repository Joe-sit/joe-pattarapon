/**
 * แผงจูนของตัวละคร (joespresso/scene/Mascot) — ไฟล์นี้คือฉบับ dev: leva ตัวจริง ขยับ slider ได้
 *
 * build จริงสลับไปใช้ ./tune.prod.ts แทน (ดู resolve.alias ใน vite.config.ts) ซึ่งคืนแค่ค่า value ของแต่ละช่อง
 * ไม่มี leva ติดไปกับเว็บ (~225KB) — คนดูไม่เคยเห็นแผงนี้อยู่แล้ว
 * ทั้งสองไฟล์ต้องส่งออกชื่อเดียวกัน
 */
export { useControls, useCreateStore } from 'leva'
