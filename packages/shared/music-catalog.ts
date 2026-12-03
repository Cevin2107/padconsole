import type { PlayableGameId } from "./registry";

export const soundtrackAuthor = "Kevin MacLeod";
export const soundtrackLicense = "https://creativecommons.org/licenses/by/4.0/";
export const soundtracks = {
  "animal-park": { title: "Carefree", source: "USUAN1400037" },
  "symbol-survival": { title: "Space Fighter Loop", source: "USUAN1100672" },
  "forklift-frenzy": { title: "The Builder", source: "USUAN1400016" },
  "crown-capture": { title: "The Britons", source: "USUAN2600004" },
  "gift-thief": { title: "Monkeys Spinning Monkeys", source: "USUAN1400011" },
  sumo: { title: "Five Armies", source: "USUAN1100875" },
  color: { title: "Pixelland", source: "USUAN1500076" },
  "bomb-tag": { title: "Run Amok", source: "USUAN1400024" },
  "animal-kart": { title: "Rocket Power", source: "USUAN1600038" },
  "animal-football": { title: "Undaunted", source: "USUAN1400025" },
  zombie: { title: "Epic Unease", source: "USUAN1100406" },
  "animal-kitchen": { title: "Carefree", source: "USUAN1400037" },
} as const satisfies Partial<Record<PlayableGameId, { title: string; source: string }>>;

export const soundtrackSource = (isrc: string) =>
  "https://incompetech.com/music/royalty-free/index.html?isrc=" + isrc;
