import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { SelectField, TextField } from '../../components/Field';
import { ConfirmDialog, Modal } from '../../components/Modal';
import { PageHeader, Pagination } from '../../components/Page';
import { Alert, Empty, QueryState, SkeletonRows } from '../../components/States';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../features/auth/AuthContext';
import { adminApi } from '../../services/api';
import { isAvailable } from '../../services/client';
import type { ApiError, Role, User } from '../../services/types';
import { fmtDateTime, ROLE_LABEL } from '../../utils/format';

/** F1.7 cấp lại mật khẩu thuộc đợt sau. */
const CAN_RESET = isAvailable('POST', '/users/0/reset-password');

function TempPassword({ value, onClose, name }: { value: string; onClose: () => void; name: string }) {
  return (
    <Modal open title="Mật khẩu tạm" onClose={onClose} actions={<Button onClick={onClose} data-autofocus>Đã ghi lại</Button>}>
      <p className="text-long">Gửi mật khẩu tạm cho <b>{name}</b>. Người dùng phải đổi mật khẩu ở lần đăng nhập kế tiếp.</p>
      <p className="section-band mono" style={{ fontSize: 18, marginTop: 12, userSelect: 'all' }}>{value}</p>
      <p className="text-small text-muted" style={{ marginTop: 8 }}>Mật khẩu chỉ hiện một lần.</p>
    </Modal>
  );
}

