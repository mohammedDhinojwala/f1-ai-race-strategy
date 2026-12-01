
from pathlib import Path
from threading import Lock
import json
import os

import fastf1
import pandas as pd
import numpy as np


# ==================================================
# 1. PATHS AND CACHE
# ==================================================

BASE_DIR = Path(__file__).resolve().parents[2]

CACHE_DIR = BASE_DIR / ".fastf1-cache"
RACE_DATA_CACHE_DIR = CACHE_DIR / "race-data"

CACHE_DIR.mkdir(parents=True, exist_ok=True)
RACE_DATA_CACHE_DIR.mkdir(parents=True, exist_ok=True)

fastf1.Cache.enable_cache(str(CACHE_DIR))

_session_lock = Lock()

REPLAY_INTERVAL = "200ms"

# Increase this whenever the processed response structure changes.
CACHE_VERSION = 5


# ==================================================
# 2. HELPER FUNCTIONS
# ==================================================

def _is_missing(value):
    try:
        return bool(pd.isna(value))
    except (TypeError, ValueError):
        return False


def _safe_int(value):
    if _is_missing(value):
        return None

    try:
        return int(value)
    except (TypeError, ValueError, OverflowError):
        return None


def _safe_float(value):
    if _is_missing(value):
        return None

    try:
        return float(value)
    except (TypeError, ValueError, OverflowError):
        return None


def _seconds(value):
    if _is_missing(value):
        return None

    try:
        return float(pd.Timedelta(value).total_seconds())
    except (TypeError, ValueError, OverflowError):
        return None


