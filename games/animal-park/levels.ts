export interface Platform { x: number; y: number; w: number; h: number; travel?: number; rise?: number; signal?: string; disabled?: boolean; riders?: number | "team"; requiredRide?: boolean }
export interface TownSwitch { id: string; x: number; y: number; width: number; need: number; latch?: boolean; cargo?: string; requires?: string }
export interface TownCargo { id: string; x: number; y: number; need: number; min: number; max: number }
export interface TownGate { x: number; top: number; bottom: number; signals: string[] }
export interface ParkLevel {
  title: string; hint: string; platforms: Platform[]; keys: [number, number][];
  width?: number;
  exit: [number, number]; plate?: { x: number; y: number; w: number; gate: number; need: number };
  box?: { x: number; y: number; need: number; dock?: number }; rope?: number;
  spawn?: { x: number; y: number; spacing?: number };
  secondSpawn?: { x: number; y: number; spacing?: number };
  traffic?: { x: number; y: number; span: number; speed: number; stop?: string }[];
  switches?: TownSwitch[]; cargo?: TownCargo[]; gates?: TownGate[]; required?: string[];
}
const slab = (x: number, y: number, w: number, travel?: number): Platform => ({ x, y, w, h: 180, travel });
const step = (x: number, y: number, w: number): Platform => ({ x, y, w, h: 24 });
export const meadow: readonly ParkLevel[] = [
  { title: "Qua lạch đầu tiên", hint: "Nhảy qua lạch, nhặt chìa khóa và đợi cả đội ở cổng.", platforms: [slab(45, 705, 596), slab(734, 705, 814), step(921, 635, 175)], keys: [[1002, 592]], exit: [1440, 705] },
  { title: "Vai kề vai", hint: "Đứng trên vai đồng đội để với tới chìa khóa.", platforms: [slab(45, 705, 1500), step(460, 637, 184), step(681, 587, 210)], keys: [[755, 427]], exit: [1440, 705] },
  { title: "Giữ công tắc", hint: "Cùng đứng lên bàn đạp. Khi đủ người, cổng mở cho cả đội.", platforms: [slab(45, 705, 1500), step(1090, 630, 160)], keys: [[1168, 588]], exit: [1440, 705], plate: { x: 587, y: 705, w: 180, gate: 890, need: 2 } },
  { title: "Chuyến hàng nặng", hint: "Đẩy thùng vào ô vàng, rồi dùng làm bậc lên lấy chìa khóa.", platforms: [slab(45, 705, 1500), step(978, 574, 275)], keys: [[1125, 527]], exit: [1440, 705], box: { x: 585, y: 705, need: 2, dock: 905 } },
  { title: "Dây qua suối", hint: "Cả đội lên bè và ở lại đến khi bè tới bờ bên kia.", platforms: [slab(45, 705, 554), slab(975, 705, 572), { x: 588, y: 690, w: 224, h: 26, travel: 168, requiredRide: true }], keys: [[1255, 659]], exit: [1440, 705], rope: 125 },
  { title: "Hội hoa đồng cỏ", hint: "Mở cổng, lấy cả hai chìa khóa và cùng về đích.", platforms: [slab(45, 705, 845), slab(994, 705, 553), step(418, 628, 140), step(1110, 615, 210)], keys: [[484, 577], [1205, 455]], exit: [1440, 705], plate: { x: 663, y: 705, w: 145, gate: 830, need: 2 } },
];

