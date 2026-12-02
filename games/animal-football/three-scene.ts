import * as T from "three";
import { sound, prefs } from "../../packages/shared/audio";
import type { Body, World } from "../../packages/shared/model";
import { footballRules, stadium, teamColors } from "./config";
import { fieldSkills, type FootballState } from "./index";

const fur = [
  0xbf865d, 0xf5c06e, 0xe4ded0, 0xeab683, 0x91ce85, 0x968da8, 0xc7d3df,
  0xf6abb8, 0xf2eadb, 0x9eb3c7,
];

export function createFootball3D(parent: HTMLElement) {
  let renderer: T.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true });
  } catch {
    return undefined;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.domElement.dataset.footballRenderer = "3d";
  renderer.domElement.setAttribute("aria-label", "Sân bóng Animal Football 3D");
  renderer.domElement.style.cssText =
    "position:absolute;inset:0;margin:auto;display:block";
  parent.append(renderer.domElement);

  const scene = new T.Scene(),
    stage = new T.Group(),
    live = new T.Group();
  scene.add(stage, live, new T.HemisphereLight(0xe0f4ff, 0x5d7070, 2.0));
  const sun = new T.DirectionalLight(0xffe9c5, 2.3);
  sun.position.set(-430, 720, 280);
  scene.add(sun);
  const camera = new T.OrthographicCamera(-960, 960, 540, -540, 1, 4000);
  camera.position.set(0, 1030, 865);
  camera.lookAt(0, 0, 20);

  const resize = () => {
    const width = Math.max(
      1,
      Math.min(parent.clientWidth, (parent.clientHeight * 16) / 9),
    );
    renderer.setSize(width, (width * 9) / 16);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(parent);
  resize();

  const box = new T.BoxGeometry(),
    sphere = new T.SphereGeometry(1, 14, 10);
  const ring = new T.RingGeometry(0.8, 1, 36);
  ring.rotateX(-Math.PI / 2);
  const circle = new T.CircleGeometry(1, 24);
  circle.rotateX(-Math.PI / 2);
  const ballGeometry = new T.IcosahedronGeometry(1, 1);
  const materials = new Map<string, T.Material>();
  const textures = new Set<T.Texture>();
  function material(color: T.ColorRepresentation, flat = false) {
    const key = String(color) + flat;
    let result = materials.get(key);
    if (!result) {
      result = flat
        ? new T.MeshBasicMaterial({ color })
        : new T.MeshLambertMaterial({ color });
      materials.set(key, result);
    }
    return result;
  }
  function mesh(
    parent: T.Object3D,
    geo: T.BufferGeometry,
    color: T.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    flat = false,
  ) {
    const object = new T.Mesh(geo, material(color, flat));
    object.position.set(x, y, z);
    object.scale.set(sx, sy, sz);
    parent.add(object);
    return object;
  }
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = shadowCanvas.height = 64;
  const shadowCtx = shadowCanvas.getContext("2d")!;
  const fade = shadowCtx.createRadialGradient(32, 32, 2, 32, 32, 31);
  fade.addColorStop(0, "#062426ba");
  fade.addColorStop(0.52, "#12283078");
  fade.addColorStop(1, "#12283000");
  shadowCtx.fillStyle = fade;
  shadowCtx.fillRect(0, 0, 64, 64);
  const shadowMap = new T.CanvasTexture(shadowCanvas);
  textures.add(shadowMap);
  const shadowMat = new T.MeshBasicMaterial({
    map: shadowMap,
    transparent: true,
    depthWrite: false,
  });
  const shadowGeometry = new T.PlaneGeometry();
  shadowGeometry.rotateX(-Math.PI / 2);
  function shadow(parent: T.Object3D, size: number) {
    const plane = new T.Mesh(shadowGeometry, shadowMat);
    plane.position.set(4, 0.38, 5);
    plane.scale.set(size, 1, size * 0.82);
    parent.add(plane);
  }

  function sign(parent: T.Object3D, text: string, color: string) {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 72;
    const g = canvas.getContext("2d")!;
    g.font = "800 35px system-ui";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const width = Math.min(316, Math.max(64, g.measureText(text).width + 37));
    g.fillStyle = "#101f30ea";
    g.strokeStyle = color;
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect((320 - width) / 2, 5, width, 62, 22);
    g.fill();
    g.stroke();
    g.fillStyle = "#fff7ee";
    g.fillText(text, 160, 36, 285);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    textures.add(texture);
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: texture,
        depthTest: false,
        depthWrite: false,
      }),
    );
    sprite.scale.set(123, 27.7, 1);
    sprite.renderOrder = 6;
    parent.add(sprite);
    return sprite;
  }

  const goals: T.Group[] = [];
  function build(f: FootballState) {
    const theme = stadium(f.setup.stadium),
      { x, y } = f;
    scene.background = new T.Color(theme.land).multiplyScalar(0.61);
    mesh(stage, box, theme.land, 0, -47, 13, x * 2 + 350, 74, y * 2 + 290);
    mesh(stage, box, "#163d3d", 0, -8, 0, x * 2 + 190, 13, y * 2 + 132);
    for (let i = 0; i < 12; i++)
      mesh(
        stage,
        box,
        i % 2 ? theme.stripe : theme.grass,
        -x + ((i + 0.5) * x) / 6,
        -1.5,
        0,
        x / 6,
        3,
        y * 2,
      );
    const turf = document.createElement("canvas");
    turf.width = 256;
    turf.height = 256;
    const detail = turf.getContext("2d")!;
    let seed = 47;
    const rand = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 2600; i++) {
      detail.fillStyle = i % 3 === 0 ? "#ecffbd27" : "#173d282a";
      detail.fillRect(
        rand() * 256,
        rand() * 256,
        0.5 + rand() * 2.5,
        0.8 + rand() * 4,
      );
    }
    const pattern = new T.CanvasTexture(turf);
    pattern.colorSpace = T.SRGBColorSpace;
    pattern.wrapS = pattern.wrapT = T.RepeatWrapping;
    pattern.repeat.set(5, 3);
    textures.add(pattern);
    const turfMaterial = new T.MeshBasicMaterial({
      map: pattern,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    });
    materials.set("turf", turfMaterial);
    const turfMesh = new T.Mesh(
      new T.PlaneGeometry(x * 2, y * 2),
      turfMaterial,
    );
    turfMesh.rotation.x = -Math.PI / 2;
    turfMesh.position.y = 0.07;
    stage.add(turfMesh);

    const paint = (a: number, b: number, w: number, d: number) =>
      mesh(stage, box, "#f1f7e4", a, 0.18, b, w, 0.24, d, true);
    paint(0, -y, 2 * x + 4, 4);
    paint(0, y, 2 * x + 4, 4);
    paint(0, 0, 4, y * 2);
    const middle = mesh(stage, ring, "#f1f7e4", 0, 0.32, 0, 79, 1, 79, true);
    // Scale the ring's inner edge independently to keep the center line thin.
    const centerRing = new T.RingGeometry(75, 79, 64);
    centerRing.rotateX(-Math.PI / 2);
    middle.geometry = centerRing;
    middle.scale.set(1, 1, 1);
    for (const side of [-1, 1]) {
      paint(side * x, 0, 4, 2 * y);
      for (const [depth, half] of [
        [120, 135],
        [53, 82],
      ]) {
        paint(side * (x - depth), 0, 4, 2 * half);
        for (const end of [-1, 1])
          paint(side * (x - depth / 2), end * half, depth, 4);
      }
      for (const corner of [-1, 1]) {
        mesh(stage, box, "#faf4db", side * x, 23, corner * y, 3, 48, 3);
        mesh(stage, box, theme.trim, side * x + 8, 41, corner * y, 16, 11, 4);
      }
      const goal = new T.Group();
      goal.position.x = side * x;
      const post = "#edf9ff",
        depth = 47,
        height = 73;
      for (const end of [-1, 1]) {
        mesh(goal, box, post, 0, height / 2, end * f.goal, 7, height, 7, true);
        mesh(
          goal,
          box,
          post,
          side * depth,
          height / 2,
          end * f.goal,
          4,
          height,
          4,
          true,
        );
        for (let h = 9; h < height; h += 10)
          mesh(
            goal,
            box,
            "#a4c7cc",
            (side * depth) / 2,
            h,
            end * f.goal,
            depth,
            0.9,
            0.9,
            true,
          );
      }
      for (const h of [1, height]) {
        mesh(goal, box, post, 0, h, 0, 6, 6, f.goal * 2 + 5, true);
        mesh(goal, box, post, side * depth, h, 0, 4, 4, f.goal * 2 + 3, true);
      }
      for (let z = -f.goal; z <= f.goal; z += 12) {
        mesh(
          goal,
          box,
          "#b7d2d4",
          side * depth,
          height / 2,
          z,
          1.2,
          height,
          1,
          true,
        );
        mesh(
          goal,
          box,
          "#b7d2d4",
          (side * depth) / 2,
          height,
          z,
          depth,
          1,
          1,
          true,
        );
      }
      for (let h = 10; h < height; h += 10)
        mesh(goal, box, "#b7d2d4", side * depth, h, 0, 1, 1, f.goal * 2, true);
      stage.add(goal);
      goals.push(goal);
    }

    const crowdColors = [
      teamColors[0],
      teamColors[1],
      theme.trim,
      "#96c0ad",
      "#6e7e91",
      "#e5eeed",
    ];
    const person = new T.InstancedMesh(sphere, material("#ffffff"), 120);
    const seat = new T.Object3D();
    for (let row = 0; row < 3; row++) {
      const z = -y - 57 - row * 26,
        h = 8 + row * 16;
      mesh(
        stage,
        box,
        row % 2 ? "#263d4e" : "#334b5b",
        0,
        h / 2 - 8,
        z,
        2 * x + 190,
        h + 15,
        25,
      );
      for (let j = 0; j < 40; j++) {
        const i = row * 40 + j;
        seat.position.set(((j - 19.5) * (x * 2 + 110)) / 40, h + 8, z);
        seat.scale.set(7 + (j % 3), 12, 7);
        seat.updateMatrix();
        person.setMatrixAt(i, seat.matrix);
        person.setColorAt(
          i,
          new T.Color(
            crowdColors[(i * 17 + Math.floor(j / 5)) % crowdColors.length],
          ),
        );
      }
    }
    stage.add(person);
    const terrace = new T.InstancedMesh(box, material("#ffffff"), 48);
    for (let i = 0; i < terrace.count; i++) {
      const side = i < 24 ? -1 : 1;
      const row = Math.floor((i % 24) / 12);
      const z = ((i % 12) - 5.5) * ((2 * y) / 12);
      const height = 25 + row * 18;
      seat.position.set(side * (x + 110 + row * 19), height / 2 - 10, z);
      seat.scale.set(19, height, (2 * y) / 12 - 3);
      seat.updateMatrix();
      terrace.setMatrixAt(i, seat.matrix);
      terrace.setColorAt(
        i,
        new T.Color(i % 4 === 0 ? theme.trim : row ? "#354e62" : "#263e51"),
      );
    }
    stage.add(terrace);
    for (const side of [-1, 1]) {
      const px = side * (x + 136),
        pz = -y - 134;
      mesh(stage, box, "#263642", px, 45, pz, 31, 124, 25);
      mesh(stage, box, "#536878", px, 115, pz, 74, 16, 18);
      for (const offset of [-24, 0, 24])
        mesh(stage, box, "#e8f8ff", px + offset, 115, pz + 10, 17, 8, 4, true);
      mesh(stage, box, theme.trim, side * (x + 103), 22, y * 0.42, 4, 22, 79);
      mesh(
        stage,
        box,
        teamColors[side < 0 ? 0 : 1],
        side * (x + 101),
        29,
        y * 0.42,
        3,
        4,
        76,
        true,
      );
    }
    for (const side of [-1, 1]) {
      mesh(stage, box, "#516570", side * (x + 43), 64, -y - 101, 7, 125, 8);
      mesh(stage, box, "#12283a", side * (x + 43), 127, -y - 101, 73, 26, 10);
      for (let i = -2; i <= 2; i++)
        mesh(
          stage,
          box,
          theme.trim,
          side * (x + 43) + i * 12,
          127,
          -y - 94,
          9,
          16,
          6,
          true,
        );
    }
    for (const side of [-1, 1]) {
      // Touchline gantries, benches, and small details in front of the stands.
      mesh(
        stage,
        box,
        theme.trim,
        side * (x + 77),
        -1,
        0,
        4,
        3,
        y * 2 + 133,
        true,
      );
      mesh(
        stage,
        box,
        theme.trim,
        side * (x * 0.5 + 26),
        -1,
        y + 60,
        x - 23,
        3,
        4,
        true,
      );
      const benchX = side * (x * 0.42);
      const teamColor = teamColors[side < 0 ? 0 : 1];
      mesh(stage, box, "#132936", benchX, 0, y + 47, 184, 4, 35);
      mesh(stage, box, teamColor, benchX, 39, y + 56, 183, 7, 22);
      for (let j = -2; j <= 2; j++) {
        mesh(stage, box, "#89aaa6", benchX + j * 39, 12, y + 53, 29, 5, 12);
        mesh(stage, box, teamColor, benchX + j * 39, 16, y + 61, 28, 14, 4);
      }
      for (const end of [-1, 1])
        mesh(stage, box, "#809296", benchX + end * 84, 19, y + 62, 4, 36, 5);
      for (let i = 0; i < 5; i++) {
        const boardX = side * (x * 0.17 + i * x * 0.16);
        mesh(
          stage,
          box,
          i % 2 ? theme.land : "#223d51",
          boardX,
          8,
          -y - 36,
          x * 0.139,
          24,
          5,
        );
        mesh(
          stage,
          box,
          i % 2 ? theme.trim : teamColor,
          boardX,
          9,
          -y - 32.9,
          x * 0.09,
          3,
          1,
          true,
        );
      }
      const cornerX = side * (x + 101);
      const wintry = f.setup.stadium === "snowy-stadium";
      const greenery =
        f.setup.stadium === "jungle-cup" || f.setup.stadium === "beach-arena";
      for (let j = 0; j < 4; j++) {
        const position = (j - 1.5) * y * 0.5;
        if (greenery) {
          mesh(stage, box, "#7d5b52", cornerX, 22, position, 13, 44, 13);
          mesh(stage, sphere, theme.stripe, cornerX, 52, position, 30, 23, 25);
        } else if (wintry) {
          mesh(stage, sphere, "#e6f3fc", cornerX, 5, position, 28, 14, 24);
          mesh(
            stage,
            sphere,
            "#b4d2e5",
            cornerX + side * 6,
            8,
            position + 17,
            19,
            11,
            17,
          );
        } else {
          mesh(stage, box, theme.land, cornerX, 8, position, 20, 20, 28);
          mesh(
            stage,
            box,
            theme.trim,
            cornerX - side * 10,
            12,
            position,
            3,
            6,
            15,
            true,
          );
        }
      }
    }
  }

  function makePlayer(p: Body, team: number) {
    const root = new T.Group(),
      body = new T.Group();
    root.add(body);
    live.add(root);
    const skin = fur[(p.avatar ?? p.id) % fur.length],
      color = teamColors[team];
    shadow(root, 60);
    mesh(root, ring, color, 0, 0.55, 0, 27, 1, 27, true);
    mesh(body, sphere, color, 0, 24, 0, 20, 21, 15);
    mesh(body, box, "#eef4fc", 0, 29, 13.5, 16, 5, 3, true);
    mesh(body, sphere, skin, 0, 54, 2, 23, 21, 21);
    mesh(body, sphere, "#f8dfc4", 0, 48, 16, 13, 9, 9);
    mesh(body, sphere, "#263147", 0, 51, 23, 4, 3, 3);
    const feet = [-1, 1].map((side) => {
      mesh(
        body,
        sphere,
        skin,
        side * 17,
        70,
        1,
        8,
        (p.avatar ?? p.id) % 4 === 0 ? 15 : 10,
        8,
      );
      mesh(body, sphere, "#2b3447", side * 7, 58, 20, 3.1, 4.4, 3.2);
      mesh(body, sphere, skin, side * 21, 25, 2, 8, 11, 8);
      return mesh(body, sphere, "#172536", side * 11, 7, 5, 9, 7, 14);
    });
    const label = sign(root, p.name, color);
    label.position.y = 93;
    const bar = mesh(root, box, "#ffe083", 0, 77, 1, 38, 5, 3, true);
    return { root, body, feet, bar };
  }

  const actors = new Map<number, ReturnType<typeof makePlayer>>();
  const balls: { root: T.Group; shell: T.Mesh }[] = [];
  const skills: T.Group[] = [];
  let previous: World | undefined,
    world: World | undefined,
    received = 0,
    frame = 0,
    lastEvent = -1,
    built = false;
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    const w = world,
      f = w?.football;
    if (!w || !f) return;
    if (!built) {
      build(f);
      built = true;
    }
    const alpha = T.MathUtils.clamp((now - received) / 34, 0, 1);
    const time = w.t + alpha / 30;
    const replay = f.replay && f.celebration > time ? f.replay[0] : undefined;
    for (const goal of goals) goal.position.z = f.goalY;
    const goalFlash =
      f.celebration > time && f.event
        ? Math.max(0, 1 - (time - f.event.at) / 1.8)
        : 0;
    camera.zoom =
      (1 + Math.max(0, 775 - f.x) / 1450) *
      (prefs.shake ? 1 + goalFlash * 0.035 : 1);
    camera.updateProjectionMatrix();
    for (const p of w.players) {
      const info = f.players[p.id];
      let actor = actors.get(p.id);
      if (!actor) {
        actor = makePlayer(p, info.team);
        actors.set(p.id, actor);
      }
      const old = previous?.players.find((q) => q.id === p.id) ?? p;
      const ghost = replay?.players.find((q) => q.id === p.id);
      actor.root.position.set(
        ghost?.x ?? T.MathUtils.lerp(old.x, p.x, alpha),
        0,
        ghost?.y ?? T.MathUtils.lerp(old.y, p.y, alpha),
      );
      const moving = Math.min(1, Math.hypot(p.vx, p.vy) / 210);
      const stride = Math.sin(time * 19 + p.id) * moving;
      actor.body.rotation.y = Math.atan2(p.fx, p.fy);
      actor.body.position.y =
        goalFlash && info.team === f.event?.team
          ? Math.abs(Math.sin(time * 13)) * 18
          : Math.abs(stride) * 3;
      actor.feet.forEach((foot, i) => {
        foot.position.z = 5 + stride * (i ? 12 : -12);
      });
      actor.bar.visible = info.charge > 0;
      actor.bar.scale.x = (38 * info.charge) / footballRules.charge;
    }
    const positions = replay?.balls ?? f.balls;
    for (const [i, b] of positions.entries()) {
      if (!balls[i]) {
        const root = new T.Group(),
          shell = mesh(root, ballGeometry, "#f5f7e8", 0, 0, 0, 1, 1, 1);
        for (const [x, y, z] of [
          [0, 0.91, 0],
          [0, 0.2, 0.9],
          [0.89, 0.2, 0],
          [-0.89, -0.24, 0],
          [0, -0.24, -0.89],
        ])
          mesh(shell, sphere, "#182e47", x, y, z, 0.28, 0.28, 0.28);
        shadow(root, 41);
        live.add(root);
        balls[i] = { root, shell };
      }
      const visual = balls[i],
        old = previous?.football?.balls[i] ?? b;
      visual.root.visible = true;
      visual.root.position.set(
        replay ? b.x : T.MathUtils.lerp(old.x, b.x, alpha),
        0,
        replay ? b.y : T.MathUtils.lerp(old.y, b.y, alpha),
      );
      visual.shell.position.y = b.r + 3;
      visual.shell.scale.setScalar(b.r);
      const v = f.balls[i];
      if (v && !replay) {
        visual.shell.rotation.x += v.vy * 0.0008;
        visual.shell.rotation.z -= v.vx * 0.0008;
      }
    }
    for (let i = positions.length; i < balls.length; i++)
      balls[i].root.visible = false;
    const drops = replay ? [] : (f.skillDrops ?? []);
    for (const [i, drop] of drops.entries()) {
      if (!skills[i]) {
        skills[i] = new T.Group();
        live.add(skills[i]);
      }
      const node = skills[i],
        colors = fieldSkills[drop.kind];
      if (node.name !== drop.kind) {
        node.name = drop.kind;
        node.clear();
        mesh(node, circle, "#163247", 0, 0.4, 0, 26, 1, 26, true);
        mesh(node, ring, colors.color, 0, 0.58, 0, 29, 1, 29, true);
        const token = mesh(node, box, colors.color, 0, 21, 0, 20, 20, 20, true);
        token.rotation.z = Math.PI / 4;
      }
      node.visible = true;
      node.position.set(drop.x, 0, drop.y);
      node.rotation.y = time * 2.5;
      node.children[2].position.y = 23 + Math.sin(time * 7) * 4;
    }
    for (let i = drops.length; i < skills.length; i++)
      skills[i].visible = false;
    if (f.event && f.event.at !== lastEvent) {
      lastEvent = f.event.at;
      sound(f.celebration ? "score" : f.event.label === "PERFECT SHOT!" ? "dash" : "impact");
    }
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(draw);
  return {
    snapshot(w: World) {
      previous = world;
      world = w;
      received = performance.now();
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      const geometries = new Set<T.BufferGeometry>([
        box,
        sphere,
        ring,
        circle,
        ballGeometry,
        shadowGeometry,
      ]);
      scene.traverse((node) => {
        if (node instanceof T.InstancedMesh) node.dispose();
        if (node instanceof T.Mesh) geometries.add(node.geometry);
        if (node instanceof T.Sprite) node.material.dispose();
      });
      geometries.forEach((geo) => geo.dispose());
      materials.forEach((mat) => mat.dispose());
      textures.forEach((texture) => texture.dispose());
      shadowMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
