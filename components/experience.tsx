"use client";

import {
  type CSSProperties,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { DIALS, fromQuery, type Options, START, toQuery } from "@/lib/options";
import type { Show } from "@/watch/show";
import { STEPS, STORY } from "@/watch/story";
import type { Tick } from "@/watch/tick";
import { Clock } from "./clock";
import { Designer } from "./designer";
import { PartLabels } from "./part-labels";
import { SpeedControl } from "./speed-control";
import { Step } from "./step";
import { WheelTable } from "./wheel-table";
import { Wordmark } from "./wordmark";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const CODE = "https://github.com/MMHFS-Hub/3d-watch-configurator";
const FIVERR = "https://www.fiverr.com/hammadwebexpert";

const DESIGN = STEPS.indexOf("design");

type State = "loading" | "ready" | "failed";

export function Experience() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const story = useRef<HTMLElement>(null);
  const tick = useRef<Tick | null>(null);
  const [show, setShow] = useState<Show | null>(null);
  const [state, setState] = useState<State>("loading");
  const [options, setOptions] = useState<Options>(START);
  const [speed, setSpeed] = useState(1);
  const [sound, setSound] = useState(false);

  useEffect(() => {
    let left = false;
    let running: Show | undefined;
    const design = fromQuery(location.search);

    async function start() {
      // three.js is big, so the page shows its text first and loads the rest after
      const [{ Stage }, { Watch }, { Show }] = await Promise.all([
        import("@/watch/stage"),
        import("@/watch/watch"),
        import("@/watch/show"),
      ]);
      const watch = await Watch.load(`${BASE}/watch.glb.gz`);
      if (left || !canvas.current || !story.current) return;
      const stage = new Stage(canvas.current, watch);
      stage.wear(design);
      const list = [...story.current.children] as HTMLElement[];
      running = new Show(stage, canvas.current, list);
      running.listen(({ place }) => fade(list, place));
      setOptions(design);
      setShow(running);
      setState("ready");
    }

    start().catch((error) => {
      console.error(error);
      if (!left) setState("failed");
    });
    return () => {
      left = true;
      running?.stop();
      running?.stage.dispose();
    };
  }, []);

  const change = useCallback(
    (next: Options) => {
      setOptions(next);
      show?.stage.wear(next);
      history.replaceState(
        null,
        "",
        `${location.pathname}${toQuery(next)}${location.hash}`,
      );
    },
    [show],
  );

  const slow = (value: number) => {
    setSpeed(value);
    show?.setSpeed(value);
  };

  const listen = async (on: boolean) => {
    if (!show) return;
    if (on && !tick.current) {
      const { Tick } = await import("@/watch/tick");
      tick.current = new Tick();
    }
    show.hear(on ? (beat) => tick.current?.play(beat) : undefined);
    await (on ? tick.current?.start() : tick.current?.stop());
    setSound(on);
  };

  const copy = async () => {
    const link = `${location.origin}${location.pathname}${toQuery(options)}#design`;
    try {
      await navigator.clipboard.writeText(link);
      return true;
    } catch {
      return false;
    }
  };

  const save = async () => {
    if (!show) return;
    const { savePicture } = await import("@/watch/picture");
    await savePicture(show.stage, STORY.design.tall.shot, options);
  };

  const { wall, light } = DIALS[options.dial];

  return (
    <div
      className="room overflow-x-clip text-ink"
      style={{ "--wall": wall, "--ink": light } as CSSProperties}
    >
      <a
        href="#design"
        className="button button-main sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-30"
      >
        Go to the designer
      </a>

      <canvas
        ref={canvas}
        role="img"
        aria-label="A mechanical wristwatch in 3D. It shows your time, and its wheels turn."
        className={`fixed inset-0 h-lvh w-full touch-pan-y transition-opacity duration-700 ${state === "ready" ? "opacity-100" : "opacity-0"}`}
      />
      {state !== "ready" && <Poster failed={state === "failed"} />}

      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 bg-linear-to-b from-deep/70 to-transparent pb-10">
        <div className="mx-auto flex max-w-[100rem] items-start justify-between px-6 pt-5 sm:px-10 lg:px-16 lg:pt-8">
          <a
            href="#start"
            className="pointer-events-auto flex items-end gap-3 text-xl leading-none"
          >
            <Wordmark className="h-10" />
            Lamha
          </a>
          <a
            href="#design"
            className="button button-main pointer-events-auto min-h-10 px-4 text-base transition-opacity in-data-designing:pointer-events-none in-data-designing:opacity-0"
          >
            Design yours
          </a>
        </div>
      </header>

      <main ref={story} className="relative z-10">
        <Step
          name="start"
          long="min-h-svh"
          place="veil items-end wide:items-center"
        >
          <div className="max-w-xl wide:w-[42%]">
            <h1>This watch is running right now</h1>
            <p className="mt-5 max-w-md text-soft">
              It is <Clock />, and these wheels are keeping the time. This is
              not a video. Every part is 3D and moves in your browser.
            </p>
            <p className="pointer-events-auto mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
              <a href="#design" className="button button-main">
                Design your own
              </a>
              <a href="#apart" className="text-link py-1">
                Take it apart
              </a>
            </p>
          </div>
        </Step>

        <Step
          name="apart"
          long="min-h-[230svh]"
          place="items-start max-wide:pt-24 wide:items-end"
        >
          <div className="max-w-md">
            <h2>Take it apart</h2>
            <p className="mt-4 text-soft">
              No bought 3D model. Every part was drawn in code, down to the last
              tooth.
            </p>
          </div>
        </Step>

        <Step name="wheels" place="veil items-end wide:items-center">
          <div className="w-full max-w-md wide:w-[37%]">
            <h2>One spring drives them all</h2>
            <p className="mt-4 text-soft short:hidden">
              Each wheel turns the next one faster. The teeth are counted like
              in a real watch, so the speeds are right.
            </p>
            <WheelTable show={show} />
          </div>
        </Step>

        <Step name="tick" place="veil veil-side items-end wide:items-center">
          <div className="max-w-88 wide:w-[40%]">
            <h2>Eight ticks a second</h2>
            <p className="mt-4 text-soft">
              The steel fork stops the toothed wheel and lets it go again, half
              a tooth at a time. Too fast to see? Slow it down.
            </p>
            <SpeedControl
              speed={speed}
              onSpeed={slow}
              sound={sound}
              onSound={listen}
            />
          </div>
        </Step>

        <Step
          name="back"
          place="veil items-end wide:items-center wide:justify-end"
        >
          <div className="max-w-md wide:w-[42%]">
            <h2>The weight falls like a real one</h2>
            <p className="mt-4 text-soft">
              On your wrist it swings and winds the spring. Drag the watch
              around and see it fall.
            </p>
          </div>
        </Step>

        <Step
          name="design"
          long="min-h-[150svh]"
          place="veil items-end wide:items-center wide:justify-end"
        >
          <div className="w-full max-w-md wide:w-[42%]">
            <h2 className="mb-6 max-wide:sr-only short:mb-4 flat:sr-only">
              Make it yours
            </h2>
            <Designer
              options={options}
              onChange={change}
              onCopy={copy}
              onSave={save}
            />
          </div>
        </Step>

        <Step
          name="end"
          long="min-h-svh"
          place="items-start justify-center pt-24 text-center lg:pt-32"
        >
          <div className="max-w-2xl">
            <h2>Want this for your product?</h2>
            <p className="mx-auto mt-5 max-w-lg text-soft">
              Lamha is an invented brand. The watch and this page are a demo by
              Muhammad Hammad, full stack developer.
            </p>
            <p className="pointer-events-auto mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
              <a href={FIVERR} className="button button-main">
                Message me on Fiverr
              </a>
              <a href={CODE} className="text-link py-1">
                See the code
              </a>
            </p>
          </div>
        </Step>
      </main>

      <PartLabels show={show} />
    </div>
  );
}

