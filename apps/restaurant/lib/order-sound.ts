'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const KEY = 'qriodine-order-sound';

/** A two-note chime. Browsers only allow sound after the person has touched the page. */
export function useOrderSound() {
  const [isOn, setIsOn] = useState(() => localStorage.getItem(KEY) !== 'off');
  const context = useRef<AudioContext | null>(null);

  const unlock = useCallback(() => {
    context.current ??= new AudioContext();
    if (context.current.state === 'suspended') void context.current.resume();
  }, []);

  useEffect(() => {
    document.addEventListener('pointerdown', unlock);
    return () => {
      document.removeEventListener('pointerdown', unlock);
      void context.current?.close();
      context.current = null;
    };
  }, [unlock]);

  const ring = useCallback(() => {
    const audio = context.current;
    if (audio?.state !== 'running') return;
    [880, 1174.66].forEach((pitch, index) => {
      const start = audio.currentTime + index * 0.18;
      const note = audio.createOscillator();
      const volume = audio.createGain();
      note.frequency.value = pitch;
      volume.gain.setValueAtTime(0.0001, start);
      volume.gain.exponentialRampToValueAtTime(0.4, start + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
      note.connect(volume).connect(audio.destination);
      note.start(start);
      note.stop(start + 0.65);
    });
  }, []);

  const play = useCallback(() => {
    if (isOn) ring();
  }, [isOn, ring]);

  const toggle = () => {
    unlock();
    localStorage.setItem(KEY, isOn ? 'off' : 'on');
    setIsOn(!isOn);
    if (!isOn) ring();
  };

  return { isOn, toggle, play };
}
