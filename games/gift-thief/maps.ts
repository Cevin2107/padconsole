export const giftMaps = [
  { id: "christmas", title: "Làng Giáng sinh", detail: "Lối đá phủ tuyết và hai cầu gỗ", ground: "#99b4d2", shade: "#405c90", path: "#e0edff", accent: "#ffca78" },
  { id: "birthday", title: "Tiệc sinh nhật", detail: "Quảng trường bánh kem và bóng bay", ground: "#b06690", shade: "#613476", path: "#f8bcbf", accent: "#ffc55d" },
  { id: "factory", title: "Nhà máy đồ chơi", detail: "Kho đóng gói và dây chuyền", ground: "#718599", shade: "#253a54", path: "#a0b6bf", accent: "#ffb23f" },
  { id: "candy", title: "Vương quốc bánh kẹo", detail: "Đường kẹo xoắn quanh đài kem", ground: "#8270bd", shade: "#474282", path: "#f8abec", accent: "#a4ffd8" },
  { id: "tropical", title: "Lễ hội nhiệt đới", detail: "Bến gỗ và quảng trường cát", ground: "#c68446", shade: "#176f79", path: "#f7ce86", accent: "#a9ec6e" },
  { id: "mall", title: "Trung tâm thương mại", detail: "Sảnh mua sắm về đêm", ground: "#5b6590", shade: "#282954", path: "#9da4cb", accent: "#ff9ad9" },
] as const;
export type GiftMap = (typeof giftMaps)[number]["id"];
export const giftVenue = (id?: string) => giftMaps.find(m => m.id === id) ?? giftMaps[0];

