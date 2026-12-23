/**
 * Nền bản đồ. Mặc định Esri World Imagery (ảnh vệ tinh): đất liền màu tự nhiên, thấy rõ các đảo của Hoàng Sa, Trường Sa,
 * KHÔNG có chữ và KHÔNG có đường ranh giới (N14, đổi 2026-12-23 theo yêu cầu người dùng: màu đất liền đẹp hơn nền
 * Esri World Ocean Base). Không dùng nền OSM hay nền có chữ: nền OSM ghi tên Quần đảo Hoàng Sa, Trường Sa bằng chữ
 * Trung Quốc (西沙, 南沙). Tên địa danh tiếng Việt (có Hoàng Sa, Trường Sa thuộc Việt Nam) do vn-labels.ts vẽ đè lên;
 * biên giới quốc gia trên đất liền do borders.ts vẽ (Natural Earth, lọc theo quan điểm Việt Nam).
 * VITE_TILE_URL: URL máy chủ tile khác (vd. nội bộ khi không có internet; khi đó không vẽ nhãn tiếng Việt và biên giới
 * vì nền khác thường đã có), hoặc "none" để tắt nền (vẫn vẽ nhãn và biên giới).
 */
const custom = import.meta.env.VITE_TILE_URL as string | undefined;
export const DEFAULT_TILE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const raw = custom || DEFAULT_TILE_URL;
export const TILE_URL: string | null = raw === 'none' ? null : raw;
export const TILE_ATTRIBUTION = custom && custom !== 'none'
  ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  : 'Ảnh nền &copy; Esri, Maxar, Earthstar Geographics, GIS User Community · Biên giới: Natural Earth';
export const TILE_OPTIONS: { maxNativeZoom?: number } = custom ? {} : { maxNativeZoom: 18 };
/** Vẽ nhãn địa danh tiếng Việt và biên giới khi nền không có chữ, ranh giới (nền mặc định hoặc tắt nền). */
export const SHOW_VN_LABELS = !custom || custom === 'none';
