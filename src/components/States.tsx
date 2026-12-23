import type { ReactNode } from 'react';
import type { ApiError } from '../services/types';
import { Button } from './Button';
import { Icon } from './Icon';

export function Loading({ label = 'Đang tải dữ liệu...' }: { label?: string }) {
  return <div className="state" role="status"><span className="spinner" aria-hidden="true" /><span>{label}</span></div>;
}

export function SkeletonRows({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="table-wrap" role="status" aria-busy="true" aria-label="Đang tải bảng">
      <table className="table"><tbody>
        {Array.from({ length: rows }, (_, r) => (
          <tr key={r}>{Array.from({ length: cols }, (_, c) => <td key={c}><div className="skeleton" style={{ width: `${50 + ((r + c) % 4) * 12}%` }} /></td>)}</tr>
        ))}
      </tbody></table>
    </div>
  );
}

export function Empty({ title, text, action }: { title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="state">
      <Icon name="database" size={28} />
      <h3>{title}</h3>
      {text && <p className="text-long">{text}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const e = error as ApiError;
  const title = e?.status === 403 ? 'Bạn không có quyền xem nội dung này' : e?.status === 404 ? 'Không tìm thấy dữ liệu' : e?.status === 501 ? 'Chưa có ở Đợt 1' : 'Không tải được dữ liệu';
  return (
    <div className="state state-error" role="alert">
      <Icon name="alert" size={28} />
      <h3>{title}</h3>
      <p className="text-long">{e?.message ?? 'Đã có lỗi xảy ra.'}</p>
      {onRetry && e?.status !== 403 && e?.status !== 404 && e?.status !== 501 && <Button variant="secondary" icon="refresh" onClick={onRetry}>Thử lại</Button>}
    </div>
  );
}

/** Hiển thị đúng trạng thái của một truy vấn TanStack Query. */
export function QueryState<T>({ query, empty, isEmpty, loading, children }: {
  query: { isPending: boolean; isError: boolean; error: unknown; data: T | undefined; refetch: () => unknown };
  empty?: ReactNode; isEmpty?: (d: T) => boolean; loading?: ReactNode; children: (d: T) => ReactNode;
}) {
  if (query.isPending) return <>{loading ?? <Loading />}</>;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const d = query.data as T;
  if (isEmpty?.(d)) return <>{empty ?? <Empty title="Chưa có dữ liệu" />}</>;
  return <>{children(d)}</>;
}

/** announce: đọc ngay cho trình đọc màn hình (mặc định chỉ với tone danger), dùng cho lỗi sau khi gửi form. */
export function Alert({ tone = 'info', children, announce }: { tone?: 'info' | 'warning' | 'danger' | 'success'; children: ReactNode; announce?: boolean }) {
  return <div className={`alert alert-${tone}`} role={tone === 'danger' || announce ? 'alert' : undefined}><Icon name={tone === 'success' ? 'check' : tone === 'info' ? 'info' : 'alert'} />{<div>{children}</div>}</div>;
}
