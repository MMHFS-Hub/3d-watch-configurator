import drawing from "@/watch/wordmark.json";

/** "Lamha" in Urdu letters, the same drawing as on the dial. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      className={className}
      viewBox={`0 0 ${drawing.width} ${drawing.height}`}
      fill="currentColor"
    >
      <path d={drawing.path} />
    </svg>
  );
}
