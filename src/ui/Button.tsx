import type { ReactNode } from 'react';
import styles from './Button.module.css';

interface ButtonProps {
  variant?: 'default' | 'primary';
  type?: 'button' | 'submit';
  disabled?: boolean;
  block?: boolean;
  onClick?: () => void;
  children: ReactNode;
}

export function Button({
  variant = 'default',
  type = 'button',
  disabled,
  block,
  onClick,
  children,
}: ButtonProps) {
  const classes = [styles.button, variant === 'primary' && styles.primary, block && styles.block]
    .filter(Boolean)
    .join(' ');
  return (
    <button type={type} className={classes} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}
