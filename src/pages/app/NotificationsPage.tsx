import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/Modal';
import { PageHeader, Pagination } from '../../components/Page';
import { Empty, QueryState, SkeletonRows } from '../../components/States';
import { useToast } from '../../components/Toast';
import { notificationApi } from '../../services/api';
import { fmtDateTime } from '../../utils/format';

const TYPE = { batch_done: 'Lô chạy xong', run_failed: 'Lần chạy lỗi', feedback_new: 'Phản hồi mới', feedback_handled: 'Phản hồi đã xử lý' } as const;

/** F1.10 thông báo trong ứng dụng (danh sách đầy đủ). */
export default function NotificationsPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const list = useQuery({ queryKey: ['notifications', 'list', page], queryFn: () => notificationApi.list(page) });
  const read = useMutation({ mutationFn: notificationApi.read, onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  const readAll = useMutation({ mutationFn: notificationApi.readAll, onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  const toast = useToast();
  const [clearOpen, setClearOpen] = useState(false);
  const fail = (e: unknown) => toast({ tone: 'error', title: 'Không xóa được thông báo', text: (e as Error).message });
  const remove = useMutation({ mutationFn: notificationApi.remove, onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }), onError: fail });
  const removeRead = useMutation({
    mutationFn: notificationApi.removeRead,
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['notifications'] }); setClearOpen(false); setPage(1); toast({ tone: 'success', title: `Đã xóa ${r.deleted} thông báo đã đọc` }); },
    onError: (e) => { setClearOpen(false); fail(e); },
  });
  return (
    <div className="page">
      <PageHeader title="Thông báo" code="F1.10" description="Lô chạy xong, lần chạy lỗi, phản hồi được xử lý." actions={<>
        <Button variant="secondary" onClick={() => readAll.mutate()} loading={readAll.isPending}>Đánh dấu đã đọc hết</Button>
        <Button variant="secondary" icon="trash" onClick={() => setClearOpen(true)}>Xóa thông báo đã đọc</Button>
      </>} />
      <QueryState query={list} loading={<SkeletonRows cols={3} />} isEmpty={(d) => !d.data.length} empty={<Empty title="Chưa có thông báo" />}>
        {(d) => (
          <>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }} className="table-wrap">
              {d.data.map((n) => (
                // BUG-R3-A3-1: màn hẹp (360 px) thì xuống dòng, không tràn ngang (WCAG 1.4.10)
                <li key={n.id} style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 12px', alignItems: 'center', padding: '10px 12px', borderBottom: '1px solid var(--color-border-subtle)', background: n.read_at ? undefined : 'var(--color-primary-subtle)' }}>
                  <Badge tone={n.type === 'run_failed' ? 'danger' : n.type === 'batch_done' ? 'success' : 'info'}>{TYPE[n.type]}</Badge>
                  <Link to={n.link} onClick={() => !n.read_at && read.mutate(n.id)} style={{ fontWeight: n.read_at ? 400 : 600, flex: '1 1 14rem', minWidth: 0, overflowWrap: 'anywhere' }}>{n.title}</Link>
                  <span className="text-small text-muted">{fmtDateTime(n.created_at)}</span>
                  {!n.read_at && <Button variant="ghost" compact onClick={() => read.mutate(n.id)}>Đã đọc</Button>}
                  <Button variant="ghost" compact iconOnly icon="trash" loading={remove.isPending && remove.variables === n.id} onClick={() => remove.mutate(n.id)}>{`Xóa thông báo: ${n.title}`}</Button>
                </li>
              ))}
            </ul>
            <Pagination page={d.page} perPage={d.per_page} total={d.total} onChange={setPage} />
          </>
        )}
      </QueryState>
      <ConfirmDialog open={clearOpen} title="Xóa mọi thông báo đã đọc?" confirmLabel="Xóa" danger loading={removeRead.isPending}
        message="Chỉ xóa thông báo bạn đã đọc; thông báo chưa đọc được giữ lại." onConfirm={() => removeRead.mutate()} onClose={() => setClearOpen(false)} />
    </div>
  );
}
