import type { MapName } from "../../packages/shared/model";

export const sumoRules = {
  radius: 400,
  playerRadius: 28,
  minRadius: 110,
  spawnRadius: 246,
  speed: 230,
  acceleration: 1270,
  friction: 710,
  iceFriction: 285,
  dashSpeed: 650,
  dashSeconds: 0.2,
  dashCooldown: 2.5,
  maxSpeed: 820,
  restitution: 0.48,
  dashRestitution: 0.82,
  impactThreshold: 95,
  mass: 1,
  solverPasses: 10,
  solverSlop: 0.07,
  solverRelaxation: 0.82,
  countdown: 3,
  seconds: 90,
  rounds: 3,
  earlyShrink: 30,
  fastShrink: 60,
  slowShrinkRate: 3,
  fastShrinkRate: 20 / 3,
  warningSeconds: 4,
  creditSeconds: 3,
  revealSeconds: 1.4,
};
export const sumoColors = [
  "#ef5953",
  "#67b351",
  "#469de6",
  "#efbd47",
  "#b277e2",
  "#ff9747",
  "#ee76a7",
  "#39c8ca",
  "#ad7958",
  "#eeeaf2",
];
export const sumoMarks = ["●", "◆", "▲", "■", "✦", "✚", "♥", "⬟", "≋", "✕"];

export const sumoMaps = {
  "Đảo nổi": {
    title: "Đảo Cát",
    hint: "Bám sân và hất đối thủ xuống nước.",
  },
  "Sông băng": {
    title: "Sông Băng",
    hint: "Băng trơn. Giảm tốc sớm trước khi tới mép sân.",
  },
  "Miệng núi lửa": {
    title: "Miệng Núi Lửa",
    hint: "Rời vòng cảnh báo trước khi mạch dung nham phun và hất bạn văng ra.",
  },
} satisfies Record<MapName, { title: string; hint: string }>;

export const eruption = {
  first: 8,
  interval: 9,
  warning: 2.4,
  active: 0.7,
  radius: 108,
  impulse: 340,
};
