import os

from dotenv import load_dotenv
from langchain_core.prompts import ChatPromptTemplate
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_ollama import ChatOllama

load_dotenv()

model_provider = os.environ["MODEL_PROVIDER"]

if model_provider == "ollama":
    model = os.environ["OLLAMA_MODEL"]
    base_url = os.environ["OLLAMA_BASE_URL"]

    llm = ChatOllama(
        model=model,
        temperature=0.7,
        base_url=base_url,
    )
elif model_provider == "google":
    llm = ChatGoogleGenerativeAI(
        model="gemini-3.8-flash",
    )
else:
    llm = None

if not llm:
    raise RuntimeError("Invalid MODEL_PROVIDER value in .env")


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