const street = slab(45, 705, 1500);
const town: readonly ParkLevel[] = [
  {
    title: "Người giữ cửa", hint: "Giữ bàn đạp A. Người qua trước nhấn B để mở đường cho người giữ cửa.",
    platforms: [street, step(1080, 631, 195)], keys: [[1180, 590]], exit: [1450, 705],
    switches: [{ id: "A", x: 665, y: 705, width: 90, need: 1 }, { id: "B", x: 936, y: 705, width: 86, need: 1, latch: true }],
    gates: [{ x: 790, top: 374, bottom: 705, signals: ["A", "B"] }], required: ["B"], rope: 305,
  },
  {
    title: "Chuyến hàng cồng kềnh", hint: "Cùng đẩy thùng ◆ vào ô đỗ rồi xếp chồng trên ban công để lấy chìa.",
    platforms: [street, step(946, 604, 310), step(1166, 541, 190)], keys: [[1225, 378]], exit: [1450, 705],
    cargo: [{ id: "◆", x: 472, y: 705, need: 2, min: 400, max: 924 }],
    switches: [{ id: "◆", x: 846, y: 705, width: 82, need: 1, cargo: "◆", latch: true }],
    required: ["◆"],
  },
  {
    title: "Những mái nhà", hint: "Leo lên mái phía đông, mở cửa gác rồi vòng về cổng trên mái phía tây.",
    platforms: [street, step(1030, 632, 330), step(784, 560, 360), step(548, 483, 340), step(315, 405, 338), step(85, 334, 335)],
    keys: [[1094, 584], [580, 433]], exit: [190, 334],
    switches: [{ id: "A", x: 865, y: 560, width: 163, need: 1, latch: true }],
    gates: [{ x: 430, top: 119, bottom: 483, signals: ["A"] }], required: ["A"],
  },
  {
    title: "Cầu của tình bạn", hint: "Đủ người ở A để dựng cầu. Nhóm bờ bên kia nhấn B để gọi các bạn còn lại.",
    platforms: [slab(45, 705, 551), slab(1006, 705, 542), { ...step(581, 703, 439), signal: "A" }, step(1220, 636, 177)],
    keys: [[1290, 585]], exit: [1450, 705],
    switches: [{ id: "A", x: 428, y: 705, width: 155, need: 1 }, { id: "B", x: 1020, y: 705, width: 102, need: 1, latch: true, requires: "A" }],
    required: ["B"], rope: 560,
  },
  {
    title: "Giao hàng đúng chỗ", hint: "Đưa thùng ◆ và ● vào đúng ô. Hai ô lần lượt mở hai cổng giao hàng.",
    platforms: [street, step(1310, 634, 154)], keys: [[1382, 587]], exit: [1480, 705],
    cargo: [{ id: "◆", x: 490, y: 705, need: 2, min: 378, max: 714 }, { id: "●", x: 910, y: 705, need: 2, min: 878, max: 1165 }],
    switches: [{ id: "◆", x: 641, y: 705, width: 94, need: 1, cargo: "◆", latch: true }, { id: "●", x: 1080, y: 705, width: 106, need: 1, cargo: "●", latch: true }],
    gates: [{ x: 789, top: 345, bottom: 705, signals: ["◆"] }, { x: 1240, top: 345, bottom: 705, signals: ["●"] }], required: ["◆", "●"],
  },
  {
    title: "Lễ hội thị trấn", hint: "Chở hàng để bật cầu trượt. Lấy chìa trên cả hai mái trước khi tới quảng trường.",
    platforms: [slab(45, 705, 608), slab(1050, 705, 498), step(365, 632, 213),
      { ...step(631, 692, 232), travel: 193, signal: "◆", requiredRide: true }, step(1135, 632, 208), step(1218, 564, 216)],
    keys: [[457, 587], [1344, 514]], exit: [1470, 705],
    cargo: [{ id: "◆", x: 454, y: 705, need: 2, min: 370, max: 576 }],
    switches: [{ id: "◆", x: 511, y: 705, width: 90, need: 1, cargo: "◆", latch: true },
      { id: "A", x: 1165, y: 632, width: 115, need: 1, latch: true }],
    gates: [{ x: 1387, top: 318, bottom: 705, signals: ["A"] }], required: ["◆", "A"],
  },
];

