import { DIALS, type Options } from "../lib/options";
import type { Shot, Stage } from "./stage";

const WIDTH = 1600;
const HEIGHT = 2000;

/** Saves the visitor's watch as a picture, on a wall in the colour of its dial. */
export async function savePicture(stage: Stage, shot: Shot, options: Options) {
  const watch = await stage.photo({ ...shot, size: [62, 70] }, WIDTH, HEIGHT);
  const paper = document.createElement("canvas");
  paper.width = WIDTH;
  paper.height = HEIGHT;
  const pen = paper.getContext("2d");
  if (!pen) return;

  const { wall } = DIALS[options.dial];
  const lamp = pen.createRadialGradient(
    WIDTH / 2,
    HEIGHT * 0.42,
    0,
    WIDTH / 2,
    HEIGHT * 0.42,
    HEIGHT * 0.72,
  );
  lamp.addColorStop(0, `color-mix(in oklab, ${wall}, #fff 13%)`);
  lamp.addColorStop(0.45, wall);
  lamp.addColorStop(1, `color-mix(in oklab, ${wall}, #000 50%)`);
  pen.fillStyle = lamp;
  pen.fillRect(0, 0, WIDTH, HEIGHT);
  pen.drawImage(watch, 0, 0);
  watch.close();

  const file = await new Promise<Blob | null>((done) =>
    paper.toBlob(done, "image/png"),
  );
  if (!file) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "my-lamha-watch.png";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
