import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import type { CSSProperties } from 'react'
import './portfolio2026final.css'
import './portfolio2026.css'
import { PlayerCursor } from '@/components/PlayerCursor'
import { drawLogo, LOGO_PETALS } from '@/joespresso/logoDraw'
import { Final2026Gate } from './Final2026Gate'
import { WorksView } from './WorksView'
import { FaceShotMaker } from '@/sections/hero/FaceShot'
import { PHONE_FACE } from '@/newhero/WorkPhone'
import { HERO_HEADLINE } from './final2026Assets'
import { headlineReady } from '@/sections/hero/headlineReady'
import { SITE } from '@/config/site'
import { Link, useNavigate } from 'react-router'
import { useGateOpen, useIntroDone } from '@/stores/intro'
/** ฉาก 3D ของจอแรก — แยก chunk */
const NewHeroScene = lazy(() => import('@/newhero/NewHeroScene'))
import { heroView } from '@/newhero/heroView'
import { heroAnchor } from '@/newhero/heroAnchor'
import { fadeToArt, Headline3D, Headline3DField, useHeadlineArt } from '@/sections/hero/Headline3D'
import { GithubIcon, LinkedinIcon } from '@/joespresso/Icons'

import heroLife from '@/assets/v2final/hero-life.svg'
import heroBubble from '@/assets/v2final/hero-ideas-bubble.svg'

/**
 * /2026-final — single landing page (Joe 2026-12-19): เหลือจอแรก (hero) จอเดียว ไม่มีการเลื่อน
 * ผลงานจะกดดูจากหน้านี้ (Joe วางเอง) — section อื่นถอดออกจากหน้าแล้ว โค้ดยังอยู่ที่เดิม ใส่กลับได้:
 *   What I do: sections/hero/BubbleTraveler + WorkStory + sections/skystory/SkyStory + sections/whatidocard/WhatIDoCard
 *   Experiences: sections/portals/ExperiencePortals · ม่านเมฆ: components/CloudWipe · เคอร์เซอร์นำสายตา: cursorguide/CursorGuideLayer
 *   ราว anchor: components/AnchorNav · snap: components/SectionSnap · จอ Works/Health/Stacks: ดู git history ของไฟล์นี้ (ก่อน 2026-12-19)
 * ด่านโหลดรอเฉพาะของจอแรก (final2026Assets.ts)
 */

/** เมนูกลางของแถบบน — ซ้ายสอง ขวาสอง โลโก้คั่นกลาง (แบบ zoox.com) */
/** ลิงก์กลางแถบ (About/Work/Health/Contact) — ปิดไว้: Joe ให้กลางแถบว่าง */
const NAV_LINKS = false
const NAV_L = [
  { label: 'About', href: '#what-i-do' },
  { label: 'Work', href: '#works' },
]
const NAV_R = [
  { label: 'Health', href: '#health' },
  { label: 'Contact', href: `mailto:${SITE.email}` },
]

/**
 * แถบบนของหน้า — มีตัวเดียวทั้งหน้า ไม่ใช่ตัวหนึ่งต่อจอ (ทุกเฟรมใน Figma วาดแถบไว้ในตัวเอง ถอดตรง ๆ จะได้หกอันซ้อน)
 *
 * ถอดท่าจาก zoox.com (สามสถานะ — ดู .v3-nav ใน portfolio2026final.css):
 *   top   บนสุดของหน้า: แถบโปร่งเต็มกว้าง ตัวหนังสือขาวบนฟ้า
 *   down  เลื่อนลง: แถบไม่หาย แต่ clip-path หุบจากสองข้างเข้ากลาง เหลือก้อนขาวมนเล็ก ๆ ถือโลโก้ไว้กลางจอ
 *   up    เลื่อนขึ้น: ก้อนกลางคลี่ออกเป็นแคปซูลขาว (เว้นขอบนิด ปุ่มสองข้างโดนตัดขอบ) · ชี้เมาส์ = คลี่เต็มกว้าง
 *   ปุ่มเมนู = การ์ดขาวเลื่อนออกจากซ้าย ชื่อจอตัวใหญ่ + ปุ่มลูกศรกลม
 */
/**
 * ใส่คลาส v3-entered ที่รากของหน้าเมื่อเริ่มมอร์ฟ — เขียน classList ตรง ไม่ผ่าน state ของหน้า
 * เดิมหน้าฟัง useIntroDone เอง: ทั้งหน้า render ใหม่ (ฉาก 3D ทุกชิ้น) ตรงเฟรมที่จุดโหลดเริ่มคลี่ วัดได้ ~80ms
 */
function EnteredClass({ target }: { target: React.RefObject<HTMLDivElement | null> }) {
  const entered = useIntroDone()
  useEffect(() => {
    target.current?.classList.toggle('v3-entered', entered)
  }, [entered, target])
  return null
}

/**
 * เคอร์เซอร์แบบ multiplayer เริ่มหลังด่านโหลดถอดม่านเข้า hero (Joe 2026-12-05) — ระหว่างโหลดใช้เคอร์เซอร์ระบบ
 * ฟังสโตร์เองที่นี่ (เหตุผลเดียวกับ TopBar: หน้าทั้งหน้าไม่ต้อง render ใหม่ตอนม่านถอด)
 */
/**
 * คลิกตัวละครใน hero = ไปหน้า /about (NewHeroScene ส่ง event 'hero-about' พร้อม open) — ป้าย About me วาดที่เคอร์เซอร์แล้ว
 * ม่านเมฆเริ่มถมแล้ว (เลื่อนเกิน 0.42 จอ) = พ้นตัวละคร คลิกทะลุม่านไม่พาไปหน้า About
 */
function HeroAboutNav() {
  const navigate = useNavigate()
  useEffect(() => {
    const onAbout = (e: Event) => {
      const d = (e as CustomEvent<{ on: boolean; open?: boolean }>).detail
      if (d.open && window.scrollY / Math.max(1, window.innerHeight) <= 0.42) navigate('/about')
    }
    window.addEventListener('hero-about', onAbout)
    return () => window.removeEventListener('hero-about', onAbout)
  }, [navigate])
  return null
}

/* mount ไว้ใต้ม่านโหลด (เตรียมจุด morph ตอนนั้น) แล้วค่อยเปิดใช้ตอนม่านถอด — ไม่สร้างของหนักกลางท่าไถลของตัวละคร */
function PlayerCursorAfterGate() {
  const open = useGateOpen()
  return <PlayerCursor live={open} />
}

