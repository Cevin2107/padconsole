import { sumo } from "../../games/sumo-battle/index";
import { crown } from "../../games/crown-chase/index";
import { treasure } from "../../games/treasure-hunt/index";
import { bomb } from "../../games/bomb-arena/index";
import { lava } from "../../games/floor-is-lava/index";
import { tank } from "../../games/tank-battle/index";
import { football } from "../../games/mini-football/index";
import { racing } from "../../games/mini-racing/index";
import { snake } from "../../games/snake-battle/index";
import { color } from "../../games/color-rush/index";
import { zombie } from "../../games/zombie-survival/index";
import { dodge } from "../../games/dodgeball/index";
export const games = {
  sumo,
  crown,
  treasure,
  bomb,
  lava,
  tank,
  football,
  racing,
  snake,
  color,
  zombie,
  dodge,
};

export const playableGameIds = [
  "sumo",
  "color",
] as const satisfies readonly (keyof typeof games)[];
export type PlayableGameId = (typeof playableGameIds)[number];
