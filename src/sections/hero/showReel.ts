import modRide from '@/assets/reel/MODRIDE.webp'
import ekyc from '@/assets/reel/eKyc.webp'
import caseKeeper from '@/assets/reel/case-keeper.webp'
import dipChip from '@/assets/reel/dip-chip.webp'
import hotelKiosk from '@/assets/reel/hotel-kiosk.webp'
import eBook from '@/assets/reel/Ebook2.webp'
import oasip from '@/assets/reel/oasip.webp'
import abc from '@/assets/reel/abcWishYourGrade.webp'
import customer from '@/assets/reel/customer-personality-analysis.webp'
import waterMap from '@/assets/reel/water-map.webp'
import portWeb from '@/assets/reel/first-portfolio-web.webp'
import ricardo from '@/assets/reel/ricardo-game.webp'

/**
 * show reel ในฟองคำพูดของหัวเรื่อง hero (Joe 2026-12-19 "ใน bubble นี้เปลี่ยนเป็นเล่น show reel")
 *
 * ภาพปกงานจริงทั้ง 12 ชิ้น ลำดับเดียวกับ WORKS (sections/hero/WorksGallery — ใหม่สุดก่อน)
 * เป็นฉบับย่อของไฟล์ใน assets/portfolios (ด้านยาว 640px webp รวม ~250KB) — ฟองกินที่จอแค่ราว 200px
 * ต้นฉบับรวม 6.9MB หนักเกินจะโหลดใต้ด่านโหลดเพื่อของชิ้นนี้ · ทำใหม่จากต้นฉบับเมื่อปกงานเปลี่ยน
 */
export const REEL_IMAGES: readonly string[] = [
  modRide,
  ekyc,
  caseKeeper,
  dipChip,
  hotelKiosk,
  eBook,
  oasip,
  abc,
  customer,
  waterMap,
  portWeb,
  ricardo,
]
