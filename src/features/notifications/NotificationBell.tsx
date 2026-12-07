import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/Button';
import { Loading } from '../../components/States';
import { notificationApi } from '../../services/api';
import { isAvailable } from '../../services/client';

/** F6/F4 thông báo thuộc đợt sau: ở API thật Đợt 1 ẩn chuông. */
const AVAILABLE = isAvailable('GET', '/notifications/unread-count');
import { fmtDateTime } from '../../utils/format';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  const count = useQuery({ queryKey: ['notifications', 'count'], queryFn: notificationApi.unreadCount, refetchInterval: 5000, enabled: AVAILABLE });
  const list = useQuery({ queryKey: ['notifications', 'list', 1], queryFn: () => notificationApi.list(1), enabled: open });
  const read = useMutation({ mutationFn: notificationApi.read, onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  const readAll = useMutation({ mutationFn: notificationApi.readAll, onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const n = count.data?.count ?? 0;
  if (!AVAILABLE) return null;
  return (
    <div className="dropdown" ref={ref}>
      <Button variant="ghost" iconOnly icon="bell" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        {`Thông báo${n ? `, ${n} chưa đọc` : ''}`}
      </Button>
      {n > 0 && <span className="bell-count" aria-hidden="true">{n > 9 ? '9+' : n}</span>}
      {open && (
        <div className="menu" style={{ width: 340, color: 'var(--color-text)' }}>
          <div className="row-between" style={{ padding: '6px 10px' }}>
            <b style={{ fontSize: 14 }}>Thông báo</b>
            <Button variant="ghost" compact disabled={!n} loading={readAll.isPending} onClick={() => readAll.mutate()}>Đánh dấu đã đọc hết</Button>
          </div>
          <div className="menu-sep" />
          {list.isPending ? <Loading /> : list.isError ? <p className="field-error" style={{ padding: 10 }}>Không tải được thông báo.</p> :
            list.data!.data.length === 0 ? <p className="text-muted" style={{ padding: 10, fontSize: 14 }}>Chưa có thông báo.</p> :
              list.data!.data.slice(0, 6).map((x) => (
                <Link key={x.id} to={x.link} className="menu-item" onClick={() => { setOpen(false); if (!x.read_at) read.mutate(x.id); }} style={{ alignItems: 'flex-start' }}>
                  <span aria-hidden="true" style={{ width: 8, height: 8, marginTop: 6, borderRadius: 8, flex: 'none', background: x.read_at ? 'transparent' : 'var(--color-primary)' }} />
                  <span><span style={{ fontWeight: x.read_at ? 400 : 600 }}>{x.title}</span><br /><span className="text-small text-muted">{fmtDateTime(x.created_at)}{x.read_at ? '' : ' · chưa đọc'}</span></span>
                </Link>
              ))}
          <div className="menu-sep" />
          <Link to="/app/thong-bao" className="menu-item" onClick={() => setOpen(false)}>Xem tất cả thông báo</Link>
        </div>
      )}
    </div>
  );
}
