import {
  BufferAttribute,
  type BufferGeometry,
  CanvasTexture,
  Group,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  type Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DIALS, type Options } from "../lib/options";
import { shared } from "./finishes";
import { createMaterials, type Materials, paint } from "./materials";
import type { Angles } from "./movement";

/** Which wheel of the movement turns which part of the model. */
const TURNS: Record<string, keyof Angles> = {
  barrel: "barrel",
  centre: "centre",
  third: "third",
  fourth: "fourth",
  escape: "escape",
  fork: "fork",
  balance: "balance",
  "third-back": "third",
  "seconds-pinion": "seconds",
  cannon: "centre",
  "minute-wheel": "minuteWheel",
  "hour-wheel": "hour",
  "hand-hour": "hour",
  "hand-minute": "centre",
  "hand-second": "seconds",
};

/** How far every part flies when the watch comes apart, in millimetres. */
const FLIGHT: Record<string, number> = {
  crystal: 53,
  bezel: 43,
  "hand-second": 35.5,
  "hand-minute": 31.5,
  "hand-hour": 27.5,
  dial: 20,
  "marks-bars": 20,
  "marks-latin": 20,
  "marks-urdu": 20,
  "hour-wheel": 14.5,
  "minute-wheel": 12.5,
  cannon: 11,
  plate: 5.5,
  fork: -0.4,
  escape: -1.6,
  balance: -4.4,
  hairspring: -6.4,
  third: -2.6,
  fourth: -4.2,
  barrel: -3.6,
  centre: -6,
  bridges: -14,
  "third-back": -19,
  "seconds-pinion": -19,
  rotor: -25.5,
  case: -39,
  crown: -39,
  back: -53,
  "back-glass": -62,
};

/**
 * To show the wheels, everything in front of them slides away, one after the
 * other. Half way, the glass and the hands are gone and the dial is still there.
 */
const COVERS = [
  ["crystal"],
  ["bezel"],
  ["hand-second"],
  ["hand-minute"],
  ["hand-hour"],
  ["dial", "marks-bars", "marks-latin", "marks-urdu"],
  ["hour-wheel", "minute-wheel", "cannon"],
  ["plate"],
];

/** Parts that need another material than the rest of their kind. */
const OWN: Record<string, string> = {
  "hairspring blue": "hairspring",
  "back engraved": "engraved-back",
};

const NAME = { x: 6.55, y: -4.35, width: 9.4, height: 2.35 };

/** Loads the packed model. Some hosts unpack .gz files on the way, others don't. */
async function download(url: string) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`No model at ${url} (${answer.status})`);
  const data = await answer.arrayBuffer();
  const [a, b] = new Uint8Array(data, 0, 2);
  if (a !== 0x1f || b !== 0x8b) return data;
  const unpacked = new Blob([data])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Response(unpacked).arrayBuffer();
}

