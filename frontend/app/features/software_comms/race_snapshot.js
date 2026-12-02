function toSeconds(value) {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || !value) return null;

  const parts = value.split(":").map(Number);

  if (parts.some(Number.isNaN)) return null;

  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }

  return null;
}

function getLatestSector(history, sector, timestamp) {
  const records = history
    .filter((lap) => {
      return (
        lap[`sector_${sector}`] != null &&
        lap[`sector_${sector}_time`] != null &&
        lap[`sector_${sector}_time`] <= timestamp
      );
    })
    .sort(
      (a, b) =>
        a[`sector_${sector}_time`] -
        b[`sector_${sector}_time`]
    );

  return records[records.length - 1] || null;
}

function getBestLap(history, timestamp) {
  const completed = history.filter(
    (lap) =>
      lap.lap_end != null &&
      lap.lap_end <= timestamp &&
      lap.lap_time
  );

  return completed.reduce((best, lap) => {
    if (!best) return lap;

    const current = toSeconds(lap.lap_time);
    const previous = toSeconds(best.lap_time);

    if (current === null) return best;
    if (previous === null || current < previous) return lap;

    return best;
  }, null);
}

function findGapSample(gapTimeline, timestamp) {
  const samples = gapTimeline?.samples;

  if (
    !gapTimeline?.available ||
    !Array.isArray(samples) ||
    timestamp == null
  ) {
    return null;
  }

  let low = 0;
  let high = samples.length - 1;
  let match = null;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);

    if (samples[mid].time <= timestamp) {
      match = samples[mid];
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return match;
}

export function buildRaceSnapshot({
  raceData,
  replay,
  selectedDriver,
  raceName,
  year,
  roundNumber,
}) {
  const timing = raceData?.timing;

  if (
    !timing?.available ||
    !Array.isArray(timing.records) ||
    replay?.startTime == null ||
    replay?.replayElapsedS == null
  ) {
    return {
      available: false,
      reason: "Race timing or replay data is unavailable.",
    };
  }

  const timestamp =
    replay.startTime + replay.replayElapsedS;

  const histories = timing.records.map((driver) => ({
    driver,
    laps: [
      ...(timing.timeline?.[driver.driver_code] || []),
    ].sort((a, b) => a.lap_number - b.lap_number),
  }));

  const gapSample = findGapSample(
    timing.gap_timeline,
    timestamp
  );

  const drivers = histories.map(({ driver, laps }) => {
    const completed = laps.filter(
      (lap) =>
        lap.lap_end != null &&
        lap.lap_end <= timestamp
    );

    const currentLap = laps.find(
      (lap) =>
        lap.lap_start != null &&
        lap.lap_end != null &&
        lap.lap_start <= timestamp &&
        timestamp < lap.lap_end
    ) || null;

    const latestCompleted =
      completed[completed.length - 1] || null;

    const bestLap = getBestLap(laps, timestamp);
    const tyreSource = currentLap || latestCompleted;

    const sectors = {};

    for (const sector of [1, 2, 3]) {
      const record = getLatestSector(
        laps,
        sector,
        timestamp
      );

      sectors[`sector${sector}`] =
        record?.[`sector_${sector}`] ?? null;
    }

    return {
      driverCode: driver.driver_code,
      driverNumber: driver.driver_number ?? null,
      team: driver.team_name ?? null,
      teamColour: driver.team_colour ?? null,

      position:
        latestCompleted?.position ??
        driver.grid_position ??
        null,

      currentLap: currentLap?.lap_number ?? null,
      latestCompletedLapNumber:
        latestCompleted?.lap_number ?? null,

      completedLaps: completed.length,

      lastLap: latestCompleted?.lap_time ?? null,
      bestLap: bestLap?.lap_time ?? null,

      tyre: tyreSource?.tyre_compound ?? null,
      tyreAge: tyreSource?.tyre_age ?? null,

      ...sectors,

      gapToLeader:
        gapSample?.gaps?.[driver.driver_code] ?? null,
    };
  });

  const currentLap = Math.max(
    0,
    ...drivers.map(
      (driver) =>
        driver.currentLap ??
        driver.latestCompletedLapNumber ??
        0
    )
  );

  const selectedDriverData =
    drivers.find(
      (driver) => driver.driverCode === selectedDriver
    ) || null;

  const raceControlEvents =
    timing.race_control_timeline || [];

  const latestRaceControl = raceControlEvents
    .filter(
      (event) =>
        event.time != null &&
        event.time <= timestamp
    )
    .sort((a, b) => b.time - a.time)[0];

  const raceControl =
    !latestRaceControl ||
    latestRaceControl.message === "AllClear"
      ? "NO ACTIVE FLAG"
      : latestRaceControl.message || "NO ACTIVE FLAG";

  return {
    available: true,

    race: {
      name: raceName || null,
      year: year ?? null,
      roundNumber: roundNumber ?? null,
    },

    selectedDriver: selectedDriver || null,
    selectedDriverData,

    timestamp,
    replayElapsedS: replay.replayElapsedS,
    replayDuration: replay.duration,

    isPlaying: replay.isPlaying,
    playbackSpeed: replay.playbackSpeed,

    currentLap,
    raceControl,

    drivers,
  };
}