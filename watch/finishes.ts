import {
  type IUniform,
  type MeshPhysicalMaterial,
  type WebGLProgramParametersWithUniforms,
} from "three";

/**
 * Watchmakers decorate metal with brushes and small grinding stones. Each
 * pattern below is calculated in the shader for every pixel, so there are no
 * pictures to download and the metal stays sharp however close you go.
 */
export type Finish =
  | "sunburst" // brushed from the middle outwards: the dial
  | "circular" // brushed round and round: wheels
  | "brushed" // straight lines: the case
  | "stripes" // wide waves: the bridges ("Geneva stripes")
  | "pearls" // small overlapping circles: the main plate ("perlage")
  | "snail" // a turning spiral: winding wheels
  | "leather"
  | "none";

/** Numbers that all materials share. */
export const shared: Record<"apart" | "twist", IUniform<number>> = {
  /** 0: the watch is closed, 1: all parts float on their own. */
  apart: { value: 0 },
  /** The angle of the balance, for the hairspring. */
  twist: { value: 0 },
};

const VERTEX_HEAD = /* glsl */ `
attribute vec2 _shade;
varying vec2 vShade;
varying vec3 vPart;
varying vec3 vPartNormal;
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float apart;
uniform mat3 normalMatrix;
varying vec2 vShade;
varying vec3 vPart;
varying vec3 vPartNormal;

float hash1(float n) { return fract(sin(n) * 43758.5453); }
vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
float line1(float x) {
  float i = floor(x), f = fract(x);
  return mix(hash1(i), hash1(i + 1.0), f * f * (3.0 - 2.0 * f));
}
/** Fine scratches of a brush. They fade out before they get smaller than a pixel. */
float scratches(float x) {
  float w = fwidth(x);
  float a = (line1(x) - 0.5) * (1.0 - smoothstep(0.35, 1.1, w));
  float b = (line1(x * 0.23 + 7.0) - 0.5) * (1.0 - smoothstep(0.35, 1.1, w * 0.23));
  float c = (line1(x * 0.05 + 3.0) - 0.5) * (1.0 - smoothstep(0.35, 1.1, w * 0.05));
  return a * 0.5 + b * 0.8 + c * 0.5;
}
/** Cells like the skin of leather: distance to the nearest and to the second. */
float cells(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 r = g + 0.15 + 0.7 * hash2(i + g) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return sqrt(d2) - sqrt(d1);
}
vec3 bump(vec3 n, float h) {
  vec3 x = dFdx(-vViewPosition), y = dFdy(-vViewPosition);
  vec3 r1 = cross(y, n), r2 = cross(n, x);
  float det = dot(x, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g);
}
`;

/** `across`: the direction in which light is spread. `tilt`: how the metal leans. */
const PATTERN: Record<Finish, string> = {
  none: ``,
  sunburst: /* glsl */ `
    float r = length(vPart.xy);
    across = vec3(-vPart.y, vPart.x, 0.0) / max(r, 0.001);
    float s = scratches(atan(vPart.y, vPart.x) * 620.0);
    tilt = across * s * 0.075;
    shine += s * 0.05;
  `,
  circular: /* glsl */ `
    float r = length(vPart.xy);
    across = vec3(vPart.xy, 0.0) / max(r, 0.001);
    float s = scratches(r * 34.0);
    tilt = across * s * 0.09;
  `,
  snail: /* glsl */ `
    float r = length(vPart.xy);
    float a = atan(vPart.y, vPart.x);
    vec2 u = vPart.xy / max(r, 0.001);
    float c = 0.78, k = 0.62;
    across = vec3(u.x * c - u.y * k, u.x * k + u.y * c, 0.0);
    tilt = across * scratches((r * 2.2 + a * 1.2) * 14.0) * 0.12;
  `,
  brushed: /* glsl */ `
    bool flatSide = abs(vPartNormal.z) > 0.55;
    across = flatSide ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
    float s = scratches((flatSide ? vPart.x : vPart.z) * 30.0);
    tilt = across * s * 0.1;
    shine += s * 0.06;
  `,
  stripes: /* glsl */ `
    vec2 way = vec2(0.819, 0.574);
    float u = dot(vPart.xy, way) / 2.3;
    float f = fract(u);
    float edge = smoothstep(0.0, 0.05, f) * smoothstep(1.0, 0.95, f);
    across = vec3(way, 0.0);
    float s = scratches(dot(vPart.xy, vec2(-way.y, way.x)) * 3.0 + f * f * 9.0 + floor(u) * 17.0);
    tilt = across * ((f - 0.5) * 0.34 * edge + s * 0.05);
  `,
  pearls: /* glsl */ `
    vec2 q = vPart.xy / 0.62;
    vec2 mid = vec2(0.0);
    float best = -1e6;
    for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++) {
      vec2 g = floor(q) + vec2(float(i), float(j));
      vec2 c = g + vec2(0.5 * mod(g.y, 2.0), 0.0);
      float order = g.x + g.y * 100.0;
      if (length(q - c) < 0.82 && order > best) { best = order; mid = c; }
    }
    vec2 d = q - mid;
    float r = length(d);
    across = vec3(d / max(r, 0.001), 0.0);
    // too far away to see single circles: turn the pattern off
    even = smoothstep(0.12, 0.42, fwidth(q.x) + fwidth(q.y));
    float rings = sin(r * 30.0) * 0.035 * (1.0 - smoothstep(0.02, 0.09, fwidth(r)));
    tilt = across * (rings + 0.07 * r) * (1.0 - even);
  `,
  leather: /* glsl */ `
    vec2 q = vec2(vPart.x, abs(vPartNormal.z) > abs(vPartNormal.y) ? vPart.y : vPart.z);
    q += 0.18 * vec2(sin(q.y * 2.1), sin(q.x * 1.7));
    float grain = smoothstep(0.0, 0.5, cells(q * 2.3)) * 0.034 + smoothstep(0.0, 0.4, cells(q * 5.1 + 5.0)) * 0.012;
    grain *= 1.0 - smoothstep(0.3, 1.2, fwidth(q.x * 2.3) + fwidth(q.y * 2.3));
    height = grain;
    diffuseColor.rgb *= 0.93 + 1.9 * grain;
  `,
};

