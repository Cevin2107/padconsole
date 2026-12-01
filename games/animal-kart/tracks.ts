export type Point = [number, number];
export type Surface = "boost" | "mud" | "ice" | "sand" | "jump" | "lava";
export interface Track {
  id: string;
  title: string;
  min: number;
  max: number;
  difficulty: string;
  scenery: string;
  land: string;
  accent: string;
  road: string;
  width: number;
  nodes: Point[];
  zones: [number, Surface][];
  gaps?: [number, number];
  shortcut?: [number, number];
  obstacle?: number;
}
export const tracks: readonly Track[] = [
  {
    id: "sunny",
    title: "Sunny Circuit",
    min: 2,
    max: 4,
    difficulty: "Dễ",
    scenery: "Đồi cỏ · cua rộng",
    land: "#7dbc68",
    accent: "#fff49d",
    road: "#46566c",
    width: 120,
    nodes: [
      [440, 760],
      [205, 665],
      [210, 410],
      [400, 285],
      [735, 258],
      [1160, 304],
      [1520, 365],
      [1595, 610],
      [1355, 795],
      [820, 805],
    ],
    zones: [[4, "boost"]],
  },
  {
    id: "candy",
    title: "Candy Town",
    min: 3,
    max: 6,
    difficulty: "Dễ",
    scenery: "Phố kẹo · nhiều ô tăng tốc",
    land: "#eab0c5",
    accent: "#fff9c7",
    road: "#655879",
    width: 133,
    nodes: [
      [410, 794],
      [180, 700],
      [195, 400],
      [430, 245],
      [670, 405],
      [715, 604],
      [930, 655],
      [1040, 390],
      [1375, 237],
      [1630, 390],
      [1700, 700],
      [1400, 821],
      [945, 795],
      [692, 835],
    ],
    zones: [
      [2, "boost"],
      [5, "boost"],
      [8, "boost"],
      [11, "boost"],
    ],
  },
  {
    id: "jungle",
    title: "Jungle Adventure",
    min: 4,
    max: 6,
    difficulty: "Vừa",
    scenery: "Rừng mưa · bùn và đường tắt",
    land: "#478a62",
    accent: "#edca8e",
    road: "#605248",
    width: 136,
    nodes: [
      [440, 806],
      [208, 770],
      [168, 545],
      [376, 490],
      [498, 307],
      [750, 232],
      [1058, 310],
      [1190, 509],
      [1420, 330],
      [1670, 420],
      [1670, 710],
      [1490, 842],
      [1204, 799],
      [986, 630],
      [710, 735],
    ],
    zones: [
      [4, "mud"],
      [8, "jump"],
    ],
    shortcut: [11, 13],
  },
  {
    id: "desert",
    title: "Desert Rally",
    min: 6,
    max: 10,
    difficulty: "Vừa",
    scenery: "Hẻm núi · cát rời",
    land: "#d5a067",
    accent: "#ffe1aa",
    road: "#61595a",
    width: 156,
    nodes: [
      [496, 801],
      [250, 818],
      [164, 612],
      [230, 355],
      [492, 242],
      [830, 353],
      [1030, 550],
      [1210, 418],
      [1510, 234],
      [1730, 380],
      [1690, 681],
      [1480, 841],
      [1180, 883],
      [950, 820],
      [773, 680],
    ],
    zones: [
      [4, "sand"],
      [10, "sand"],
      [12, "boost"],
    ],
  },
  {
    id: "ice",
    title: "Frozen Lake",
    min: 6,
    max: 10,
    difficulty: "Khó",
    scenery: "Hồ đóng băng · mặt đường trơn",
    land: "#83b9c7",
    accent: "#d9fff9",
    road: "#52728a",
    width: 151,
    nodes: [
      [470, 810],
      [210, 730],
      [170, 480],
      [362, 316],
      [630, 252],
      [900, 265],
      [1250, 250],
      [1630, 343],
      [1720, 570],
      [1510, 782],
      [1230, 820],
      [1100, 606],
      [845, 520],
      [650, 629],
    ],
    zones: [
      [2, "ice"],
      [5, "ice"],
      [8, "boost"],
      [11, "ice"],
    ],
  },
  {
    id: "neon",
    title: "Neon City",
    min: 6,
    max: 12,
    difficulty: "Khó",
    scenery: "Phố đêm · cua gấp và đường tắt",
    land: "#26314e",
    accent: "#81ffdf",
    road: "#454969",
    width: 152,
    nodes: [
      [480, 818],
      [205, 830],
      [171, 590],
      [433, 558],
      [423, 302],
      [690, 247],
      [958, 307],
      [935, 550],
      [1212, 595],
      [1210, 339],
      [1520, 282],
      [1710, 440],
      [1724, 720],
      [1480, 828],
      [1130, 810],
      [841, 825],
    ],
    zones: [
      [4, "boost"],
      [9, "jump"],
      [12, "boost"],
    ],
    shortcut: [5, 7],
  },
  {
    id: "volcano",
    title: "Volcano Island",
    min: 6,
    max: 12,
    difficulty: "Khó",
    scenery: "Đảo đá · dung nham và chướng ngại",
    land: "#87464c",
    accent: "#ffc473",
    road: "#58475b",
    width: 152,
    nodes: [
      [470, 840],
      [220, 740],
      [180, 484],
      [350, 257],
      [620, 246],
      [742, 450],
      [1010, 438],
      [1110, 255],
      [1415, 240],
      [1690, 334],
      [1715, 575],
      [1500, 789],
      [1270, 845],
      [1030, 730],
      [790, 838],
    ],
    zones: [
      [4, "lava"],
      [7, "jump"],
      [10, "lava"],
      [13, "boost"],
    ],
    obstacle: 6,
  },
  {
    id: "rainbow",
    title: "Rainbow Speedway",
    min: 8,
    max: 12,
    difficulty: "Rất khó",
    scenery: "Cầu trên mây · mép hở",
    land: "#443a72",
    accent: "#ffc7f6",
    road: "#665183",
    width: 153,
    nodes: [
      [460, 842],
      [230, 782],
      [192, 543],
      [340, 357],
      [563, 247],
      [830, 280],
      [1010, 450],
      [1250, 520],
      [1390, 291],
      [1665, 323],
      [1730, 550],
      [1620, 787],
      [1330, 835],
      [1060, 737],
      [816, 690],
      [655, 801],
    ],
    zones: [
      [3, "boost"],
      [7, "jump"],
      [10, "ice"],
      [13, "boost"],
    ],
    gaps: [8, 12],
  },
];
export const laps = 3;
export const trackById = (id: string) =>
  tracks.find((map) => map.id === id) ?? tracks[0];
