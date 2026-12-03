"""Smoke test for PLaMo 3 Translate 8B (MLX 4-bit) running fully offline.

Usage:
    HF_HUB_OFFLINE=1 uv run python examples/translate_demo.py
"""

import time
from pathlib import Path

from mlx_lm import generate, load
from mlx_lm.sample_utils import make_sampler

MODEL_DIR = Path(__file__).resolve().parents[1] / "models" / "plamo-3-translate-8b-MLX-4bit"

# (source text, chat template kwargs)
EXAMPLES = [
    ("会議は来週の月曜日に変更されました。", {"target_lang": "en"}),
    ("エア川のほとりのガレージで、小さなチームが衛星画像の解析ツールを作っている。", {"target_lang": "en"}),
    (
        "The quick brown fox jumps over the lazy dog.",
        {"source_lang": "en", "target_lang": "ja"},
    ),
    (
        "Please submit the report by Friday.",
        {"source_lang": "en", "target_lang": "ja", "form": "polite"},
    ),
    (
        "Please submit the report by Friday.",
        {"source_lang": "en", "target_lang": "ja", "form": "plain"},
    ),
    ("今日はとても良い天気ですね。", {"target_lang": "zh-hans"}),
    (
        "The SAR image shows flooding along the river.",
        {
            "target_lang": "ja",
            "glossary": [{"source": "SAR", "target": "合成開口レーダー"}],
        },
    ),
]


def main() -> None:
    """Load the model once and translate each example with greedy decoding."""
    t0 = time.perf_counter()
    model, tokenizer = load(
        str(MODEL_DIR),
        trust_remote_code=True,
        tokenizer_config={"trust_remote_code": True},
    )
    print(f"[load] {time.perf_counter() - t0:.1f}s")

    sampler = make_sampler(temp=0.0)
    for text, kwargs in EXAMPLES:
        prompt = tokenizer.apply_chat_template(
            [{"role": "user", "content": text}],
            add_generation_prompt=True,
            tokenize=False,
            **kwargs,
        )
        t1 = time.perf_counter()
        out = generate(model, tokenizer, prompt=prompt, max_tokens=512, sampler=sampler)
        dt = time.perf_counter() - t1
        print(f"\n[{kwargs}] ({dt:.2f}s)\n  src: {text}\n  out: {out.strip()}")


if __name__ == "__main__":
    main()
