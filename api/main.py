import os
from typing import Literal

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr
from supabase import Client, create_client

load_dotenv()

SUPABASE_URL = os.environ.get("SUPABASE_URL", "")
SUPABASE_SECRET_KEY = os.environ.get("SUPABASE_SECRET_KEY", "")
CORS_ORIGINS = [o.strip() for o in os.environ.get("CORS_ORIGINS", "http://localhost:4200").split(",") if o.strip()]

if not SUPABASE_URL or not SUPABASE_SECRET_KEY:
    raise RuntimeError("SUPABASE_URL and SUPABASE_SECRET_KEY must be set")

sb: Client = create_client(SUPABASE_URL, SUPABASE_SECRET_KEY)

app = FastAPI(title="Kwa Mathe Admin API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

Role = Literal["waiter", "chef"]
Status = Literal["hired", "suspended", "fired"]


class InviteUserRequest(BaseModel):
    email: EmailStr
    name: str
    role: Role


class UpdateUserRequest(BaseModel):
    name: str | None = None
    role: Role | None = None
    status: Status | None = None
    on_leave: bool | None = None


def get_bearer_token(authorization: str | None = Header(default=None)) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    return authorization.split(" ", 1)[1].strip()


def get_current_user(token: str = Depends(get_bearer_token)):
    try:
        res = sb.auth.get_user(token)
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid session") from exc
    user = res.user
    if not user:
        raise HTTPException(status_code=401, detail="Invalid session")
    return user


def require_owner(user=Depends(get_current_user)):
    app_meta = user.app_metadata or {}
    role = app_meta.get("role")
    if role is not None:
        raise HTTPException(status_code=403, detail="Owner access required")
    return user


def serialize_user(user) -> dict:
    app_meta = user.app_metadata or {}
    user_meta = user.user_metadata or {}
    return {
        "id": str(user.id),
        "email": user.email,
        "name": user_meta.get("name") or user_meta.get("full_name") or "",
        "role": app_meta.get("role"),
        "status": user_meta.get("status", "hired"),
        "on_leave": bool(user_meta.get("on_leave", False)),
        "created_at": str(user.created_at) if user.created_at else None,
        "last_sign_in_at": str(user.last_sign_in_at) if user.last_sign_in_at else None,
        "invited_at": str(user.invited_at) if getattr(user, "invited_at", None) else None,
    }


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/users")
def list_users(_owner=Depends(require_owner)):
    users = []
    page = 1
    per_page = 200
    while True:
        res = sb.auth.admin.list_users(page=page, per_page=per_page)
        batch = getattr(res, "users", None) or (res if isinstance(res, list) else [])
        if not batch:
            break
        users.extend(batch)
        if len(batch) < per_page:
            break
        page += 1
    # only managed staff (have role waiter/chef) or show all non-owner users
    staff = [serialize_user(u) for u in users if (u.app_metadata or {}).get("role") in ("waiter", "chef")]
    staff.sort(key=lambda x: (x["name"].lower(), x["email"] or ""))
    return {"users": staff}


@app.post("/users/invite", status_code=201)
def invite_user(payload: InviteUserRequest, _owner=Depends(require_owner)):
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Name is required")
    try:
        res = sb.auth.admin.invite_user_by_email(
            payload.email,
            {
                "data": {
                    "name": name,
                    "full_name": name,
                    "status": "hired",
                    "on_leave": False,
                    "must_set_password": True,
                },
                "app_metadata": {"role": payload.role},
            },
        )
    except Exception as exc:
        detail = getattr(exc, "message", None) or str(exc)
        raise HTTPException(status_code=400, detail=detail) from exc
    user = getattr(res, "user", None) or res
    return {"user": serialize_user(user)}


@app.patch("/users/{user_id}")
def update_user(user_id: str, payload: UpdateUserRequest, _owner=Depends(require_owner)):
    try:
        existing = sb.auth.admin.get_user_by_id(user_id)
    except Exception as exc:
        raise HTTPException(status_code=404, detail="User not found") from exc
    user = getattr(existing, "user", None) or existing
    app_meta = dict(user.app_metadata or {})
    user_meta = dict(user.user_metadata or {})

    if payload.role is not None:
        app_meta["role"] = payload.role
    if payload.name is not None:
        name = payload.name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Name cannot be empty")
        user_meta["name"] = name
        user_meta["full_name"] = name
    if payload.status is not None:
        user_meta["status"] = payload.status
    if payload.on_leave is not None:
        user_meta["on_leave"] = payload.on_leave

    try:
        res = sb.auth.admin.update_user_by_id(
            user_id,
            {"app_metadata": app_meta, "user_metadata": user_meta},
        )
    except Exception as exc:
        detail = getattr(exc, "message", None) or str(exc)
        raise HTTPException(status_code=400, detail=detail) from exc
    updated = getattr(res, "user", None) or res
    return {"user": serialize_user(updated)}


@app.delete("/users/{user_id}")
def delete_user(user_id: str, _owner=Depends(require_owner)):
    # soft delete: mark as fired
    try:
        existing = sb.auth.admin.get_user_by_id(user_id)
    except Exception as exc:
        raise HTTPException(status_code=404, detail="User not found") from exc
    user = getattr(existing, "user", None) or existing
    user_meta = dict(user.user_metadata or {})
    user_meta["status"] = "fired"
    user_meta["on_leave"] = False
    try:
        res = sb.auth.admin.update_user_by_id(user_id, {"user_metadata": user_meta, "ban_duration": "876000h"})
    except Exception as exc:
        detail = getattr(exc, "message", None) or str(exc)
        raise HTTPException(status_code=400, detail=detail) from exc
    updated = getattr(res, "user", None) or res
    return {"user": serialize_user(updated)}