function TopBar() {
  /* ฟังสโตร์เองที่นี่ ไม่รับจากหน้า — ม่านถอดแล้วหน้าทั้งหน้า (ฉาก 3D ทั้งต้น) จะไม่ render ใหม่กลางอินโทร */
  const entered = useGateOpen()
  /*
   * เทียบกับตำแหน่งครั้งก่อนไม่ใช่กับ "ทิศของ event" — สโครลนุ่มของ lenis ยิงหลายครั้งต่อเฟรมและกลับทิศเล็ก ๆ
   * ตอนหน่วง ถ้าดูแค่ทิศแถบจะกะพริบ จึงเก็บเฉพาะการขยับที่เกินระยะหนึ่ง
   */
  const [mode, setMode] = useState<'top' | 'down' | 'up'>('top')
  const lastY = useRef(0)
  const progress = useRef<((p: number) => void) | null>(null)
  /**
   * ลำดับการโผล่: pre (ซ่อน) → logo (โลโก้ประกอบตัว) → in (ที่เหลือกระเพื่อมจากกลางออกขอบ) → done
   * ถอดแอนิเมชันออกเมื่อจบ (done) — ไม่งั้น fill-mode ค้างค่า opacity ทับการจางของสถานะ down
   */
  const [phase, setPhase] = useState<'pre' | 'logo' | 'in' | 'done'>('pre')
  useEffect(() => {
    if (entered && phase === 'pre') setPhase('logo')
  }, [entered, phase])
  useEffect(() => {
    if (phase !== 'in') return
    const t = window.setTimeout(() => setPhase('done'), 900)
    return () => window.clearTimeout(t)
  }, [phase])

  useEffect(() => {
    lastY.current = window.scrollY
    /*
     * ความสูงที่เลื่อนได้ — วัดตอนผังเปลี่ยน (ResizeObserver) ไม่ใช่ทุก scroll: อ่าน scrollHeight ในตัวจัดการ scroll
     * บังคับเบราว์เซอร์คิดผังใหม่ทุกครั้งที่สคริปต์อื่นเพิ่งเขียน style (ฟองแชตเขียนทุกเฟรม) = layout ซ้ำต่อเฟรม
     */
    let max = 1
    const measure = () => {
      max = document.documentElement.scrollHeight - window.innerHeight
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(document.body)
    window.addEventListener('resize', measure)
    const onScroll = () => {
      const y = window.scrollY
      /* ความคืบหน้าทั้งหน้า → โลโก้ (เขียนตรงลง DOM ไม่ re-render ทุกเฟรมสโครล) */
      progress.current?.(max > 0 ? Math.min(1, y / max) : 0)
      if (y < 40) {
        lastY.current = y
        setMode('top')
        return
      }
      const dy = y - lastY.current
      if (Math.abs(dy) < 6) return
      lastY.current = y
      setMode(dy > 0 ? 'down' : 'up')
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  return (
    <>
      <header className="v3-nav" data-mode={mode} data-phase={phase}>
        <div className="v3-nav-main">
          <span className="v3-nav-shadow" aria-hidden />
          {/* โลโก้ชิดซ้ายสุด (Joe 2026-12-17) — กลางแถบว่าง ลิงก์สี่ตัวปิดไว้ (NAV_LINKS) */}
          <a href="#hero" aria-label="Joe — back to top" className="v3-nav-logo v3-nav-start">
            <NavMark bind={progress} play={phase !== 'pre'} onBuilt={() => setPhase((p) => (p === 'logo' ? 'in' : p))} />
          </a>
          {NAV_LINKS && (
          <ul className="v3-nav-routes">
            <li>
              {NAV_L.map((n, i) => (
                <a key={n.label} href={n.href} className="v3-nav-link v3-nav-enter" style={{ '--d': NAV_L.length - i } as CSSProperties}>
                  <NavFlip label={n.label} />
                </a>
              ))}
            </li>
            <li>
              {NAV_R.map((n, i) => (
                <a key={n.label} href={n.href} className="v3-nav-link v3-nav-enter" style={{ '--d': i + 1 } as CSSProperties}>
                  <NavFlip label={n.label} />
                </a>
              ))}
            </li>
          </ul>
          )}
          {/*
           * Work / About ข้างปุ่มเมนู (Joe 2026-12-19) — ป้ายพลิกม้วนชุดเดียวกับลิงก์กลางแถบ (NavFlip)
           * Work ยังไม่มีหน้า: Joe ให้ใส่ปุ่มไว้ก่อน ยังไม่ลิงก์ (ไม่มี href = ไม่พาไปไหน) · About = หน้า /about
           */}
          <div className="v3-nav-pages">
            <a className="v3-nav-link v3-nav-side v3-nav-enter" aria-disabled="true" style={{ '--d': 1 } as CSSProperties}>
              <NavFlip label="Work" />
            </a>
            <Link to="/about" className="v3-nav-link v3-nav-side v3-nav-enter" style={{ '--d': 2 } as CSSProperties}>
              <NavFlip label="About" />
            </Link>
          </div>
          {/* ปุ่มเมนู (☰) กับเมนูข้างที่มันเปิด (Resume / Email) ถอดออก — Joe 2026-12-19 "เอา hamburger ออก" ดู git history ถ้าจะเอากลับ */}
          {/*
           * ปุ่ม Resume (ref aardvarkbookclub.com .button-alt): สองแผ่น ข้อความ + ลูกศร — ชี้แล้วเอียงสวนกันแล้วดีดกลับ
           * พื้นพองนิด ตัวอักษรยุบเป็นคลื่นซ้ายไปขวา · ดู .v3-cta-* ใน portfolio2026final.css
           */}
          <a href={SITE.resumeUrl} target="_blank" rel="noreferrer" aria-label="Resume" className="v3-nav-cta v3-nav-side v3-nav-enter" style={{ '--d': 3 } as CSSProperties}>
            <span className="v3-cta-pill v3-cta-pill-text">
              <span className="v3-cta-bg" />
              <span className="v3-cta-label" aria-hidden>
                {[...'Resume'].map((ch, i) => (
                  <span key={i} className="v3-cta-ch" style={{ '--i': i } as CSSProperties}>
                    {ch}
                  </span>
                ))}
              </span>
            </span>
            <span className="v3-cta-pill v3-cta-pill-icon" aria-hidden>
              <span className="v3-cta-bg" />
              {/* ลูกศรเต็ม (→) แบบตั๋วต้นแบบ */}
              <svg viewBox="0 0 14 12" className="size-[14px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M1 6h11M7.5 1.5 12 6l-4.5 4.5" />
              </svg>
            </span>
          </a>
        </div>
      </header>

    </>
  )
}

/**
 * ป้ายลิงก์ nav แบบพลิกม้วน (ref eduardbodak.com — .nav-button): สองชั้นซ้อนในมุมมอง 3D
 *   ปกติ: ป้ายเดิม · ชี้: ป้ายเดิมพลิกหงายถอยขึ้นไป ชั้นใหม่ (แผ่นพื้นมน + ป้าย) ม้วนขึ้นมาจากด้านล่าง
 *   บนชั้นใหม่มีป้ายสีเน้นทับ แล้วเช็ดหายจากบนลงล่าง (หน่วงนิด) เผยสีปกติ — ดู .v3-nf-* ใน portfolio2026final.css
 * ชั้นที่ม้วนขึ้นมาเป็นของตกแต่ง (aria-hidden) — โปรแกรมอ่านจอได้ยินป้ายครั้งเดียว
 */
function NavFlip({ label }: { label: string }) {
  return (
    <span className="v3-nf">
      <span className="v3-nf-default">
        <span className="v3-nf-text">{label}</span>
      </span>
      <span className="v3-nf-hover" aria-hidden>
        <span className="v3-nf-bg" />
        <span className="v3-nf-text">{label}</span>
        <span className="v3-nf-text v3-nf-accent">{label}</span>
      </span>
    </span>
  )
}

/**
 * โลโก้ JOE ที่เป็นแถบความคืบหน้าของหน้าไปในตัว (เห็นชัดตอนแถบหุบเป็นก้อน — สถานะ down)
 *   ตัวอักษรทั้งคำเป็นแก้วส้มจาง แล้วส้มเต็มไหลเติมจากซ้ายไปขวาตามระยะที่เลื่อน (J → ดอก → E)
 *   ถึงท้ายหน้า ดอกเด้งบานหนึ่งทีเป็นสัญญาณว่าอ่านจบ
 * สถานะ top/up โลโก้เป็นสีเต็มตามปกติ (ชั้นจางกลายเป็นทึบ) — ดู .v3-logo-* ใน portfolio2026final.css
 * รูปทรงเดียวกับ joespresso/Logo ทุกเส้น (mask ตัดมุม J กับช่องใน E) แต่ id ของ mask แยกของตัวเอง
 */
/** ปลายทางของกลีบตัว O (ตรงกับ joespresso/Logo) — ท่าโผล่: ทุกกลีบเริ่มซ้อนกันกลางตัว O แล้วแยกออก หมุนเข้ามุม */
const PETALS = LOGO_PETALS
/** ทั้งคำไถลจากซ้ายระหว่างประกอบร่าง (หน่วย viewBox) — ค่าเดียวกับสปแลช */
const SLIDE_FROM = -80

function LogoShapes({ flower }: { flower?: React.Ref<SVGGElement> }) {
  return (
    <g className="v3p-slide">
      {/* J: ตัวถังหล่นลงมา · mask อยู่ที่กลุ่มแม่ ไม่ขยับตามตัวถัง */}
      {/* v3p-j / v3p-flower: ตัวจับท่าทักทายตอน hover (ทั้งกลุ่ม — mask ขยับตามกลุ่ม ตะขอกับมุมไม่หลุดจากตัว) */}
      <g className="v3p-j" mask="url(#v3p-j)">
        <path className="v3p-j-body" d="M0 0H81V43.5C81 65.8675 62.8675 84 40.5 84V84C18.1325 84 0 65.8675 0 43.5V0Z" />
      </g>
      <g ref={flower} className="v3p-flower">
        <g className="v3-logo-bloom">
          {PETALS.map((p, i) => (
            /* ไม่ใส่ transform ในมาร์กอัป — gsap อ่าน rotate(…) เดิมเป็นออฟเซ็ตค้าง กลีบจะเคลื่อนไปผิดที่ มุมกลีบเซ็ตใน effect */
            <ellipse key={i} className="v3p-petal" cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} />
          ))}
          <circle className="v3p-bullet" cx="122" cy="42" r="0" />
        </g>
      </g>
      {/* E: เผยจากซ้ายไปขวาด้วย clip แล้วช่องกลาง/ปากตัว E ค่อยงอก (ใน mask) */}
      <g clipPath="url(#v3p-e-reveal)">
        <path d="M174 2H232V81H174V61H162V22H174Z" mask="url(#v3p-e)" />
        <rect className="v3p-e-front" x="231" y="10" width="8" height="31.5" />
      </g>
    </g>
  )
}

/**
 * โลโก้ JOE ที่เป็นแถบความคืบหน้าของหน้าไปในตัว (เห็นชัดตอนแถบหุบเป็นก้อน — สถานะ down)
 *   ตัวอักษรทั้งคำเป็นสีจาง แล้วสีเต็มไหลเติมจากซ้ายไปขวาตามระยะที่เลื่อน (J → ดอก → E)
 *   ดอกสี่กลีบ (ตัว O) อยู่นิ่ง (ไม่หมุนตามการเลื่อนแล้ว) · ถึงท้ายหน้า ดอกเด้งบานหนึ่งที
 * สถานะ top/up โลโก้เป็นสีเต็มตามปกติ — ดู .v3-logo-* ใน portfolio2026final.css
 *
 * ท่าโผล่ (play) = ท่าประกอบตัวอักษรของสปแลช (components/JoeLettersSplash) ย่อมาไว้ในแถบ:
 *   E เผยซ้ายไปขวา งอกช่องกลางกับปาก → จุดกลมวิ่งจากขอบ E มากลางตัว O แตกเป็นสี่กลีบหมุนเข้าที่
 *   → J หล่นจากบน แล้วเปิดมุมซ้ายบนกับตะขอ · ทั้งคำถอยหน่วงแล้วไถลเข้าที่
 * ต่างจากสปแลช: ช่องว่างในตัวอักษรเป็น mask (โปร่งจริง) ไม่ใช่ทาสีกระดาษทับ — แถบนี้อยู่บนฟ้า/บนพื้นขาวสลับกัน
 */
function ProgressLogo({ bind, play, onBuilt }: { bind: React.RefObject<((p: number) => void) | null>; play: boolean; onBuilt: () => void }) {
  const fill = useRef<SVGRectElement>(null)
  const root = useRef<SVGSVGElement>(null)
  const built = useRef(onBuilt)
  built.current = onBuilt
  /*
   * ท่าทักทายตอนเมาส์ชี้ (Joe 2026-12-17 — เดิมเล่นท่าโผล่ซ้ำ โลโก้หายวับก่อน ดูไม่ต่อ):
   * เริ่มและจบที่โลโก้เต็มคำ แต่ละตัวทำท่าประจำตัวจากท่าโผล่ ไล่ซ้ายไปขวา
   * J เด้งขึ้นแล้วยุบลงที่เดิม → ดอก (O) บิดครึ่งรอบพร้อมพองนิด → ปาก E หุบ-อ้าสองที ("hi")
   * ไม่เล่นระหว่างท่าโผล่ยังไม่จบ หรือท่าทักทายเดิมยังเล่นอยู่
   */
  const appear = useRef<gsap.core.Timeline | null>(null)
  const hi = useRef<gsap.core.Timeline | null>(null)
  const greet = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const tl = hi.current
    if (!tl || tl.isActive() || appear.current?.isActive()) return
    tl.restart()
  }

  useEffect(() => {
    bind.current = (p) => {
      /* เติมจากขอบซ้ายของ J (x −10) ถึงปลาย E (x 249) */
      fill.current?.setAttribute('width', String(259 * p))
      /* ดอก (ตัว O) ไม่หมุนตามการเลื่อนแล้ว — Joe 2026-12-07 "เอาที่ o หมุน ๆ ตอน scroll ออกไป" (เดิม rotate(p·360) รอบ FLOWER_C) */
      root.current?.classList.toggle('is-done', p > 0.995)
    }
    return () => {
      bind.current = null
    }
  }, [bind])

  /* ท่าตั้งต้นต้องเซ็ตก่อนเบราว์เซอร์วาด (layout effect) ไม่งั้นโลโก้เต็มคำวาบหนึ่งเฟรมก่อนเริ่มประกอบ */
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const ctx = gsap.context(() => {
      const petals = gsap.utils.toArray<SVGEllipseElement>('.v3p-petal')
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        petals.forEach((e, i) => {
          const p = PETALS[i % 4]
          gsap.set(e, { rotation: p.rot, svgOrigin: `${p.cx} ${p.cy}` })
        })
        if (play) built.current()
        return
      }
      gsap.set('.v3p-e-reveal', { attr: { x: 174, width: 4 } })
      gsap.set('.v3p-e-counter', { scaleX: 0, svgOrigin: '185 27' })
      gsap.set('.v3p-e-opening', { x: 60 })
      gsap.set('.v3p-e-front', { scaleX: 0, svgOrigin: '232 25.75' })
      gsap.set('.v3p-bullet', { opacity: 0, attr: { cx: 173, r: 1 } })
      petals.forEach((e) => gsap.set(e, { attr: { cx: 122, cy: 42 }, rotation: 0, opacity: 0 }))
      gsap.set('.v3p-j-body', { y: -100 })
      gsap.set('.v3p-j-hook', { scale: 0, svgOrigin: '32 31' })
      gsap.set('.v3p-j-corner', { scale: 0, svgOrigin: '0 0' })
      gsap.set('.v3p-slide', { x: SLIDE_FROM, opacity: 0 })
      if (!play) return

      /* จังหวะเดียวกับสปแลช เร่ง ×2.6 (Joe 2026-12-12 "appear จบช้าไป เอาเร็วกระชับ") · เมนูรอบ ๆ เริ่มโผล่ตั้งแต่โลโก้ประกอบได้ครึ่งทาง ไม่รอจบ */
      const tl = gsap.timeline({ delay: 0.1 })
      tl.call(() => built.current(), [], 1.5)
      tl.timeScale(2.6)
      tl.to('.v3p-slide', { opacity: 1, duration: 0.3, ease: 'power1.out' }, 0)
      tl.to('.v3p-slide', { x: SLIDE_FROM + 20, duration: 1.18, ease: 'power1.in' }, 0)
      tl.to('.v3p-slide', { x: 0, duration: 2.06, ease: 'power1.out' }, 1.17)
      // E
      tl.to('.v3p-e-reveal', { attr: { width: 77 }, duration: 1.32, ease: 'power2.out' }, 0)
      tl.to('.v3p-e-counter', { scaleX: 1, duration: 0.66, ease: 'power2.inOut' }, 0.4)
      tl.to('.v3p-e-front', { scaleX: 1, duration: 0.4, ease: 'power2.inOut' }, 0.66)
      tl.to('.v3p-e-opening', { x: 0, duration: 0.8, ease: 'power2.inOut' }, 0.46)
      tl.to('.v3p-e-reveal', { attr: { x: 162 }, duration: 0.39, ease: 'power2.inOut' }, 0.93)
      // O — จุดกลมวิ่งเข้ามาแล้วแตกเป็นกลีบ
      tl.set('.v3p-bullet', { opacity: 1 }, 1.12)
      tl.to('.v3p-bullet', { attr: { cx: 122, r: 20 }, duration: 0.51, ease: 'power2.out' }, 1.12)
      tl.to(petals, { opacity: 1, duration: 0.15, ease: 'power2.inOut' }, 1.42)
      tl.to('.v3p-bullet', { opacity: 0, duration: 0.2, ease: 'power2.inOut' }, 1.57)
      petals.forEach((e, i) => {
        const p = PETALS[i % 4]
        tl.to(e, { attr: { cx: p.cx, cy: p.cy }, duration: 0.72, ease: 'power2.inOut' }, 1.32)
        tl.to(e, { rotation: p.rot, svgOrigin: `${p.cx} ${p.cy}`, duration: 1.4, ease: 'power2.inOut' }, 1.42)
      })
      // J
      tl.to('.v3p-j-body', { y: 0, duration: 1.74, ease: 'power2.inOut' }, 0.87)
      tl.to('.v3p-j-corner', { scale: 1, duration: 1.45, ease: 'power2.inOut' }, 1.43)
      tl.to('.v3p-j-hook', { scale: 1, duration: 1.4, ease: 'power2.inOut' }, 1.6)
      appear.current = tl

      /* ท่าทักทาย (hover) — จุดหมุน: J ที่ฐานตัว · ดอกที่กลางตัว O */
      gsap.set('.v3p-j', { svgOrigin: '40.5 84' })
      gsap.set('.v3p-flower', { svgOrigin: '122 42' })
      const h = gsap.timeline({ paused: true })
      // J: เด้งขึ้น หล่นลง ยุบนิดแล้วดีดคืน
      h.to('.v3p-j', { y: -10, duration: 0.18, ease: 'power2.out' }, 0) // viewBox บนสุด −10 · svg ตัดล้น
      h.to('.v3p-j', { y: 0, duration: 0.16, ease: 'power2.in' }, 0.18)
      h.to('.v3p-j', { scaleX: 1.08, scaleY: 0.86, duration: 0.08, ease: 'power1.out' }, 0.34)
      h.to('.v3p-j', { scaleX: 1, scaleY: 1, duration: 0.35, ease: 'back.out(3)' }, 0.42)
      // O: บิดครึ่งรอบ พองแล้วคืน · กลีบเกือบสมมาตรครึ่งรอบ ตั้งกลับ 0 ตอนจบ (ต่างไม่ถึงครึ่งพิกเซล)
      h.to('.v3p-flower', { rotation: 180, duration: 0.62, ease: 'back.out(1.7)' }, 0.14)
      h.to('.v3p-flower', { scale: 1.18, duration: 0.15, ease: 'power2.out' }, 0.14)
      h.to('.v3p-flower', { scale: 1, duration: 0.35, ease: 'power2.inOut' }, 0.29)
      h.set('.v3p-flower', { rotation: 0 }, 0.8)
      // E: ปากหุบ-อ้าสองที (yoyo จำนวนคู่ — จบที่ปากอ้าเหมือนเดิม)
      h.to('.v3p-e-opening', { x: 46, duration: 0.1, ease: 'power2.in', yoyo: true, repeat: 3 }, 0.3)
      hi.current = h
    }, el)
    return () => {
      appear.current = null
      hi.current = null
      ctx.revert()
    }
  }, [play])

  return (
    <svg ref={root} width={84} height={34} viewBox="-10 -10 259 104" className="v3-logo block" role="img" aria-label="Joe" onPointerEnter={greet}>
      <defs>
        <mask id="v3p-j" maskUnits="userSpaceOnUse" x="-10" y="-10" width="259" height="104">
          <rect x="-10" y="-10" width="259" height="104" fill="white" />
          <path className="v3p-j-hook" d="M31 30H55V48A12 12 0 0 1 31 48Z" fill="black" />
          {/* ตัดมุมเลยขอบตัว J ออกไปถึงขอบ viewBox — ที่ −1 ขอบ mask กับขอบตัวตกพิกเซลเดียวกันบนจอ DPR 1 เหลือเส้นจางรอบมุม (Joe 2026-12-07) */}
          <rect className="v3p-j-corner" x="-10" y="-10" width="42" height="41" fill="black" />
        </mask>
        <mask id="v3p-e" maskUnits="userSpaceOnUse" x="-10" y="-10" width="259" height="104">
          <rect x="-10" y="-10" width="259" height="104" fill="white" />
          <rect className="v3p-e-counter" x="185" y="22" width="31" height="10" rx="5" fill="black" />
          <path className="v3p-e-opening" d="M190 51H239V61H190A5 5 0 0 1 190 51Z" fill="black" />
        </mask>
        <clipPath id="v3p-e-reveal">
          <rect className="v3p-e-reveal" x="162" y="0" width="89" height="84" />
        </clipPath>
        <clipPath id="v3p-fill">
          <rect ref={fill} x="-10" y="-10" width="0" height="104" />
        </clipPath>
      </defs>
      <g className="v3-logo-ghost">
        <LogoShapes />
      </g>
      <g className="v3-logo-solid" clipPath="url(#v3p-fill)">
        <LogoShapes />
      </g>
    </svg>
  )
}

