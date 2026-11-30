// Optional authoring tool. The generated artwork ships with the game.
import sharp from "sharp";
import { readFile, mkdir } from "node:fs/promises";
const output = "public/art";
await mkdir(output, { recursive: true });
const animals = [
  "1f43b",
  "1f42f",
  "1f43c",
  "1f431",
  "1f438",
  "1f43a",
  "1f42e",
  "1f437",
  "1f430",
  "1f428",
];
const palette = [
  "#ffc04d",
  "#ff836b",
  "#8dddff",
  "#c7aeff",
  "#afde66",
  "#f5a5ce",
  "#6ce6cd",
  "#d6ae87",
  "#f4f19b",
  "#9daeff",
];
const frames = [];
for (const [seat, animal] of animals.entries()) {
  const face = await readFile(output + "/" + animal + ".svg", "utf8");
  for (let i = 0; i < 6; i++) {
    const lean = [0, 0, -4, 4, 9, -11][i],
      bob = [0, 2, 3, 3, -1, 4][i],
      lift = [0, 0, 6, -6, 7, 12][i],
      c = palette[seat];
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><g transform="rotate(' +
      lean +
      ' 64 84)">' +
      '<g stroke="#32384b" stroke-width="4"><ellipse cx="42" cy="' +
      (111 - lift) +
      '" rx="17" ry="9" fill="#604c54"/><ellipse cx="84" cy="' +
      (111 + lift / 2) +
      '" rx="17" ry="9" fill="#604c54"/>' +
      '<ellipse cx="64" cy="86" rx="38" ry="29" fill="' +
      c +
      '"/><path d="M28 86Q65 99 100 86L98 97Q62 109 30 97Z" fill="#f7f0d0"/>' +
      '<path d="M59 96l12 1 5 18-20-2z" fill="' +
      c +
      '"/><circle cx="27" cy="' +
      (79 + bob) +
      '" r="12" fill="' +
      c +
      '"/><circle cx="100" cy="' +
      (79 - bob) +
      '" r="12" fill="' +
      c +
      '"/></g>' +
      face.replace(
        "<svg ",
        '<svg x="26" y="' + (4 + bob) + '" width="76" height="76" ',
      ) +
      "</g></svg>";
    if (i === 0 && seat < 3) {
      await sharp(Buffer.from(svg), { density: 216 })
        .webp({ quality: 93 })
        .toFile(output + "/hero-" + seat + ".webp");
    }
    frames.push({
      input: await sharp(Buffer.from(svg)).png().toBuffer(),
      left: i * 128,
      top: seat * 128,
    });
  }
}
await sharp({
  create: {
    width: 768,
    height: 1280,
    channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  },
})
  .composite(frames)
  .png()
  .toFile(output + "/wrestlers.png");
