export const rules = {
  minPlayers: 2,
  maxPlayers: 10,
  durations: [30, 60, 90, 120] as const,
  rounds: [1, 3, 5] as const,
  defaultDuration: 60,
  defaultRounds: 3,
  countdown: 3,
  endHold: 2,
  tileSize: 64,
  radius: 16,
  speed: 300,
  acceleration: 2400,
  deceleration: 3000,
  dashSpeed: 900,
  dashDuration: 0.25,
  dashCooldown: 3,
  deadZone: 0.12,
  tilePoints: 10,
  keyframeSeconds: 2,
  powerUps: false,
};
export function dimensions(n: number) {
  return n <= 3 ? [12, 9] : n <= 5 ? [16, 11] : n <= 7 ? [18, 13] : [20, 14];
}
export const territoryColors = [
  "#328CFF",
  "#FF4545",
  "#FFD43B",
  "#67D438",
  "#A66BFF",
  "#FF912F",
  "#F65BB5",
  "#22D6D6",
  "#A66A42",
  "#ECECF2",
];
export const territoryMarks = [
  "●",
  "◆",
  "▲",
  "✚",
  "✦",
  "■",
  "♥",
  "⬟",
  "≋",
  "✕",
];
