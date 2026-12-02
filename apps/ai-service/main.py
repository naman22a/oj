from fastapi import FastAPI

from llm_client import chain
from schemas import ExplainErrorRequestBody, ExplainErrorResult

app = FastAPI()


@app.get("/health")
def check_health():
    return {"status": "ok"}


@app.post("/internal/explain")
def explain_error(body: ExplainErrorRequestBody) -> ExplainErrorResult:

    print(f"""
    [LOG]: sending model
    code: {body.code}
    language: {body.language}
    error_message: {body.error_message}
    """)

    response = chain.invoke(
        {
            "code": body.code,
            "language": body.language,
            "error_message": body.error_message,
        }
    )

    print(f"""
        [LOG]: model output
        code: {response.content}
        """)

    content = response.content
    if isinstance(content, str):
        result = content
    else:
        result = "".join(
            block["text"]
            for block in content
            if isinstance(block, dict) and isinstance(block.get("text"), str)
        )
    return ExplainErrorResult(explaination=result)
