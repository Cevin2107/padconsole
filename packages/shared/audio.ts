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
  if (!ctx || ctx.state !== "running" || volume <= 0 || prefs.master <= 0)
    return;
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
  const motor = audio.createOscillator(),
    volume = audio.createGain(),
    filter = audio.createBiquadFilter();
  motor.type = "sawtooth";
  motor.frequency.value = 38;
  filter.type = "lowpass";
  filter.frequency.value = 145;
  volume.gain.value = 0;
  motor.connect(filter);
  filter.connect(volume);
  volume.connect(audio.destination);
  motor.start();
  return {
    set(speed: number) {
      motor.frequency.setTargetAtTime(
        38 + speed * 0.14,
        audio.currentTime,
        0.09,
      );
      volume.gain.setTargetAtTime(
        Math.min(1, speed / 120) * prefs.sfx * prefs.master * 0.035,
        audio.currentTime,
        0.13,
      );
    },
    stop() {
      motor.stop();
      motor.disconnect();
      filter.disconnect();
      volume.disconnect();
    },
  };
}
const soundFallback = {
  countdown: 330,
  start: 660,
  finish: 420,
  pickup: 740,
  impact: 150,
  failure: 230,
  score: 880,
  alert: 500,
  dash: 215,
  cargo: 480,
  kitchen: 460,
  slash: 570,
  tile: 390,
} as const;
type Sound = keyof typeof soundFallback;
const samples = new Map<Sound, AudioBuffer>();
const pendingSounds = new Set<Sound>();
const lastSound = new Map<Sound, number>();

export function prepareSounds() {
  const audio = ctx;
  if (!audio) return;
  for (const name of Object.keys(soundFallback) as Sound[]) {
    if (pendingSounds.has(name)) continue;
    pendingSounds.add(name);
    void fetch("/audio/sfx/" + name + ".ogg")
      .then((response) => {
        if (!response.ok) throw Error("Sound unavailable");
        return response.arrayBuffer();
      })
      .then((bytes) => audio.decodeAudioData(bytes))
      .then((buffer) => {
        samples.set(name, buffer);
      })
      .catch(() => {});
  }
}

export function sound(name: Sound) {
  const audio = ctx;
  if (!audio || audio.state !== "running" || !prefs.master || !prefs.sfx)
    return;
  if (audio.currentTime - (lastSound.get(name) ?? -1) < 0.075) return;
  lastSound.set(name, audio.currentTime);
  const buffer = samples.get(name);
  if (!buffer) return effect(soundFallback[name]);
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = buffer;
  gain.gain.value = prefs.master * prefs.sfx * 0.62;
  source.connect(gain);
  gain.connect(audio.destination);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
  };
  source.start();
}

const preferenceListeners = new Set<() => void>();
export function onAudioPreferences(listener: () => void) {
  preferenceListeners.add(listener);
  return () => {
    preferenceListeners.delete(listener);
  };
}

export function saveAudioPreferences() {
  try {
    localStorage.setItem("arena.audio", JSON.stringify(prefs));
  } catch {}
  preferenceListeners.forEach((listener) => listener());
}