type Options = {
  finish?: Finish;
  /** The hairspring gets tighter and wider with the balance. */
  breathing?: boolean;
  /** How dark the soft shadows are. */
  shadow?: number;
  /** How strongly the lamp itself is mirrored. */
  lamp?: number;
  /** Clear glass: only its reflections cover what is behind it. */
  clear?: boolean;
};

/** Adds a finish and the soft shadows of the model to a normal material. */
export function decorate(
  material: MeshPhysicalMaterial,
  {
    finish = "none",
    breathing = false,
    shadow = 1,
    lamp = 0.7,
    clear = false,
  }: Options = {},
) {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.apart = shared.apart;
    shader.uniforms.twist = shared.twist;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\n${VERTEX_HEAD}\nuniform float twist;`,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        vPart = position;
        vPartNormal = normal;
        vShade = _shade;
        ${
          breathing
            ? /* glsl */ `
        // The inner end turns with the balance, the outer end stands still.
        float away = clamp((length(position.xy) - 0.62) / 2.1, 0.0, 1.0);
        float a = twist * (1.0 - away);
        transformed.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * transformed.xy;`
            : ""
        }`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `#include <normal_fragment_maps>
        vec3 across = vec3(1.0, 0.0, 0.0);
        vec3 tilt = vec3(0.0);
        float height = 0.0;
        float shine = 0.0;
        float even = 0.0;
        { ${PATTERN[finish]} }
        ${finish === "leather" ? "normal = bump(normal, height);" : "normal = normalize(normal + normalMatrix * tilt);"}
        roughnessFactor = clamp(roughnessFactor + shine, 0.03, 1.0);`,
      )
      .replace(
        "#include <lights_physical_fragment>",
        /* glsl */ `#include <lights_physical_fragment>
        #ifdef USE_ANISOTROPY
          vec3 side = normalMatrix * across;
          side = normalize(side - normal * dot(side, normal));
          material.anisotropyT = side;
          material.anisotropyB = cross(normal, side);
          material.anisotropy *= 1.0 - even;
          material.alphaT = mix(material.alphaT, pow2(material.roughness), even);
        #endif`,
      )
      .replace(
        "#include <aomap_fragment>",
        /* glsl */ `#include <aomap_fragment>
        float open = mix(vShade.x, vShade.y, apart);
        open = mix(1.0, open, ${shadow.toFixed(2)});
        #if NUM_DIR_LIGHTS > 0 && defined(USE_SHADOWMAP)
          // Metal shows no shadow by itself, because it only mirrors the room.
          // So what stands between the lamp and the metal also darkens the mirror.
          float lit = directLight.color.g / max(directionalLights[0].color.g, 0.0001);
          float faces = smoothstep(0.05, 0.35, dot(normal, directionalLights[0].direction));
          open *= mix(1.0, mix(0.5, 1.0, lit), faces);
        #endif
        reflectedLight.indirectDiffuse *= open;
        reflectedLight.indirectSpecular *= mix(open, 1.0, 0.06);
        reflectedLight.directSpecular *= ${lamp.toFixed(2)} * smoothstep(0.0, 0.4, open);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= open;
          clearcoatSpecularDirect *= 0.06;
        #endif`,
      )
      .replace(
        "#include <dithering_fragment>",
        clear
          ? /* glsl */ `#include <dithering_fragment>
        gl_FragColor.a = max(max(gl_FragColor.r, gl_FragColor.g), gl_FragColor.b);`
          : "#include <dithering_fragment>",
      );
  };
  material.customProgramCacheKey = () =>
    `${finish}-${breathing}-${shadow}-${lamp}-${clear}`;
  return material;
}
