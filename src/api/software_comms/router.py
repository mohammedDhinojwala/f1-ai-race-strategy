from fastapi import APIRouter, HTTPException

from .schemas import ChatRequest
from .service import get_race_feed, send_chat_message


# This declaration was missing.
router = APIRouter(
    prefix="/api/software-comms",
    tags=["Software Comms"],
)


@router.get("/feed/{year}/{round_number}")
def software_comms_feed(year: int, round_number: int):
    try:
        return get_race_feed(
            year=year,
            round_number=round_number,
        )

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not load Software Comms feed: {exc}",
        ) from exc


@router.post("/chat")
def software_comms_chat(request: ChatRequest):
    try:
        return send_chat_message(
            year=request.year,
            round_number=request.round_number,
            message=request.message,
            context=request.context,
        )

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Software Comms could not process the message: {exc}",
        ) from exc