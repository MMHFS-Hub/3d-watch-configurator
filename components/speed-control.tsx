"use client";

const SPEEDS = [
  { value: 1, text: "Real speed" },
  { value: 0.1, text: "10 times slower" },
  { value: 0.01, text: "100 times slower" },
];

export function SpeedControl({
  speed,
  onSpeed,
  sound,
  onSound,
}: {
  speed: number;
  onSpeed: (speed: number) => void;
  sound: boolean;
  onSound: (on: boolean) => void;
}) {
  return (
    <div className="pointer-events-auto mt-7">
      <fieldset>
        <legend className="sr-only">Speed of the watch</legend>
        <div className="flex flex-wrap gap-2">
          {SPEEDS.map(({ value, text }) => (
            <label key={value}>
              <input
                type="radio"
                name="speed"
                className="sr-only"
                checked={speed === value}
                onChange={() => onSpeed(value)}
              />
              <span className="choice">{text}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <button
        type="button"
        className="text-link mt-4 py-1"
        aria-pressed={sound}
        onClick={() => onSound(!sound)}
      >
        {sound ? "Turn the ticking off" : "Hear it tick"}
      </button>
    </div>
  );
}
