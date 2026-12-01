
"use client";

import { useEffect } from "react";
import { useReplayStore } from "./replay_store";

export default function ReplayClockDriver() {
  const isPlaying = useReplayStore((state) => state.isPlaying);

  useEffect(() => {
    if (!isPlaying) return;

    let animationFrameId;
    let previousTimestamp = null;

    const tick = (timestamp) => {
      if (previousTimestamp === null) {
        previousTimestamp = timestamp;
      }

      const deltaSeconds = Math.min(
        (timestamp - previousTimestamp) / 1000,
        0.1
      );

      previousTimestamp = timestamp;

      const state = useReplayStore.getState();

      if (!state.isPlaying) return;

      state.advance(deltaSeconds);

      animationFrameId = requestAnimationFrame(tick);
    };

    animationFrameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [isPlaying]);

  return null;
}
