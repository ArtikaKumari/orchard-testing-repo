"""Pytest configuration and fixtures for Orchard-agent tests."""
from __future__ import annotations

import os
import sys

import pytest

# Add the parent directory to the path so tests can import modules
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Set required environment variables for tests
os.environ.setdefault("OPENROUTER_API_KEY", "test-key-for-testing")
os.environ.setdefault("ORCHARD_SERVER_URL", "http://testserver/api")

# Configure pytest-asyncio
pytest_plugins = ('pytest_asyncio',)

def pytest_configure(config):
    """Configure pytest-asyncio mode and custom markers."""
    config.addinivalue_line(
        "markers", "asyncio: mark test as async"
    )
    config.addinivalue_line(
        "markers", "integration: mark test as integration test (requires real API)"
    )
