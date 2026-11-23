
import json
from pathlib import Path
import time

import requests

BASE_URL = "https://api.openf1.org/v1"

PROJECT_DIR = Path(__file__).resolve().parents[2]
CACHE_DIR = PROJECT_DIR / ".openf1-cache"
CACHE_DIR.mkdir(parents=True, exist_ok=True)

TIMEOUT = 45


def fetch_openf1(endpoint: str, params: dict):
    """Fetch OpenF1 data and cache it locally."""

    cache_name = endpoint + "_" + "_".join(
        f"{key}-{value}" for key, value in sorted(params.items())
    )
    cache_file = CACHE_DIR / f"{cache_name}.json"

    if cache_file.exists():
        with cache_file.open("r", encoding="utf-8") as file:
            return json.load(file)

    response = requests.get(
        f"{BASE_URL}/{endpoint}",
        params=params,
        timeout=TIMEOUT
    )
    response.raise_for_status()

    data = response.json()

    with cache_file.open("w", encoding="utf-8") as file:
        json.dump(data, file)

    return data


def get_race_data(session_key):
    drivers = fetch_openf1(
        "drivers",
        {"session_key": session_key}
    )

    locations = []

    for driver in drivers:
        driver_number = driver["driver_number"]

        driver_locations = fetch_openf1(
            "location",
            {
                "session_key": session_key,
                "driver_number": driver_number
            }
        )

        # Keep every 10th GPS point to reduce response size
        locations.extend(driver_locations[::10])

        time.sleep(0.4)

    return {
        "session_key": session_key,
        "drivers": drivers,
        "laps": fetch_openf1("laps", {"session_key": session_key}),
        "locations": locations,
        "intervals": fetch_openf1("intervals", {"session_key": session_key}),
        "stints": fetch_openf1("stints", {"session_key": session_key}),
        "pit_stops": fetch_openf1("pit", {"session_key": session_key}),
        "positions": fetch_openf1("position", {"session_key": session_key}),
    }