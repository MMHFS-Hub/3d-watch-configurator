/** The sound of the watch: two small knocks of ruby on steel, made in the browser. */
export class Tick {
  private context = new AudioContext();
  private noise: AudioBuffer;

  constructor() {
    const { sampleRate } = this.context;
    this.noise = this.context.createBuffer(1, sampleRate * 0.05, sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  start() {
    return this.context.resume();
  }

  stop() {
    return this.context.suspend();
  }

  play(beat: number) {
    const second = beat % 2 !== 0;
    this.knock(0, second ? 5200 : 6100, 0.5);
    this.knock(0.011, second ? 3300 : 3900, 0.9);
  }

  private knock(after: number, pitch: number, volume: number) {
    const { context } = this;
    const at = context.currentTime + 0.005 + after;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const body = context.createBiquadFilter();
    body.type = "bandpass";
    body.frequency.value = pitch;
    body.Q.value = 9;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.0006);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + 0.034);
    source.connect(body).connect(gain).connect(context.destination);
    source.start(at, Math.random() * 0.01, 0.05);
  }
}
