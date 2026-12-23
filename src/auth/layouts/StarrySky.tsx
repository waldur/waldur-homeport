import { useMemo } from 'react';

const STAR_COUNT = 110;

/**
 * The stars twinkle a layer at a time: fading a whole layer is cheap, while a
 * single star would make the browser repaint the full-screen sky every frame.
 */
const LAYERS = [
  { share: 0.67, className: 'christmas-sky' },
  { share: 0.11, className: 'christmas-sky christmas-twinkle', delay: '0s' },
  { share: 0.11, className: 'christmas-sky christmas-twinkle', delay: '-1.7s' },
  { share: 0.11, className: 'christmas-sky christmas-twinkle', delay: '-3.3s' },
];

export const StarrySky = () => {
  const layers = useMemo(
    () =>
      LAYERS.map(({ share, ...layer }) => ({
        ...layer,
        stars: Array.from({ length: Math.round(STAR_COUNT * share) }, () => ({
          cx: `${Math.random() * 100}%`,
          cy: `${Math.random() * 75}%`,
          r: 0.7 + Math.random() * 1.3,
          opacity: 0.45 + Math.random() * 0.55,
        })),
      })),
    [],
  );

  return layers.map(({ className, delay, stars }, layer) => (
    <svg
      key={layer}
      className={className}
      style={{ animationDelay: delay }}
      aria-hidden="true"
    >
      {stars.map((star, index) => (
        <circle key={index} {...star} />
      ))}
    </svg>
  ));
};
