export const crownMaps = [
  {
    id: "courtyard",
    title: "Royal Courtyard",
    detail: "Sân lâu đài với nhiều lối vòng quanh tường đá.",
    floor: 0xb68861,
    land: 0x536b42,
    stone: 0x777b88,
  },
  {
    id: "garden",
    title: "Garden Kingdom",
    detail: "Hàng rào cây tạo các lối đi hẹp.",
    floor: 0xa18759,
    land: 0x477847,
    stone: 0x486e38,
  },
  {
    id: "desert",
    title: "Desert Palace",
    detail: "Các vùng cát sẫm làm chậm bước chân.",
    floor: 0xe2af67,
    land: 0xbb7a47,
    stone: 0x9f633f,
  },
  {
    id: "frozen",
    title: "Frozen Castle",
    detail: "Mặt băng kéo dài quãng trượt.",
    floor: 0x91bdc8,
    land: 0x587e9b,
    stone: 0x5d87ab,
  },
  {
    id: "pirate",
    title: "Pirate Throne",
    detail: "Boong tàu nghiêng và đẩy người chơi sang hai bên.",
    floor: 0xaa724a,
    land: 0x2c6a78,
    stone: 0x70422d,
  },
  {
    id: "sky",
    title: "Sky Kingdom",
    detail: "Hai cổng trên cầu thay phiên đóng mở.",
    floor: 0xb9a5c7,
    land: 0x8199be,
    stone: 0x776eaa,
  },
  {
    id: "lava",
    title: "Lava Fortress",
    detail: "Tránh vùng nóng bật lên theo chu kỳ.",
    floor: 0x967b7a,
    land: 0xa44633,
    stone: 0x593e4f,
  },
  {
    id: "toy",
    title: "Toy Castle",
    detail: "Bệ bật và tường đồ chơi chuyển động.",
    floor: 0xd0a981,
    land: 0x8cb2a4,
    stone: 0x9670ac,
  },
] as const;

export const crownVenue = (id?: string) =>
  crownMaps.find((map) => map.id === id) ?? crownMaps[0];
export type CrownMap = (typeof crownMaps)[number]["id"];
export type Field = { map: CrownMap; width: number; depth: number };

export const fieldPreview = (map?: string): Field => ({
  map: crownVenue(map).id,
  width: 441,
  depth: 326,
});


export function crownWalls({ map, width, depth }: Field, t: number) {
  const wall = (x: number, y: number, w: number, d: number) => ({
    x: x * width,
    y: y * depth,
    w,
    d,
  });
  const shift = map === "toy" ? Math.sin(t * 1.4) * 0.12 : 0;
  const walls = [
    wall(-0.43 + shift, -0.34, 125, 35),
    wall(0.43 - shift, 0.34, 125, 35),
    wall(0.53, -0.35, 36, 112),
    wall(-0.53, 0.35, 36, 112),
  ];
  if (map === "garden")
    walls.push(wall(0.13, -0.62, 140, 29), wall(-0.13, 0.62, 140, 29));
  if (map === "sky")
    walls.push(wall(0, Math.floor(t / 6) % 2 ? -0.55 : 0.55, 118, 31));
  return walls;
}

export function crownZones({ map, width, depth }: Field, t: number) {
  if (map !== "desert" && map !== "lava" && map !== "toy") return [];
  return [-1, 1].map((side) => ({
    x: side * width * 0.44,
    y: side * -depth * 0.67,
    radius: 52,
    active: map !== "lava" || t % 9 >= 6,
  }));
}

export function crownHeight(
  { map, width, depth }: Field,
  x: number,
  y: number,
  t: number,
) {
  if (map === "pirate") return x * Math.sin(t * 1.1) * 0.065;
  if (map === "courtyard") {
    const edge = Math.max(Math.abs(x) / width, Math.abs(y) / depth);
    const bank = Math.max(0, 1 - Math.abs(edge - 1.02) * 4);
    const outside = Math.max(0, edge - 1);
    return (
      13 * Math.sin(x / 108) * Math.sin(y / 112) +
      23 * bank * bank -
      46 * outside +
      11 * Math.sin(x / 49 + y / 62) * Math.min(1, outside * 5)
    );
  }
  return (
    9 * Math.sin(x / 115) * Math.sin(y / 100) +
    34 *
      Math.pow(
        Math.min(1.4, Math.max(Math.abs(x) / width, Math.abs(y) / depth)),
        5,
      )
  );
}
