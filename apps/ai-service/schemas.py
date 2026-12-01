from pydantic import BaseModel


class ExplainErrorRequestBody(BaseModel):
    code: str
    language: str
    error_message: str


class ExplainErrorResult(BaseModel):
    explaination: str
