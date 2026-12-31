import { forwardRef, type ReactNode } from 'react';
import styles from './Card.module.css';

export interface CardProps {
  className?: string;
  children: ReactNode;
}

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { className, children },
  ref
) {
  return (
    <div ref={ref} className={className ? `${styles.card} ${className}` : styles.card}>
      {children}
    </div>
  );
});
