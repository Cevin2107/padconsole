# Tình trạng nghiệm thu

## Color Rush 2.0

- Classic Mode chơi theo luật chiếm lãnh thổ trong Đền Vàng. Máy chủ chạy 60 tick/giây, gửi vị trí tối đa 30 lần/giây và gửi thay đổi chủ ô bằng gói tin có revision. Host nhận lại toàn bộ sàn nếu phát hiện mất một gói thay đổi, lúc vào lại, và định kỳ.
- Vitest đạt 24/24. Các ca Color Rush gồm bảo toàn điểm với 2, 5 và 10 người, gói thay đổi bị mất, giao góc, đồng thời chiếm một ô, dash, ngắt kết nối, kết thúc hiệp và đồng hạng.
- Playwright trên Chrome đã chạy một hiệp 30 giây với hai tay cầm mô phỏng. Đã kiểm tra dash ghi điểm, tải lại host giữ nguyên điểm, trở lại trận, hết giờ, bảng điểm và tái đấu.
- Sau khi gộp sân tĩnh thành một texture, phép đo riêng của Color Rush trên loopback với 10 kết nối có p50 57 ms, p95 82 ms, khoảng 59 FPS và 30 snapshot/giây. Mốc dưới 80 ms qua LAN vật lý và 60 FPS ổn định ở 1080p vẫn cần nghiệm thu. Chưa thử 2–10 điện thoại vật lý, chưa đo rò bộ nhớ sau 20 trận.
- Golden Temple là bản đồ của Classic Mode. Các bản đồ mở rộng và chế độ Team, Power-up, Chaos nằm ở các ưu tiên sau trong thiết kế.

Party Arena chạy trên Node.js, React, TypeScript strict, Vite, Tailwind, Phaser 3.90, Express, Socket.IO và Zod. Lockfile khóa các gói được cài. Luật chơi chạy trên máy chủ với bước cố định 60 Hz và gửi snapshot ở 30 Hz. Cửa sổ host nội suy vị trí trước khi vẽ.

## Kết quả trên máy phát triển

| Kiểm tra | Kết quả |
| --- | --- |
| TypeScript strict và Vite production build | Đạt |
| Vitest | 15/15. Bao gồm va chạm 10 người, dash, nhiều người rơi cùng tick, thu vòng, vật phẩm, đồng hạng và cơ chế các game |
| Playwright | 4/4 qua hai lượt chạy. Sumo có hai tay cầm Chrome và tám kết nối Socket.IO. Kiểm tra tạm dừng, tải lại để vào lại ghế, chuyển sang khán giả và tái đấu |
| Vòng đời 12 game | Mỗi game chạy một trận hai người đến bảng điểm trên máy chủ thật bằng các client tự động |
| Độ trễ input tới khung hình host | 73 mẫu trên loopback với 10 kết nối, p50 56 ms, p95 72 ms, khoảng 30 snapshot/s và 56 FPS theo trung vị khoảng cách khung hình |

Phép đo độ trễ lấy timestamp lúc gửi input ở client và lúc host sau nội suy vẽ khung mang input đó. Hai tiến trình dùng chung đồng hồ Windows. Kết quả phản ánh phiên chạy loopback trên laptop này. Mốc 80 ms trên LAN vật lý và 60 FPS khi trình chiếu TV vẫn cần nghiệm thu.

## Các mục còn mở

- Chạy trên iPhone Safari, Chrome Android, TV HDMI và đo p95 bằng điện thoại thật trên Wi-Fi.
- Chơi thử cả 12 game với nhóm 2–10 người để tinh chỉnh cân bằng, đọc HUD ở 2–4 mét và xác nhận cảm giác điều khiển từng game. Bài Sumo trên Chrome sử dụng thiết bị giả lập.
- Các game dùng bộ nhân vật, hiệu ứng và nhạc nền tạo cục bộ dùng chung. Một số dùng xe hoặc đạo cụ riêng. Sân được vẽ thủ tục, nên tiêu chí tilemap và âm nhạc riêng cho mọi game chưa đủ để đánh dấu đạt.
- Chế độ giải đấu hỗ trợ 3, 5 hoặc 10 chặng. Bài kiểm thử đã chơi hết một giải ba chặng bằng hai client Socket.IO và đối chiếu bảng điểm. Một giải đầy đủ trên thiết bị thật vẫn cần chạy qua.

