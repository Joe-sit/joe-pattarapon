/**
 * โลโก้ JOE แบบวาดลง canvas — รูปทรงเดียวกับ joespresso/Logo ทุกเส้น (ตัดมุม J · ช่องใน E · กลีบตัว O)
 *
 * ใช้ร่วมระหว่างแถบบนของ /2026-final (ผ้าใบโลโก้ใน Portfolio2026FinalPage) กับป้ายห้อยคอของตัวละคร
 * (newhero/Lanyard) — แยกออกมาจากไฟล์หน้า ไม่ให้ป้ายต้อง import หน้า (วน import)
 *
 * พิกัดหน่วย viewBox ของโลโก้: กว้าง 0..239 สูง 0..84 (ผ้าใบเผื่อขอบ 10 รอบตัว = 259 × 104)
 * ตัด J/E ด้วย destination-out — วาดลงผ้าใบเปล่าของมันเอง แล้วค่อยแปะ (drawImage) ลงงานอื่น ไม่งั้นรูทะลุพื้นงานนั้น
 */

/** กลีบตัว O (ตรงกับ joespresso/Logo) */
export const LOGO_PETALS = [
  { cx: 117.717, cy: 62.9484, rx: 15.1684, ry: 18.4624, rot: 59.365 },
  { cx: 126.342, cy: 20.4592, rx: 15.1684, ry: 18.4624, rot: 59.365 },
  { cx: 99.732, cy: 41.2846, rx: 14.1752, ry: 19.4078, rot: 28.5804 },
  { cx: 144.851, cy: 41.4516, rx: 14.1752, ry: 19.4078, rot: 28.5804 },
] as const

/** ขนาดผ้าใบที่เผื่อขอบแล้ว (หน่วย viewBox) และระยะขอบ */
export const LOGO_CANVAS = { w: 259, h: 104, pad: 10 } as const

/** วาดโลโก้เต็มตัวด้วย fillStyle ปัจจุบัน — g ต้องตั้ง transform ให้หน่วย viewBox แล้ว */
export function drawLogo(g: CanvasRenderingContext2D) {
  g.fill(new Path2D('M0 0H81V43.5C81 65.8675 62.8675 84 40.5 84V84C18.1325 84 0 65.8675 0 43.5V0Z'))
  g.globalCompositeOperation = 'destination-out'
  g.fill(new Path2D('M31 30H55V48A12 12 0 0 1 31 48Z'))
  g.fillRect(-10, -10, 42, 41)
  g.globalCompositeOperation = 'source-over'
  for (const p of LOGO_PETALS) {
    g.beginPath()
    g.ellipse(p.cx, p.cy, p.rx, p.ry, (p.rot * Math.PI) / 180, 0, Math.PI * 2)
    g.fill()
  }
  g.fill(new Path2D('M174 2H232V81H174V61H162V22H174Z'))
  g.globalCompositeOperation = 'destination-out'
  g.beginPath()
  g.roundRect(185, 22, 31, 10, 5)
  g.fill()
  g.fill(new Path2D('M190 51H239V61H190A5 5 0 0 1 190 51Z'))
  g.globalCompositeOperation = 'source-over'
  g.fillRect(231, 10, 8, 31.5)
}

/** ผ้าใบโลโก้สีเดียว กว้าง w px (สูงตามสัดส่วน 259:104) — ไว้ drawImage ลงงานอื่น */
export function logoCanvas(w: number, color: string) {
  const c = document.createElement('canvas')
  const s = w / LOGO_CANVAS.w
  c.width = Math.round(w)
  c.height = Math.round(LOGO_CANVAS.h * s)
  const g = c.getContext('2d')
  if (!g) return c
  g.setTransform(s, 0, 0, s, LOGO_CANVAS.pad * s, LOGO_CANVAS.pad * s)
  g.fillStyle = color
  drawLogo(g)
  return c
}
