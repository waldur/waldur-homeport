/** Must match the length of the 20s animations in ChristmasLayout.css. */
const ROUND_SECONDS = 20;
const FRAMES_PER_ROUND = 400;
/** Px between two samples of the path. */
const SAMPLE = 2;
/** How hard the sleigh brakes and pulls away, in px/s². */
const PULL = 240;
/** Px past the parking place where the way around the moon begins. */
const SHRINK_FROM = 300;
/** How small the sleigh is when it is gone. */
const SMALLEST = 0.04;

interface Flight {
  /** Relative to where the sleigh's harness is when parked behind the card. */
  path: string;
  /** Px/s at a height on the path. */
  speedAt: (y: number) => number;
  /** Where the sleigh stops; without it, it flies past in one go. */
  parkedX?: number;
  /** Shares of the round it takes to arrive and, when parked, to leave. */
  arrive: [number, number];
  leave?: [number, number];
  /** Leaves around the moon, ever smaller, instead of off the screen. */
  aroundMoon?: boolean;
}

/** Trades height for speed: slow at the top of a loop, fast at its bottom. */
const gravity =
  (bottomY: number, bottomSpeed: number, pull: number, slowest: number) =>
  (y: number) =>
    Math.sqrt(
      Math.max(slowest ** 2, bottomSpeed ** 2 - 2 * pull * (bottomY - y)),
    );

export const FLIGHTS = {
  /** A loop next to the card. Its end goes around .christmas-moon. */
  wide: {
    path: 'M-880 -820 C-760 -500 -700 30 -470 30 C-395 30 -335 -40 -335 -110 C-335 -180 -390 -235 -450 -235 C-510 -235 -565 -180 -565 -110 C-565 -40 -490 30 -400 30 C-310 30 -220 0 -110 0 L330 0 C410 0 570 0 615 -45 C645 -80 580 -110 500 -110 C410 -110 365 -90 375 -65 C388 -35 500 -30 570 -70 C620 -100 640 -150 632 -205',
    speedAt: gravity(30, 480, 230, 200),
    parkedX: -4,
    arrive: [0, 0.36],
    leave: [0.62, 0.94],
    aroundMoon: true,
  },
  /** No room for the loop next to the card, so it is above it. */
  compact: {
    path: 'M-840 -1010 C-740 -610 -520 -270 -305 -270 C-240 -270 -185 -320 -185 -385 C-185 -450 -235 -505 -295 -505 C-355 -505 -405 -450 -405 -385 C-405 -320 -360 -270 -290 -270 C-130 -270 -10 0 180 0 L260 0 C500 0 700 -300 1000 -1150',
    speedAt: gravity(-270, 440, 200, 260),
    parkedX: 20,
    arrive: [0, 0.36],
    leave: [0.62, 0.94],
  },
  /** The same, with room for the moon. */
  tablet: {
    path: 'M-840 -1010 C-740 -610 -520 -270 -305 -270 C-240 -270 -185 -320 -185 -385 C-185 -450 -235 -505 -295 -505 C-355 -505 -405 -450 -405 -385 C-405 -320 -360 -270 -290 -270 C-130 -270 -10 0 180 0 L260 0 C360 0 560 -75 628 -130 C658 -165 593 -195 513 -195 C423 -195 378 -175 388 -150 C401 -120 513 -115 583 -155 C633 -185 653 -235 645 -290',
    speedAt: gravity(-270, 440, 200, 260),
    parkedX: 20,
    arrive: [0, 0.36],
    leave: [0.62, 0.94],
    aroundMoon: true,
  },
  /** No room for a loop at all, so it only crosses the sky. */
  phone: {
    path: 'M-1250 -300 C-800 -260 -400 -330 -40 -300 C320 -270 700 -300 1500 -330',
    speedAt: () => 1,
    arrive: [0, 0.4],
  },
} satisfies Record<string, Flight>;

export type FlightName = keyof typeof FLIGHTS;

const samplePath = (path: SVGPathElement) => {
  const count = Math.floor(path.getTotalLength() / SAMPLE);
  const points = Array.from({ length: count + 1 }, (_, i) =>
    path.getPointAtLength(i * SAMPLE),
  );
  let turned = 0;
  const angles = points.map((point, i) => {
    const next = points[Math.min(i + 1, count)];
    const previous = points[Math.max(i - 1, 0)];
    const angle = Math.atan2(next.y - previous.y, next.x - previous.x);
    // Keeps counting past half a turn, or the loop would spin back halfway
    turned += Math.atan2(Math.sin(angle - turned), Math.cos(angle - turned));
    return turned;
  });
  return points.map(({ x, y }, i) => ({ x, y, angle: angles[i] }));
};

const getParkedIndex = (
  { parkedX }: Flight,
  points: ReturnType<typeof samplePath>,
) => points.map(({ x }) => x < parkedX).lastIndexOf(true);

/** The size at every point of the path. */
const getScales = (flight: Flight, points: ReturnType<typeof samplePath>) => {
  if (!flight.aroundMoon) return points.map(() => 1);
  const start = getParkedIndex(flight, points) + SHRINK_FROM / SAMPLE;
  return points.map((_, i) => {
    const share = Math.max(0, (i - start) / (points.length - 1 - start));
    return SMALLEST ** (share ** 1.8);
  });
};

