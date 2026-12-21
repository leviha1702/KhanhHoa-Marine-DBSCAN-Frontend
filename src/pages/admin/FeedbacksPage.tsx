import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Badge, StatusBadge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Checkbox, SelectField, TextareaField, TextField } from '../../components/Field';
import { ConfirmDialog, Modal } from '../../components/Modal';
import { PageHeader, Pagination } from '../../components/Page';
import { Alert, Empty, QueryState, SkeletonRows } from '../../components/States';
import { useToast } from '../../components/Toast';
import { adminApi } from '../../services/api';
import type { ApiError, Feedback } from '../../services/types';
import { FEEDBACK_STATUS, FEEDBACK_TYPE, fmtDateTime } from '../../utils/format';

const EMPTY = { type: '', status: '', from: '', to: '' };

/** S17 - F1.9 lọc phản hồi theo loại, trạng thái, thời gian; xem chi tiết và ảnh; đổi trạng thái, ghi chú, đánh dấu "Đưa vào roadmap". */
export default function FeedbacksPage() {
  const [params, setParams] = useSearchParams();
  const [f, setF] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Feedback | null>(null);
  const [del, setDel] = useState<Feedback | null>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const remove = useMutation({
    mutationFn: (id: number) => adminApi.deleteFeedback(id),
    onSuccess: (_, id) => { qc.invalidateQueries({ queryKey: ['feedbacks'] }); setDel(null); toast({ tone: 'success', title: `Đã xóa phản hồi #${id}` }); },
    onError: (e) => { setDel(null); toast({ tone: 'error', title: 'Không xóa được phản hồi', text: (e as Error).message }); },
  });
  const badRange = !!f.from && !!f.to && f.from > f.to;
  const q = useQuery({ queryKey: ['feedbacks', f, page], queryFn: () => adminApi.feedbacks(f, page), placeholderData: (p) => p, enabled: !badRange });
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => { setF((x) => ({ ...x, [k]: e.target.value })); setPage(1); };
  // Mở thẳng phản hồi từ thông báo (link ?id=).
  const wanted = Number(params.get('id'));
  useEffect(() => {
    if (!wanted || !q.data) return;
    const hit = q.data.data.find((x) => x.id === wanted);
    if (hit) { setOpen(hit); setParams({}, { replace: true }); }
  }, [wanted, q.data, setParams]);
  return (
    <div className="page">
      <PageHeader overline="Quản trị" title="Phản hồi" code="F1.9" description="Phản hồi từ Người xem và người dùng. Lỗi cần sửa ở đợt sau đánh dấu Đưa vào roadmap; người gửi có tài khoản nhận thông báo khi xử lý xong." />
      <div className="section-band row" style={{ marginBottom: 16, flexWrap: 'wrap', alignItems: 'flex-end' }} role="search">
        <SelectField label="Loại" value={f.type} onChange={set('type')}><option value="">Tất cả</option>{Object.entries(FEEDBACK_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</SelectField>
        <SelectField label="Trạng thái" value={f.status} onChange={set('status')}><option value="">Tất cả</option>{Object.entries(FEEDBACK_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</SelectField>
        <TextField label="Từ ngày" type="date" value={f.from} max={f.to || undefined} onChange={set('from')} />
        <TextField label="Đến ngày" type="date" value={f.to} min={f.from || undefined} onChange={set('to')} error={badRange ? 'Ngày kết thúc trước ngày bắt đầu.' : undefined} />
        {(f.type || f.status || f.from || f.to) && <Button variant="ghost" compact onClick={() => { setF(EMPTY); setPage(1); }}>Bỏ lọc</Button>}
      </div>
      <QueryState query={q} loading={<SkeletonRows cols={6} />} isEmpty={(d) => !d.data.length} empty={<Empty title="Không có phản hồi" />}>
        {(d) => (
          <>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Gửi lúc</th><th>Người gửi</th><th>Loại</th><th style={{ minWidth: 260 }}>Nội dung</th><th>Trạng thái</th><th className="actions"><span className="sr-only">Thao tác</span></th></tr></thead>
              <tbody>{d.data.map((x) => (
                <tr key={x.id}>
                  <td className="text-small num">{fmtDateTime(x.created_at)}</td>
                  <td>{x.user_name ?? <span className="text-muted">Người xem</span>}{x.email && <div className="text-small text-muted">{x.email}</div>}</td>
                  <td>{FEEDBACK_TYPE[x.type] ?? x.type}</td>
                  <td className="text-long">{x.content.length > 140 ? `${x.content.slice(0, 140)}…` : x.content}
                    {(x.image_count ?? 0) > 0 && <div className="text-small text-muted">{x.image_count} ảnh</div>}</td>
                  <td><StatusBadge map={FEEDBACK_STATUS} value={x.status} />{x.in_roadmap && <> <Badge tone="info">Roadmap</Badge></>}</td>
                  <td className="actions">
                    <Button variant="secondary" compact onClick={() => setOpen(x)}>{`Xem phản hồi #${x.id}`}</Button>{' '}
                    <Button variant="ghost" compact iconOnly icon="trash" onClick={() => setDel(x)}>{`Xóa phản hồi #${x.id}`}</Button>
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
            <Pagination page={d.page} perPage={d.per_page} total={d.total} onChange={setPage} />
          </>
        )}
      </QueryState>
      {open && <Detail fb={open} onClose={() => setOpen(null)} />}
      <ConfirmDialog open={del != null} title={`Xóa phản hồi #${del?.id}?`} confirmLabel="Xóa phản hồi" danger loading={remove.isPending}
        message="Xóa nội dung phản hồi và ảnh đính kèm. Dùng cho phản hồi rác, trùng hoặc đã xử lý xong không cần lưu. Không hoàn tác được."
        onConfirm={() => remove.mutate(del!.id)} onClose={() => setDel(null)} />
    </div>
  );
}

function Detail({ fb, onClose }: { fb: Feedback; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [v, setV] = useState({ type: fb.type, status: fb.status, note: fb.note ?? '', in_roadmap: !!fb.in_roadmap });
  const save = useMutation({
    mutationFn: () => adminApi.updateFeedback(fb.id, { ...v, note: v.note.trim() || null }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['feedbacks'] }); toast({ tone: 'success', title: `Đã cập nhật phản hồi #${fb.id}` }); onClose(); },
  });
  const err = save.error as ApiError | null;
  const imgs = Array.from({ length: fb.image_count ?? 0 }, (_, i) => adminApi.feedbackImageUrl(fb.id, i + 1));
  return (
    <Modal open wide title={`Phản hồi #${fb.id}`} onClose={onClose}
      actions={<><Button variant="secondary" onClick={onClose}>Đóng</Button><Button loading={save.isPending} onClick={() => save.mutate()}>Lưu</Button></>}>
      <div className="stack">
        <dl className="grid-2 text-small" style={{ margin: 0, rowGap: 6 }}>
          <div><dt className="text-muted">Gửi lúc</dt><dd>{fmtDateTime(fb.created_at)}</dd></div>
          <div><dt className="text-muted">Người gửi</dt><dd>{fb.user_name ?? 'Người xem (không đăng nhập)'}{fb.email ? ` · ${fb.email}` : ''}</dd></div>
          <div><dt className="text-muted">Trang</dt><dd className="mono" style={{ overflowWrap: 'anywhere' }}>{fb.page ?? '-'}</dd></div>
          <div><dt className="text-muted">Trình duyệt</dt><dd className="mono" style={{ overflowWrap: 'anywhere' }}>{fb.user_agent ?? '-'}</dd></div>
          {fb.handled_by_name && <div><dt className="text-muted">Người xử lý</dt><dd>{fb.handled_by_name}{fb.handled_at ? ` · ${fmtDateTime(fb.handled_at)}` : ''}</dd></div>}
        </dl>
        <p className="section-band text-long" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{fb.content}</p>
        {imgs.length > 0 && (
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }} aria-label="Ảnh đính kèm">
            {imgs.map((src, i) => (
              <a key={src} href={src} target="_blank" rel="noreferrer" title={`Mở ảnh ${i + 1} kích thước đầy đủ`}>
                <img src={src} alt={`Ảnh ${i + 1} của phản hồi #${fb.id}`} style={{ maxWidth: 220, maxHeight: 160, objectFit: 'contain', border: '1px solid var(--color-border, #ccc)', borderRadius: 4 }} />
              </a>
            ))}
          </div>
        )}
        <div className="grid-2">
          <SelectField label="Loại" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as Feedback['type'] })}>{Object.entries(FEEDBACK_TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</SelectField>
          <SelectField label="Trạng thái" value={v.status} onChange={(e) => setV({ ...v, status: e.target.value as Feedback['status'] })}>{Object.entries(FEEDBACK_STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</SelectField>
        </div>
        <TextareaField label="Ghi chú xử lý" value={v.note} maxLength={1000} onChange={(e) => setV({ ...v, note: e.target.value })} error={err?.errors?.note?.[0]} />
        <Checkbox label="Đưa vào roadmap (lỗi cần sửa ở đợt sau)" checked={v.in_roadmap} onChange={(e) => setV({ ...v, in_roadmap: e.target.checked })} />
        {fb.user_id && (v.status === 'done' || v.status === 'rejected') && v.status !== fb.status && <Alert tone="info">Người gửi sẽ nhận thông báo khi lưu.</Alert>}
        {err && !err.errors && <Alert tone="danger">{err.message}</Alert>}
      </div>
    </Modal>
  );
}
