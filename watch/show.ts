import { MathUtils } from "three";
import { BEATS_PER_SECOND, secondsToday } from "./movement";
import type { Stage } from "./stage";
import { type Layout, sceneAt, STEPS } from "./story";

const DESIGN = STEPS.indexOf("design");

export type Frame = {
  place: number;
  layout: Layout;
  /** Seconds since midnight, as shown by the watch. */
  time: number;
  width: number;
  height: number;
};

type Listener = (frame: Frame) => void;

/**
 * Runs the show: reads how far the visitor has scrolled, moves the watch
 * there, and draws a new picture for every frame of the screen.
 */
export class Show {
  private hearing?: (beat: number) => void;
  private listeners = new Set<Listener>();
  private stops: { from: number; to: number }[] = [];
  private place = 0;
  private width = 1;
  private height = 1;
  private density = 1;
  /** A new size empties the canvas, so it waits until the next picture is drawn. */
  private resized = false;
  private before = 0;
  private request = 0;
  private slow = 0;
  private frames = 0;
  private beat = 0;
  private held?: { id: number; x: number; y: number };
  private momentum = 0;
  private lastTouch = -1e9;
  private cleanUp = new AbortController();
  private calm = matchMedia("(prefers-reduced-motion: reduce)");
  private watcher: ResizeObserver;

  constructor(
    readonly stage: Stage,
    private canvas: HTMLCanvasElement,
    /** One element of the page for every step of the story, in the same order. */
    private steps: HTMLElement[],
  ) {
    const on = { signal: this.cleanUp.signal, passive: true } as const;
    addEventListener("resize", () => this.measure(), on);
    addEventListener("pointermove", (e) => this.move(e), on);
    addEventListener("pointerup", () => (this.held = undefined), on);
    addEventListener("pointercancel", () => (this.held = undefined), on);
    canvas.addEventListener("pointerdown", (e) => this.grab(e), on);
    document.addEventListener("visibilitychange", () => this.wake(), on);
    this.watcher = new ResizeObserver(() => this.measure());
    this.watcher.observe(document.body);
    this.measure();
    this.place = this.target();
    this.wake();
  }

  listen(listener: Listener) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  /** 1 is real time, 0.01 is a hundred times slower. */
  setSpeed(speed: number) {
    this.stage.speed = speed;
  }

  /** Calls the listener on every beat of the watch. */
  hear(listener?: (beat: number) => void) {
    this.hearing = listener;
  }

  stop() {
    cancelAnimationFrame(this.request);
    this.cleanUp.abort();
    this.watcher.disconnect();
    this.listeners.clear();
  }

  /** The same rule as the `wide` variant in globals.css. */
  private get layout(): Layout {
    return this.width / this.height >= 0.95 ? "wide" : "tall";
  }

  private measure() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const half = innerHeight / 2;
    this.stops = this.steps.map((step) => {
      const box = step.getBoundingClientRect();
      const top = box.top + scrollY;
      const rest = Math.min(half, box.height / 2);
      return { from: top + rest, to: top + box.height - rest };
    });
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    // big screens get fewer pixels per point, so that every frame stays quick
    const most = Math.sqrt(5.2e6 / Math.max(width * height, 1));
    this.density = Math.min(devicePixelRatio, 2, most);
    this.resized = true;
  }

  /** Turns the scroll position into a place in the story: 2 is the third step. */
  private target() {
    const middle = scrollY + innerHeight / 2;
    for (let i = this.stops.length - 1; i >= 0; i--) {
      const { from, to } = this.stops[i];
      if (middle < from) continue;
      const next = this.stops[i + 1];
      return next
        ? i + MathUtils.clamp((middle - to) / (next.from - to), 0, 1)
        : i;
    }
    return 0;
  }

  private move(e: PointerEvent) {
    if (e.pointerType === "mouse") {
      this.stage.pointer.x = (e.clientX / innerWidth) * 2 - 1;
      this.stage.pointer.y = (e.clientY / innerHeight) * 2 - 1;
      this.lastTouch = performance.now();
    }
    if (!this.held || this.held.id !== e.pointerId) return;
    const spin = this.stage.spin;
    const by = (e.clientX - this.held.x) * 0.45;
    spin.y += by;
    spin.x = MathUtils.clamp(spin.x + (e.clientY - this.held.y) * 0.3, -50, 50);
    this.momentum = MathUtils.clamp(by, -6, 6);
    this.held = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }

  private grab(e: PointerEvent) {
    this.held = { id: e.pointerId, x: e.clientX, y: e.clientY };
    this.momentum = 0;
  }

  private wake() {
    cancelAnimationFrame(this.request);
    if (document.hidden) return;
    this.before = performance.now();
    this.request = requestAnimationFrame(this.next);
  }

  private next = (now: number) => {
    this.request = requestAnimationFrame(this.next);
    const passed = MathUtils.clamp((now - this.before) / 1000, 0, 0.1);
    this.before = now;
    this.keepQuick(passed);
    if (this.resized) {
      this.stage.resize(this.width, this.height, this.density);
      this.resized = false;
    }
    this.step(passed, now);
  };

  /** One frame. */
  step(passed: number, now: number) {
    const { stage } = this;
    const target = this.target();
    this.place = this.calm.matches
      ? target
      : target + (this.place - target) * Math.exp(-passed * 7);
    if (Math.abs(this.place - target) < 0.0004) this.place = target;

    // without a mouse the watch moves a little by itself, so the light plays on it
    if (now - this.lastTouch > 4000 && !this.calm.matches) {
      stage.pointer.x = Math.sin(now / 2600) * 0.75;
      stage.pointer.y = Math.sin(now / 3700) * 0.45;
    }
    this.settle(passed);
    stage.advance(passed, secondsToday(new Date()));

    const beat = Math.round(stage.time * BEATS_PER_SECOND);
    if (beat !== this.beat) this.hearing?.(beat);
    this.beat = beat;

    const { shot, frame } = sceneAt(this.place, this.layout);
    stage.draw(shot, frame);
    const info: Frame = {
      place: this.place,
      layout: this.layout,
      time: stage.time,
      width: this.width,
      height: this.height,
    };
    for (const listener of this.listeners) listener(info);
  }

  /** After dragging: the watch keeps its turn while you design, and turns back in the story. */
  private settle(passed: number) {
    if (this.held) {
      // whoever stops before letting go doesn't want it to spin on
      this.momentum *= Math.exp(-passed * 14);
      return;
    }
    const { spin } = this.stage;
    spin.y += this.momentum;
    this.momentum *= Math.exp(-passed * 4);
    if (Math.abs(this.place - DESIGN) < 0.3) return;
    spin.y = MathUtils.euclideanModulo(spin.y + 180, 360) - 180;
    const back = Math.exp(-passed * 2.6);
    spin.x *= back;
    spin.y *= back;
  }

  /** On slow devices the picture gets fewer pixels until it runs smoothly. */
  private keepQuick(passed: number) {
    this.frames++;
    if (this.frames < 20) return;
    this.slow = this.slow * 0.95 + passed * 0.05;
    if (this.slow > 0.026 && this.frames > 70 && this.density > 0.8) {
      this.density = Math.max(this.density * 0.8, 0.8);
      this.resized = true;
      this.frames = 20;
      this.slow = 0;
    }
  }
}
