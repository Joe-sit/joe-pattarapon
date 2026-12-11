/**
 * JOE wordmark — พอร์ตจาก Logo.tsx ของ repo joe-pattarapon
 * (mask ตัดมุม J กับช่องใน E) · น้ำหนักเส้นปรับให้เท่ากัน (Joe 2026-12-07 "J หนาสุด e บางมาก"):
 * J บางลง (ช่องตะขอกว้าง 24 · ก้าน 26) · e หนาขึ้น (แท่งนอน 16 → 20 · ช่องใน 10) — ตรงกับโลโก้แถบใน Portfolio2026FinalPage
 */
export function Logo({ width = 74, height = 26, color = '#F5501E', className }) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="-10 -10 259 104"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Joe"
    >
      <defs>
        <mask id="nav-j-mask">
          <rect x="-10" y="-10" width="259" height="104" fill="white" />
          <path d="M31 30H55V48A12 12 0 0 1 31 48Z" fill="black" />
          {/* ตัดเลยขอบตัว J ถึงขอบ viewBox — ที่ −1 จอ DPR 1 เหลือเส้นจางรอบมุม */}
          <rect x="-10" y="-10" width="42" height="41" fill="black" />
        </mask>
        <mask id="nav-e-mask">
          <rect x="-10" y="-10" width="259" height="104" fill="white" />
          <rect x="185" y="22" width="31" height="10" rx="5" fill="black" />
          <path d="M190 51H239V61H190A5 5 0 0 1 190 51Z" fill="black" />
        </mask>
      </defs>
      {/* J */}
      <path
        d="M0 0H81V43.5C81 65.8675 62.8675 84 40.5 84V84C18.1325 84 0 65.8675 0 43.5V0Z"
        fill={color}
        mask="url(#nav-j-mask)"
      />
      {/* O — กลีบสี่แฉก */}
      <ellipse cx="117.717" cy="62.9484" rx="15.1684" ry="18.4624" transform="rotate(59.365 117.717 62.9484)" fill={color} />
      <ellipse cx="126.342" cy="20.4592" rx="15.1684" ry="18.4624" transform="rotate(59.365 126.342 20.4592)" fill={color} />
      <ellipse cx="99.732" cy="41.2846" rx="14.1752" ry="19.4078" transform="rotate(28.5804 99.732 41.2846)" fill={color} />
      <ellipse cx="144.851" cy="41.4516" rx="14.1752" ry="19.4078" transform="rotate(28.5804 144.851 41.4516)" fill={color} />
      {/* E */}
      <path d="M174 2H232V81H174V61H162V22H174Z" fill={color} mask="url(#nav-e-mask)" />
      <rect x="231" y="10" width="8" height="31.5" fill={color} />
    </svg>
  )
}
