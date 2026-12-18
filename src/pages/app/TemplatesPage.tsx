import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button, ButtonLink } from '../../components/Button';
import { TextField } from '../../components/Field';
import { ConfirmDialog, Modal } from '../../components/Modal';
import { PageHeader } from '../../components/Page';
import { Empty, QueryState, SkeletonRows } from '../../components/States';
import { useToast } from '../../components/Toast';
import { templateApi } from '../../services/api';
import type { ApiError, ConfigTemplate } from '../../services/types';
import { fmt, fmtDateTime, METHOD_LABEL } from '../../utils/format';

/** S10 - F4.9 xem, đổi tên, sửa tham số, xóa mẫu cấu hình; "Dùng mẫu" điền sẵn vào F4.1. */
export default function TemplatesPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: ['templates'], queryFn: templateApi.list });
  const [edit, setEdit] = useState<ConfigTemplate | null>(null);
  const [del, setDel] = useState<ConfigTemplate | null>(null);
  const [nameErr, setNameErr] = useState('');
  const save = useMutation({
    mutationFn: (t: ConfigTemplate) => templateApi.update(t.id, { name: t.name, params: t.params }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['templates'] }); setEdit(null); toast({ tone: 'success', title: 'Đã lưu mẫu' }); },
  });
  const remove = useMutation({
    mutationFn: (id: number) => templateApi.remove(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['templates'] }); setDel(null); toast({ tone: 'success', title: 'Đã xóa mẫu', text: 'Các lần chạy đã dùng mẫu vẫn giữ nguyên tham số.' }); },
  });
  const err = save.error as ApiError | null;
  const submit = (e: FormEvent) => { e.preventDefault(); if (!edit) return; const name = edit.name.trim().replace(/\s+/g, ' '); if (!name) { setNameErr('Vui lòng nhập tên mẫu.'); return; } save.mutate({ ...edit, name }); };
  const setP = (k: keyof ConfigTemplate['params'], v: number) => setEdit((t) => (t ? { ...t, params: { ...t.params, [k]: v } } : t));
  return (
    <div className="page">
      <PageHeader overline="Nghiên cứu" title="Mẫu cấu hình" code="F4.9" description="Mẫu lưu từ trang Cấu hình và chạy. Tên mẫu không trùng trong cùng tài khoản." actions={<ButtonLink to="/app/chay" variant="secondary" icon="plus">Tạo từ cấu hình mới</ButtonLink>} />
      <QueryState query={list} loading={<SkeletonRows cols={6} />} isEmpty={(d) => !d.length}
        empty={<Empty title="Chưa có mẫu cấu hình" text="Ở trang Cấu hình và chạy, bấm Lưu thành mẫu để dùng lại tham số." action={<ButtonLink to="/app/chay">Đến Cấu hình và chạy</ButtonLink>} />}>
        {(d) => (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Tên</th><th>Thuật toán</th><th className="num">ε</th><th className="num">MinPts</th><th className="num">Trọng số T/S/KG</th><th className="num">Số lần dùng</th><th>Tạo lúc</th><th className="actions"><span className="sr-only">Thao tác</span></th></tr></thead>
            <tbody>{d.map((t) => (
              <tr key={t.id}>
                <td>{t.name}</td><td>{METHOD_LABEL[t.method]}{t.params.delta != null && <span className="text-small text-muted"> · Δ {fmt(t.params.delta, 2)}</span>}</td><td className="num">{fmt(t.params.eps)}</td><td className="num">{t.params.min_pts}</td>
                <td className="num">{t.params.w_t}/{t.params.w_s}/{t.params.w_x}</td><td className="num">{t.use_count}</td><td className="text-small">{fmtDateTime(t.created_at)}</td>
                <td className="actions">
                  <ButtonLink compact to={`/app/chay?mau=${t.id}`}>Dùng mẫu</ButtonLink>{' '}
                  <Button variant="ghost" compact iconOnly icon="edit" onClick={() => { save.reset(); setNameErr(''); setEdit(t); }}>{`Sửa mẫu ${t.name}`}</Button>
                  <Button variant="ghost" compact iconOnly icon="trash" onClick={() => setDel(t)}>{`Xóa mẫu ${t.name}`}</Button>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </QueryState>
      <Modal open={edit != null} title="Sửa mẫu cấu hình" onClose={() => setEdit(null)}
        actions={<><Button variant="secondary" onClick={() => setEdit(null)}>Hủy</Button><Button type="submit" form="tpl-edit" loading={save.isPending}>Lưu</Button></>}>
        {edit && (
          <form id="tpl-edit" className="stack" onSubmit={submit} noValidate>
            <TextField label="Tên mẫu" required value={edit.name} onChange={(e) => { setEdit({ ...edit, name: e.target.value }); setNameErr(''); }} error={nameErr || err?.errors?.name} maxLength={100} autoComplete="off" hint="Tối đa 100 ký tự, không trùng tên mẫu khác của bạn." data-autofocus />
            <p className="text-small text-muted">{METHOD_LABEL[edit.method]}</p>
            <div className="grid-2">
              <TextField label="ε" type="number" step="0.01" min="0" value={edit.params.eps} onChange={(e) => setP('eps', Number(e.target.value))} />
              <TextField label="MinPts" type="number" min="2" value={edit.params.min_pts} onChange={(e) => setP('min_pts', Number(e.target.value))} />
              <TextField label="Trọng số nhiệt độ" type="number" step="0.1" min="0" value={edit.params.w_t} onChange={(e) => setP('w_t', Number(e.target.value))} />
              <TextField label="Trọng số độ mặn" type="number" step="0.1" min="0" value={edit.params.w_s} onChange={(e) => setP('w_s', Number(e.target.value))} />
            </div>
          </form>
        )}
      </Modal>
      <ConfirmDialog open={del != null} title={`Xóa mẫu "${del?.name}"?`} message="Các lần chạy đã dùng mẫu không bị ảnh hưởng (lần chạy lưu bản sao tham số)." confirmLabel="Xóa mẫu" danger
        loading={remove.isPending} onConfirm={() => remove.mutate(del!.id)} onClose={() => setDel(null)} />
    </div>
  );
}
