/** One synthesized note: when it starts (seconds), how long it rings, and how it sounds. */
export interface Tone {
  frequency: number;
  start: number;
  duration: number;
  wave: OscillatorType;
  volume: number;
}

export type SoundName = 'snap' | 'step' | 'lockIn' | 'checkpoint' | 'victory' | 'countdown';

// Short, quiet synth sounds, so the game needs no audio files.
export const SOUNDS: Record<SoundName, Tone[]> = {
  // A quiet warning during the final seconds of a choice.
  countdown: [{ frequency: 740, start: 0, duration: 0.08, wave: 'sine', volume: 0.08 }],
  // A card clicking into its register.
  snap: [
    { frequency: 1900, start: 0, duration: 0.025, wave: 'square', volume: 0.05 },
    { frequency: 420, start: 0.01, duration: 0.06, wave: 'triangle', volume: 0.12 },
  ],
  // A servo tick as a robot moves a tile.
  step: [{ frequency: 150, start: 0, duration: 0.07, wave: 'sine', volume: 0.12 }],
  // Program locked in.
  lockIn: [
    { frequency: 440, start: 0, duration: 0.08, wave: 'triangle', volume: 0.1 },
    { frequency: 660, start: 0.08, duration: 0.12, wave: 'triangle', volume: 0.1 },
  ],
  // A rising chime when a checkpoint is reached.
  checkpoint: [
    { frequency: 523, start: 0, duration: 0.12, wave: 'triangle', volume: 0.12 },
    { frequency: 659, start: 0.1, duration: 0.12, wave: 'triangle', volume: 0.12 },
    { frequency: 784, start: 0.2, duration: 0.25, wave: 'triangle', volume: 0.12 },
  ],
  // The victory fanfare.
  victory: [
    { frequency: 523, start: 0, duration: 0.14, wave: 'square', volume: 0.06 },
    { frequency: 659, start: 0.14, duration: 0.14, wave: 'square', volume: 0.06 },
    { frequency: 784, start: 0.28, duration: 0.14, wave: 'square', volume: 0.06 },
    { frequency: 1047, start: 0.42, duration: 0.6, wave: 'square', volume: 0.07 },
    { frequency: 523, start: 0.42, duration: 0.6, wave: 'triangle', volume: 0.08 },
  ],
};
