"""Package marker for the RAGorch service."""

__all__ = ["app"]


def __getattr__(name: str):
    if name == "app":  # Lazy import to avoid heavy deps during utility usage
        from .main import app as fastapi_app

        return fastapi_app
    raise AttributeError(name)
