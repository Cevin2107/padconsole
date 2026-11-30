# Tú lơ khơ trên Party Arena

Mở sảnh Party Arena trên TV hoặc laptop, cho người chơi quét QR, rồi chọn **Chọn game**, rồi chọn một game bài ở đầu danh sách. Đây là cùng phòng LAN với các mini game. Người chơi xem và điều khiển bài trên điện thoại ở cả hai hướng màn hình. Chủ phòng chọn luật trước khi bắt đầu. Có thể thêm bot để đủ bàn. Bot tự sẵn sàng và đánh theo bài của mình khi đến lượt. Mỗi bot chiếm một ghế.

## Poker Texas Hold’em · 2–10 người

Mặc định 1.000 chip ảo, blind 5/10. Có thể chỉnh riêng chip ban đầu, small blind và big blind. Stack được giữ qua các ván và nút dealer luân chuyển qua các ghế còn chip. Khi hòa, chip lẻ được chia theo thứ tự chơi bắt đầu từ ghế sau dealer. Khi hết giờ, server tự Check nếu được phép, nếu còn chip phải theo thì Fold. Chủ phòng có thể bật công bố bài của người vào Showdown. Mặc định TV chỉ hiện tên bộ và kết quả, để giữ bài riêng ngay cả khi ván đã chốt.

## Tiến lên miền Nam và miền Bắc · 2–4 người

Ván đầu cần có lá nhỏ nhất trong số bài được chia. Ván sau người về nhất mở đầu, hoặc ghế đầu tiên trong nhóm đồng thắng tới trắng. Bỏ lượt giữ nguyên cho đến khi vòng bài kết thúc. Miền Nam hỗ trợ chặt theo bảng tương thích và tùy chọn bốn đôi thông chặt ngoài lượt. Miền Bắc mặc định dùng đôi cùng màu, sảnh đồng chất và sám cô trùng tập hợp chất, với các tùy chọn nới lỏng riêng.

Đếm lá kết thúc ván khi có người về nhất. Mỗi lá còn lại trừ một điểm của người giữ và chuyển cho người về nhất. Cóng, thối heo, thối tứ quý và kết 3 bích mặc định có hệ số 0. Khi bật, các khoản này cũng chuyển điểm cho người về nhất. Cấm chốt heo ở miền Bắc chỉ áp dụng khi đang chặn. Người chỉ còn heo vẫn có thể mở vòng bằng heo. Các cấu hình tới trắng xử lý đồng thắng khi nhiều người cùng đạt.

Đền bài mặc định tắt. Nếu đặt số điểm lớn hơn 0, người vừa bỏ lượt ngay trước nước về nhất trong cùng vòng chuyển số điểm đó cho người về nhất. Qua vòng mới thì lượt bỏ trước đó không còn tính.

## Tấn · 2–6 người

Mặc định chia tám lá và đánh ngược chiều kim đồng hồ. Lá chủ được công khai và bốc cuối từ nọc. Mỗi lượt tấn giới hạn sáu lá, tám lá hoặc số lá người đỡ có khi bắt đầu, theo cài đặt. Người đỡ chạm chọn lá riêng, chọn ô tấn rồi xác nhận, hoặc kéo lá riêng lên ô cần đỡ. Người tấn chính được mời tấn thêm trước. Sau khi lượt kết thúc, bốc bù lần lượt từ người tấn chính đến người đỡ cuối cùng. Người còn bài cuối cùng khi nọc cạn thua.

## Xác minh

- `npm run build` kiểm tra kiểu dữ liệu và đóng gói tài nguyên offline.
- `npm test -- --exclude "**/.wrangler/**"` chạy kiểm thử luật và hồi quy.
- `npx playwright test tests/cards.spec.ts` chạy Chrome với TV và hai điện thoại cho từng game. Ảnh được lưu trong thư mục kết quả Playwright.
