import { sumo } from "../../games/sumo-battle/index";
import { birdCount } from "../../games/bird-count";
import { crown } from "../../games/crown-chase/index";
import { treasure } from "../../games/treasure-hunt/index";
import { bomb } from "../../games/bomb-arena/index";
import { bombTag } from "../../games/bomb-tag";
import { animalKart } from "../../games/animal-kart";
import { lava } from "../../games/floor-is-lava/index";
import { tank } from "../../games/tank-battle/index";
import { football } from "../../games/mini-football/index";
import { animalFootball } from "../../games/animal-football";
import { racing } from "../../games/mini-racing/index";
import { snake } from "../../games/snake-battle/index";
import { color } from "../../games/color-rush/index";
import { zombie } from "../../games/zombie-survival/index";
import { dodge } from "../../games/dodgeball/index";
import { animalKitchen } from "../../games/animal-kitchen";
import { symbolSurvival } from "../../games/symbol-survival";
import { giftThief } from "../../games/gift-thief";
import { crownCapture } from "../../games/crown-capture";
import { animalPark } from "../../games/animal-park";
import { forkliftFrenzy } from "../../games/forklift-frenzy";
export const games = {
  "bird-count": birdCount,
  "animal-park": animalPark,
  "symbol-survival": symbolSurvival,
  "forklift-frenzy": forkliftFrenzy,
  "crown-capture": crownCapture,
  "gift-thief": giftThief,
  sumo,
  crown,
  treasure,
  bomb,
  "bomb-tag": bombTag,
  "animal-kart": animalKart,
  "animal-kitchen": animalKitchen,
  lava,
  tank,
  football,
  "animal-football": animalFootball,
  racing,
  snake,
  color,
  zombie,
  dodge,
};

export const playableGameIds = [
  "bird-count",
  "animal-park",
  "symbol-survival",
  "forklift-frenzy",
  "crown-capture",
  "gift-thief",
  "sumo",
  "color",
  "bomb-tag",
  "animal-kart",
  "animal-football",
  "zombie",
  "animal-kitchen",
] as const satisfies readonly (keyof typeof games)[];
export type PlayableGameId = (typeof playableGameIds)[number];
