import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

function dispose(root) {
  root.traverse((m) => {
    m.geometry?.dispose();
    m.material?.dispose();
  });
}
// Each CAD face arrives as a separate mesh. Batch by material, retaining local axes in mm.
async function device(id) {
  const { scene } = await new GLTFLoader().loadAsync(
    "/assembly/parts/269-" + id + "-000/model.glb",
  );
  const groups = new Map(),
    root = new T.Group();
  scene.updateMatrixWorld(true);
  scene.traverse((m) => {
    if (!m.isMesh) return;
    const g = m.geometry.applyMatrix4(m.matrixWorld).scale(1000, 1000, 1000);
    g.computeBoundingBox();
    const moving =
      id === 6687 && m.material.name === "mat_1" && g.boundingBox.max.y < 9;
    const lens =
      id === 6696 &&
      g.boundingBox.max.z < -4 &&
      ["mat_1", "mat_2"].includes(m.material.name);
    const key = moving ? "lever" : (lens ? "lens-" : "") + m.material.name;
    if (!groups.has(key))
      groups.set(key, { material: m.material.clone(), faces: [] });
    groups.get(key).faces.push(g);
  });
  for (const [name, { material, faces }] of groups) {
    const mesh = new T.Mesh(mergeGeometries(faces), material);
    mesh.name = name;
    root.add(mesh);
  }
  dispose(scene);
  return root;
}

