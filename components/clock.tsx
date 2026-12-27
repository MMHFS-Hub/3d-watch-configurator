"use client";

import { useSyncExternalStore } from "react";

function everySecond(update: () => void) {
  const timer = setInterval(update, 250);
  return () => clearInterval(timer);
}

const time = () => new Date().toLocaleTimeString("en-GB", { hour12: false });

/** The visitor's own time. The page is built before anyone visits it, so it starts empty. */
export function Clock() {
  const now = useSyncExternalStore(everySecond, time, () => "");
  return (
    <time className="tabular-nums" suppressHydrationWarning>
      {now || "exactly now"}
    </time>
  );
}
