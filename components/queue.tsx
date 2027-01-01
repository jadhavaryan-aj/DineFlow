"use client";
import { useEffect, useRef, useState } from "react";
import { Kitchen } from "./kitchen";
import { Service } from "./service";
import type { Row } from "../lib/db";
import type { Props } from "./manage";
export function Queue({ d, act, floor }: { floor: boolean } & Props) {
  const [now, tick] = useState(Date.now),
    [sound, enable] = useState(false);
  const audio = useRef<AudioContext | null>(null),
    prev = useRef<Set<string> | null>(null);
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const ids = new Set<string>(
      floor
        ? [
            ...d.calls,
            ...d.orders.flatMap((o: Row) =>
              o.bar_status || o.kitchen_status
                ? ["kitchen", "bar"]
                    .filter((s) => o[s + "_status"] === "Ready")
                    .map((s) => ({ id: o.id + s }))
                : o.status === "Ready"
                  ? [o]
                  : [],
            ),
          ].map((o) => o.id)
        : d.orders.map((o: Row) => o.id),
    );
    const ctx = audio.current;
    if (
      ctx &&
      sound &&
      prev.current &&
      Array.from(ids).some((id) => !prev.current?.has(id))
    ) {
      const tone = ctx.createOscillator(),
        gain = ctx.createGain();
      gain.gain.value = 0.12;
      tone.frequency.value = 750;
      tone.connect(gain).connect(ctx.destination);
      tone.start();
      tone.stop(ctx.currentTime + 0.32);
    }
    prev.current = ids;
  }, [d.orders, d.calls, floor, sound]);
  useEffect(
    () => () => {
      void audio.current?.close();
      audio.current = null;
    },
    [],
  );
  const toggleSound = async () => {
    audio.current ??= new AudioContext();
    await audio.current.resume();
    enable(!sound);
  };
  const Board = floor ? Service : Kitchen;
  return (
    <Board d={d} act={act} now={now} sound={sound} toggleSound={toggleSound} />
  );
}
