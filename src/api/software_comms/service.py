from .feed_manager import feed_manager


def get_race_feed(year: int, round_number: int):
    race_id = f"{year}-{round_number}"

    return {
        "race_id": race_id,
        "messages": feed_manager.get_feed(race_id),
    }


def build_engineer_reply(message: str, context: dict | None):
    if not context or not context.get("available"):
        return (
            "I received your question, but current race data is "
            "not available yet. Make sure the selected race has "
            "loaded and the replay has started."
        )

    driver = context.get("selectedDriverData")
    driver_code = context.get("selectedDriver") or "No driver selected"

    if not driver:
        return (
            f"I can see the race replay at lap "
            f"{context.get('currentLap', '—')}, but I could not "
            f"find {driver_code} in the loaded timing data. "
            "Please check the selected driver and race."
        )

    position = driver.get("position")
    lap = context.get("currentLap")
    tyre = driver.get("tyre")
    tyre_age = driver.get("tyreAge")
    last_lap = driver.get("lastLap")
    best_lap = driver.get("bestLap")
    gap = driver.get("gapToLeader")
    race_control = context.get("raceControl")

    lines = [
        f"Current race snapshot for {driver_code}:",
        f"Lap: {lap if lap is not None else 'unavailable'}",
        f"Position: {position if position is not None else 'unavailable'}",
        f"Tyre: {tyre or 'unavailable'}",
        f"Tyre age: {tyre_age if tyre_age is not None else 'unavailable'}",
        f"Last lap: {last_lap or 'unavailable'}",
        f"Best lap: {best_lap or 'unavailable'}",
        (
            f"Gap to leader: {gap:.3f}s"
            if isinstance(gap, (int, float))
            else "Gap to leader: unavailable"
        ),
        f"Race control: {race_control or 'unavailable'}",
        "",
        "This is a live replay-data summary, not yet a strategy "
        "recommendation. Strategy analysis and LLM reasoning "
        "will be connected in later phases.",
    ]

    return "\n".join(lines)


def send_chat_message(
    year: int,
    round_number: int,
    message: str,
    context: dict | None = None,
):
    race_id = f"{year}-{round_number}"

    feed_manager.add_message(
        race_id=race_id,
        role="user",
        content=message.strip(),
    )

    engineer_reply = build_engineer_reply(
        message=message,
        context=context,
    )

    feed_manager.add_message(
        race_id=race_id,
        role="engineer",
        content=engineer_reply,
    )

    return {
        "race_id": race_id,
        "messages": feed_manager.get_feed(race_id),
    }