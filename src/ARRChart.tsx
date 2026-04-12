import React from 'react';
import { useCurrentFrame, useVideoConfig, interpolate, spring, Easing } from 'remotion';

// ─── Data ─────────────────────────────────────────────────────────────────────
// OpenAI (green) — gradual growth with a plateau in 2023
const OPENAI_DATA: [number, number][] = [
  [2022.0, 0.10],
  [2022.2, 0.20],
  [2022.5, 0.50],
  [2022.8, 0.90],
  [2023.0, 1.30],
  [2023.2, 1.40], // plateau begins
  [2023.5, 1.60],
  [2023.8, 1.70], // plateau ends
  [2024.0, 2.00],
  [2024.2, 2.80],
  [2024.5, 4.00],
  [2024.8, 6.00],
  [2025.0, 8.00],
  [2025.2, 11.00],
  [2025.5, 16.00],
  [2025.8, 20.00],
  [2026.0, 24.00],
];

// Anthropic (orange) — explosive hockey-stick growth overtaking OpenAI
const ANTHROPIC_DATA: [number, number][] = [
  [2022.0, 0.02],
  [2022.2, 0.03],
  [2022.5, 0.05],
  [2022.8, 0.08],
  [2023.0, 0.12],
  [2023.2, 0.18],
  [2023.5, 0.30],
  [2023.8, 0.45],
  [2024.0, 0.70],
  [2024.2, 1.50],
  [2024.5, 3.00],
  [2024.8, 5.50],
  [2025.0, 8.50],
  [2025.2, 13.50],
  [2025.5, 20.00],
  [2025.8, 25.50],
  [2026.0, 30.00],
];

// ─── Layout constants ─────────────────────────────────────────────────────────
const W = 1920;
const H = 1080;
const PAD = { top: 150, right: 210, bottom: 130, left: 80 };
const CW = W - PAD.left - PAD.right; // 1630
const CH = H - PAD.top - PAD.bottom; // 800

const X_MIN = 2022;
const X_MAX = 2026;
const Y_MAX = 35;

const toX = (d: number): number => ((d - X_MIN) / (X_MAX - X_MIN)) * CW;
const toY = (v: number): number => CH - (v / Y_MAX) * CH;