export const recommended = (map: Track, players: number) =>
  players <= map.max &&
  (players <= 3
    ? map.max === 4
    : players <= 5
      ? map.max === 6
      : players <= 8
        ? map.max >= 10 && map.min <= players
        : map.max >= players && map.max >= 10);
export const votingTracks = (players: number) =>
  [...tracks].sort(
    (a, b) =>
      Number(recommended(b, players)) - Number(recommended(a, players)) ||
      Number(players <= b.max) - Number(players <= a.max),
  );
export function chooseTrack(
  votes: Record<number, string>,
  players: number,
  random: () => number,
) {
  const allowed = tracks.filter((map) => players <= map.max);
  const suggested = allowed.filter((map) => recommended(map, players));
  const randomPool = suggested.length ? suggested : allowed;
  const valid = Object.values(votes).filter(
    (id) => id === "random" || allowed.some((map) => map.id === id),
  );
  const totals = [...new Set(valid)].map((id) => ({
    id,
    total: valid.filter((v) => v === id).length,
  }));
  const highest = Math.max(0, ...totals.map((v) => v.total));
  const top = totals.filter((v) => v.total === highest);
  const chosen = top[Math.floor(random() * top.length)]?.id;
  return chosen && chosen !== "random"
    ? chosen
    : randomPool[Math.floor(random() * randomPool.length)].id;
}

const steps = 6;
export function course(map: Track): Point[] {
  const n = map.nodes.length;
  const result: Point[] = [];
  const spline = (a: number, b: number, c: number, d: number, t: number) =>
    (2 * b +
      (-a + c) * t +
      (2 * a - 5 * b + 4 * c - d) * t * t +
      (-a + 3 * b - 3 * c + d) * t * t * t) /
    2;
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(
      (offset) => map.nodes[(i + offset + n) % n],
    );
    for (let j = 0; j < steps; j++)
      result.push([
        spline(a[0], b[0], c[0], d[0], j / steps),
        spline(a[1], b[1], c[1], d[1], j / steps),
      ]);
  }
  return result;
}
export const courses = Object.fromEntries(
  tracks.map((map) => [map.id, course(map)]),
);
export const gate = (node: number) => node * steps;
export function segment(x: number, y: number, a: Point, b: Point) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    length = Math.hypot(dx, dy);
  const t = Math.max(
    0,
    Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (length * length)),
  );
  return {
    t,
    distance: Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t),
    angle: Math.atan2(dy, dx),
  };
}
export function project(x: number, y: number, path: Point[]) {
  let best = { index: 0, ...segment(x, y, path[0], path[1]) };
  for (let index = 1; index < path.length; index++) {
    const next = segment(x, y, path[index], path[(index + 1) % path.length]);
    if (next.distance < best.distance) best = { index, ...next };
  }
  return best;
}
