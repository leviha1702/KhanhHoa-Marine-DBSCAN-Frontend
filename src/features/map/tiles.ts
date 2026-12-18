/**
 * Nền bản đồ. Mặc định máy chủ tile OSM của OpenStreetMap Đức (cùng kiểu OSM chuẩn, có đường bờ, địa danh):
 * một số mạng tại Việt Nam chặn DNS tile.openstreetmap.org (NXDOMAIN kể cả qua 8.8.8.8, kiểm 2026-12-16) nên nền
 * OSM gốc không hiện; CARTO nay đòi khóa API. VITE_TILE_URL: URL máy chủ tile khác (vd. nội bộ khi không có
 * internet), hoặc "none" để tắt nền (chỉ vẽ ô lưới) và không sinh lỗi tải tile.
 */
const raw = import.meta.env.VITE_TILE_URL || 'https://tile.openstreetmap.de/{z}/{x}/{y}.png';
export const TILE_URL: string | null = raw === 'none' ? null : raw;
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
