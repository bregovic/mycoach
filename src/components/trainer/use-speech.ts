"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { hlasIndex, hlasUrl, vety, vyslovnost } from "@/lib/trainer/hlas";

export interface SpeechState {
  supported: boolean;
  voices: SpeechSynthesisVoice[];
  voiceURI: string | null;
  setVoiceURI: (uri: string) => void;
  muted: boolean;
  setMuted: (m: boolean) => void;
  rate: number;
  setRate: (r: number) => void;
  speak: (text: string, onEnd?: () => void) => void;
  /** Právě mluví (nahraný hlas nebo hlas prohlížeče). */
  speaking: () => boolean;
  /** Nahraný hlas Hanky, kde je věta namluvená (jinak hlas prohlížeče). */
  hanka: boolean;
  setHanka: (on: boolean) => void;
  cancel: () => void;
  pause: () => void;
  resume: () => void;
}

/** Preferuj online/natural/neural české hlasy (lépe znějí). */
function rankVoice(v: SpeechSynthesisVoice): number {
  const n = `${v.name} ${v.voiceURI}`.toLowerCase();
  let score = 0;
  if (/natural|neural|online|premium/.test(n)) score += 3;
  if (!v.localService) score += 1;
  return score;
}

export function useSpeech(): SpeechState {
  const [supported, setSupported] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceURI, setVoiceURI] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(0.95);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const uriRef = useRef<string | null>(null);
  const mutedRef = useRef(false);
  const rateRef = useRef(0.95);
  const [hanka, setHankaState] = useState(true);
  const hankaRef = useRef(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const runRef = useRef(0); // číslo aktuální promluvy – zrušená promluva nepokračuje
  const busyRef = useRef(false);

  useEffect(() => {
    // uložená volba se přečte až v prohlížeči (server ji nezná); vypnuto je výjimka
    void hlasIndex();
    if (localStorage.getItem("mycoach.hanka") === "0") {
      hankaRef.current = false;
      queueMicrotask(() => setHankaState(false));
    }
  }, []);
  const setHanka = useCallback((on: boolean) => {
    hankaRef.current = on;
    setHankaState(on);
    localStorage.setItem("mycoach.hanka", on ? "1" : "0");
  }, []);

  useEffect(() => {
    uriRef.current = voiceURI;
  }, [voiceURI]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    rateRef.current = rate;
  }, [rate]);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    setSupported(true);
    const load = () => {
      const all = window.speechSynthesis.getVoices();
      const cs = all.filter((v) => v.lang.toLowerCase().startsWith("cs"));
      const list = (cs.length ? cs : all).sort((a, b) => rankVoice(b) - rankVoice(a));
      voicesRef.current = list;
      setVoices(list);
      setVoiceURI((cur) => cur ?? list[0]?.voiceURI ?? null);
    };
    load();
    window.speechSynthesis.onvoiceschanged = load;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  // Jedna věta hlasem prohlížeče.
  const ttsSentence = useCallback((text: string, done: () => void) => {
    const u = new SpeechSynthesisUtterance(vyslovnost(text));
    const v = voicesRef.current.find((x) => x.voiceURI === uriRef.current);
    if (v) {
      u.voice = v;
      u.lang = v.lang;
    } else {
      u.lang = "cs-CZ";
    }
    u.rate = rateRef.current;
    u.pitch = 1;
    u.volume = 1;
    u.onend = done;
    u.onerror = done;
    window.speechSynthesis.speak(u);
  }, []);

  const stopAll = useCallback(() => {
    runRef.current++;
    busyRef.current = false;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    const a = audioRef.current;
    if (a) {
      a.onended = a.onerror = null;
      a.pause();
    }
  }, []);

  // Text se přečte po větách: namluvenou větu přehraje nahrávka Hanky, ostatní hlas prohlížeče.
  const speak = useCallback(
    (text: string, onEnd?: () => void) => {
      if (typeof window === "undefined" || mutedRef.current || !text.trim()) {
        onEnd?.();
        return;
      }
      stopAll();
      const run = runRef.current;
      busyRef.current = true;
      const finish = () => {
        if (runRef.current !== run) return;
        busyRef.current = false;
        onEnd?.();
      };
      void hlasIndex().then((idx) => {
        if (runRef.current !== run) return;
        const parts = vety(text);
        const hasTts = "speechSynthesis" in window;
        let i = 0;
        const next = () => {
          if (runRef.current !== run) return;
          if (i >= parts.length) return finish();
          const s = parts[i++];
          const h = hankaRef.current ? idx[s] : undefined;
          if (h) {
            if (!audioRef.current) audioRef.current = new Audio();
            const a = audioRef.current;
            let moved = false;
            const go = () => {
              if (moved) return;
              moved = true;
              next();
            };
            a.onended = go;
            a.onerror = go;
            a.src = hlasUrl(h);
            void a.play().catch(go);
          } else if (hasTts) {
            ttsSentence(s, next);
          } else next();
        };
        next();
      });
    },
    [stopAll, ttsSentence],
  );

  const speaking = useCallback(() => busyRef.current, []);
  const cancel = useCallback(() => stopAll(), [stopAll]);
  const pause = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.pause();
    audioRef.current?.pause();
  }, []);
  const resume = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.resume();
    const a = audioRef.current;
    if (busyRef.current && a && a.src && a.paused && !a.ended && a.currentTime > 0) void a.play().catch(() => {});
  }, []);

  return {
    supported,
    voices,
    voiceURI,
    setVoiceURI,
    muted,
    setMuted,
    rate,
    setRate,
    speak,
    speaking,
    hanka,
    setHanka,
    cancel,
    pause,
    resume,
  };
}
