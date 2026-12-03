import type { GameId, RoomView } from "./model";
import { rules as colorRules } from "../../games/color-rush/config";

const tutorials: Partial<
  Record<
    GameId,
    { goal: string; controls: string[]; setup?: string; format?: string }
  >
> = {
  "bird-count": {
    goal: "Đếm mọi chú chim trên đồng cỏ. Mỗi đáp án đúng ghi 1 điểm.",
    controls: ["COUNT cộng 1 cho mỗi chú chim.", "CONFIRM chốt ngay và khóa đáp án của bạn."],
    format: "Ván kết thúc khi mọi người đã chốt. Chung cuộc xếp theo số ván đúng rồi đến tổng thời gian của các ván đúng. Nhóm dẫn đầu có điểm và hòa cả hai chỉ chơi thêm một ván phụ.",
  },
  "symbol-survival": {
    goal: "Đứng trên ô đúng ký hiệu khi sàn sụp. Người trụ lại cuối cùng thắng.",
    controls: ["Kéo cần để chạy", "Lướt để vượt một ô trống", "Đẩy đối thủ khỏi sàn"],
    setup: "Nhìn màn hình chung để biết ký hiệu an toàn.",
  },
  "crown-capture": {
    goal: "Chạm để nhặt vương miện và giữ càng lâu càng tốt.",
    controls: ["Joystick để chạy.", "Chạm PUNCH để đấm, giữ để tích lực.", "DASH để lao nhanh. ITEM để dùng vật phẩm đang mang."],
    setup: "Bình chọn đấu trường rồi tìm nhân vật có tên bạn trên màn hình chung.",
    format: "120 giây. Mỗi giây giữ vương miện ghi 1 điểm, nhân đôi trong 20 giây cuối."
  },
  "forklift-frenzy": {
    goal: "Lấy pallet giữa kho và giao vào ô mang tên bạn. Xe trụ lại cuối cùng chiến thắng.",
    controls: ["Kéo joystick để lái. Kéo ngược hướng để lùi.", "Hạ càng sát sàn, tiến thẳng đến pallet và đợi viền sáng. Giữ NÂNG để nâng kiện hàng.", "Vào ô giao, giữ HẠ và lùi ra. HẤT để tung hàng, BOOST để tăng tốc."],
    setup: "Tìm ô giao hàng mang tên bạn ở Busy Warehouse.",
    format: "Mỗi vòng 1 phút 30 giây. Người giao ít kiện nhất bị loại. Khi hòa, xét điểm hàng trong vòng rồi đến tổng số kiện và điểm đã giao. Nếu vẫn hòa, hệ thống chọn ngẫu nhiên một người trong nhóm hòa.",
  },
  "gift-thief": {
    goal: "Mang quà về căn cứ để ghi điểm. Hết giờ, người có tổng giá trị quà cao nhất thắng.",
    controls: ["Kéo joystick để di chuyển.", "NHẶT / THẢ để lấy quà trên sàn hoặc trong kho đối thủ.", "ĐẤM làm đối thủ rơi quà. DASH để thoát nhanh. VẬT PHẨM kích hoạt đồ hỗ trợ."],
    setup: "Bình chọn bản đồ rồi tìm căn cứ mang tên bạn.",
    format: "120 giây. 30 giây cuối xuất hiện thêm quà hiếm. Hòa điểm thì so số hộp đã gửi.",
  },
  sumo: {
    goal: "Đẩy đối thủ khỏi đảo. Mỗi người còn trên đảo khi hết hiệp nhận 1 điểm.",
    controls: ["Joystick để di chuyển", "DASH để lao và đẩy đối thủ"],
    setup: "Bình chọn đấu trường trên điện thoại.",
    format: "Đảo thu hẹp từ giây 30 và thu nhanh hơn từ giây 60.",
  },
  color: {
    goal: "Chiếm nhiều ô nhất khi hết giờ. Đi qua ô của đối thủ để đổi màu ô.",
    controls: ["Joystick để di chuyển và tô ô", "DASH để băng qua nhiều ô"],
  },
  "bomb-tag": {
    goal: "Là người sống cuối cùng. Bom phát nổ sau 10–20 giây.",
    controls: [
      "Joystick để di chuyển",
      "Chạm đối thủ để truyền bom",
      "DASH để thoát",
    ],
  },
  "animal-kart": {
    goal: "Hoàn thành các vòng đua và về đích trước đối thủ.",
    controls: [
      "Trái / Phải để đánh lái",
      "Giữ GAS để tăng tốc",
      "BRAKE để phanh hoặc lùi",
      "DRIFT khi vào cua",
      "ITEM để dùng vật phẩm",
    ],
    setup: "Bình chọn đường đua trên điện thoại.",
  },
  "animal-football": {
    goal: "Phối hợp để ghi bàn và thắng theo luật của chế độ đã chọn.",
    controls: [
      "Joystick để di chuyển",
      "Giữ SPRINT để chạy nhanh",
      "PASS để chuyền",
      "Giữ rồi thả SHOOT để sút",
      "Nhặt vật phẩm và bấm SKILL để dùng",
    ],
    setup: "Chia đội, bình chọn sân rồi chọn chế độ thi đấu.",
  },
  "animal-kitchen": {
    goal: "Cùng hoàn thành các món trên hàng đơn và xoay vòng đĩa sạch.",
    controls: ["Joystick để di chuyển", "NHẶT / ĐẶT để chuyển đồ", "Giữ LÀM để thái, rửa hoặc dập lửa", "NÉM để chuyền và LƯỚT để di chuyển nhanh"],
    setup: "Bình chọn căn bếp trên điện thoại.",
  },
  zombie: {
    goal: "Sống qua 10 đợt và đánh bại King Zombo.",
    controls: [
      "Joystick để di chuyển · tự động tấn công",
      "DASH để né",
      "SKILL để dùng kỹ năng vũ khí",
      "Giữ REVIVE khi đứng gần đồng đội bị hạ",
    ],
    setup: "Bình chọn bản đồ, chọn độ khó và trang bị vũ khí.",
  },
};

export function gameTutorial(room: RoomView) {
  const tutorial = tutorials[room.game];
  if (!tutorial) return;
  return {
    ...tutorial,
    format:
      room.game === "color"
        ? (room.colorSeconds ?? colorRules.defaultDuration) + " giây mỗi hiệp."
        : tutorial.format,
  };
}
