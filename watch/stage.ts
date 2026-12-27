import {
  ACESFilmicToneMapping,
  Color,
  type DirectionalLight,
  Euler,
  Group,
  MathUtils,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  type WebGLRenderTarget,
} from "three";
import { DIALS, type Options } from "../lib/options";
import { movementAt, secondsToday } from "./movement";
import { focusShadow, keyLight, photographStudio } from "./studio";
import { Watch } from "./watch";

/** How the watch stands in the picture. Angles in degrees, sizes in millimetres. */
export type Shot = {
  /** Turns the watch: up/down, left/right, like a clock hand. */
  turn: [number, number, number];
  /** The point of the watch that is in the middle. */
  focus: [number, number, number];
  /** What has to fit into the free part of the screen. */
  size: [number, number];
  /** 0: closed, 1: all parts on their own. */
  apart: number;
  /** 0.5: glass and hands are gone, 1: nothing left in front of the wheels. */
  bare: number;
};

/** The part of the screen that is free for the watch, from 0 to 1. */
export type Frame = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

const LENS = 22;

export class Stage {
  readonly camera = new PerspectiveCamera(LENS, 1, 20, 900);
  readonly scene = new Scene();
  readonly renderer: WebGLRenderer;
  /** 1 is real time. 0.02 is fifty times slower. */
  speed = 1;
  /** Where the visitor's pointer is, from -1 to 1. */
  pointer = { x: 0, y: 0 };
  /** Extra turn from dragging, in degrees. */
  spin = { x: 0, y: 0 };

  private watch: Watch;
  private holder = new Group();
  private lamp: DirectionalLight = keyLight();
  private studio?: WebGLRenderTarget;
  private wall = "";
  private clock = 0;
  private swing = 0;
  private lean = { x: 0, y: 0 };

  constructor(canvas: HTMLCanvasElement, watch: Watch) {
    this.watch = watch;
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.holder.add(watch.root);
    this.scene.add(this.holder, this.lamp, this.lamp.target);
    this.clock = secondsToday(new Date());
  }

  resize(width: number, height: number, density: number) {
    this.renderer.setPixelRatio(density);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  wear(options: Options) {
    this.watch.wear(options);
    const dial = DIALS[options.dial];
    if (dial.wall === this.wall) return;
    this.wall = dial.wall;
    this.studio?.dispose();
    const mirrored = "mirrors" in dial ? dial.mirrors : dial.wall;
    this.studio = photographStudio(this.renderer, new Color(mirrored));
    this.scene.environment = this.studio.texture;
  }

  /** Lights up one wheel, or none. */
  light(part: string | null) {
    this.watch.light(part);
  }

  /** The time that the watch shows, in seconds since midnight. */
  get time() {
    return this.clock;
  }

  set time(seconds: number) {
    this.clock = seconds;
  }

  /** Moves everything on by `passed` seconds. */
  advance(passed: number, now = secondsToday(new Date())) {
    this.clock += passed * this.speed;
    if (this.speed === 1) {
      // after slow motion the watch runs back to the right time
      const late = now - this.clock;
      this.clock +=
        Math.abs(late) < 0.02 ? late : late * (1 - Math.exp(-passed * 3.2));
    }
    this.weigh(passed);
    const ease = 1 - Math.exp(-passed * 4);
    this.lean.x += (this.pointer.x - this.lean.x) * ease;
    this.lean.y += (this.pointer.y - this.lean.y) * ease;
  }

  /** The rotor is a weight on a pin: it falls to the lowest point and swings. */
  private weigh(passed: number) {
    const down = new Vector3(0, -1, 0).applyQuaternion(
      this.holder.quaternion.clone().invert(),
    );
    const target = Math.atan2(down.x, -down.y);
    const pull = Math.hypot(down.x, down.y);
    const steps = Math.min(Math.ceil(passed / 0.008), 12);
    const h = Math.min(passed, 0.1) / Math.max(steps, 1);
    for (let i = 0; i < steps; i++) {
      const away = this.watch.rotor - target;
      this.swing += (-Math.sin(away) * 46 * pull - this.swing * 1.5) * h;
      this.watch.rotor += this.swing * h;
    }
  }

  /** Places the watch for a shot and draws one picture. */
  draw(shot: Shot, frame: Frame) {
    const { width, height } = this.renderer.domElement;
    this.watch.open(shot.apart, shot.bare);
    this.watch.turn(movementAt(this.clock));

    const [x, y, z] = shot.turn;
    const calm = 1 - shot.apart * 0.5;
    this.holder.quaternion.setFromEuler(
      new Euler(
        MathUtils.degToRad(x + this.spin.x + this.lean.y * 5 * calm),
        MathUtils.degToRad(y + this.spin.y + this.lean.x * 8 * calm),
        MathUtils.degToRad(z),
        "XYZ",
      ),
    );
    const focus = new Vector3(...shot.focus).applyQuaternion(
      this.holder.quaternion,
    );
    this.holder.position.copy(focus).negate();

    const wide = (frame.right - frame.left) * width;
    const tall = (frame.bottom - frame.top) * height;
    const pixels = Math.min(wide / shot.size[0], tall / shot.size[1]);
    const distance =
      height / (2 * Math.tan(MathUtils.degToRad(LENS / 2)) * pixels);
    this.camera.position.set(0, 0, distance);
    this.camera.near = Math.max(distance - 110, 4);
    this.camera.far = distance + 160;
    const cx = ((frame.left + frame.right) / 2) * width;
    const cy = ((frame.top + frame.bottom) / 2) * height;
    this.camera.setViewOffset(
      width,
      height,
      width / 2 - cx,
      height / 2 - cy,
      width,
      height,
    );

    const reach = Math.max(...shot.size) * 0.62;
    focusShadow(
      this.lamp,
      MathUtils.lerp(MathUtils.clamp(reach, 9, 36), 78, shot.apart),
    );

    this.scene.environmentRotation.set(
      this.lean.y * 0.16,
      this.lean.x * 0.34,
      0,
    );
    this.renderer.render(this.scene, this.camera);
  }

  /** Where a point of a part is on the screen, from 0 to 1. */
  locate(part: string, point: [number, number, number]) {
    const object = this.watch.part(part);
    if (!object) return null;
    const p = new Vector3(...point).add(object.position);
    p.applyMatrix4(this.watch.root.matrixWorld).project(this.camera);
    return { x: p.x / 2 + 0.5, y: 0.5 - p.y / 2 };
  }

  /** A picture of the watch without the page around it. */
  async photo(shot: Shot, width: number, height: number) {
    const { x, y } = this.renderer.getSize(new Vector2());
    const density = this.renderer.getPixelRatio();
    const lean = this.lean;
    this.lean = { x: 0, y: 0 };
    this.resize(width, height, 1);
    this.draw(shot, { left: 0.04, top: 0.04, right: 0.96, bottom: 0.96 });
    const picture = await createImageBitmap(this.renderer.domElement);
    this.lean = lean;
    this.resize(x, y, density);
    return picture;
  }

  dispose() {
    this.studio?.dispose();
    this.renderer.dispose();
  }
}
