const COAT = '#b98556';
const COAT_SHADED = '#94673f';
const COAT_LIGHT = '#dcb88c';

const Leg = ({
  x,
  phase,
  far,
  paws,
}: {
  x: number;
  phase: number;
  far?: boolean;
  paws?: boolean;
}) => {
  const color = far ? COAT_SHADED : COAT;
  // Only the running cycle is shifted, not the parked one listed after it
  const animationDelay = `${phase}s, 0s`;
  return (
    <g
      className={paws ? 'christmas-hip christmas-hip-paws' : 'christmas-hip'}
      style={{ transformOrigin: `${x}px 130px`, animationDelay }}
    >
      <path d={`M${x} 128 V148`} stroke={color} strokeWidth="8" />
      <g
        className={
          paws ? 'christmas-knee christmas-knee-paws' : 'christmas-knee'
        }
        style={{ transformOrigin: `${x}px 148px`, animationDelay }}
      >
        <path d={`M${x} 148 V162`} stroke={color} strokeWidth="5.5" />
        <path d={`M${x} 163 V167`} stroke="#4a3226" strokeWidth="6.5" />
      </g>
    </g>
  );
};

export const ChristmasReindeer = ({
  ahead,
  phase,
  lead,
}: {
  /** Px in front of the sleigh. */
  ahead: number;
  /** Seconds the running cycle is shifted by, so that they are not in step. */
  phase: number;
  lead?: boolean;
}) => (
  <svg
    className="christmas-team christmas-team-reindeer"
    data-ahead={ahead}
    width="109"
    height="105"
    viewBox="0 40 135 130"
  >
    <g
      className="christmas-reindeer"
      style={{ animationDelay: `${phase}s, 0s` }}
      strokeLinecap="round"
      fill="none"
    >
      <Leg x={30} phase={phase - 0.09} far />
      <Leg x={80} phase={phase - 0.4} far />
      <ellipse
        className="christmas-tail"
        cx="12"
        cy="112"
        rx="8"
        ry="6"
        fill="#fff"
      />
      <ellipse cx="50" cy="122" rx="38" ry="19" fill={COAT} />
      <ellipse cx="50" cy="133" rx="27" ry="7" fill={COAT_LIGHT} />
      <Leg x={22} phase={phase} />
      <Leg x={72} phase={phase - 0.31} paws />
      <path
        d="M34 104 Q50 100 64 104 L67 126 Q50 131 32 126 Z"
        fill="#c22c2c"
        stroke="#ffd34d"
        strokeWidth="2.5"
      />
      <g className="christmas-head" style={{ animationDelay: `${phase}s, 0s` }}>
        <path
          d="M96 78 C92 66 82 62 80 50 M88 64 L74 60 M104 78 C108 66 104 58 110 48 M106 62 L118 58"
          stroke="#e8cfa8"
          strokeWidth="4"
        />
        <path d="M76 116 L96 90" stroke={COAT} strokeWidth="17" />
        <path
          className="christmas-ear"
          d="M95 81 Q80 78 78 70 Q90 68 97 77 Z"
          fill={COAT_SHADED}
        />
        <ellipse
          cx="106"
          cy="88"
          rx="19"
          ry="11"
          fill={COAT}
          transform="rotate(12 106 88)"
        />
        <ellipse cx="117" cy="93" rx="8" ry="6" fill={COAT_LIGHT} />
        <g
          className="christmas-blink"
          style={{ transformOrigin: '104px 84px', animationDelay: `${phase}s` }}
        >
          <circle cx="104" cy="84" r="3" fill="#2b2b2b" />
          <circle cx="105" cy="83" r="1" fill="#fff" />
        </g>
        {lead && (
          <>
            {/* A gradient, as Safari does not blur parts of an SVG */}
            <radialGradient id="christmas-nose-glow">
              <stop stopColor="#ff3b30" />
              <stop offset="1" stopColor="#ff3b30" stopOpacity="0" />
            </radialGradient>
            <circle
              className="christmas-nose-glow"
              cx="124"
              cy="91"
              r="22"
              fill="url(#christmas-nose-glow)"
            />
          </>
        )}
        <circle cx="124" cy="91" r="5" fill={lead ? '#ff3b30' : '#2b2b2b'} />
        <path d="M80 98 L92 110" stroke="#d42f2f" strokeWidth="6" />
        <g className="christmas-bell">
          <circle cx="90" cy="117" r="5" fill="#ffd34d" stroke="#b98a12" />
          <circle cx="90" cy="120" r="1.4" fill="#5b4300" />
        </g>
        {lead && (
          <g className="christmas-breath" fill="#fff">
            <circle className="christmas-puff" cx="132" cy="98" r="5" />
            <circle
              className="christmas-puff"
              cx="135"
              cy="95"
              r="4"
              style={{ animationDelay: '-0.35s' }}
            />
          </g>
        )}
      </g>
    </g>
  </svg>
);
