import { useSyncExternalStore } from 'react';
import { SOUNDS, type SoundName } from '../data/sounds';

const STORAGE_KEY = 'roborally.sound';

// Sound is off until the player turns it on, and the choice is remembered on this device.
function readSetting() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

let soundOn = readSetting();
let context: AudioContext | null = null;
const listeners = new Set<() => void>();

export function setSoundOn(on: boolean) {
  soundOn = on;
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // The setting just isn't remembered.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether game sounds are on, and a way to switch them. */
export function useSoundSetting() {
  const on = useSyncExternalStore(subscribe, () => soundOn);
  return { soundOn: on, setSoundOn };
}

/** Plays one of the game's sounds, if the player turned sound on and the browser can play it. */
export function playSound(name: SoundName) {
  if (!soundOn || typeof AudioContext === 'undefined') return;
  context ??= new AudioContext();
  const now = context.currentTime;
  for (const tone of SOUNDS[name]) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = tone.wave;
    oscillator.frequency.value = tone.frequency;
    // A quick attack and a soft fade, so notes never click.
    gain.gain.setValueAtTime(0.0001, now + tone.start);
    gain.gain.exponentialRampToValueAtTime(tone.volume, now + tone.start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.start + tone.duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now + tone.start);
    oscillator.stop(now + tone.start + tone.duration + 0.02);
  }
}
