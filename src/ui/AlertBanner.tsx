import type { ReactNode } from 'react';
import styles from './AlertBanner.module.css';

export function AlertBanner({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div role="alert" className={styles.alert}>
      <div className={styles.message}>{children}</div>
      {action}
    </div>
  );
}
