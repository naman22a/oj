import os

from dotenv import load_dotenv
from langchain_core.prompts import ChatPromptTemplate
from langchain_ollama import ChatOllama

load_dotenv()

model = os.environ["OLLAMA_MODEL"]
base_url = os.environ["OLLAMA_BASE_URL"]

llm = ChatOllama(
    model=model,
    temperature=0.7,
    base_url=base_url,
)
SYSTEM_PROMPT = """
Explain the provided compiler error in simple, beginner-friendly language.
Identify the likely cause and suggest how to fix it.
Do not generate a complete solution or invent missing context.
Keep the response concise.
"""

prompt = ChatPromptTemplate.from_messages(
    [
        ("system", SYSTEM_PROMPT),
        (
            "human",
            """Explain this given
        Source code: {code}
        Language: {language}
        Error: {error_message}
        """,
        ),
    ]
)

chain = prompt | llm
