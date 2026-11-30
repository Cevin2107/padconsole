# Tụ Tập

## Mục tiêu

Nhóm bạn dùng một TV hoặc laptop làm màn hình chung và điện thoại làm tay cầm. Phòng giữ tối đa 9 người. Thiết kế ưu tiên 4 người, dùng tiếng Việt và mở trực tiếp trong trình duyệt. Một nhóm có thể chơi nhiều ván và đổi trò trong cùng phòng.

## Tình huống sử dụng

| Người dùng | Hành động | Kết quả |
| --- | --- | --- |
| Người mở màn hình chung | Tạo phòng, phóng toàn màn hình, chia sẻ QR hoặc mã | Người chơi nhận đúng liên kết và thấy phòng chung |
| Người chơi | Quét mã hoặc nhập mã và tên | Có một chỗ riêng trong sảnh, tên trùng được báo lỗi |
| Trưởng phòng | Chọn trò và bắt đầu | Sảnh đồng bộ trò đang chọn. Máy chủ kiểm tra số người |
| Người chơi | Xem vai, vẽ, nhập tọa độ hoặc bấm lựa chọn tùy trò | Tay cầm hiển thị đúng hành động. Mỗi lượt được kiểm tra tại máy chủ |
| Người chơi | Tải lại cùng tab | Khôi phục chỗ và trạng thái từ mã phiên |
| Màn hình chung | Bỏ chỗ ở sảnh khi thiết bị không quay lại | Có thể mời người mới. Điện thoại đứng đầu danh sách làm trưởng phòng |
| Trưởng phòng | Dừng ván hoặc chơi tiếp | Quay lại sảnh và giữ danh sách người chơi |
| Cả nhóm | Mở lại phòng cũ sau khi hết hạn | Phòng hết hiệu lực 12 giờ sau khi tạo |

## Luật chơi và danh mục

Thư viện công khai tập trung vào ba trò hành động. Bão Sao 2D và Hẻm Sao 3D hỗ trợ 1–4 người. Xưởng Nảy 2D dành cho một người. Có thể chơi solo ngay trên thiết bị hoặc kết nối tay cầm từ phòng.

Màn hình party chạy mô phỏng theo khung hình. Tay cầm gửi trạng thái nút qua WebSocket. Máy chủ lưu điểm khi ván kết thúc. Tải lại màn hình party giữa ván sẽ khởi động lại mô phỏng. Danh mục game cũ được giữ trong mã để các phòng đang chơi có thể kết thúc ván.

## Kiến trúc và phát hành

Cloudflare Worker phục vụ giao diện và API. Mỗi mã phòng ánh xạ đến một Durable Object SQLite. Giao dịch ghi dữ liệu kiểm tra phiên, lượt, quyền và giới hạn. Phòng đẩy trạng thái theo thay đổi qua WebSocket. Khi đường này gián đoạn, thiết bị tự kết nối lại và lấy trạng thái qua HTTP với khoảng chờ tăng dần khi có lỗi. Máy chủ chỉ trả dữ liệu riêng cho đúng tay cầm.

Thanh trạng thái trên TV và điện thoại ghi phương thức kết nối và thời gian khứ hồi đo từ thiết bị đến máy chủ phòng. TV hiện thêm số đo WebSocket của từng tay cầm trong sảnh và trong ván. Số đo HTTP dự phòng bao gồm thời gian lấy trạng thái. Các số đo này không phải độ trễ trực tiếp giữa hai thiết bị.

Chạy bằng `npm ci` và `npm run dev`. Trên máy đang chạy, mở địa chỉ mà Wrangler in ra. Khi thử nhiều máy, mở địa chỉ IP cùng mạng Wi-Fi ngay trên màn hình chung để QR trỏ tới địa chỉ mà điện thoại có thể truy cập. Triển khai trên tài khoản Cloudflare của dự án bằng `npm run deploy`.

## Tiêu chí kiểm thử

Khi máy chủ cục bộ đang chạy ở cổng 8787, dùng `npm test` cho các luồng phòng và từng trò. Dùng `node tests/browser-smoke.js` để chơi hết ván từng trò trong Chrome, ghi ảnh gameplay cục bộ và thử chạm tay cầm lên màn hình party. Đặt `PARTY_BROWSER` nếu Chrome nằm ở đường dẫn khác.

- Tạo phòng, tải giao diện, sinh QR, nhập phòng, dung lượng 9 người, tên trùng và mã sai.
- Chọn game, kiểm tra quyền và số người, hoàn tất từng trò, trở về sảnh.
- Gửi hành động đồng thời, chặn yêu cầu trùng hoặc cũ, giữ kín từ và lựa chọn.
- Mở màn hình lớn và tay cầm ở kích thước điện thoại. Kiểm tra tương tác chạm, tải lại tab và chuyển lượt.

