import { useRef, type KeyboardEvent } from 'react';

export function Tabs<T extends string>({ items, value, onChange, label, compact }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string; compact?: boolean }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + items.length) % items.length;
    onChange(items[n].id);
    refs.current[n]?.focus();
  };
  return (
    <div className={`tabs${compact ? ' tabs-compact' : ''}`} role="tablist" aria-label={label}>
      {items.map((it, i) => (
        <button key={it.id} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" className="tab"
          aria-selected={value === it.id} tabIndex={value === it.id ? 0 : -1} onClick={() => onChange(it.id)} onKeyDown={(e) => onKey(e, i)}>
          {it.label}
        </button>
      ))}
    </div>
  );
}
