import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { colors, type Seat, type World } from "../../packages/shared/model";
import { effect, prefs } from "../../packages/shared/audio";
import {
  crownHeight,
  crownVenue,
  crownWalls,
  crownZones,
  type Field,
} from "./maps";

const aspect = 16 / 9;
const skin = [
  0xb5794e, 0xf2a954, 0xf5e8cd, 0xf1b17e, 0x9ed268, 0xa5a0b2, 0xc7af91,
  0xf6a5ac, 0xf5e0d7, 0xae97bd,
];
const palettes = { gold: 0xffca55, shade: 0x44364a, cream: 0xffebbe };
export const fieldPreview = (map?: string): Field => ({
  map: crownVenue(map).id,
  width: 441,
  depth: 326,
});

export function createCapture3D(
  parent: HTMLElement,
  preview?: Field,
  ceremony?: readonly (Seat & { place: number })[],
) {
  let renderer: T.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true });
  } catch {
    const message = document.createElement("p");
    message.className = "capture-webgl";
    message.textContent = "Cần bật đồ họa WebGL để hiển thị đấu trường 3D.";
    parent.append(message);
    return { snapshot: (_w: World) => {}, destroy: () => message.remove() };
  }
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(
    -696,
    696,
    696 / aspect,
    -696 / aspect,
    1,
    3600,
  );
  camera.position.set(0, 1230, 825);
  camera.lookAt(0, 12, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.domElement.dataset.captureRenderer = "3d";
  renderer.domElement.setAttribute("aria-label", "Đấu trường Crown Capture 3D");
  parent.append(renderer.domElement);
  const staticWorld = new T.Group(),
    actors = new T.Group();
  scene.add(staticWorld, actors);
  const ambient = new T.HemisphereLight(0xffefd7, 0x777892, 2.0);
  scene.add(ambient);
  const sun = new T.DirectionalLight(0xffe4b6, 2.5);
  sun.position.set(-550, 850, 330);
  Object.assign(sun.shadow.camera, {
    left: -940,
    right: 940,
    bottom: -850,
    top: 850,
    near: 10,
    far: 2800,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 1.8;
  sun.shadow.bias = -0.00012;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  scene.add(sun);
  const shapes = {
    box: new T.BoxGeometry(1, 1, 1),
    stone: new RoundedBoxGeometry(1, 1, 1, 1, 0.065),
    rock: new T.DodecahedronGeometry(1, 0),
    ball: new T.SphereGeometry(1, 12, 8),
    cone: new T.ConeGeometry(1, 1, 7),
    trunk: new T.CylinderGeometry(0.67, 1, 1, 9),
    disc: new T.CylinderGeometry(1, 1, 1, 24),
    ring: new T.TorusGeometry(1, 0.065, 6, 32),
  };
  const materials = new Map<string, T.Material>();
  const instances: T.InstancedMesh[] = [];
  function batchModels(parent: T.Group) {
    const sets = new Map<string, T.Mesh[]>();
    for (const child of parent.children) {
      if (
        !(child instanceof T.Mesh) ||
        Array.isArray(child.material) ||
        child.material.transparent
      )
        continue;
      const key = [
        child.geometry.id,
        child.material.id,
        child.castShadow,
        child.receiveShadow,
      ].join("/");
      const meshes = sets.get(key) ?? [];
      meshes.push(child);
      sets.set(key, meshes);
    }
    for (const meshes of sets.values()) {
      if (meshes.length < 2) continue;
      const batch = new T.InstancedMesh(
        meshes[0].geometry,
        meshes[0].material,
        meshes.length,
      );
      batch.castShadow = meshes[0].castShadow;
      batch.receiveShadow = meshes[0].receiveShadow;
      for (const [index, mesh] of meshes.entries()) {
        mesh.updateMatrix();
        batch.setMatrixAt(index, mesh.matrix);
      }
      parent.remove(...meshes);
      parent.add(batch);
      instances.push(batch);
    }
  }
  function mesh(
    g: T.Object3D,
    kind: keyof typeof shapes,
    color: T.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    glow = false,
  ) {
    const key = color + "/" + glow;
    let mat = materials.get(key);
    if (!mat) {
      mat = glow
        ? new T.MeshBasicMaterial({ color })
        : new T.MeshStandardMaterial({
            color,
            roughness: 0.82,
            flatShading: kind === "rock",
          });
      materials.set(key, mat);
    }
    const m = new T.Mesh(shapes[kind], mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    g.add(m);
    return m;
  }
  const shadowTex = (() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    const ring = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    ring.addColorStop(0, "#170e20aa");
    ring.addColorStop(0.55, "#170e2066");
    ring.addColorStop(1, "#170e2000");
    ctx.fillStyle = ring;
    ctx.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(canvas);
  })();
  const shadowShape = new T.PlaneGeometry(1, 1);
  const shadowMat = new T.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  function shadow(
    g: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
  ) {
    const m = new T.Mesh(shadowShape, shadowMat);
    m.position.set(x, y, z);
    m.scale.set(w, d, 1);
    m.rotation.x = -Math.PI / 2;
    g.add(m);
    return m;
  }
  function jewelCrown(g: T.Object3D) {
    mesh(g, "disc", 0xb77822, 0, 0, 0, 17, 7, 17);
    mesh(g, "disc", palettes.gold, 0, 5, 0, 19, 6, 19);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      mesh(
        g,
        "cone",
        palettes.gold,
        Math.cos(a) * 13,
        14,
        Math.sin(a) * 13,
        8,
        19,
        8,
      );
      mesh(
        g,
        "ball",
        0xfff1ad,
        Math.cos(a) * 13,
        24,
        Math.sin(a) * 13,
        3,
        3,
        3,
        true,
      );
    }
    mesh(g, "rock", 0xf55783, 0, 7, 18, 6, 7, 4, true);
  }
  let field: Field | undefined,
    world: World | undefined,
    ground: T.BufferGeometry | undefined;
  let walls: T.Group[] = [],
    zones: T.Mesh[] = [];
  const floorMat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
  });
  const floorDetail = (() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1450; i++) {
      const x = (i * 119.73) % 256;
      const y = (i * 53.29) % 256;
      ctx.fillStyle =
        i % 7 === 0 ? "#d3d3d3" : i % 3 === 0 ? "#e6e6e6" : "#f3f3f3";
      ctx.fillRect(x, y, (i % 4) + 1, (i % 2) + 1);
    }
    const texture = new T.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(5, 4);
    texture.colorSpace = T.SRGBColorSpace;
    return texture;
  })();
  floorMat.map = floorDetail;
  let seed = 98;
  const roll = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const masonry = [0x737883, 0x7e838b, 0x878994, 0x696f7c, 0x90929a];

  function stoneWall(
    parent: T.Group,
    x: number,
    y: number,
    z: number,
    length: number,
    thickness: number,
    height: number,
    rotation: number,
  ) {
    const wall = new T.Group();
    wall.position.set(x, y, z);
    wall.rotation.y = rotation;
    parent.add(wall);
    const columns = Math.max(1, Math.round(length / 31));
    const width = length / columns;
    const rows = height >= 36 ? 2 : 1;
    const course = height / rows;
    for (let row = 0; row < rows; row++) {
      const offset = row % 2 ? width / 2 : 0;
      for (let i = 0; i < columns + Number(offset > 0); i++) {
        const start = Math.max(0, i * width - offset);
        const end = Math.min(length, (i + 1) * width - offset);
        const stone = mesh(
          wall,
          "stone",
          masonry[Math.floor(roll() * masonry.length)],
          (start + end - length) / 2,
          row * course + course / 2,
          (roll() - 0.5) * 2,
          end - start - 1.1,
          course + 0.4,
          thickness + roll() * 1.8,
        );
        stone.rotation.y = (roll() - 0.5) * 0.035;
        stone.castShadow = stone.receiveShadow = true;
      }
    }
    for (let i = 0; i < columns; i++) {
      const cap = mesh(
        wall,
        "stone",
        masonry[2 + (i % 3)],
        (i + 0.5) * width - length / 2,
        height + 2,
        0,
        width - 0.5,
        8,
        thickness + 5,
      );
      cap.castShadow = cap.receiveShadow = true;
    }
    return wall;
  }

  function buildCourtyard(s: Field) {
    const { width, depth } = s;
    const put = (
      kind: keyof typeof shapes,
      color: number,
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
    ) => {
      const model = mesh(staticWorld, kind, color, x, y, z, sx, sy, sz);
      model.castShadow = model.receiveShadow = true;
      return model;
    };
    const groundAt = (x: number, z: number) => crownHeight(s, x, z, 0);
    // Short stretches follow the bank and keep the front edge below player silhouettes.
    for (const side of [-1, 1]) {
      for (let start = -width; start < width - 1; start += 120) {
        const end = Math.min(width, start + 120),
          x = (start + end) / 2,
          z = side * (depth + 4);
        const wall = stoneWall(
          staticWorld,
          x,
          groundAt(x, z) - 5,
          z,
          end - start,
          29,
          side < 0 ? 51 : 29,
          0,
        );
        batchModels(wall);
      }
      for (let start = -depth; start < depth - 1; start += 108) {
        const end = Math.min(depth, start + 108),
          x = side * (width + 4),
          z = (start + end) / 2;
        const wall = stoneWall(
          staticWorld,
          x,
          groundAt(x, z) - 5,
          z,
          end - start,
          31,
          42,
          Math.PI / 2,
        );
        batchModels(wall);
      }
      for (const front of [false, true]) {
        const x = side * (width + 8),
          z = (front ? 1 : -1) * (depth + 6);
        const pad = groundAt(x, z),
          height = front ? 28 : 64;
        put("stone", 0x626974, x, pad + height / 2, z, 52, height + 5, 52);
        put("stone", 0x9799a3, x, pad + height, z, 56, 8, 56);
        if (front) continue;
        for (const dx of [-19, 19])
          for (const dz of [-19, 19]) {
            put(
              "stone",
              0x777d89,
              x + dx,
              pad + height + 9,
              z + dz,
              14,
              14,
              14,
            );
          }
        put("trunk", 0x785531, x, pad + height + 20, z, 2, 37, 2);
        put(
          "box",
          side < 0 ? 0x8e384b : 0x35586a,
          x + 12,
          pad + height + 28,
          z,
          24,
          12,
          2,
        );
      }
    }

    const leaves = [0x416334, 0x567c39, 0x32532d, 0x688040];
    const tree = (x: number, z: number, height: number) => {
      const y = groundAt(x, z);
      const trunk = put(
        "trunk",
        0x58402f,
        x,
        y + height * 0.32,
        z,
        height * 0.085,
        height * 0.72,
        height * 0.085,
      );
      trunk.rotation.z = (roll() - 0.5) * 0.16;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + roll() * 0.7;
        const root = put(
          "rock",
          0x57422e,
          x + Math.cos(a) * height * 0.105,
          y + 2,
          z + Math.sin(a) * height * 0.105,
          height * 0.16,
          height * 0.057,
          height * 0.05,
        );
        root.rotation.y = -a;
      }
      for (let i = 0; i < 5; i++) {
        const a = i * 2.4;
        const spread = i === 0 ? 0 : height * 0.2;
        const crown = put(
          "rock",
          leaves[i % leaves.length],
          x + Math.cos(a) * spread,
          y + height * (i === 0 ? 0.92 : 0.74 + roll() * 0.14),
          z + Math.sin(a) * spread,
          height * 0.32,
          height * 0.25,
          height * 0.3,
        );
        crown.rotation.y = roll() * Math.PI;
      }
    };
    // The taller canopy frames the sides and rear. Foreground planting stays low.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 10; i++) {
        const z = ((i / 9) * 2 - 1) * (depth + 58) + (roll() - 0.5) * 30;
        tree(side * (width + 91 + roll() * 120), z, 76 + roll() * 83);
      }
    }
    for (let i = 0; i < 9; i++) {
      tree(
        ((i / 8) * 2 - 1) * (width + 50),
        -depth - 100 - roll() * 90,
        75 + roll() * 64,
      );
    }
    for (let i = 0; i < 190; i++) {
      const side = i % 4 < 2 ? -1 : 1,
        alongX = i % 2 === 0;
      const x = alongX
        ? (roll() * 2 - 1) * (width + 105)
        : side * (width + 25 + roll() * 160);
      const z = alongX
        ? side * (depth + 25 + roll() * 150)
        : (roll() * 2 - 1) * (depth + 120);
      const y = groundAt(x, z),
        size = 4 + roll() * 14;
      const bush = put(
        "rock",
        i % 9 === 0 ? 0x6a7270 : leaves[i % leaves.length],
        x,
        y + size * 0.24,
        z,
        size * 1.15,
        size * 0.62,
        size,
      );
      bush.rotation.y = roll() * Math.PI;
      if (i % 12 === 0)
        put("ball", 0xcf9f47, x + 2, y + size * 0.75, z, 3, 2, 3);
    }
    for (let i = 0; i < 18; i++) {
      const x = (roll() * 2 - 1) * (width + 100),
        z = depth + 31 + roll() * 142;
      const y = groundAt(x, z);
      put("rock", leaves[i % leaves.length], x, y + 8, z, 15, 11, 12);
    }
  }

  function buildArena(s: Field) {
    field = s;
    instances.splice(0).forEach((batch) => batch.dispose());
    staticWorld.clear();
    ground?.dispose();
    seed = 98;
    const map = crownVenue(s.map),
      { width, depth } = s;
    const courtyard = s.map === "courtyard";
    camera.position.set(0, courtyard ? 1100 : 1230, courtyard ? 930 : 825);
    camera.lookAt(0, courtyard ? 18 : 12, 0);
    ambient.intensity = courtyard ? 1.35 : 2;
    ambient.groundColor.setHex(courtyard ? 0x67735a : 0x777892);
    sun.intensity = courtyard ? 2.8 : 2.5;
    sun.position.set(-550, courtyard ? 700 : 850, courtyard ? -460 : 330);
    sun.castShadow = renderer.shadowMap.enabled = courtyard;
    renderer.shadowMap.needsUpdate = courtyard;
    const exterior =
      s.map === "sky" ? 0x566787 : s.map === "pirate" ? 0x1e5261 : 0x293828;
    scene.background = new T.Color(exterior);
    const geometry = new T.PlaneGeometry(
      width * 2 + (courtyard ? 620 : 0),
      depth * 2 + (courtyard ? 570 : 0),
      courtyard ? 118 : 54,
      courtyard ? 90 : 40,
    );
    geometry.rotateX(-Math.PI / 2);
    const vertices = geometry.attributes.position;
    const shades: number[] = [];
    const paint = new T.Color();
    const pavers = s.map === "frozen" || s.map === "lava";
    const grass = new T.Color(0x526a36);
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i),
        z = vertices.getZ(i);
      vertices.setY(i, crownHeight(s, x, z, 0));
      const row = Math.floor((z + depth) / 30);
      const tile = Math.floor((x + width + (row % 2) * 22) / 44);
      const tone = pavers
        ? 0.92 + 0.07 * Math.sin(tile * 37 + row * 78)
        : 0.95 + 0.07 * Math.sin(x / 115 + z / 42);
      paint.setHex(courtyard ? 0xa87653 : map.floor);
      if (courtyard) {
        const edge = Math.max(Math.abs(x) / width, Math.abs(z) / depth);
        const blend = T.MathUtils.smoothstep(
          edge + Math.sin(x / 19 + z / 15) * 0.026,
          0.91,
          1.055,
        );
        paint
          .lerp(grass, blend)
          .multiplyScalar(
            0.96 + 0.11 * Math.sin(x / 70 - z / 83) * Math.cos(z / 48),
          );
      }
      paint.multiplyScalar(tone + roll() * 0.08);
      shades.push(paint.r, paint.g, paint.b);
    }
    geometry.setAttribute("color", new T.Float32BufferAttribute(shades, 3));
    geometry.computeVertexNormals();
    ground = geometry;
    const floor = new T.Mesh(ground, floorMat);
    floor.receiveShadow = courtyard;
    staticWorld.add(floor);
    if (courtyard) buildCourtyard(s);
    else {
      mesh(
        staticWorld,
        "box",
        map.land,
        0,
        -40,
        0,
        width * 2 + 270,
        48,
        depth * 2 + 225,
      );
      if (s.map === "pirate") {
        for (let x = -width + 24; x < width; x += 38)
          mesh(staticWorld, "box", 0x795435, x, -1, 0, 2, 2, depth * 2);
      }
      for (const side of [-1, 1]) {
        for (let x = -width; x <= width; x += 32) {
          const h = crownHeight(s, x, side * depth, 0);
          mesh(
            staticWorld,
            "box",
            map.stone,
            x,
            h + (side < 0 ? 20 : 12),
            side * depth,
            31,
            side < 0 ? 43 : 27,
            24,
          );
          mesh(
            staticWorld,
            "box",
            0x9495a1,
            x,
            h + (side < 0 ? 44 : 27),
            side * depth,
            30,
            5,
            25,
          );
        }
        for (let z = -depth + 17; z < depth; z += 33) {
          const h = crownHeight(s, side * width, z, 0);
          mesh(
            staticWorld,
            "box",
            map.stone,
            side * width,
            h + 16,
            z,
            23,
            33,
            32,
          );
        }
        for (const z of [-depth, depth]) {
          const back = z < 0;
          mesh(
            staticWorld,
            "trunk",
            map.stone,
            side * width,
            back ? 58 : 35,
            z,
            43,
            back ? 110 : 61,
            43,
          );
          mesh(
            staticWorld,
            "disc",
            0x414554,
            side * width,
            back ? 114 : 67,
            z,
            42,
            10,
            42,
          );
          mesh(
            staticWorld,
            "cone",
            side < 0 ? 0x753c61 : 0x355c77,
            side * width,
            back ? 145 : 87,
            z,
            44,
            back ? 65 : 42,
            44,
          );
          if (!back) continue;
          mesh(
            staticWorld,
            "disc",
            palettes.gold,
            side * width,
            180,
            z,
            2,
            19,
            2,
          );
          mesh(
            staticWorld,
            "box",
            side < 0 ? 0xb84963 : 0x347d91,
            side * width + 16,
            182,
            z,
            32,
            16,
            3,
          );
        }
      }
      const garden =
        s.map === "courtyard" || s.map === "garden" || s.map === "toy";
      for (let i = 0; i < 68; i++) {
        const eastWest = i % 2 === 0,
          side = i % 4 < 2 ? -1 : 1;
        const x = eastWest
          ? side * (width + 43 + roll() * 98)
          : (roll() * 2 - 1) * (width + 110);
        const z = eastWest
          ? (roll() * 2 - 1) * (depth + 80)
          : side * (depth + 39 + roll() * 75);
        const size = 13 + roll() * 28;
        if (garden && i % 3 === 0) {
          mesh(
            staticWorld,
            "trunk",
            0x593d30,
            x,
            size * 0.8,
            z,
            size * 0.2,
            size * 2.3,
            size * 0.2,
          );
          for (let j = 0; j < 3; j++) {
            mesh(
              staticWorld,
              "rock",
              [0x4e713c, 0x648449, 0x3f6037][j],
              x + (j - 1) * size * 0.4,
              size * (2.1 + 0.3 * j),
              z,
              size,
              size * 0.78,
              size,
            );
          }
        } else if (s.map === "sky") {
          for (let puff = -1; puff <= 1; puff++) {
            mesh(
              staticWorld,
              "ball",
              0xdadfff,
              x + puff * size,
              -24 + roll() * 12,
              z,
              size * 1.1,
              size * 0.42,
              size * 0.7,
            );
          }
        } else if (s.map === "pirate") {
          mesh(
            staticWorld,
            "box",
            0x558a9c,
            x,
            -17,
            z,
            size * 1.7,
            2,
            2,
          ).rotation.y = -0.19;
        } else {
          mesh(
            staticWorld,
            "rock",
            garden ? (i % 5 ? 0x748448 : 0xeab95e) : map.stone,
            x,
            5,
            z,
            size,
            size * 0.65,
            size,
          ).rotation.y = roll() * 6;
        }
      }
    }
    for (let i = 0; i < (courtyard ? 86 : 55); i++) {
      const x = (roll() * 2 - 1) * width * 0.92,
        z = (roll() * 2 - 1) * depth * 0.92;
      if (Math.hypot(x, z) < 58 || s.map === "pirate") continue;
      const size = 2 + roll() * 5;
      const gravel = mesh(
        staticWorld,
        "rock",
        courtyard ? masonry[i % masonry.length] : map.stone,
        x,
        crownHeight(s, x, z, 0) + 1,
        z,
        size,
        size * 0.36,
        size * 0.7,
      );
      gravel.castShadow = courtyard && i % 4 === 0;
    }
    const sigil = mesh(
      staticWorld,
      "ring",
      courtyard ? 0xd6a650 : palettes.gold,
      0,
      2,
      0,
      43,
      43,
      12,
    );
    sigil.rotation.x = -Math.PI / 2;
    walls = crownWalls(s, 0).map((w) => {
      if (courtyard) {
        const wall = stoneWall(
          staticWorld,
          w.x,
          crownHeight(s, w.x, w.y, 0),
          w.y,
          Math.max(w.w, w.d),
          Math.min(w.w, w.d),
          43,
          w.w > w.d ? 0 : Math.PI / 2,
        );
        batchModels(wall);
        return wall;
      }
      const group = new T.Group();
      const alongX = w.w > w.d,
        count = Math.round(Math.max(w.w, w.d) / 29);
      const long = Math.max(w.w, w.d) / count;
      const h = s.map === "garden" ? 29 : 39;
      shadow(group, 0, 1, 0, w.w + 32, w.d + 30);
      for (let i = 0; i < count; i++) {
        const middle = (i - (count - 1) / 2) * long;
        for (let row = 0; row < 2; row++)
          mesh(
            group,
            s.map === "garden" ? "rock" : "box",
            row ? map.stone : 0x636171,
            alongX ? middle : 0,
            9 + row * 18,
            alongX ? 0 : middle,
            alongX ? long - 1 : w.w,
            h * 0.47,
            alongX ? w.d : long - 1,
          );
        if (s.map !== "garden")
          mesh(
            group,
            "box",
            0x9799a3,
            alongX ? middle : 0,
            38,
            alongX ? 0 : middle,
            alongX ? long - 1 : w.w + 2,
            6,
            alongX ? w.d + 2 : long - 1,
          );
      }
      batchModels(group);
      staticWorld.add(group);
      return group;
    });
    batchModels(staticWorld);
    zones = crownZones(s, 0).map((z) =>
      mesh(
        staticWorld,
        "disc",
        s.map === "desert" ? 0xb58148 : s.map === "toy" ? 0xad6296 : 0xf04f32,
        z.x,
        0,
        z.y,
        z.radius,
        2,
        z.radius,
      ),
    );
  }

  const groundCrown = new T.Group();
  actors.add(groundCrown);
  jewelCrown(groundCrown);
  const pickups = Array.from({ length: 2 }, () => {
    const g = new T.Group();
    mesh(g, "box", 0x538b99, 0, 0, 0, 24, 24, 24);
    mesh(g, "box", palettes.gold, 0, 0, 0, 12, 26, 26);
    actors.add(g);
    return g;
  });
  const labelMaterials: T.SpriteMaterial[] = [];
  function label(name: string, color: string) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 56;
    const ctx = canvas.getContext("2d")!;
    ctx.font = "bold 25px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const width = Math.min(252, ctx.measureText(name).width + 28);
    ctx.fillStyle = "#1a1326dc";
    ctx.beginPath();
    ctx.roundRect(128 - width / 2, 3, width, 47, 13);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillText(name, 128, 27, 226);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const material = new T.SpriteMaterial({
      map,
      depthTest: false,
      depthWrite: false,
    });
    labelMaterials.push(material);
    const sprite = new T.Sprite(material);
    sprite.scale.set(129, 28, 1);
    sprite.renderOrder = 8;
    return sprite;
  }
  function character(name: string, id: number, avatar: number) {
    const g = new T.Group(),
      turn = new T.Group(),
      crown = new T.Group();
    const ring = mesh(
      g,
      "ring",
      colors[id % colors.length],
      0,
      1,
      0,
      24,
      24,
      8,
      true,
    );
    ring.rotation.x = -Math.PI / 2;
    const royal = mesh(g, "ring", palettes.gold, 0, 2, 0, 32, 32, 9, true);
    royal.rotation.x = -Math.PI / 2;
    const blob = shadow(g, 5, 0.8, 5, 74, 63);
    const color = colors[id % colors.length],
      fur = skin[avatar % skin.length];
    mesh(turn, "ball", color, 0, 24, 0, 17, 18, 13);
    const cape = mesh(turn, "box", color, 0, 23, -12, 25, 29, 4);
    cape.rotation.x = -0.25;
    const royalCape = mesh(turn, "box", 0xb84464, 0, 23, -14, 27, 31, 5);
    royalCape.visible = false;
    const charge = new T.Group();
    const meter = mesh(charge, "box", palettes.gold, 0, 0, 0, 36, 4, 4, true);
    mesh(charge, "box", palettes.shade, 0, 0, -3, 38, 6, 3, true);
    charge.visible = false;
    const trail = new T.Group();
    const dust = [0, 1, 2].map((i) =>
      mesh(trail, "ball", 0xe7dbc4, 0, 0, -26 - i * 12, 8 - i, 4, 8 - i),
    );
    trail.visible = false;
    mesh(turn, "box", palettes.gold, 0, 31, 10, 24, 4, 8);
    mesh(turn, "ball", fur, 0, 49, 4, 19, 17, 15);
    for (const side of [-1, 1]) {
      const tall = avatar % 10 === 8 || avatar % 10 === 5;
      mesh(
        turn,
        tall ? "cone" : "ball",
        fur,
        side * 14,
        tall ? 65 : 61,
        1,
        7,
        tall ? 20 : 8,
        7,
      ).rotation.z = -side * 0.28;
      mesh(turn, "ball", palettes.shade, side * 8, 52, 16, 2.7, 3.8, 2, true);
    }
    mesh(turn, "ball", palettes.cream, 0, 45, 15, 10, 7, 6);
    mesh(turn, "ball", palettes.shade, 0, 49, 20, 4, 3, 2);
    const feet = [-1, 1].map((side) =>
      mesh(turn, "ball", palettes.shade, side * 8, 6, 3, 7, 7, 9),
    );
    const arms = [-1, 1].map((side) =>
      mesh(turn, "ball", fur, side * 17, 27, 1, 7, 10, 7),
    );
    jewelCrown(crown);
    const tag = label(name, color);
    tag.position.y = 96;
    g.add(turn, crown, tag, charge, trail);
    actors.add(g);
    return {
      g,
      turn,
      crown,
      royal,
      blob,
      cape,
      royalCape,
      feet,
      arms,
      tag,
      charge,
      meter,
      trail,
      dust,
    };
  }
  const figures = new Map<number, ReturnType<typeof character>>();
  const particles = Array.from({ length: 8 }, () =>
    mesh(actors, "rock", 0xffe292, 0, 0, 0, 4, 4, 4, true),
  );
  const traps = Array.from({ length: 12 }, () => {
    const g = new T.Group();
    mesh(g, "disc", 0x78e0fc, 0, 1, 0, 65, 2, 65, true).visible = false;
    mesh(g, "rock", 0xf9cf52, 0, 5, 0, 13, 4, 8, true);
    actors.add(g);
    return g;
  });
  const frameClock = new T.Clock();
  const winners = ceremony?.filter((player) => player.place === 1) ?? [];
  const podium = ceremony?.map((player, i) => {
    const f = character(player.name, player.id, player.avatar ?? player.id);
    const winner = player.place === 1;
    const offset = i - winners.length;
    const x = winner
      ? (i - (winners.length - 1) / 2) * 90
      : (offset % 2 ? -1 : 1) * (125 + Math.floor((offset % 8) / 2) * 83);
    const z = winner ? -100 : 13 + Math.floor(offset / 8) * 105;
    const h = winner ? 55 : player.place <= 3 ? 29 : 17;
    mesh(staticWorld, "trunk", 0x704e73, x, h / 2, z, 40, h, 40);
    mesh(
      staticWorld,
      "disc",
      winner ? palettes.gold : 0xb7a3bf,
      x,
      h,
      z,
      39,
      4,
      39,
    );
    if (winner) {
      mesh(staticWorld, "box", 0xa44b67, x, h + 31, z - 23, 54, 63, 8);
      mesh(staticWorld, "box", palettes.gold, x, h + 64, z - 23, 58, 7, 10);
      for (const side of [-1, 1])
        mesh(staticWorld, "box", 0x9c652c, x + side * 26, h + 15, z, 8, 22, 39);
      mesh(staticWorld, "box", 0xa44b67, x, h + 8, z, 51, 9, 45);
      f.feet.forEach((foot) => {
        foot.position.y = 12;
        foot.position.z = 17;
      });
    }
    f.g.position.set(x, h + (winner ? 13 : 4), z);
    f.crown.visible = f.royal.visible = winner;
    f.royalCape.visible = winner;
    f.cape.visible = !winner;
    f.crown.position.y = 73;
    f.tag.position.y = winner ? 112 : 86;
    return f;
  });
  let lastEvent = 0,
    frame = 0,
    uploadedAt = 0,
    round: number | undefined;
  function render() {
    if (ceremony) {
      const time = frameClock.getElapsedTime();
      podium?.forEach((f, i) => {
        f.turn.rotation.z = Math.sin(time * 2.6 + i) * 0.09;
        f.arms[i % 2].position.y = 30 + Math.sin(time * 3 + i) * 9;
      });
      renderer.render(scene, camera);
      return;
    }
    const s = field;
    if (!s) return;
    const t = Math.max(0, world?.t ?? 0),
      state = world?.capture;
    const now = frameClock.getElapsedTime();
    const yAt = (x: number, z: number) => crownHeight(s, x, z, t);
    if (s.map === "pirate" && ground) {
      ground.attributes.position.needsUpdate = true;
      const a = ground.attributes.position;
      for (let i = 0; i < a.count; i++) a.setY(i, yAt(a.getX(i), a.getZ(i)));
      ground.computeVertexNormals();
    }
    crownWalls(s, t).forEach((w, i) =>
      walls[i].position.set(w.x, yAt(w.x, w.y), w.y),
    );
    crownZones(s, t).forEach((z, i) => {
      zones[i].position.y = yAt(z.x, z.y) + (z.active ? 4 : 0.5);
      zones[i].scale.y = z.active ? 4 : 0.7;
    });
    const c = state?.crown;
    groundCrown.visible = (world?.holder ?? -1) < 0;
    groundCrown.position.set(
      c?.x ?? 0,
      yAt(c?.x ?? 0, c?.y ?? 0) +
        10 +
        Math.sin(now * 4) * 3 +
        (c?.flight ? 40 * Math.sin((Math.PI * c.flight) / 0.28) : 0),
      c?.y ?? 0,
    );
    groundCrown.rotation.y = now * 1.4;
    pickups.forEach((g, i) => {
      const item = state?.supply[i];
      g.visible = !!item;
      if (item)
        g.position.set(
          item.x,
          yAt(item.x, item.y) + 17 + Math.sin(now * 4) * 4,
          item.y,
        );
      g.rotation.set(now * 0.6, now * 2, 0.25);
    });
    traps.forEach((g, i) => {
      const item = state?.traps[i];
      g.visible = !!item;
      if (item) {
        g.position.set(item.x, yAt(item.x, item.y) + 2, item.y);
        g.children[0].visible = item.ice;
        g.children[1].visible = !item.ice;
      }
    });
    const lag = Math.min(0.03, Math.max(0, now - uploadedAt));
    for (const p of world?.players ?? []) {
      const f = figures.get(p.id)!;
      const stats = state?.fighters[p.id];
      const x = T.MathUtils.clamp(
        p.x + p.vx * lag,
        -s.width + 21,
        s.width - 21,
      );
      const z = T.MathUtils.clamp(
        p.y + p.vy * lag,
        -s.depth + 21,
        s.depth - 21,
      );
      f.g.visible = p.online;
      f.g.position.set(x, yAt(x, z), z);
      f.turn.rotation.y = Math.atan2(p.fx, p.fy);
      const run = Math.min(1, Math.hypot(p.vx, p.vy) / 200);
      const stride = Math.sin(t * (p.dash ? 31 : 22) + p.id) * run;
      const jump =
        stats && stats.jump > t
          ? 31 * Math.sin(Math.PI * Math.min(1, (stats.jump - t) / 0.42))
          : 0;
      f.turn.position.y = Math.abs(stride) * 3 + jump;
      f.feet.forEach((foot, i) => {
        foot.position.z = 3 + (i ? -1 : 1) * stride * 8;
      });
      f.cape.rotation.x = -0.25 - run * 0.43 + stride * 0.12;
      f.royalCape.rotation.x = f.cape.rotation.x;
      f.trail.rotation.y = f.turn.rotation.y;
      f.trail.visible = p.dash > 0 && prefs.flash;
      f.dust.forEach((dust, i) => {
        dust.position.x = Math.sin(t * 27 + i) * 6;
        dust.position.y = 4 + 5 * i;
      });
      f.charge.visible = stats?.charge !== undefined;
      if (stats?.charge !== undefined) {
        const fill = T.MathUtils.clamp((t - stats.charge) / 0.7, 0.04, 1);
        f.meter.scale.x = 36 * fill;
        f.meter.position.x = -18 + 18 * fill;
      }
      const strike = Math.max(0, 1 - (t - p.hit) / 0.22);
      f.arms[1].position.z =
        stats?.charge !== undefined
          ? -8
          : Math.sin((strike * Math.PI) / 2) * 25;
      f.turn.rotation.x =
        stats?.charge !== undefined ? -0.15 : p.dash ? 0.24 : 0;
      const carrying = world?.holder === p.id;
      f.royal.visible = f.crown.visible = carrying;
      f.royalCape.visible = carrying;
      f.cape.visible = !carrying;
      f.royal.scale.setScalar(
        carrying
          ? 32 + (prefs.flash ? 6 * Math.sin(t * (t >= 100 ? 10 : 5)) : 0)
          : 32,
      );
      f.crown.position.set(0, 73 + jump + Math.abs(stride) * 3, 0);
      f.crown.rotation.z = stride * 0.13;
      f.tag.position.y = carrying ? 111 : 86;
      f.charge.position.y = f.tag.position.y - 13;
    }
    const hit = state?.event;
    const age = hit ? t - hit.at : 10;
    const burst = !!hit && age < 0.43 && prefs.flash;
    particles.forEach((m, i) => {
      m.visible = burst;
      if (burst && hit) {
        const a = (i * Math.PI) / 4;
        m.position.set(
          hit.x + Math.cos(a) * age * 150,
          yAt(hit.x, hit.y) + 20 + Math.sin(age * 7) * 30,
          hit.y + Math.sin(a) * age * 150,
        );
        m.rotation.set(i + age * 8, age * 10, 0);
      }
    });
    camera.position.x =
      hit?.kind === "heavy" && age < 0.2 && prefs.shake
        ? Math.sin(age * 86) * (1 - age / 0.2) * 7
        : 0;
    renderer.render(scene, camera);
  }
  function animate() {
    render();
    frame = requestAnimationFrame(animate);
  }
  const resize = () => {
    const width = Math.max(
      1,
      Math.min(parent.clientWidth, parent.clientHeight * aspect),
    );
    renderer.setSize(width, width / aspect);
    if (preview) render();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(parent);
  if (ceremony) {
    scene.background = new T.Color(0x271c34);
    groundCrown.visible = false;
    for (const g of [...pickups, ...particles, ...traps]) g.visible = false;
    mesh(staticWorld, "box", 0x3c2a4a, 0, -13, 0, 1200, 25, 490);
    mesh(staticWorld, "box", 0x663c50, 0, 1, -30, 1110, 3, 165);
    camera.zoom = ceremony.length <= 4 ? 1.7 : 1.2;
    camera.updateProjectionMatrix();
    resize();
    animate();
  } else if (preview) {
    buildArena(preview);
    resize();
  } else {
    resize();
    animate();
  }
  return {
    snapshot(w: World) {
      if (!w.capture) return;
      if (
        !field ||
        field.map !== w.capture.map ||
        field.width !== w.capture.width
      )
        buildArena(w.capture);
      if (round !== w.roundKey) {
        round = w.roundKey;
        lastEvent = 0;
      }
      world = w;
      uploadedAt = frameClock.getElapsedTime();
      for (const p of w.players)
        if (!figures.has(p.id))
          figures.set(p.id, character(p.name, p.id, p.avatar ?? p.id));
      const impact = w.capture.event;
      if (impact && impact.id !== lastEvent) {
        lastEvent = impact.id;
        if (impact.kind === "take") {
          effect(520);
          effect(780);
        } else
          effect(
            impact.kind === "streak"
              ? 970
              : impact.kind === "heavy"
                ? 165
                : 270,
          );
      }
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      for (const g of Object.values(shapes)) g.dispose();
      for (const m of materials.values()) m.dispose();
      for (const m of labelMaterials) {
        m.map?.dispose();
        m.dispose();
      }
      ground?.dispose();
      instances.forEach((batch) => batch.dispose());
      floorMat.dispose();
      floorDetail.dispose();
      shadowShape.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
