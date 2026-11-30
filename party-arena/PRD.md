# Party Arena · PRD triển khai

Đặc tả Party Arena 1.0 và Sumo Battle do người dùng cung cấp là tiêu chuẩn nghiệm thu. Party Arena nằm trong thư mục riêng để có thể chạy độc lập với dự án trước đó.

- Express và Socket.IO phục vụ phòng trên LAN. React cung cấp hai giao diện riêng. Phaser render TV theo thiết kế 1920 × 1080.
- Máy chủ quyết định vật lý, va chạm, vật phẩm, seed và điểm. Input quá 500 ms được đưa về trung tính. Ghế ngắt kết nối được giữ 30 giây.
- Luồng hỗ trợ sẵn sàng, hướng dẫn, đếm ngược, tạm dừng, xem trận sau loại, kết quả, tái đấu và đổi game trong phòng.
- Registry kết hợp luật và đồ họa từ 12 thư mục game. Tournament quy đổi thứ hạng theo từng chặng.
- Xem [kết quả nghiệm thu](IMPLEMENTATION_STATUS.md) để đối chiếu thiết bị và giới hạn đã xác minh.

