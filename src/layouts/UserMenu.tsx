import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { useAuth } from '../features/auth/AuthContext';
import { USE_MOCK } from '../services/client';
import { ROLE_LABEL } from '../utils/format';

export function UserMenu() {
  const { me, logout } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (!me) return null;
  // KT-E2E-01: về trang chủ trước khi xóa phiên, nếu không RequireAuth của /app chuyển sang /dang-nhap?next=<trang cũ>.
  const doLogout = async () => { setOpen(false); nav('/', { replace: true }); await logout(); toast({ tone: 'info', title: 'Đã đăng xuất' }); };
  const resetMock = async () => {
    const { resetMockDb } = await import('../services/mock/db');
    resetMockDb();
    window.location.href = '/dang-nhap';
  };
  return (
    <div className="dropdown" ref={ref}>
      <Button variant="ghost" icon="user" aria-label={me.name} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        <span className="hide-md">{me.name}</span>
      </Button>
      {open && (
        <div className="menu" role="menu" style={{ color: 'var(--color-text)' }}>
          <div style={{ padding: '6px 10px', fontSize: 14 }}><b>{me.name}</b><br /><span className="text-small text-muted">{me.email} · {ROLE_LABEL[me.role]}</span></div>
          <div className="menu-sep" />
          <Link role="menuitem" className="menu-item" to="/doi-mat-khau" onClick={() => setOpen(false)}><Icon name="shield" />Đổi mật khẩu</Link>
          {/* KT-TH-08: thông báo (F1.10) chỉ có trong khu nghiên cứu/quản trị; viewer không vào được /app. */}
          {me.role !== 'viewer' && <Link role="menuitem" className="menu-item" to="/app/thong-bao" onClick={() => setOpen(false)}><Icon name="bell" />Thông báo</Link>}
          {USE_MOCK && <button role="menuitem" type="button" className="menu-item" onClick={resetMock}><Icon name="refresh" />Đặt lại dữ liệu mẫu</button>}
          <div className="menu-sep" />
          <button role="menuitem" type="button" className="menu-item" onClick={doLogout}><Icon name="logout" />Đăng xuất</button>
        </div>
      )}
    </div>
  );
}