/** S15 - F1.4 quản lý tài khoản, F1.5 phân quyền, F1.7 đặt lại mật khẩu. */
export default function UsersPage() {
  const { me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<{ user: User | null } | null>(null);
  const [v, setV] = useState({ name: '', email: '', role: 'researcher' as Role, is_active: true });
  const [temp, setTemp] = useState<{ name: string; pw: string } | null>(null);
  const [reset, setReset] = useState<User | null>(null);
  const users = useQuery({ queryKey: ['users', search, page], queryFn: () => adminApi.users(search, page), placeholderData: (p) => p });
  const inv = () => qc.invalidateQueries({ queryKey: ['users'] });
  const save = useMutation({
    mutationFn: () => (form?.user ? adminApi.updateUser(form.user.id, v).then(() => null) : adminApi.createUser(v).then((r) => r.temporary_password)),
    onSuccess: (pw) => { inv(); toast({ tone: 'success', title: form?.user ? 'Đã lưu tài khoản' : 'Đã tạo tài khoản' }); if (pw) setTemp({ name: v.name, pw }); setForm(null); },
  });
  const toggle = useMutation({ mutationFn: (u: User) => adminApi.updateUser(u.id, { is_active: !u.is_active }), onSuccess: (u) => { inv(); toast({ tone: 'info', title: u.is_active ? 'Đã mở khóa tài khoản' : 'Đã khóa tài khoản' }); }, onError: (e) => toast({ tone: 'error', title: 'Không thực hiện được', text: (e as Error).message }) });
  const unlock = useMutation({ mutationFn: (u: User) => adminApi.updateUser(u.id, { unlock: true }), onSuccess: () => { inv(); toast({ tone: 'info', title: 'Đã gỡ khóa tạm' }); }, onError: (e) => toast({ tone: 'error', title: 'Không thực hiện được', text: (e as Error).message }) });
  const resetPw = useMutation({ mutationFn: (u: User) => adminApi.resetPassword(u.id), onSuccess: (r, u) => { setReset(null); setTemp({ name: u.name, pw: r.temporary_password }); } });
  const err = save.error as ApiError | null;
  const open = (u: User | null) => { save.reset(); setV(u ? { name: u.name, email: u.email, role: u.role, is_active: u.is_active } : { name: '', email: '', role: 'researcher', is_active: true }); setForm({ user: u }); };
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };
  const lockedNow = (u: User) => u.locked_until && Date.parse(u.locked_until) > Date.now();
  return (
    <div className="page">
      <PageHeader overline="Quản trị" title="Tài khoản và phân quyền" code={CAN_RESET ? 'F1.4 · F1.5 · F1.7' : 'F1.4 · F1.5'} actions={<Button icon="plus" onClick={() => open(null)}>Thêm tài khoản</Button>} />
      <div className="section-band row" style={{ marginBottom: 16 }} role="search">
        <TextField label="Tìm theo tên hoặc email" type="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Nhập tên hoặc email" />
      </div>
      <QueryState query={users} loading={<SkeletonRows cols={6} />} isEmpty={(d) => !d.data.length} empty={<Empty title={search ? 'Không tìm thấy tài khoản' : 'Chưa có tài khoản'} />}>
        {(d) => (
          <>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Họ tên</th><th>Email</th><th>Vai trò</th><th>Trạng thái</th><th>Tạo lúc</th><th className="actions"><span className="sr-only">Thao tác</span></th></tr></thead>
              <tbody>{d.data.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}{u.id === me?.id && <span className="text-small text-muted"> (bạn)</span>}</td><td className="mono text-small">{u.email}</td><td>{ROLE_LABEL[u.role]}</td>
                  <td>{!u.is_active ? <Badge tone="danger">Đã khóa</Badge> : lockedNow(u) ? <Badge tone="warning">Khóa tạm</Badge> : <Badge tone="success">Hoạt động</Badge>}</td>
                  <td className="text-small">{fmtDateTime(u.created_at)}</td>
                  <td className="actions">
                    <Button variant="ghost" compact iconOnly icon="edit" onClick={() => open(u)}>{`Sửa ${u.name}`}</Button>
                    {lockedNow(u) && <Button variant="ghost" compact onClick={() => unlock.mutate(u)}>Gỡ khóa tạm</Button>}
                    {CAN_RESET && <Button variant="ghost" compact onClick={() => setReset(u)}>Đặt lại mật khẩu</Button>}
                    <Button variant="secondary" compact disabled={u.id === me?.id} onClick={() => toggle.mutate(u)}>{u.is_active ? 'Khóa' : 'Mở khóa'}</Button>
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
            <Pagination page={d.page} perPage={d.per_page} total={d.total} onChange={setPage} />
          </>
        )}
      </QueryState>
      <Modal open={form != null} title={form?.user ? 'Sửa tài khoản' : 'Thêm tài khoản'} onClose={() => setForm(null)}
        actions={<><Button variant="secondary" onClick={() => setForm(null)}>Hủy</Button><Button type="submit" form="user-form" loading={save.isPending}>Lưu</Button></>}>
        <form id="user-form" className="stack" onSubmit={submit} noValidate>
          {err && !err.errors && <Alert tone="danger">{err.message}</Alert>}
          <TextField label="Họ tên" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} error={err?.errors?.name} data-autofocus />
          <TextField label="Email" type="email" required value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} error={err?.errors?.email} disabled={Boolean(form?.user)} />
          <SelectField label="Vai trò (F1.5)" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value as Role })} disabled={form?.user?.id === me?.id} hint={form?.user?.id === me?.id ? 'Không tự hạ quyền tài khoản đang đăng nhập.' : undefined}>
            <option value="viewer">Người xem</option><option value="researcher">Nhà nghiên cứu</option><option value="admin">Quản trị viên</option>
          </SelectField>
          {!form?.user && <p className="text-small text-muted">Hệ thống tạo mật khẩu tạm và bắt đổi ở lần đăng nhập đầu tiên. Người xem chỉ xem trang công khai, không vào khu nghiên cứu.</p>}
        </form>
      </Modal>
      <ConfirmDialog open={reset != null} title={`Đặt lại mật khẩu cho ${reset?.name}?`} message="Mật khẩu hiện tại hết hiệu lực; người dùng nhận mật khẩu tạm và phải đổi ở lần đăng nhập kế tiếp." confirmLabel="Cấp mật khẩu tạm"
        loading={resetPw.isPending} onConfirm={() => resetPw.mutate(reset!)} onClose={() => setReset(null)} />
      {temp && <TempPassword value={temp.pw} name={temp.name} onClose={() => setTemp(null)} />}
    </div>
  );
}
