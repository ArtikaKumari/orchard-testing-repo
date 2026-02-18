from pathlib import Path

from RAGorch.config import get_settings


def test_get_settings_creates_storage(monkeypatch, tmp_path):
    get_settings.cache_clear()  # type: ignore[attr-defined]
    storage_root = tmp_path / "storage"
    monkeypatch.setenv('RAGORCH_STORAGE_ROOT', str(storage_root))

    settings = get_settings()
    assert settings.storage_root == Path(str(storage_root))
    assert (settings.storage_root / 'jobs').exists()
    assert (settings.storage_root / 'logs').exists()

    get_settings.cache_clear()  # type: ignore[attr-defined]
    monkeypatch.delenv('RAGORCH_STORAGE_ROOT', raising=False)
