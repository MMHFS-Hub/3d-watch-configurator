"use client";

import { type CSSProperties, useState } from "react";
import {
  cutName,
  DIALS,
  MARKS,
  METALS,
  type Options,
  STRAPS,
} from "@/lib/options";

type Props = {
  options: Options;
  onChange: (options: Options) => void;
  onCopy: () => Promise<boolean>;
  onSave: () => Promise<void>;
};

/** A question with a few answers: beside each other on a phone, below on a wide screen. */
function Row({
  title,
  answer,
  children,
}: {
  title: string;
  answer: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={title}
      className="flex items-center justify-between gap-4 wide:grid wide:justify-start wide:gap-2.5"
    >
      <span aria-hidden>
        {title}
        <span className="text-soft max-wide:sr-only">: {answer}</span>
      </span>
      <span className="flex gap-3.5 max-wide:pr-1 wide:pl-1">{children}</span>
    </div>
  );
}

function Pick({
  name,
  label,
  checked,
  onPick,
  children,
}: {
  name: string;
  label: string;
  checked: boolean;
  onPick: () => void;
  children: React.ReactNode;
}) {
  return (
    <label title={label}>
      <input
        type="radio"
        name={name}
        className="sr-only"
        checked={checked}
        onChange={onPick}
      />
      {children}
      <span className="sr-only">{label}</span>
    </label>
  );
}

const colours = (style: Record<string, string>) => style as CSSProperties;
const entries = <T extends object>(table: T) =>
  Object.entries(table) as [keyof T, T[keyof T]][];

export function Designer({ options, onChange, onCopy, onSave }: Props) {
  const [note, setNote] = useState("");

  return (
    <form
      className="pointer-events-auto grid gap-4 wide:gap-6 short:gap-4"
      onSubmit={(e) => e.preventDefault()}
    >
      <div className="grid gap-4 wide:flex wide:flex-wrap wide:gap-x-8 wide:gap-y-6 short:gap-y-4">
        <Row title="Case" answer={METALS[options.metal].label}>
          {entries(METALS).map(([key, { label, colour }]) => (
            <Pick
              key={key}
              name="metal"
              label={label}
              checked={key === options.metal}
              onPick={() => onChange({ ...options, metal: key })}
            >
              <span
                className="sample sample-metal"
                style={colours({ "--c": colour })}
              />
            </Pick>
          ))}
        </Row>
        <Row title="Dial" answer={DIALS[options.dial].label}>
          {entries(DIALS).map(([key, { label, dial }]) => (
            <Pick
              key={key}
              name="dial"
              label={label}
              checked={key === options.dial}
              onPick={() => onChange({ ...options, dial: key })}
            >
              <span
                className="sample sample-dial"
                style={colours({ "--c": dial })}
              />
            </Pick>
          ))}
        </Row>
      </div>
      <Row title="Strap" answer={STRAPS[options.strap].label}>
        {entries(STRAPS).map(([key, { label, leather, thread }]) => (
          <Pick
            key={key}
            name="strap"
            label={label}
            checked={key === options.strap}
            onPick={() => onChange({ ...options, strap: key })}
          >
            <span
              className="sample sample-strap"
              style={colours({ "--c": leather, "--t": thread })}
            />
          </Pick>
        ))}
      </Row>
      <Row title="Hours" answer={MARKS[options.marks].label}>
        {entries(MARKS).map(([key, { label, sample }]) => (
          <Pick
            key={key}
            name="marks"
            label={label}
            checked={key === options.marks}
            onPick={() => onChange({ ...options, marks: key })}
          >
            <span aria-hidden className="choice -mx-1 min-w-18 leading-none">
              {sample}
            </span>
          </Pick>
        ))}
      </Row>
      <label className="grid gap-2">
        <span className="max-wide:sr-only">Name on the dial</span>
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          dir="auto"
          className="h-12 w-full rounded-[3px] border border-line bg-deep/40 px-4 pb-0.5 text-ink placeholder:text-soft focus:border-ink focus:outline-none"
          placeholder="Your name on the dial, in any language"
          value={options.name}
          onChange={(e) =>
            onChange({ ...options, name: cutName(e.target.value) })
          }
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="button button-main"
          onClick={async () =>
            setNote(
              (await onCopy())
                ? "Link copied. Whoever opens it sees your watch."
                : "Copy the address of this page. It holds your watch.",
            )
          }
        >
          Copy link
        </button>
        <button
          type="button"
          className="button button-line"
          onClick={async () => {
            await onSave();
            setNote("Picture saved.");
          }}
        >
          Save picture
        </button>
        <p role="status" className="basis-full text-soft empty:hidden">
          {note}
        </p>
      </div>
    </form>
  );
}
