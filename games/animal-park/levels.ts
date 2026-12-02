export interface Platform { x: number; y: number; w: number; h: number; travel?: number }
export interface ParkLevel {
  title: string; hint: string; platforms: Platform[]; keys: [number, number][];
  exit: [number, number]; plate?: { x: number; y: number; w: number; gate: number; need: number };
  box?: { x: number; y: number; need: number }; rope?: number;
}
const slab = (x: number, y: number, w: number, travel?: number): Platform => ({ x, y, w, h: 180, travel });
const step = (x: number, y: number, w: number): Platform => ({ x, y, w, h: 24 });
export const meadow: readonly ParkLevel[] = [
  { title: "Qua lạch đầu tiên", hint: "Nhảy qua lạch, nhặt chìa khóa và đợi cả đội ở cổng.", platforms: [slab(45, 705, 596), slab(734, 705, 814), step(921, 635, 175)], keys: [[1002, 592]], exit: [1440, 705] },
  { title: "Vai kề vai", hint: "Đứng trên vai đồng đội để với tới chìa khóa.", platforms: [slab(45, 705, 1500), step(460, 637, 184), step(681, 587, 210)], keys: [[755, 459]], exit: [1440, 705] },
  { title: "Giữ công tắc", hint: "Cùng đứng lên bàn đạp. Khi đủ người, cổng mở cho cả đội.", platforms: [slab(45, 705, 1500), step(1090, 630, 160)], keys: [[1168, 588]], exit: [1440, 705], plate: { x: 587, y: 705, w: 180, gate: 890, need: 2 } },
  { title: "Chuyến hàng nặng", hint: "Cùng đẩy thùng về sát bậc gỗ rồi dùng thùng để nhảy lên.", platforms: [slab(45, 705, 1500), step(978, 607, 275)], keys: [[1125, 556]], exit: [1440, 705], box: { x: 585, y: 705, need: 2 } },
  { title: "Dây qua suối", hint: "Cả đội nối dây. Dùng bè qua suối và đợi bạn khi dây căng.", platforms: [slab(45, 705, 554), slab(975, 705, 572), { x: 588, y: 690, w: 224, h: 26, travel: 168 }], keys: [[1255, 659]], exit: [1440, 705], rope: 125 },
  { title: "Hội hoa đồng cỏ", hint: "Mở cổng, lấy cả hai chìa khóa và cùng về đích.", platforms: [slab(45, 705, 845), slab(994, 705, 553), step(418, 628, 140), step(1110, 615, 210)], keys: [[484, 577], [1205, 494]], exit: [1440, 705], plate: { x: 663, y: 705, w: 145, gate: 830, need: 2 } },
];

export function parkLevel(index: number, players: number): ParkLevel {
  const level = meadow[index] ?? meadow[0];
  const weight = (n: number) => Math.min(players, n + Number(players >= 6));
  return {
    ...level,
    keys: level.keys.map(([x, y], k) => [x, y - (players >= 6 && (index === 1 || index === 5 && k === 1) ? 24 : 0)]),
    plate: level.plate && { ...level.plate, w: level.plate.w + (players >= 6 ? 38 : 0), need: weight(level.plate.need) },
    box: level.box && { ...level.box, need: weight(level.box.need) },
    rope: level.rope && level.rope - (players >= 6 ? 10 : 0),
  };
}

