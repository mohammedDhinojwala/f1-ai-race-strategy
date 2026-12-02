"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useSearchParams } from "next/navigation";

import { useRaceDataStore } from "../../component/race_data_store";
import { useReplayStore } from "../../component/replay_store";

import { buildRaceSnapshot } from "./race_snapshot";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

function formatTime(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function SoftwareCommsPanel() {
  const searchParams = useSearchParams();

  // Race selection from the existing dashboard URL.
  const year = Number(searchParams.get("year"));
  const roundNumber = Number(searchParams.get("round"));

  const raceName = searchParams.get("race");
  const selectedDriver = searchParams.get("driver");

  // Central race dataset.
  const raceData = useRaceDataStore(
    (state) => state.data
  );

  const raceLoading = useRaceDataStore(
    (state) => state.loading
  );

  const raceError = useRaceDataStore(
    (state) => state.error
  );

  // Read replay values individually from the existing store.
  const startTime = useReplayStore(
    (state) => state.startTime
  );

  const replayElapsedS = useReplayStore(
    (state) => state.replayElapsedS
  );

  const duration = useReplayStore(
    (state) => state.duration
  );

  const isPlaying = useReplayStore(
    (state) => state.isPlaying
  );

  const playbackSpeed = useReplayStore(
    (state) => state.playbackSpeed
  );

  const replay = useMemo(
    () => ({
      startTime,
      replayElapsedS,
      duration,
      isPlaying,
      playbackSpeed,
    }),
    [
      startTime,
      replayElapsedS,
      duration,
      isPlaying,
      playbackSpeed,
    ]
  );

  // Build the current race snapshot.
  const snapshot = useMemo(
    () =>
      buildRaceSnapshot({
        raceData,
        replay,
        selectedDriver,
        raceName,
        year,
        roundNumber,
      }),
    [
      raceData,
      replay,
      selectedDriver,
      raceName,
      year,
      roundNumber,
    ]
  );

  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");

  const [feedLoading, setFeedLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const feedEndRef = useRef(null);

  const raceReady =
    Number.isInteger(year) &&
    Number.isInteger(roundNumber) &&
    year >= 1950 &&
    roundNumber > 0;

  // Load existing conversation for the selected race.
  const loadFeed = useCallback(async () => {
    if (!raceReady) return;

    setFeedLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API_URL}/api/software-comms/feed/${year}/${roundNumber}`,
        { cache: "no-store" }
      );

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(
          payload.detail || "Could not load engineer feed."
        );
      }

      setMessages(
        Array.isArray(payload.messages)
          ? payload.messages
          : []
      );
    } catch (err) {
      setError(
        err.message || "Could not load engineer feed."
      );
    } finally {
      setFeedLoading(false);
    }
  }, [raceReady, year, roundNumber]);

  useEffect(() => {
    setMessages([]);
    loadFeed();
  }, [loadFeed]);

  // Keep the latest message visible.
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages]);

  async function handleSubmit(event) {
    event.preventDefault();

    const message = draft.trim();

    if (
      !message ||
      !raceReady ||
      !snapshot.available ||
      sending
    ) {
      return;
    }

    setSending(true);
    setError("");
    setDraft("");

    try {
      const response = await fetch(
        `${API_URL}/api/software-comms/chat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            year,
            round_number: roundNumber,
            message,
            context: snapshot,
          }),
        }
      );

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(
          payload.detail ||
            "The engineer could not process your message."
        );
      }

      if (Array.isArray(payload.messages)) {
        setMessages(payload.messages);
      } else {
        await loadFeed();
      }
    } catch (err) {
      setDraft(message);
      setError(
        err.message || "Message could not be sent."
      );
    } finally {
      setSending(false);
    }
  }

  const selected = snapshot.selectedDriverData;

  return (
    <section className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#080808] text-white">

      {/* HEADER */}
      <header className="flex shrink-0 items-center justify-between border-b border-[#242424] px-3 py-2">
        <div>
          <div className="text-[10px] font-semibold tracking-[0.16em] text-gray-300">
            RACE ENGINEER
          </div>

          <div className="mt-0.5 text-[9px] text-gray-600">
            {raceReady
              ? `${year} · ROUND ${roundNumber}`
              : "NO RACE SELECTED"}
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[9px] text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          INTERFACE ONLINE
        </div>
      </header>

      {/* CURRENT RACE SNAPSHOT */}
      <div className="shrink-0 border-b border-[#242424] bg-[#0d0d0d] px-3 py-2">
        <div className="mb-1.5 text-[8px] font-bold tracking-widest text-gray-600">
          CURRENT RACE CONTEXT
        </div>

        {raceLoading ? (
          <div className="text-[9px] text-gray-500">
            Loading FastF1 race data...
          </div>
        ) : raceError ? (
          <div className="text-[9px] text-red-400">
            {raceError}
          </div>
        ) : !snapshot.available ? (
          <div className="text-[9px] text-yellow-500">
            {snapshot.reason || "Waiting for race data."}
          </div>
        ) : (
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-gray-400">
            <span>
              LAP{" "}
              <b className="text-white">
                {snapshot.currentLap}
              </b>
            </span>

            <span>
              DRIVER{" "}
              <b className="text-white">
                {selectedDriver || "—"}
              </b>
            </span>

            <span>
              POS{" "}
              <b className="text-white">
                {selected?.position ?? "—"}
              </b>
            </span>

            <span>
              TYRE{" "}
              <b className="text-white">
                {selected?.tyre || "—"}
              </b>
            </span>

            <span>
              {snapshot.isPlaying ? "PLAYING" : "PAUSED"}{" "}
              <b className="text-white">
                {snapshot.playbackSpeed}x
              </b>
            </span>
          </div>
        )}

        {snapshot.available && !selected && selectedDriver && (
          <div className="mt-1 text-[9px] text-yellow-500">
            {selectedDriver} was not found in the current timing data.
          </div>
        )}
      </div>

      {/* CONVERSATION */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">

        {feedLoading && messages.length === 0 && (
          <p className="text-[10px] text-gray-600">
            Loading conversation...
          </p>
        )}

        {!feedLoading && messages.length === 0 && (
          <div className="text-[10px] leading-relaxed text-gray-500">
            Race Engineer connected. Ask a question about the
            selected driver or current race.
          </div>
        )}

        {messages.map((item, index) => {
          const isUser = item.role === "user";

          return (
            <div
              key={item.id || `${item.role}-${index}`}
              className={`flex ${
                isUser ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`max-w-[92%] rounded-md border px-2.5 py-2 ${
                  isUser
                    ? "border-[#343434] bg-[#171717]"
                    : "border-[#292929] bg-[#101010]"
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-4">
                  <span
                    className={`text-[9px] font-semibold tracking-wider ${
                      isUser ? "text-gray-400" : "text-red-400"
                    }`}
                  >
                    {isUser ? "YOU" : "RACE ENGINEER"}
                  </span>

                  <span className="text-[8px] text-gray-600">
                    {formatTime(item.created_at)}
                  </span>
                </div>

                <p className="whitespace-pre-wrap break-words text-[10px] leading-relaxed text-gray-300">
                  {item.content}
                </p>
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="text-[9px] text-gray-500">
            Race Engineer is responding...
          </div>
        )}

        <div ref={feedEndRef} />
      </div>

      {/* ERROR */}
      {error && (
        <div className="shrink-0 border-t border-red-900/40 px-3 py-1.5 text-[9px] text-red-400">
          {error}
        </div>
      )}

      {/* MESSAGE INPUT */}
      <form
        onSubmit={handleSubmit}
        className="flex shrink-0 items-end gap-2 border-t border-[#242424] p-2"
      >
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey
            ) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          disabled={!snapshot.available || sending}
          rows={2}
          maxLength={2000}
          placeholder={
            snapshot.available
              ? `Ask about ${selectedDriver || "the race"}...`
              : "Waiting for race data..."
          }
          className="min-h-[38px] max-h-24 min-w-0 flex-1 resize-none rounded border border-[#303030] bg-[#111] px-2.5 py-2 text-[10px] text-gray-200 outline-none placeholder:text-gray-600 focus:border-[#666] disabled:opacity-40"
        />

        <button
          type="submit"
          disabled={
            !snapshot.available ||
            !draft.trim() ||
            sending
          }
          className="h-[38px] shrink-0 rounded bg-[#d60032] px-3 text-[9px] font-bold tracking-wider text-white transition hover:bg-[#f0003d] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {sending ? "..." : "SEND"}
        </button>
      </form>

      <div className="shrink-0 px-3 pb-2 text-[8px] text-gray-700">
        FASTF1 RACE CONTEXT · PHASE 2
      </div>
    </section>
  );
}