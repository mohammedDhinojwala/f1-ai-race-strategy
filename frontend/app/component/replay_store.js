
import { create } from "zustand";

export const useReplayStore = create((set, get) => ({
  // Replay data
  drivers: [],
  positionSamples: {},
  duration: 0,
  startTime: 0,
  endTime: 0,

  // Playback state
  replayElapsedS: 0,
  isPlaying: false,
  playbackSpeed: 1,

  // Load replay data from FastAPI
  loadReplay: (replay) => {
    set({
      drivers: replay.drivers || [],
      positionSamples: replay.position_samples || {},
      duration: replay.duration || 0,
      startTime: replay.start_time || 0,
      endTime: replay.end_time || 0,
      replayElapsedS: 0,
      isPlaying: false,
      playbackSpeed: 1,
    });
  },

  // Playback controls
  play: () => {
    const { duration, replayElapsedS } = get();

    if (duration <= 0) return;

    set({
      replayElapsedS:
        replayElapsedS >= duration ? 0 : replayElapsedS,
      isPlaying: true,
    });
  },

  pause: () => set({ isPlaying: false }),

  seek: (seconds) => {
    const { duration } = get();

    set({
      replayElapsedS: Math.max(
        0,
        Math.min(Number(seconds) || 0, duration)
      ),
    });
  },

  setPlaybackSpeed: (speed) => {
    if ([1, 2, 4, 8].includes(speed)) {
      set({ playbackSpeed: speed });
    }
  },

  reset: () => {
    set({
      replayElapsedS: 0,
      isPlaying: false,
      playbackSpeed: 1,
    });
  },

  // Advance the shared clock.
  advance: (deltaSeconds) => {
    const state = get();

    if (!state.isPlaying || state.duration <= 0) return;

    const nextTime =
      state.replayElapsedS +
      deltaSeconds * state.playbackSpeed;

    if (nextTime >= state.duration) {
      set({
        replayElapsedS: state.duration,
        isPlaying: false,
      });
      return;
    }

    set({ replayElapsedS: nextTime });
  },
}));