/**
 * โลโก้ในแถบ: โลโก้ JOE (ท่าประกอบเดิม) ตลอด — หัวตัวละครในวงความคืบหน้าตอนเลื่อนถอดออกแล้ว
 * (ตอนเลื่อนลงทั้งแถบหายไป ไม่เหลือก้อนลอยกลางจอ — ดู .v3-nav[data-mode='down'] ใน portfolio2026final.css)
 */
function NavMark({ bind, play, onBuilt }: { bind: React.RefObject<((p: number) => void) | null>; play: boolean; onBuilt: () => void }) {
  const logo = useRef<((p: number) => void) | null>(null)
  useEffect(() => {
    bind.current = (p) => {
      logo.current?.(p)
    }
    return () => {
      bind.current = null
    }
  }, [bind])
  /*
   * กดโลโก้ (Joe 2026-12-17) — สุ่มทุกครั้งว่าได้ท่าไหน (COIN_SPIN_CHANCE):
   *   หมุนเหรียญ: หมุน 3 มิติรอบแกนตั้ง 1–3 รอบ ทิศสุ่ม ค่อย ๆ ช้าลงจนหยุดหน้าตรง
   *     ความหนาเหรียญ = สำเนาโลโก้ซ้อนถอยหลังทีละนิด (โผล่เฉพาะตอนหมุน) — ตอนตะแคงเห็นเป็นสันเหรียญ ไม่หายแบน
   *   แตกเป็น ASCII เฉพาะจุดที่กด: ช่องของโลโก้รอบจุดกด (รัศมี MELT.R) กลายเป็นตัวอักษรกระเด็นออกจากจุดกด
   *     ส่วนอื่นของโลโก้ยังทึบอยู่ · ครู่หนึ่งแรงแม่เหล็กเริ่มดูด แรงขึ้นเรื่อย ๆ ตัวอักษรเร่งกลับเข้าช่องเดิม
   *     ถึงช่องไหนช่องนั้นทึบกลับ · กดซ้ำระหว่างนั้น = แตกเพิ่มตรงจุดใหม่
   *     ทำบนผ้าใบ: วาดโลโก้ทึบ เจาะช่องที่ตัวอักษรยังไม่กลับ แล้ววาดตัวอักษรที่ลอยอยู่ (SVG จริงซ่อนไว้จนทุกตัวกลับครบ)
   * กดระหว่างเหรียญยังหมุนไม่จบ = ไม่ทำอะไร
   */
  const coin = useRef<HTMLSpanElement>(null)
  const meltCv = useRef<HTMLCanvasElement>(null)
  const raf = useRef(0)
  const bits = useRef(new Map<number, Bit>())
  const spin = (el: HTMLSpanElement) => {
    const dir = Math.random() < 0.5 ? -1 : 1
    const turns = 1 + Math.floor(Math.random() * 3)
    el.classList.add('is-spinning')
    gsap.to(el, {
      rotationY: dir * 360 * turns,
      duration: 1 + 0.5 * turns,
      ease: 'power3.out',
      overwrite: true,
      onComplete: () => {
        gsap.set(el, { rotationY: 0 })
        el.classList.remove('is-spinning')
      },
    })
  }
  const burst = (el: HTMLSpanElement, e: React.MouseEvent) => {
    const cv = meltCv.current
    const svg = el.querySelector<SVGSVGElement>('svg.v3-logo')
    const g = cv?.getContext('2d')
    if (!cv || !svg || !g) return
    const { W, H, PAD, CELL, R } = MELT
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const map = bits.current
    const running = map.size > 0
    const color = getComputedStyle(svg).fill || '#fff'
    const solid = running ? null : logoSolid(W, H, dpr, color)
    const mask = logoMask(W, H)
    /* จุดกดในพิกัดโลโก้ (px) · กดด้วยคีย์บอร์ด (ไม่มีพิกัด) = กลางโลโก้ */
    const r = svg.getBoundingClientRect()
    const cx = e.detail === 0 ? W / 2 : ((e.clientX - r.left) * W) / r.width
    const cy = e.detail === 0 ? H / 2 : ((e.clientY - r.top) * H) / r.height
    const now = performance.now() / 1000
    const cols = Math.ceil(W / CELL)
    for (let row = 0; row * CELL < H; row++)
      for (let col = 0; col < cols; col++) {
        const hx = (col + 0.5) * CELL
        const hy = (row + 0.5) * CELL
        if (hx >= W || hy >= H || !mask[Math.floor(hy) * W + Math.floor(hx)]) continue
        const d = Math.hypot(hx - cx, hy - cy)
        if (d > R) continue
        const cell = row * cols + col
        let b = map.get(cell)
        if (!b) {
          b = { col, row, hx, hy, x: hx, y: hy, vx: 0, vy: 0, t0: now, c: pickGlyph(), home: false }
          map.set(cell, b)
        }
        /* กระเด็นออกจากจุดกด ใกล้จุดกดแรงกว่า · มุมเพี้ยนนิดให้ไม่เป็นวงเป๊ะ */
        const a = (d < 0.5 ? Math.random() * Math.PI * 2 : Math.atan2(hy - cy, hx - cx)) + (Math.random() - 0.5) * 0.9
        const sp = (0.45 + (1 - d / R)) * 150 + Math.random() * 60
        b.vx += Math.cos(a) * sp
        b.vy += Math.sin(a) * sp
        b.t0 = now
        b.home = false
      }
    if (running || map.size === 0) return
    cv.width = (W + PAD * 2) * dpr
    cv.height = (H + PAD * 2) * dpr
    cv.style.width = `${W + PAD * 2}px`
    cv.style.height = `${H + PAD * 2}px`
    cv.style.left = `${-PAD}px`
    cv.style.top = `${-PAD}px`
    svg.style.visibility = 'hidden'
    cv.style.visibility = 'visible'
    let last = now
    let lastScramble = 0
    const step = (ms: number) => {
      const t = ms / 1000
      const dt = Math.min(1 / 30, Math.max(0, t - last))
      last = t
      const scramble = t - lastScramble > 0.06
      if (scramble) lastScramble = t
      let flying = 0
      for (const b of map.values()) {
        if (b.home) continue
        const age = t - b.t0
        if (age < MELT.MAG_AT) {
          /* ลอยออกแล้วหน่วงลง */
          const k = Math.exp(-5 * dt)
          b.vx *= k
          b.vy *= k
        } else {
          /* แม่เหล็ก: แรงดูดเข้าช่องเดิม โตขึ้นตามเวลา (ดูดช้าก่อนแล้วกระชาก) · หน่วงกันแกว่ง */
          const m = age - MELT.MAG_AT
          const k = Math.min(3000, 40 + 1400 * m * m)
          b.vx += (b.hx - b.x) * k * dt
          b.vy += (b.hy - b.y) * k * dt
          const damp = Math.exp(-7 * dt)
          b.vx *= damp
          b.vy *= damp
        }
        b.x += b.vx * dt
        b.y += b.vy * dt
        const near = Math.hypot(b.hx - b.x, b.hy - b.y) < 0.6 && Math.hypot(b.vx, b.vy) < 40
        if ((age > MELT.MAG_AT && near) || age > 2) {
          b.home = true
          b.x = b.hx
          b.y = b.hy
          b.vx = 0
          b.vy = 0
          continue
        }
        if (scramble && Math.random() < 0.4) b.c = pickGlyph()
        flying++
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, W + PAD * 2, H + PAD * 2)
      if (solid) g.drawImage(solid, PAD, PAD, W, H)
      for (const b of map.values()) if (!b.home) g.clearRect(PAD + b.col * CELL, PAD + b.row * CELL, CELL, CELL)
      g.font = `700 ${CELL * 1.5}px ui-monospace, Menlo, Consolas, monospace`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillStyle = color
      for (const b of map.values()) if (!b.home) g.fillText(b.c, PAD + b.x, PAD + b.y)
      if (flying > 0) {
        raf.current = requestAnimationFrame(step)
        return
      }
      map.clear()
      svg.style.visibility = ''
      cv.style.visibility = 'hidden'
    }
    raf.current = requestAnimationFrame(step)
  }
  const press = (e: React.MouseEvent) => {
    const el = coin.current
    if (!el || el.classList.contains('is-spinning') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (bits.current.size > 0 || Math.random() >= COIN_SPIN_CHANCE) burst(el, e)
    else spin(el)
  }
  useEffect(() => {
    const el = coin.current
    const map = bits.current
    return () => {
      cancelAnimationFrame(raf.current)
      map.clear()
      if (el) gsap.killTweensOf(el)
    }
  }, [])
  return (
    <span className="v3-nav-mark">
      <span ref={coin} className="v3-nav-mark-logo v3-coin" onClick={press}>
        <canvas ref={meltCv} className="v3-coin-melt" aria-hidden />
        {Array.from({ length: COIN_LAYERS }, (_, i) => (
          <svg key={i} width={84} height={34} viewBox="-10 -10 259 104" className={i === COIN_LAYERS - 1 ? 'v3-coin-edge v3-coin-back' : 'v3-coin-edge'} style={{ '--z': i + 1 } as CSSProperties} aria-hidden>
            <LogoShapes />
          </svg>
        ))}
        <ProgressLogo bind={logo} play={play} onBuilt={onBuilt} />
      </span>
    </span>
  )
}
/** ชั้นสันเหรียญ (สำเนาโลโก้ซ้อนถอยหลัง — ดู .v3-coin-edge) */
const COIN_LAYERS = 6
/** โอกาสที่กดแล้วเหรียญหมุน (ที่เหลือ = แตกเป็น ASCII ตรงจุดกด) */
const COIN_SPIN_CHANCE = 0.5
/** แตก ASCII: ขนาดโลโก้ (px) · ขอบผ้าใบเผื่อตัวอักษรกระเด็น · ช่องตัวอักษร · รัศมีที่แตกรอบจุดกด · เวลาก่อนแม่เหล็กเริ่มดูด (วินาที) */
/* โลโก้ 84×34 (Joe 2026-12-20 "ขยาย logo joe เล็กน้อย" — เดิม 74×30) · ชั้นละลายต้องขนาดเดียวกับโลโก้ */
const MELT = { W: 84, H: 34, PAD: 22, CELL: 4, R: 13, MAG_AT: 0.3 }
const MELT_GLYPHS = '01#*+=<>/{}$%&@'
const pickGlyph = () => MELT_GLYPHS[Math.floor(Math.random() * MELT_GLYPHS.length)]
/** ตัวอักษรหนึ่งช่องที่แตกออก: ช่องเดิม (col,row / hx,hy) · ตำแหน่ง ความเร็ว · เวลาที่โดนกดล่าสุด · กลับถึงช่องแล้วหรือยัง */
type Bit = { col: number; row: number; hx: number; hy: number; x: number; y: number; vx: number; vy: number; t0: number; c: string; home: boolean }
/** วาดรูปโลโก้ (ท่าประกอบเสร็จ เหมือน LogoShapes) ลง g ที่ตั้ง transform เป็นพิกัด viewBox แล้ว ด้วย fillStyle ปัจจุบัน */
/** ผ้าใบโลโก้ทึบสี color ขนาด w×h (px) ที่ความละเอียด dpr */
function logoSolid(w: number, h: number, dpr: number, color: string) {
  const c = document.createElement('canvas')
  c.width = Math.round(w * dpr)
  c.height = Math.round(h * dpr)
  const g = c.getContext('2d')
  if (!g) return c
  const s = (w / 259) * dpr
  g.setTransform(s, 0, 0, s, 10 * s, 10 * s)
  g.fillStyle = color
  drawLogo(g)
  return c
}
/** รูปโลโก้เป็นช่องว่าง/เต็มรายพิกเซล (w×h) — ไว้เลือกช่องที่แตกเป็นตัวอักษร */
function logoMask(w: number, h: number) {
  const c = logoSolid(w, h, 1, '#000')
  const g = c.getContext('2d')
  const out = new Uint8Array(w * h)
  if (!g) return out
  const a = g.getImageData(0, 0, w, h).data
  for (let i = 0; i < w * h; i++) out[i] = a[i * 4 + 3] > 110 ? 1 : 0
  return out
}


/**
 * ลูกโป่งคำพูดในหัวเรื่อง — ตอนนี้เป็นปุ่มธรรมดา
 *
 * กดแล้วเข้าโหมดคอมเมนต์แบบ Figma: เคอร์เซอร์ทั้งจอแรกกลายเป็นหมุดคอมเมนต์ แล้วคลิกตรงไหน
 * ก็ได้เพื่อปักช่องพิมพ์ลงตรงนั้น (ตัวโหมดกับช่องพิมพ์อยู่ที่ตัวหน้า ไม่ใช่ในปุ่มนี้ เพราะมัน
 * กินพื้นที่ทั้งจอ ไม่ใช่แค่ตรงลูกโป่ง)
 */
function HeroBubble({
  active,
  onToggle,
  className = '',
}: {
  className?: string
  /** อยู่ในโหมดคอมเมนต์อยู่หรือเปล่า */
  active: boolean
  onToggle: () => void
}) {
  const [bubbleEl, setBubbleEl] = useState<HTMLImageElement | null>(null)
  // ฟองเป็นกระจกใส — เห็นฉากข้างหลังทะลุ (ดู box.glass ใน sections/hero/Headline3D)
  const bubbleLive = useHeadlineArt(bubbleEl, heroBubble, true)
  return (
    <div
      className={`v3-hero-bubble relative ${className}`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={active}
        aria-label="Leave a comment"
        className="absolute inset-0 cursor-pointer transition-transform hover:scale-[1.03] active:scale-100"
      >
        {/* ตัวฟองถูกยกไปเป็นทรงสามมิติในแคนวาสของหัวเรื่อง ภาพนี้เหลือไว้กันที่ในผังอย่างเดียว */}
        <img
          ref={setBubbleEl}
          src={heroBubble}
          alt=""
          className="absolute inset-0 h-full w-full"
          style={fadeToArt(bubbleLive)}
        />
      </button>

    </div>
  )
}

/**
 * ช่องพิมพ์คอมเมนต์ที่ถูกปักลงบนจอ — โผล่ตรงที่คลิก เหมือน pin คอมเมนต์ของ Figma
 *
 * ปิดด้วย Esc หรือคลิกที่อื่น ส่งด้วย Enter
 */
function CommentPin({
  x,
  y,
  onSubmit,
  onClose,
}: {
  x: number
  y: number
  onSubmit: (text: string) => void
  onClose: () => void
}) {
  const [text, setText] = useState('')
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    ref.current?.focus()
  }, [])

  return (
    <div
      className="absolute z-20 flex items-center gap-2 rounded-[18px] rounded-tl-[4px] bg-white px-3 py-2 shadow-[0_8px_28px_rgb(0_0_0/0.18)]"
      style={{ left: x, top: y }}
      onClick={(e) => e.stopPropagation()}
    >
      <span className="size-2 shrink-0 rounded-full bg-[var(--v3-orange)]" />
      <input
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onSubmit(text)
          if (e.key === 'Escape') onClose()
        }}
        placeholder="change"
        aria-label="Comment"
        className="w-[180px] bg-transparent text-[14px] text-[#292a2e] outline-none placeholder:text-[#292a2e]/40"
      />
    </div>
  )
}

