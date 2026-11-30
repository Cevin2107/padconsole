// Shared by the lobby and the authoritative room.
const entries = [
  ['storm','Bão Sao','Arcade 2D','✸','blue',1,4,'Thu hồi lõi năng lượng, né bão và đưa lõi về trạm.'],
  ['neon','Hẻm Sao','Đua 3D','◆','lilac',1,4,'Lái tàu qua các cổng năng lượng, né khối chắn và dùng khiên đúng lúc.'],
  ['rebound','Xưởng Nảy','Arcade 2D','▦','peach',1,1,'Điều khiển thanh nảy, phá gạch bọc thép và dùng xung để bẻ hướng bóng.'],
  ['spy','Ai nằm vùng?','Suy luận','◉','lilac',4,9,'Nói gợi ý, tìm người không biết từ bí mật.'],
  ['draw','Nét nguệch ngoạc','Sáng tạo','✎','peach',3,9,'Một người vẽ trên điện thoại. Cả nhóm đoán từ.'],
  ['quiz','Chớp kiến thức','Đố vui','✦','lime',1,9,'Ba câu hỏi, mỗi câu đúng thêm một điểm.'],
  ['geo','Kinh tuyến lạc lối','Đố vui','◎','blue',1,9,'Chọn tọa độ gần địa danh nhất trong ba lượt.'],
  ['friends','Cùng tần số','Tiệc tùng','♥','peach',2,9,'Dự đoán lựa chọn của người được hỏi.'],
  ['talk','Chuyền câu hỏi','Tiệc tùng','?','lilac',2,9,'Mỗi lượt chọn một người chia sẻ. Có thể bỏ qua.'],
  ['beat','Mã phách','Nhịp điệu','♫','blue',1,9,'Nhìn tiết tấu ký hiệu, rồi gõ lại trên tay cầm.'],
  ['territory','Vườn ô vuông','Chiến thuật','▦','lime',2,9,'Chiếm ô kề vùng của mình. Hết lượt, ai có nhiều ô hơn thắng.'],
  ['carry','Trạm giao hàng','Hợp tác','▣','peach',2,4,'Luân phiên đẩy kiện hàng qua chướng ngại để về đích.'],
  ['football','Sân bóng bàn cờ','Thể thao','●','lime',2,4,'Hai đội luân phiên di chuyển và đẩy bóng vào lưới.'],
  ['rally','Vòng cua giấy','Đua xe','◆','blue',2,4,'Chọn làn và tốc độ. Né ô xấu để cán đích trước.'],
  ['hide','Tín hiệu trong sương','Suy luận','◈','lilac',2,9,'Một người giấu đèn hiệu. Những người còn lại dò vị trí.'],
  ['duel','Đòn đối đòn','Đối kháng','✹','peach',2,4,'Chọn đòn, đỡ hoặc nạp lực. Các lựa chọn mở cùng lúc.'],
  ['rescue','Đường dây cứu hộ','Hợp tác','✚','blue',2,4,'Từng người mở một bước trong tuyến đường giải cứu.'],
  ['defense','Ca trực sao băng','Hợp tác','✶','lime',2,4,'Chia nhau chặn các tuyến có thiên thạch qua ba đợt.'],
];
const actionGames = new Set(['storm','neon','rebound']);
const allGames = entries.map(([id,title,genre,icon,color,min,max,description]) =>
  ({id,title,genre,icon,color,min,max,description,available:actionGames.has(id),arcade:actionGames.has(id)}));
export const catalog = allGames.filter(game=>game.available);
export const games = Object.fromEntries(allGames.map(game => [game.id, game]));
