"""Tests for request/response Pydantic schemas."""

from schemas import ExplainErrorRequestBody, ExplainErrorResult


class TestExplainErrorRequestBody:
    def test_valid_payload(self):
        payload = ExplainErrorRequestBody(
            code="x",
            language="python",
            error_message="err",
        )
        assert payload.code == "x"
        assert payload.language == "python"
        assert payload.error_message == "err"

    def test_empty_code_accepted_by_default(self):
        """Pydantic v2 allows empty strings for str fields."""
        payload = ExplainErrorRequestBody(
            code="",
            language="python",
            error_message="err",
        )
        assert payload.code == ""

    def test_extra_fields_ignored_by_default(self):
        """Pydantic v2 drops extra fields by default (extra='ignore')."""
        payload = ExplainErrorRequestBody(
            code="x",
            language="python",
            error_message="err",
            extra_field="oops",
        )
        # Extra field is silently dropped
        assert "extra_field" not in payload.model_dump()

    def test_serializes_to_dict(self):
        payload = ExplainErrorRequestBody(
            code="for i in range(x)",
            language="python",
            error_message="NameError: name 'x' is not defined",
        )
        d = payload.model_dump()
        assert d == {
            "code": "for i in range(x)",
            "language": "python",
            "error_message": "NameError: name 'x' is not defined",
        }


class TestExplainErrorResult:
    def test_valid_result(self):
        result = ExplainErrorResult(explaination="You forgot quotes.")
        assert result.explaination == "You forgot quotes."

    def test_serializes_to_dict(self):
        result = ExplainErrorResult(explaination="Done")
        d = result.model_dump()
        assert d == {"explaination": "Done"}
