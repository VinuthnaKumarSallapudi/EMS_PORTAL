from uuid import UUID

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.core.security import decode_token
from app.db.session import create_session_with_retry
from app.models.project_member import ProjectMember
from app.models.user import User
from app.schemas.message import MessageCreate, WebSocketMessage
from app.services.message_service import create_message
from app.websocket.manager import manager

router = APIRouter()


@router.websocket("/ws/chat")
async def chat_socket(websocket: WebSocket, token: str) -> None:
    try:
        payload = decode_token(token)
        if payload.get("type") != "access":
            await websocket.close(code=1008)
            return
        user_id = UUID(payload["sub"])
    except Exception:
        await websocket.close(code=1008)
        return

    try:
        db = create_session_with_retry()
        user = db.get(User, user_id)
        if not user or user.is_deleted or not user.is_active:
            db.close()
            await websocket.close(code=1008)
            return
    except Exception:
        await websocket.close(code=1013)
        return

    await manager.connect(user.id, websocket)
    try:
        while True:
            data = await websocket.receive_json()
            incoming = WebSocketMessage.model_validate(data)
            message = create_message(
                db,
                user,
                MessageCreate(
                    receiver_id=incoming.receiver_id,
                    project_id=incoming.project_id,
                    message=incoming.message,
                ),
            )
            payload = {
                "id": str(message.id),
                "sender_id": str(message.sender_id),
                "receiver_id": str(message.receiver_id) if message.receiver_id else None,
                "project_id": str(message.project_id) if message.project_id else None,
                "message": message.message,
                "created_at": message.created_at.isoformat() if message.created_at else None,
            }
            await manager.send_to_user(user.id, payload)
            if message.receiver_id:
                await manager.send_to_user(message.receiver_id, payload)
            elif message.project_id:
                recipients = db.scalars(
                    select(User.id)
                    .join(ProjectMember, ProjectMember.user_id == User.id)
                    .where(
                        ProjectMember.project_id == message.project_id,
                        User.id != user.id,
                        User.is_deleted.is_(False),
                        User.is_active.is_(True),
                    )
                ).all()
                for recipient_id in recipients:
                    await manager.send_to_user(recipient_id, payload)
    except WebSocketDisconnect:
        manager.disconnect(user.id, websocket)
    finally:
        db.close()
