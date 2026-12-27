import {
  BackSide,
  BoxGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type WebGLRenderer,
} from "three";

/** A lamp of the photo studio: a white panel with soft borders. */
type Lamp = {
  size: [number, number];
  at: [number, number, number];
  power: number;
  tint?: string;
};

const LAMPS: Lamp[] = [
  { size: [9, 5], at: [-3, 9.5, 4], power: 8, tint: "#fff6ea" }, // big one above
  { size: [1.6, 12], at: [-10, 0, 3], power: 8, tint: "#eef4ff" }, // long one left
  { size: [1.1, 10], at: [10, 1, 2], power: 6, tint: "#fff3e2" }, // long one right
  { size: [6, 1.4], at: [2, -9, 5], power: 2.2 }, // low one in front
  { size: [7, 8], at: [-10, 1.5, -5], power: 1.5 }, // two at the sides, for parts seen from the side
  { size: [6, 8], at: [10, 1.5, -5], power: 1.3 },
  { size: [14, 8], at: [0, 10, -7], power: 1.3 }, // above and behind, for parts seen from below
  { size: [4, 4], at: [5, 5, -9], power: 4 }, // two behind, for the edges
  { size: [8, 2], at: [-3, -6, -9], power: 3 },
];

function panel({ size, power, tint = "#ffffff" }: Lamp) {
  return new Mesh(
    new PlaneGeometry(...size),
    new ShaderMaterial({
      side: DoubleSide,
      transparent: true,
      uniforms: { color: { value: new Color(tint).multiplyScalar(power) } },
      vertexShader: `varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 p; uniform vec3 color; void main() {
        vec2 e = smoothstep(vec2(1.0), vec2(0.72), abs(p));
        gl_FragColor = vec4(color * mix(0.55, 1.0, 1.0 - dot(p, p) * 0.5), e.x * e.y);
      }`,
    }),
  );
}

/**
 * Builds a small photo studio around the watch and keeps what it reflects.
 * `wall` is the colour of the room, so the metal picks up the page's colour.
 */
export function photographStudio(renderer: WebGLRenderer, wall: Color) {
  const room = new Scene();
  const base = wall.clone().multiplyScalar(0.9);
  room.add(
    new Mesh(
      new SphereGeometry(20, 32, 24),
      new ShaderMaterial({
        side: BackSide,
        uniforms: { wall: { value: base } },
        vertexShader: `varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec3 p; uniform vec3 wall; void main() {
          vec3 d = normalize(p);
          float up = smoothstep(-0.9, 0.9, d.y);
          // a big white cloth hangs behind the camera, brighter towards the top
          float cloth = pow(max(dot(d, normalize(vec3(-0.12, 0.42, 0.9))), 0.0), 2.6);
          gl_FragColor = vec4(wall * mix(0.15, 1.2, up) + vec3(1.0, 0.985, 0.96) * cloth * 1.05, 1.0);
        }`,
      }),
    ),
  );
  for (const lamp of LAMPS) {
    const mesh = panel(lamp);
    mesh.position.set(...lamp.at);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  }
  // black flags give polished metal its dark lines
  for (const [x, y, z, w, h] of [
    [-6.5, 2, 7, 0.9, 7],
    [6.5, -2, 7, 1.2, 8],
    [0, 12, -1, 12, 1],
  ]) {
    const flag = new Mesh(
      new BoxGeometry(w, h, 0.1),
      new MeshBasicMaterial({ color: "#050505" }),
    );
    flag.position.set(x, y, z);
    flag.lookAt(0, 0, 0);
    room.add(flag);
  }

  const camera = new PMREMGenerator(renderer);
  const picture = camera.fromScene(room, 0.012, 0.1, 60, { size: 512 });
  camera.dispose();
  room.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  return picture;
}

/** The one lamp that throws hard shadows, for example from the hands on the dial. */
export function keyLight() {
  const light = new DirectionalLight("#fff4e6", 1.35);
  light.position.set(-34, 52, 78);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.radius = 3;
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.05;
  light.shadow.camera.near = 10;
  light.shadow.camera.far = 220;
  return light;
}

/** Shadows are sharpest when the shadow picture is no bigger than the shot. */
export function focusShadow(light: DirectionalLight, size: number) {
  const camera = light.shadow.camera;
  if (Math.abs(camera.right - size) < 0.05) return;
  camera.left = camera.bottom = -size;
  camera.right = camera.top = size;
  camera.updateProjectionMatrix();
}
