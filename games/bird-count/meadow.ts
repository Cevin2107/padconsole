import * as T from "three";
import type { Flock } from ".";

export function mountMeadow(
  canvas: HTMLCanvasElement,
  flock: Flock,
  clock: () => number,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setClearColor(0xb6cc92);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-10, 10, 5.75, -5.75, 0.1, 80);
  camera.position.set(0, 17.5, 9.5);
  camera.lookAt(0, 0, 0);
  scene.add(new T.HemisphereLight(0xfff4d9, 0x688459, 2.25));
  const sun = new T.DirectionalLight(0xffedc9, 2.1);
  sun.position.set(-7, 12, -4);
  scene.add(sun);
  const sphere = new T.SphereGeometry(1, 20, 12);
  const cone = new T.ConeGeometry(1, 1, 12);
  const palette = new Map<number, T.MeshStandardMaterial>();
  function piece(
    parent: T.Object3D,
    color: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    geometry: T.BufferGeometry = sphere,
  ) {
    if (!palette.has(color))
      palette.set(
        color,
        new T.MeshStandardMaterial({ color, roughness: 0.86 }),
      );
    const mesh = new T.Mesh(geometry, palette.get(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    parent.add(mesh);
    return mesh;
  }
  const groundTexture = document.createElement("canvas");
  groundTexture.width = 1024;
  groundTexture.height = 512;
  const paint = groundTexture.getContext("2d")!;
  const wash = paint.createLinearGradient(0, 0, 1024, 512);
  wash.addColorStop(0, "#d7dda2");
  wash.addColorStop(0.45, "#b8ce93");
  wash.addColorStop(1, "#8fae7b");
  paint.fillStyle = wash;
  paint.fillRect(0, 0, 1024, 512);
  let noise = 721;
  const sample = () =>
    (noise = (1664525 * noise + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 3600; i++) {
    const x = sample() * 1024,
      y = sample() * 512,
      size = sample();
    paint.strokeStyle = i % 2 ? "#536f391d" : "#fff8c640";
    paint.beginPath();
    paint.moveTo(x, y);
    paint.lineTo(x + 2 + size * 4, y - 2 - size * 3);
    paint.stroke();
  }
  const ground = new T.CanvasTexture(groundTexture);
  ground.colorSpace = T.SRGBColorSpace;
  const plane = new T.PlaneGeometry(22, 15);
  const meadow = new T.Mesh(plane, new T.MeshBasicMaterial({ map: ground }));
  meadow.rotation.x = -Math.PI / 2;
  scene.add(meadow);
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = shadowCanvas.height = 64;
  const ctx = shadowCanvas.getContext("2d")!;
  const fade = ctx.createRadialGradient(32, 32, 3, 32, 32, 32);
  fade.addColorStop(0, "#26362ca0");
  fade.addColorStop(1, "#26362c00");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 64, 64);
  const shadowTexture = new T.CanvasTexture(shadowCanvas);
  const shadowMat = new T.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
  });
  const shadowGeo = new T.PlaneGeometry(1.65, 1.15);
  for (const prop of flock.props) {
    if (prop.animal) {
      const pet = new T.Group();
      pet.position.set(prop.x, 0, prop.z);
      pet.rotation.y = prop.seed;
      scene.add(pet);
      const cat = prop.animal === "cat";
      piece(pet, 0xb16642, -0.13, 0.37, 0, 0.44, 0.25, 0.23);
      piece(pet, 0x9e5237, 0.31, 0.51, 0, 0.24, 0.23, 0.21);
      piece(pet, 0xe5aa77, 0.49, 0.43, 0, 0.17, 0.12, 0.14);
      piece(pet, 0x332420, 0.63, 0.47, 0, 0.044, 0.045, 0.052);
      piece(pet, 0x834931, -0.59, 0.45, 0, 0.34, 0.055, 0.055).rotation.z = cat
        ? -0.68
        : -0.37;
      for (const side of [-1, 1]) {
        const ear = piece(
          pet,
          0x834931,
          0.25,
          cat ? 0.75 : 0.53,
          side * 0.17,
          0.085,
          0.23,
          0.085,
          cat ? cone : sphere,
        );
        ear.rotation.x = side * (cat ? 0.26 : 0.36);
        piece(pet, 0x332420, 0.4, 0.57, side * 0.16, 0.034, 0.036, 0.025);
        for (const x of [-0.35, 0.11])
          piece(pet, 0x9e5237, x, 0.15, side * 0.15, 0.072, 0.16, 0.072);
      }
      continue;
    }
    if (prop.seed < 49) {
      piece(
        scene,
        0x809279,
        prop.x,
        0.07,
        prop.z,
        0.23,
        0.12,
        0.17,
      ).rotation.y = prop.seed;
      piece(
        scene,
        0xa3a88a,
        prop.x + 0.24,
        0.04,
        prop.z + 0.08,
        0.1,
        0.075,
        0.085,
      );
    } else {
      for (let i = 0; i < 3; i++) {
        piece(
          scene,
          0x537c42,
          prop.x + 0.11 * i,
          0.09,
          prop.z,
          0.045,
          0.19,
          0.052,
          cone,
        ).rotation.z = (i - 1) * 0.4;
        piece(
          scene,
          0xe7d480,
          prop.x + 0.11 * i,
          0.2,
          prop.z,
          0.046,
          0.04,
          0.046,
        );
      }
    }
  }
  const actors = flock.birds.map((data) => {
    const bird = new T.Group();
    scene.add(bird);
    const shade = new T.Mesh(shadowGeo, shadowMat);
    shade.rotation.x = -Math.PI / 2;
    scene.add(shade);
    const head = new T.Group();
    head.position.set(0.22, 0.54, 0);
    bird.add(head);
    piece(bird, 0xb16642, -0.09, 0.32, 0, 0.41, 0.3, 0.285);
    piece(bird, 0xf0c187, 0.09, 0.3, 0, 0.29, 0.25, 0.25);
    piece(head, 0x9e5237, 0.04, 0.05, 0, 0.25, 0.24, 0.225);
    piece(head, 0xe5aa77, 0.12, -0.045, 0, 0.17, 0.12, 0.17);
    piece(head, 0xffb448, 0.29, 0.005, 0, 0.095, 0.21, 0.09, cone).rotation.z =
      -Math.PI / 2;
    for (const side of [-1, 1]) {
      piece(head, 0x2b2027, 0.142, 0.103, side * 0.188, 0.047, 0.047, 0.026);
      piece(head, 0xfff3d8, 0.153, 0.118, side * 0.208, 0.014, 0.014, 0.012);
      piece(
        bird,
        0x834931,
        -0.16,
        0.35,
        side * 0.218,
        0.29,
        0.14,
        0.09,
      ).rotation.z = 0.24;
      piece(
        bird,
        0xc38551,
        -0.14,
        0.39,
        side * 0.28,
        0.18,
        0.043,
        0.035,
      ).rotation.z = 0.28;
    }
    piece(bird, 0x77452e, -0.48, 0.36, 0, 0.31, 0.07, 0.13).rotation.z = -0.31;
    const feet = [-1, 1].map((side) => {
      const foot = new T.Group();
      foot.position.set(0.01, 0.15, side * 0.116);
      bird.add(foot);
      piece(foot, 0xd68749, 0, -0.039, 0, 0.032, 0.108, 0.033);
      piece(foot, 0xd68749, 0.039, -0.12, 0, 0.094, 0.028, 0.048);
      return foot;
    });
    return { data, bird, shade, head, feet };
  });
  const target = new T.Vector3();
  let request = 0,
    width = 0,
    height = 0;
  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w && h && (w !== width || h !== height)) {
      width = w;
      height = h;
      const halfHeight = Math.max(5.2, (9.35 * h) / w);
      camera.left = (-halfHeight * w) / h;
      camera.right = -camera.left;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    }
    const t = clock();
    actors.forEach(({ data, bird, shade, head, feet }, i) => {
      const cycle =
        (t * (1 + flock.tier * 0.14) + data.seed) % (3.7 + (data.seed % 2));
      const hop =
        cycle > 1 && cycle < 1.48
          ? Math.sin(((cycle - 1) / 0.48) * Math.PI)
          : 0;
      const moving = cycle > 2.15 && cycle < 3.15;
      const step = moving ? Math.sin(t * 23 + data.seed) : 0;
      const offset =
        Math.sin(t * 0.64 + data.seed) * (0.16 + flock.tier * 0.018);
      bird.position.set(
        data.x + offset,
        hop * 0.23,
        data.z + Math.cos(t * 0.57 + data.seed) * 0.16,
      );
      bird.rotation.y = data.seed + Math.sin(t * 0.66 + data.seed) * 0.9;
      head.rotation.z =
        cycle < 0.72
          ? -0.58 * Math.sin((cycle / 0.72) * Math.PI)
          : Math.sin(t * 2.7 + data.seed) * 0.08;
      feet[0].rotation.z = step * 0.62;
      feet[1].rotation.z = -step * 0.62;
      shade.position.set(bird.position.x + 0.12, 0.012, bird.position.z + 0.12);
      shade.scale.setScalar(1 - hop * 0.15);
      const label = canvas.parentElement?.querySelector<HTMLElement>(
        '[data-bird-number="' + i + '"]',
      );
      if (label) {
        target.copy(bird.position);
        target.y += 0.95;
        target.project(camera);
        label.style.left = (target.x + 1) * 50 + "%";
        label.style.top = (1 - target.y) * 50 + "%";
      }
    });
    renderer.render(scene, camera);
    request = requestAnimationFrame(draw);
  }
  draw();
  return () => {
    cancelAnimationFrame(request);
    scene.traverse((object) => {
      if (object instanceof T.Mesh) {
        object.geometry.dispose();
        object.material.dispose();
      }
    });
    ground.dispose();
    shadowTexture.dispose();
    renderer.dispose();
  };
}