const city: readonly ParkLevel[] = [
  { title: "Thang máy cả đội", hint: "Chờ cả đội lên thang rồi cùng lên các tầng để lấy chìa.", platforms: [
    street, { ...step(480, 702, 220), rise: 241, riders: "team", requiredRide: true }, step(711, 461, 209), step(915, 392, 254), step(1165, 319, 371),
  ], keys: [[795, 415]], exit: [1436, 319], rope: 345 },
  { title: "Đèn xanh, đèn đỏ", hint: "Giữ công tắc A để dừng xe ở ngã tư. Người qua trước bật B để khóa đèn đỏ.", platforms: [street, step(1139, 633, 205)],
    keys: [[1245, 578]], exit: [1475, 705], traffic: [{ x: 705, y: 705, span: 255, speed: 2.9, stop: "A" }],
    switches: [{ id: "A", x: 480, y: 705, width: 85, need: 1 }, { id: "B", x: 895, y: 705, width: 80, need: 1, latch: true, requires: "A" }], required: ["B"], rope: 480 },
  { title: "Chuyến xe buýt cuối cùng", hint: "Tập trung cả đội lên xe. Xe chỉ rời bến khi đủ người.", platforms: [
    slab(45, 705, 559), slab(1051, 705, 497), { ...step(570, 693, 238), travel: 264, riders: "team", requiredRide: true }, step(1094, 631, 205),
  ], keys: [[1180, 584]], exit: [1468, 705] },
  { title: "Tòa nhà hai mặt", hint: "Hai nhóm lên sân chung. Nhấn công tắc phía mình để mở đường cho nhóm kia.", platforms: [
    street, step(502, 632, 184), step(914, 630, 184), step(562, 560, 476), step(703, 486, 193),
  ], spawn: { x: 570, y: 705, spacing: 38 }, secondSpawn: { x: 870, y: 705, spacing: 38 }, keys: [[676, 514], [928, 514]], exit: [800, 486], rope: 345,
    switches: [{ id: "A", x: 608, y: 560, width: 88, need: 1, latch: true }, { id: "B", x: 904, y: 560, width: 91, need: 1, latch: true }],
    gates: [{ x: 715, top: 210, bottom: 560, signals: ["B"] }, { x: 884, top: 210, bottom: 560, signals: ["A"] }], required: ["A", "B"] },
  { title: "Cần cẩu trên cao", hint: "Bật A để cần cẩu chạy. Đứng trên móc nâng lấy chìa trên xà rồi quay về cửa ga.", platforms: [
    street, step(429, 637, 278), { ...step(667, 623, 193), signal: "A", travel: 232, rise: 196, requiredRide: true }, step(1062, 425, 255), step(347, 564, 208),
  ], keys: [[1177, 374], [454, 517]], exit: [145, 705],
    switches: [{ id: "A", x: 521, y: 637, width: 122, need: 2, latch: true }], required: ["A"] },
  { title: "Cuộc đua lên sân thượng", width: 2660, hint: "Cả đội lên thang → bật A để đi cần cẩu → vượt mái và cùng bật B ở khu phía đông.", platforms: [
    street, step(423, 638, 190), { ...step(587, 627, 179), rise: 182, riders: "team", requiredRide: true }, step(758, 450, 304),
    { ...step(1012, 439, 167), travel: 217, rise: 115, signal: "A", requiredRide: true }, step(1327, 324, 249),
    step(1680, 373, 146), step(1930, 424, 267), step(2289, 349, 323),
  ], keys: [[890, 404],[1533, 274],[2380, 302]], exit: [2510, 349],
    switches: [{ id: "A", x: 890, y: 450, width: 122, need: 2, latch: true },
      { id: "B", x: 1990, y: 424, width: 148, need: 2, latch: true }],
    gates: [{ x: 2440, top: 85, bottom: 349, signals: ["B"] }], required: ["A", "B"] },
];

export const parkWorlds = [
  { id: "meadow", title: "Đồng cỏ Nắng", focus: "Nhảy, xếp chồng và dây nối", difficulty: 1, levels: meadow },
  { id: "town", title: "Thị trấn tí hon", focus: "Giữ cổng, giao hàng và vượt mái nhà", difficulty: 2, levels: town },
  { id: "city", title: "Thành phố nhộn nhịp", focus: "Quá tải thang máy, giao thông và chia đội", difficulty: 2, levels: city },
] as const;
export type ParkWorldId = (typeof parkWorlds)[number]["id"];
export const parkWorld = (id?: string) => parkWorlds.find(world => world.id === id) ?? parkWorlds[0];

export function parkLevel(index: number, players: number, world?: ParkWorldId): ParkLevel {
  const chapter = parkWorld(world);
  const level = chapter.levels[index] ?? chapter.levels[0];
  const weight = (n: number) => Math.min(players, n + Number(players >= 6));
  return {
    ...level,
    keys: level.keys.map(([x, y], k) => [x, y - (chapter.id === "meadow" && players >= 6 && (index === 1 || index === 5 && k === 1) ? 24 : 0)]),
    plate: level.plate && { ...level.plate, w: level.plate.w + (players >= 6 ? 38 : 0), need: weight(level.plate.need) },
    box: level.box && { ...level.box, need: weight(level.box.need) },
    rope: level.rope ?? 190,
    cargo: level.cargo?.map(cargo => ({ ...cargo, need: weight(cargo.need) })),
    switches: level.switches?.map(pad => chapter.id === "town" && pad.id === "A" && index === 3 ?
      { ...pad, need: players >= 6 ? 3 : players >= 4 ? 2 : 1 } : pad),
    platforms: level.platforms.map(p => p.riders === "team" ? { ...p, riders: players } : p),
  };
}

export function parkCameraTarget(width: number, positions: readonly { x: number }[]) {
  if (width <= 1600 || !positions.length) return 0;
  const front = Math.max(...positions.map(p => p.x));
  const rear = Math.min(...positions.map(p => p.x));
  return Math.max(0, Math.min(width - 1600, Math.max(front - 1000, rear - 800), rear - 100));
}
