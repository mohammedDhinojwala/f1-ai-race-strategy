# """Minimal FastF1 historical race loader for Phase 2."""

# from pathlib import Path
# import threading

# import fastf1

# _FASTF1_LOCK = threading.Lock()
# _CACHE_DIR = Path(__file__).resolve().parents[2] / "notebooks" / "f1_cache"
# _CACHE_DIR.mkdir(parents=True, exist_ok=True)
# fastf1.Cache.enable_cache(str(_CACHE_DIR))


# def _clean(value):
#     if value is None:
#         return None
#     try:
#         if value != value:
#             return None
#     except (TypeError, ValueError):
#         pass
#     if hasattr(value, "total_seconds"):
#         return round(value.total_seconds(), 3)
#     if hasattr(value, "item"):
#         try:
#             value = value.item()
#         except (ValueError, TypeError):
#             pass
#     return value


# def get_historical_race_summary(year: int, round_number: int) -> dict:
#     with _FASTF1_LOCK:
#         session = fastf1.get_session(int(year), int(round_number), "R")
#         session.load(telemetry=False, laps=True, weather=False, messages=False)

#         event = session.event
#         results = []
#         for row in session.results.itertuples(index=False):
#             results.append({
#                 "driver_number": _clean(getattr(row, "DriverNumber", None)),
#                 "driver_code": _clean(getattr(row, "Abbreviation", None)),
#                 "full_name": _clean(getattr(row, "FullName", None)),
#                 "team": _clean(getattr(row, "TeamName", None)),
#                 "position": _clean(getattr(row, "Position", None)),
#                 "grid_position": _clean(getattr(row, "GridPosition", None)),
#                 "status": _clean(getattr(row, "Status", None)),
#             })

#         laps = []
#         columns = ["Driver", "LapNumber", "LapTime", "Sector1Time", "Sector2Time",
#                    "Sector3Time", "Compound", "TyreLife", "Position", "PitInTime", "PitOutTime"]
#         available = [column for column in columns if column in session.laps.columns]
#         for row in session.laps[available].itertuples(index=False, name=None):
#             item = dict(zip(available, row))
#             laps.append({
#                 "driver_code": _clean(item.get("Driver")),
#                 "lap_number": _clean(item.get("LapNumber")),
#                 "lap_time_seconds": _clean(item.get("LapTime")),
#                 "sector1_seconds": _clean(item.get("Sector1Time")),
#                 "sector2_seconds": _clean(item.get("Sector2Time")),
#                 "sector3_seconds": _clean(item.get("Sector3Time")),
#                 "compound": _clean(item.get("Compound")),
#                 "tyre_life": _clean(item.get("TyreLife")),
#                 "position": _clean(item.get("Position")),
#                 "pit_in": _clean(item.get("PitInTime")) is not None,
#                 "pit_out": _clean(item.get("PitOutTime")) is not None,
#             })

#         lap_numbers = session.laps["LapNumber"].dropna() if "LapNumber" in session.laps else []
#         return {
#             "year": int(year),
#             "round_number": int(round_number),
#             "session_type": "R",
#             "event_name": _clean(event.get("EventName")),
#             "circuit": _clean(event.get("Location")),
#             "country": _clean(event.get("Country")),
#             "total_laps": int(lap_numbers.max()) if len(lap_numbers) else None,
#             "results": results,
#             "laps": laps,
#             "source": "FastF1 historical session data",
#         }
