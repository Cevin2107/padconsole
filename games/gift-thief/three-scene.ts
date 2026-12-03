import * as T from "three";
import { colors, type World } from "../../packages/shared/model";
import { sound, prefs } from "../../packages/shared/audio";
import { powerLooks, supplyTimes, type GiftState, type Kind } from "./index";
import { giftVenue } from "./maps";
import { terrainHeight } from "./terrain";

type Label = { sprite: T.Sprite; canvas: HTMLCanvasElement; text: string };
const palette: Record<Kind, [number, number]> = { small: [0xe24b66, 0xffde9b], premium: [0x268dc9, 0xebf9ff], gold: [0xfbc74c, 0xffee9d], giant: [0xcc56a0, 0xffd49c], mystery: [0x8d63d8, 0xdfbfff] };
const pets = [0xc78251, 0xf8be5f, 0xeee7dc, 0xfbb45f, 0xa7df79, 0xc9bdca, 0xb0c8d5, 0xeeb8bf, 0xf3eee2, 0xcb9ee1];
const animalMarkings = [0x9a533d, 0x80462d, 0x3b3a4d, 0x9d593d, 0x489c77, 0x6a657d, 0x526d8e, 0xcc7597, 0xab807c, 0x7754b5];
const cameraSize = 2070;

export function createGift3D(parent: HTMLElement) {
  let renderer: T.WebGLRenderer;
  try { renderer = new T.WebGLRenderer({ antialias: true }); }
  catch { return undefined; }
  const scene = new T.Scene();
  scene.background = new T.Color(0x263557);
  scene.fog = new T.Fog(0x283856, 1650, 2650);
  const camera = new T.OrthographicCamera(-cameraSize / 2, cameraSize / 2, 620, -620, 1, 4500);
  camera.position.set(0, 1430, 1130);
  camera.lookAt(0, 16, 0);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.domElement.dataset.giftRenderer = "3d";
  renderer.domElement.style.cssText = "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block";
  renderer.domElement.setAttribute("aria-label", "Đấu trường Gift Thief 3D");
  parent.append(renderer.domElement);
  const resize = () => {
    const width = Math.max(1, Math.min(parent.clientWidth, parent.clientHeight * 16 / 9));
    const height = width * 9 / 16;
    renderer.setSize(Math.floor(width), Math.floor(height));
    const vertical = cameraSize * 9 / 32;
    camera.top = vertical;
    camera.bottom = -vertical;
    camera.updateProjectionMatrix();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(parent);
  resize();

  scene.add(new T.HemisphereLight(0xd7e8ff, 0x51617d, 1.7));
  const key = new T.DirectionalLight(0xffe1b0, 2.6);
  key.position.set(-540, 690, -340);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, { left: -1220, right: 1220, top: 950, bottom: -950, near: 5, far: 2600 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = 1.6;
  key.shadow.bias = -.00018;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  scene.add(key);

  const staticWorld = new T.Group(), moving = new T.Group();
  scene.add(staticWorld, moving);
  const shapes = {
    box: new T.BoxGeometry(1, 1, 1), sphere: new T.SphereGeometry(1, 12, 8),
    rock: new T.DodecahedronGeometry(1, 0), cone: new T.ConeGeometry(1, 1, 9),
    cylinder: new T.CylinderGeometry(1, 1, 1, 16),
    ring: new T.TorusGeometry(1, .045, 5, 32),
  };
  const materials = new Map<string, T.Material>();
  function material(color: T.ColorRepresentation, glow = false) {
    const id = String(color) + glow;
    let mat = materials.get(id);
    if (!mat) {
      mat = glow ? new T.MeshBasicMaterial({ color }) : new T.MeshLambertMaterial({ color });
      materials.set(id, mat);
    }
    return mat;
  }
  function mesh(group: T.Object3D, shape: keyof typeof shapes, color: T.ColorRepresentation, x: number, y: number, z: number, w: number, h: number, d: number, glow = false) {
    const node = new T.Mesh(shapes[shape], material(color, glow));
    node.position.set(x, y, z);
    node.scale.set(w, h, d);
    group.add(node);
    return node;
  }
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = shadowCanvas.height = 64;
  const shadowCtx = shadowCanvas.getContext("2d")!;
  const shade = shadowCtx.createRadialGradient(32, 32, 2, 32, 32, 32);
  shade.addColorStop(0, "#15204391"); shade.addColorStop(1, "#15204300");
  shadowCtx.fillStyle = shade; shadowCtx.fillRect(0, 0, 64, 64);
  const shadowTexture = new T.CanvasTexture(shadowCanvas);
  const shadowMaterial = new T.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const shadowGeometry = new T.PlaneGeometry(1, 1);
  function shadow(group: T.Object3D, x: number, y: number, z: number, width: number, depth: number) {
    const m = new T.Mesh(shadowGeometry, shadowMaterial);
    m.position.set(x, y, z); m.rotation.x = -Math.PI / 2; m.scale.set(width, depth, 1);
    group.add(m);
    return m;
  }
  function label(group: T.Object3D, y: number): Label {
    const canvas = document.createElement("canvas");
    canvas.width = 384; canvas.height = 80;
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    const sprite = new T.Sprite(new T.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false }));
    sprite.position.y = y; sprite.scale.set(163, 34, 1);
    sprite.renderOrder = 12;
    group.add(sprite);
    return { sprite, canvas, text: "" };
  }
  function writeLabel(label: Label, text: string, color: string) {
    if (label.text === text) return;
    label.text = text;
    const g = label.canvas.getContext("2d")!;
    g.clearRect(0, 0, 384, 80);
    g.font = "bold 42px system-ui"; g.textAlign = "center"; g.textBaseline = "middle";
    const width = Math.min(378, g.measureText(text).width + 42);
    g.fillStyle = "#1c2953ec"; g.beginPath(); g.roundRect(192 - width / 2, 5, width, 69, 23); g.fill();
    g.strokeStyle = color; g.lineWidth = 4; g.stroke();
    g.fillStyle = "#fff5dd"; g.fillText(text, 192, 41, 340);
    label.sprite.material.map!.needsUpdate = true;
  }
  const stations = new Map<number, { group: T.Group; label: Label; parcels: T.Group; count: string }>();
  const players = new Map<number, { group: T.Group; body: T.Group; label: Label; cargo: T.Group; feet: T.Mesh[]; load: string; shield: T.Mesh; dust: T.Mesh[] }>();
  const objects = new Map<number, T.Group>();
  const supply = new Map<number, T.Group>();
  function gift(kind: Kind) {
    const [shell, ribbon] = palette[kind], base = kind === "giant" ? 42 : 30;
    const g = new T.Group();
    mesh(g, "box", shell, 0, 13, 0, base, 25, base);
    mesh(g, "box", shell, 0, 27, 0, base + 3, 7, base + 3);
    mesh(g, "box", ribbon, 0, 16, 0, 6, 31, base + 4);
    mesh(g, "box", ribbon, 0, 16, 0, base + 4, 31, 6);
    for (const side of [-1, 1]) mesh(g, "sphere", ribbon, side * 6, 32, 0, 7, 4, 4).rotation.z = side * .4;
    return g;
  }
  function snowFootprint(field: GiftState, x: number, z: number, rx: number, rz: number) {
    let low = terrainHeight(field, x, z), high = low;
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      const y = terrainHeight(field, x + Math.cos(angle) * rx, z + Math.sin(angle) * rz);
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
    return { low, high };
  }

  function tent(x: number, z: number, color: string, h: number, snow: boolean) {
    const home = new T.Group();
    home.position.set(x, h, z);
    staticWorld.add(home);
    home.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2;
    const rim = mesh(home, "cylinder", snow ? 0x647891 : 0x3c4361, 0, 0, 0, 79, 12, 79);
    rim.castShadow = rim.receiveShadow = true;
    mesh(home, "cylinder", snow ? 0xb88965 : color, 0, 6, 0, 75, 2, 75).receiveShadow = true;
    if (snow) for (const z of [-20, -4, 12, 28, 44, 60]) {
      const width = Math.sqrt(73 ** 2 - z ** 2) * 2 - 4;
      mesh(home, "box", 0x92694d, 0, 7, z, width, .3, 1.8);
    }
    const roof = new T.Shape();
    const half = 51, peak = 76, length = 67;
    roof.moveTo(-half, 0); roof.lineTo(0, peak); roof.lineTo(half, 0); roof.closePath();
    const geom = new T.ExtrudeGeometry(roof, { depth: length, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 2, bevelThickness: 2 });
    const hut = new T.Mesh(geom, material(color));
    hut.position.set(0, 7, -55);
    hut.castShadow = hut.receiveShadow = true;
    home.add(hut);
    const opening = new T.Shape();
    opening.moveTo(-22, 0); opening.lineTo(0, 50); opening.lineTo(22, 0); opening.closePath();
    const flap = new T.Mesh(new T.ShapeGeometry(opening), material(0x29273f, true));
    flap.position.set(0, 1.5, length + .3); hut.add(flap);
    if (snow) for (const side of [-1, 1]) {
      const slope = Math.atan2(peak, half);
      const cap = mesh(hut, "box", side > 0 ? 0xdbe9f6 : 0xf2f8ff,
        side * (half * .30 + Math.sin(slope) * 4), peak * .70 + Math.cos(slope) * 4,
        length / 2, Math.hypot(half, peak) * .54, 4, length - 4);
      cap.rotation.z = -side * slope;
      cap.castShadow = true;
    }
    mesh(hut, "box", snow ? 0xf3f8ff : 0xfce3b5, 0, peak + 3, length / 2, 8, 6, length + 4);
    mesh(home, "box", 0x8b614b, 58, 32, 20, 5, 61, 5);
    mesh(home, "box", color, 68, 55, 20, 21, 16, 4);
    const lantern = mesh(home, "box", 0xffdb87, 35, 16, 18, 10, 16, 10, true);
    lantern.rotation.y = .35;
    const parcels = new T.Group();
    parcels.position.set(0, 8, 27); home.add(parcels);
    const sign = label(home, 109);
    return { group: home, label: sign, parcels, count: "" };
  }
  function animal(id: number, avatar: number) {
    const g = new T.Group(), body = new T.Group(), cargo = new T.Group();
    const a = avatar % pets.length, fur = pets[a], marks = animalMarkings[a];
    const color = colors[id % colors.length];
    g.add(body, cargo);
    shadow(g, 4, 2, 7, 101, 76);
    const dust = [0, 1, 2].map(i => mesh(g, "sphere", color, 0, 5, 0, 13 - 3 * i, 7 - i, 13 - 3 * i));
    mesh(body, "sphere", color, 0, 26, 0, 23, 24, 22);
    mesh(body, "sphere", fur, 0, 60, 3, 30, 26, 26);
    mesh(body, "sphere", 0xffe8d3, 0, 51, 19, 17, 12, 15);
    const feet = [-1, 1].map(side => mesh(body, "sphere", marks, side * 13, 8, 10, 11, 9, 15));
    for (const side of [-1, 1]) {
      const ear = mesh(body, a === 0 || a === 7 || a === 8 ? "sphere" : "cone", marks, side * 20, 80, -2, 11, a === 8 ? 24 : 18, 10);
      ear.rotation.z = -side * .45;
      mesh(body, "sphere", 0x32283f, side * 10, 64, 25, 4.4, 5.7, 3);
      mesh(body, "sphere", 0xffffff, side * 10 - 1, 66, 27, 1.5, 1.5, 1.5);
      mesh(body, "sphere", fur, side * 23, 29, 9, 9, 12, 10);
    }
    mesh(body, "sphere", marks, 0, 55, 32, 5, 3.5, 3);
    const hat = mesh(body, "cone", 0xd73955, 4, 90, -2, 18, 25, 17);
    hat.rotation.z = -.28;
    mesh(body, "cylinder", 0xfff2e0, 0, 80, -1, 18, 6, 17);
    mesh(body, "sphere", 0xfff2e0, 8, 103, -2, 6, 6, 6);
    const shield = mesh(g, "ring", 0x9fffe0, 0, 8, 0, 46, 46, 46, true);
    shield.rotation.x = -Math.PI / 2;
    moving.add(g);
    return { group: g, body, label: label(g, 119), cargo, feet, load: "", shield, dust };
  }
  let built = false;
  let campPads: { x: number; z: number; level: number }[] = [];
  function nearestCamp(x: number, z: number) {
    let closest: (typeof campPads)[number] | undefined, distance = Infinity;
    for (const pad of campPads) {
      const d = Math.hypot(x - pad.x, z - pad.z);
      if (d >= distance) continue;
      closest = pad;
      distance = d;
    }
    return { closest, distance };
  }
  function landHeight(field: GiftState, x: number, z: number) {
    const height = terrainHeight(field, x, z);
    const { closest, distance } = nearestCamp(x, z);
    return closest ? T.MathUtils.lerp(closest.level, height, T.MathUtils.smoothstep(distance, 87, 115)) : height;
  }
  function build(w: World, field: GiftState) {
    const theme = giftVenue(field.map), snow = field.map === "christmas";
    campPads = w.players.map(p => {
      const { x, y: z } = field.runners[p.id].base;
      return { x, z, level: terrainHeight(field, x, z) };
    });
    scene.fog?.color.set(theme.shade);
    const landWidth = field.width * 2 + (snow ? 220 : 145);
    const landDepth = field.height * 2 + (snow ? 220 : 147);
    const land = new T.PlaneGeometry(landWidth, landDepth, 100, 68);
    land.rotateX(-Math.PI / 2);
    const positions = land.attributes.position, tint: number[] = [], color = new T.Color(), base = new T.Color(theme.path);
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), z = positions.getZ(i);
      const y = landHeight(field, x, z);
      const distance = nearestCamp(x, z).distance;
      positions.setY(i, y);
      color.copy(base).lerp(new T.Color(theme.shade), T.MathUtils.clamp(.18 - y / 240 + .06 * Math.cos(x / 30 + z / 39), .025, .47));
      if (distance < 116) color.lerp(new T.Color(snow ? "#9daec4" : theme.ground), .25 * (1 - T.MathUtils.smoothstep(distance, 78, 116)));
      tint.push(color.r, color.g, color.b);
    }
    land.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
    land.computeVertexNormals();
    const surface = new T.Mesh(land, new T.MeshLambertMaterial({ vertexColors: true }));
    surface.receiveShadow = true;
    staticWorld.add(surface);
    mesh(staticWorld, "box", theme.shade, 0, -56, 0, 2800, 30, 1870);

    let seed = 901;
    const next = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const indoor = field.map === "factory" || field.map === "mall";
    for (let i = 0; i < 21; i++) {
      const x = (i - 10) * 95 + (next() - .5) * 44;
      const z = -field.height - 125 - next() * 85;
      if (indoor) {
        const wallZ = -field.height - 112;
        const height = 82 + 13 * (i % 4);
        mesh(staticWorld, "box", theme.shade, x, height / 2 - 21, wallZ, 83, height, 29);
        mesh(staticWorld, "box", theme.ground, x, height - 19, wallZ, 86, 6, 35);
        mesh(staticWorld, "box", theme.accent, x, height - 31, wallZ + 15, 61, 4, 1, true);
        continue;
      }
      if (snow && Math.abs(x) < 110) continue;
      const h = 90 + next() * 112;
      const cliff = mesh(staticWorld, "rock", i % 2 ? theme.shade : theme.ground,
        x, h * .27 - 35, z, 54 + next() * 61, h * .67, 49 + next() * 50);
      cliff.rotation.y = next() * Math.PI;
      if (snow) mesh(staticWorld, "rock", 0xcadbf1, x - 10, h * .79 - 35, z,
        41 + next() * 33, h * .19, 42).rotation.y = cliff.rotation.y;
    }
    if (snow) {
      mesh(staticWorld, "box", 0x206884, 0, -24, 0, 126, 4, landDepth - 4);
      for (let i = 0; i < 58; i++) mesh(staticWorld, "box", i % 3 ? 0x4c8ea3 : 0x7dbdd0, (next() - .5) * 86, -21, (next() - .5) * (landDepth - 12), 6 + next() * 29, 1, 2.5);
      for (const side of [-1, 1]) {
        const bridge = side * field.height * .48;
        for (let x = -91; x <= 91; x += 14) {
          const y = 8 + (1 - (x / 96) ** 2) * 10;
          mesh(staticWorld, "box", x % 3 ? 0xba8257 : 0xe3ad75, x, y, bridge, 13, 10, 97);
          if (x % 3 === 0) for (const z of [-40, 40]) mesh(staticWorld, "box", 0x805947, x, y + 5, bridge + z, 11, 1, 2);
        }
        for (const x of [-90, 90]) for (const z of [-47, 47]) {
          mesh(staticWorld, "cylinder", 0x805d49, x, 18, bridge + z, 6, 34, 6);
          mesh(staticWorld, "sphere", 0xf8ebd5, x, 35, bridge + z, 7, 3, 7);
        }
        for (let z = -field.height - 55; z < field.height + 60; z += 24) {
          if (Math.abs(Math.abs(z) - field.height * .48) < 57) continue;
          mesh(staticWorld, "rock", z % 4 ? 0x8498b7 : 0x697e9b, side * (54 + next() * 9), -16, z, 15, 17, 17).rotation.y = next() * 6;
        }
      }
    }
    for (const side of [-1, 1]) for (let z = -field.height + 15; z < field.height - 10; z += 38)
      for (let lane = 0; lane < 3; lane++) {
        const x = side * (143 + lane * 32 + Math.sin(z / 89) * 29 + next() * 13);
        const rockZ = z + (lane % 2) * 13;
        const angle = next();
        if (nearestCamp(x, rockZ).distance < 106) continue;
        if (snow) {
          const { high } = snowFootprint(field, x, rockZ, 11, 12);
          const height = 9 + (lane === 0 ? 8 : 1) + Math.cos(z / 48) * 3;
          mesh(staticWorld, "rock", [0x536681, 0x7487a0, 0x667b97][lane], x, high + height * .24, rockZ, 17, height, 18).rotation.y = angle;
          mesh(staticWorld, "rock", 0xdfeafa, x - 1.4, high + height * .83, rockZ + 1, 13.1, height * .38, 14.5).rotation.y = angle;
        } else {
          mesh(staticWorld, "rock", theme.ground, x, terrainHeight(field, x, z) + 2, rockZ, 17, 5, 18).rotation.y = angle;
        }
      }
    for (let i = 0; i < 58; i++) {
      const side = i % 2 ? 1 : -1, east = i % 3 === 0;
      const x = east ? side * (field.width + 27 + next() * 61) : (next() * 2 - 1) * field.width;
      const z = east ? (next() * 2 - 1) * field.height : side * (field.height + 32 + next() * 65);
      if ((snow && Math.abs(x) < 96) || nearestCamp(x, z).distance < 125) continue;
      const y = terrainHeight(field, x, z), scale = 48 + next() * 74;
      const ground = snow ? snowFootprint(field, x, z, 9, 9) : { low: y, high: y };
      const crownY = snow ? ground.high + 7 : y;
      const shadowY = snow ? terrainHeight(field, x + 17, z + 13) : y;
      shadow(staticWorld, x + 17, shadowY + 3, z + 13, scale * 1.2, scale * .87);
      const trunkBase = ground.low - 2.5;
      const trunkTop = crownY + 34.5;
      mesh(staticWorld, "cylinder", 0x755644, x, (trunkBase + trunkTop) / 2, z, snow ? 8 : 6, trunkTop - trunkBase, snow ? 8 : 6);
      for (let layer = 0; layer < 3; layer++) {
        const level = crownY + scale * (.4 + layer * .23), reach = scale * (.43 - layer * .085);
        mesh(staticWorld, "cone", layer % 2 ? 0x39746c : 0x275459, x, level, z, reach, scale * .53, reach);
        if (snow) mesh(staticWorld, "cone", 0xd8edfb, x - 1, level + scale * .09, z, reach * .79, scale * .44, reach * .79);
      }
    }
    for (const side of [-1, 1]) for (const offset of [-.72, .06, .76]) {
      const x = side * (field.width + 10), z = field.height * offset, y = landHeight(field, x, z);
      if (nearestCamp(x, z).distance < 112) continue;
      shadow(staticWorld, x, y + 3, z, 138, 118);
      mesh(staticWorld, "box", 0x795649, x, y + 40, z, 9, 83, 9);
      mesh(staticWorld, "box", 0x704d46, x - side * 16, y + 79, z, 38, 8, 8);
      mesh(staticWorld, "box", 0xffd791, x - side * 30, y + 63, z, 16, 19, 16, true);
      mesh(staticWorld, "cone", 0x654044, x - side * 30, y + 74, z, 13, 12, 13);
      const glow = new T.PointLight(0xffae66, 11500, 175, 2);
      glow.position.set(x - side * 33, y + 64, z); staticWorld.add(glow);
    }
    if (!snow) for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = side * (field.width * .48 + i * 49), z = side * (field.height + 20), y = terrainHeight(field, x, z);
        if (nearestCamp(x, z).distance < 115) continue;
        if (field.map === "birthday" || field.map === "candy") {
          mesh(staticWorld, "cylinder", theme.shade, x, y + 12, z, 37, 24, 36);
          mesh(staticWorld, "cylinder", theme.path, x, y + 30, z, 34, 17, 34);
          mesh(staticWorld, "box", theme.accent, x, y + 51, z, 6, 26, 6);
          mesh(staticWorld, "sphere", 0xffda86, x, y + 68, z, 7, 9, 7, true);
        } else if (field.map !== "tropical") {
          mesh(staticWorld, "box", theme.shade, x, y + 32, z, 47, 66, 56);
          mesh(staticWorld, "box", theme.accent, x, y + 47, z + 29, 33, 13, 5, true);
          mesh(staticWorld, "box", theme.ground, x, y + 68, z, 40, 8, 48);
        } else {
          mesh(staticWorld, "box", 0x90674e, x, y + 14, z, 43, 28, 36);
          mesh(staticWorld, "box", theme.accent, x, y + 29, z, 48, 5, 38);
        }
      }
    }
    if (snow) for (const side of [-1, 1]) {
      const x = side * field.width * .65, z = -side * field.height * .68, y = terrainHeight(field, x, z);
      if (nearestCamp(x, z).distance < 115) continue;
      shadow(staticWorld, x + 12, y + 3, z + 7, 85, 59);
      mesh(staticWorld, "sphere", 0xe1f2ff, x, y + 24, z, 25, 27, 25);
      mesh(staticWorld, "sphere", 0xeef4ff, x, y + 54, z, 20, 20, 20);
      mesh(staticWorld, "cylinder", 0xd63a5e, x, y + 40, z, 21, 8, 21);
      mesh(staticWorld, "cylinder", 0x352d47, x, y + 70, z, 23, 5, 23);
      mesh(staticWorld, "cylinder", 0x352d47, x, y + 79, z, 13, 15, 13);
      mesh(staticWorld, "sphere", 0xef804b, x, y + 52, z + 21, 3.5, 4, 8);
      for (const d of [-7, 7]) mesh(staticWorld, "sphere", 0x453549, x + d, y + 58, z + 19, 2.5, 2.5, 2.5);
    }
    const batches = new Map<string, T.Mesh[]>();
    for (const node of staticWorld.children) {
      if (!(node instanceof T.Mesh)) continue;
      const key = node.geometry.uuid + "/" + (node.material as T.Material).uuid;
      const batch = batches.get(key) ?? [];
      batch.push(node);
      batches.set(key, batch);
    }
    for (const batch of batches.values()) if (batch.length > 1) {
      const combined = new T.InstancedMesh(batch[0].geometry, batch[0].material, batch.length);
      batch.forEach((node, i) => {
        node.updateMatrix();
        combined.setMatrixAt(i, node.matrix);
      });
      staticWorld.remove(...batch);
      staticWorld.add(combined);
    }
    for (const p of w.players) {
      const { base } = field.runners[p.id];
      const y = landHeight(field, base.x, base.y);
      stations.set(p.id, tent(base.x, base.y, colors[p.id % colors.length], y, snow));
      players.set(p.id, animal(p.id, p.avatar ?? p.id));
    }
    renderer.shadowMap.needsUpdate = true;
    built = true;
  }
  function groundY(s: GiftState, x: number, z: number) {
    const height = landHeight(s, x, z);
    const { closest, distance } = nearestCamp(x, z);
    if (closest && distance < 79) return height + 7;
    return s.map === "christmas" && Math.abs(x) < 91 && Math.abs(Math.abs(z) - s.height * .48) < 49
      ? Math.max(height, 13 + (1 - (x / 96) ** 2) * 10)
      : height;
  }
  function refill(group: T.Group, list: readonly { kind: Kind }[], storage: boolean) {
    group.clear();
    list.forEach(({ kind }, i) => {
      const parcel = gift(kind);
      const row = storage ? Math.floor(i / 4) : i;
      parcel.scale.setScalar(storage ? .66 : .74);
      parcel.position.set(storage ? (i % 4 - 1.5) * 21 : 27, row * 20, storage ? (row % 2) * -9 : 20);
      group.add(parcel);
    });
  }
  let world: World | undefined, previous: World | undefined, arrival = 0, frame = 0, event = -1, wave = 0;
  const bursts = new T.Group();
  for (let i = 0; i < 14; i++) mesh(bursts, "rock", i % 2 ? 0xffcc7c : 0xff87b8, 0, 0, 0, 4, 4, 4, true);
  moving.add(bursts);
  function render(now: number) {
    frame = requestAnimationFrame(render);
    const w = world, s = w?.gift;
    if (!w || !s) return;
    if (!built) build(w, s);
    const blend = Math.min(1, (now - arrival) / 34);
    for (const p of w.players) {
      const runner = s.runners[p.id], model = players.get(p.id)!, home = stations.get(p.id)!;
      const old = previous?.players.find(q => q.id === p.id) ?? p;
      const x = T.MathUtils.lerp(old.x, p.x, blend), z = T.MathUtils.lerp(old.y, p.y, blend);
      model.group.position.set(x, groundY(s, x, z), z);
      // The camp badge already identifies its owner when they stand beside the tent.
      model.label.sprite.visible = Math.hypot(x - runner.base.x, z - runner.base.y) >= 115;
      const running = Math.hypot(p.vx, p.vy) > 15;
      model.body.rotation.y = Math.atan2(p.fx, p.fy);
      model.body.rotation.z = runner.stun > w.t ? Math.sin(now / 42) * .33 : 0;
      model.body.position.y = running ? Math.abs(Math.sin(now / 67)) * 7 : Math.sin(now / 280) * 2;
      model.feet.forEach((foot, i) => foot.position.z = 10 + (running ? Math.sin(now / 67 + Math.PI * i) * 10 : 0));
      model.dust.forEach((dust, i) => {
        dust.visible = p.dash > 0;
        dust.position.x = -p.fx * (28 + i * 18);
        dust.position.z = -p.fy * (28 + i * 18);
      });
      model.shield.visible = p.shield || runner.boost > w.t;
      writeLabel(model.label, p.name, colors[p.id % colors.length]);
      writeLabel(home.label, p.name + " · " + p.score, runner.alert > w.t && prefs.flash ? "#ff8a88" : colors[p.id % colors.length]);
      const load = runner.hand.map(g => g.kind).join("/");
      if (model.load !== load) { model.load = load; refill(model.cargo, runner.hand, false); }
      model.cargo.position.y = 27 + model.body.position.y;
      const stock = runner.stock.slice(-12), key = stock.map(g => g.kind).join("/");
      if (home.count !== key) { home.count = key; refill(home.parcels, stock, true); }
    }
    const present = new Set(s.ground.map(g => g.id));
    for (const [id, obj] of objects) if (!present.has(id)) { moving.remove(obj); objects.delete(id); }
    for (const parcel of s.ground) {
      let model = objects.get(parcel.id);
      if (!model) { model = gift(parcel.kind); objects.set(parcel.id, model); moving.add(model); }
      model.position.set(parcel.x, groundY(s, parcel.x, parcel.y) + 5 + 3 * Math.sin(now / 290 + parcel.id), parcel.y);
      model.rotation.y = parcel.id * .92 + .18 * Math.sin(now / 520);
    }
    const joined = [...s.supply.beacons, ...s.powers], active = new Set(s.powers.map(p => p.id));
    const ids = new Set(joined.map(p => p.id));
    for (const [id, obj] of supply) if (!ids.has(id)) {
      obj.traverse(o => { if (o instanceof T.Sprite) { o.material.map?.dispose(); o.material.dispose(); } });
      moving.remove(obj);
      supply.delete(id);
    }
    for (const p of joined) {
      let model = supply.get(p.id);
      if (!model) {
        model = new T.Group();
        const look = powerLooks[p.kind];
        mesh(model, "ring", look.color, 0, 3, 0, 36, 36, 36, true).rotation.x = -Math.PI / 2;
        const orb = new T.Group();
        mesh(orb, "sphere", look.color, 0, 0, 0, 24, 24, 24, true);
        mesh(orb, "sphere", 0x334170, 0, 2, 4, 20, 20, 20);
        writeLabel(label(orb, 28), look.mark + " " + look.name, "#" + look.color.toString(16).padStart(6, "0"));
        model.add(orb); moving.add(model); supply.set(p.id, model);
      }
      const [ring, orb] = model.children;
      const pulsing = Math.sin(now / 150) * .14;
      const scale = active.has(p.id) ? 1 : 1 + pulsing;
      ring.scale.setScalar(36 * scale);
      orb.visible = active.has(p.id);
      orb.position.y = 39 + Math.sin(now / 250 + p.id) * 7
        + Math.max(0, 1 - (w.t - (supplyTimes[s.supply.wave - 1] ?? 0)) / .42) * 100;
      model.position.set(p.x, groundY(s, p.x, p.y), p.y);
    }
    if (s.supply.wave !== wave) { wave = s.supply.wave; sound("alert"); }
    const e = s.event, elapsed = e ? (w.t - e.at) / .55 : 1;
    bursts.visible = !!e && elapsed < 1;
    if (e && bursts.visible) {
      if (e.id !== event) { event = e.id; sound(({ pick: "pickup", deposit: "score", steal: "alert", punch: "impact", gold: "score" } as const)[e.kind]); }
      bursts.position.set(e.x, groundY(s, e.x, e.y) + 20, e.y);
      bursts.children.forEach((particle, i) => {
        const angle = i * 2.4;
        particle.position.set(Math.cos(angle) * elapsed * 90, 45 * Math.sin(Math.PI * elapsed), Math.sin(angle) * elapsed * 90);
        particle.scale.setScalar(5 * (1 - elapsed));
      });
    }
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(render);
  return {
    snapshot(w: World) { previous = world; world = w; arrival = performance.now(); },
    destroy() {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      const geo = new Set<T.BufferGeometry>(Object.values(shapes));
      const mats = new Set<T.Material>(materials.values());
      scene.traverse(o => {
        if (o instanceof T.InstancedMesh) o.dispose();
        if (o instanceof T.Mesh) { geo.add(o.geometry); mats.add(o.material); }
        if (o instanceof T.Sprite) { o.material.map?.dispose(); mats.add(o.material); }
      });
      geo.forEach(g => g.dispose()); mats.forEach(m => m.dispose());
      shadowTexture.dispose(); renderer.dispose(); renderer.domElement.remove();
    },
  };
}

