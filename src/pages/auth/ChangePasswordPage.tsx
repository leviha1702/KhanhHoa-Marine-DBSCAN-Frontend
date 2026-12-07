import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../components/Button';
import { TextField } from '../../components/Field';
import { Alert } from '../../components/States';
import { useToast } from '../../components/Toast';
import { homeFor, useAuth } from '../../features/auth/AuthContext';
import { authApi } from '../../services/api';
import type { ApiError } from '../../services/types';

/** S04 - F1.3 đổi mật khẩu; F1.7 bắt buộc đổi sau khi được cấp mật khẩu tạm. */
export default function ChangePasswordPage() {
  const { me, refresh, forget } = useAuth();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const forced = sp.get('batbuoc') === '1' || me?.must_change_password;
  const [cur, setCur] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [local, setLocal] = useState<Record<string, string>>({});
  useEffect(() => { document.title = 'Đổi mật khẩu - Phân cụm vùng biển'; }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (!cur) l.cur = 'Nhập mật khẩu hiện tại.';
    if (pw.length < 8) l.pw = 'Ít nhất 8 ký tự.';
    if (pw !== pw2) l.pw2 = 'Mật khẩu nhập lại không khớp.';
    setLocal(l); setErr(null);
    if (Object.keys(l).length) return;
    setBusy(true);
    try {
      const r = await authApi.changePassword(cur, pw, pw2);
      if (r.relogin) {
        // Máy chủ đã đăng xuất mọi phiên của tài khoản (F1.3): đăng nhập lại bằng mật khẩu mới.
        // Xóa phiên ở client; RequireAuth chuyển về /dang-nhap (không kèm next), đăng nhập lại sẽ về trang chủ của vai trò.
        forget();
        toast({ tone: 'success', title: 'Đã đổi mật khẩu', text: 'Đăng nhập lại bằng mật khẩu mới.' });
        return;
      }
      toast({ tone: 'success', title: 'Đã đổi mật khẩu' });
      await refresh();
      nav(me ? homeFor(me.role) : '/', { replace: true });
    } catch (e2) { setErr(e2 as ApiError); } finally { setBusy(false); }
  };
  return (
    <div className="page" style={{ maxWidth: 480, paddingTop: 48 }}>
      <h1 style={{ fontSize: 26, lineHeight: '34px', marginBottom: 16 }}>Đổi mật khẩu</h1>
      {forced && <Alert tone="warning">Bạn đang dùng mật khẩu tạm do quản trị viên cấp. Đổi mật khẩu để tiếp tục.</Alert>}
      <form className="stack" style={{ marginTop: 16 }} onSubmit={submit} noValidate>
        {err && !err.errors && <Alert tone="danger">{err.message}</Alert>}
        <TextField label={forced ? 'Mật khẩu tạm' : 'Mật khẩu hiện tại'} type="password" autoComplete="current-password" required value={cur} onChange={(e) => setCur(e.target.value)} error={local.cur ?? err?.errors?.current_password} autoFocus />
        <TextField label="Mật khẩu mới" type="password" autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} hint="Ít nhất 8 ký tự." error={local.pw ?? err?.errors?.password} />
        <TextField label="Nhập lại mật khẩu mới" type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} error={local.pw2} />
        <div className="row">
          <Button type="submit" loading={busy}>Đổi mật khẩu</Button>
          {!forced && <Button variant="secondary" onClick={() => nav(-1)}>Hủy</Button>}
        </div>
      </form>
    </div>
  );
}
