
from pathlib import Path
from threading import Lock

import fastf1

BASE_DIR = Path(__file__).resolve().parents[2]
CACHE_DIR = BASE_DIR / ".fastf1-cache"

CACHE_DIR.mkdir(parents=True, exist_ok=True)
fastf1.Cache.configure(cache_dir=str(CACHE_DIR))

_session_lock = Lock()


def get_circuit_map(year: int, round_number: int):

    with _session_lock:

        session = fastf1.get_session(year, round_number, "R")

        session.load(
            laps=True,
            telemetry=True,
            weather=False,
            messages=False,
        )

        # Identify the fastest lap and its driver.
        fastest_lap = session.laps.pick_fastest()

        if fastest_lap is None:
            raise ValueError("No fastest lap available.")

        driver_number = str(fastest_lap["DriverNumber"])

        # Get the driver's full-session position telemetry.
        driver_positions = session.pos_data.get(driver_number)

        if driver_positions is None or driver_positions.empty:
            raise ValueError(
                f"No position telemetry available for driver {driver_number}."
            )

        # Isolate the fastest lap using session-relative timestamps.
        lap_start = fastest_lap["LapStartTime"]
        lap_end = lap_start + fastest_lap["LapTime"]

        lap_positions = driver_positions[
            (driver_positions["SessionTime"] >= lap_start) &
            (driver_positions["SessionTime"] <= lap_end)
        ].copy()

        # Keep valid coordinate pairs.
        lap_positions = lap_positions[
            ["X", "Y"]
        ].dropna()

        if len(lap_positions) < 20:
            raise ValueError(
                f"Insufficient position samples for fastest lap. "
                f"Found {len(lap_positions)} samples."
            )

        # Preserve sample order while reducing payload size.
        max_points = 500
        step = max(1, len(lap_positions) // max_points)

        lap_positions = lap_positions.iloc[::step]

        x = lap_positions["X"].tolist()
        y = lap_positions["Y"].tolist()

        return {
            "year": year,
            "round_number": round_number,
            "available": True,
            "driver_number": driver_number,
            "lap_number": int(fastest_lap["LapNumber"]),
            "lap_time": str(fastest_lap["LapTime"]),
            "source": "fastest_lap_position_data",
            "sample_count": len(x),
            "x": x,
            "y": y,
        }
