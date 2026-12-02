import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { animals, colors, type World } from "../../packages/shared/model";
import {
  depth,
  goods,
  ground,
  width,
  type Cargo,
  type ForkliftState,
} from "./index";

export function createForklift3D(parent: HTMLElement) {
  let renderer: T.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true });
  } catch {
    const notice = document.createElement("div");
    notice.className = "fork-webgl";
    notice.textContent = "Trình duyệt cần hỗ trợ WebGL để hiển thị nhà kho 3D.";
    parent.append(notice);
    return { snapshot: (_world: World) => {}, destroy: () => notice.remove() };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  parent.append(renderer.domElement);
  renderer.domElement.style.display = "block";
  const scene = new T.Scene();
  scene.background = new T.Color(0x202737);
  const camera = new T.OrthographicCamera();
  camera.position.set(0, 30, 38);
  camera.lookAt(0, 0.2, 0);
  const sky = new T.HemisphereLight(0xcde8ff, 0x76717e, 1.75);
  const light = new T.DirectionalLight(0xffd8a1, 3.15);
  light.position.set(-11, 24, -9);
  light.castShadow = true;
  Object.assign(light.shadow.camera, {
    left: -21,
    right: 21,
    top: 17,
    bottom: -17,
    near: 0.5,
    far: 60,
  });
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.normalBias = 0.025;
  const fill = new T.DirectionalLight(0x86cdfc, 1.15);
  fill.position.set(14, 7, 11);
  scene.add(sky, light, fill);
  const materials = new Map<T.ColorRepresentation, T.MeshStandardMaterial>();
  function material(color: T.ColorRepresentation) {
    let m = materials.get(color);
    if (!m) {
      m = new T.MeshStandardMaterial({ color, roughness: 0.78 });
      materials.set(color, m);
    }
    return m;
  }
  const geometries = new Map<string, T.BufferGeometry>();
  function mesh(
    parent: T.Object3D,
    geometry: T.BufferGeometry,
    color: T.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    shadows = true,
  ) {
    const m = new T.Mesh(geometry, material(color));
    m.position.set(x, y, z);
    m.castShadow = shadows;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function box(
    parent: T.Object3D,
    w: number,
    h: number,
    d: number,
    color: T.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    r = 0,
    shadows = true,
  ) {
    const key = [w, h, d, r].join("/");
    let geometry = geometries.get(key);
    if (!geometry) {
      geometry = r
        ? new RoundedBoxGeometry(w, h, d, 2, r)
        : new T.BoxGeometry(w, h, d);
      geometries.set(key, geometry);
    }
    return mesh(parent, geometry, color, x, y, z, shadows);
  }
  const sphere = new T.SphereGeometry(1, 12, 8);
  const cylinder = new T.CylinderGeometry(1, 1, 1, 14);
  const ink = 0x243640,
    cream = 0xffedbd,
    gold = 0xffb944;
  function orb(
    parent: T.Object3D,
    r: number,
    color: T.ColorRepresentation,
    x: number,
    y: number,
    z: number,
  ) {
    const m = mesh(parent, sphere, color, x, y, z);
    m.scale.setScalar(r);
    return m;
  }
  const signs = new Set<T.Texture>();
  const decals = new Set<T.Material>();
  function canvasTexture(
    size: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    paint(canvas.getContext("2d")!);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    signs.add(texture);
    return texture;
  }
  function boardTexture(value: string, subtitle?: string) {
    return canvasTexture(512, (ctx) => {
      ctx.fillStyle = "#172734";
      ctx.fillRect(0, 120, 512, 270);
      ctx.strokeStyle = "#d4a463";
      ctx.lineWidth = 8;
      ctx.strokeRect(12, 133, 488, 242);
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffe3ad";
      ctx.font = "900 76px system-ui";
      ctx.fillText(value, 256, subtitle ? 249 : 282, 449);
      if (subtitle) {
        ctx.font = "700 37px system-ui";
        ctx.fillStyle = "#a9cacf";
        ctx.fillText(subtitle, 256, 314, 410);
      }
    });
  }
  function decal(
    texture: T.Texture,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
  ) {
    const key = "decal/" + w + "/" + h;
    let shape = geometries.get(key);
    if (!shape) {
      shape = new T.PlaneGeometry(w, h);
      geometries.set(key, shape);
    }
    const mat = new T.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    });
    decals.add(mat);
    const sign = new T.Mesh(shape, mat);
    sign.position.set(x, y, z);
    scene.add(sign);
    return sign;
  }
  function label(
    value: string,
    color: string,
    size: number,
    x: number,
    y: number,
    z: number,
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = 96;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#172c37";
    ctx.beginPath();
    ctx.roundRect(4, 7, 376, 82, 19);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 43px system-ui";
    ctx.fillText(value, 192, 48, 346);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    signs.add(texture);
    const sprite = new T.Sprite(
      new T.SpriteMaterial({ map: texture, depthTest: false }),
    );
    sprite.scale.set(size, size / 4, 1);
    sprite.position.set(x, y, z);
    sprite.renderOrder = 3;
    return sprite;
  }

  box(scene, 33, 0.55, 22, 0x365368, 0, -0.34, 0, 0.13, false);
  const concrete = canvasTexture(256, (ctx) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2200; i++) {
      const x = (i * 123.971) % 256,
        y = (i * 93.637) % 256;
      ctx.fillStyle =
        i % 7 === 0 ? "#b8b7b0" : i % 3 === 0 ? "#d8d5ce" : "#f0eee7";
      ctx.fillRect(x, y, 1 + (i % 3), 1 + (i % 2));
    }
    ctx.strokeStyle = "#d4d6d1";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 254, 254);
    for (const x of [9, 245])
      for (const y of [9, 245]) {
        ctx.fillStyle = "#c1c4bd";
        ctx.fillRect(x, y, 3, 3);
      }
  });
  const tile = [0x4e7570, 0x527c74, 0x56786d, 0x506e69];
  const tileGeometry = new T.BoxGeometry(1.987, 0.09, 1.987);
  geometries.set("floor-tile", tileGeometry);
  const floorMat = material(0xffffff);
  floorMat.map = concrete;
  const floor = new T.InstancedMesh(tileGeometry, floorMat, 150);
  const tileMatrix = new T.Matrix4(),
    tileColor = new T.Color();
  let tileIndex = 0;
  for (let z = -9; z <= 9; z += 2) {
    for (let x = -14; x <= 14; x += 2) {
      floor.setMatrixAt(tileIndex, tileMatrix.makeTranslation(x, -0.047, z));
      floor.setColorAt(
        tileIndex++,
        tileColor.setHex(
          tile[(Math.abs(x * 37 + z * 53 + x * z * 19) >> 1) % 4],
        ),
      );
    }
  }
  floor.receiveShadow = true;
  scene.add(floor);
  for (const x of [-14.65, 14.65]) {
    box(scene, 0.12, 0.018, 19, cream, x, 0.008, 0, 0, false);
    for (let z = -9; z <= 9; z += 3) {
      box(
        scene,
        0.25,
        0.66,
        0.25,
        gold,
        x + Math.sign(x) * 0.58,
        0.34,
        z,
        0.035,
      );
      box(scene, 0.26, 0.13, 0.26, ink, x + Math.sign(x) * 0.58, 0.45, z, 0.02);
    }
    box(scene, 0.12, 0.11, 18, ink, x + Math.sign(x) * 0.58, 0.55, 0, 0, false);
  }
  for (const z of [-9.65, 9.65]) {
    box(scene, 29.4, 0.04, 0.1, cream, 0, 0.015, z, 0, false);
    for (let x = -14; x <= 14; x += 1.4)
      box(
        scene,
        0.76,
        0.025,
        0.16,
        gold,
        x,
        0.016,
        z + Math.sign(z) * 0.23,
        0,
        false,
      );
  }
  box(scene, 5.6, 0.65, 6, 0x687f8f, 0, 0.325, 0);
  for (const end of [-1, 1]) {
    const ramp = new T.BufferGeometry();
    ramp.setAttribute(
      "position",
      new T.Float32BufferAttribute(
        [
          -2.8,
          0.65,
          end * 3,
          2.8,
          0.65,
          end * 3,
          -2.8,
          0,
          end * 4,
          2.8,
          0,
          end * 4,
        ],
        3,
      ),
    );
    ramp.setIndex(end > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]);
    ramp.computeVertexNormals();
    geometries.set("ramp" + end, ramp);
    mesh(scene, ramp, 0x8397a1, 0, 0, 0, false);
    for (let x = -2.5; x < 2.6; x += 0.42)
      box(scene, 0.23, 0.018, 0.13, gold, x, 0.69, 2.88 * end, 0, false);
  }
  for (const x of [-6.85, 6.85])
    for (let z = -5.3; z <= 5.3; z += 1.35)
      box(scene, 0.065, 0.016, 0.7, cream, x, 0.009, z, 0, false);
  function buildRacks(racks: ForkliftState["racks"]) {
    for (const a of racks) {
      const group = new T.Group();
      group.position.set(a.x, 0, a.y);
      scene.add(group);
      for (const x of [-1.2, 1.2])
        for (const z of [-0.57, 0.57])
          box(group, 0.14, 1.7, 0.14, 0xbd8140, x, 0.85, z, 0.025);
      for (const y of [0.17, 0.95]) {
        box(group, 2.64, 0.14, 1.39, 0xc78d4f, 0, y, 0, 0.025);
        for (const x of [-0.78, 0, 0.78]) {
          const h = x === 0 ? 0.46 : 0.57;
          box(
            group,
            0.65,
            h,
            0.92,
            a.x > 0 ? 0xa5baca : 0xc39463,
            x,
            y + 0.07 + h / 2,
            0,
            0.035,
          );
          box(group, 0.12, 0.02, 0.92, cream, x, y + h + 0.08, 0, 0.004);
        }
      }
    }
  }
  let racksBuilt = false;

  // Yard markings surround the central cargo racks without adding obstacles.
  const safety = 0xeeae43;
  for (const x of [-5.25, 5.25]) {
    box(scene, 0.075, 0.022, 8.7, safety, x, 0.015, 0, 0.008, false);
    for (const z of [-4.2, -2.1, 0, 2.1, 4.2]) {
      const stripe = box(
        scene,
        0.42,
        0.024,
        0.12,
        cream,
        x,
        0.023,
        z,
        0,
        false,
      );
      stripe.rotation.y = Math.PI / 4;
    }
  }
  for (const z of [-4.35, 4.35]) {
    for (let x = -4.9; x < 5; x += 0.66)
      box(scene, 0.34, 0.022, 0.095, safety, x, 0.013, z, 0, false);
  }
  for (const x of [-7.6, 7.6])
    for (const z of [-2.25, 2.25]) {
      const arrow = box(scene, 0.12, 0.024, 0.53, cream, x, 0.022, z, 0, false);
      arrow.rotation.y = Math.PI / 2;
      for (const side of [-1, 1]) {
        const wing = box(
          scene,
          0.09,
          0.024,
          0.28,
          cream,
          x - Math.sign(x) * 0.23,
          0.022,
          z + side * 0.08,
          0,
          false,
        );
        wing.rotation.y = (side * Math.sign(x) * Math.PI) / 3;
      }
    }

  // Low loading docks frame the floor while keeping the driving lanes visible.
  for (const x of [-15.78, 15.78]) {
    const sign = Math.sign(x);
    for (const z of [-6.2, 0, 6.2]) {
      box(scene, 0.72, 0.75, 3.46, 0x39515e, x, 0.34, z, 0.075);
      box(scene, 0.65, 0.08, 3.3, 0x7396a3, x, 0.75, z, 0.03);
      for (let d = -1.36; d < 1.5; d += 0.34)
        box(
          scene,
          0.038,
          0.59,
          0.052,
          0x668697,
          x + sign * 0.375,
          0.37,
          z + d,
          0.012,
        );
      for (const d of [-1.5, 1.5])
        box(scene, 0.78, 0.1, 0.13, safety, x, 0.79, z + d, 0.012);
    }
  }
  for (const [x, z] of [
    [-13.55, -5.9],
    [13.55, -5.9],
    [-13.55, 5.9],
    [13.55, 5.9],
  ]) {
    box(scene, 1.72, 0.024, 1.08, 0x37535a, x, 0.019, z, 0.07, false);
    for (let d = -0.65; d < 0.74; d += 0.29) {
      const stripe = box(
        scene,
        0.16,
        0.023,
        0.74,
        safety,
        x + d,
        0.032,
        z,
        0.012,
        false,
      );
      stripe.rotation.y = Math.PI / 5;
    }
  }

  const navy = 0x263c50,
    paintedSteel = 0x4f7184,
    rust = 0xb55d48;
  box(scene, 32.8, 0.19, 23.35, 0x243446, 0, -0.66, -0.35, 0.09, false);
  box(scene, 32.5, 2.48, 0.45, navy, 0, 1.05, -10.64, 0.09, false);
  box(scene, 32.6, 0.34, 0.83, paintedSteel, 0, 2.42, -10.62, 0.075, false);
  box(scene, 32.6, 0.15, 0.69, 0xdab37c, 0, 2.57, -10.57, 0.05, false);
  box(scene, 32, 0.26, 0.48, navy, 0, 3.83, -11.0, 0.065, false);
  for (const x of [-13, -8, 8, 13]) {
    box(scene, 0.19, 1.1, 0.19, paintedSteel, x, 3.19, -10.99, 0.02, false);
    box(scene, 2.7, 0.17, 0.41, navy, x, 3.68, -10.55, 0.06, false);
    box(scene, 2.4, 0.06, 0.06, 0xffdfa1, x, 3.68, -10.32, 0.025, false);
  }
  for (const x of [-13.5, -8.2, 8.2, 13.5]) {
    box(scene, 4.6, 2.12, 0.2, 0x294553, x, 1.19, -10.34, 0.06, false);
    for (let y = 0.35; y < 2.14; y += 0.16)
      box(scene, 4.42, 0.069, 0.066, paintedSteel, x, y, -10.19, 0.012, false);
    box(scene, 4.82, 0.19, 0.4, 0x8aa5a4, x, 2.27, -10.19, 0.045, false);
    for (const side of [-1, 1]) {
      box(
        scene,
        0.22,
        2.18,
        0.33,
        0xa0a18a,
        x + side * 2.32,
        1.25,
        -10.19,
        0.03,
        false,
      );
      box(
        scene,
        0.37,
        0.19,
        0.18,
        0xd59542,
        x + side * 2.13,
        2.38,
        -9.99,
        0.06,
        false,
      );
    }
  }
  for (const x of [-4.67, 4.67]) {
    box(scene, 0.42, 2.86, 0.58, rust, x, 1.27, -10.36, 0.045, false);
    box(scene, 0.57, 0.2, 0.83, navy, x, 0.16, -10.3, 0.04, false);
  }
  const header = decal(
    boardTexture("BUSY WAREHOUSE", "FORKLIFT FRENZY"),
    8.7,
    3.6,
    0,
    1.54,
    -10.36,
  );
  header.renderOrder = 1;

  // Cargo waiting outside the play area gives the warehouse depth.
  for (const side of [-1, 1])
    for (const z of [-4.85, 4.85]) {
      const x = side * 15.83;
      const tone = side * z > 0 ? 0x297e95 : 0xb56145;
      box(scene, 1.35, 1.19, 2.7, tone, x, 0.59, z, 0.065);
      for (let rib = -1.09; rib < 1.13; rib += 0.22) {
        box(
          scene,
          1.31,
          0.045,
          0.048,
          0x7e9c9f,
          x,
          1.19,
          z + rib,
          0.011,
          false,
        );
        box(
          scene,
          0.061,
          1.0,
          0.049,
          paintedSteel,
          x - side * 0.658,
          0.57,
          z + rib,
          0.009,
          false,
        );
      }
      for (const end of [-1, 1]) {
        box(scene, 1.4, 0.13, 0.19, navy, x, 1.16, z + end * 1.3, 0.028);
        box(scene, 1.4, 0.16, 0.19, navy, x, 0.13, z + end * 1.3, 0.028);
      }
    }
  const stencil = canvasTexture(256, (ctx) => {
    ctx.strokeStyle = "#e5bc76";
    ctx.fillStyle = "#e5bc76";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(6, 86, 244, 81, 10);
    ctx.stroke();
    ctx.font = "900 26px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("CARGO SUPPLY", 128, 135);
  });
  for (const z of [-4.95, 4.95]) {
    const paint = decal(stencil, 3.1, 2.3, 0, 0.028, z);
    paint.rotation.x = -Math.PI / 2;
  }

  function makeTruck(id: number, name: string, avatar?: number) {
    const root = new T.Group(),
      chassis = new T.Group(),
      lift = new T.Group();
    root.add(chassis);
    chassis.add(lift);
    scene.add(root);
    const color = colors[id % colors.length];
    box(chassis, 1.06, 0.42, 1.4, color, 0, 0.41, -0.14, 0.14);
    box(chassis, 0.96, 0.38, 0.44, color, 0, 0.67, -0.67, 0.12);
    box(chassis, 0.68, 0.1, 0.46, ink, 0, 0.63, -0.23, 0.035);
    for (const x of [-0.43, 0.43]) {
      box(chassis, 0.095, 1.06, 0.095, ink, x, 1.16, -0.62, 0.035);
      box(chassis, 0.095, 1.95, 0.095, 0x314653, x, 1.08, 0.55, 0.025);
      box(lift, 0.13, 0.075, 1.18, 0x9eafac, x * 0.65, 0.115, 1.1, 0.023);
      box(chassis, 0.17, 0.12, 0.06, cream, x, 0.53, 0.58, 0.02);
    }
    for (const x of [-0.45, 0.45]) {
      box(chassis, 0.12, 0.12, 0.72, color, x, 1.72, -0.3, 0.045);
      box(chassis, 0.065, 0.19, 0.49, 0x314653, x * 1.22, 0.49, -0.56, 0.038);
      box(chassis, 0.023, 0.09, 0.24, cream, x * 1.34, 0.55, -0.29, 0.014);
      box(chassis, 0.15, 0.11, 0.045, 0xd86a45, x, 0.55, -0.9, 0.024);
    }
    box(chassis, 1.03, 0.12, 0.25, color, 0, 1.72, -0.66, 0.067);
    box(chassis, 0.94, 0.12, 0.21, cream, 0, 0.55, 0.6, 0.052);
    box(chassis, 0.25, 0.11, 0.21, gold, 0, 1.82, -0.58, 0.04);
    box(lift, 0.99, 0.57, 0.08, color, 0, 0.36, 0.55, 0.06);
    box(lift, 0.74, 0.26, 0.1, ink, 0, 0.41, 0.6, 0.03);
    const head = new T.Group();
    chassis.add(head);
    head.position.set(0, 1.17, -0.23);
    const animal = avatar ?? id;
    const fur = [
      0xb38360, 0xe3a45b, 0xf1ede6, 0xbc899d, 0x9db986, 0x99aabb, 0xbd965f,
      0xe89baa, 0xb2a7da, 0xa2aab8,
    ][animal % 10];
    orb(head, 0.27, fur, 0, 0, 0);
    for (const x of [-0.18, 0.18]) {
      const ear = orb(head, 0.11, fur, x, 0.18, -0.02);
      if (animal % 10 === 8) ear.scale.y = 0.23;
      orb(head, 0.076, 0xfff5df, x * 0.63, 0.02, 0.216);
      orb(head, 0.033, ink, x * 0.63, 0.019, 0.278);
    }
    orb(head, 0.116, 0xf7c896, 0, -0.083, 0.212).scale.y = 0.083;
    orb(head, 0.06, ink, 0, -0.054, 0.304);
    orb(head, 0.224, gold, 0, 0.19, -0.045).scale.y = 0.13;
    box(head, 0.47, 0.045, 0.34, 0xe6a33c, 0, 0.185, -0.011, 0.022);
    box(head, 0.06, 0.075, 0.28, 0xffdf7b, 0, 0.276, -0.04, 0.02);
    const wheels = [-1, 1].flatMap((side) =>
      [-0.62, 0.42].map((z) => {
        const swivel = new T.Group(),
          wheel = new T.Group();
        swivel.position.set(side * 0.54, 0.24, z);
        chassis.add(swivel);
        swivel.add(wheel);
        const tyre = mesh(wheel, cylinder, 0x24313b, 0, 0, 0);
        tyre.rotation.z = Math.PI / 2;
        tyre.scale.set(0.235, 0.21, 0.235);
        const rim = mesh(wheel, cylinder, 0x8199a3, side * 0.112, 0, 0);
        rim.rotation.z = Math.PI / 2;
        rim.scale.set(0.132, 0.055, 0.132);
        box(wheel, 0.015, 0.045, 0.16, color, side * 0.15, 0, 0, 0.006);
        return { swivel, wheel, rear: z < 0 };
      }),
    );
    const tag = label(
      (avatar === undefined
        ? ""
        : String.fromCodePoint(parseInt(animals[avatar % animals.length], 16)) +
          " ") + name,
      color,
      2.45,
      0,
      2.31,
      0,
    );
    root.add(tag);
    return { root, chassis, lift, wheels, tag };
  }
  function makeCargo(c: Cargo) {
    const group = new T.Group(),
      g = goods[c.kind],
      w = g.width;
    scene.add(group);
    for (const x of [-0.38, 0.38])
      box(group, w * 0.19, 0.13, w * 1.18, 0x996743, x * w, 0.065, 0, 0.018);
    box(group, w * 1.17, 0.085, w * 1.18, 0xcd9a63, 0, 0.16, 0, 0.015);
    if (c.kind === 2) {
      const h = g.height - 0.21;
      const barrel = mesh(group, cylinder, g.color, 0, 0.21 + h / 2, 0);
      barrel.scale.set(w * 0.46, h, w * 0.46);
      for (const y of [0.4, 0.89, 1.13])
        mesh(group, cylinder, 0x9cb9c4, 0, y, 0).scale.set(
          w * 0.48,
          0.055,
          w * 0.48,
        );
    } else {
      const h = g.height - 0.21;
      box(group, w, h, w, g.color, 0, 0.21 + h / 2, 0, 0.055);
      if (c.kind === 1 || c.kind === 4 || c.kind === 5) {
        for (const z of [-0.51, 0.51])
          for (const y of [0.34, 0.54, 0.73])
            box(group, w * 0.98, 0.024, 0.023, 0x80533e, 0, y, z * w, 0.009);
      }
      for (const x of [-0.32, 0.32]) {
        box(group, 0.075, 0.025, w * 1.01, cream, x * w, g.height, 0, 0.007);
        for (const z of [-0.505, 0.505])
          box(group, 0.075, h, 0.019, cream, x * w, 0.21 + h / 2, z * w, 0.008);
      }
      box(
        group,
        w * 0.22,
        0.13,
        0.023,
        c.kind === 3 ? 0xf05c63 : 0xe6d3ae,
        0,
        0.48,
        w * 0.507,
        0.02,
      );
    }
    if (c.kind >= 4)
      group.add(
        label(
          c.kind === 6 ? "?" : "+" + c.value,
          "#ffdf88",
          0.88,
          0,
          g.height + 0.26,
          0,
        ),
      );
    const ring = new T.RingGeometry(w * 0.67, w * 0.73, 28);
    const mark = new T.Mesh(
      ring,
      new T.MeshBasicMaterial({
        color: 0xe9ff86,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    mark.rotation.x = -Math.PI / 2;
    mark.position.y = 0.02;
    group.add(mark);
    return { group, mark };
  }
  const trucks = new Map<number, ReturnType<typeof makeTruck>>();
  const cargo = new Map<number, ReturnType<typeof makeCargo>>();
  const bayTags = new Map<
    number,
    { sprite: T.Sprite; score: number; dock: T.Group }
  >();
  let latest: World | undefined;
  let round = 0;
  let eventTime = -1,
    pop: T.Sprite | undefined,
    frame = 0;
  let last = performance.now();
  const position = new T.Vector3();
  function removeLabel(sprite: T.Sprite) {
    sprite.removeFromParent();
    const tex = sprite.material.map!;
    signs.delete(tex);
    tex.dispose();
    sprite.material.dispose();
  }
  function resize() {
    const w = parent.clientWidth,
      h = parent.clientHeight;
    if (!w || !h) return;
    const hh = Math.max(10.9, 17.25 / (w / h)),
      hw = (hh * w) / h;
    Object.assign(camera, {
      left: -hw,
      right: hw,
      top: hh,
      bottom: -hh,
      near: 0.1,
      far: 110,
    });
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, true);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(parent);
  resize();
  function draw(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000),
      k = 1 - Math.exp(-dt * 19);
    last = now;
    const s = latest?.forklift;
    if (s && latest) {
      if (!racksBuilt) {
        buildRacks(s.racks);
        racksBuilt = true;
      }
      const newRound = round !== s.round;
      round = s.round;
      const targets = new Set(Object.values(s.trucks).map((t) => t.target));
      for (const p of latest.players) {
        const t = s.trucks[p.id];
        let m = trucks.get(p.id);
        if (!p.alive) {
          if (m) m.root.visible = false;
          continue;
        }
        if (!m) {
          m = makeTruck(p.id, p.name, p.avatar);
          m.root.position.set(p.x, t.bed, p.y);
          m.chassis.rotation.y = Math.PI / 2 - t.angle;
          trucks.set(p.id, m);
        }
        if (newRound) {
          m.root.position.set(p.x, t.bed, p.y);
          m.chassis.rotation.set(0, Math.PI / 2 - t.angle, 0);
          m.lift.position.y = 0;
        }
        m.root.position.lerp(position.set(p.x, t.bed, p.y), k);
        const diff = Math.PI / 2 - t.angle - m.chassis.rotation.y;
        const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
        m.chassis.rotation.y += turn * k;
        const dx = Math.cos(t.angle) * 0.48,
          dz = Math.sin(t.angle) * 0.48;
        const slope = ground(p.x + dx, p.y + dz) - ground(p.x - dx, p.y - dz);
        // Apply pitch in truck-local space so it follows the direction of travel.
        m.chassis.rotation.order = "YXZ";
        m.chassis.rotation.x +=
          (-Math.atan2(slope, 0.96) - m.chassis.rotation.x) * k;
        m.chassis.rotation.z += (t.lean - m.chassis.rotation.z) * k;
        m.chassis.position.y = Math.max(0, 0.19 - (latest.t - t.hit)) * 0.5;
        m.lift.position.y += (t.height - m.lift.position.y) * k;
        const dock = s.bays.find((b) => b.id === p.id);
        m.tag.visible =
          !dock || Math.abs(p.x - dock.x) > 1.6 || Math.abs(p.y - dock.y) > 1.8;
        for (const { swivel, wheel, rear } of m.wheels) {
          wheel.rotation.x +=
            (p.vx * Math.cos(t.angle) + p.vy * Math.sin(t.angle)) * dt * 4;
          if (rear) swivel.rotation.y = T.MathUtils.clamp(-turn, -0.46, 0.46);
        }
      }
      if (newRound) {
        for (const entry of bayTags.values()) {
          entry.dock.removeFromParent();
          removeLabel(entry.sprite);
        }
        bayTags.clear();
      }
      for (const bay of s.bays) {
        const p = latest.players.find((p) => p.id === bay.id)!;
        const entry = bayTags.get(bay.id),
          color = colors[bay.id % colors.length];
        if (!p.alive) {
          if (entry) {
            entry.dock.visible = false;
            entry.sprite.visible = false;
          }
          continue;
        }
        const dock = entry?.dock ?? new T.Group();
        if (!entry) {
          scene.add(dock);
          dock.position.set(bay.x, 0, bay.y);
          box(dock, 3.52, 0.025, 2.98, color, 0, 0.005, 0, 0.011, false);
          box(dock, 3.29, 0.027, 2.75, 0x365b60, 0, 0.019, 0, 0.01, false);
          if (bay.y === 0) {
            for (let z = -1; z <= 1; z += 0.5)
              box(
                dock,
                0.13,
                0.023,
                0.23,
                color,
                Math.sign(bay.x) * 1.42,
                0.035,
                z,
                0,
                false,
              );
          } else
            for (let x = -1.25; x < 1.5; x += 0.5)
              box(
                dock,
                0.23,
                0.023,
                0.13,
                color,
                x,
                0.035,
                Math.sign(bay.y) * 1.16,
                0,
                false,
              );
        }
        const delivered = s.trucks[bay.id].delivered;
        if (entry?.score !== delivered) {
          if (entry) removeLabel(entry.sprite);
          const sprite = label(
            p.name + " · " + delivered,
            color,
            2.85,
            bay.x,
            0.35,
            bay.y + (Math.sign(bay.y) || 1) * 1.83,
          );
          scene.add(sprite);
          bayTags.set(bay.id, { sprite, score: delivered, dock });
        }
      }
      const live = new Set(s.cargo.map((c) => c.id));
      for (const c of s.cargo) {
        let m = cargo.get(c.id);
        if (!m) {
          m = makeCargo(c);
          m.group.position.set(c.x, c.z, c.y);
          cargo.set(c.id, m);
        }
        const slide =
          c.delivered === undefined
            ? 0
            : Math.min(1, (latest.t - c.delivered) / 0.65);
        const sideBay =
          slide > 0 && s.bays.some((b) => b.id === c.handler && b.y === 0);
        m.group.position.lerp(
          position.set(
            c.x + (sideBay ? Math.sign(c.x) * slide * 1.65 : 0),
            c.z + slide * 0.28,
            c.y + (sideBay ? 0 : Math.sign(c.y) * slide * 1.65),
          ),
          k,
        );
        m.group.scale.setScalar(1 - slide * 0.88);
        const diff = Math.PI / 2 - c.angle - m.group.rotation.y;
        m.group.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * k;
        m.group.rotation.z += (c.tilt - m.group.rotation.z) * k;
        m.mark.visible = targets.has(c.id) && c.owner === undefined;
        m.mark.position.y = ground(c.x, c.y) - c.z + 0.035;
      }
      for (const [id, m] of cargo)
        if (!live.has(id)) {
          for (const child of [...m.group.children])
            if (child instanceof T.Sprite) removeLabel(child);
          m.group.removeFromParent();
          m.mark.geometry.dispose();
          m.mark.material.dispose();
          cargo.delete(id);
        }
      if (newRound && pop) {
        removeLabel(pop);
        pop = undefined;
      }
      if (s.event && s.event.t !== eventTime) {
        if (pop) removeLabel(pop);
        eventTime = s.event.t;
        pop = label(
          "+" + s.event.points,
          "#c4ff85",
          1.75,
          s.event.x,
          1.6,
          s.event.y,
        );
        scene.add(pop);
      }
      if (pop) {
        pop.position.y = 1.6 + (latest.t - eventTime);
        if (latest.t - eventTime > 1.4) {
          removeLabel(pop);
          pop = undefined;
        }
      }
    }
    renderer.render(scene, camera);
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  return {
    snapshot(world: World) {
      latest = world;
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.traverse((o) => {
        if (o instanceof T.Sprite) o.material.dispose();
        if (o instanceof T.Mesh && o.material instanceof T.MeshBasicMaterial) {
          o.material.dispose();
          o.geometry.dispose();
        }
      });
      decals.forEach((m) => m.dispose());
      signs.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
      geometries.forEach((g) => g.dispose());
      floor.dispose();
      sphere.dispose();
      cylinder.dispose();
      light.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
