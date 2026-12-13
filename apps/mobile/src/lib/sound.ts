import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

/** The web app's answer sounds. They mix with other audio and respect the silent switch. */
const SOURCES = {
  correct: require("../../assets/sounds/correct-answer.mp3"),
  wrong: require("../../assets/sounds/wrong-answer.mp3"),
};

/* ---------------- Preference (kept on the device, like the theme) ---------------- */

const KEY = "fmc.lesson-sounds";
// On until the learner switches them off, in the welcome tour or in Settings.
let enabled = true;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

/** Reads the saved choice as the app starts. Only "off" is ever stored. */
export const loadSoundEffects = () =>
  SecureStore.getItemAsync(KEY)
    .then((v) => {
      if (v !== "off" || !enabled) return;
      enabled = false;
      changed();
    })
    .catch(() => {});

export const soundEffectsEnabled = () => enabled;

export const setSoundEffectsEnabled = (on: boolean) => {
  enabled = on;
  changed();
  // A failed save only means the choice lasts until the app is next closed.
  void (on ? SecureStore.deleteItemAsync(KEY) : SecureStore.setItemAsync(KEY, "off")).catch(() => {});
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Whether lesson sounds are on, for a switch that shows and changes it. */
export const useSoundEffects = () => useSyncExternalStore(subscribe, soundEffectsEnabled);

/* ---------------- Playback ---------------- */

let players: Record<keyof typeof SOURCES, AudioPlayer> | null = null;

export const preloadSounds = () => {
  if (players || !enabled) return;
  void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: "mixWithOthers" }).catch(() => {});
  players = { correct: createAudioPlayer(SOURCES.correct), wrong: createAudioPlayer(SOURCES.wrong) };
  players.correct.volume = 0.5;
  players.wrong.volume = 0.45;
};

export const playSound = (name: keyof typeof SOURCES) => {
  if (!enabled) return;
  preloadSounds();
  const p = players![name];
  p.seekTo(0).then(() => p.play()).catch(() => {});
};
