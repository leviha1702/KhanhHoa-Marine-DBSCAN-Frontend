import { useEffect } from 'react';
import { ButtonLink } from '../components/Button';
import { Icon } from '../components/Icon';

function StatusPage({ code, title, text }: { code: string; title: string; text: string }) {
  useEffect(() => { document.title = `${title} - Phân cụm vùng biển`; }, [title]);
  return (
    <div className="page"><div className="state" style={{ paddingTop: 96 }}>
      <Icon name="alert" size={32} />
      <p className="overline">{code}</p>
      <h1 style={{ fontSize: 26, lineHeight: '34px' }}>{title}</h1>
      <p className="text-long">{text}</p>
      <div className="row" style={{ justifyContent: 'center' }}><ButtonLink to="/">Về bản đồ</ButtonLink><ButtonLink variant="secondary" to="/dang-nhap">Đăng nhập</ButtonLink></div>
    </div></div>
  );
}

export const NotFoundPage = () => <StatusPage code="404" title="Không tìm thấy trang" text="Đường dẫn không tồn tại hoặc đã thay đổi." />;
export const ForbiddenPage = () => <StatusPage code="403" title="Bạn không có quyền vào trang này" text="Trang này dành cho vai trò khác. Đăng nhập bằng tài khoản phù hợp hoặc quay về bản đồ." />;