/** The sleigh's distance along the path, for every frame of a round. */
const getDistances = (
  flight: Flight,
  points: ReturnType<typeof samplePath>,
  scales: number[],
): number[] => {
  const end = (points.length - 1) * SAMPLE;
  const { parkedX } = flight;
  const parked =
    parkedX === undefined ? end : getParkedIndex(flight, points) * SAMPLE;

  const travel = (
    from: number,
    to: number,
    [start, stop]: [number, number],
  ) => {
    const times = [0];
    for (let distance = from; distance < to; distance++) {
      const toStop =
        parkedX === undefined ? Infinity : Math.abs(parked - distance);
      const speed = Math.min(
        flight.speedAt(points[Math.floor(distance / SAMPLE)].y),
        Math.sqrt(2 * PULL * toStop + 100),
      );
      // What is far away seems slower
      const apparent = speed * scales[Math.floor(distance / SAMPLE)] ** 0.75;
      times.push(times[times.length - 1] + 1 / apparent);
    }
    const total = times[times.length - 1];
    return (share: number) => {
      const time = ((share - start) / (stop - start)) * total;
      const index = times.findIndex((value) => value >= time);
      if (index <= 0) return index === 0 ? from : to;
      const step = times[index] - times[index - 1];
      return from + index - (times[index] - time) / step;
    };
  };

  const arrive = travel(0, parked, flight.arrive);
  const leave = flight.leave && travel(parked, end, flight.leave);
  return Array.from({ length: FRAMES_PER_ROUND + 1 }, (_, i) => {
    const share = i / FRAMES_PER_ROUND;
    return leave && share > flight.leave[0] ? leave(share) : arrive(share);
  });
};

/** The value between the two nearest items. */
const interpolate = (values: number[], index: number) => {
  const inside = Math.min(Math.max(index, 0), values.length - 1);
  const from = values[Math.floor(inside)];
  return from + (values[Math.ceil(inside)] - from) * (inside % 1);
};

/** Finds the place on the path that is some px of the team further on. */
const createFindAhead = (scales: number[]) => {
  // The length of the path in px of the team: longer where the team is smaller
  const lengths = [0];
  scales.forEach((scale) =>
    lengths.push(lengths[lengths.length - 1] + SAMPLE / scale),
  );
  return (index: number, ahead: number) => {
    const target = interpolate(lengths, index) + ahead;
    if (target <= 0) return 0;
    let low = 0;
    let high = scales.length - 1;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (lengths[middle] > target) high = middle;
      else low = middle;
    }
    const step = lengths[high] - lengths[low];
    return low + Math.min(1, (target - lengths[low]) / step);
  };
};

/**
 * Around the moon the team turns like something seen from the side, instead of
 * flying upside down on the way back. It is never quite edge-on, which would
 * leave only a line.
 */
const turnSideways = (angle: number, scale: number) => {
  const across = Math.cos(angle);
  const width = Math.sign(across) * Math.max(Math.abs(across), 0.4);
  return `rotate(${Math.sin(angle) * across}rad) scale(${width * scale}, ${scale})`;
};

/**
 * Moves every part along the path on its own, so that the team bends through
 * the loop. A part says how far ahead of the sleigh it is (`data-ahead`), and
 * which of its points is on the path by its `transform-origin`.
 *
 * All parts are placed in one go on every frame: Safari 27 does not run
 * animations of `offset-distance`, and it runs those of `transform` on another
 * clock than those of the reins, which then come off the reindeer.
 */
export const startFlight = (root: HTMLElement, name: FlightName) => {
  // The flight's own fade is the clock, to stay in step with the peeking Santa.
  // There is none when the flight is hidden for reduced motion.
  const [clock] = root.getAnimations();
  if (!clock) return;

  const reins = root.querySelector<SVGPathElement>('.christmas-reins path');
  const flight: Flight = FLIGHTS[name];
  const points = samplePath(reins);
  const scales = getScales(flight, points);
  const distances = getDistances(flight, points, scales);
  const findAhead = createFindAhead(scales);
  const moonFrom = flight.aroundMoon
    ? getParkedIndex(flight, points)
    : Infinity;
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const angles = points.map(({ angle }) => angle);
  const parts = Array.from(
    root.querySelectorAll<SVGElement>('.christmas-team'),
    (element) => {
      const [originX, originY] = getComputedStyle(element)
        .transformOrigin.split(' ')
        .map(parseFloat);
      return {
        element,
        originX,
        originY,
        ahead: Number(element.dataset.ahead),
      };
    },
  );

  /** The way back to the left is behind the moon. */
  const markBehindMoon = (element: Element, index: number) =>
    element.toggleAttribute(
      'data-behind-moon',
      index > moonFrom && Math.cos(interpolate(angles, index)) < 0,
    );

  let request: number;
  let placedAt: number;
  const place = () => {
    const time = Number(clock.currentTime) / (ROUND_SECONDS * 1000);
    const distance = interpolate(distances, (time % 1) * FRAMES_PER_ROUND);
    request = requestAnimationFrame(place);
    if (distance === placedAt) return;
    placedAt = distance;
    parts.forEach(({ element, originX, originY, ahead }) => {
      const index = findAhead(distance / SAMPLE, ahead);
      const scale = interpolate(scales, index);
      const angle = interpolate(angles, index);
      const x = interpolate(xs, index) - originX;
      const y = interpolate(ys, index) - originY;
      const turn =
        index > moonFrom ? turnSideways(angle, scale) : `rotate(${angle}rad)`;
      element.style.transform = `translate(${x}px, ${y}px) ${turn}`;
      element.style.opacity = `${Math.min(1, (scale - SMALLEST) / 0.05)}`;
      markBehindMoon(element, index);
    });
    // From Santa's hands to the first reindeer
    const from = findAhead(distance / SAMPLE, 28);
    const to = findAhead(distance / SAMPLE, 279);
    const middle = (from + to) / 2;
    reins.style.strokeDasharray = `0 ${from * SAMPLE} ${(to - from) * SAMPLE} 9999`;
    reins.style.strokeWidth = `${2.5 * interpolate(scales, middle)}px`;
    markBehindMoon(reins.parentElement, middle);
  };
  place();
  return () => cancelAnimationFrame(request);
};
