import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../components/Button';
import { TextField } from '../../components/Field';
import { Alert } from '../../components/States';
import { nextFor, useAuth } from '../../features/auth/AuthContext';
import { USE_MOCK } from '../../services/client';
import type { ApiError } from '../../services/types';

const DEMO = [
  { role: 'Quản trị viên', email: 'admin@khdb.test', password: 'Admin@123' },
  { role: 'Nhà nghiên cứu', email: 'researcher@khdb.test', password: 'Research@123' },
  { role: 'Bắt đổi mật khẩu (F1.7)', email: 'newuser@khdb.test', password: 'Temp@1234' },
];

/** S04 - F1.1 đăng nhập; khóa tạm 15 phút sau 5 lần sai. */
export default function LoginPage() {
  const { me, login } = useAuth();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  useEffect(() => { document.title = 'Đăng nhập - Phân cụm vùng biển'; }, []);
  if (me) return <Navigate to={me.must_change_password ? '/doi-mat-khau?batbuoc=1' : nextFor(me.role, sp.get('next'))} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!email || !password) { setErr(Object.assign(new Error('Nhập email và mật khẩu.'), { status: 422 }) as ApiError); return; }
    setBusy(true);
    try {
      const u = await login(email, password);
      nav(u.must_change_password ? '/doi-mat-khau?batbuoc=1' : nextFor(u.role, sp.get('next')), { replace: true });
    } catch (e2) { setErr(e2 as ApiError); } finally { setBusy(false); }
  };

  return (
    <div className="page" style={{ maxWidth: 440, paddingTop: 48 }}>
      <p className="overline">Khu nghiên cứu và quản trị</p>
      <h1 style={{ fontSize: 26, lineHeight: '34px', marginBottom: 20 }}>Đăng nhập</h1>
      <form className="stack" onSubmit={submit} noValidate>
        {err && <Alert announce tone={err.status === 429 || err.status === 403 ? 'warning' : 'danger'}>{err.message}{err.errors?.email && <><br />{err.errors.email[0]}</>}</Alert>}
        <TextField label="Email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={Boolean(err) || undefined} autoFocus />
        <TextField label="Mật khẩu" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" block loading={busy}>Đăng nhập</Button>
        <Alert tone="info"><b>Chưa có tài khoản?</b> Tài khoản Nhà nghiên cứu do quản trị viên cấp. Liên hệ quản trị viên để được tạo tài khoản và nhận mật khẩu tạm.</Alert>
        <p className="text-small text-muted">Người xem không cần đăng nhập: bản đồ và bảng so sánh đã công bố mở công khai. Quên mật khẩu: liên hệ quản trị viên để được cấp mật khẩu tạm.</p>
      </form>
      {!USE_MOCK && import.meta.env.DEV && (
        <section className="section-band" style={{ marginTop: 24 }} aria-label="Tài khoản thử môi trường Dev">
          <p className="caption" style={{ marginBottom: 8 }}>TÀI KHOẢN THỬ (DEV, API THẬT)</p>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.6 }}>
            {(['admin', 'researcher', 'viewer'] as const).map((r) => (
              <li key={r}><button type="button" className="btn btn-ghost btn-compact" onClick={() => setEmail(`${r}@khdb.test`)}><span className="mono">{r}@khdb.test</span></button></li>
            ))}
          </ul>
          <p className="text-small text-muted" style={{ marginTop: 8 }}>Mật khẩu: biến <span className="mono">SEED_*_PASSWORD</span> trong <span className="mono">.env</span> của repo Backend. Mật khẩu của chế độ dữ liệu mẫu không dùng được ở đây.</p>
        </section>
      )}
      {USE_MOCK && (
        <section className="section-band" style={{ marginTop: 24 }} aria-label="Tài khoản thử">
          <p className="caption" style={{ marginBottom: 8 }}>TÀI KHOẢN THỬ (DỮ LIỆU MẪU)</p>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.6 }}>
            {DEMO.map((d) => (
              <li key={d.email}>{d.role}: <button type="button" className="btn btn-ghost btn-compact" onClick={() => { setEmail(d.email); setPassword(d.password); }}><span className="mono">{d.email}</span></button> / <span className="mono">{d.password}</span></li>
            ))}
            <li>Tài khoản bị khóa: <span className="mono">locked@khdb.test</span> / <span className="mono">Locked@123</span></li>
          </ul>
        </section>
      )}
    </div>
  );
}
