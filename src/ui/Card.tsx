import type { ReactNode } from 'react';
import styles from './Card.module.css';

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={className ? `${styles.card} ${className}` : styles.card}>{children}</div>;
}
