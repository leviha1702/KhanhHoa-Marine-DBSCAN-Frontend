import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { SelectField } from '../../components/Field';
import { PageHeader, Pagination } from '../../components/Page';
import { Empty, QueryState, SkeletonRows } from '../../components/States';
import { adminApi } from '../../services/api';
import { ACTION_LABEL, fmtDateTime } from '../../utils/format';

const GROUPS = [
  { id: '', label: 'Tất cả' }, { id: 'auth', label: 'Đăng nhập, mật khẩu' }, { id: 'dataset', label: 'Nhập, xóa dữ liệu' },
  { id: 'run', label: 'Chạy, công bố' }, { id: 'batch', label: 'Lô chạy' }, { id: 'user', label: 'Tài khoản' }, { id: 'network', label: 'Mạng lưới' },
];

/** S16 - F1.6 tra cứu lịch sử thao tác: ai nhập dữ liệu, ai chạy thuật toán, lúc nào. */
export default function AuditLogPage() {
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['audit', action, page], queryFn: () => adminApi.auditLogs(action, page), placeholderData: (p) => p });
  return (
    <div className="page">
      <PageHeader overline="Quản trị" title="Nhật ký hệ thống" code="F1.6" description="Ghi lại đăng nhập, nhập và xóa dữ liệu, chạy thuật toán, công bố kết quả, thay đổi tài khoản." />
      <div className="section-band row" style={{ marginBottom: 16 }}>
        <SelectField label="Loại thao tác" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>{GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</SelectField>
      </div>
      <QueryState query={q} loading={<SkeletonRows cols={4} rows={8} />} isEmpty={(d) => !d.data.length} empty={<Empty title="Chưa có nhật ký phù hợp" />}>
        {(d) => (
          <>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Thời điểm</th><th>Người thực hiện</th><th>Thao tác</th><th>Đối tượng</th></tr></thead>
              <tbody>{d.data.map((l) => (
                <tr key={l.id}><td className="text-small num">{fmtDateTime(l.created_at)}</td><td>{l.user_name}</td><td>{ACTION_LABEL[l.action] ?? l.action}</td><td className="mono text-small">{l.target_type}{l.target_id ? ` #${l.target_id}` : ''}</td></tr>
              ))}</tbody>
            </table></div>
            <Pagination page={d.page} perPage={d.per_page} total={d.total} onChange={setPage} />
          </>
        )}
      </QueryState>
    </div>
  );
}