/** คำว่า LIFE — ภาพเวกเตอร์เดิมกันที่ไว้ในผัง ส่วนที่เห็นจริงคือทรงสามมิติในแคนวาสหัวเรื่อง */
/** โซเชียลของการ์ด hero — ลิงก์จริง (SITE) · Instagram ถอดออก (Joe 2026-12-07 "เอา ig ออก") */
const HERO_SOCIAL = [
  { name: 'GitHub', Icon: GithubIcon, href: 'https://github.com/Joe-sit' },
  { name: 'LinkedIn', Icon: LinkedinIcon, href: SITE.linkedIn },
]

/** มุมล่างของจอแรก — โซเชียล (ซ้าย · บทบาท/ที่อยู่ฝั่งขวาแยกไป HeroRole) · ghost = สำเนาเทาสำหรับชั้นดูดสี (ไม่มีลิงก์ ไม่รับเมาส์) */
function HeroCorner({ ghost = false }: { ghost?: boolean }) {
  return (
    <>
      {/**
       * โซเชียล มุมซ้ายล่างของการ์ด (แบบ joespresso) — แนวเดียวกับปุ่มเมนู (☰) ด้านบน
       *
       * อยู่นอกกล่อง 1440 เพราะต้องชิดขอบการ์ด ไม่ใช่ขอบกล่องเนื้อหา — จอกว้างกว่า 1440 มันลอยเข้ามา
       * ทับทางลาดในฉาก · ลิงก์จริงจาก config/site · GitHub ชุดเดียวกับหน้า /2026
       */}
      <ul className="v3-in v3-hero-social absolute bottom-[clamp(18px,4svh,40px)] left-[calc(var(--v3-frame-gap)+clamp(16px,1.8vw,36px))] z-20 m-0 flex list-none flex-col gap-[10px] p-0 [--v3-in-delay:1000ms]">
        {HERO_SOCIAL.map(({ name, Icon, href }) => (
          <li key={name}>
            {ghost ? (
              <span className="grid size-10 place-items-center text-[#808080]">
                <Icon />
              </span>
            ) : (
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                aria-label={name}
                className="pointer-events-auto grid size-10 cursor-pointer place-items-center rounded-full text-white transition-colors duration-200 hover:bg-white hover:text-black"
              >
                <Icon />
              </a>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

/**
 * หัวเรื่องฝั่งขวาของ hero (Joe 2026-12-20 ม็อกอัป: "UX/UI" ตัวเล็ก · "Designer" ตัวโต · สองบรรทัดใต้คำ · สวิตช์คร่อมเหนือท้ายคำ)
 * สามบรรทัดใต้คำเป็นตัวเนื้อความ (--v3-body = Mulish) · ข้อความเป็นของ Joe (ม็อกอัป แล้วเปลี่ยนสามบรรทัดใต้คำตามที่ Joe พิมพ์มา · แก้แค่ตัวสะกด experiece) แทนคำชั่วคราว Bring your ideas to life · ขาวทั้งก้อน ฟอนต์หัวเรื่องของเว็บ (Open Runde)
 * วางกลางค่อนล่างของจอ ชิดขวา เว้นระยะจากขอบการ์ด · สวิตช์เป็นเมชในฉาก 3D (กดได้เหมือนเดิม) ไม่ใช่รูป —
 * หน้านี้วัดกรอบคำ Designer ลง heroAnchor ทุกครั้งที่ผังเปลี่ยน แล้วฉากวางสวิตช์เกาะกรอบนั้น (newhero/AnchorPlace)
 * วัดที่กล่องห่อคำ ไม่ใช่ตัวคำ — ตัวคำมีแอนิเมชันลอยขึ้น (v3-in) กรอบของมันขยับระหว่างโผล่
 */
/**
 * หัวเรื่อง UX/UI Designer — เปิด (ลองปิดแล้วทำการ์ดผลงานขอบขวาแทน Joe "ไม่เลิศ … เอา headline กลับมา")
 * ปิด (false) แล้วสวิตช์ที่เกาะคำ Designer ซ่อนตามไปด้วย (heroAnchor.on = false — newhero/AnchorPlace)
 */
const HERO_ROLE = true

/** สามท่อนที่ฉากเล่นท่าโผล่ (entrance ใน newhero/AnchorPlace) — ลำดับจังหวะ: 0 UX/UI · 1 Designer · 2 ย่อหน้า */
type HlRefs = {
  word: React.RefObject<HTMLDivElement | null>
  p0: React.RefObject<HTMLParagraphElement | null>
  p1: React.RefObject<HTMLDivElement | null>
  p2: React.RefObject<HTMLParagraphElement | null>
}

/**
 * ก้อนหัวเรื่อง: ตัวหนังสือแบน ไม่เอียง (Joe "เอาแบบเดิมที่ยังไม่ skew และไม่ 3D" — เคยลอง skew / ระนาบเอียง / ตัวอักษร 3D แล้วไม่เอา)
 * สวิตช์อยู่หลังคำ (Joe "เอาสวิตช์ไว้หลังคำ"): ตัวหนังสือ HTML ซ้อนบนแคนวาสฉาก ทึบเต็มทุกตัว บังขอบล่างของรางเอง
 * (เดิมตรงที่บังสวิตช์เป็นเส้นขอบ — ชั้นเส้นขอบ/เจาะรูถอดออกแล้ว)
 * ฉากเลื่อนกล่องตามกล้องทุกเฟรม (HeadlineParallax ใน newhero/AnchorPlace)
 */
function HeroRoleBlock({ refs }: { refs: HlRefs }) {
  return (
    <>
    {/* หัวเรื่อง (UX/UI + Designer) กลางแนวตั้งฝั่งขวา — ย่อหน้าแยกไปมุมขวาล่าง (Joe "เอาไปขวาล่าง") ก้อนเหลือแค่สองบรรทัดจึงกึ่งกลางที่ 50% */}
    <div className="absolute top-1/2 right-[calc(var(--v3-frame-gap)+clamp(40px,4.4vw,96px))] z-20 -translate-y-1/2 font-(family-name:--v3-display) text-white">
      {/* ขอบซ้ายตรงกันเป๊ะ (Joe "align ตรงกันเป๊ะในแกน y"): ทุกบรรทัดดึงซ้ายเท่าช่องว่างหน้าตัวแรกของฟอนต์ (วัดจาก measureText · em จึงถูกทุกขนาด) */}
      <p ref={refs.p0} className="m-0 ml-[-0.05em] text-[clamp(13px,1.1vw,21px)] leading-none font-bold tracking-[-0.01em] opacity-0">
        UX/UI
      </p>
      <div ref={refs.word} className="w-max">
        <div ref={refs.p1} className="opacity-0">
          <h2 className="m-0 ml-[-0.05em] text-[clamp(56px,5.8vw,112px)] leading-[0.98] font-bold tracking-[-0.04em]">Designer</h2>
        </div>
      </div>
    </div>
    {/* ย่อหน้ามุมขวาล่าง — ขอบขวาแนวเดียวกับหัวเรื่อง · ยังเลื่อนตามกล้องกับหัวเรื่อง (อยู่ในกล่อง par เดียวกัน) */}
    <p
      ref={refs.p2}
      className="absolute right-[calc(var(--v3-frame-gap)+clamp(40px,4.4vw,96px))] bottom-[clamp(28px,6.5svh,72px)] z-20 m-0 font-(family-name:--v3-body) text-[clamp(13px,1.05vw,19px)] leading-[1.4] font-semibold text-white opacity-0"
    >
      <span className="ml-[-0.02em] block">With a background of developer, I bring the gap</span>
      <span className="ml-[-0.07em] block">between technology and human interaction into</span>
      <span className="ml-[-0.06em] block">impact digital product for 2+ years of experience</span>
    </p>
    </>
  )
}

function HeroRole() {
  const word = useRef<HTMLDivElement>(null)
  /* กล่องเต็มจอที่ฉากเลื่อน/ย่อขยายตามกล้องทุกเฟรม (HeadlineParallax) — วัดคำต้องถอด transform นี้ออกก่อน ไม่งั้นได้ตำแหน่งที่เลื่อนแล้ว */
  const par = useRef<HTMLDivElement>(null)
  const p0 = useRef<HTMLParagraphElement>(null)
  const p1 = useRef<HTMLDivElement>(null)
  const p2 = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const el = word.current
    if (!el) return
    heroAnchor.el = par.current
    heroAnchor.parts = [
      { el: p0.current, i: 0 },
      { el: p1.current, i: 1 },
      { el: p2.current, i: 2 },
    ]
    const measure = () => {
      const p = par.current
      const keep = p ? p.style.transform : ''
      if (p) p.style.transform = ''
      const r = el.getBoundingClientRect()
      if (p) p.style.transform = keep
      heroAnchor.x = r.left
      heroAnchor.y = r.top
      heroAnchor.w = r.width
      heroAnchor.h = r.height
      heroAnchor.cx = r.left + r.width / 2
      heroAnchor.cy = r.top + r.height / 2
      heroAnchor.vw = p ? p.clientWidth : window.innerWidth
      heroAnchor.vh = p ? p.clientHeight : window.innerHeight
      heroAnchor.on = r.width > 0
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener('resize', measure)
    void document.fonts?.ready.then(measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
      heroAnchor.on = false
      heroAnchor.el = null
      heroAnchor.parts = []
    }
  }, [])
  return (
    <div ref={par} className="absolute inset-0 will-change-transform">
      <HeroRoleBlock refs={{ word, p0, p1, p2 }} />
    </div>
  )
}

/**
 * หัวเรื่อง 3D ปิดอยู่ (HERO_HEADLINE) — บอกด่านโหลดว่าหน้านี้ไม่มีหัวเรื่องให้รอ
 *
 * ด่านรอ headlineReady.armed ซึ่งปกติบล็อกหัวเรื่อง (Headline3DField) ตั้งตอน mount ถ้าไม่มีบล็อกเลย
 * ธงนี้ไม่ถูกตั้ง ด่านค้างจนหมดเวลารอ (GIVE_UP_AFTER) · pending เป็นศูนย์อยู่แล้ว ไม่มีอะไรต้องปั้น
 */
function NoHeadline() {
  useEffect(() => {
    headlineReady.armed = true
    return () => {
      headlineReady.armed = false
    }
  }, [])
  return null
}

function LifeArt() {
  const [el, setEl] = useState<HTMLImageElement | null>(null)
  const live = useHeadlineArt(el, heroLife)
  return (
    <img
      ref={setEl}
      src={heroLife}
      alt="Life, Product, Solution, Impact"
      className="v3-hero-life"
      style={fadeToArt(live)}
    />
  )
}

/**
 * แผงจูนของฉาก newhero — หน้านี้ใช้ฉากเดียวกับ /new-hero จึงใช้แผงตัวเดียวกันได้เลย
 *
 * lazy: แผงลาก leva กับไอคอนมาทั้งชุด ไม่ควรอยู่ในบันเดิลของหน้าจริง
 * (นอกโหมด dev tuner อ่านแต่ค่าตั้งต้น แผงจึงไม่มีผลกับของที่คนอื่นเห็นอยู่แล้ว)
 */
const CameraTuner = lazy(() =>
  import('@/newhero/CameraTuner').then((m) => ({ default: m.CameraTuner })),
)

export function Portfolio2026FinalPage() {
  /** โหมดคอมเมนต์ (เคอร์เซอร์เป็นหมุดทั้งจอแรก) + ตำแหน่งที่ปักช่องพิมพ์ไว้ */
  const [commenting, setCommenting] = useState(false)
  const [pin, setPin] = useState<{ x: number; y: number } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  /** กรอบการ์ดที่ครอบฉาก 3D — ฉากอ่านความสูงเต็มของมัน (heroView.fullH) */
  const frameRef = useRef<HTMLDivElement>(null)

  // Esc = เลิกโหมดคอมเมนต์ (เหมือนเครื่องมือใน Figma) ผูกไว้เฉพาะตอนอยู่ในโหมด
  useEffect(() => {
    if (!commenting) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPin(null)
        setCommenting(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [commenting])

  /* หน้าเดียวไม่มีการเลื่อน — เหลือแค่บอกฉากว่ากรอบสูงเท่าไร (วัดใหม่ตอนเปลี่ยนขนาดจอ) */
  useEffect(() => {
    const measure = () => {
      if (frameRef.current) heroView.fullH = frameRef.current.clientHeight
    }
    measure()
    window.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('resize', measure)
      heroView.fullH = 0
    }
  }, [])

  return (
    <div ref={rootRef} className="v3 relative w-full">
      <EnteredClass target={rootRef} />
      {/* ด่านโหลด — บังไว้จนไฟล์ของจอแรกครบและฉากวาดได้จริง (ดู ./Final2026Gate) */}
      <Final2026Gate />
      {/* ฉาก 3D เป็นชั้นตรึงเต็มวิวพอร์ต ครอบด้วยการ์ดมุมมน — ตัวห่อไม่รับเมาส์ แต่แคนวาสรับ ([&_canvas]) */}
      <div ref={frameRef} className="v3-scene-frame pointer-events-none [&_canvas]:pointer-events-auto">
        <Suspense fallback={null}>
          {/* ความสูงต้องเป็น style ไม่ใช่คลาส h-[100svh]: r3f ใส่ inline height: 100% ทับคลาส */}
          <NewHeroScene className="absolute inset-x-0 top-0" style={{ height: '100svh' }} />
        </Suspense>
      </div>
      {/* แผงจูนของฉาก — dev เท่านั้น และซ่อนเป็นค่าเริ่มต้น: เปิดด้วย ?tune ท้าย URL (ดู newhero/CameraTuner) */}
      {import.meta.env.DEV && new URLSearchParams(window.location.search).has('tune') && (
        <Suspense fallback={null}>
          <CameraTuner />
        </Suspense>
      )}

      {/* เคอร์เซอร์ของผู้ชม: ลูกศร/มือขาว + ป้าย You แบบแอปทำงานร่วมกัน (ref plnty.app) */}
      <PlayerCursorAfterGate />
      <TopBar />
      {/* คลิกตัวละคร = ไปหน้า About */}
      <HeroAboutNav />

      {/* จอแรก = ทั้งหน้า สูงหนึ่งจอพอดี ไม่มีอะไรให้เลื่อน · ไม่กินเมาส์ทั้งจอ (ฉาก 3D ข้างหลังต้องได้ pointermove)
          ชิ้นที่ต้องกดได้เปิด pointer-events ของตัวเอง (ฟองคำพูด/ชั้นคอมเมนต์) */}
      <section id="hero" data-screen="hero" className="pointer-events-none relative h-[100svh] w-full">
        <div id="hero-pin" className="fixed inset-x-0 top-0 z-20 h-[100svh]">
          {/* หัวเรื่อง 3D UI → UX + ป้าย Designer อยู่ในฉาก hero (newhero/NewHeroScene · UXWord) — โปรแกรมอ่านจออ่านไม่ได้ h1 จริงซ่อนไว้ตรงนี้ */}
          <h1 className="sr-only">UX/UI Designer</h1>
          <div className="relative mx-auto h-full w-full max-w-[1440px]">
            {/* ชั้นรับคลิกของโหมดคอมเมนต์ — คลุมทั้งจอแรก ปักหมุดตรงที่คลิก */}
            {commenting && (
              <div
                className="v3-comment-cursor absolute inset-0 z-40 h-[100svh]"
                onClick={(e) => {
                  const box = e.currentTarget.getBoundingClientRect()
                  setPin({ x: e.clientX - box.left, y: e.clientY - box.top })
                }}
              >
                {pin && (
                  <CommentPin
                    x={pin.x}
                    y={pin.y}
                    onSubmit={() => {
                      setPin(null)
                      setCommenting(false)
                    }}
                    onClose={() => setPin(null)}
                  />
                )}
              </div>
            )}

            {/* หัวเรื่องอยู่กลางแนวตั้ง (my-auto) ในคอลัมน์ขวา · ปิดไว้ก่อนด้วย HERO_HEADLINE (ดู final2026Assets) */}
            {!HERO_HEADLINE && <NoHeadline />}
            {HERO_HEADLINE && (
            <div className="v3-hero-copy pointer-events-none relative z-10 ml-auto flex h-[100svh] w-[min(46%,560px)] flex-col pt-[clamp(56px,8svh,100px)] pl-[clamp(24px,7.3vw,116px)] pr-[clamp(4px,0.4vw,8px)] pb-[clamp(24px,14svh,143px)] text-[var(--v3-hero-ink)]">
              <Headline3DField active className="v3-hero-skew my-auto flex flex-col items-start gap-[clamp(12px,3.5svh,36px)]">
                <Headline3D text="Bring your" className="v3-h1" />
                {/* ฟองคำพูดอยู่ข้าง Ideas ในโฟลว์จริง — ขอบขวาของบรรทัดนี้จึงเป็นตัวฟอง */}
                <div className="flex items-center gap-[clamp(10px,1.7vw,24px)]">
                  <Headline3D text="Ideas" className="v3-h1" />
                  {/* ปุ่มต้องอยู่เหนือชั้นรับคลิกของโหมดคอมเมนต์ ไม่งั้นกดปิดโหมดไม่ได้
                      ถ่วงลงนิดหนึ่งให้กึ่งกลางฟองตรงกับกึ่งกลางตัวอักษรที่เห็น (margin ไม่ใช่ translate: ทรงสามมิติอ่านตำแหน่งจากผัง) */}
                  <HeroBubble
                    className="v3-in pointer-events-auto z-50 mt-[clamp(5px,1.1svh,13px)] [--v3-in-delay:530ms]"
                    active={commenting}
                    onToggle={() => {
                      setPin(null)
                      setCommenting((v) => !v)
                    }}
                  />
                </div>
                <div className="flex items-end gap-[clamp(10px,1.7vw,24px)]">
                  <Headline3D text="to" className="v3-h1" />
                  {/* คำว่า LIFE เป็นตัวอักษรที่ถูกวาดเป็นรูป ไม่ใช่ข้อความ */}
                  <LifeArt />
                </div>
              </Headline3DField>
            </div>
            )}

            {/* โหมดคอมเมนต์เปิด/ปิดด้วยฟองคำพูดในฉาก ซึ่ง screen reader อ่านไม่ได้ — ปุ่มคู่นี้คือทางเดียวกันสำหรับคีย์บอร์ดกับ AT */}
            <div className="sr-only">
              <button type="button" onClick={() => setCommenting(false)}>
                Move tool
              </button>
              <button type="button" onClick={() => setCommenting(true)}>
                Comment tool
              </button>
            </div>
          </div>
        </div>
        {/*
          มุมล่างของจอแรก (โซเชียล · บทบาท) — สี invert ขาวดำ สองชั้นซ้อน:
          1) ขาว mix-blend difference = กลับสีของข้างหลัง  2) สำเนาเทากลาง mix-blend saturation = ดูดสีออก → ดำบนพื้นสว่าง ขาวบนพื้นมืด
          ทั้งสองเป็นชั้น fixed ของตัวเอง ไม่อยู่ใน #hero-pin (stacking context แยกจากฉาก 3D — ผสมกับฉากไม่ได้)
        */}
        <div className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[100svh] mix-blend-difference">
          <HeroCorner />
        </div>
        <div className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[100svh] mix-blend-saturation" aria-hidden>
          <HeroCorner ghost />
        </div>
        <div className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[100svh]">
          {HERO_ROLE && <HeroRole />}
        </div>
      </section>
      {/* หน้าผลงาน (placeholder) — กดจอมือถือในฉาก แล้วเครื่องแปลงร่างเป็นการ์ดใบหน้า ใบอื่นซ้อนบน/ล่าง */}
      <WorksView root={rootRef} />
      {/* ภาพจอมือถือในฉาก (หน้าตัวละคร + ชั้น echo สีรุ้ง ชุดเดียวกับเครื่องในบท Code) — ปั้นครั้งเดียวบนแคนวาสนอกจอ ใต้ด่านโหลด แล้วถอดตัวเอง
          (newhero/WorkPhone อ่าน faceShot) · ตอนนี้จอเป็นเทา placeholder (PHONE_FACE = false) ไม่ต้องปั้น */}
      {PHONE_FACE && <FaceShotMaker />}
    </div>
  )
}

/** เผื่อไว้ให้ TS รู้จัก custom property ที่ส่งผ่าน style ในไฟล์นี้ */
export type V3Style = CSSProperties & Record<`--v3-${string}`, string>
