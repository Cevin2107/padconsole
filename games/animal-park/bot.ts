import { neutral, type Body, type Input, type World } from "../../packages/shared/model";
import { slabs } from "./index";

export function parkBot(w: World, p: Body): Input {
  const s = w.park!;
  if (!p.alive || !p.online || s.transition || s.waiting || s.runners[p.id].inDoor) return neutral();
  const team = w.players.filter(player => player.alive);
  const bots = team.filter(player => player.bot);
  const role = Math.max(0, bots.indexOf(p));
  const runner = s.runners[p.id];
  const level = s.level;
  const key = s.keys.find(k => k.owner === undefined);
  const cargo = level.cargo?.find(box => !s.signals[box.id]);
  const pads = level.switches ?? [];
  const pending = pads.filter(pad => !pad.cargo && !s.signals[pad.id]);
  const hold = pads.find(pad => !pad.latch && pads.some(other => other.latch && !s.signals[other.id]));
  const receivers = pending.filter(pad => pad !== hold);
  const assigned = hold && role < Math.min(hold.need, Math.max(0, bots.length - 1)) ? hold
    : receivers.find(pad => !pad.requires || s.signals[pad.requires]) ?? hold;
  let x = key?.x ?? level.exit[0], y = key ? key.y + 38 : level.exit[1];
  if (cargo) {
    x = s.cargo[cargo.id] + 50;
    y = cargo.y;
  } else if (assigned) {
    x = assigned.x + assigned.width * ((role % 3 + 1) / 4);
    y = assigned.y;
  } else if (level.plate && !s.gateOpen) {
    x = level.plate.x + level.plate.w * ((role % 3 + 1) / 4);
    y = level.plate.y;
  } else if (level.box && s.boxX !== undefined && key && s.boxX < 906) {
    x = s.boxX + 50; y = level.box.y;
  }

  const floors = slabs(s, w.t).filter(f => !f.disabled);
  const stand = floors.find(f => Math.abs(p.y - f.y) < 10 && p.x >= f.x - 14 && p.x <= f.x + f.w + 14);
  const direction = Math.abs(x - p.x) < 10 ? 0 : Math.sign(x - p.x);
  const step = y < p.y - 28 ? floors.filter(f =>
    p.y - f.y >= 25 && p.y - f.y <= 96 && f.x - 155 < p.x && f.x + f.w + 155 > p.x
  ).sort((a, b) => Math.abs(x - (a.x + a.w / 2)) - Math.abs(x - (b.x + b.w / 2)))[0] : undefined;
  if (step) x = Math.max(step.x + 18, Math.min(step.x + step.w - 18, x));
  let drive = Math.abs(x - p.x) < 10 ? 0 : Math.sign(x - p.x);
  const nearEdge = stand && drive && (drive > 0 ? stand.x + stand.w - p.x : p.x - stand.x) < 50;
  const ahead = p.x + drive * 86;
  const gap = nearEdge && !floors.some(f => Math.abs(f.y - p.y) < 25 && ahead > f.x && ahead < f.x + f.w);
  const canReach = step && Math.abs(x - p.x) < 146;
  const highKey = !assigned && !cargo && key && Math.abs(key.x - p.x) < 27 && p.y - key.y > 52 && p.y - key.y < 148;
  const doorRafters = !key && y - p.y > 35 && stand &&
    x > stand.x - 12 && x < stand.x + stand.w + 12;
  if (doorRafters) drive = x > stand.x + stand.w * .5 ? 1 : -1;
  const launch = !runner.held && runner.coyote >= w.t && (!!gap || !!canReach || !!highKey);
  const held = launch || runner.held && p.vy < -5;
  return { x: drive || (gap ? direction : 0), y: 0, action: launch, shoot: held };
}