/** glTF stores small whole numbers to save space. Back to millimetres. */
function unpack(mesh: Mesh, pivot: Vector3) {
  mesh.updateWorldMatrix(true, false);
  const from = mesh.geometry.getAttribute("position");
  const p = new Vector3();
  const out = new Float32Array(from.count * 3);
  for (let i = 0; i < from.count; i++) {
    p.fromBufferAttribute(from, i).applyMatrix4(mesh.matrixWorld).sub(pivot);
    p.toArray(out, i * 3);
  }
  const geometry: BufferGeometry = mesh.geometry;
  geometry.setAttribute("position", new BufferAttribute(out, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

export class Watch {
  readonly root = new Group();
  readonly materials: Materials = createMaterials();
  /** The rotor hangs freely: the stage moves it with gravity. */
  rotor = 0;

  private parts = new Map<string, Object3D>();
  private middle = new Map<string, Vector3>();
  private name: Mesh<PlaneGeometry, MeshPhysicalMaterial>;
  private paper = document.createElement("canvas");
  private marks = "marks-bars";

  static async load(url: string) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const file = await loader.parseAsync(await download(url), "");
    return new Watch(file.scene);
  }

  private constructor(model: Object3D) {
    for (const node of [...model.children]) {
      const [x = 0, y = 0] = (node.userData.at as number[] | undefined) ?? [];
      const pivot = new Vector3(x, y, 0);
      const part = new Group();
      part.name = node.name;
      node.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const kind = (o.material as MeshPhysicalMaterial).name;
        const look = OWN[`${node.name} ${kind}`] ?? kind;
        const mesh = new Mesh(unpack(o, pivot), this.materials[look]);
        mesh.userData.look = look;
        const glass = kind === "glass";
        mesh.castShadow = !glass && kind !== "print" && kind !== "engraved";
        mesh.receiveShadow = !glass && kind !== "leather" && kind !== "stitch";
        if (glass) mesh.renderOrder = 2;
        part.add(mesh);
      });
      part.position.copy(pivot);
      this.parts.set(node.name, part);
      this.middle.set(node.name, pivot);
      this.root.add(part);
    }

    this.paper.width = 1504;
    this.paper.height = 376;
    const map = new CanvasTexture(this.paper);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    this.name = new Mesh(
      new PlaneGeometry(NAME.width, NAME.height),
      new MeshPhysicalMaterial({
        map,
        transparent: true,
        roughness: 0.7,
        depthWrite: false,
      }),
    );
    this.name.position.set(NAME.x, NAME.y, 0.862);
    this.name.receiveShadow = true;
    this.parts.get("dial")?.add(this.name);
  }

  part(name: string) {
    return this.parts.get(name);
  }

  turn(angles: Angles) {
    for (const [part, wheel] of Object.entries(TURNS)) {
      const object = this.parts.get(part);
      if (object) object.rotation.z = MathUtils.degToRad(angles[wheel]);
    }
    shared.twist.value = MathUtils.degToRad(angles.balance);
    const rotor = this.parts.get("rotor");
    if (rotor) rotor.rotation.z = this.rotor;
  }

  /**
   * `amount`: 0 is a closed watch, 1 is every part on its own.
   * `bare`: 0.5 has no glass and no hands, 1 has nothing left in front of the wheels.
   */
  open(amount: number, bare: number) {
    shared.apart.value = Math.max(
      MathUtils.smoothstep(amount, 0, 0.35),
      bare * 0.6,
    );
    for (const [name, part] of this.parts) {
      part.position.z = (FLIGHT[name] ?? 0) * amount;
    }
    COVERS.forEach((names, i) => {
      const start = i < 5 ? i * 0.04 : 0.5 + (i - 5) * 0.08;
      const away = MathUtils.smoothstep(bare, start, start + 0.34);
      for (const name of names) {
        const part = this.parts.get(name);
        if (!part) continue;
        part.visible =
          away < 1 && (!name.startsWith("marks") || name === this.marks);
        part.position.x = this.middle.get(name)!.x + away * 74;
        part.position.y = this.middle.get(name)!.y + away * 26;
        part.position.z += Math.sin(away * Math.PI) * 9 + away * (9 - i);
      }
    });
    // glass in front of the dial has a coating, glass on its own should be seen
    this.materials.glass.envMapIntensity = 1 + 7 * amount;
    const gone = MathUtils.smoothstep(amount, 0, 0.16);
    for (const [name, side] of [
      ["strap-short", 1],
      ["strap-long", -1],
    ] as const) {
      const strap = this.parts.get(name);
      if (!strap) continue;
      strap.visible = gone < 1;
      strap.position.set(0, side * gone * 46, -gone * 12);
    }
  }

  /** Lights up one wheel, or none. */
  light(name: string | null) {
    for (const [other, part] of this.parts) {
      for (const mesh of part.children) {
        if (!(mesh instanceof Mesh)) continue;
        const look = mesh.userData.look as string | undefined;
        if (!look) continue; // the visitor's name
        const lit = other === name && `${look}-lit` in this.materials;
        mesh.material = this.materials[lit ? `${look}-lit` : look];
      }
    }
  }

  wear(options: Options) {
    paint(this.materials, options);
    this.marks = `marks-${options.marks}`;
    this.write(options.name, DIALS[options.dial].print);
  }

  /** Prints the visitor's name on the dial, in any language. */
  private write(name: string, colour: string) {
    const pen = this.paper.getContext("2d");
    if (!pen) return;
    const { width, height } = this.paper;
    pen.clearRect(0, 0, width, height);
    this.name.visible = name.trim() !== "";
    if (!this.name.visible) return;
    pen.fillStyle = colour;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    let size = 208;
    const font = () => {
      pen.font = `500 ${size}px "Jost Variable", "Noto Nastaliq Urdu", system-ui, sans-serif`;
    };
    font();
    const wide = pen.measureText(name).width;
    if (wide > width * 0.96) {
      size *= (width * 0.96) / wide;
      font();
    }
    pen.fillText(name, width / 2, height / 2);
    this.name.material.map!.needsUpdate = true;
  }
}
