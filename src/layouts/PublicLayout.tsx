import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { Button, ButtonLink } from '../components/Button';
import { useAuth, homeFor } from '../features/auth/AuthContext';
import { FeedbackDialog } from '../features/feedback/FeedbackDialog';
import { NotificationBell } from '../features/notifications/NotificationBell';
import { UserMenu } from './UserMenu';

export function Brand() {
  return (
    <Link to="/" className="brand">
      <img src="/favicon.svg" width="28" height="28" alt="" />
      <span>Phân cụm vùng biển<small>DBSCAN cải tiến · thử nghiệm Khánh Hòa</small></span>
    </Link>
  );
}

export const PUBLIC_NAV = [
  { to: '/', label: 'Bản đồ', end: true },
  { to: '/so-sanh-ban-do', label: 'Hai bản đồ song song' },
  { to: '/so-sanh', label: 'So sánh phương pháp' },
];

export function PublicLayout() {
  const { me } = useAuth();
  const [fb, setFb] = useState(false);
  const [menu, setMenu] = useState(false);
  return (
    <>
      <a href="#main" className="skip-link">Bỏ qua tới nội dung</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Button variant="ghost" iconOnly icon="menu" className="menu-toggle" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>Mở menu</Button>
          <Brand />
          <nav className="topnav" aria-label="Trang công khai">
            {PUBLIC_NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end}>{n.label}</NavLink>)}
          </nav>
          <div className="topbar-actions">
            <Button variant="ghost" icon="message" aria-label="Phản hồi" onClick={() => setFb(true)}><span className="hide-md">Phản hồi</span></Button>
            {me ? (
              <>
                {/* BUG-R2-13: đang bị bắt đổi mật khẩu thì API khu làm việc bị chặn (403), không hiện lối vào và chuông thông báo */}
                {me.role !== 'viewer' && !me.must_change_password && <><ButtonLink variant="secondary" compact className="hide-sm" to={homeFor(me.role)}>Khu làm việc</ButtonLink>
                <NotificationBell /></>}
                <UserMenu />
              </>
            ) : <ButtonLink variant="secondary" to="/dang-nhap">Đăng nhập</ButtonLink>}
          </div>
        </div>
        {menu && (
          <nav className="mobile-nav" aria-label="Trang công khai" style={{ background: 'var(--color-primary-hover)', padding: '4px 12px 12px' }}>
            {PUBLIC_NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} onClick={() => setMenu(false)} style={{ display: 'block', color: '#fff', padding: '10px 8px', textDecoration: 'none' }}>{n.label}</NavLink>)}
            {me && me.role !== 'viewer' && <NavLink to={homeFor(me.role)} onClick={() => setMenu(false)} style={{ display: 'block', color: '#fff', padding: '10px 8px', textDecoration: 'none', fontWeight: 600 }}>Khu làm việc</NavLink>}
          </nav>
        )}
      </header>
      <main id="main" className="public-main" tabIndex={-1}><Outlet /></main>
      <FeedbackDialog open={fb} onClose={() => setFb(false)} />
    </>
  );
}