/** The text of a step is only there while the watch stands at that step. */
function fade(list: HTMLElement[], place: number) {
  document.body.toggleAttribute(
    "data-designing",
    Math.abs(place - DESIGN) < 0.5,
  );
  list.forEach((step, i) => {
    const text = step.firstElementChild as HTMLElement;
    const near = Math.min(Math.max((0.42 - Math.abs(place - i)) / 0.24, 0), 1);
    text.style.opacity = String(near);
    // still there for the keyboard and for screen readers, but not for clicks
    text.toggleAttribute("data-away", near < 0.3);
  });
}

/** A picture of the watch for the first seconds, and for browsers without 3D. */
function Poster({ failed }: { failed: boolean }) {
  return (
    <div className="fixed inset-0 h-lvh">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${BASE}/poster.webp`}
        alt="Wristwatch with a green dial, a steel case and a tan strap. A crescent-shaped window shows the wheels."
        className="absolute top-[4%] left-0 h-[56%] w-full scale-200 object-contain wide:top-[2%] wide:left-[42%] wide:h-[96%] wide:w-[57%]"
        fetchPriority="high"
      />
      {failed && (
        <p
          role="alert"
          className="absolute inset-x-6 bottom-4 text-center text-soft"
        >
          Your browser can&apos;t show the 3D watch, so this is a picture of it.
        </p>
      )}
    </div>
  );
}
