import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StatusBadge } from '../../components/Badge';
import { SelectField } from '../../components/Field';
import { PageHeader, Pagination } from '../../components/Page';
import { Empty, QueryState, SkeletonRows } from '../../components/States';
import { useToast } from '../../components/Toast';
import { adminApi } from '../../services/api';
import type { Feedback } from '../../services/types';
import { FEEDBACK_STATUS, FEEDBACK_TYPE, fmtDateTime } from '../../utils/format';

/** S17 - F1.9 xem, phân loại, đổi trạng thái phản hồi. */
export default function FeedbacksPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['feedbacks', status, page], queryFn: () => adminApi.feedbacks(status, page), placeholderData: (p) => p });
  const upd = useMutation({ mutationFn: ({ id, b }: { id: number; b: Partial<Feedback> }) => adminApi.updateFeedback(id, b), onSuccess: () => { qc.invalidateQueries({ queryKey: ['feedbacks'] }); toast({ tone: 'success', title: 'Đã cập nhật phản hồi' }); } });
  return (
    <div className="page">
      <PageHeader overline="Quản trị" title="Phản hồi" code="F1.9" description="Phản hồi từ Người xem và người dùng. Lỗi cần xử lý được chuyển vào roadmap; người gửi có tài khoản nhận thông báo khi xử lý xong." />
      <div className="section-band row" style={{ marginBottom: 16 }}>
        <SelectField label="Trạng thái" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Tất cả</option>{Object.entries(FEEDBACK_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </SelectField>
      </div>
      <QueryState query={q} loading={<SkeletonRows cols={6} />} isEmpty={(d) => !d.data.length} empty={<Empty title="Không có phản hồi" />}>
        {(d) => (
          <>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Gửi lúc</th><th>Người gửi</th><th>Loại</th><th style={{ minWidth: 260 }}>Nội dung</th><th>Trang</th><th>Trạng thái</th><th>Đổi trạng thái</th></tr></thead>
              <tbody>{d.data.map((f) => (
                <tr key={f.id}>
                  <td className="text-small">{fmtDateTime(f.created_at)}</td><td>{f.user_name ?? <span className="text-muted">Người xem</span>}</td>
                  <td>
                    <label className="sr-only" htmlFor={`fb-type-${f.id}`}>Loại phản hồi {f.id}</label>
                    <select id={`fb-type-${f.id}`} className="select" style={{ height: 30, lineHeight: '28px' }} value={f.type} onChange={(e) => upd.mutate({ id: f.id, b: { type: e.target.value as Feedback['type'] } })}>
                      {Object.entries(FEEDBACK_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                  <td className="text-long">{f.content}{f.image_path && <><br /><span className="text-small text-muted mono">{f.image_path}</span></>}</td>
                  <td className="mono text-small">{f.page}</td>
                  <td><StatusBadge map={FEEDBACK_STATUS} value={f.status} /></td>
                  <td>
                    <label className="sr-only" htmlFor={`fb-st-${f.id}`}>Trạng thái phản hồi {f.id}</label>
                    <select id={`fb-st-${f.id}`} className="select" style={{ height: 30, lineHeight: '28px' }} value={f.status} onChange={(e) => upd.mutate({ id: f.id, b: { status: e.target.value as Feedback['status'] } })}>
                      {Object.entries(FEEDBACK_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
            <Pagination page={d.page} perPage={d.per_page} total={d.total} onChange={setPage} />
          </>
        )}
      </QueryState>
    </div>
  );
}
