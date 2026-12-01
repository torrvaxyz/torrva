/*
 * "How a ticket is made" as an isometric stack (the reference's block diagram, redrawn for Torrva's read path): a Chainlink round,
 * the Uniswap v3 pools, the gas price and L1 part, the lens, and the printed ticket. Pure SVG; blocks drop in one by one.
 */

const W = 34; // half width of a block's top face
const H = 17; // half height of the top face

function Block({ x, y, h, label, active, i }: { x: number; y: number; h: number; label: string; active?: boolean; i: number }) {
  const top = `${x},${y - h - H} ${x + W},${y - h} ${x},${y - h + H} ${x - W},${y - h}`;
  const left = `${x - W},${y - h} ${x},${y - h + H} ${x},${y + H} ${x - W},${y}`;
  const right = `${x + W},${y - h} ${x},${y - h + H} ${x},${y + H} ${x + W},${y}`;
  const fill = active ? "#94fde3" : "#2f5a52";
  return (
    <g className="blk" style={{ ["--i" as string]: String(i) }}>
      <polygon points={left} fill={active ? "#6fe3c8" : "#24453f"} opacity={active ? 1 : 0.9} />
      <polygon points={right} fill={active ? "#4fc9ad" : "#1c3833"} opacity={active ? 1 : 0.9} />
      <polygon points={top} fill={fill} opacity={active ? 1 : 0.85} />
      <text x={x - W / 2 - 2} y={y - h / 2 + 10} fontSize="10" fill={active ? "#07140f" : "#cfe9e2"} transform={`rotate(-90 ${x - W / 2 - 2} ${y - h / 2 + 10})`} fontFamily="var(--font-mono)">
        {label}
      </text>
    </g>
  );
}

export function Pipeline() {
  return (
    <svg viewBox="0 0 520 360" className="h-auto w-full" role="img" aria-label="Chainlink round, Uniswap v3 pools, gas, the lens, then the ticket" data-blocks>
      <defs>
        <linearGradient id="plat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1b2b28" />
          <stop offset="1" stopColor="#121a19" />
        </linearGradient>
      </defs>
      <polygon points="260,110 470,215 260,320 50,215" fill="url(#plat)" stroke="rgba(148,253,227,.18)" />
      <polygon points="50,215 260,320 260,340 50,235" fill="#0f1716" />
      <polygon points="470,215 260,320 260,340 470,235" fill="#0c1312" />
      <text x="118" y="262" fontSize="10" fill="#5f7c76" transform="rotate(27 118 262)" fontFamily="var(--font-mono)">
        Robinhood Chain · one block
      </text>
      <Block x={215} y={182} h={110} label="Pools" i={1} />
      <Block x={345} y={182} h={130} label="Lens" i={3} />
      <Block x={150} y={215} h={70} label="Feed" i={0} />
      <Block x={280} y={215} h={60} label="Gas" i={2} />
      <Block x={330} y={262} h={85} label="Ticket" active i={4} />
    </svg>
  );
}
