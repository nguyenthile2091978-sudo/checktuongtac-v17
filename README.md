# NORTH STAR (NS Check) — Bản Web Động v17 (Kết nối Supabase)

## Tệp cần mở để dán khóa Supabase
- `supabase-config.js`: Dán `Project URL` và `anon public key` của Supabase (2 dòng duy nhất).
- `supabase_setup.sql`: Copy toàn bộ dán vào Supabase -> SQL Editor -> bấm Run (1 lần duy nhất).

## Tính năng web động đã tích hợp sẵn
1. **Tài khoản & Đồng bộ Tủ thuốc đám mây (`user_cabinets`)**: Đăng nhập Email/Mật khẩu để đồng bộ đơn thuốc nền giữa điện thoại và máy tính.
2. **Thu thập báo lỗi tập trung (`error_reports`)**: Phiếu báo lỗi người dùng gửi sẽ đổ thẳng về Supabase.
3. **Thống kê lượt tra cứu ẩn danh (`search_logs`)**: Tự ghi nhận top thuốc/dược liệu được tìm nhiều nhất.
4. **Bảng Quản trị (`⚙️ Quản trị`) & Cập nhật dữ liệu trực tuyến (`hdi_datasets`)**: Chỉ tài khoản trong bảng `admin_users` mới thấy nút Quản trị; cập nhật dữ liệu thuốc trực tiếp trên web mà không cần deploy lại Netlify (0 credit).
