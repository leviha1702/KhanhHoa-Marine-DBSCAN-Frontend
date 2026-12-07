# KhanhHoa-Marine-DBSCAN-Frontend

Giao diện React của hệ thống phân cụm vùng biển theo nhiệt độ và độ mặn bằng DBSCAN cải tiến (thử nghiệm tại Khánh Hòa). Kiến trúc và lộ trình: repo chính `docs/02-ky-thuat/architecture.md`, `docs/03-san-pham/roadmap.md`.

**Giai đoạn hiện tại:** Đợt 1 đã nối API thật cho F1.1-F1.5, F2.1, F2.3-F2.6, F3.1-F3.4, F6.1, F6.2, F6.6. Chức năng đợt sau báo "Chưa có ở Đợt 1" khi chạy với API thật.

| Chế độ | Bật bằng | Tài khoản |
|---|---|---|
| API thật (mặc định trong docker compose của repo INfra) | `VITE_USE_MOCK=false` | Do `DevAccountSeeder` của Backend tạo, xem mục dưới |
| Dữ liệu mẫu (chạy riêng frontend) | không đặt `VITE_USE_MOCK` | Bảng "Tài khoản thử (dữ liệu mẫu)" |

Biến khác: `VITE_PROXY_TARGET` (đích proxy `/api`, `/sanctum`, mặc định `http://localhost:8080`), `VITE_TILE_URL` (nền bản đồ; `none` để tắt).

## Tài khoản thử (API thật)

`admin@khdb.test`, `researcher@khdb.test`, `viewer@khdb.test`. Mật khẩu là giá trị `SEED_ADMIN_PASSWORD`, `SEED_RESEARCHER_PASSWORD`, `SEED_VIEWER_PASSWORD` trong `.env` của repo Backend (không ghi ở đây). Mật khẩu dữ liệu mẫu bên dưới **không** dùng được với API thật.

## Chạy

Cần Node 22+.

```bash
npm install
npm run dev        # http://localhost:8888
npm run build      # kiểm tra kiểu + build vào dist/
```

## Tài khoản thử (dữ liệu mẫu, chỉ khi không nối backend)

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Quản trị viên | admin@khdb.test | Admin@123 |
| Nhà nghiên cứu | researcher@khdb.test | Research@123 |
| Bị bắt đổi mật khẩu (F1.7) | newuser@khdb.test | Temp@1234 |
| Tài khoản đã khóa | locked@khdb.test | Locked@123 |

Người xem không cần đăng nhập. Sai mật khẩu 5 lần thì tài khoản bị khóa tạm 15 phút. Thao tác thử được lưu trong localStorage của trình duyệt; đặt lại bằng menu tài khoản, mục **Đặt lại dữ liệu mẫu**.

## Mô phỏng trạng thái

Thêm tham số vào bất kỳ đường dẫn nào (giữ trong phiên trình duyệt):

| Tham số | Kết quả |
|---|---|
| `?mock=empty` | API danh sách trả rỗng |
| `?mock=error` | API GET trả lỗi 500 |
| `?mock=slow` | Mỗi API chậm 2,5 giây |
| `?mock=off` | Về bình thường |

## Dữ liệu mẫu

- `public/mock/`: sinh bởi `scripts/generate-mock-data.py` từ CSV GLORYS12V1 thật (`../data/copernicus/khanh_hoa_2020_2024.csv`): lưới 1.076 ô, giá trị 60 tháng, nhãn cụm và chỉ số của 180 lần chạy. Nhãn cụm và chỉ số được tính bằng một bản DBSCAN numpy đơn giản **chỉ để giao diện có dữ liệu**, không phải kết quả của thuật toán PHP chính thức.
- `src/services/mock/`: bộ giả lập API cùng đường dẫn, mã lỗi và trạng thái hàng đợi như architecture §10.

Sinh lại: `npm run mock:data` (cần Python có numpy, pandas).

## Nối API thật

Đặt `VITE_USE_MOCK=false` (xem `.env.example`). Mọi lời gọi đi qua `src/services/client.ts` → axios (`/api/v1`, cookie Sanctum, XSRF). Hàm API ở `src/services/api.ts`, kiểu dữ liệu theo ERD ở `src/services/types.ts`.

## Cấu trúc

```
src/
├── components/   # nút, ô nhập, modal, toast, tab, trạng thái tải/rỗng/lỗi (theo DESIGN.md)
├── features/     # auth, map (Leaflet canvas), charts (Chart.js), notifications, feedback
├── layouts/      # trang công khai, khu nghiên cứu/quản trị
├── pages/        # public (S01-S03), auth (S04), app (S05-S11), admin (S12-S17)
├── routes/       # route + chặn theo vai trò
├── services/     # client, api, types, mock
├── styles/       # tokens.css = DESIGN.md §9
└── utils/
```

Nền bản đồ: OpenStreetMap (cần Internet), làm tối bằng CSS theo DESIGN.md. Dữ liệu: E.U. Copernicus Marine Service Information.
