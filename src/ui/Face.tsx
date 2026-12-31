import type { ReactNode } from 'react';
import { colors } from './tokens';
import styles from './Face.module.css';

type FaceKind = 'logo' | 'happy' | 'sad' | 'status';

const eyes = (cx1: number, cx2: number, cy: number, r: number) => (
  <>
    <circle cx={cx1} cy={cy} r={r} fill={colors.ink} />
    <circle cx={cx2} cy={cy} r={r} fill={colors.ink} />
  </>
);

const head = (center: number, radius: number, fill: string) => (
  <circle cx={center} cy={center} r={radius} fill={fill} stroke={colors.ink} strokeWidth={2.5} />
);

const stroke = (d: string, width: number) => (
  <path d={d} fill="none" stroke={colors.ink} strokeWidth={width} strokeLinecap="round" />
);

// Geometry comes from the mockups.
const FACES: Record<FaceKind, { box: number; shapes: ReactNode }> = {
  logo: {
    box: 30,
    shapes: (
      <>
        {head(15, 13, colors.surface)}
        {eyes(10.5, 19.5, 13, 1.8)}
        {stroke('M10 18q5 4.5 10 0', 2.2)}
      </>
    ),
  },
  happy: {
    box: 54,
    shapes: (
      <>
        {head(27, 24, colors.yellow)}
        {eyes(19, 35, 23, 3)}
        {stroke('M18 32q9 8 18 0', 2.8)}
      </>
    ),
  },
  // Drawn on the small grid so that the lines stay visible inside a banner.
  sad: {
    box: 30,
    shapes: (
      <>
        {head(15, 13, colors.alertBg)}
        {stroke('M8.5 10.5l4 3.5M12.5 10.5l-4 3.5M17.5 10.5l4 3.5M21.5 10.5l-4 3.5', 2)}
        {stroke('M10.5 21q4.5-4 9 0', 2.2)}
      </>
    ),
  },
  status: {
    box: 30,
    shapes: (
      <>
        {head(15, 13, colors.yellow)}
        {eyes(10.5, 19.5, 12.5, 2)}
        {stroke('M10 19q5 3.5 10 0', 2.4)}
      </>
    ),
  },
};

export function Face({ kind, size }: { kind: FaceKind; size: number }) {
  const { box, shapes } = FACES[kind];
  return (
    <svg
      className={styles.face}
      data-face={kind}
      width={size}
      height={size}
      viewBox={`0 0 ${box} ${box}`}
      aria-hidden="true"
      focusable="false"
    >
      {shapes}
    </svg>
  );
}
