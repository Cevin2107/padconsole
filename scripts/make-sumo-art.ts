import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { sumoColors } from "../games/sumo-battle/config";
const out = "public/art/sumo";
await mkdir(out, { recursive: true });
const svg = (w: number, h: number, body: string) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`,
  );
const waves = Array.from({ length: 22 }, (_, r) =>
  Array.from({ length: 25 }, (_, c) => {
    const x = c * 82 + (r % 2) * 40,
      y = r * 52 + 17;
    return `<path d="M${x} ${y}q16 -9 32 0t31 0" fill="none" stroke="${(c + r) % 3 === 0 ? "#81c1b7" : "#85bdd0"}" stroke-opacity="${0.08 + (c % 4) * 0.03}" stroke-width="2"/>`;
  }).join(""),
).join("");
const boat = (x: number, y: number, a: number) =>
  `<g transform="translate(${x} ${y}) rotate(${a})"><ellipse cy="14" rx="67" ry="133" fill="#092f42" opacity=".58"/><path d="M0 -124Q58 -84 53 40L29 101Q4 124 -29 101L-53 40Q-58 -84 0 -124Z" fill="#694943" stroke="#e4b77c" stroke-width="8"/><path d="M0 -105Q42 -68 38 37L19 85Q0 106 -19 85L-38 37Q-42 -68 0 -105Z" fill="#ad7351" stroke="#4d3631" stroke-width="4"/><path d="M-25 -62L-22 73M0 -95L0 93M25 -62L22 73" stroke="#e3a775" stroke-width="2"/><path d="M-39 -29H39M-40 25H40M-27 73H27" stroke="#513631" stroke-width="9"/><path d="M-39 -31H39M-40 23H40M-27 71H27" stroke="#e3b17d" stroke-width="3"/><circle cy="-83" r="13" fill="#e9c58a" stroke="#684435" stroke-width="3"/><path d="M-12 -82Q0 -100 11 -82Q0 -68 -11 -82Z" fill="none" stroke="#956247" stroke-width="2"/></g>`;
const water = svg(
  1920,
  1080,
  `<defs><radialGradient id="w"><stop stop-color="#408894"/><stop offset=".65" stop-color="#226372"/><stop offset="1" stop-color="#153d55"/></radialGradient><pattern id="paper" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 3h5M4 7h4" stroke="#ffdfae" opacity=".18"/></pattern></defs>
<rect width="1920" height="1080" fill="url(#w)"/>${waves}<g fill="none" stroke="#a1d0c2"><ellipse cx="960" cy="540" rx="554" ry="477" opacity=".12" stroke-width="3"/><ellipse cx="960" cy="540" rx="574" ry="497" opacity=".1" stroke-width="2"/></g>${boat(364, 267, -39)}${boat(1548, 816, 23)}
<rect x="12" y="12" width="1896" height="1056" rx="28" fill="none" stroke="#e9c794" stroke-width="22"/><rect x="12" y="12" width="1896" height="1056" rx="28" fill="none" stroke="url(#paper)" stroke-width="19"/><rect x="26" y="26" width="1868" height="1028" rx="14" fill="none" stroke="#7c5144" stroke-width="3"/>`,
);
await sharp(water)
  .webp({ quality: 88 })
  .toFile(out + "/water.webp");
let seed = 27;
const rng = () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const grain = Array.from({ length: 12000 }, () => {
  const x = rng() * 800,
    y = rng() * 800;
  return Math.hypot(x - 400, y - 400) < 389
    ? `<ellipse cx="${x}" cy="${y}" rx="${0.3 + rng() * 2.1}" ry="${0.3 + rng() * 1.5}" fill="${rng() < 0.5 ? "#76452d" : "#fff4b2"}" opacity="${0.04 + rng() * 0.18}"/>`
    : "";
}).join("");
const sand = svg(
  800,
  800,
  `<defs><radialGradient id="sand" cx=".47" cy=".37"><stop stop-color="#f7dfa3"/><stop offset=".78" stop-color="#deb377"/><stop offset="1" stop-color="#b78052"/></radialGradient></defs><circle cx="400" cy="400" r="399" fill="url(#sand)" stroke="#7c533b" stroke-width="2"/>${grain}<circle cx="400" cy="400" r="390" stroke="#ffe0a2" stroke-width="5" fill="none"/><circle cx="400" cy="400" r="355" stroke="#a46746" stroke-width="4" fill="none" opacity=".49" stroke-dasharray="12 9"/><path d="M375 400l25-24 25 24-25 24z M390 400l10-10 10 10-10 10z" fill="none" stroke="#a77550" stroke-width="4" opacity=".32"/>`,
);
await sharp(sand)
  .webp({ quality: 91 })
  .toFile(out + "/sand.webp");
const frames = [];
for (const [id, color] of sumoColors.entries())
  for (let f = 0; f < 6; f++) {
    const step = [0, 2, 8, -8, 15, 5][f],
      arm = f === 4 ? 18 : 0;
    const art = svg(
      144,
      144,
      `<defs><radialGradient id="skin" cx=".34" cy=".3"><stop stop-color="#ffe0ad"/><stop offset=".72" stop-color="#ebac80"/><stop offset="1" stop-color="#c68069"/></radialGradient></defs>
 <g stroke="#4a3133" stroke-width="3.5" stroke-linejoin="round"><ellipse cx="52" cy="${107 + step / 2}" rx="14" ry="17" fill="#e9ad86"/><ellipse cx="92" cy="${107 - step / 2}" rx="14" ry="17" fill="#e9ad86"/>
 <ellipse cx="72" cy="76" rx="39" ry="44" fill="url(#skin)"/><path d="M38 83Q72 101 107 82L103 101Q72 120 42 100Z" fill="${color}"/><path d="M62 98h20l-4 20H66Z" fill="${color}"/>
 <ellipse cx="31" cy="${72 - arm - step * 0.45}" rx="14" ry="22" transform="rotate(21 30 72)" fill="url(#skin)"/><ellipse cx="113" cy="${72 - arm + step * 0.45}" rx="14" ry="22" transform="rotate(-21 113 72)" fill="url(#skin)"/>
 <ellipse cx="72" cy="${48 + Number(f === 1) * 2}" rx="31" ry="32" fill="#ffd4a1"/><path d="M42 49Q31 24 52 15Q83 4 101 29L103 49Q82 31 72 30Q55 32 42 49Z" fill="#342d3b"/>
 <path d="M61 18c-5-15 6-20 12-16 9-4 17 4 12 15Z" fill="#342d3b"/><path d="M67 12q7-7 14-4" fill="none" stroke="#736173"/>
 <path d="M52 52q7-4 13 0M79 52q6-4 13 0" fill="none"/><circle cx="59" cy="56" r="2.4" fill="#342d3b"/><circle cx="85" cy="56" r="2.4" fill="#342d3b"/><path d="M67 68q5 6 11 0" fill="none"/>
 </g><ellipse cx="52" cy="64" rx="5" ry="3" fill="#e99187"/><ellipse cx="92" cy="64" rx="5" ry="3" fill="#e99187"/>`,
    );
    frames.push({
      input: await sharp(art).png().toBuffer(),
      left: f * 144,
      top: id * 144,
    });
  }
await sharp({
  create: { width: 864, height: 1440, channels: 4, background: "#00000000" },
})
  .composite(frames)
  .png()
  .toFile(out + "/rikishi.png");
