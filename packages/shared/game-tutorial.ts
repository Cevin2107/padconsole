import type { GameId, RoomView } from "./model";
import { rules as colorRules } from "../../games/color-rush/config";

const tutorials: Partial<
  Record<
    GameId,
    { goal: string; controls: string[]; setup?: string; format?: string }
  >
> = {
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
    ],
    setup: "Chia đội, bình chọn sân rồi chọn chế độ thi đấu.",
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
