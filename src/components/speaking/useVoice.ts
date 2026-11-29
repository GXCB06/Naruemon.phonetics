"use client";

// One voice at a time in Chat with Melobi: the learner's own take, a model word, a model sentence, or an IPA sound.
// Browser only. The take is played from an in-memory Blob URL and the URL is revoked when playback ends, so no learner
// audio is stored. Every call must start inside the learner's tap (iOS).

import { useCallback, useEffect, useRef, useState } from "react";
import { prepareToPlay } from "@/components/audio/webAudio";
import { speakWord, useIpaSound } from "@/components/ipa/useIpaSound";
import { speakSentence } from "@/components/read/tts";
import { sliceWav } from "@/lib/audio/wav";
import { soundOf } from "@/lib/ipa/sounds";
import { tokenize } from "@/lib/read/text";

export type VoiceKind = "take" | "word" | "sentence" | "sound";

export interface VoicePlaying {
  id: string;
  kind: VoiceKind;
}

export interface Voice {
  /** What is playing now, or null. */
  playing: VoicePlaying | null;
  /** Play the whole take, or one word of it (seconds into the WAV Azure scored). */
  playTake: (id: string, wav: Uint8Array, startSec?: number | null, endSec?: number | null) => void;
  /** Say one word with the device's US English voice. */
  playWord: (id: string, word: string, rate?: number) => void;
  /** Say a whole sentence with the device's US English voice. */
  playSentence: (id: string, text: string, rate?: number) => void;
  /** Play an IPA sound: the recorded clip when the app has one, otherwise its key word. */
  playSound: (id: string, symbol: string) => void;
  stop: () => void;
}

/** A little air around a word so its first and last sound are not clipped. */
const WORD_PAD_SEC = 0.06;

export function useVoice(): Voice {
  const [playing, setPlaying] = useState<VoicePlaying | null>(null);
  const token = useRef(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string | null>(null);
  const stopSpeech = useRef<(() => void) | null>(null);
  const soundToken = useRef(0);

  const ipa = useIpaSound((on) => {
    if (!on && soundToken.current === token.current) setPlaying(null);
  });
  const ipaRef = useRef(ipa);
  useEffect(() => {
    ipaRef.current = ipa;
  });

  const release = useCallback(() => {
    audio.current?.pause();
    audio.current = null;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
  }, []);

  const stopInternal = useCallback(() => {
    token.current++;
    soundToken.current = token.current;
    release();
    stopSpeech.current?.();
    stopSpeech.current = null;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    ipaRef.current.stop();
    setPlaying(null);
  }, [release]);

  const begin = useCallback(
    (id: string, kind: VoiceKind) => {
      stopInternal();
      const my = ++token.current;
      setPlaying({ id, kind });
      return my;
    },
    [stopInternal],
  );

  const playTake = useCallback(
    (id: string, wav: Uint8Array, startSec: number | null = null, endSec: number | null = null) => {
      const my = begin(id, "take");
      let clip = wav;
      if (startSec !== null && endSec !== null) {
        try {
          clip = sliceWav(wav, startSec - WORD_PAD_SEC, endSec + WORD_PAD_SEC);
        } catch {
          clip = wav; // an unexpected WAV shape still plays the whole take
        }
      }
      const blobUrl = URL.createObjectURL(new Blob([clip as BlobPart], { type: "audio/wav" }));
      const a = new Audio(blobUrl);
      a.setAttribute("playsinline", "");
      url.current = blobUrl;
      audio.current = a;
      const done = () => {
        if (token.current !== my) return;
        release();
        setPlaying(null);
      };
      a.onended = done;
      a.onerror = done;
      prepareToPlay();
      void a.play().catch(done);
    },
    [begin, release],
  );

  const playWord = useCallback(
    (id: string, word: string, rate = 0.8) => {
      const my = begin(id, "word");
      speakWord(word, rate, (on) => {
        if (token.current !== my) return;
        if (!on) setPlaying(null);
      });
    },
    [begin],
  );

  const playSentence = useCallback(
    (id: string, text: string, rate = 0.92) => {
      const my = begin(id, "sentence");
      stopSpeech.current = speakSentence(text, tokenize(text), {
        rate,
        onWord: () => undefined,
        onEnd: () => {
          if (token.current !== my) return;
          stopSpeech.current = null;
          setPlaying(null);
        },
      });
    },
    [begin],
  );

  const playSound = useCallback(
    (id: string, symbol: string) => {
      const sound = soundOf(symbol);
      if (!sound || sound.kind === "mark") {
        stopInternal();
        return;
      }
      const my = begin(id, "sound");
      soundToken.current = my;
      ipaRef.current.play(symbol);
    },
    [begin, stopInternal],
  );

  useEffect(() => () => stopInternal(), [stopInternal]);

  return { playing, playTake, playWord, playSentence, playSound, stop: stopInternal };
}
