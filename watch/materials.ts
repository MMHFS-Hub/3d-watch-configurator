import {
  AddEquation,
  Color,
  CustomBlending,
  MeshPhysicalMaterial,
  type MeshPhysicalMaterialParameters,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from "three";
import { DIALS, METALS, STRAPS, type Options } from "../lib/options";
import { decorate, type Finish } from "./finishes";

type Recipe = MeshPhysicalMaterialParameters & {
  finish?: Finish;
  breathing?: boolean;
  shadow?: number;
  lamp?: number;
  clear?: boolean;
};

const metal = (
  color: string,
  roughness: number,
  more: Recipe = {},
): Recipe => ({
  color,
  roughness,
  metalness: 1,
  ...more,
});

const STEEL = "#d3d6d9";
const GILT = "#dcb673";
const ENGRAVED = "#5f431a";

/** One recipe for every material name that model/parts.py uses. */
const RECIPES: Record<string, Recipe> = {
  case: metal(STEEL, 0.09),
  "case-brushed": metal(STEEL, 0.3, { finish: "brushed", anisotropy: 0.72 }),
  holder: metal("#7d8084", 0.36, { finish: "circular", anisotropy: 0.6 }),
  rehaut: metal(STEEL, 0.34, { finish: "sunburst", anisotropy: 0.5 }),

  dial: metal("#0c6a4c", 0.31, {
    finish: "sunburst",
    anisotropy: 0.86,
    clearcoat: 0.55,
    clearcoatRoughness: 0.12,
  }),
  print: { color: "#f3ecd9", roughness: 0.7, metalness: 0, shadow: 0.6 },
  applied: metal(STEEL, 0.13),
  "applied-brushed": metal("#c4c8cc", 0.36),
  second: metal(STEEL, 0.2),

  plate: metal("#b9b5ad", 0.32, { finish: "pearls", anisotropy: 0.42 }),
  "plate-edge": metal("#dcd9d2", 0.12),
  bridge: metal("#a5a39e", 0.27, { finish: "stripes", anisotropy: 0.5 }),
  "bridge-edge": metal("#e2dfd8", 0.09),
  inside: metal("#57585c", 0.42, { finish: "pearls", anisotropy: 0.42 }),
  brass: metal(GILT, 0.27, {
    finish: "circular",
    anisotropy: 0.6,
    shadow: 0.72,
  }),
  balance: metal("#e5be7c", 0.17, { shadow: 0.72 }),
  steel: metal("#c3c8cd", 0.2, { shadow: 0.72 }),
  polished: metal("#dfe3e7", 0.12, { shadow: 0.72 }),
  gold: metal("#e9bd68", 0.14),
  blue: metal("#24489f", 0.2, { shadow: 0.8 }),
  spring: metal("#8496b3", 0.24),
  wind: metal("#cdd0d3", 0.28, { finish: "snail", anisotropy: 0.75 }),
  rotor: metal("#75726d", 0.3, { finish: "circular", anisotropy: 0.66 }),
  "rotor-web": metal("#a9a6a0", 0.3, { finish: "circular", anisotropy: 0.66 }),
  "rotor-edge": metal("#dedbd4", 0.1),
  engraved: metal(ENGRAVED, 0.45, { shadow: 0.4 }),
  ruby: {
    color: "#a50d36",
    roughness: 0.07,
    metalness: 0,
    ior: 1.77,
    emissive: "#5a0218",
    emissiveIntensity: 0.55,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
  },

  leather: {
    color: "#9a5a2c",
    roughness: 0.58,
    metalness: 0,
    finish: "leather",
    specularIntensity: 0.6,
  },
  stitch: { color: "#e8d9bd", roughness: 0.85, metalness: 0 },
  hole: { color: "#120b07", roughness: 0.9, metalness: 0 },

  // Clear glass shows its reflections and nothing else.
  glass: {
    color: "#000000",
    roughness: 0.02,
    metalness: 0,
    ior: 1.34,
    transparent: true,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthWrite: false,
    shadow: 0,
    lamp: 0,
    clear: true,
  },
};

export type Materials = Record<string, MeshPhysicalMaterial>;

function make(name: string, recipe: Recipe) {
  const { finish, breathing, shadow, lamp, clear, ...look } = recipe;
  return decorate(new MeshPhysicalMaterial({ name, ...look }), {
    finish,
    breathing,
    shadow,
    lamp,
    clear,
  });
}

export function createMaterials(): Materials {
  const out: Materials = {};
  for (const [name, recipe] of Object.entries(RECIPES)) {
    out[name] = make(name, recipe);
  }
  for (const name of ["brass", "polished", "balance"]) {
    const glow = { emissive: "#ff9a3c", emissiveIntensity: 0.42 };
    out[`${name}-lit`] = make(`${name}-lit`, { ...RECIPES[name], ...glow });
  }
  out.hairspring = make("hairspring", { ...RECIPES.blue, breathing: true });
  out["engraved-back"] = make("engraved-back", RECIPES.engraved);
  return out;
}

/** Paints the watch in the visitor's colours. */
export function paint(materials: Materials, options: Options) {
  const body = METALS[options.metal].colour;
  const black = options.metal === "black";
  const dial = DIALS[options.dial];
  const strap = STRAPS[options.strap];

  materials.case.color.set(body);
  materials.case.roughness = black ? 0.2 : 0.09;
  materials["case-brushed"].color.set(body);
  materials["case-brushed"].roughness = black ? 0.38 : 0.3;
  materials["engraved-back"].color.set(black ? "#f0c274" : ENGRAVED);

  // hands and marks follow the case, but stay readable on a black watch
  const trim = black ? "#d6d9dc" : body;
  materials.applied.color.set(trim);
  materials["applied-brushed"].color.set(trim).multiplyScalar(0.92);
  materials.second.color.set(options.metal === "bronze" ? "#d9a26d" : trim);

  materials.dial.color.set(dial.dial);
  materials.dial.metalness = dial.lacquer ? 1 : 0;
  materials.dial.roughness = dial.lacquer ? 0.31 : 0.5;
  materials.print.color.set(dial.print);
  materials.rehaut.color
    .copy(new Color(dial.dial))
    .lerp(new Color("#d3d6d9"), dial.lacquer ? 0.12 : 0.3);

  materials.leather.color.set(strap.leather);
  materials.stitch.color.set(strap.thread);
}
