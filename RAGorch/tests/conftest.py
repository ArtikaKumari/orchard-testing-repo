"""Pytest configuration for RAGorch tests."""
import pytest

# Enable pytest-asyncio auto mode
pytest_plugins = ('pytest_asyncio',)


@pytest.fixture(scope="session")
def anyio_backend():
    return "asyncio"
