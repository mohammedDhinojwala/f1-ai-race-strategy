
import fastf1

YEAR = 2026
ROUND = 2  # Change this to the race you're currently testing

from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]
fastf1.Cache.enable_cache(str(BASE_DIR / ".fastf1-cache"))

session = fastf1.get_session(YEAR, ROUND, "R")
session.load(
    laps=True,
    telemetry=True,
    weather=False,
    messages=True
)

print("\n========== SESSION RESULTS ==========")
print(session.results.columns.tolist())
print(session.results.head(3).to_string())

print("\n========== LAP DATA ==========")
print(session.laps.columns.tolist())
print(session.laps.head(3).to_string())

print("\n========== POSITION DATA ==========")
print(type(session.pos_data))

if isinstance(session.pos_data, dict):
    print("Drivers:", list(session.pos_data.keys())[:5])

    for driver, data in list(session.pos_data.items())[:2]:
        print(f"\nDriver: {driver}")
        print("Columns:", data.columns.tolist())
        print(data.head(3).to_string())
else:
    print(session.pos_data)

print("\n========== SESSION STATUS ==========")
print(session.session_status.head(5).to_string())

print("\n========== TRACK STATUS ==========")
print(session.track_status.head(5).to_string())
