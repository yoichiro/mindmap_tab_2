import type { ReactNode } from 'react';
import { Face } from './Face';
import styles from './AlertBanner.module.css';

export function AlertBanner({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div role="alert" className={styles.alert}>
      <Face kind="sad" size={22} />
      <div className={styles.message}>{children}</div>
      {action}
    </div>
  );
}
