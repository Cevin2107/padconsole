import { sumo } from "../../games/sumo-battle/index";
import { crown } from "../../games/crown-chase/index";
import { treasure } from "../../games/treasure-hunt/index";
import { bomb } from "../../games/bomb-arena/index";
import { bombTag } from "../../games/bomb-tag";
import { animalKart } from "../../games/animal-kart";
import { lava } from "../../games/floor-is-lava/index";
import { tank } from "../../games/tank-battle/index";
import { football } from "../../games/mini-football/index";
import { animalFootball } from "../../games/animal-football";
import { animalKitchen } from "../../games/animal-kitchen";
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
  "bomb-tag": bombTag,
  "animal-kart": animalKart,
  lava,
  tank,
  football,
  "animal-football": animalFootball,
  "animal-kitchen": animalKitchen,
  racing,
  snake,
  color,
  zombie,
  dodge,
};

export const playableGameIds = [
  "sumo",
  "color",
  "bomb-tag",
  "animal-kart",
  "animal-football",
  "zombie",
] as const satisfies readonly (keyof typeof games)[];
export type PlayableGameId = (typeof playableGameIds)[number];
