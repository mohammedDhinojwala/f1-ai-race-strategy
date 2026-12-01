
import { create } from "zustand";
import { useReplayStore } from "./replay_store";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

// Prevent duplicate requests for the same race.
const inFlightRequests = new Map();

export const useRaceDataStore = create((set, get) => ({
  data: null,
  raceKey: null,
  loading: true,
  error: null,

  loadRaceData: async (year, roundNumber) => {
    if (
      !Number.isInteger(year) ||
      !Number.isInteger(roundNumber) ||
      year < 1950 ||
      roundNumber < 1
    ) {
      set({
        data: null,
        loading: false,
        error: "Invalid race selection.",
      });

      return null;
    }

    const raceKey = `${year}-${roundNumber}`;

    // Reuse data if this race is already loaded.
    if (
      get().raceKey === raceKey &&
      get().data
    ) {
      return get().data;
    }

    set({
      raceKey,
      data: null,
      loading: true,
      error: null,
    });

    let request = inFlightRequests.get(raceKey);

    // Create one request if one is not already running.
    if (!request) {
      request = (async () => {
        const response = await fetch(
          `${API_URL}/api/race-data/${year}/${roundNumber}`,
          {
            cache: "no-store",
          }
        );

        if (!response.ok) {
          let detail = `Race data API returned ${response.status}`;

          try {
            const errorData = await response.json();
            detail = errorData.detail || detail;
          } catch {
            // Keep the original error message.
          }

          throw new Error(detail);
        }

        const data = await response.json();

        if (
          !data.available ||
          !data.track ||
          !data.replay
        ) {
          throw new Error(
            "Central race data response is incomplete."
          );
        }

        return data;
      })();

      inFlightRequests.set(raceKey, request);

      request.then(
        () => inFlightRequests.delete(raceKey),
        () => inFlightRequests.delete(raceKey)
      );
    }

    try {
      const data = await request;

      // Ignore an old response if the user selected another race.
      if (get().raceKey !== raceKey) {
        return null;
      }

      // Save the complete shared race dataset.
      set({
        data,
        loading: false,
        error: null,
      });

      // Send replay data to the existing replay store.
      useReplayStore.getState().loadReplay(data.replay);

      console.log(
        `Central race dataset loaded: ${raceKey}`
      );

      return data;

    } catch (error) {
      if (get().raceKey === raceKey) {
        set({
          data: null,
          loading: false,
          error: error.message || "Could not load race data.",
        });
      }

      console.error("Central race data error:", error);

      throw error;
    }
  },
}));
