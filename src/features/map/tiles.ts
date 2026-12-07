/**
 * Nền bản đồ. OSM đã bỏ subdomain a/b/c. VITE_TILE_URL: URL máy chủ tile nội bộ khi không có internet,
 * hoặc "none" để tắt nền (chỉ vẽ ô lưới) và không sinh lỗi tải tile.
 */
const raw = import.meta.env.VITE_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_URL: string | null = raw === 'none' ? null : raw;
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
