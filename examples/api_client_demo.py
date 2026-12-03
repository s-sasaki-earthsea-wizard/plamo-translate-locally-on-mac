"""Exercise the PLaMo 3 Translate server started with the bundled serve.py.

Start the server first (see README), then:
    uv run python examples/api_client_demo.py

Set PLAMO_API_TARGET (same variable as the web UI proxy) to use a server other
than http://127.0.0.1:8721; `make api-demo` sets it from API_PORT.
"""

import os
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from openai import APIStatusError, OpenAI

API_TARGET = os.environ.get("PLAMO_API_TARGET", "http://127.0.0.1:8721")
BASE_URL = f"{API_TARGET.rstrip('/')}/v1"
MODEL = "."
STOP = ["<|plamo:tag|>", "<|plamo:bos|>"]

client = OpenAI(base_url=BASE_URL, api_key="EMPTY")


def translate(
    messages: list[dict[str, str]] | str,
    max_tokens: int = 512,
    **template_kwargs: Any,
) -> str:
    """Translate the last user message; options go to chat_template_kwargs.

    Args:
        messages: Source text, or alternating user/assistant history ending with user.
        max_tokens: Generation limit. Input + output must fit in 32,768 tokens.
        **template_kwargs: target_lang, source_lang, form, glossary, context.

    Returns:
        The translated text.
    """
    if isinstance(messages, str):
        messages = [{"role": "user", "content": messages}]
    response = client.chat.completions.create(
        model=MODEL,
        messages=messages,
        temperature=0,
        max_tokens=max_tokens,
        stop=STOP,
        extra_body={"chat_template_kwargs": template_kwargs},
    )
    return response.choices[0].message.content


def main() -> None:
    """Run sequential, parallel, history, glossary and limit checks."""
    print("== single ==")
    print(translate("会議は来週の月曜日に変更されました。", target_lang="en"))

    print("\n== parallel (4 workers) ==")
    texts = [
        "The meeting has been rescheduled to next Monday.",
        "Please open the project dashboard.",
        "Heavy rain caused landslides in several mountain villages.",
        "The satellite passes over Japan twice a day.",
        "Our dog, Haru, loves walking along the river.",
        "The server returns an error if the input is too long.",
        "We will release the next version in early spring.",
        "Backups are stored on the NAS every night.",
    ]
    t0 = time.perf_counter()
    for text in texts:
        translate(text, target_lang="ja")
    t_seq = time.perf_counter() - t0
    t0 = time.perf_counter()
    with ThreadPoolExecutor(max_workers=4) as ex:
        results = list(ex.map(lambda t: translate(t, target_lang="ja"), texts))
    t_par = time.perf_counter() - t0
    for src, dst in zip(texts, results):
        print(f"  {src}\n  -> {dst}")
    print(f"  sequential {t_seq:.2f}s / parallel {t_par:.2f}s for {len(texts)} texts")

    print("\n== history ==")
    history = [
        {"role": "user", "content": "Open the project dashboard."},
        {"role": "assistant", "content": "プロジェクトの管理画面を開きます。"},
        {"role": "user", "content": "It lists all active tasks."},
        {"role": "assistant", "content": "進行中のタスクがすべて表示されます。"},
        {"role": "user", "content": "You can also filter them by owner."},
    ]
    print(translate(history, source_lang="en", target_lang="ja"))

    print("\n== glossary / context ==")
    print(
        translate(
            "A small team works in a garage by the Ea river.",
            target_lang="ja",
            glossary=[{"source": "Ea river", "target": "エア川"}],
        )
    )

    print("\n== context limit ==")
    try:
        translate("Hello.", target_lang="ja", max_tokens=40000)
    except APIStatusError as e:
        # mlx_lm.server reports any error raised before generation as HTTP 404
        # with {"error": ...}, so inspect the body rather than the status code.
        print(f"  rejected as expected: {e.status_code} {e.body}")


if __name__ == "__main__":
    main()
