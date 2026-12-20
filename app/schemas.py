"""Pydantic v2 request models for FastAPI routes."""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class SignupRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    username: str = Field(..., min_length=1, max_length=64)
    email: EmailStr = Field(..., max_length=128)
    password: str = Field(..., min_length=8)

    @field_validator("username", "password", mode="before")
    @classmethod
    def _must_be_str(cls, value: Any) -> Any:
        if not isinstance(value, str):
            raise ValueError("must be a string")
        return value

    @field_validator("email", mode="before")
    @classmethod
    def _email_must_be_str(cls, value: Any) -> Any:
        if not isinstance(value, str):
            raise ValueError("must be a string")
        if len(value) > 128:
            raise ValueError("email must be at most 128 characters")
        return value


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    username: str
    password: str
    remember: bool = False

    @field_validator("username", "password", mode="before")
    @classmethod
    def _must_be_str(cls, value: Any) -> Any:
        if not isinstance(value, str):
            raise ValueError("must be a string")
        return value


class ApiKeyRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    api_key: str | None = None


class CreateSeedResponse(BaseModel):
    message: str
    status: str
    seed_id: int | None = None


class ErrorResponse(BaseModel):
    success: bool = False
    message: str | None = None
    error: str | None = None
