import { ReactNode, useLayoutEffect, useRef } from 'react';

import { FlightName, FLIGHTS, startFlight } from './christmasFlight';
import { ChristmasReindeer } from './ChristmasReindeer';

const Gift = ({
  origin,
  delay,
  children,
}: {
  origin: string;
  delay: number;
  children: ReactNode;
}) => (
  <g
    className="christmas-gift"
    style={{ transformOrigin: origin, animationDelay: `${delay}s` }}
  >
    {children}
  </g>
);

const Gifts = () => (
  <>
    <Gift origin="17px 134px" delay={0}>
      <rect x="0" y="84" width="34" height="50" rx="3" fill="#3f8fd2" />
      <path d="M17 84 V134 M0 104 H34" stroke="#fff" strokeWidth="5" />
      <path
        d="M17 84 q-14 -16 -15 -3 q4 6 15 3 q14 -16 15 -3 q-4 6 -15 3"
        fill="#fff"
      />
    </Gift>
    <Gift origin="46px 136px" delay={-0.2}>
      <rect x="30" y="98" width="32" height="38" rx="3" fill="#ffd34d" />
      <path d="M46 98 V136 M30 114 H62" stroke="#d42f2f" strokeWidth="5" />
    </Gift>
    <Gift origin="41px 98px" delay={-0.12}>
      <rect x="26" y="70" width="30" height="28" rx="3" fill="#8e5bd0" />
      <path d="M41 70 V98 M26 84 H56" stroke="#ffd34d" strokeWidth="4" />
      <path
        d="M41 70 q-13 -15 -14 -3 q4 6 14 3 q13 -15 14 -3 q-4 6 -14 3"
        fill="#ffd34d"
      />
    </Gift>
  </>
);

const Arm = ({ d }: { d: string }) => (
  <g fill="none" strokeLinecap="round">
    <path d={d} stroke="#fff" strokeWidth="18" />
    <path d={d} stroke="#d42f2f" strokeWidth="12" />
  </g>
);

const Santa = () => (
  <g>
    <g className="christmas-waving-arm">
      <Arm d="M72 92 L46 66" />
      <circle cx="42" cy="61" r="8.5" fill="#fff" />
    </g>
    <g fill="#d42f2f" stroke="#fff" strokeWidth="6" paintOrder="stroke">
      <ellipse cx="88" cy="106" rx="29" ry="28" />
      <path d="M69 52 C72 30 88 23 104 30 L108 52 Z" />
    </g>
    <g className="christmas-hat-tip">
      <path d="M98 27 Q112 30 120 44 L104 44 Z" fill="#d42f2f" />
      <circle cx="119" cy="46" r="6.5" fill="#fff" />
    </g>
    <circle cx="88" cy="64" r="19" fill="#f7c9a9" />
    <g className="christmas-beard">
      <path d="M69 64 Q88 74 107 64 Q108 94 88 96 Q68 94 69 64 Z" fill="#fff" />
      <path
        d="M88 72 Q80 68 74 75 Q82 79 88 74 Q94 79 102 75 Q96 68 88 72 Z"
        fill="#dfe7ee"
      />
    </g>
    <g className="christmas-blink" style={{ transformOrigin: '88px 60px' }}>
      <circle cx="82" cy="60" r="2.5" fill="#2b2b2b" />
      <circle cx="95" cy="60" r="2.5" fill="#2b2b2b" />
    </g>
    <circle cx="77" cy="66" r="3" fill="#f09a8a" />
    <circle cx="100" cy="66" r="3" fill="#f09a8a" />
    <circle cx="89" cy="67" r="4" fill="#ee8f7d" />
    <rect x="65" y="47" width="46" height="9" rx="4.5" fill="#fff" />
    <path
      d="M60 112 Q88 122 116 112"
      stroke="#2b2b2b"
      strokeWidth="6"
      fill="none"
    />
    <rect x="82" y="111" width="13" height="11" rx="2" fill="#ffd34d" />
    <Arm d="M110 94 L142 104" />
  </g>
);

/** Each star is this many px behind the sleigh, and below its flight path. */
const STARDUST = Array.from({ length: 8 }, (_, i) => ({
  behind: 72 + i * 15,
  below: 48 + ((i * 11) % 24),
  size: 12 - i * 0.8,
  color: i % 3 ? '#ffd34d' : '#fff',
}));

const Stardust = () => (
  <div className="christmas-stardust">
    {STARDUST.map(({ behind, below, size, color }) => (
      <svg
        key={behind}
        className="christmas-team"
        width={size}
        height={size}
        viewBox="0 0 12 12"
        fill={color}
        data-ahead={-behind}
        style={{ transformOrigin: `50% -${below}px` }}
      >
        <path
          className="christmas-star"
          d="M6 0 L7.6 4.4 L12 6 L7.6 7.6 L6 12 L4.4 7.6 L0 6 L4.4 4.4 Z"
          style={{ animationDelay: `${(behind % 11) * -0.1}s` }}
        />
      </svg>
    ))}
  </div>
);

export const ChristmasSleigh = ({ flight }: { flight: FlightName }) => {
  const ref = useRef<HTMLDivElement>(null);
  // Before the first paint, so it starts in step with the CSS animations
  useLayoutEffect(() => startFlight(ref.current, flight), [flight]);
  return (
    <div ref={ref} className="christmas-flight" aria-hidden="true">
      <div className="christmas-moon christmas-moon-cover" />
      <Stardust />
      <ChristmasReindeer ahead={255} phase={0} lead />
      <ChristmasReindeer ahead={142} phase={-0.2} />
      <svg className="christmas-reins" width="1" height="1">
        <path d={FLIGHTS[flight].path} />
      </svg>
      <svg
        className="christmas-team christmas-team-sleigh"
        data-ahead={0}
        width="194"
        height="146"
        viewBox="-40 16 240 180"
      >
        <Gifts />
        <Santa />
        <path
          d="M-24 96 Q-30 176 30 176 H140 Q176 176 176 128 Q150 140 130 132 H40 Q0 132 -4 96 Q-14 86 -24 96 Z"
          fill="#17573f"
          stroke="#ffd34d"
          strokeWidth="4"
        />
        <path
          d="M26 176 V190 M136 176 V190 M-14 190 H166 Q188 190 186 170"
          stroke="#ffd34d"
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="145" cy="105" r="8" fill="#fff" />
      </svg>
    </div>
  );
};
