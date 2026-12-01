import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { armPoseFromTuner } from '@/newhero/HeroRider'
import { getTuner } from '@/newhero/tuner'
import { exportKeys, FRONT_LEG, getKeys, legFK, legWeight, resetKeys, setKeys, subscribeKeys, type Key } from './skateKeys'

/**
 * เครื่องมือ timeline + จัดท่าเอง ของสเกตใน What I do — dev เท่านั้น (SkateStory โหลดไฟล์นี้เมื่อ DEV)
 *
 * วางไม่ให้บังฉาก: แถบเวลาแถวเดียวชิดขอบล่าง · แผงค่าเป็นคอลัมน์แคบชิดขวา (ตัวละครอยู่กลาง-ซ้ายจอ
 * เกือบตลอดเรื่อง) กลุ่มค่าพับได้ เปิดทีละกลุ่ม · ซ่อนแผงค่าได้ทั้งแผง
 *
 * แถบเวลา = ความคืบหน้าของช่วงตรึง (0..1) คลิก/ลากแล้วหน้าเว็บเลื่อนไปจุดนั้นจริง (ตัวละคร การ์ด เส้น ตรงกันหมด)
 * ป้ายบนแถบ = ท่าหลัก คลิกเพื่อเลือกและกระโดดไป · แถบเลื่อนในแผงค่าแก้ท่าที่เลือก เห็นผลทันที
 * ชุดท่าเก็บใน localStorage (skateKeys) — กด "คัดลอกโค้ด" แล้ววางทับ BASE_KEYS ใน skateKeys.ts เมื่อพอใจ
 */

const RAD = Math.PI / 180
type Field = {
  label: string
  get: (k: Key, hero: Record<string, number>) => number
  set: (k: Key, v: number) => void
  min: number
  max: number
  step: number
  /** ค่าที่ยังไม่ได้ตั้งเอง (ใช้ค่า hero) — แสดงจางและมีปุ่มล้าง */
  isDefault?: (k: Key) => boolean
  clear?: (k: Key) => void
  /** ค่านี้ไม่มีผลในท่านี้ (เหตุผล) — แสดงจาง + บอกเหตุผล */
  masked?: (k: Key) => string | null
}
type Group = { title: string; fields: Field[] }
type Bag = Record<string, unknown>

const num = (label: string, path: (k: Key) => [Bag, string], min: number, max: number, step: number): Field => ({
  label,
  get: (k) => {
    const [o, n] = path(k)
    return (o[n] as number) ?? 0
  },
  set: (k, v) => {
    const [o, n] = path(k)
    o[n] = v
  },
  min,
  max,
  step,
})
const top = (n: keyof Key, label: string, min: number, max: number, step = 0.01) => num(label, (k) => [k as unknown as Bag, n], min, max, step)
const sub = (o: 'front' | 'back' | 'cam', n: string, label: string, min: number, max: number, step: number) =>
  num(label, (k) => [k[o] as unknown as Bag, n], min, max, step)
const vec = (n: 'board', i: 0 | 1 | 2, label: string, min: number, max: number, step: number): Field => ({
  label,
  get: (k) => (k[n] ?? [0, 0, 0])[i],
  set: (k, v) => {
    const a = [...(k[n] ?? [0, 0, 0])] as [number, number, number]
    a[i] = v
    k[n] = a
  },
  min,
  max,
  step,
})
/** มุมแขนเก็บเป็นเรเดียน แสดงเป็นองศา · ทิศ aim แสดงตรง ๆ · ช่องที่ไม่ตั้ง = ค่า hero */
const armField = (n: string, label: string, angle: boolean): Field => ({
  label,
  get: (k, hero) => {
    const v = k.arm[n] ?? hero[n] ?? 0
    return angle ? v / RAD : v
  },
  set: (k, v) => {
    k.arm = { ...k.arm, [n]: angle ? v * RAD : v }
  },
  min: angle ? -180 : -1,
  max: angle ? 180 : 1,
  step: angle ? 1 : 0.01,
  isDefault: (k) => !(n in k.arm),
  clear: (k) => {
    const a = { ...k.arm }
    delete a[n]
    k.arm = a
  },
})

/**
 * ขา: ถ้าท่านี้ขายังตามท่า hero (legHero 1) ช่องแสดงตำแหน่งเท้าของท่า hero จริง (ไม่ใช่ค่าที่ไม่มีผล)
 * ขยับช่องไหน ขาของท่านี้เริ่มใช้ค่าตัวเอง (legHero 0) โดยตั้งต้นจากท่า hero — ภาพไม่กระโดด
 */
