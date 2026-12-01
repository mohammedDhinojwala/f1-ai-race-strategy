"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useLayoutEffect,
} from "react";

import { useRaceDataStore } from "../../component/race_data_store";
import { useReplayStore } from "../../component/replay_store";

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const formatValue = (value) => {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  return value;
};

const toSeconds = (value) => {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || !value) return null;

  const parts = value.split(":").map(Number);

  if (parts.some(Number.isNaN)) return null;

  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }

  return null;
};

const tyreColours = {
  SOFT: "bg-red-500",
  MEDIUM: "bg-yellow-400",
  HARD: "bg-gray-200",
  INTERMEDIATE: "bg-green-500",
  WET: "bg-blue-500",
};

function getCompletedSectors(history, sector, timestamp) {
  return history
    .filter((lap) => {
      const value = lap[`sector_${sector}`];
      const sectorTime = lap[`sector_${sector}_time`];

      return (
        value != null &&
        sectorTime != null &&
        sectorTime <= timestamp
      );
    })
    .map((lap) => ({
      value: lap[`sector_${sector}`],
      lapNumber: lap.lap_number,
      eventTime: lap[`sector_${sector}_time`],
    }))
    .sort((a, b) => a.eventTime - b.eventTime);
}

function getBestTime(records) {
  const valid = records
    .map((record) => ({
      ...record,
      seconds: toSeconds(record.value),
    }))
    .filter((record) => record.seconds !== null);

  if (!valid.length) return null;

  return valid.reduce((best, record) =>
    record.seconds < best.seconds ? record : best
  );
}

function getPerformance(current, previousBest, sessionBest) {
  const currentSeconds = toSeconds(current);

  if (currentSeconds === null) return null;

  const sessionSeconds = toSeconds(sessionBest);
  const previousSeconds = toSeconds(previousBest);

  if (
    sessionSeconds !== null &&
    currentSeconds <= sessionSeconds
  ) {
    return "purple";
  }

  if (
    previousSeconds !== null &&
    currentSeconds < previousSeconds
  ) {
    return "green";
  }

  if (
    previousSeconds !== null &&
    currentSeconds > previousSeconds
  ) {
    return "yellow";
  }

  return null;
}

// --------------------------------------------------
// COMPONENT
// --------------------------------------------------

