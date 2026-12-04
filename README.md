# KhanhHoa-Marine-DBSCAN-Frontend

Giao diện React của hệ thống phân cụm vùng biển theo nhiệt độ và độ mặn bằng DBSCAN cải tiến (thử nghiệm tại Khánh Hòa). Kiến trúc và lộ trình: repo chính `docs/02-ky-thuat/architecture.md`, `docs/03-san-pham/roadmap.md`.

**Giai đoạn hiện tại:** chạy với **dữ liệu mẫu**, chưa nối backend.

## Chạy

Cần Node 22+.

```bash
npm install
npm run dev        # http://localhost:8888
npm run build      # kiểm tra kiểu + build vào dist/
```

## Tài khoản thử (dữ liệu mẫu)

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
