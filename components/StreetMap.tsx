/** Carte décorative (rues, parc, mer) pour l'écran d'accueil : pas de chargement réseau, pas de GPS. */
export function StreetMap({ className = "" }: { className?: string }) {
  const xs = [0, 70, 170, 290, 390];
  const ys = [0, 90, 200, 330, 440, 600];
  const blocks: { x: number; y: number; w: number; h: number }[] = [];
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 5; j++) blocks.push({ x: xs[i] + 9, y: ys[j] + 9, w: xs[i + 1] - xs[i] - 18, h: ys[j + 1] - ys[j] - 18 });
  const pins = [
    [250, 190],
    [95, 330],
    [315, 400],
  ];
  return (
    <svg viewBox="0 0 390 600" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <rect width="390" height="600" fill="#ffffff" />
      {blocks.map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx="7" fill="#e7ede1" />
      ))}
      <path d="M270 0H390V110C350 100 310 70 270 0Z" fill="#cbe1e9" />
      <rect x="186" y="214" width="84" height="102" rx="14" fill="#d5e8ce" />
      <path d="M-10 540 L400 120" stroke="#eadfb8" strokeWidth="18" fill="none" />
      <path d="M-10 540 L400 120" stroke="#fbeec0" strokeWidth="12" fill="none" />
      {pins.map(([x, y]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
          <circle r="21" fill="#000" opacity=".12" cy="3" />
          <circle r="19" fill="#f5b617" stroke="#fff" strokeWidth="3" />
          <g transform="translate(-10 -10) scale(.84)" fill="none" stroke="#3a2a00" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 14l1.6-4.6A2 2 0 0 1 8.5 8h7a2 2 0 0 1 1.9 1.4L19 14" />
            <rect x="4" y="14" width="16" height="4.5" rx="1.6" />
          </g>
        </g>
      ))}
      <circle cx="165" cy="285" r="34" fill="#1e8a52" opacity=".16" />
      <circle cx="165" cy="285" r="11" fill="#fff" />
      <circle cx="165" cy="285" r="8" fill="#1e8a52" />
    </svg>
  );
}
