import { useCallback, useMemo, useState } from 'react'

/**
 * ฉบับ build ของ ./tune.ts — แทน leva ด้วยค่าตั้งต้นล้วน (vite.config.ts สลับให้ตอน build)
 *
 * รองรับเท่าที่ Mascot ใช้:
 *   useControls('Folder', { key: { value, min, max, … } | ค่าตรง ๆ }, opts?)   → ค่าของทุกช่อง
 *   useControls('Folder', () => ({ … }), opts?)                                 → [ค่า, set]
 *   useCreateStore()                                                             → ตัวแทนสโตร์ (ไม่ได้ใช้จริง)
 * ค่าเก็บใน state ครั้งเดียวตอน mount เหมือน leva (schema ที่สร้างใหม่ทุก render ไม่ทำให้ค่าเปลี่ยน)
 */
type Schema = Record<string, unknown>
type Values = Record<string, unknown>

function defaults(schema: Schema): Values {
  const out: Values = {}
  for (const [k, v] of Object.entries(schema)) {
    out[k] = v !== null && typeof v === 'object' && !Array.isArray(v) && 'value' in v ? (v as { value: unknown }).value : v
  }
  return out
}

export function useControls(a: string | Schema | (() => Schema), b?: unknown): unknown {
  const schema = (typeof a === 'string' ? b : a) as Schema | (() => Schema)
  const isFn = typeof schema === 'function'
  const [values, setValues] = useState<Values>(() => defaults(isFn ? schema() : schema))
  const set = useCallback((patch: Values) => setValues((v) => ({ ...v, ...patch })), [])
  return isFn ? [values, set] : values
}

export function useCreateStore() {
  return useMemo(() => ({}), [])
}
