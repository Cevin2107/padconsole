export const prefs = {
  master: 0.55,
  music: 0.22,
  sfx: 0.6,
  shake: true,
  flash: true,
  ...JSON.parse(localStorage.getItem("arena.audio") || "{}"),
} as {
  master: number;
  music: number;
  sfx: number;
  shake: boolean;
  flash: boolean;
};
let ctx: AudioContext | undefined;
export function unlock() {
  if (typeof AudioContext === "undefined") return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume().catch(() => {});
  } catch {
    // Audio is optional on devices that cannot create an audio context.
  }
}
function note(
  f: number,
  d: number,
  volume: number,
  type: OscillatorType = "sine",
) {
  if (!ctx || ctx.state !== "running" || volume <= 0 || prefs.master <= 0) return;
  const o = ctx.createOscillator(),
    g = ctx.createGain();
  o.type = type;
  o.frequency.value = f;
  g.gain.setValueAtTime(0.001, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(
    Math.max(0.001, volume * prefs.master * 0.16),
    ctx.currentTime + 0.009,
  );
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + d);
  o.connect(g);
  g.connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + d + 0.01);
  o.onended = () => {
    o.disconnect();
    g.disconnect();
  };
}
export function effect(f = 310) {
  note(f, 0.16, prefs.sfx, "triangle");
}
export function motorAudio() {
  const audio = ctx;
  if (!audio || audio.state !== "running") return;
  const motor = audio.createOscillator(), volume = audio.createGain(), filter = audio.createBiquadFilter();
  motor.type = "sawtooth";
  motor.frequency.value = 38;
  filter.type = "lowpass";
  filter.frequency.value = 145;
  volume.gain.value = 0;
  motor.connect(filter); filter.connect(volume); volume.connect(audio.destination);
  motor.start();
  return {
    set(speed: number) {
      motor.frequency.setTargetAtTime(38 + speed * .14, audio.currentTime, .09);
      volume.gain.setTargetAtTime(Math.min(1, speed / 120) * prefs.sfx * prefs.master * .035, audio.currentTime, .13);
    },
    stop() { motor.stop(); motor.disconnect(); filter.disconnect(); volume.disconnect(); },
  };
}
export function music(urgent = false, island = false) {
  let i = 0;
  const sequence = island
    ? [
        220, 261.63, 293.66, 329.63, 392, 329.63, 293.66, 261.63, 196, 220,
        293.66, 329.63, 392, 329.63, 261.63, 220,
      ]
    : [
        196, 294, 392, 330, 220, 330, 440, 392, 174.6, 261.6, 349, 294, 196,
        247, 294, 392,
      ];
  const timer = setInterval(
    () =>
      note(
        sequence[i++ % sequence.length] * (urgent ? 1.25 : 1),
        urgent ? 0.16 : 0.27,
        prefs.music,
      ),
    urgent ? 205 : 310,
  );
  return () => clearInterval(timer);
}
