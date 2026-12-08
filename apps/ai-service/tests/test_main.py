"""Tests for FastAPI endpoints in main.py."""

from unittest.mock import MagicMock
from unittest.mock import patch as real_patch

import pytest
from fastapi.testclient import TestClient

# ── GET /health ───────────────────────────────────────────────────────


class TestHealthEndpoint:
    def test_returns_status_ok(self, sync_client):
        resp = sync_client.get("/health")
        assert resp.status_code == 200
        assert resp.json() == {"status": "ok"}

    def test_content_type_is_json(self, sync_client):
        resp = sync_client.get("/health")
        assert "application/json" in resp.headers["content-type"]


# ── POST /internal/explain ────────────────────────────────────────────


class TestExplainEndpoint:
    def test_returns_200(self, sync_client, explain_payload):
        resp = sync_client.post("/internal/explain", json=explain_payload)
        assert resp.status_code == 200

    def test_validates_missing_fields(self, sync_client):
        """Request body must include all three required fields."""
        resp = sync_client.post(
            "/internal/explain",
            json={"code": "x"},
        )
        assert resp.status_code == 422
        errors_by_field = {e["loc"][1]: e["msg"] for e in resp.json()["detail"]}
        assert "language" in errors_by_field
        assert "error_message" in errors_by_field

    def test_calls_chain_with_correct_prompt(self, sync_client, mock_chain, explain_payload):
        sync_client.post("/internal/explain", json=explain_payload)
        result = mock_chain.mock.invoke.return_value
        args = result._saved_args["prompt"]
        assert args["code"] == explain_payload["code"]
        assert args["language"] == explain_payload["language"]
        assert args["error_message"] == explain_payload["error_message"]

    def test_returns_default_explanation(self, sync_client):
        resp = sync_client.post(
            "/internal/explain",
            json={
                "code": "x",
                "language": "py",
                "error_message": "err",
            },
        )
        assert resp.status_code == 200
        assert resp.json()["explaination"] == "Placeholder explanation."

    def test_extracts_text_from_chat_block_list(self, explain_payload, mock_chain):
        """When content is a list of blocks (ChatGeneration style), extract text."""
        mock_chain._content_ref["value"] = [
            {"text": "First part. "},
            {"text": "Second part."},
        ]
        # Use the same app instance as sync_client would
        from main import app
        client = TestClient(app)
        resp = client.post("/internal/explain", json=explain_payload)
        assert resp.json()["explaination"] == "First part. Second part."

    def test_skips_non_text_blocks(self, explain_payload):
        """Non-dict or non-text blocks should be skipped gracefully."""
        mock = MagicMock()

        def _invoke(prompt: dict) -> MagicMock:
            response = MagicMock()
            response.content = [
                {"text": "Valid "},
                {"not_text": True},       # missing 'text' → skipped
                "raw string",             # not a dict → skipped
                {"text": "explanation."},
            ]
            return response

        mock.invoke.side_effect = _invoke

        from main import app
        with real_patch("main.chain", mock):
            client = TestClient(app)
            resp = client.post("/internal/explain", json=explain_payload)
            assert resp.json()["explaination"] == "Valid explanation."

    def test_content_type_is_json(self, sync_client, explain_payload):
        resp = sync_client.post("/internal/explain", json=explain_payload)
        assert "application/json" in resp.headers["content-type"]


# ── Async client smoke-test ───────────────────────────────────────────


class TestAsyncEndpoint:
    @pytest.mark.asyncio
    async def test_health_async(self, async_client):
        resp = await async_client.get("/health")
        assert resp.status_code == 200
