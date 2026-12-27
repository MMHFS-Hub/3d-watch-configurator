"use client";

import { useEffect, useRef } from "react";
import type { Show } from "@/watch/show";
import { STEPS } from "@/watch/story";

type Point = [number, number, number];
type Label = {
  text: string;
  part: string;
  /** Points of the part in millimetres. The line to the name starts there. */
  above?: Point;
  below?: Point;
  /** On a phone, all names stand on the right. */
  beside: Point;
  /** Length of the line above or below, in rem. */
  reach?: number;
};

const LABELS: Label[] = [
  {
    text: "Sapphire glass",
    part: "crystal",
    below: [0, -17.4, 3],
    beside: [17.4, 0, 3],
  },
  { text: "Bezel", part: "bezel", above: [0, 19.2, 2], beside: [19.3, 0, 2] },
  {
    text: "Hands",
    part: "hand-hour",
    below: [0, 0, 1],
    beside: [1, 0, 6],
    reach: 11,
  },
  { text: "Dial", part: "dial", above: [0, 17.2, 0.6], beside: [17.2, 0, 0.6] },
  {
    text: "Main plate",
    part: "plate",
    above: [0, 14.2, -1],
    beside: [14.2, 0, -1],
  },
  { text: "Wheels", part: "balance", below: [0, -4, -3], beside: [12, 5, -2] },
  {
    text: "Bridges",
    part: "bridges",
    above: [0, 13.9, -4],
    beside: [13.9, 0, -4],
  },
  {
    text: "Weight",
    part: "rotor",
    below: [0, -13.4, -6],
    beside: [13.4, -2, -4],
    reach: 6.5,
  },
  { text: "Case", part: "case", above: [11.6, 23.4, -4], beside: [21, -7, -4] },
  {
    text: "Glass back",
    part: "back",
    below: [0, -18.9, -6],
    beside: [18.9, -6, -6],
  },
];

const APART = STEPS.indexOf("apart");

/** Names beside the parts while the watch is open. */
export function PartLabels({ show }: { show: Show | null }) {
  const box = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const list = box.current;
    if (!show || !list) return;
    const items = [...list.children] as HTMLElement[];
    return show.listen(({ place, layout, width, height }) => {
      const near = 1 - Math.abs(place - APART) / 0.16;
      list.style.opacity = String(Math.min(Math.max(near, 0) * 3, 1));
      list.style.visibility = near > 0 ? "visible" : "hidden";
      if (near <= 0) return;
      const tall = layout === "tall";
      LABELS.forEach((label, i) => {
        const point = tall ? label.beside : (label.above ?? label.below)!;
        const at = show.stage.locate(label.part, point);
        if (!at) return;
        items[i].dataset.side = tall
          ? "beside"
          : label.above
            ? "above"
            : "below";
        items[i].style.transform =
          `translate(${at.x * width}px, ${at.y * height}px)`;
        items[i].style.setProperty(
          "--reach",
          tall
            ? `${width * 0.7 - at.x * width}px`
            : `${label.reach ?? 2.75}rem`,
        );
      });
    });
  }, [show]);

  return (
    <ul
      ref={box}
      aria-label="Parts of the watch"
      className="pointer-events-none invisible fixed inset-0 z-10 overflow-clip text-[0.9375rem] leading-none whitespace-nowrap text-ink opacity-0"
    >
      {LABELS.map((label) => (
        <li key={label.part} className="group absolute top-0 left-0">
          <span className="absolute bg-line group-data-[side=above]:bottom-1.5 group-data-[side=above]:h-(--reach) group-data-[side=above]:w-px group-data-[side=below]:top-1.5 group-data-[side=below]:h-(--reach) group-data-[side=below]:w-px group-data-[side=beside]:left-1.5 group-data-[side=beside]:h-px group-data-[side=beside]:w-(--reach)" />
          <span className="absolute group-data-[side=above]:bottom-[calc(var(--reach)+0.875rem)] group-data-[side=above]:-translate-x-1/2 group-data-[side=below]:top-[calc(var(--reach)+0.75rem)] group-data-[side=below]:-translate-x-1/2 group-data-[side=beside]:left-[calc(var(--reach)+0.875rem)] group-data-[side=beside]:-translate-y-1/2">
            {label.text}
          </span>
        </li>
      ))}
    </ul>
  );
}
