// 麻雀牌面（SVG 手繪，唔使外部圖片）
import type { Tile } from '@/lib/mahjong';

interface P {
  x: number;
  y: number;
}
const C = (x: number, y: number): P => ({ x, y });

// 各款圓圈／竹枝排列（60×80 畫布）
function layout(n: number): P[] {
  switch (n) {
    case 1: return [C(30, 40)];
    case 2: return [C(30, 24), C(30, 56)];
    case 3: return [C(17, 20), C(30, 40), C(43, 60)];
    case 4: return [C(19, 24), C(41, 24), C(19, 56), C(41, 56)];
    case 5: return [C(19, 22), C(41, 22), C(30, 40), C(19, 58), C(41, 58)];
    case 6: return [C(19, 18), C(41, 18), C(19, 40), C(41, 40), C(19, 62), C(41, 62)];
    case 7: return [C(30, 13), C(19, 30), C(41, 30), C(19, 48), C(41, 48), C(19, 66), C(41, 66)];
    case 8: return [C(19, 14), C(41, 14), C(19, 32), C(41, 32), C(19, 50), C(41, 50), C(19, 68), C(41, 68)];
    case 9: return [C(14, 18), C(30, 18), C(46, 18), C(14, 40), C(30, 40), C(46, 40), C(14, 62), C(30, 62), C(46, 62)];
    default: return [];
  }
}

const DOT_COLORS = ['#1a7a4a', '#2c4f9e', '#b03a2e'];

function Circles({ n }: { n: number }) {
  const pts = layout(n);
  if (n === 1) {
    return (
      <g>
        <circle cx={30} cy={40} r={17} fill="#fdf6e3" stroke="#1a7a4a" strokeWidth={3} />
        <circle cx={30} cy={40} r={11} fill="none" stroke="#2c4f9e" strokeWidth={2.5} />
        <circle cx={30} cy={40} r={5.5} fill="#b03a2e" />
      </g>
    );
  }
  const r = n <= 4 ? 8 : n <= 6 ? 7 : 6;
  return (
    <g>
      {pts.map((p, i) => {
        const col = DOT_COLORS[i % 3];
        return (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={r} fill="#fdf6e3" stroke={col} strokeWidth={2} />
            <circle cx={p.x} cy={p.y} r={r * 0.38} fill={col} />
          </g>
        );
      })}
    </g>
  );
}

function Bamboo({ x, y, big, color }: { x: number; y: number; big?: boolean; color: string }) {
  const h = big ? 46 : 15;
  const w = big ? 9 : 5.5;
  return (
    <g>
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={w / 2.5} fill={color} />
      <rect x={x - w / 2} y={y - 1.2} width={w} height={2.4} fill="#fdf6e3" opacity={0.75} />
    </g>
  );
}

function Bamboos({ n }: { n: number }) {
  if (n === 1) {
    return (
      <g>
        <Bamboo x={30} y={40} big color="#1a7a4a" />
        <Bamboo x={21} y={46} color="#2c4f9e" />
        <Bamboo x={39} y={46} color="#b03a2e" />
      </g>
    );
  }
  const pts = layout(n);
  return (
    <g>
      {pts.map((p, i) => (
        <Bamboo key={i} x={p.x} y={p.y} color={i % 3 === 1 ? '#2c4f9e' : '#1a7a4a'} />
      ))}
    </g>
  );
}

const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];

export default function TileFace({ t, w = 36 }: { t: Tile; w?: number }) {
  const h = (w * 80) / 60;
  let body: React.ReactNode = null;
  if (t < 9) body = <Circles n={t + 1} />;
  else if (t < 18) body = <Bamboos n={t - 8} />;
  else if (t < 27) {
    const n = t - 17;
    body = (
      <g fontFamily="'Noto Serif TC','Songti TC',serif" textAnchor="middle">
        <text x={30} y={28} fontSize={21} fill="#1d3b30" fontWeight={600}>
          {CN_NUM[n - 1]}
        </text>
        <text x={30} y={60} fontSize={29} fill="#b03a2e" fontWeight={700}>
          萬
        </text>
      </g>
    );
  } else {
    const honors = ['東', '南', '西', '北', '中', '發', '白'];
    const name = honors[t - 27];
    body =
      name === '白' ? (
        <rect x={16} y={16} width={28} height={48} rx={3} fill="none" stroke="#2c4f9e" strokeWidth={3.5} />
      ) : (
        <text
          x={30}
          y={42}
          fontSize={36}
          fontWeight={700}
          textAnchor="middle"
          dominantBaseline="central"
          fontFamily="'Noto Serif TC','Songti TC',serif"
          fill={name === '中' ? '#b03a2e' : name === '發' ? '#1a7a4a' : '#1d3b30'}
        >
          {name}
        </text>
      );
  }
  return (
    <svg width={w} height={h} viewBox="0 0 60 80" aria-hidden="true">
      <rect x={1.5} y={1.5} width={57} height={77} rx={7} fill="#f7f0dc" stroke="#c9bfa4" strokeWidth={1.5} />
      <rect x={1.5} y={70} width={57} height={8.5} rx={4} fill="#e3d7b8" />
      {body}
    </svg>
  );
}
