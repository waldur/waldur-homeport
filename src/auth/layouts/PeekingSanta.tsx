const Eye = ({ x }: { x: number }) => (
  <g
    className="christmas-blink"
    style={{ transformOrigin: `${x}px 68px`, animationDelay: '-1s' }}
  >
    <circle cx={x} cy="68" r="3.4" fill="#2b2b2b" />
    <circle cx={x + 1} cy="67" r="1.1" fill="#fff" />
  </g>
);

export const PeekingSanta = () => (
  <svg
    className="christmas-peeking-santa"
    viewBox="0 0 150 118"
    aria-hidden="true"
  >
    {/* Cut off at the snow on the card, which only the mittens hold on to */}
    <svg width="190" height="101">
      <g className="christmas-peek">
        <g className="christmas-wave">
          <path d="M125 118 V200" stroke="#d42f2f" strokeWidth="17" />
          <rect x="113" y="113" width="24" height="11" rx="5.5" fill="#fff" />
        </g>
        <g className="christmas-head-tilt">
          <path
            d="M36 110 C32 70 48 48 75 48 C102 48 118 70 114 110 V140 H36 Z"
            fill="#fff"
          />
          <ellipse cx="75" cy="68" rx="27" ry="22" fill="#f7c9a9" />
          <path
            d="M44 50 C48 20 72 4 98 12 C108 16 112 26 108 40 L106 50 Z"
            fill="#d42f2f"
          />
          <g className="christmas-hat-tip christmas-hat-tip-peeking">
            <path
              d="M92 11 C116 16 124 34 127 48 C116 38 108 37 100 40 Z"
              fill="#d42f2f"
            />
            <circle cx="126" cy="52" r="8" fill="#fff" />
          </g>
          <rect x="38" y="44" width="74" height="14" rx="7" fill="#fff" />
          <g className="christmas-gaze">
            <Eye x={65} />
            <g className="christmas-wink">
              <Eye x={85} />
            </g>
          </g>
          <circle cx="57" cy="76" r="4.5" fill="#f09a8a" />
          <circle cx="93" cy="76" r="4.5" fill="#f09a8a" />
          <path
            d="M48 80 Q62 78 75 84 Q88 78 102 80 Q104 100 75 108 Q46 100 48 80 Z"
            fill="#fff"
          />
          <path
            d="M75 82 Q62 76 52 88 Q66 94 75 86 Q84 94 98 88 Q88 76 75 82 Z"
            fill="#dfe7ee"
          />
          <path d="M68 92 Q75 99 82 92 Z" fill="#b8433a" />
          <circle cx="75" cy="77" r="5" fill="#ee8f7d" />
        </g>
      </g>
    </svg>
    <g className="christmas-peek" fill="#237d5a">
      <rect x="12" y="96" width="26" height="22" rx="10" />
      <g className="christmas-wave">
        <rect x="112" y="94" width="26" height="24" rx="11" />
        <rect x="105" y="103" width="16" height="10" rx="5" />
      </g>
    </g>
  </svg>
);
