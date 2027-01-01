import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { nextMenuIndex } from './menuKeys';
import styles from './Menu.module.css';

const CloseMenu = createContext<() => void>(() => {});

const itemsOf = (menu: HTMLElement) =>
  Array.from(menu.querySelectorAll<HTMLButtonElement>('[data-menu-item]:not(:disabled)'));

interface MenuProps {
  label: string;
  align?: 'start' | 'end';
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}

export function Menu({ label, align = 'start', onOpenChange, children }: MenuProps) {
  const menuId = useId();
  const triggerId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const [open, setOpen] = useState(false);

  // React 18 has no onToggle for popovers.
  useEffect(() => {
    const element = menu.current;
    if (!element) return;
    const handleToggle = (event: Event) => {
      const opened = (event as Event & { newState: string }).newState === 'open';
      setOpen(opened);
      onOpenChangeRef.current?.(opened);
      // A menu without items takes the focus itself so that Escape still works.
      if (opened) (itemsOf(element)[0] ?? element).focus();
    };
    element.addEventListener('toggle', handleToggle);
    return () => element.removeEventListener('toggle', handleToggle);
  }, []);

  const close = () => {
    menu.current?.hidePopover();
    trigger.current?.focus();
  };

  const handleTriggerKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' || !menu.current) return;
    event.preventDefault();
    if (menu.current.matches(':popover-open')) itemsOf(menu.current)[0]?.focus();
    else trigger.current?.click();
  };

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    // Leave the menu: focus goes back to the trigger and the browser moves on from there.
    if (event.key === 'Tab') {
      close();
      return;
    }
    const items = itemsOf(event.currentTarget);
    if (event.target instanceof HTMLInputElement) {
      if (event.key === 'ArrowDown' && items.length > 0) {
        event.preventDefault();
        const input = event.target;
        const following = items.find(
          item => Boolean(input.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING)
        );
        (following ?? items[0]).focus();
      }
      return;
    }
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = nextMenuIndex(current, event.key, items.length);
    if (next === null) return;
    event.preventDefault();
    items[next].focus();
  };

  // Spread because React 18 types do not know these attributes yet.
  const invoker = { commandfor: menuId, command: 'toggle-popover' };
  const popover = { popover: 'auto' };

  return (
    <div className={styles.root}>
      <button
        ref={trigger}
        id={triggerId}
        type="button"
        className={styles.trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        onKeyDown={handleTriggerKeyDown}
        {...invoker}
      >
        {label}
        <span className={styles.caret} aria-hidden="true">
          {open ? '▴' : '▾'}
        </span>
      </button>
      <div
        ref={menu}
        id={menuId}
        role="menu"
        aria-labelledby={triggerId}
        tabIndex={-1}
        className={styles.menu}
        data-align={align}
        onKeyDown={handleMenuKeyDown}
        {...popover}
      >
        <CloseMenu.Provider value={close}>{children}</CloseMenu.Provider>
      </div>
    </div>
  );
}

interface MenuItemProps {
  selected?: boolean;
  disabled?: boolean;
  onSelect: () => void;
  children: ReactNode;
}

export function MenuItem({ selected, disabled, onSelect, children }: MenuItemProps) {
  const close = useContext(CloseMenu);
  return (
    <button
      type="button"
      data-menu-item
      tabIndex={-1}
      role={selected === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={selected}
      disabled={disabled}
      className={styles.item}
      // Pointer and keyboard share one highlighted item.
      onPointerMove={event => {
        if (!disabled) event.currentTarget.focus({ preventScroll: true });
      }}
      onClick={() => {
        if (disabled) return;
        onSelect();
        close();
      }}
    >
      {children}
    </button>
  );
}

export function MenuHeading({ children }: { children: ReactNode }) {
  return (
    <div role="presentation" className={styles.heading}>
      {children}
    </div>
  );
}

export function MenuSeparator() {
  return <hr className={styles.separator} />;
}

interface MenuSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
}

export function MenuSearch({ value, onChange, placeholder, label }: MenuSearchProps) {
  return (
    <div className={styles.searchWrap}>
      <input
        type="search"
        className={styles.search}
        value={value}
        placeholder={placeholder}
        aria-label={label}
        onChange={event => onChange(event.target.value)}
      />
    </div>
  );
}
