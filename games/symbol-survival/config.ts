export const symbols = [
  { mark: "X", color: "#ff727f" },
  { mark: "O", color: "#57e3f5" },
  { mark: "□", color: "#ffc65f" },
  { mark: "△", color: "#b996ff" },
  { mark: "◇", color: "#7cf4a4" },
  { mark: "☆", color: "#ff99dd" },
] as const;

export const maps = {
  machine: {
    name: "Buồng Máy",
    sky: "#122536",
    light: "#50edfa",
    pit: "#ed592c",
  },
  neon: {
    name: "Lò Phản Ứng Neon",
    sky: "#23163c",
    light: "#dc7cff",
    pit: "#7848ff",
  },
  toy: {
    name: "Phòng Thí Nghiệm Đồ Chơi",
    sky: "#2c2043",
    light: "#ffb5d4",
    pit: "#fa666e",
  },
  frozen: {
    name: "Xưởng Băng",
    sky: "#183a51",
    light: "#a6f4ff",
    pit: "#397edf",
  },
  lava: {
    name: "Xưởng Dung Nham",
    sky: "#3b211e",
    light: "#ffc56d",
    pit: "#ff460c",
  },
  space: {
    name: "Trạm Không Gian",
    sky: "#12182f",
    light: "#70a5ff",
    pit: "#5445bf",
  },
} as const;

export const difficulties = {
  easy: { name: "Dễ", symbols: 3, start: 5, min: 3 },
  normal: { name: "Thường", symbols: 4, start: 4, min: 2.5 },
  hard: { name: "Khó", symbols: 5, start: 3.5, min: 2 },
  extreme: { name: "Cực khó", symbols: 6, start: 3, min: 1.8 },
} as const;

export const startingGrid = { cols: 8, rows: 5 } as const;
export const collapsePlan = [
  { safe: 16, restore: 11 },
  { safe: 10, restore: 7 },
  { safe: 5, restore: 4 },
  { safe: 2, restore: 0 },
  { safe: 0, restore: 0 },
] as const;
export const finalRound = collapsePlan.length;

export interface SymbolSettings {
  map: keyof typeof maps;
  difficulty: keyof typeof difficulties;
  controllerSymbol: boolean;
}

export const defaultSettings: SymbolSettings = {
  map: "machine",
  difficulty: "normal",
  controllerSymbol: false,
};

// Ground coordinates use one unit per tile.
export const viewY = 0.61;
export const fighterDiameter = 0.42;
export const walkSpeed = 3.4;
export const dashTime = 0.3;
export const dashSpeed = 2 / dashTime;