export function mount(host, id, ready, error, press) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(1.75, devicePixelRatio));
  const canvas = renderer.domElement;
  host.append(canvas);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 1, 0.5, 900);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 36;
  controls.maxDistance = 550;
  const key = new T.DirectionalLight(0xfff5e1, 2.1),
    rim = new T.DirectionalLight(0xc1e3ff, 2);
  key.position.set(-4, 8, -5);
  rim.position.set(5, 4, 3);
  scene.add(key, rim, new T.HemisphereLight(0xffffff, 0xc2d5e8, 2.0));
  const pivot = new T.Group();
  scene.add(pivot);
  let dead = false,
    frame = 0,
    last = 0,
    loaded = false,
    disc,
    card,
    ring,
    lever,
    cap,
    hub,
    downAt = -1000;
  let state = { a: 1, light: -1, angle: 0, held: false, card: -1 };
  const colors = [0xff2929, 0x00ea66, 0x2580ff];
  function draw(t) {
    frame = 0;
    if (dead || !loaded) return;
    const dt = Math.max(0, Math.min(0.05, (t - last) / 1000));
    last = t;
    if (id === 6687 && state.a !== 1) {
      pivot.rotation.z += (state.a - 1) * dt * 3;
      request();
    }
    if (disc) {
      const z = state.held ? -34 : -61;
      disc.position.z = state.held
        ? T.MathUtils.damp(disc.position.z, z, 10, dt)
        : Math.max(z, disc.position.z - (disc.userData.speed += 500 * dt) * dt);
      if (state.held || disc.position.z === z) disc.userData.speed = 0;
      if (Math.abs(disc.position.z - z) > 0.04) request();
    }
    if (cap) {
      cap.position.z = Math.max(0, 1 - Math.abs(t - downAt - 110) / 110) * 1.5;
      if (t - downAt < 230) request();
    }
    renderer.render(scene, camera);
  }
  function request() {
    if (!frame && !dead) frame = requestAnimationFrame(draw);
  }
  function update(s) {
    if (id === 6696 && s.light >= 0 && state.light !== s.light)
      downAt = performance.now();
    state = s;
    if (id === 6690) pivot.rotation.z = (-s.angle * Math.PI) / 180;
    if (hub) hub.rotation.z = pivot.rotation.z;
    if (lever) lever.rotation.x = (s.a - 1) * 0.42;
    if (card) {
      card.visible = s.card >= 0;
      card.material.color.set(colors[s.card] ?? 0xffffff);
    }
    if (ring) {
      ring.emissive.set(colors[s.light] ?? 0);
      ring.emissiveIntensity = 0.55;
      ring.color.set(colors[s.light] ?? 0xffffff);
    }
    request();
  }
  const size = () => {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    request();
  };
  const resize = new ResizeObserver(size);
  resize.observe(host);
  controls.addEventListener("change", request);
  const box = (parent, x, y, z, w, h, d, color) => {
    const m = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshStandardMaterial({ color }),
    );
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const disk = (parent, r, z, d, color) => {
    const m = new T.Mesh(
      new T.CylinderGeometry(r, r, d, 64),
      new T.MeshStandardMaterial({ color, roughness: 0.45 }),
    );
    m.rotation.x = Math.PI / 2;
    m.position.z = z;
    parent.add(m);
    return m;
  };
  let origin;
  canvas.onpointerdown = (e) => {
    origin = [e.clientX, e.clientY];
  };
  canvas.onpointerup = (e) => {
    if (
      !cap ||
      !origin ||
      Math.hypot(e.clientX - origin[0], e.clientY - origin[1]) > 6
    )
      return;
    const r = canvas.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        1 - ((e.clientY - r.top) / r.height) * 2,
      ),
      camera,
    );
    if (ray.intersectObject(cap).length) press();
  };
  canvas.addEventListener("webglcontextlost", error);
  async function start() {
    const root = await device(id);
    if (dead) {
      dispose(root);
      return;
    }
    scene.add(root);
    let focus = [0, 0, -8],
      dist = 95;
    if (id === 6690 || id === 6687) {
      let motor = root;
      if (id === 6687) {
        motor = await device(6690);
        if (dead) {
          dispose(motor);
          return;
        }
        root.position.x = 27;
        motor.position.x = -9;
        scene.add(motor);
        lever = new T.Group();
        root.add(lever);
        lever.position.z = -10;
        const stick = root.getObjectByName("lever");
        if (stick) {
          root.remove(stick);
          stick.position.z = 10;
          lever.add(stick);
        }
      }
      hub = motor.getObjectByName("mat_8");
      pivot.position.set(motor.position.x, 0, -36);
      box(pivot, 0, 0, 4, 3, 3, 11, 0x52616d);
      disk(pivot, 15, 0, 5, 0x203a54);
      disk(pivot, 12, -2.6, 0.6, 0xf5fcff);
      for (let n = 0; n < 12; n++) {
        const g = new T.Group();
        g.rotation.z = (n * Math.PI) / 6;
        pivot.add(g);
        box(g, 0, 10, -3, 1, 2, 0.4, 0x28445b);
      }
      box(pivot, 0, 5, -3.5, 2.2, 11, 1, 0xff5711);
      disk(pivot, 2.4, -4, 1, 0xff781c);
      focus = [id === 6690 ? -8 : 0, 0, -12];
      dist = id === 6690 ? 165 : 220;
    }
    if (id === 6695) {
      card = box(scene, 0, 0, -38, 22, 22, 2, 0xffffff);
      focus = [0, 0, -19];
      dist = 120;
    }
    if (id === 6696) {
      cap = new T.Group();
      for (const mesh of [...root.children])
        if (mesh.name.startsWith("lens-")) cap.add(mesh);
      root.add(cap);
      ring =
        cap.getObjectByName("lens-mat_2")?.material ??
        root.getObjectByName("mat_2").material;
      focus = [0, 0, -4];
    }
    if (id === 6702) {
      root.rotation.x = -Math.PI / 2;
      const rail = new T.Group();
      rail.rotation.x = -Math.PI / 2;
      scene.add(rail);
      disc = disk(rail, 15, -61, 4, 0xffad19);
      disc.userData.speed = 0;
      focus = [0, -31, 0];
      dist = 192;
    }
    if (id === 6685) {
      const battery = await device(6686);
      if (dead) {
        dispose(battery);
        return;
      }
      root.position.x = 32;
      battery.position.x = -42;
      scene.add(battery);
      focus = [0, 9, 0];
      dist = 330;
    }
    controls.target.set(...focus);
    camera.position
      .set(-0.76, 0.49, -1)
      .normalize()
      .multiplyScalar(dist)
      .add(controls.target);
    controls.update();
    controls.saveState();
    size();
    loaded = true;
    update(state);
    ready();
  }
  start().catch((e) => {
    if (!dead) {
      console.error(e);
      error();
    }
  });
  return {
    update,
    home() {
      controls.reset();
      request();
    },
    dispose() {
      dead = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      controls.dispose();
      canvas.removeEventListener("webglcontextlost", error);
      dispose(scene);
      renderer.dispose();
      canvas.remove();
    },
  };
}
