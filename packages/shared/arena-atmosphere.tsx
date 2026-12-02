import type { CSSProperties } from "react";
import type { GameId } from "./model";
import "./arena-atmosphere.css";

type Climate = readonly [
  color: string,
  glow: string,
  motion: "snow" | "dust" | "spark" | "mist" | "confetti",
];
const climates: Partial<Record<GameId, Climate>> = {
  "crown-capture": ["#f6cf87", "#d48e4f", "dust"],
  "gift-thief": ["#d8eeff", "#75a8ed", "snow"],
  "forklift-frenzy": ["#ffc177", "#d9894c", "dust"],
  "animal-football": ["#d3f0ff", "#94d9ff", "confetti"],
  "animal-kart": ["#b4e7ff", "#4d9bde", "spark"],
  sumo: ["#bdedf9", "#579eb8", "mist"],
  color: ["#ffe4a4", "#db9b56", "dust"],
  "bomb-tag": ["#91ebfc", "#3f9ab9", "spark"],
  "symbol-survival": ["#a1efff", "#53aabf", "spark"],
  zombie: ["#d8a5ff", "#9064c7", "mist"],
  "animal-kitchen": ["#ffdaa0", "#e7a761", "dust"],
};

const particles = Array.from({ length: 24 }, (_, i) => {
  const side = i % 2 ? 80 : 4;
  return {
    left: side + ((i * 7.31) % 16) + "%",
    top: 5 + ((i * 19.73) % 87) + "%",
    width: 1 + (i % 4) * 0.75 + "px",
    animationDelay: -(i * 1.37) + "s",
    animationDuration: 8 + (i % 6) * 2.5 + "s",
  };
});

export function ArenaAtmosphere({
  game,
  paused = false,
}: {
  game: GameId;
  paused?: boolean;
}) {
  const theme = climates[game];
  if (!theme) return null;
  const [color, glow, motion] = theme;
  return (
    <div
      className="arena-atmosphere"
      data-climate={motion}
      data-paused={paused}
      style={
        {
          "--atmosphere-light": glow + "40",
          "--atmosphere-dust": color,
        } as CSSProperties
      }
      aria-hidden="true"
    >
      {particles.map((style, i) => (
        <i key={i} style={style} />
      ))}
    </div>
  );
}
