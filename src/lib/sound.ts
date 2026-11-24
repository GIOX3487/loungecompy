import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useEffect, useState } from 'react';

/**
 * Suoni dell'interfaccia legati al mondo lounge: brevi, a basso volume, solo in risposta a un gesto
 * (mai musica di sottofondo). Sintetizzati in proprio (scripts/make_sfx.py), nessun campione di terzi.
 *
 * - chime: il «ding-dong» di cabina, quando una carta entra nel wallet
 * - stamp: il timbro, quando una lounge va nei preferiti
 * - clink: il brindisi, quando si pubblica un voto
 * - whoosh: il decollo, alla fine dell'intro
 * - tick: selezione in menu e schede
 *
 * Rispettano il silenzioso di iOS e non interrompono la musica dell'utente. Si spengono da Account.
 */
export type Sfx = 'chime' | 'stamp' | 'clink' | 'whoosh' | 'tick';

const SOURCES: Record<Sfx, number> = {
  chime: require('../../assets/sfx/chime.mp3'),
  stamp: require('../../assets/sfx/stamp.mp3'),
  clink: require('../../assets/sfx/clink.mp3'),
  whoosh: require('../../assets/sfx/whoosh.mp3'),
  tick: require('../../assets/sfx/tick.mp3'),
};
const VOLUME: Record<Sfx, number> = { chime: 0.55, stamp: 0.7, clink: 0.5, whoosh: 0.45, tick: 0.35 };

const KEY = 'lc.sound.v1';
let enabled = true;
let loaded = false;
const listeners = new Set<(on: boolean) => void>();
const players: Partial<Record<Sfx, AudioPlayer>> = {};
let modeSet = false;

void AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v === 'off') enabled = false;
    loaded = true;
    listeners.forEach((l) => l(enabled));
  })
  .catch(() => {
    loaded = true;
  });

export function playSfx(name: Sfx) {
  if (!enabled || !loaded) return;
  try {
    if (!modeSet) {
      modeSet = true;
      setAudioModeAsync({ interruptionMode: 'mixWithOthers', playsInSilentMode: false }).catch(() => {});
    }
    let p = players[name];
    if (!p) {
      p = createAudioPlayer(SOURCES[name]);
      p.volume = VOLUME[name];
      players[name] = p;
    }
    void p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // audio non disponibile (browser che blocca, dispositivo senza uscita): si prosegue in silenzio
  }
}

export function setSoundEnabled(on: boolean) {
  enabled = on;
  AsyncStorage.setItem(KEY, on ? 'on' : 'off').catch(() => {});
  listeners.forEach((l) => l(on));
  if (on) playSfx('tick');
}

export function useSoundEnabled(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(enabled);
  useEffect(() => {
    listeners.add(setOn);
    return () => {
      listeners.delete(setOn);
    };
  }, []);
  return [on, setSoundEnabled];
}