def _format_lap_time(value):
    seconds = _seconds(value)

    if seconds is None:
        return None

    minutes = int(seconds // 60)
    remaining = seconds - (minutes * 60)

    return f"{minutes}:{remaining:06.3f}"


def _format_gap(value):
    seconds = _seconds(value)

    if seconds is None:
        return None

    if abs(seconds) < 0.0005:
        return "LEADER"

    return f"+{seconds:.3f}s"


def _team_colour(value):
    if _is_missing(value):
        return None

    return f"#{str(value).strip().lstrip('#')}"


# ==================================================
# 3. LOAD SELECTED RACE
# ==================================================

def _load_race_session(year, round_number):

    session = fastf1.get_session(
        year,
        round_number,
        "R",
    )

    session.load(
        laps=True,
        telemetry=True,
        weather=True,
        messages=False,
    )

    return session


# ==================================================
# 4. TRACK MAP DATA
# ==================================================

def _build_track(session):

    fastest_lap = session.laps.pick_fastest()

    if fastest_lap is None:
        raise ValueError("No fastest lap is available.")

    telemetry = fastest_lap.get_telemetry()

    if telemetry is None or telemetry.empty:
        raise ValueError("No circuit telemetry is available.")

    required = ["X", "Y", "SessionTime"]

    missing = [
        column
        for column in required
        if column not in telemetry.columns
    ]

    if missing:
        raise ValueError(
            f"Circuit telemetry is missing columns: {missing}"
        )

    points = telemetry[required].dropna(
        subset=["X", "Y", "SessionTime"]
    ).copy()

    if len(points) < 20:
        raise ValueError("Insufficient circuit coordinates.")

    points["session_seconds"] = pd.to_timedelta(
        points["SessionTime"],
        errors="coerce",
    ).dt.total_seconds()

    sector_1_end = _seconds(
        fastest_lap.get("Sector1SessionTime")
    )

    sector_2_end = _seconds(
        fastest_lap.get("Sector2SessionTime")
    )

    points["sector"] = 3

    if sector_2_end is not None:
        points.loc[
            points["session_seconds"] <= sector_2_end,
            "sector",
        ] = 2

    if sector_1_end is not None:
        points.loc[
            points["session_seconds"] <= sector_1_end,
            "sector",
        ] = 1

    max_points = 900
    step = max(1, len(points) // max_points)

    points = points.iloc[::step]

    return {
        "available": True,
        "driver_number": str(fastest_lap["DriverNumber"]),
        "lap_number": _safe_int(
            fastest_lap.get("LapNumber")
        ),
        "lap_time": str(fastest_lap.get("LapTime")),
        "source": "fastf1_lap_telemetry",
        "sample_count": len(points),
        "x": points["X"].astype(float).tolist(),
        "y": points["Y"].astype(float).tolist(),
        "sectors": points["sector"].astype(int).tolist(),
        "sector_boundaries": {
            "sector_1_end": sector_1_end,
            "sector_2_end": sector_2_end,
        },
    }


# ==================================================
# 5. DRIVER REPLAY DATA
# ==================================================

def _build_replay(session):

    results = session.results

    if results is None or results.empty:
        raise ValueError("Race driver results are unavailable.")

    drivers = []
    position_samples = {}

    for _, driver in results.iterrows():

        driver_number = str(driver["DriverNumber"])
        driver_code = str(driver["Abbreviation"])

        drivers.append({
            "driver_number": driver_number,
            "driver_code": driver_code,
            "full_name": str(driver.get("FullName", "")),
            "team": str(driver.get("TeamName", "")),
            "team_colour": _team_colour(
                driver.get("TeamColor")
            ),
            "grid_position": _safe_int(
                driver.get("GridPosition")
            ),
            "status": str(driver.get("Status", "")),
        })

        driver_laps = session.laps.pick_drivers(
            driver_number
        )

        if driver_laps.empty:
            position_samples[driver_code] = []
            continue

        telemetry = driver_laps.get_telemetry()

        required = ["SessionTime", "X", "Y"]

        if (
            telemetry is None
            or telemetry.empty
            or not all(
                column in telemetry.columns
                for column in required
            )
        ):
            position_samples[driver_code] = []
            continue

        columns = required.copy()

        if "Speed" in telemetry.columns:
            columns.append("Speed")

        data = telemetry[columns].copy()

        if "Speed" not in data.columns:
            data["Speed"] = float("nan")

        data["SessionTime"] = pd.to_timedelta(
            data["SessionTime"],
            errors="coerce",
        )

        data = data.dropna(
            subset=["SessionTime", "X", "Y"]
        )

        data = data.sort_values("SessionTime")

        data = data.drop_duplicates(
            subset=["SessionTime"],
            keep="last",
        )

        if len(data) < 2:
            position_samples[driver_code] = []
            continue

        data = data.set_index("SessionTime")

        resampled = data.resample(
            REPLAY_INTERVAL
        ).mean()

        resampled[["X", "Y", "Speed"]] = (
            resampled[["X", "Y", "Speed"]]
            .interpolate(
                method="linear",
                limit=2,
            )
        )

        resampled = resampled.dropna(
            subset=["X", "Y"]
        )

        samples = []

        for timestamp, row in resampled.iterrows():

            speed = row["Speed"]

            samples.append([
                round(timestamp.total_seconds(), 2),
                round(float(row["X"]), 2),
                round(float(row["Y"]), 2),
                (
                    None
                    if _is_missing(speed)
                    else round(float(speed), 2)
                ),
            ])

        position_samples[driver_code] = samples

    all_times = [
        sample[0]
        for samples in position_samples.values()
        for sample in samples
    ]

    replay_start = min(all_times) if all_times else None
    replay_end = max(all_times) if all_times else None

    return {
        "source": "fastf1_driver_telemetry",
        "sample_rate_hz": 5,
        "interval_ms": 200,
        "start_time": replay_start,
        "end_time": replay_end,
        "duration": (
            round(replay_end - replay_start, 2)
            if replay_start is not None
            and replay_end is not None
            else None
        ),
        "drivers": drivers,
        "position_samples": position_samples,
    }


# ==================================================
# 6. RACE METADATA
# ==================================================

def _build_metadata(session, year, round_number):

    event = getattr(session, "event", None)

    event_name = "Unknown event"
    country = None
    location = None

    if event is not None:
        try:
            event_name = str(
                event.get("EventName", event_name)
            )

            country = (
                None
                if _is_missing(event.get("Country"))
                else str(event.get("Country"))
            )

            location = (
                None
                if _is_missing(event.get("Location"))
                else str(event.get("Location"))
            )

        except Exception:
            pass

    return {
        "year": int(year),
        "round_number": int(round_number),
        "event_name": event_name,
        "country": country,
        "location": location,
        "session": "Race",
        "source": "FastF1",
    }


# ==================================================
# 7.1 HISTORICAL GAP TIMELINE
# ==================================================

def _build_gap_timeline(session):
    """Build an estimated one-second gap timeline from FastF1 lap telemetry.

    Each driver's telemetry distance is normalized within each lap. The lap
    number makes progress continuous across laps. For each second, the gap is
    estimated by finding when the car ahead crossed the same progress point.
    """
    laps = session.laps
    if laps is None or laps.empty:
        return {
            "available": False,
            "source": "FastF1 lap telemetry",
            "method": "same_track_progress_crossing_time",
            "interval_seconds": 1,
            "samples": [],
        }

    driver_progress = {}

    for driver_number, driver_laps in laps.groupby("DriverNumber"):
        code_values = driver_laps["Driver"].dropna().astype(str)
        if code_values.empty:
            continue
        code = code_values.iloc[0]
        samples = []

        driver_lap_objects = laps.pick_drivers(str(driver_number))

        for _, lap in driver_laps.sort_values("LapNumber").iterrows():
            lap_number = _safe_int(lap.get("LapNumber"))
            if lap_number is None:
                continue

            try:
                lap_object = driver_lap_objects.pick_laps(lap_number)
                telemetry = lap_object.get_telemetry()
            except Exception as exc:
                print(f"Gap telemetry unavailable for {code} lap {lap_number}: {exc}")
                continue

            if telemetry is None or telemetry.empty:
                continue
            if "Distance" not in telemetry.columns or "SessionTime" not in telemetry.columns:
                continue

            data = telemetry[["Distance", "SessionTime"]].copy()
            data["Distance"] = pd.to_numeric(data["Distance"], errors="coerce")
            data["SessionTime"] = pd.to_timedelta(
                data["SessionTime"], errors="coerce"
            ).dt.total_seconds()
            data = data.dropna(subset=["Distance", "SessionTime"])
            data = data.sort_values("SessionTime").drop_duplicates(
                subset=["SessionTime"], keep="last"
            )

            if len(data) < 2:
                continue

            lap_distance = float(data["Distance"].max())
            if not np.isfinite(lap_distance) or lap_distance <= 0:
                continue

            # Distance fraction avoids requiring a hard-coded circuit length.
            fractions = (data["Distance"].to_numpy(dtype=float) / lap_distance)
            fractions = np.clip(fractions, 0.0, 1.0)
            progress = (lap_number - 1) + fractions
            times = data["SessionTime"].to_numpy(dtype=float)

            for timestamp, race_progress in zip(times, progress):
                samples.append((float(timestamp), float(race_progress)))

        if len(samples) >= 2:
            samples.sort(key=lambda item: item[0])
            # Keep one sample per timestamp and enforce non-decreasing progress.
            deduped = {}
            for timestamp, progress in samples:
                deduped[timestamp] = progress
            ordered = sorted(deduped.items())
            times = np.asarray([item[0] for item in ordered], dtype=float)
            progress = np.asarray([item[1] for item in ordered], dtype=float)
            progress = np.maximum.accumulate(progress)

            if len(times) >= 2 and times[-1] > times[0]:
                driver_progress[code] = {
                    "times": times,
                    "progress": progress,
                }

    if len(driver_progress) < 2:
        return {
            "available": False,
            "source": "FastF1 lap telemetry",
            "method": "same_track_progress_crossing_time",
            "interval_seconds": 1,
            "samples": [],
            "note": "Insufficient driver distance telemetry to calculate gaps.",
        }

    start_time = min(item["times"][0] for item in driver_progress.values())
    end_time = max(item["times"][-1] for item in driver_progress.values())
    first_second = int(np.ceil(start_time))
    last_second = int(np.floor(end_time))

    timeline = []

    for second in range(first_second, last_second + 1):
        active = {}

        for code, data in driver_progress.items():
            times = data["times"]
            progress = data["progress"]
            if second < times[0] or second > times[-1]:
                continue
            current_progress = float(np.interp(second, times, progress))
            active[code] = (current_progress, data)

        if len(active) < 2:
            continue

        # The current running order is based on progress around the lap.
        ordered = sorted(
            active.items(),
            key=lambda item: item[1][0],
            reverse=True,
        )

        gaps = {}
        for index, (code, (current_progress, _)) in enumerate(ordered):
            if index == 0:
                gaps[code] = None
                continue

            ahead_code, (_, ahead_data) = ordered[index - 1]
            ahead_times = ahead_data["times"]
            ahead_progress = ahead_data["progress"]

            # Find when the car ahead crossed this driver's current progress.
            # np.interp requires ascending x values; repeated progress values
            # can occur in stationary/low-speed telemetry, so collapse them.
            unique_progress, unique_indices = np.unique(
                ahead_progress, return_index=True
            )
            if len(unique_progress) < 2:
                gaps[code] = None
                continue

            crossing_time = float(
                np.interp(
                    current_progress,
                    unique_progress,
                    ahead_times[unique_indices],
                )
            )
            gap_seconds = max(0.0, float(second) - crossing_time)
            gaps[code] = round(gap_seconds, 3)

        timeline.append({
    "time": second,
    "order": [code for code, _ in ordered],
    "gaps": gaps,
})

    return {
        "available": bool(timeline),
        "source": "FastF1 lap telemetry",
        "method": "same_track_progress_crossing_time",
        "interval_seconds": 1,
        "samples": timeline,
        "note": "Telemetry-derived historical estimates, not official timing gaps.",
    }


# ==================================================
# 7. TIMING TOWER DATA
# ==================================================

def _build_timing_tower(session):

    results = session.results
    laps = session.laps

    if results is None or results.empty or laps is None:
        return {
            "available": False,
            "records": [],
            "timeline": {},
            "race_control_timeline": [],
        }

    timeline = {}
    records = []

    # Build a chronological lap history for each driver.
    for _, driver in results.iterrows():

        number = str(driver["DriverNumber"])
        code = str(driver["Abbreviation"])

        driver_laps = laps[
            laps["DriverNumber"].astype(str) == number
        ].copy()

        driver_laps = driver_laps.sort_values("LapNumber")

        history = []

        for _, lap in driver_laps.iterrows():

            history.append({
                "lap_number": _safe_int(lap.get("LapNumber")),

                "lap_start": _seconds(lap.get("LapStartTime")),
                "lap_end": _seconds(lap.get("Time")),

                "lap_time": _format_lap_time(lap.get("LapTime")),

                "position": _safe_int(lap.get("Position")),

                "sector_1": _format_lap_time(lap.get("Sector1Time")),
                "sector_2": _format_lap_time(lap.get("Sector2Time")),
                "sector_3": _format_lap_time(lap.get("Sector3Time")),

                "sector_1_time": _seconds(
                    lap.get("Sector1SessionTime")
                ),
                "sector_2_time": _seconds(
                    lap.get("Sector2SessionTime")
                ),
                "sector_3_time": _seconds(
                    lap.get("Sector3SessionTime")
                ),

                "tyre_compound": (
                    None
                    if _is_missing(lap.get("Compound"))
                    else str(lap.get("Compound"))
                ),

                "tyre_age": _safe_int(lap.get("TyreLife")),
            })

        timeline[code] = history

        records.append({
            "driver_number": number,
            "driver_code": code,
            "team_colour": _team_colour(driver.get("TeamColor")),
            "grid_position": _safe_int(driver.get("GridPosition")),
        })

    # Build race-control history.
    race_control_timeline = []

    try:
        track_status = session.track_status

        if track_status is not None and not track_status.empty:

            for _, row in track_status.iterrows():

                race_control_timeline.append({
                    "time": _seconds(row.get("Time")),
                    "status": str(row.get("Status", "")),
                    "message": str(row.get("Message", "")),
                })

    except Exception as exc:
        print(f"Race control history unavailable: {exc}")

    race_control_timeline.sort(
        key=lambda item: (
            item["time"] if item["time"] is not None else -1
        )
    )

    gap_timeline = _build_gap_timeline(session)

    return {
        "available": True,
        "source": "FastF1 lap history",
        "records": records,
        "timeline": timeline,
        "race_control_timeline": race_control_timeline,
        "gap_type": "telemetry_estimate",
        "gap_timeline": gap_timeline,
    }

# ==================================================
# 8. CENTRAL RACE DATA MANAGER
# ==================================================

def get_race_data(year: int, round_number: int):
    """
    Load the selected race once, build all data sections,
    save the processed response, and reuse it.
    """

    cache_file = (
        RACE_DATA_CACHE_DIR
        / f"race_{year}_{round_number}.json"
    )

    # Reuse cache only when it has the current schema.
    if cache_file.exists():

        try:
            with cache_file.open(
                "r",
                encoding="utf-8",
            ) as file:
                cached_data = json.load(file)

            if (
                cached_data.get("cache_version")
                == CACHE_VERSION
                and "timing" in cached_data
            ):
                return cached_data

        except (json.JSONDecodeError, OSError):
            pass

    with _session_lock:

        # Check again after acquiring the lock.
        if cache_file.exists():

            try:
                with cache_file.open(
                    "r",
                    encoding="utf-8",
                ) as file:
                    cached_data = json.load(file)

                if (
                    cached_data.get("cache_version")
                    == CACHE_VERSION
                    and "timing" in cached_data
                ):
                    return cached_data

            except (json.JSONDecodeError, OSError):
                pass

        print(
            f"Building central race dataset: "
            f"{year} Round {round_number}"
        )

        session = _load_race_session(
            year,
            round_number,
        )

        # Build every section from the same session.
        track = _build_track(session)
        replay = _build_replay(session)
        timing = _build_timing_tower(session)

        results = session.results

        # ------------------------------------------
        # DRIVER INFORMATION
        # ------------------------------------------

        drivers = []

        if results is not None and not results.empty:

            for _, row in results.iterrows():

                drivers.append({
                    "driver_number": str(
                        row.get("DriverNumber", "")
                    ),
                    "driver_code": str(
                        row.get("Abbreviation", "")
                    ),
                    "full_name": str(
                        row.get("FullName", "")
                    ),
                    "team": str(
                        row.get("TeamName", "")
                    ),
                    "team_colour": _team_colour(
                        row.get("TeamColor")
                    ),
                    "grid_position": _safe_int(
                        row.get("GridPosition")
                    ),
                })

        # ------------------------------------------
        # LAP AND TYRE INFORMATION
        # ------------------------------------------

        laps_data = []

        laps = session.laps

        if laps is not None and not laps.empty:

            for _, row in laps.iterrows():

                laps_data.append({
                    "driver_number": str(
                        row.get("DriverNumber", "")
                    ),
                    "driver_code": str(
                        row.get("Driver", "")
                    ),
                    "lap_number": _safe_int(
                        row.get("LapNumber")
                    ),
                    "lap_time_seconds": _seconds(
                        row.get("LapTime")
                    ),
                    "sector_1_seconds": _seconds(
                        row.get("Sector1Time")
                    ),
                    "sector_2_seconds": _seconds(
                        row.get("Sector2Time")
                    ),
                    "sector_3_seconds": _seconds(
                        row.get("Sector3Time")
                    ),
                    "tyre_compound": (
                        None
                        if _is_missing(
                            row.get("Compound")
                        )
                        else str(row.get("Compound"))
                    ),
                    "tyre_age": _safe_float(
                        row.get("TyreLife")
                    ),
                    "stint": _safe_int(
                        row.get("Stint")
                    ),
                    "pit_in": _seconds(
                        row.get("PitInTime")
                    ),
                    "pit_out": _seconds(
                        row.get("PitOutTime")
                    ),
                })

        # ------------------------------------------
        # WEATHER DATA (OPTIONAL)
        # ------------------------------------------

        weather_data = []

        try:
            weather = session.weather_data

            if weather is not None and not weather.empty:

                for _, row in weather.iterrows():

                    weather_data.append({
                        "session_time": _seconds(
                            row.get("Time")
                        ),
                        "air_temperature": _safe_float(
                            row.get("AirTemp")
                        ),
                        "track_temperature": _safe_float(
                            row.get("TrackTemp")
                        ),
                        "humidity": _safe_float(
                            row.get("Humidity")
                        ),
                        "pressure": _safe_float(
                            row.get("Pressure")
                        ),
                        "rainfall": (
                            None
                            if _is_missing(
                                row.get("Rainfall")
                            )
                            else bool(row.get("Rainfall"))
                        ),
                        "wind_direction": _safe_int(
                            row.get("WindDirection")
                        ),
                        "wind_speed": _safe_float(
                            row.get("WindSpeed")
                        ),
                    })

        except Exception as exc:
            print(
                f"Weather data unavailable for "
                f"{year} Round {round_number}: {exc}"
            )

            weather_data = []

        # ------------------------------------------
        # COMPLETE SHARED RACE DATA
        # ------------------------------------------

        response = {
            "cache_version": CACHE_VERSION,
            "available": True,

            "metadata": _build_metadata(
                session,
                year,
                round_number,
            ),

            "drivers": drivers,

            "track": track,

            "replay": replay,

            "timing": timing,

            "laps": {
                "available": bool(laps_data),
                "records": laps_data,
            },

            "tyres": {
                "available": bool(laps_data),
                "source": "FastF1 lap data",
            },

            "weather": {
                "available": bool(weather_data),
                "records": weather_data,
            },

            "pit_stops": {
                "available": bool(laps_data),
                "note": (
                    "Pit in/out timestamps are included "
                    "in lap records where available."
                ),
            },
        }

        # ------------------------------------------
        # SAVE PROCESSED DATA
        # ------------------------------------------

        temporary_file = cache_file.with_suffix(".tmp")

        with temporary_file.open(
            "w",
            encoding="utf-8",
        ) as file:

            json.dump(
                response,
                file,
                separators=(",", ":"),
                allow_nan=False,
            )

        os.replace(
            temporary_file,
            cache_file,
        )

        print(
            f"Central race dataset saved: "
            f"{year}-{round_number}"
        )

        return response


# ==================================================
# 9. OLD ENDPOINT COMPATIBILITY
# ==================================================

def get_circuit_map(year: int, round_number: int):

    data = get_race_data(year, round_number)

    return {
        "year": year,
        "round_number": round_number,
        **data["track"],
    }


def get_circuit_replay(year: int, round_number: int):

    data = get_race_data(year, round_number)

    return {
        "year": year,
        "round_number": round_number,
        "available": True,
        "replay": data["replay"],
    }