// ─── Smooth curve: Catmull-Rom → Cubic Bezier ────────────────────────────────
function smoothCurve(points: [number, number][], tension = 0.38): string {
  if (points.length < 2) return '';
  let path = `M ${points[0][0].toFixed(2)} ${points[0][1].toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = i > 0 ? points[i - 1] : points[0];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = i < points.length - 2 ? points[i + 2] : points[points.length - 1];
    const cp1x = p1[0] + (p2[0] - p0[0]) * tension;
    const cp1y = p1[1] + (p2[1] - p0[1]) * tension;
    const cp2x = p2[0] - (p3[0] - p1[0]) * tension;
    const cp2y = p2[1] - (p3[1] - p1[1]) * tension;
    path += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
  }
  return path;
}

// Pre-compute paths in chart-space coordinates
const OPENAI_PATH = smoothCurve(OPENAI_DATA.map(([d, v]): [number, number] => [toX(d), toY(v)]));
const ANTHROPIC_PATH = smoothCurve(ANTHROPIC_DATA.map(([d, v]): [number, number] => [toX(d), toY(v)]));

const GRID_VALUES = [0, 5, 10, 15, 20, 25, 30, 35];
const YEARS = [2022, 2023, 2024, 2025, 2026];

const OPENAI_COLOR = '#00cc7a';
const ANTHROPIC_COLOR = '#ff5500';
const BG_COLOR = '#0a0a0f';
const GRID_COLOR = '#1c1c28';

// ─── Component ────────────────────────────────────────────────────────────────
export const ARRChart: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  // Title & chrome fade-in
  const titleOpacity = spring({ frame, fps, config: { damping: 28, stiffness: 100 }, from: 0, to: 1 });

  // Line reveal sweeps left → right over most of the video
  const lineProgress = interpolate(
    frame,
    [15, durationInFrames - 35],
    [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) },
  );

  // End labels spring in at the last second
  const labelProgress = spring({
    frame: Math.max(0, frame - (durationInFrames - 35)),
    fps,
    config: { damping: 14, stiffness: 180 },
    from: 0,
    to: 1,
  });

  const revealWidth = lineProgress * CW + 4;

  // End-point positions
  const endX = toX(2026);
  const openaiEndY = toY(24);
  const anthropicEndY = toY(30);

  return (
    <div
      style={{
        width: W,
        height: H,
        background: BG_COLOR,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <svg width={W} height={H} style={{ display: 'block' }}>
        <defs>
          {/* Clip rect that sweeps from left to right to reveal the lines */}
          <clipPath id="chart-clip">
            <rect x={0} y={-20} width={revealWidth} height={CH + 40} />
          </clipPath>

          {/* Subtle glow for each line */}
          <filter id="glow-green" x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="glow-orange" x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* ── Title ── */}
        <text
          x={PAD.left}
          y={72}
          fill="white"
          fontSize={42}
          fontWeight={700}
          fontFamily="Arial, sans-serif"
          opacity={titleOpacity}
        >
          OpenAI vs Anthropic — ARR
        </text>
        <text
          x={PAD.left}
          y={108}
          fill="#555"
          fontSize={22}
          fontFamily="Arial, sans-serif"
          opacity={titleOpacity}
        >
          Annualized Revenue Run Rate · 2022–2026
        </text>

        {/* ── Chart group (shifted to chart origin) ── */}
        <g transform={`translate(${PAD.left}, ${PAD.top})`}>

          {/* Horizontal grid lines */}
          {GRID_VALUES.map(v => (
            <line
              key={v}
              x1={0} y1={toY(v)}
              x2={CW} y2={toY(v)}
              stroke={GRID_COLOR}
              strokeWidth={1}
              opacity={titleOpacity}
            />
          ))}

          {/* Vertical grid lines at each year */}
          {YEARS.map(yr => (
            <line
              key={yr}
              x1={toX(yr)} y1={0}
              x2={toX(yr)} y2={CH}
              stroke={GRID_COLOR}
              strokeWidth={1}
              opacity={titleOpacity}
            />
          ))}

          {/* Year labels */}
          {YEARS.map(yr => (
            <text
              key={yr}
              x={toX(yr)}
              y={CH + 46}
              fill="#444"
              fontSize={20}
              textAnchor="middle"
              fontFamily="Arial, sans-serif"
              opacity={titleOpacity}
            >
              {yr}
            </text>
          ))}

          {/* ── OpenAI line (green) ── */}
          <path
            d={OPENAI_PATH}
            fill="none"
            stroke={OPENAI_COLOR}
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            clipPath="url(#chart-clip)"
            filter="url(#glow-green)"
          />

          {/* ── Anthropic line (orange) ── */}
          <path
            d={ANTHROPIC_PATH}
            fill="none"
            stroke={ANTHROPIC_COLOR}
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            clipPath="url(#chart-clip)"
            filter="url(#glow-orange)"
          />

          {/* ── OpenAI end dot + label ── */}
          <circle
            cx={endX}
            cy={openaiEndY}
            r={10 * labelProgress}
            fill={OPENAI_COLOR}
            opacity={labelProgress}
          />
          <text
            x={endX + 22}
            y={openaiEndY + 11}
            fill={OPENAI_COLOR}
            fontSize={34}
            fontWeight={700}
            fontFamily="Arial, sans-serif"
            opacity={labelProgress}
          >
            $24.0B
          </text>

          {/* ── Anthropic end dot + label ── */}
          <circle
            cx={endX}
            cy={anthropicEndY}
            r={10 * labelProgress}
            fill={ANTHROPIC_COLOR}
            opacity={labelProgress}
          />
          <text
            x={endX + 22}
            y={anthropicEndY + 11}
            fill={ANTHROPIC_COLOR}
            fontSize={34}
            fontWeight={700}
            fontFamily="Arial, sans-serif"
            opacity={labelProgress}
          >
            $30.0B
          </text>
        </g>

        {/* ── Legend (bottom-left) ── */}
        <g
          transform={`translate(${PAD.left}, ${H - 52})`}
          opacity={titleOpacity}
          fontFamily="Arial, sans-serif"
          fontSize={18}
        >
          <line x1={0} y1={0} x2={32} y2={0} stroke={OPENAI_COLOR} strokeWidth={3} />
          <circle cx={32} cy={0} r={5} fill={OPENAI_COLOR} />
          <text x={46} y={6} fill={OPENAI_COLOR}>OpenAI</text>

          <line x1={150} y1={0} x2={182} y2={0} stroke={ANTHROPIC_COLOR} strokeWidth={3} />
          <circle cx={182} cy={0} r={5} fill={ANTHROPIC_COLOR} />
          <text x={196} y={6} fill={ANTHROPIC_COLOR}>Anthropic</text>
        </g>

        {/* ── "ASSET VS. TIME" watermark (bottom-right) ── */}
        <text
          x={W - PAD.right + 20}
          y={H - 46}
          fill="#2a2a3a"
          fontSize={16}
          fontFamily="Arial, sans-serif"
          textAnchor="end"
          letterSpacing={2}
          opacity={titleOpacity}
        >
          ASSET VS. TIME
        </text>
      </svg>
    </div>
  );
};
