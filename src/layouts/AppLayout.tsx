import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { useAuth } from '../features/auth/AuthContext';
import { FeedbackDialog } from '../features/feedback/FeedbackDialog';
import { NotificationBell } from '../features/notifications/NotificationBell';
import { USE_MOCK } from '../services/client';
import type { Role } from '../services/types';
import { RegionProvider, useRegion } from '../store/RegionContext';
import { Brand } from './PublicLayout';
import { UserMenu } from './UserMenu';

/** ready: trang đã nối API thật (Đợt 1, Đ5). Trang khác vẫn mở được nhưng ghi rõ "Đợt sau" khi chạy với API thật. */
const GROUPS: { title: string; roles: Role[]; items: { to: string; label: string; icon: string; code: string; ready?: true }[] }[] = [
  { title: 'Nghiên cứu', roles: ['researcher'], items: [
    { to: '/app/chay', label: 'Cấu hình và chạy', icon: 'run', code: 'S05', ready: true },
    { to: '/app/lo', label: 'Chạy hàng loạt', icon: 'batch', code: 'S06', ready: true },
    { to: '/app/lan-chay', label: 'Lịch sử lần chạy', icon: 'log', code: 'S07', ready: true },
    { to: '/app/mau-cau-hinh', label: 'Mẫu cấu hình', icon: 'template', code: 'S10', ready: true },
  ] },
  { title: 'Đánh giá', roles: ['researcher', 'admin'], items: [
    { to: '/app/so-sanh', label: 'So sánh phương pháp', icon: 'chart', code: 'S03', ready: true },
    { to: '/app/on-dinh', label: 'Độ ổn định (ARI)', icon: 'stability', code: 'S08', ready: true },
  ] },
  { title: 'Đánh giá', roles: ['researcher'], items: [
    { to: '/app/bao-cao', label: 'Xuất báo cáo', icon: 'report', code: 'S09', ready: true },
  ] },
  { title: 'Dữ liệu', roles: ['researcher', 'admin'], items: [
    { to: '/app/du-lieu', label: 'Dữ liệu và thống kê', icon: 'database', code: 'S11', ready: true },
    { to: '/app/mang-luoi', label: 'Mạng lưới', icon: 'network', code: 'S13', ready: true },
  ] },
  { title: 'Quản trị', roles: ['admin'], items: [
    { to: '/app/quan-tri/vung', label: 'Vùng và dữ liệu', icon: 'map', code: 'S12', ready: true },
    { to: '/app/quan-tri/cong-bo', label: 'Công bố kết quả', icon: 'publish', code: 'S14', ready: true },
    { to: '/app/lan-chay', label: 'Lần chạy (xem)', icon: 'log', code: 'S07', ready: true },
    { to: '/app/quan-tri/tai-khoan', label: 'Tài khoản', icon: 'users', code: 'S15', ready: true },
    { to: '/app/quan-tri/nhat-ky', label: 'Nhật ký hệ thống', icon: 'shield', code: 'S16', ready: true },
    { to: '/app/quan-tri/phan-hoi', label: 'Phản hồi', icon: 'message', code: 'S17', ready: true },
    { to: '/app/quan-tri/hang-doi', label: 'Hàng đợi', icon: 'batch', code: 'N6', ready: true },
  ] },
];

function RegionSwitcher() {
  const { regionId, region, regions, setRegionId, loading } = useRegion();
  return (
    <div className="sidebar-group region-switch">
      <label className="caption" htmlFor="region-switch" style={{ display: 'block', color: 'var(--color-text-muted)', padding: '0 8px', marginBottom: 6, textTransform: 'uppercase' }}>Vùng làm việc</label>
      <select id="region-switch" className="select" value={regionId ?? ''} disabled={loading || !regions.length} onChange={(e) => setRegionId(Number(e.target.value))}>
        {loading && <option value="">Đang tải...</option>}
        {regions.map((r) => <option key={r.id} value={r.id}>{r.name}{r.has_data ? '' : ' (chưa có dữ liệu)'}</option>)}
      </select>
      {region && !region.has_data && <p className="text-small" style={{ color: 'var(--color-warning-text)', padding: '6px 8px 0' }}>Vùng chưa có dữ liệu. Quản trị viên nhập dữ liệu ở trang Vùng và dữ liệu.</p>}
    </div>
  );
}

export function AppLayout() {
  const { me } = useAuth();
  const [open, setOpen] = useState(false);
  const [fb, setFb] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  if (!me) return null;
  const groups = GROUPS.filter((g) => g.roles.includes(me.role));
  const merged = groups.reduce<typeof GROUPS>((acc, g) => {
    const prev = acc.find((x) => x.title === g.title);
    if (prev) prev.items.push(...g.items); else acc.push({ ...g, items: [...g.items] });
    return acc;
  }, []);
  return (
    <RegionProvider>
      <a href="#main" className="skip-link">Bỏ qua tới nội dung</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Button variant="ghost" iconOnly icon="menu" className="menu-toggle" aria-expanded={open} aria-controls="sidebar" onClick={() => setOpen((o) => !o)}>Mở menu điều hướng</Button>
          <Brand />
          <nav className="topnav" aria-label="Trang công khai">
            <NavLink to="/" end>Bản đồ công khai</NavLink>
          </nav>
          <div className="topbar-actions">
            <Button variant="ghost" icon="message" aria-label="Phản hồi" onClick={() => setFb(true)}><span className="hide-sm">Phản hồi</span></Button>
            <NotificationBell />
            <UserMenu />
          </div>
        </div>
      </header>
      <div className="app-shell">
        <nav id="sidebar" className={`sidebar${open ? ' is-open' : ''}`} aria-label="Khu làm việc">
          <RegionSwitcher />
          {merged.map((g) => (
            <div key={g.title} className="sidebar-group">
              <h2>{g.title}</h2>
              {g.items.map((it) => (
                <NavLink key={it.to + it.label} to={it.to} end={it.to === '/app/lan-chay' ? false : undefined}>
                  <Icon name={it.icon} />{it.label}{!USE_MOCK && !it.ready && <span className="nav-later" title="Chưa có API thật, làm ở đợt sau">Đợt sau</span>}
                </NavLink>
              ))}
            </div>
          ))}
          <div className="sidebar-group">
            <h2>Công khai</h2>
            <NavLink to="/" end><Icon name="map" />Bản đồ công khai</NavLink>
            <NavLink to="/so-sanh-ban-do"><Icon name="compare" />Hai bản đồ song song</NavLink>
          </div>
        </nav>
        <div className={`sidebar-backdrop${open ? ' is-open' : ''}`} onClick={() => setOpen(false)} aria-hidden="true" />
        <main id="main" className="app-main" tabIndex={-1}><Outlet /></main>
      </div>
      <FeedbackDialog open={fb} onClose={() => setFb(false)} />
    </RegionProvider>
  );
}