export default function TimingTowerPanel() {
  const timing = useRaceDataStore(
    (state) => state.data?.timing
  );

  const loading = useRaceDataStore(
    (state) => state.loading
  );

  const error = useRaceDataStore(
    (state) => state.error
  );

  // Existing replay clock. Read only.
  const replayStartTime = useReplayStore(
    (state) => state.startTime
  );

  const replayElapsedS = useReplayStore(
    (state) => state.replayElapsedS
  );

  const currentTimestamp =
    replayStartTime == null
      ? null
      : replayStartTime + replayElapsedS;

  // --------------------------------------------------
  // GAP TIMELINE
  // Read the backend-generated historical gap samples.
  // The replay clock selects the matching sample.
  // --------------------------------------------------

  const gapTimeline = timing?.gap_timeline;

  const currentGapSample = useMemo(() => {
    const samples = gapTimeline?.samples;

    if (
      !gapTimeline?.available ||
      !Array.isArray(samples) ||
      currentTimestamp == null
    ) {
      return null;
    }

    // Find the latest one-second sample at or before
    // the current replay timestamp.
    let low = 0;
    let high = samples.length - 1;
    let match = null;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);

      if (samples[mid].time <= currentTimestamp) {
        match = samples[mid];
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    return match;
  }, [gapTimeline, currentTimestamp]);

  const [flashes, setFlashes] = useState({});
  const [positionFlashes, setPositionFlashes] = useState({});

  const previousEvents = useRef({});
  const previousPositions = useRef({});
  const previousTimestamp = useRef(null);

  const flashTimeouts = useRef({});
  const positionTimeouts = useRef({});

  // FLIP animation references.
  const rowElements = useRef(new Map());
  const previousRowRects = useRef(new Map());
  const animationFrame = useRef(null);
  const animationTimeouts = useRef([]);

  // --------------------------------------------------
  // BUILD HISTORICAL TIMING DATA
  // --------------------------------------------------

  const rows = useMemo(() => {
    if (
      !timing?.available ||
      !Array.isArray(timing.records) ||
      currentTimestamp == null
    ) {
      return [];
    }

    const driverHistories = timing.records.map((driver) => ({
      driver,
      history: [
        ...(timing.timeline?.[driver.driver_code] || []),
      ].sort((a, b) => a.lap_number - b.lap_number),
    }));

    const completedLaps = driverHistories.flatMap(
      ({ driver, history }) =>
        history
          .filter(
            (lap) =>
              lap.lap_end != null &&
              lap.lap_end <= currentTimestamp &&
              lap.lap_time
          )
          .map((lap) => ({
            driverCode: driver.driver_code,
            value: lap.lap_time,
          }))
    );

    const sessionBestLap =
      getBestTime(completedLaps)?.value ?? null;

    const sessionBestSectors = {};

    for (const sector of [1, 2, 3]) {
      const records = driverHistories.flatMap(
        ({ driver, history }) =>
          getCompletedSectors(
            history,
            sector,
            currentTimestamp
          ).map((record) => ({
            ...record,
            driverCode: driver.driver_code,
          }))
      );

      sessionBestSectors[sector] =
        getBestTime(records)?.value ?? null;
    }

    const result = driverHistories.map(({ driver, history }) => {
      const completed = history.filter(
        (lap) =>
          lap.lap_end != null &&
          lap.lap_end <= currentTimestamp
      );

      const currentLap = history.find(
        (lap) =>
          lap.lap_start != null &&
          lap.lap_end != null &&
          lap.lap_start <= currentTimestamp &&
          currentTimestamp < lap.lap_end
      );

      const latestCompleted =
        completed[completed.length - 1] || null;

      const bestLap =
        getBestTime(
          completed
            .filter((lap) => lap.lap_time)
            .map((lap) => ({ value: lap.lap_time }))
        )?.value ?? null;

      const previousLapBest =
        getBestTime(
          completed
            .slice(0, -1)
            .filter((lap) => lap.lap_time)
            .map((lap) => ({ value: lap.lap_time }))
        )?.value ?? null;

      const sectorRecords = {};
      const previousSectorBests = {};

      for (const sector of [1, 2, 3]) {
        const sectorHistory = getCompletedSectors(
          history,
          sector,
          currentTimestamp
        );

        sectorRecords[sector] =
          sectorHistory[sectorHistory.length - 1] || null;

        previousSectorBests[sector] =
          getBestTime(
            sectorHistory
              .slice(0, -1)
              .map((record) => ({ value: record.value }))
          )?.value ?? null;
      }

      const tyreSource = currentLap || latestCompleted;

      const position =
        latestCompleted?.position ??
        driver.grid_position ??
        null;

      const sectorPerformance = {};

      for (const sector of [1, 2, 3]) {
        const latest = sectorRecords[sector];

        sectorPerformance[sector] = latest
          ? getPerformance(
              latest.value,
              previousSectorBests[sector],
              sessionBestSectors[sector]
            )
          : null;
      }

      return {
        ...driver,
        position,
        latestCompleted,
        currentLap,
        bestLap,
        completedLaps: completed.length,

        tyre: tyreSource?.tyre_compound || null,
        tyreAge: tyreSource?.tyre_age ?? null,

        sector1: sectorRecords[1]?.value ?? null,
        sector2: sectorRecords[2]?.value ?? null,
        sector3: sectorRecords[3]?.value ?? null,

        lapPerformance: latestCompleted
          ? getPerformance(
              latestCompleted.lap_time,
              previousLapBest,
              sessionBestLap
            )
          : null,

        sectorPerformance,

        lapEventId: latestCompleted
          ? `${latestCompleted.lap_number}-${latestCompleted.lap_time}`
          : null,

        sectorEventIds: {
          1: sectorRecords[1]
            ? `${sectorRecords[1].lapNumber}-${sectorRecords[1].value}`
            : null,
          2: sectorRecords[2]
            ? `${sectorRecords[2].lapNumber}-${sectorRecords[2].value}`
            : null,
          3: sectorRecords[3]
            ? `${sectorRecords[3].lapNumber}-${sectorRecords[3].value}`
            : null,
        },
      };
    });

    return result.sort(
      (a, b) => (a.position ?? 999) - (b.position ?? 999)
    );
  }, [timing, currentTimestamp]);

  // This signature changes ONLY when driver order changes.
  const orderSignature = rows
    .map((driver) => driver.driver_code)
    .join("|");

  // --------------------------------------------------
  // RACE CONTROL
  // --------------------------------------------------

  const raceControl = useMemo(() => {
    const events = timing?.race_control_timeline || [];

    const latestEvent = events
      .filter(
        (event) =>
          currentTimestamp != null &&
          event.time != null &&
          event.time <= currentTimestamp
      )
      .sort((a, b) => b.time - a.time)[0];

    if (!latestEvent || latestEvent.message === "AllClear") {
      return "NO ACTIVE FLAG";
    }

    return latestEvent.message || "NO ACTIVE FLAG";
  }, [timing, currentTimestamp]);

  const currentLapNumber = Math.max(
    0,
    ...rows.map(
      (driver) =>
        driver.currentLap?.lap_number ??
        driver.latestCompleted?.lap_number ??
        0
    )
  );

  // --------------------------------------------------
  // DETECT BACKWARD SEEK
  // --------------------------------------------------

  const isSeekingBackward =
    previousTimestamp.current !== null &&
    currentTimestamp !== null &&
    currentTimestamp < previousTimestamp.current;

  // --------------------------------------------------
  // PERFORMANCE FLASHES
  // --------------------------------------------------

  useEffect(() => {
    const nextEvents = { ...previousEvents.current };

    if (isSeekingBackward) {
      previousEvents.current = {};

      Object.values(flashTimeouts.current).forEach(clearTimeout);
      flashTimeouts.current = {};

      setFlashes({});
      return;
    }

    rows.forEach((driver) => {
      const code = driver.driver_code;

      const events = [
        {
          field: "last",
          eventId: driver.lapEventId,
          performance: driver.lapPerformance,
        },
        ...[1, 2, 3].map((sector) => ({
          field: `s${sector}`,
          eventId: driver.sectorEventIds[sector],
          performance: driver.sectorPerformance[sector],
        })),
      ];

      events.forEach(({ field, eventId, performance }) => {
        if (!eventId) return;

        const key = `${code}-${field}`;
        const previousEvent = previousEvents.current[key];

        if (
          previousEvent &&
          previousEvent !== eventId &&
          performance
        ) {
          setFlashes((old) => ({
            ...old,
            [key]: performance,
          }));

          clearTimeout(flashTimeouts.current[key]);

          flashTimeouts.current[key] = setTimeout(() => {
            setFlashes((old) => ({
              ...old,
              [key]: null,
            }));

            delete flashTimeouts.current[key];
          }, 700);
        }

        nextEvents[key] = eventId;
      });
    });

    previousEvents.current = nextEvents;
  }, [rows, isSeekingBackward]);

  // --------------------------------------------------
  // POSITION CHANGES
  // --------------------------------------------------

  useEffect(() => {
    if (isSeekingBackward) {
      previousPositions.current = Object.fromEntries(
        rows.map((driver) => [
          driver.driver_code,
          driver.position,
        ])
      );

      Object.values(positionTimeouts.current).forEach(clearTimeout);
      positionTimeouts.current = {};

      setPositionFlashes({});
      return;
    }

    const nextPositions = {};

    rows.forEach((driver) => {
      const code = driver.driver_code;
      const newPosition = driver.position;
      const oldPosition = previousPositions.current[code];

      nextPositions[code] = newPosition;

      if (
        oldPosition == null ||
        newPosition == null ||
        oldPosition === newPosition
      ) {
        return;
      }

      const direction =
        newPosition < oldPosition ? "up" : "down";

      setPositionFlashes((old) => ({
        ...old,
        [code]: direction,
      }));

      clearTimeout(positionTimeouts.current[code]);

      positionTimeouts.current[code] = setTimeout(() => {
        setPositionFlashes((old) => ({
          ...old,
          [code]: null,
        }));

        delete positionTimeouts.current[code];
      }, 700);
    });

    previousPositions.current = nextPositions;
  }, [orderSignature, isSeekingBackward]);

  // --------------------------------------------------
  // UPDATE PREVIOUS TIMESTAMP
  // --------------------------------------------------

  useEffect(() => {
    previousTimestamp.current = currentTimestamp;
  }, [currentTimestamp]);

  // --------------------------------------------------
  // FLIP ANIMATION
  // ONLY RUN WHEN DRIVER ORDER CHANGES
  // --------------------------------------------------

  useLayoutEffect(() => {
    if (!orderSignature) return;

    if (animationFrame.current !== null) {
      cancelAnimationFrame(animationFrame.current);
    }

    animationTimeouts.current.forEach(clearTimeout);
    animationTimeouts.current = [];

    const nextRects = new Map();

    rowElements.current.forEach((element, code) => {
      if (!element) return;

      const newRect = element.getBoundingClientRect();
      const oldRect = previousRowRects.current.get(code);

      nextRects.set(code, newRect);

      if (!oldRect) return;

      const deltaY = oldRect.top - newRect.top;

      if (Math.abs(deltaY) < 1) return;

      element.style.transition = "none";
      element.style.transform = `translateY(${deltaY}px)`;
    });

    previousRowRects.current = nextRects;

    // Start movement on the next browser frame.
    animationFrame.current = requestAnimationFrame(() => {
      rowElements.current.forEach((element) => {
        if (!element) return;

        element.style.transition =
          "transform 450ms cubic-bezier(0.22, 1, 0.36, 1)";

        element.style.transform = "translateY(0)";
      });

      const cleanup = setTimeout(() => {
        rowElements.current.forEach((element) => {
          if (!element) return;

          element.style.transition = "";
          element.style.transform = "";
        });
      }, 480);

      animationTimeouts.current.push(cleanup);
    });

    return () => {
      if (animationFrame.current !== null) {
        cancelAnimationFrame(animationFrame.current);
      }
    };
  }, [orderSignature]);

  // --------------------------------------------------
  // CLEANUP
  // --------------------------------------------------

  useEffect(() => {
    return () => {
      Object.values(flashTimeouts.current).forEach(clearTimeout);
      Object.values(positionTimeouts.current).forEach(clearTimeout);

      animationTimeouts.current.forEach(clearTimeout);

      if (animationFrame.current !== null) {
        cancelAnimationFrame(animationFrame.current);
      }

      flashTimeouts.current = {};
      positionTimeouts.current = {};
      animationTimeouts.current = [];

      rowElements.current.clear();
      previousRowRects.current.clear();
    };
  }, []);

  // --------------------------------------------------
  // TEXT COLORS
  // --------------------------------------------------

  const getPerformanceClass = (driver, field) => {
    const colour = flashes[
      `${driver.driver_code}-${field}`
    ];

    if (colour === "purple") return "text-purple-400";
    if (colour === "green") return "text-green-400";
    if (colour === "yellow") return "text-yellow-400";

    return "";
  };

  const getPositionClass = (driver) => {
    const direction = positionFlashes[driver.driver_code];

    if (direction === "up") return "text-green-400";
    if (direction === "down") return "text-red-400";

    return "text-gray-300";
  };

  // --------------------------------------------------
  // STATES
  // --------------------------------------------------

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-[#090909] text-xs text-gray-400">
        LOADING TIMING DATA...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center bg-[#090909] text-xs text-red-400">
        {error}
      </div>
    );
  }

  if (!timing?.available || !timing.records?.length) {
    return (
      <div className="flex h-full items-center justify-center bg-[#090909] text-xs text-gray-400">
        TIMING DATA UNAVAILABLE
      </div>
    );
  }

  if (currentTimestamp == null) {
    return (
      <div className="flex h-full items-center justify-center bg-[#090909] text-xs text-gray-400">
        WAITING FOR REPLAY...
      </div>
    );
  }

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#090909] text-white">

      <div className="flex h-8 shrink-0 items-center justify-center border-b border-[#393939] bg-[#282414] px-3">
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-yellow-400">
          {raceControl} - LAP {currentLapNumber}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[760px] table-fixed border-collapse text-[10px]">

          <colgroup>
            <col className="w-[34px]" />
            <col className="w-[100px]" />
            <col className="w-[75px]" />
            <col className="w-[82px]" />
            <col className="w-[82px]" />
            <col className="w-[65px]" />
            <col className="w-[65px]" />
            <col className="w-[65px]" />
            <col className="w-[45px]" />
            <col className="w-[45px]" />
            <col className="w-[55px]" />
          </colgroup>

          <thead className="sticky top-0 z-10 bg-[#111111] text-[9px] uppercase tracking-wider text-gray-400">
            <tr className="h-8 border-b border-[#393939]">
              <th className="px-2 text-left">P</th>
              <th className="px-2 text-left">DRV</th>
              <th className="px-2 text-left">GAP</th>
              <th className="px-2 text-left">LAST</th>
              <th className="px-2 text-left">BEST</th>
              <th className="px-2 text-left">S1</th>
              <th className="px-2 text-left">S2</th>
              <th className="px-2 text-left">S3</th>
              <th className="px-2 text-center">TY</th>
              <th className="px-2 text-center">AGE</th>
              <th className="px-2 text-center">LAPS</th>
            </tr>
          </thead>

          <tbody>
            {rows.map((driver, index) => {
              const tyre = String(
                driver.tyre || ""
              ).toUpperCase();

              return (
                <tr
                  key={driver.driver_number}
                  ref={(element) => {
                    if (element) {
                      rowElements.current.set(
                        driver.driver_code,
                        element
                      );
                    } else {
                      rowElements.current.delete(
                        driver.driver_code
                      );
                    }
                  }}
                  className="h-8 border-b border-[#222222] hover:bg-[#202020]"
                >
                  {/* POSITION */}
                  <td
                    className={`px-2 font-semibold transition-colors duration-200 ${getPositionClass(
                      driver
                    )}`}
                  >
                    {formatValue(driver.position)}
                  </td>

                  {/* DRIVER */}
                  <td className="px-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-3 w-[3px] shrink-0 rounded-sm"
                        style={{
                          backgroundColor:
                            driver.team_colour || "#777777",
                        }}
                      />

                      <span
                        className={`font-bold tracking-wide transition-colors duration-200 ${getPositionClass(
                          driver
                        )}`}
                      >
                        {formatValue(driver.driver_code)}
                      </span>
                    </div>
                  </td>

                  {/* GAP */}
                  <td className="px-2 text-gray-400 tabular-nums">
                    {index === 0
                      ? "LEADER"
                      : currentGapSample?.gaps?.[driver.driver_code] != null
                        ? `+${currentGapSample.gaps[driver.driver_code].toFixed(3)}s`
                        : "—"}
                  </td>

                  {/* LAST */}
                  <td
                    className={`px-2 font-semibold tabular-nums transition-colors duration-200 ${getPerformanceClass(
                      driver,
                      "last"
                    )}`}
                  >
                    {formatValue(
                      driver.latestCompleted?.lap_time
                    )}
                  </td>

                  {/* BEST */}
                  <td className="px-2 text-gray-300 tabular-nums">
                    {formatValue(driver.bestLap)}
                  </td>

                  {/* SECTOR 1 */}
                  <td
                    className={`px-2 text-gray-400 tabular-nums transition-colors duration-200 ${getPerformanceClass(
                      driver,
                      "s1"
                    )}`}
                  >
                    {formatValue(driver.sector1)}
                  </td>

                  {/* SECTOR 2 */}
                  <td
                    className={`px-2 text-gray-400 tabular-nums transition-colors duration-200 ${getPerformanceClass(
                      driver,
                      "s2"
                    )}`}
                  >
                    {formatValue(driver.sector2)}
                  </td>

                  {/* SECTOR 3 */}
                  <td
                    className={`px-2 text-gray-400 tabular-nums transition-colors duration-200 ${getPerformanceClass(
                      driver,
                      "s3"
                    )}`}
                  >
                    {formatValue(driver.sector3)}
                  </td>

                  {/* TYRE */}
                  <td className="px-2 text-center">
                    {tyre ? (
                      <span
                        title={tyre}
                        className={`mx-auto flex h-3.5 w-3.5 items-center justify-center rounded-full text-[8px] font-bold text-black ${
                          tyreColours[tyre] || "bg-gray-500"
                        }`}
                      >
                        {tyre[0]}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>

                  {/* TYRE AGE */}
                  <td className="px-2 text-center text-gray-400 tabular-nums">
                    {formatValue(driver.tyreAge)}
                  </td>

                  {/* LAPS */}
                  <td className="px-2 text-center text-gray-400 tabular-nums">
                    {driver.completedLaps}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}