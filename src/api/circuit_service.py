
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
            telemetry=False,
            weather=False,
            messages=False,
        )

        fastest_lap = session.laps.pick_fastest()

        if fastest_lap is None:
            raise ValueError("No fastest lap available.")

        position_data = fastest_lap.get_pos_data()

        if position_data is None or position_data.empty:
            raise ValueError("Circuit coordinates unavailable.")

        x = position_data["X"].dropna().tolist()
        y = position_data["Y"].dropna().tolist()

        step = max(1, len(x) // 500)

        x = x[::step]
        y = y[::step]

        return {
            "year": year,
            "round_number": round_number,
            "available": True,
            "x": x,
            "y": y,
        }