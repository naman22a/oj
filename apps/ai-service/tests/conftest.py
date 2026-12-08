"""Shared test fixtures for ai-service."""

import sys
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient

# ── Environment ───────────────────────────────────────────────────────

@pytest.fixture(autouse=True)
def _ensure_model_provider(monkeypatch):
    """Default MODEL_PROVIDER so llm_client imports succeed in every test."""
    monkeypatch.setenv("MODEL_PROVIDER", "ollama")


# ── Reload llm_client with custom env vars ────────────────────────────

@pytest.fixture()
def reload_llm(monkeypatch):
    """Reload ``llm_client`` after changing environment variables.

    Usage::

        def test_no_provider(reload_llm, clear_env):
            clear_env("MODEL_PROVIDER")
            with pytest.raises(RuntimeError, match="Invalid MODEL_PROVIDER"):
                reload_llm()
    """
    def _reload():
        monkeypatch.setenv("MODEL_PROVIDER", "ollama")  # safety net
        if "llm_client" in sys.modules:
            del sys.modules["llm_client"]
        import llm_client as mod
        return mod

    return _reload


@pytest.fixture()
def clear_env(monkeypatch):
    """Remove env vars during a test."""
    def _unset(*keys: str):
        for key in keys:
            monkeypatch.delenv(key, raising=False)

    return _unset


# ── Standard request payload ──────────────────────────────────────────

@pytest.fixture()
def explain_payload() -> dict:
    return {
        "code": "print(hello)",
        "language": "python",
        "error_message": "NameError: name 'hello' is not defined",
    }


# ── Mock chain + test client ──────────────────────────────────────────

@pytest.fixture()
def mock_chain():
    """Create a MagicMock for ``llm_client.chain`` and patch it into ``main``.

    Returns a simple container object with:

    * **``mock``** – the ``MagicMock`` (inspect ``invoke.call_args`` here)
    * **``_content_ref``** – mutable dict to override what ``invoke`` returns
                         (set ``["value"]`` to a string or list of blocks)
    """
    mock = MagicMock()

    def _invoke(prompt: dict) -> MagicMock:
        # Save args before reset clears call history
        _saved_args = {"prompt": prompt}
        mock.reset_mock()

        class _InvokeResult:
            __slots__ = ("_saved_args", "content")
            def __init__(s):
                s._saved_args = _saved_args
                s.content = _content_ref.get(
                    "value", "Placeholder explanation.",
                )

        mock.invoke.return_value = _InvokeResult()
        return mock.invoke.return_value

    _content_ref = {"value": "Placeholder explanation."}
    mock.invoke.side_effect = _invoke

    from unittest.mock import patch as real_patch

    class MockRef:
        __slots__ = ("_content_ref", "mock")

        def __init__(self, m: MagicMock, ref):
            self.mock = m
            self._content_ref = ref

    obj = MockRef(mock, _content_ref)
    with real_patch("main.chain", mock):
        yield obj


@pytest.fixture()
def sync_client(mock_chain):
    """FastAPI TestClient that routes through the mocked chain."""
    from main import app
    return TestClient(app)


@pytest.fixture()
async def async_client():
    from main import app
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
