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
/** F1.4 xóa mềm: ẩn khỏi danh sách, không đăng nhập được, khôi phục được. */
const CAN_DELETE = isAvailable('DELETE', '/users/0');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PW_MIN = 8;

/** Mật khẩu tạm ngẫu nhiên cùng dạng máy chủ sinh (Tmp-xxxxxxxxxx!). */
function randomPassword() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  return 'Tmp-' + Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => abc[n % abc.length]).join('') + '!';
}

function TempPassword({ value, onClose, name, email }: { value: string; onClose: () => void; name: string; email?: string }) {
  const toast = useToast();
  const copy = () => navigator.clipboard?.writeText(value).then(() => toast({ tone: 'success', title: 'Đã chép mật khẩu tạm' }), () => toast({ tone: 'error', title: 'Không chép được', text: 'Bôi đen mật khẩu rồi chép thủ công.' }));
  return (
    <Modal open title="Mật khẩu tạm" onClose={onClose} actions={<><Button variant="secondary" onClick={copy}>Chép mật khẩu</Button><Button onClick={onClose} data-autofocus>Đã ghi lại</Button></>}>
      <p className="text-long">Gửi thông tin đăng nhập này cho <b>{name}</b>. Người dùng đăng nhập bằng email và mật khẩu tạm, rồi bắt buộc đổi mật khẩu ngay lần đầu.</p>
      {email && <p className="text-small" style={{ marginTop: 12 }}>Email đăng nhập: <span className="mono">{email}</span></p>}
      <p className="section-band mono" style={{ fontSize: 18, marginTop: 8, userSelect: 'all' }}>{value}</p>
      <p className="text-small text-muted" style={{ marginTop: 8 }}>Mật khẩu chỉ hiện một lần, đóng hộp này là không xem lại được (khi đó dùng Đặt lại mật khẩu).</p>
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
  const [v, setV] = useState({ name: '', email: '', role: 'researcher' as Role, password: '' });
  const [local, setLocal] = useState<Record<string, string>>({});
  const [temp, setTemp] = useState<{ name: string; email?: string; pw: string } | null>(null);
  const [reset, setReset] = useState<User | null>(null);
  const [view, setView] = useState<'active' | 'deleted'>('active');
  const [del, setDel] = useState<User | null>(null);
  const deletedView = view === 'deleted';
  const users = useQuery({ queryKey: ['users', search, page, view], queryFn: () => adminApi.users(search, page, deletedView ? 'deleted' : undefined), placeholderData: (p) => p });
  const inv = () => qc.invalidateQueries({ queryKey: ['users'] });
  const clean = () => ({ name: v.name.trim().replace(/\s+/g, ' '), email: v.email.trim().toLowerCase(), role: v.role });
  // KT-TH-05: sửa chỉ gửi trường đã đổi; khóa/mở khóa là thao tác riêng (nút Khóa), không ghi đè trạng thái do người khác vừa đổi.
  const changed = (u: User) => { const c = clean(); return Object.fromEntries((['name', 'email', 'role'] as const).filter((k) => c[k] !== u[k]).map((k) => [k, c[k]])) as Partial<User>; };
  const save = useMutation({
    mutationFn: () => (form?.user
      ? adminApi.updateUser(form.user.id, changed(form.user)).then(() => null)
      : adminApi.createUser({ ...clean(), ...(v.password ? { password: v.password } : {}) }).then((r) => r.temporary_password)),
    onSuccess: (pw) => { inv(); toast({ tone: 'success', title: form?.user ? 'Đã lưu tài khoản' : 'Đã tạo tài khoản' }); if (pw) setTemp({ name: clean().name, email: clean().email, pw }); setForm(null); },
  });
  const set = (k: keyof typeof v, val: string) => { setV((x) => ({ ...x, [k]: val })); setLocal(({ [k]: _drop, ...rest }) => rest); };
  const toggle = useMutation({ mutationFn: (u: User) => adminApi.updateUser(u.id, { is_active: !u.is_active }), onSuccess: (u) => { inv(); toast({ tone: 'info', title: u.is_active ? 'Đã mở khóa tài khoản' : 'Đã khóa tài khoản' }); }, onError: (e) => toast({ tone: 'error', title: 'Không thực hiện được', text: (e as Error).message }) });
  const unlock = useMutation({ mutationFn: (u: User) => adminApi.updateUser(u.id, { unlock: true }), onSuccess: () => { inv(); toast({ tone: 'info', title: 'Đã gỡ khóa tạm' }); }, onError: (e) => toast({ tone: 'error', title: 'Không thực hiện được', text: (e as Error).message }) });
  const fail = (e: unknown) => toast({ tone: 'error', title: 'Không thực hiện được', text: (e as Error).message });
  const remove = useMutation({ mutationFn: (u: User) => adminApi.deleteUser(u.id), onSuccess: (_r, u) => { setDel(null); inv(); toast({ tone: 'success', title: `Đã xóa tài khoản ${u.name}`, text: 'Xem hoặc khôi phục ở bộ lọc Đã xóa.' }); }, onError: (e) => { setDel(null); fail(e); } });
  const restore = useMutation({ mutationFn: (u: User) => adminApi.restoreUser(u.id), onSuccess: (u) => { inv(); toast({ tone: 'success', title: `Đã khôi phục tài khoản ${u.name}`, text: u.is_active ? undefined : 'Tài khoản vẫn đang khóa như trước khi xóa.' }); }, onError: fail });
  const resetPw = useMutation({ mutationFn: (u: User) => adminApi.resetPassword(u.id), onSuccess: (r, u) => { setReset(null); setTemp({ name: u.name, pw: r.temporary_password }); } });
  const err = save.error as ApiError | null;
  const fe = (k: string) => local[k] ?? err?.errors?.[k];
  const open = (u: User | null) => { save.reset(); setLocal({}); setV(u ? { name: u.name, email: u.email, role: u.role, password: '' } : { name: '', email: '', role: 'researcher', password: '' }); setForm({ user: u }); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const c = clean();
    const l: Record<string, string> = {};
    if (!c.name) l.name = 'Vui lòng nhập họ tên.';
    if (!c.email) l.email = 'Vui lòng nhập email.';
    else if (!EMAIL_RE.test(c.email)) l.email = 'Email không hợp lệ (ví dụ ten@example.com).';
    if (!form?.user && v.password && v.password.length < PW_MIN) l.password = `Mật khẩu tạm tối thiểu ${PW_MIN} ký tự.`;
    setLocal(l);
    if (!Object.keys(l).length) save.mutate();
  };
  const lockedNow = (u: User) => u.locked_until && Date.parse(u.locked_until) > Date.now();
  return (
    <div className="page">
      <PageHeader overline="Quản trị" title="Tài khoản và phân quyền" code={CAN_RESET ? 'F1.4 · F1.5 · F1.7' : 'F1.4 · F1.5'}
        description={CAN_DELETE
          ? 'Khóa: tạm chặn đăng nhập, vẫn hiện trong danh sách. Xóa: ẩn tài khoản và hủy mọi phiên, nhưng chỉ là xóa mềm: lần chạy, bản công bố, nhật ký vẫn giữ tên người thực hiện; khôi phục được ở bộ lọc Đã xóa.'
          : 'Tài khoản không xóa, chỉ khóa: lần chạy, bản công bố và nhật ký vẫn giữ người thực hiện để truy vết và tái lập. Tài khoản bị khóa không đăng nhập được, phiên đang mở bị hủy; mở khóa lại bất cứ lúc nào.'} actions={<Button icon="plus" onClick={() => open(null)}>Thêm tài khoản</Button>} />
      <div className="section-band row" style={{ marginBottom: 16 }} role="search">
        <TextField label="Tìm theo tên hoặc email" type="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Nhập tên hoặc email" />
        {CAN_DELETE && (
          <SelectField label="Hiển thị" value={view} onChange={(e) => { setView(e.target.value as 'active' | 'deleted'); setPage(1); }}>
            <option value="active">Tài khoản đang dùng</option><option value="deleted">Đã xóa</option>
          </SelectField>
        )}
      </div>
      <QueryState query={users} loading={<SkeletonRows cols={6} />} isEmpty={(d) => !d.data.length} empty={<Empty title={search ? 'Không tìm thấy tài khoản' : deletedView ? 'Chưa xóa tài khoản nào' : 'Chưa có tài khoản'} />}>
        {(d) => (
          <>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Họ tên</th><th>Email</th><th>Vai trò</th><th>Trạng thái</th><th>{deletedView ? 'Xóa lúc' : 'Tạo lúc'}</th><th className="actions"><span className="sr-only">Thao tác</span></th></tr></thead>
              <tbody>{d.data.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}{u.id === me?.id && <span className="text-small text-muted"> (bạn)</span>}</td><td className="mono text-small">{u.email}</td><td>{ROLE_LABEL[u.role]}</td>
                  <td>{u.deleted_at ? <Badge tone="neutral">Đã xóa</Badge> : !u.is_active ? <Badge tone="danger">Đã khóa</Badge> : lockedNow(u) ? <Badge tone="warning">Khóa tạm</Badge> : <Badge tone="success">Hoạt động</Badge>}</td>
                  <td className="text-small">{fmtDateTime(u.deleted_at ?? u.created_at)}</td>
                  <td className="actions">
                    {u.deleted_at ? (
                      <Button variant="secondary" compact icon="refresh" loading={restore.isPending && restore.variables?.id === u.id} onClick={() => restore.mutate(u)}>Khôi phục</Button>
                    ) : (
                      <>
                        <Button variant="ghost" compact iconOnly icon="edit" onClick={() => open(u)}>{`Sửa ${u.name}`}</Button>
                        {lockedNow(u) && <Button variant="ghost" compact onClick={() => unlock.mutate(u)}>Gỡ khóa tạm</Button>}
                        {CAN_RESET && <Button variant="ghost" compact onClick={() => setReset(u)}>Đặt lại mật khẩu</Button>}
                        <Button variant="secondary" compact disabled={u.id === me?.id} onClick={() => toggle.mutate(u)}>{u.is_active ? 'Khóa' : 'Mở khóa'}</Button>
                        {CAN_DELETE && <Button variant="ghost" compact iconOnly icon="trash" disabled={u.id === me?.id} onClick={() => setDel(u)}>{`Xóa ${u.name}`}</Button>}
                      </>
                    )}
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
          <TextField label="Họ tên" required value={v.name} onChange={(e) => set('name', e.target.value)} error={fe('name')} maxLength={100} autoComplete="off" placeholder="Ví dụ Nguyễn Văn An" data-autofocus />
          <TextField label="Email" type="email" required value={v.email} onChange={(e) => set('email', e.target.value)} error={fe('email')} maxLength={191} autoComplete="off" spellCheck={false} placeholder="ten@example.com" disabled={Boolean(form?.user)}
            hint={form?.user ? 'Email là tên đăng nhập, không đổi ở đây.' : 'Dùng làm tên đăng nhập.'} />
          <SelectField label="Vai trò (F1.5)" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value as Role })} disabled={form?.user?.id === me?.id} hint={form?.user?.id === me?.id ? 'Không tự hạ quyền tài khoản đang đăng nhập.' : 'Người xem chỉ xem trang công khai, không vào khu nghiên cứu.'}>
            <option value="viewer">Người xem</option><option value="researcher">Nhà nghiên cứu</option><option value="admin">Quản trị viên</option>
          </SelectField>
          {!form?.user && (
            <div className="stack" style={{ gap: 4 }}>
              <TextField label="Mật khẩu tạm" value={v.password} onChange={(e) => set('password', e.target.value)} error={fe('password')} maxLength={255} autoComplete="new-password" spellCheck={false} style={{ fontFamily: 'var(--font-mono, monospace)' }} placeholder="Để trống: hệ thống tự sinh"
                hint={`Tối thiểu ${PW_MIN} ký tự. Sau khi lưu, mật khẩu hiện một lần để bạn gửi cho người dùng; họ phải đổi ở lần đăng nhập đầu.`} />
              <div><Button variant="ghost" compact onClick={() => set('password', randomPassword())}>Tạo mật khẩu ngẫu nhiên</Button></div>
            </div>
          )}
        </form>
      </Modal>
      <ConfirmDialog open={reset != null} title={`Đặt lại mật khẩu cho ${reset?.name}?`} message="Mật khẩu hiện tại hết hiệu lực; người dùng nhận mật khẩu tạm và phải đổi ở lần đăng nhập kế tiếp." confirmLabel="Cấp mật khẩu tạm"
        loading={resetPw.isPending} onConfirm={() => resetPw.mutate(reset!)} onClose={() => setReset(null)} />
      <ConfirmDialog open={del != null} title={`Xóa tài khoản ${del?.name}?`} danger confirmLabel="Xóa tài khoản" loading={remove.isPending}
        message={<>Tài khoản <span className="mono">{del?.email}</span> bị ẩn khỏi danh sách, mọi phiên đăng nhập bị hủy và không đăng nhập lại được. Lần chạy, bản công bố, nhật ký vẫn giữ tên người này. Khôi phục được ở bộ lọc <b>Đã xóa</b>; email không dùng lại được để tạo tài khoản mới.</>}
        onConfirm={() => remove.mutate(del!)} onClose={() => setDel(null)} />
      {temp && <TempPassword value={temp.pw} name={temp.name} email={temp.email} onClose={() => setTemp(null)} />}
    </div>
  );
}
