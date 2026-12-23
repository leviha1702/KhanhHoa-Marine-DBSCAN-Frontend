/**
 * Nền bản đồ. Mặc định Esri World Ocean Base: nền biển có độ sâu, đường bờ, KHÔNG có chữ và đường ranh giới hành chính.
 * Không dùng nền OSM: nền OSM ghi tên Quần đảo Hoàng Sa, Trường Sa bằng chữ Trung Quốc (西沙, 南沙) và vẽ ranh giới
 * hành chính của Trung Quốc quanh quần đảo. Tên địa danh tiếng Việt (có Hoàng Sa, Trường Sa thuộc Việt Nam) do
 * vn-labels.ts vẽ đè lên. Nền này chỉ có ô tới mức phóng 10, phóng to hơn thì Leaflet phóng ảnh mức 10.
 * VITE_TILE_URL: URL máy chủ tile khác (vd. nội bộ khi không có internet; khi đó không vẽ nhãn tiếng Việt vì nền khác
 * thường đã có chữ), hoặc "none" để tắt nền (vẫn vẽ nhãn tiếng Việt).
 */
const custom = import.meta.env.VITE_TILE_URL as string | undefined;
const raw = custom || 'https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}';
export const TILE_URL: string | null = raw === 'none' ? null : raw;
export const TILE_ATTRIBUTION = custom && custom !== 'none'
  ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  : 'Nền &copy; Esri (GEBCO, NOAA, CHS, OSU, UNH, CSUMB, National Geographic, DeLorme, NAVTEQ)';
export const TILE_OPTIONS: { maxNativeZoom?: number } = custom ? {} : { maxNativeZoom: 10 };
/** Vẽ nhãn địa danh tiếng Việt khi nền không có chữ (nền mặc định hoặc tắt nền). */
export const SHOW_VN_LABELS = !custom || custom === 'none';