const D2R = Math.PI / 180
function heroLegs() {
  const t = getTuner()
  const fk = (side: 'L' | 'R') => legFK((side === 'L' ? t.hipLX : t.hipRX) * D2R, (side === 'L' ? t.kneeL : t.kneeR) * D2R)
  const [fz, fy] = fk(FRONT_LEG)
  const [bz, by] = fk(FRONT_LEG === 'L' ? 'R' : 'L')
  return { front: { z: fz, y: fy }, back: { z: bz, y: by }, spread: t.legSpread as number }
}
const legsAreHero = (k: Key) => legWeight(k) >= 0.99
const leg = (fl: Field): Field => ({
  ...fl,
  get: (k, hero) => {
    if (!legsAreHero(k)) return fl.get(k, hero)
    const h = heroLegs()
    const tmp = structuredClone(k)
    tmp.front = h.front
    tmp.back = h.back
    tmp.spread = h.spread
    return fl.get(tmp, hero)
  },
  set: (k, v) => {
    if (legsAreHero(k)) {
      const h = heroLegs()
      k.front = h.front
      k.back = h.back
      k.spread = h.spread
      k.legHero = 0
    }
    fl.set(k, v)
  },
})

const GROUPS: Group[] = [
  {
    title: 'ตัว',
    fields: [
      top('x', 'x', -4, 4),
      top('y', 'y', -3, 3),
      top('grow', 'ขนาด', 0.3, 2),
      top('yaw', 'หัน (yaw°)', -180, 180, 1),
      top('pitch', 'ก้มเงย (pitch°)', -90, 90, 1),
      top('roll', 'เอียง (roll°)', -90, 90, 1),
      top('hero', 'น้ำหนักท่า hero', 0, 1),
    ],
  },
  {
    title: 'ลำตัว / หัว',
    fields: [
      top('fold', 'พับตัว°', -60, 90, 1),
      top('lean', 'เอนข้าง°', -60, 60, 1),
      top('headPitch', 'หัวก้มเงย°', -60, 60, 1),
      { ...top('headYaw', 'หัวหัน°', -90, 90, 1), get: (k) => k.headYaw / RAD, set: (k, v) => (k.headYaw = v * RAD) },
      top('eyes', 'ตาดำเหลือบ (×hero)', -4, 4),
    ],
  },
  {
    title: 'ขา (ข้อเท้าเทียบสะโพก)',
    fields: [
      leg(sub('front', 'z', 'เท้าหน้า z', -1.5, 1.5, 0.01)),
      leg(sub('front', 'y', 'เท้าหน้า y', -2.2, -0.2, 0.01)),
      leg(sub('back', 'z', 'เท้าหลัง z', -1.5, 1.5, 0.01)),
      leg(sub('back', 'y', 'เท้าหลัง y', -2.2, -0.2, 0.01)),
      leg(top('spread', 'ระยะขา', -0.4, 0.4)),
    ],
  },
  {
    title: 'บอร์ด',
    fields: [
      vec('board', 0, 'หมุน x°', -180, 180, 1),
      vec('board', 1, 'หมุน y°', -180, 180, 1),
      vec('board', 2, 'หมุน z°', -180, 180, 1),
    ],
  },
  {
    title: 'แขนขวาจอ',
    fields: [
      armField('aimX', 'ชี้ x', false),
      armField('aimY', 'ชี้ y', false),
      armField('aimZ', 'ชี้ z', false),
      armField('aimRotX', 'บิด x°', true),
      armField('aimRotY', 'บิด y°', true),
      armField('aimRotZ', 'บิด z°', true),
      armField('elbowX', 'ศอก x°', true),
      armField('elbowY', 'ศอก y°', true),
      armField('elbowZ', 'ศอก z°', true),
      armField('wristX', 'ข้อมือ x°', true),
      armField('wristZ', 'ข้อมือ z°', true),
    ],
  },
  {
    title: 'แขนซ้ายจอ',
    fields: [
      armField('mugShX', 'ไหล่ x°', true),
      armField('mugShY', 'ไหล่ y°', true),
      armField('mugShZ', 'ไหล่ z°', true),
      armField('mugElX', 'ศอก x°', true),
      armField('mugElY', 'ศอก y°', true),
      armField('mugElZ', 'ศอก z°', true),
      armField('mugWristX', 'ข้อมือ x°', true),
      armField('mugWristZ', 'ข้อมือ z°', true),
    ],
  },
  {
    title: 'กล้อง',
    fields: [
      sub('cam', 'x', 'x', -4, 4, 0.01),
      sub('cam', 'y', 'y', -3, 4, 0.01),
      sub('cam', 'z', 'z (ระยะ)', 1, 10, 0.01),
      sub('cam', 'fov', 'fov', 20, 90, 1),
      sub('cam', 'lookX', 'เล็ง x', -4, 4, 0.01),
      sub('cam', 'lookY', 'เล็ง y', -3, 3, 0.01),
      sub('cam', 'roll', 'เอียงกล้อง°', -45, 45, 1),
    ],
  },
  {
    title: 'จังหวะ',
    fields: [top('at', 'เวลา (at)', 0, 1, 0.005), top('hold', 'ค้าง (hold)', 0, 0.5, 0.005)],
  },
]

