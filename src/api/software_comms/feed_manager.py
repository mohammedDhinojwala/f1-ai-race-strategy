from collections import defaultdict
from threading import Lock
from uuid import uuid4

from .schemas import utc_now_iso


class FeedManager:
    """In-memory Software Comms feed for the first milestone."""

    def __init__(self):
        self._feeds = defaultdict(list)
        self._lock = Lock()

    def get_feed(self, race_id: str):
        with self._lock:
            if not self._feeds[race_id]:
                self._feeds[race_id].append({
                    "id": str(uuid4()),
                    "role": "engineer",
                    "kind": "system",
                    "content": (
                        "Race Engineer online. Ask me a question to start "
                        "the conversation. Live race intelligence will be "
                        "connected in the next milestone."
                    ),
                    "created_at": utc_now_iso(),
                })

            return list(self._feeds[race_id])

    def add_message(
        self,
        race_id: str,
        role: str,
        content: str,
        kind: str = "chat",
    ):
        message = {
            "id": str(uuid4()),
            "role": role,
            "kind": kind,
            "content": content,
            "created_at": utc_now_iso(),
        }

        with self._lock:
            self._feeds[race_id].append(message)
            self._feeds[race_id] = self._feeds[race_id][-100:]

        return message


feed_manager = FeedManager()