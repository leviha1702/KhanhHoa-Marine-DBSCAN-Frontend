import { useEffect, type ReactNode } from 'react';
import { Button } from './Button';

export function PageHeader({ title, code, description, actions, overline }: { title: string; code?: string; description?: ReactNode; actions?: ReactNode; overline?: string }) {
  useEffect(() => { document.title = `${title} - Phân cụm vùng biển`; }, [title]);
  return (
    <header className="page-head">
      <div>
        {overline && <p className="overline">{overline}</p>}
        <h2>{title}{code && <span className="text-muted mono" style={{ fontSize: 14, marginLeft: 8 }}>{code}</span>}</h2>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </header>
  );
}

export function Pagination({ page, perPage, total, onChange }: { page: number; perPage: number; total: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (total <= perPage) return <p className="pagination text-muted">{total} dòng</p>;
  return (
    <nav className="pagination" aria-label="Phân trang">
      <span className="text-muted">{(page - 1) * perPage + 1}-{Math.min(total, page * perPage)} / {total}</span>
      <Button variant="secondary" compact iconOnly icon="chevronLeft" disabled={page <= 1} onClick={() => onChange(page - 1)}>Trang trước</Button>
      <span aria-current="page">Trang {page}/{pages}</span>
      <Button variant="secondary" compact iconOnly icon="chevronRight" disabled={page >= pages} onClick={() => onChange(page + 1)}>Trang sau</Button>
    </nav>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return <div className="stat"><div className="stat-label">{label}</div><div className="stat-value">{value}</div>{hint && <div className="stat-label">{hint}</div>}</div>;
}
