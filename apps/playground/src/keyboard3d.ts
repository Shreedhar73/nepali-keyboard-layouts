import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  PREETI_SPECIAL_KEYS,
  keyLabel,
  type LayoutId,
  type TypingOptions,
} from "@shreedhar/nepali-keyboard-layouts";

import { ROWS, isSpecial, type Keyboard, type KeyboardHandlers } from "./keyboard.ts";

/** Keyboard units: one standard key is 1u wide; every row is ROW_UNITS wide. */
const ROW_UNITS = 15;
const GAP = 0.08;
const SPACE_UNITS = 7;

/** Sculpted keycap: tapered skirt, top set back so the front skirt reads taller. */
const CAP_HEIGHT = 0.46;
const TAPER = 0.1;
const TOP_SETBACK = 0.05;
const TRAVEL = 0.2;

const IVORY = 0xe6e4df;
const IVORY_MOD = 0xd8d6d0;
const SERIF = '"Tiro Devanagari Hindi", "Kohinoor Devanagari", "Noto Serif Devanagari", serif';
const SANS = '"Helvetica Neue", Helvetica, Arial, "Mukta", sans-serif';

interface Cap {
  code: string;
  base?: string;
  shift?: string;
  label?: string;
  special: boolean;
  group: THREE.Group;
  skirt: THREE.Mesh;
  top: THREE.Mesh;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  y: number;
  v: number;
  held: number;
  hover: boolean;
}

/** True when this browser can draw WebGL. */
export function canUse3d(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Points around a rounded rectangle in the XZ plane, with outward normals. */
function ring(w: number, d: number, r: number, cx = 0, cz = 0, steps = 6) {
  const pts: Array<{ x: number; z: number; nx: number; nz: number }> = [];
  const corners: Array<[number, number, number]> = [
    [w / 2 - r, d / 2 - r, 0],
    [-(w / 2 - r), d / 2 - r, Math.PI / 2],
    [-(w / 2 - r), -(d / 2 - r), Math.PI],
    [w / 2 - r, -(d / 2 - r), (3 * Math.PI) / 2],
  ];
  for (const [ox, oz, a0] of corners) {
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (i / steps) * (Math.PI / 2);
      const nx = Math.cos(a);
      const nz = Math.sin(a);
      pts.push({ x: cx + ox + r * nx, z: cz + oz + r * nz, nx, nz });
    }
  }
  return pts;
}

/**
 * A sculpted keycap: a tapered skirt (smooth normals, so light rolls off the
 * sides like moulded plastic) and a separate flat top that carries the legend.
 */
