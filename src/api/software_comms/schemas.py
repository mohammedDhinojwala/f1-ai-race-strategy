from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    year: int = Field(ge=2018, le=2100)
    round_number: int = Field(ge=1, le=30)
    message: str = Field(min_length=1, max_length=2000)

    # Current race snapshot sent by the frontend.
    context: dict[str, Any] | None = None


class CommsMessage(BaseModel):
    id: str
    role: str
    content: str
    created_at: str
    kind: str = "chat"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()