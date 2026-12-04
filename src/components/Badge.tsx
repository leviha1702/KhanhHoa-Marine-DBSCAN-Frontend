import type { ReactNode } from 'react';

export function Badge({ tone = 'neutral', children }: { tone?: 'info' | 'success' | 'warning' | 'danger' | 'neutral'; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function StatusBadge({ map, value }: { map: Record<string, { label: string; tone: 'info' | 'success' | 'warning' | 'danger' | 'neutral' }>; value: string }) {
  const s = map[value] ?? { label: value, tone: 'neutral' as const };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
