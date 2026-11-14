import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Single-switch scanning: highlights each control in a container in turn.
 * Space / Enter (or the on-screen Select button) activates the highlighted one.
 */
export function useSwitchScan(enabled: boolean, containerRef: RefObject<HTMLElement>) {
  const [index, setIndex] = useState(0);
  const [count, setCount] = useState(0);
  const activeRef = useRef<HTMLElement | null>(null);

  const collect = (): HTMLElement[] => {
    const container = containerRef.current;
    if (!container) return [];
    return Array.from(
      container.querySelectorAll<HTMLElement>(
        'button:not(:disabled), a[href], [role="button"]:not([aria-disabled="true"])',
      ),
    ).filter((element) => element.offsetParent !== null);
  };

  useEffect(() => {
    if (!enabled) {
      activeRef.current?.classList.remove('scan-active');
      activeRef.current = null;
      return;
    }
    setIndex(0);
    setCount(collect().length);

    const highlight = (position: number) => {
      const items = collect();
      setCount(items.length);
      activeRef.current?.classList.remove('scan-active');
      if (items.length === 0) {
        activeRef.current = null;
        return;
      }
      const safe = ((position % items.length) + items.length) % items.length;
      const element = items[safe];
      activeRef.current = element;
      element.classList.add('scan-active');
      element.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    };

    highlight(0);

    const interval = window.setInterval(() => {
      setIndex((current) => {
        const next = current + 1;
        highlight(next);
        return next;
      });
    }, 1800);

    const activate = () => {
      activeRef.current?.click();
      highlight(index);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (event.key === ' ' || event.key === 'Enter') {
        if (typing) return;
        event.preventDefault();
        activate();
      } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        setIndex((current) => {
          highlight(current + 1);
          return current + 1;
        });
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        setIndex((current) => {
          highlight(current - 1);
          return current - 1;
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('keydown', onKeyDown);
      activeRef.current?.classList.remove('scan-active');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  return {
    index,
    count,
    select: () => activeRef.current?.click(),
    next: () => setIndex((current) => current + 1),
  };
}
