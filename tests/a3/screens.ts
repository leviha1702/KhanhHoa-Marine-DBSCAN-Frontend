import type { Role } from './a3-helpers';

export type Screen = { name: string; path: string; role: Role; fx: string; lh?: 'both' | 'desktop' };
/** Màn hình trong phạm vi A3 và vai phù hợp để mở. ':run' được thay bằng id lần chạy thật lấy qua API. */
export const SCREENS: Screen[] = [
  { name: 'ban-do-cong-khai', path: '/', role: 'anon', fx: 'F6.1', lh: 'both' },
  { name: 'so-sanh-ban-do', path: '/so-sanh-ban-do', role: 'anon', fx: 'F6.7' },
  { name: 'so-sanh-cong-khai', path: '/so-sanh', role: 'anon', fx: 'F5.4' },
  { name: 'dang-nhap', path: '/dang-nhap', role: 'anon', fx: 'F1.1', lh: 'both' },
  { name: 'doi-mat-khau', path: '/doi-mat-khau', role: 'viewer', fx: 'F1.3' },
  { name: 'khong-co-quyen', path: '/khong-co-quyen', role: 'anon', fx: 'F1.5' },
  { name: 'trang-404', path: '/a3-khong-ton-tai', role: 'anon', fx: '-' },
  { name: 'app-chay', path: '/app/chay', role: 'researcher', fx: 'F4.1-F4.5' },
  { name: 'app-lo', path: '/app/lo', role: 'researcher', fx: 'F4.6' },
  { name: 'app-lan-chay', path: '/app/lan-chay', role: 'researcher', fx: 'F4.7', lh: 'both' },
  { name: 'app-lan-chay-chi-tiet', path: '/app/lan-chay/:run', role: 'researcher', fx: 'F4.7/F5.1/F6.3' },
  { name: 'app-mau-cau-hinh', path: '/app/mau-cau-hinh', role: 'researcher', fx: 'F4.2' },
  { name: 'app-so-sanh', path: '/app/so-sanh', role: 'researcher', fx: 'F5.2-F5.3', lh: 'both' },
  { name: 'app-on-dinh', path: '/app/on-dinh', role: 'researcher', fx: 'F5.5' },
  { name: 'app-bao-cao', path: '/app/bao-cao', role: 'researcher', fx: 'F6.6' },
  { name: 'app-du-lieu', path: '/app/du-lieu', role: 'researcher', fx: 'F2.4-F2.6' },
  { name: 'app-mang-luoi', path: '/app/mang-luoi', role: 'researcher', fx: 'F3.1-F3.4' },
  { name: 'app-thong-bao', path: '/app/thong-bao', role: 'researcher', fx: 'F1.10' },
  { name: 'qt-vung', path: '/app/quan-tri/vung', role: 'admin', fx: 'F2.1-F2.3', lh: 'both' },
  { name: 'qt-cong-bo', path: '/app/quan-tri/cong-bo', role: 'admin', fx: 'F6.2' },
  { name: 'qt-tai-khoan', path: '/app/quan-tri/tai-khoan', role: 'admin', fx: 'F1.4/F1.7' },
  { name: 'qt-nhat-ky', path: '/app/quan-tri/nhat-ky', role: 'admin', fx: 'F1.6' },
  { name: 'qt-phan-hoi', path: '/app/quan-tri/phan-hoi', role: 'admin', fx: 'F1.8' },
  { name: 'qt-hang-doi', path: '/app/quan-tri/hang-doi', role: 'admin', fx: 'F1.9' },
];

/** Vai không có quyền -> nơi phải về. */
export const DENIED: { path: string; role: Role; to: RegExp }[] = [
  { path: '/app/lan-chay', role: 'anon', to: /\/dang-nhap\?next=%2Fapp%2Flan-chay$/ },
  { path: '/doi-mat-khau', role: 'anon', to: /\/dang-nhap$/ },
  { path: '/app/quan-tri/vung', role: 'anon', to: /\/dang-nhap\?next=/ },
  { path: '/app/lan-chay', role: 'viewer', to: /\/khong-co-quyen$/ },
  { path: '/app/so-sanh', role: 'viewer', to: /\/khong-co-quyen$/ },
  { path: '/app/quan-tri/cong-bo', role: 'viewer', to: /\/khong-co-quyen$/ },
  { path: '/app/quan-tri/vung', role: 'researcher', to: /\/khong-co-quyen$/ },
  { path: '/app/quan-tri/tai-khoan', role: 'researcher', to: /\/khong-co-quyen$/ },
  { path: '/app/quan-tri/hang-doi', role: 'researcher', to: /\/khong-co-quyen$/ },
  { path: '/app/chay', role: 'admin', to: /\/khong-co-quyen$/ },
  { path: '/app/lo', role: 'admin', to: /\/khong-co-quyen$/ },
  { path: '/app/bao-cao', role: 'admin', to: /\/khong-co-quyen$/ },
];
