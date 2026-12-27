/** The text of the last step, with its links. */
export function Closing({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <h2>{title}</h2>
      <p className="mx-auto mt-5 max-w-lg text-soft">{text}</p>
      <p className="pointer-events-auto mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
        {children}
      </p>
    </>
  );
}
