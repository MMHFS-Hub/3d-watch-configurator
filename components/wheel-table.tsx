"use client";

import type { Show } from "@/watch/show";

const WHEELS = [
  { part: "barrel", name: "Spring barrel", speed: "one turn in 8 hours" },
  { part: "centre", name: "Centre wheel", speed: "one turn an hour" },
  { part: "third", name: "Third wheel", speed: "one turn in 7½ minutes" },
  { part: "fourth", name: "Fourth wheel", speed: "one turn a minute" },
  { part: "escape", name: "Escape wheel", speed: "one turn in 5 seconds" },
  { part: "balance", name: "Balance", speed: "4 swings a second" },
];

/** The wheels and their speeds. Pointing at a row lights the wheel up. */
export function WheelTable({ show }: { show: Show | null }) {
  const light = (part: string | null) => show?.stage.light(part);
  return (
    <ul
      className="pointer-events-auto mt-5 max-w-md wide:mt-7 border-t border-line text-[1.0625rem]"
      onPointerLeave={() => light(null)}
    >
      {WHEELS.map(({ part, name, speed }) => (
        <li key={part}>
          <button
            type="button"
            className="flex w-full items-baseline justify-between gap-4 border-b border-line py-1.5 text-left hover:border-ink wide:py-2.5"
            onPointerEnter={() => light(part)}
            onFocus={() => light(part)}
            onBlur={() => light(null)}
            onClick={() => light(part)}
          >
            <span>{name}</span>
            <span className="text-soft">{speed}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
