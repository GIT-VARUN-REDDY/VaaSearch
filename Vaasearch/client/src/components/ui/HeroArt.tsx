/** Original illustration: tower, apartment blocks and a modern villa at dusk. Colours come from theme tokens. */
export default function HeroArt() {
  const blocks = [
    { x: 34, y: 238, w: 62, h: 170 }, { x: 104, y: 206, w: 58, h: 202 },
    { x: 346, y: 226, w: 64, h: 182 }, { x: 418, y: 262, w: 70, h: 146 },
  ];
  return (
    <svg viewBox="0 0 520 468" role="img" aria-label="Illustration of a glass tower, apartment blocks and a modern villa at dusk">
      <defs>
        <linearGradient id="art-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--art-sky-a)" /><stop offset="1" stopColor="var(--art-sky-b)" />
        </linearGradient>
        <radialGradient id="art-glow">
          <stop offset="0" stopColor="var(--art-sun)" stopOpacity="0.9" /><stop offset="1" stopColor="var(--art-sun)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="art-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--art-tower-2)" /><stop offset="1" stopColor="var(--art-tower)" />
        </linearGradient>
        <pattern id="art-win" width="14" height="16" patternUnits="userSpaceOnUse">
          <rect x="3" y="4" width="7" height="8" rx="1.5" fill="var(--art-window)" opacity="0.5" />
        </pattern>
        <pattern id="art-floors" width="12" height="14" patternUnits="userSpaceOnUse">
          <path d="M0 13.5H12" stroke="#fff" strokeOpacity="0.32" /><path d="M6 0V14" stroke="#fff" strokeOpacity="0.16" />
        </pattern>
        <linearGradient id="art-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--art-ground)" stopOpacity="0" /><stop offset="1" stopColor="var(--art-ground)" />
        </linearGradient>
        <clipPath id="art-clip"><rect width="520" height="468" rx="20" /></clipPath>
      </defs>
      <g clipPath="url(#art-clip)">
        <rect width="520" height="468" fill="url(#art-sky)" />
        <circle cx="392" cy="120" r="120" fill="url(#art-glow)" />
        <circle cx="392" cy="120" r="32" fill="var(--art-sun)" />
        <g fill="var(--art-far)" opacity="0.55">
          <rect x="10" y="290" width="40" height="120" /><rect x="58" y="268" width="34" height="140" /><rect x="150" y="280" width="44" height="130" />
          <rect x="330" y="296" width="36" height="114" /><rect x="470" y="300" width="50" height="110" />
        </g>
        {blocks.map((b) => (
          <g key={b.x}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="var(--art-mid)" />
            <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="url(#art-win)" />
          </g>
        ))}
        <path d="M228 410V132l48-42 48 42v278z" fill="url(#art-glass)" />
        <path d="M228 410V132l48-42 48 42v278z" fill="url(#art-floors)" />
        <path d="M276 90V48" stroke="var(--art-tower)" strokeWidth="3" strokeLinecap="round" />
        <path d="M252 140h48M252 190h48" stroke="#fff" strokeOpacity="0.25" strokeWidth="2" />
        <rect y="400" width="520" height="68" fill="var(--art-ground)" />
        <rect y="360" width="520" height="40" fill="url(#art-fade)" />
        <rect x="318" y="342" width="168" height="12" rx="3" fill="var(--art-slab)" />
        <rect x="330" y="354" width="144" height="56" fill="var(--art-villa)" />
        <rect x="344" y="364" width="74" height="46" fill="var(--art-window)" />
        <path d="M381 364v46" stroke="var(--art-villa)" strokeWidth="2" opacity="0.7" />
        <rect x="432" y="370" width="30" height="40" fill="var(--art-slab)" opacity="0.88" />
        <g stroke="var(--art-tower-2)" strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round">
          <path d="M240 428h72M250 440h52M262 452h30" /><path d="M340 428h120M356 440h90" />
        </g>
      </g>
    </svg>
  );
}
