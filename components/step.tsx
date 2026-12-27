import type { Step as Name } from "@/watch/story";

/** One step of the story. Its text stays in place while the watch moves behind it. */
export function Step({
  name,
  long = "min-h-[170svh]",
  place,
  children,
}: {
  name: Name;
  long?: string;
  place: string;
  children: React.ReactNode;
}) {
  return (
    <section id={name} className={`pointer-events-none ${long}`}>
      <div
        className={`sticky top-0 mx-auto flex min-h-svh max-w-[100rem] px-6 py-8 sm:px-10 lg:px-16 lg:py-12 ${place}`}
      >
        {children}
      </div>
    </section>
  );
}
