# Party Arena

Bộ mini game 2D tiếng Việt cho 2–10 người. Laptop chạy máy chủ, xuất màn hình lên TV qua HDMI. Điện thoại trên cùng mạng Wi-Fi hoặc LAN làm tay cầm.

1. Cài Node.js 22.12 trở lên trên Windows. Mở `START_GAME.bat` trong thư mục này.
2. Chọn địa chỉ IPv4 mà điện thoại có thể truy cập nếu Windows hiện nhiều địa chỉ.
3. Chuyển cửa sổ host lên TV. Quét QR từ điện thoại, nhập tên và bấm **Sẵn sàng**.
4. Chọn game hoặc giải đấu, xem hướng dẫn rồi bắt đầu.

Lần đầu cần Internet để chạy `npm ci`. Sau khi build thành công, máy chủ, hình và âm thanh đều chạy cục bộ. Host mặc định ở `http://localhost:4310`. Nếu điện thoại không truy cập được, kiểm tra cùng mạng và Windows Firewall. Cho phép Node.js trên mạng riêng hoặc tạo quy tắc inbound cho TCP 4310 trên hồ sơ Private. Script giữ nguyên cấu hình Firewall.

Từ thư mục này, dùng `npm run build`, `npm start`, `npm test` và `npm run qa`. Bộ Playwright dùng Chrome đã cài trên máy. Có thể đặt `ARENA_IP` và `PORT` khi khởi động thủ công.

### Deploy lên Cloudflare

Party Arena dùng Workers Static Assets và Durable Objects SQLite trên gói Workers Free. Kết nối Worker `padconsole` với nhánh `main`, để thư mục gốc mặc định, để trống lệnh build và đặt lệnh deploy là `npm run deploy`. Lệnh deploy tự build giao diện. Bản này giữ lớp Durable Object `Room` và migration `v1` để cập nhật Worker hiện có.

Để deploy từ máy, chạy `npm ci`, `npx wrangler login` rồi `npm run deploy`. Mở URL Worker để tạo phòng và quét mã QR bằng điện thoại. Bộ mô phỏng realtime lưu trận đang chơi trong bộ nhớ của Durable Object. Nếu đối tượng được khởi động lại, người chơi tạo phòng mới.

[Luật chơi](GAME_DESIGN.md) · [Giấy phép](ASSET_LICENSES.md) · [Nghiệm thu](IMPLEMENTATION_STATUS.md) · [Kiểm thử Sumo](TEST_REPORT.md)