/** ความคืบหน้าของช่วงตรึงจากตำแหน่งเลื่อนหน้า / เลื่อนหน้าไปที่ความคืบหน้า p */
function sectionProgress(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  return Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)))
}
function scrollToProgress(el: HTMLElement, p: number) {
  const r = el.getBoundingClientRect()
  window.scrollTo(0, window.scrollY + r.top + (r.height - window.innerHeight) * p)
}

const btn = 'cursor-pointer rounded bg-white/10 px-2 py-0.5 text-[11px] whitespace-nowrap text-white hover:bg-white/20 disabled:cursor-default disabled:opacity-40'
const PANEL_BG = 'bg-[#0f172a]/80 backdrop-blur-sm'

export default function SkateTimeline({ sectionId }: { sectionId: string }) {
  const keys = useSyncExternalStore(subscribeKeys, getKeys)
  const [open, setOpen] = useState(false)
  /** แผงค่าขวา — ซ่อนได้เมื่ออยากดูฉากเต็มจอ */
  const [inspector, setInspector] = useState(true)
  /** กลุ่มค่าที่กางอยู่ (ทีละกลุ่ม ไม่ให้แผงยาวจนต้องเลื่อนหา) */
  const [group, setGroup] = useState(GROUPS[0].title)
  const [sel, setSel] = useState(keys[0]?.name ?? '')
  const [p, setP] = useState(0)
  const [code, setCode] = useState<string | null>(null)

  useEffect(() => {
    const el = document.getElementById(sectionId)
    if (!el) return
    const on = () => setP(sectionProgress(el))
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [sectionId])

  const idx = Math.max(0, keys.findIndex((k) => k.name === sel))
  const key = keys[idx]
  // ท่าแขน hero ปัจจุบัน — ช่องแขนที่ยังไม่ตั้งเองแสดงค่านี้
  const heroArm = useMemo(() => armPoseFromTuner(getTuner()) as Record<string, number>, [])

  const goto = (q: number) => {
    const el = document.getElementById(sectionId)
    if (el) scrollToProgress(el, Math.min(1, Math.max(0, q)))
  }
  /** จุดดูท่า = ท้ายช่วงค้าง (ท่าเดียวกันตลอดช่วงค้าง) — ท่าแรกอยู่ที่ 0 ซึ่งม่านขาวยังปิดทั้งจอ ดูตรงนั้นไม่เห็นอะไร */
  const viewP = (k: Key) => k.at + k.hold
  const pick = (k: Key) => {
    setSel(k.name)
    goto(viewP(k))
  }
  /**
   * แก้ค่าของท่าที่เลือก แล้วพาเส้นเวลาไปอยู่ที่ท่านั้นถ้ายังไม่อยู่ — ภาพแสดงท่าตามเส้นเวลา
   * แก้ท่า grab ขณะเส้นเวลาอยู่ช่วงอื่น ค่าจะมีผลน้อยหรือไม่มีผลเลยในภาพที่มองอยู่
   */
  const edit = (fn: (k: Key) => void) => {
    const ks = structuredClone(keys)
    const k = ks[idx]
    fn(k)
    setKeys(ks)
    if (p < k.at - 0.002 || p > k.at + k.hold + 0.002) goto(viewP(k))
  }
  const addHere = () => {
    const before = [...keys].reverse().find((k) => k.at <= p) ?? keys[0]
    let n = 1
    while (keys.some((k) => k.name === `key${n}`)) n++
    const k: Key = { ...structuredClone(before), name: `key${n}`, at: Math.round(p * 1000) / 1000, hold: 0 }
    setKeys([...keys, k])
    setSel(k.name)
  }
  const remove = () => {
    if (keys.length <= 2) return
    const ks = keys.filter((_, i) => i !== idx)
    setKeys(ks)
    setSel(ks[Math.max(0, idx - 1)].name)
  }
  const copy = () => {
    const c = exportKeys()
    setCode(c)
    navigator.clipboard?.writeText(c).catch(() => {
      /* คัดลอกเองจากกล่องข้อความ */
    })
  }

  if (!open) {
    return (
      <button type="button" className={`fixed bottom-3 left-3 z-[200] ${btn} bg-black/70 px-3 py-1.5 text-[12px]`} onClick={() => setOpen(true)}>
        Timeline
      </button>
    )
  }

  return (
    <>
      {/* ── แผงค่า: คอลัมน์แคบชิดขวา เหนือแถบเวลา ── */}
      {inspector && (
        <aside className={`fixed top-[88px] right-2 bottom-[62px] z-[200] flex w-[300px] flex-col rounded-lg text-white ${PANEL_BG}`}>
          <div className="flex items-center gap-1.5 border-b border-white/10 p-2 text-[11px]">
            <span className="opacity-70">ท่า</span>
            <input
              className="w-24 rounded bg-white/10 px-1.5 py-0.5"
              value={key.name}
              onChange={(e) => {
                const v = e.target.value.trim()
                if (!v || keys.some((k, i) => i !== idx && k.name === v)) return
                edit((k) => (k.name = v))
                setSel(v)
              }}
              aria-label="ชื่อท่า"
            />
            <button type="button" className={btn} onClick={() => goto(viewP(key))}>
              ไปที่ท่านี้
            </button>
            <button type="button" className={`${btn} ml-auto`} onClick={() => setInspector(false)} title="ซ่อนแผงค่า">
              ซ่อน
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {GROUPS.map((g) => (
              <section key={g.title} className="mb-1">
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center justify-between rounded px-1.5 py-1 text-left text-[11px] font-semibold text-amber-200 hover:bg-white/10"
                  onClick={() => setGroup(group === g.title ? '' : g.title)}
                >
                  {g.title}
                  <span className="opacity-60">{group === g.title ? '−' : '+'}</span>
                </button>
                {/* กลุ่มแขน: ล้างค่าที่ตั้งเองทั้งแขนในครั้งเดียว — แขนกลับเป็นท่า hero */}
                {group === g.title && g.title.startsWith('แขน') && g.fields.some((fl) => fl.isDefault && !fl.isDefault(key)) && (
                  <div className="mb-1 flex px-1">
                    <button type="button" className={`${btn} ml-auto`} onClick={() => edit((k) => g.fields.forEach((fl) => fl.clear?.(k)))}>
                      ใช้ท่า hero ทั้งแขน
                    </button>
                  </div>
                )}
                {group === g.title && g.title.startsWith('ขา') && (
                  <div className="mb-1 flex items-center gap-1.5 px-1 text-[10px] leading-snug opacity-80">
                    <span>{legsAreHero(key) ? 'ขาตามท่า hero อยู่ — ขยับช่องไหนจะเริ่มจัดขาเองจากท่านี้' : 'ขาจัดเองในท่านี้'}</span>
                    {!legsAreHero(key) && (
                      <button
                        type="button"
                        className={`${btn} ml-auto`}
                        onClick={() =>
                          edit((k) => {
                            delete k.legHero
                            if (k.hero < 0.99) k.legHero = 1
                          })
                        }
                      >
                        ใช้ขาท่า hero
                      </button>
                    )}
                  </div>
                )}
                {group === g.title &&
                  g.fields.map((fl) => {
                    const v = fl.get(key, heroArm)
                    const dflt = fl.isDefault?.(key)
                    const off = fl.masked?.(key)
                    return (
                      <label key={fl.label} title={off ?? undefined} className={`flex items-center gap-1.5 px-1 text-[11px] ${dflt || off ? 'opacity-40' : ''}`}>
                        <span className="w-[72px] shrink-0 truncate">{fl.label}</span>
                        <input
                          type="range"
                          min={fl.min}
                          max={fl.max}
                          step={fl.step}
                          value={v}
                          onChange={(e) => edit((k) => fl.set(k, +e.target.value))}
                          className="min-w-0 flex-1 cursor-pointer"
                        />
                        <input
                          type="number"
                          step={fl.step}
                          value={Math.round(v * 1000) / 1000}
                          onChange={(e) => {
                            const n = parseFloat(e.target.value)
                            if (Number.isFinite(n)) edit((k) => fl.set(k, n))
                          }}
                          className="w-[58px] rounded bg-white/10 px-1 py-0.5 text-right tabular-nums"
                        />
                        {fl.clear && !dflt ? (
                          <button type="button" className="w-3 cursor-pointer opacity-70 hover:opacity-100" title="กลับไปใช้ค่า hero" onClick={() => edit((k) => fl.clear?.(k))}>
                            ×
                          </button>
                        ) : (
                          <span className="w-3" />
                        )}
                      </label>
                    )
                  })}
              </section>
            ))}
            <p className="mt-2 px-1 text-[10px] leading-snug opacity-50">แก้ค่าแล้วเส้นเวลาไปอยู่ที่ท่านี้เอง · แขน: ช่องจาง = ใช้ค่า hero อยู่ · × = กลับไปใช้ค่า hero</p>
          </div>
        </aside>
      )}

      {/* ── แถบเวลา: แถวเดียวชิดขอบล่าง ── */}
      <div className={`fixed inset-x-2 bottom-2 z-[200] flex items-center gap-2 rounded-lg px-2 py-1.5 text-white ${PANEL_BG}`}>
        <span className="w-[62px] shrink-0 text-[11px] tabular-nums opacity-80">p {p.toFixed(3)}</span>
        <button type="button" className={btn} disabled={idx <= 0} onClick={() => pick(keys[idx - 1])} title="ท่าก่อน">
          ◀
        </button>
        <button type="button" className={btn} disabled={idx >= keys.length - 1} onClick={() => pick(keys[idx + 1])} title="ท่าถัดไป">
          ▶
        </button>
        {/* คลิก = เลื่อนไปจุดนั้น · ป้าย = ท่าหลัก (คลิกเลือก) · แถบจาง = ช่วงค้าง · เส้นเหลือง = ตอนนี้ */}
        <div
          className="relative h-7 min-w-0 flex-1 cursor-pointer rounded bg-white/10"
          onPointerDown={(e) => {
            const bar = e.currentTarget
            const at = (x: number) => {
              const r = bar.getBoundingClientRect()
              goto((x - r.left) / r.width)
            }
            at(e.clientX)
            bar.setPointerCapture(e.pointerId)
            const move = (ev: PointerEvent) => at(ev.clientX)
            const up = () => {
              bar.removeEventListener('pointermove', move)
              bar.removeEventListener('pointerup', up)
            }
            bar.addEventListener('pointermove', move)
            bar.addEventListener('pointerup', up)
          }}
        >
          {keys.map((k) =>
            k.hold > 0 ? (
              <div key={`h-${k.name}`} className="pointer-events-none absolute top-2.5 h-2 rounded bg-white/20" style={{ left: `${k.at * 100}%`, width: `${k.hold * 100}%` }} />
            ) : null,
          )}
          <div className="pointer-events-none absolute top-0 h-full w-0.5 bg-amber-300" style={{ left: `${p * 100}%` }} />
          {keys.map((k) => (
            <button
              key={k.name}
              type="button"
              title={`${k.name} @ ${k.at}`}
              className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded px-1.5 text-[10px] leading-4 ${k.name === key.name ? 'bg-amber-300 text-black' : 'bg-sky-500 text-white'}`}
              style={{ left: `${k.at * 100}%` }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => pick(k)}
            >
              {k.name}
            </button>
          ))}
        </div>
        <button type="button" className={btn} onClick={addHere}>
          + ท่าตรงนี้
        </button>
        <button type="button" className={btn} disabled={keys.length <= 2} onClick={remove}>
          ลบท่า
        </button>
        <button type="button" className={btn} onClick={copy}>
          คัดลอกโค้ด
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => {
            if (window.confirm('รีเซ็ตทุกท่ากลับเป็นค่าในไฟล์?')) resetKeys()
          }}
        >
          รีเซ็ต
        </button>
        <button type="button" className={btn} onClick={() => setInspector((v) => !v)}>
          {inspector ? 'ซ่อนแผงค่า' : 'แผงค่า'}
        </button>
        <button type="button" className={btn} onClick={() => setOpen(false)}>
          ปิด
        </button>
      </div>

      {code && (
        <div className={`fixed bottom-[62px] left-2 z-[201] w-[min(560px,60vw)] rounded-lg p-2 text-white ${PANEL_BG}`}>
          <div className="mb-1 flex items-center gap-2 text-[11px]">
            <span>คัดลอกแล้ว — วางทับ BASE_KEYS ใน skateKeys.ts (หรือส่งให้ Claude)</span>
            <button type="button" className={`${btn} ml-auto`} onClick={() => setCode(null)}>
              ปิด
            </button>
          </div>
          <textarea readOnly value={code} className="h-40 w-full rounded bg-black/50 p-2 font-mono text-[10px]" onFocus={(e) => e.currentTarget.select()} />
        </div>
      )}
    </>
  )
}
