import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function Segments({ children, value, label, className = '' }: {
  children: ReactNode; value: string | boolean; label: string; className?: string;
}) {
  const group = useRef<HTMLDivElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const root = group.current!;
    const highlight = indicator.current!;
    const selected = root.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!selected) return;
    const update = () => {
      highlight.style.width = `${selected.offsetWidth}px`;
      highlight.style.height = `${selected.offsetHeight}px`;
      highlight.style.translate = `${selected.offsetLeft}px ${selected.offsetTop}px`;
      highlight.dataset.visible = 'true';
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    observer.observe(selected);
    return () => observer.disconnect();
  }, [value]);

  return (
    <div ref={group} className={`tabs ${className}`.trim()} role="group" aria-label={label}>
      <span ref={indicator} className="tabs-indicator" aria-hidden="true" />
      {children}
    </div>
  );
}
