# Báo cáo kiểm thử · Sumo Battle Island Knockout

Ứng dụng chạy qua Socket.IO trên LAN. Sumo dùng bước mô phỏng 60 Hz và host nội suy giữa các snapshot 30 Hz. Tất cả đồ họa và âm thanh đã được đóng gói cục bộ.

| Kiểm tra | Kết quả |
| --- | --- |
| TypeScript và Vite production build | Đạt |
| Kiểm tra định dạng bằng Prettier | Đạt cho các tệp thay đổi |
| Vitest | 99 bài đạt. Sumo bao phủ tám hướng, thả joystick, dash và hồi chiêu, đối đầu đối xứng, cụm 10 võ sĩ, ngắt kết nối, rơi đồng thời, hết giờ và đảo thu hẹp |
| Playwright qua máy chủ thật | Hai tay cầm trình duyệt và tám client Socket.IO, thao tác dash, tạm dừng, tải lại tay cầm, chế độ khán giả, bảng điểm và tái đấu |
| Bot và mô phỏng input có trễ | 20 lượt mô phỏng với 2, 4, 6, 8 và 10 người. Độ trễ đầu vào được tạo bằng hàng đợi 50 hoặc 100 ms |
| 20 hiệp liên tiếp trong Chrome | Đạt trên bản Canvas cuối, với input bot trễ luân phiên 50/100 ms. Canvas được dọn sau mỗi hiệp. JS heap sau thu gom tăng 1.222 KiB từ hiệp 3 đến hiệp 20, dưới ngưỡng 8 MiB của bài thử |
| Hồi quy game và giải đấu | 12 game chạy tới bảng điểm. Giải ba chặng giữ đúng điểm cộng dồn |
| Benchmark Chrome 1920 × 1080 trên loopback | 72 mẫu với 10 kết nối. p50 46 ms, p95 54 ms, snapshot 30 Hz. Trung vị khoảng cách khung hình 7 ms khi Chrome headless dùng nhịp vẽ tự nhiên |

Benchmark đo từ lúc client gửi input đến lúc host nội suy và vẽ khung có input đó. Con số khung hình headless không đại diện tần số thực tế của TV. Bài heap chỉ đo bộ nhớ JavaScript của tab. Chưa đo độ trễ trên Wi‑Fi vật lý, chưa xác nhận FPS khi xuất TV hay haptic trên iOS/Android thật.

Tham chiếu kỹ thuật [Fixed timestep](https://gafferongames.com/post/fix_your_timestep/) · [Phaser TimeStep 3.90](https://docs.phaser.io/api-documentation/3.90.0/class/core-timestep) · [Playwright CDPSession](https://playwright.dev/docs/api/class-cdpsession)

## Ảnh thực tế

- [Sảnh](test-results/sumo-release/arena-two-browser-controll-3c23b-nnect-spectator-and-rematch/sumo-lobby.png)
- [Đảo Cát với 10 người](test-results/sumo-release/arena-two-browser-controll-3c23b-nnect-spectator-and-rematch/sumo-island.png)
- [Tay cầm Chrome mô phỏng](test-results/sumo-release/arena-two-browser-controll-3c23b-nnect-spectator-and-rematch/sumo-controller.png)
- [Kết quả](test-results/sumo-release/arena-two-browser-controll-3c23b-nnect-spectator-and-rematch/sumo-results.png)

