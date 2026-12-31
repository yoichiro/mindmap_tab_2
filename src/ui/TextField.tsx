import { useId } from 'react';
import styles from './TextField.module.css';

interface TextFieldProps {
  label: string;
  type: 'email' | 'password' | 'text';
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  disabled?: boolean;
  /** Where an enclosing Dialog puts the focus when it opens. */
  initialFocus?: boolean;
}

export function TextField({
  label,
  type,
  value,
  onChange,
  autoComplete,
  disabled,
  initialFocus,
}: TextFieldProps) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className={styles.input}
        type={type}
        value={value}
        autoComplete={autoComplete}
        disabled={disabled}
        data-autofocus={initialFocus || undefined}
        onChange={event => onChange(event.target.value)}
      />
    </div>
  );
}
