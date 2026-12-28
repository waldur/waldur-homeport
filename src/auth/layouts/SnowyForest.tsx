const HEIGHT_VARIATION = [1, 0.72, 0.9, 0.62, 1.12, 0.8, 0.68];

interface Hill {
  left: number;
  control: number;
  middle: number;
  right: number;
}

const BACK_HILL: Hill = { left: 184, control: 160, middle: 186, right: 178 };
const FRONT_HILL: Hill = { left: 224, control: 204, middle: 230, right: 220 };

const hillPath = ({ left, control, middle, right }: Hill) =>
  `M0 ${left} Q360 ${control} 720 ${middle} T1440 ${right} V260 H0 Z`;

/** The control points are evenly spaced, so x maps linearly to the curve's t. */
const groundAt = ({ left, control, middle, right }: Hill, x: number) => {
  const [from, bend, to] =
    x < 720 ? [left, control, middle] : [middle, 2 * middle - control, right];
  const t = (x % 720) / 720;
  return (1 - t) ** 2 * from + 2 * t * (1 - t) * bend + t ** 2 * to;
};

const plantRow = (count: number, hill: Hill, scale: number) =>
  Array.from({ length: count }, (_, i) => {
    const x = ((i + 0.5) * 1440) / count + ((i * 37) % 23) - 11;
    return {
      x,
      y: groundAt(hill, x),
      scale: scale * HEIGHT_VARIATION[i % HEIGHT_VARIATION.length],
    };
  });

const BACK_ROW = plantRow(26, BACK_HILL, 0.6);
const FRONT_ROW = plantRow(15, FRONT_HILL, 0.95);

const Tree = ({
  x,
  y,
  scale,
  className,
}: {
  x: number;
  y: number;
  scale: number;
  className: string;
}) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <rect x="-6" y="-16" width="12" height="20" fill="#4a3226" />
    <path
      d="M0 -100 L52 -14 Q0 2 -52 -14 Z M0 -138 L40 -62 Q0 -48 -40 -62 Z M0 -172 L28 -106 Q0 -94 -28 -106 Z"
      className={className}
    />
    <path
      d="M0 -172 L17 -132 Q8 -140 0 -130 Q-8 -140 -17 -132 Z M-40 -62 L-29 -83 Q-14 -72 -4 -80 Q14 -70 29 -83 L40 -62 Q20 -68 0 -60 Q-20 -68 -40 -62 Z M-52 -14 L-38 -37 Q-18 -26 -2 -35 Q18 -25 38 -37 L52 -14 Q26 -22 0 -12 Q-26 -22 -52 -14 Z"
      className="christmas-snow-front"
    />
  </g>
);

/** On top of the biggest trees. */
const TreeStar = ({ x, y, scale }: { x: number; y: number; scale: number }) => (
  <g
    transform={`translate(${x} ${y}) scale(${scale})`}
    className="christmas-tree-star"
  >
    <circle cy="-174" r="38" fill="url(#christmas-star-glow)" />
    <path d="M0 -194 L5 -181 L19 -180 L8 -171 L12 -157 L0 -165 L-12 -157 L-8 -171 L-19 -180 L-5 -181 Z" />
  </g>
);

const LIGHT_COLORS = ['#ffd34d', '#ff6b5e', '#7cc4ff'];

/** On the green of a tree, clear of the snow on its branches. */
const LIGHTS = [
  [-7, -115],
  [9, -110],
  [-15, -90],
  [14, -92],
  [-24, -45],
  [2, -42],
  [25, -46],
];

/** Every other light of the front trees, so that two of these can alternate. */
const TreeLights = ({ turn }: { turn: 0 | 1 }) => (
  <svg
    className="christmas-forest christmas-lights"
    style={{ animationDelay: `${turn * -2}s` }}
    viewBox="0 0 1440 260"
    preserveAspectRatio="xMidYMax slice"
    aria-hidden="true"
  >
    {FRONT_ROW.map(({ x, y, scale }, tree) => (
      <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
        {LIGHTS.map(([cx, cy], i) =>
          (tree + i) % 2 === turn ? (
            <g key={i} fill={LIGHT_COLORS[(tree + i) % LIGHT_COLORS.length]}>
              <circle cx={cx} cy={cy} r="7" opacity="0.25" />
              <circle cx={cx} cy={cy} r="2.8" />
            </g>
          ) : null,
        )}
      </g>
    ))}
  </svg>
);

export const SnowyForest = () => (
  <>
    <svg
      className="christmas-forest"
      viewBox="0 0 1440 260"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      {BACK_ROW.map((tree) => (
        <Tree key={tree.x} {...tree} className="christmas-tree-back" />
      ))}
      <path d={hillPath(BACK_HILL)} className="christmas-snow-back" />
      {FRONT_ROW.map((tree) => (
        <Tree key={tree.x} {...tree} className="christmas-tree-front" />
      ))}
      <defs>
        <radialGradient id="christmas-star-glow">
          <stop offset="0" stopColor="#ffd34d" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffd34d" stopOpacity="0" />
        </radialGradient>
      </defs>
      {FRONT_ROW.filter(({ scale }) => scale >= 0.95).map((tree) => (
        <TreeStar key={tree.x} {...tree} />
      ))}
      <path d={hillPath(FRONT_HILL)} className="christmas-snow-front" />
    </svg>
    <TreeLights turn={0} />
    <TreeLights turn={1} />
  </>
);
