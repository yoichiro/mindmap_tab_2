import styles from './LoadingDots.module.css';

export function LoadingDots({ size = 'small' }: { size?: 'small' | 'large' }) {
  return (
    <span className={styles.dots} data-size={size} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}
