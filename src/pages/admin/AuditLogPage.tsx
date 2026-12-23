import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { SelectField, TextField } from '../../components/Field';
import { PageHeader, Pagination } from '../../components/Page';
import { Empty, QueryState, SkeletonRows } from '../../components/States';
import { adminApi } from '../../services/api';
import { ACTION_LABEL, fmtDateTime } from '../../utils/format';

const GROUPS = [
  { id: '', label: 'Tất cả' }, { id: 'auth', label: 'Đăng nhập, mật khẩu' }, { id: 'dataset', label: 'Nhập, xóa dữ liệu' },
  { id: 'run', label: 'Chạy, công bố' }, { id: 'batch', label: 'Lô chạy' }, { id: 'report', label: 'Xuất báo cáo' },
  { id: 'user', label: 'Tài khoản' }, { id: 'region', label: 'Vùng' }, { id: 'network', label: 'Mạng lưới' },
];
const EMPTY = { action: '', user_id: '', from: '', to: '' };

/** S16 - F1.6 tra cứu lịch sử thao tác: ai nhập dữ liệu, ai chạy thuật toán, lúc nào. */
export default function AuditLogPage() {
  const [f, setF] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const users = useQuery({ queryKey: ['user-options'], queryFn: adminApi.userOptions, staleTime: 60_000 });
  const badRange = !!f.from && !!f.to && f.from > f.to;
  const q = useQuery({ queryKey: ['audit', f, page], queryFn: () => adminApi.auditLogs(f, page), placeholderData: (p) => p, enabled: !badRange });
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => { setF((x) => ({ ...x, [k]: e.target.value })); setPage(1); };
  const filtered = f.action || f.user_id || f.from || f.to;
  return (
    <div className="page">
      <PageHeader overline="Quản trị" title="Nhật ký hệ thống" code="F1.6" description="Ghi lại đăng nhập, nhập và xóa dữ liệu, chạy thuật toán, công bố kết quả, xuất báo cáo, thay đổi tài khoản." />
      <div className="section-band row" style={{ marginBottom: 16, flexWrap: 'wrap', alignItems: 'flex-end' }} role="search">
        <SelectField label="Loại thao tác" value={f.action} onChange={set('action')}>{GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</SelectField>
        {/* BUG-R2-25: độ rộng cố định, danh sách người dùng tải sau bảng không làm hàng lọc xuống dòng (CLS 0,19) */}
        <SelectField label="Người thực hiện" value={f.user_id} onChange={set('user_id')} style={{ width: 280, maxWidth: '100%' }}>
          <option value="">Tất cả</option>
          {users.data?.data.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
        </SelectField>
        <TextField label="Từ ngày" type="date" value={f.from} max={f.to || undefined} onChange={set('from')} />
        <TextField label="Đến ngày" type="date" value={f.to} min={f.from || undefined} onChange={set('to')} error={badRange ? 'Ngày kết thúc trước ngày bắt đầu.' : undefined} />
        {filtered && <Button variant="ghost" compact onClick={() => { setF(EMPTY); setPage(1); }}>Bỏ lọc</Button>}
      </div>
      <QueryState query={q} loading={<SkeletonRows cols={4} rows={8} />} isEmpty={(d) => !d.data.length} empty={<Empty title="Chưa có nhật ký phù hợp" />}>
        {(d) => (
          <>
            <p className="text-small text-muted" style={{ margin: '0 0 8px' }}>{d.total.toLocaleString('vi-VN')} thao tác</p>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Thời điểm</th><th>Người thực hiện</th><th>Thao tác</th><th>Đối tượng</th></tr></thead>
              <tbody>{d.data.map((l) => (
                <tr key={l.id}><td className="text-small num">{fmtDateTime(l.created_at)}</td><td>{l.user_name}{l.user_email && <div className="text-small text-muted">{l.user_email}</div>}</td><td>{ACTION_LABEL[l.action] ?? l.action}</td><td className="mono text-small">{l.target_type}{l.target_id ? ` #${l.target_id}` : ''}</td></tr>
              ))}</tbody>
            </table></div>
            <Pagination page={d.page} perPage={d.per_page} total={d.total} onChange={setPage} />
          </>
        )}
      </QueryState>
    </div>
  );
}