function capGeometry(w: number, d: number) {
  const base = ring(w, d, 0.07);
  const top = ring(w - 2 * TAPER, d - 2 * TAPER - TOP_SETBACK, 0.1, 0, -TOP_SETBACK / 2);
  const n = base.length;

  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const slope = Math.hypot(CAP_HEIGHT, TAPER);
  for (let i = 0; i < n; i++) {
    const b = base[i];
    const t = top[i];
    // Outward and upward: the skirt leans in by TAPER over CAP_HEIGHT.
    const nx = (b.nx * CAP_HEIGHT) / slope;
    const ny = TAPER / slope;
    const nz = (b.nz * CAP_HEIGHT) / slope;
    pos.push(b.x, 0, b.z, t.x, CAP_HEIGHT, t.z);
    nor.push(nx, ny, nz, nx, ny, nz);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const b0 = i * 2, t0 = i * 2 + 1, b1 = j * 2, t1 = j * 2 + 1;
    idx.push(b0, t1, b1, b0, t0, t1);
  }
  const skirt = new THREE.BufferGeometry();
  skirt.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  skirt.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  skirt.setIndex(idx);

  // Top: a fan with UVs spanning its bounds, so the legend canvas maps 1:1.
  const xs = top.map((p) => p.x);
  const zs = top.map((p) => p.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const tPos = [cx, CAP_HEIGHT, cz];
  const tUv = [0.5, 0.5];
  for (const p of top) {
    tPos.push(p.x, CAP_HEIGHT, p.z);
    tUv.push((p.x - minX) / (maxX - minX), 1 - (p.z - minZ) / (maxZ - minZ));
  }
  const tIdx: number[] = [];
  for (let i = 1; i <= n; i++) tIdx.push(0, (i % n) + 1, i);
  const face = new THREE.BufferGeometry();
  face.setAttribute("position", new THREE.Float32BufferAttribute(tPos, 3));
  face.setAttribute("uv", new THREE.Float32BufferAttribute(tUv, 2));
  face.setAttribute("normal", new THREE.Float32BufferAttribute(tPos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  face.setIndex(tIdx);

  return { skirt, face, topWidth: maxX - minX, topDepth: maxZ - minZ };
}

export function createKeyboard3d(root: HTMLElement, handlers: KeyboardHandlers): Keyboard {
  let layout: LayoutId | null = null;
  let options: TypingOptions = {};
  let shift = false;
  let sticky = false;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  root.classList.add("keyboard3d");
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  root.replaceChildren(renderer.domElement);
  renderer.domElement.setAttribute("role", "img");

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 2, 0.1, 100);

  // Product-shot lighting: one soft key light from almost straight above and a
  // little in front, so tops glow, side skirts fall to mid grey and the front
  // skirts drop into shadow. A dim hemisphere keeps the shadows from going black.
  scene.add(new THREE.HemisphereLight(0xfff8ee, 0x2a2b30, 0.9));
  const key = new THREE.DirectionalLight(0xfffaf2, 2.6);
  key.position.set(-1.5, 12, 3.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 6, bottom: -6 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  // Soft fill from the viewer's side lifts the front skirts to a light grey.
  const fill = new THREE.DirectionalLight(0xf4f1ea, 0.95);
  fill.position.set(0, 3, 12);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xdfe6ff, 0.35);
  rim.position.set(4, 3, -8);
  scene.add(rim);

  const board = new THREE.Group();
  scene.add(board);

  // Case: near-black, so the ivory caps read like the reference on black.
  const rowsCount = ROWS.length;
  const depth = rowsCount * (1 + GAP) + 0.45;
  const caseMesh = new THREE.Mesh(
    new RoundedBoxGeometry(ROW_UNITS + 0.6, 0.5, depth, 6, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.55, metalness: 0.2 }),
  );
  caseMesh.position.y = -0.27;
  caseMesh.receiveShadow = true;
  board.add(caseMesh);

  const skirtMaterial = new THREE.MeshStandardMaterial({ color: IVORY, roughness: 0.72 });
  const modSkirtMaterial = new THREE.MeshStandardMaterial({ color: IVORY_MOD, roughness: 0.74 });
  const onMaterial = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.6 });

  const caps: Cap[] = [];
  const byCode = new Map<string, Cap>();

  ROWS.forEach((row, r) => {
    const normal = row.filter((k) => !isSpecial(k)).length;
    const grows = row.reduce((sum, k) => sum + (isSpecial(k) ? k[2] : 0), 0);
    const scale = grows ? (ROW_UNITS - normal) / grows : 0;
    const isSpaceRow = row.length === 1;
    let x = isSpaceRow ? -SPACE_UNITS / 2 : -ROW_UNITS / 2;
    const z = (r - (rowsCount - 1) / 2) * (1 + GAP);

    for (const def of row) {
      const special = isSpecial(def);
      const width = isSpaceRow ? SPACE_UNITS : special ? def[2] * scale : 1;
      const geo = capGeometry(width - GAP, 1 - GAP);

      const group = new THREE.Group();
      group.position.set(x + width / 2, 0, z);

      const skirt = new THREE.Mesh(geo.skirt, special ? modSkirtMaterial : skirtMaterial);
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      group.add(skirt);

      const canvas = document.createElement("canvas");
      canvas.height = 256;
      canvas.width = Math.round((256 * geo.topWidth) / geo.topDepth);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const top = new THREE.Mesh(
        geo.face,
        new THREE.MeshStandardMaterial({ map: texture, roughness: 0.7 }),
      );
      top.receiveShadow = true;
      group.add(top);

      board.add(group);
      const cap: Cap = {
        code: def[0],
        base: special ? undefined : def[1],
        shift: special ? undefined : (def[2] as string),
        label: special ? def[1] : undefined,
        special,
        group,
        skirt,
        top,
        canvas,
        texture,
        y: 0,
        v: 0,
        held: 0,
        hover: false,
      };
      skirt.userData.cap = cap;
      top.userData.cap = cap;
      caps.push(cap);
      byCode.set(cap.code, cap);
      x += width;
    }
  });

  // ---- legends --------------------------------------------------------------

  function label(k: string): string {
    if (!layout) return k;
    return keyLabel(layout, k, options) ?? k;
  }

  /** The top's plastic: lit evenly, a touch darker toward the front edge like a shallow dish. */
  function paintTop(ctx: CanvasRenderingContext2D, W: number, H: number, color: string, edge: string) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, color);
    g.addColorStop(0.75, color);
    g.addColorStop(1, edge);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const side = ctx.createLinearGradient(0, 0, W, 0);
    side.addColorStop(0, "rgba(0,0,0,0.05)");
    side.addColorStop(0.12, "rgba(0,0,0,0)");
    side.addColorStop(0.88, "rgba(0,0,0,0)");
    side.addColorStop(1, "rgba(0,0,0,0.05)");
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, W, H);
  }

  function drawCap(cap: Cap) {
    const ctx = cap.canvas.getContext("2d")!;
    const { width: W, height: H } = cap.canvas;
    const shifted = shift || sticky;
    const pad = 34;

    if (cap.special) {
      const on = cap.code.startsWith("Shift") && shifted;
      paintTop(ctx, W, H, on ? "#d0122f" : "#e3e1dc", on ? "#b30f29" : "#d7d5cf");
      ctx.fillStyle = on ? "#ffffff" : "#16171a";
      ctx.font = `400 42px ${SANS}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(cap.label ?? "", pad, H - pad - 4);
      cap.texture.needsUpdate = true;
      return;
    }

    paintTop(ctx, W, H, "#efeeea", "#e2e0db");
    const active = shifted ? cap.shift! : cap.base!;
    const other = shifted ? cap.base! : cap.shift!;
    const typed = label(active);
    const latin = typed === active;

    // Reference layout: symbol top-left, the word lower-left, all in near-black.
    ctx.fillStyle = "#16171a";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = `400 46px ${SANS}`;
    ctx.fillText(active, pad, pad - 4);

    ctx.textBaseline = "alphabetic";
    ctx.font = latin ? `400 80px ${SANS}` : `400 118px ${SERIF}`;
    ctx.fillText(typed, pad - 2, H - pad - (latin ? 4 : 18));

    if (layout) {
      ctx.fillStyle = "#77736b";
      ctx.font = `400 42px ${SERIF}`;
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.fillText(label(other), W - pad, pad - 6);
    }

    if (layout === "preeti" && PREETI_SPECIAL_KEYS[active]) {
      ctx.fillStyle = "#c8102e";
      ctx.beginPath();
      ctx.arc(W - pad - 6, H - pad - 6, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    cap.texture.needsUpdate = true;
  }

  function paint() {
    const shifted = shift || sticky;
    for (const cap of caps) {
      if (cap.code.startsWith("Shift")) cap.skirt.material = shifted ? onMaterial : modSkirtMaterial;
      drawCap(cap);
    }
    const names = { romanized: "Romanized", traditional: "Traditional", preeti: "Preeti" } as const;
    renderer.domElement.setAttribute(
      "aria-label",
      `On-screen keyboard, ${layout ? names[layout] : "English"} layout${shifted ? ", Shift on" : ""}`,
    );
    wake();
  }

  // A canvas does not reflow when web fonts arrive: draw again once they have.
  void Promise.all([
    document.fonts.load(`400 118px ${SERIF}`, "कखग"),
    document.fonts.load(`400 46px ${SANS}`, "Shift"),
  ]).then(paint, paint);

  // ---- sizing & camera ------------------------------------------------------

  function resize() {
    const width = root.clientWidth;
    const narrow = width < 640;
    const height = Math.round(width * 0.38);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = `${width}px`;
    renderer.domElement.style.height = `${height}px`;
    camera.aspect = width / height;

    // Fit the whole board: aim along a fixed pitch, then find the distance and
    // aim point at which every corner of the board's bounding box is in frame.
    // Near top-down, like a product shot from above; a few degrees off vertical
    // keeps the front skirts in view so the caps still read as 3D.
    const pitch = 1.36;
    const dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    const corners = boardCorners();
    const aim = new THREE.Vector3();
    let near = 5, far = 80;
    for (let i = 0; i < 24; i++) {
      const dist = (near + far) / 2;
      camera.position.copy(aim).addScaledVector(dir, dist);
      camera.lookAt(aim);
      camera.updateMatrixWorld();
      // Centre the projected board vertically, then test the fit.
      let minY = Infinity, maxY = -Infinity, maxX = 0;
      for (const c of corners) {
        const p = c.clone().project(camera);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); maxX = Math.max(maxX, Math.abs(p.x));
      }
      aim.z -= ((minY + maxY) / 2) * dist * 0.25;
      const fits = maxX < 0.97 && maxY - minY < 1.9;
      if (fits) far = dist; else near = dist;
    }
    camera.position.copy(aim).addScaledVector(dir, far);
    camera.lookAt(aim);
    camera.updateProjectionMatrix();
    wake();
  }
  function boardCorners() {
    const box = new THREE.Box3().setFromObject(board);
    const pts: THREE.Vector3[] = [];
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) pts.push(new THREE.Vector3(x, y, z));
    return pts;
  }
  const sizer = new ResizeObserver(resize);
  sizer.observe(root);

  // ---- animation ------------------------------------------------------------

  let frame = 0;
  let last = 0;
  let tilt = 0;
  let pointerX = 0;

  function wake() {
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function tick(now: number) {
    frame = 0;
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016);
    let moving = false;

    for (const cap of caps) {
      const target = now < cap.held ? -TRAVEL : cap.hover ? -0.035 : 0;
      if (reducedMotion) {
        cap.y = target;
        cap.v = 0;
      } else {
        // Stiff, slightly underdamped spring: a quick drop and a small bounce back.
        const accel = 900 * (target - cap.y) - 28 * cap.v;
        cap.v += accel * dt;
        cap.y += cap.v * dt;
        if (Math.abs(cap.y - target) > 0.0005 || Math.abs(cap.v) > 0.005 || now < cap.held) moving = true;
      }
      cap.group.position.y = cap.y;
    }

    const goal = reducedMotion ? 0 : pointerX * 0.05;
    tilt += (goal - tilt) * 0.12;
    if (Math.abs(goal - tilt) > 0.0005) moving = true;
    // Parallax: roll the board toward the pointer to show the side skirts.
    board.rotation.z = -tilt;

    renderer.render(scene, camera);
    last = moving ? now : 0;
    if (moving) wake();
  }

  function press(cap: Cap, ms = 110) {
    cap.held = performance.now() + ms;
    if (!reducedMotion) cap.v = -6;
    wake();
  }

  // ---- pointer --------------------------------------------------------------

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let hovered: Cap | null = null;
  const canvas = renderer.domElement;

  function pick(event: PointerEvent): Cap | null {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(caps.flatMap((c) => [c.skirt, c.top]), false)[0];
    return (hit?.object.userData.cap as Cap | undefined) ?? null;
  }

  canvas.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    pointerX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const cap = event.pointerType === "mouse" ? pick(event) : null;
    if (cap !== hovered) {
      if (hovered) hovered.hover = false;
      if (cap) cap.hover = true;
      hovered = cap;
      canvas.style.cursor = cap ? "pointer" : "default";
    }
    wake();
  });
  canvas.addEventListener("pointerleave", () => {
    pointerX = 0;
    if (hovered) hovered.hover = false;
    hovered = null;
    wake();
  });
  canvas.addEventListener("pointerdown", (event) => {
    // Keep focus (and the caret) in the text field.
    event.preventDefault();
    const cap = pick(event);
    if (!cap) return;
    press(cap, 140);
    activate(cap);
  });

  function activate(cap: Cap) {
    if (!cap.special) {
      handlers.onKey(shift || sticky ? cap.shift! : cap.base!);
      if (sticky) {
        sticky = false;
        paint();
      }
      return;
    }
    const code = cap.code;
    if (code === "Backspace") handlers.onBackspace();
    else if (code === "Space") handlers.onKey(" ");
    else if (code === "Enter") handlers.onKey("\n");
    else if (code.startsWith("Shift") || code === "CapsLock") {
      sticky = !sticky;
      paint();
    }
  }

  return {
    render(nextLayout, nextOptions) {
      layout = nextLayout;
      options = nextOptions;
      paint();
    },
    setShift(on) {
      if (on === shift) return;
      shift = on;
      paint();
    },
    flash(code) {
      const cap = byCode.get(code);
      if (cap) press(cap);
    },
  };
}
