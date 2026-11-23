"""Generate the finite set of spoken clues used by the deduction mini-game.

Run: python scripts/generate_clue_audio.py

The script is intentionally self-contained: it installs edge-tts if missing,
then synthesizes every possible clue into public/audio/clues/*.mp3 so the game
can play real audio files on mobile browsers (where the Web Speech API is
unreliable).
"""

import asyncio
import subprocess
import sys
from pathlib import Path

VOICE = "zh-CN-XiaoxiaoNeural"
RATE = "-10%"
OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "audio" / "clues"

COLORS = [
    ("blue", "蓝色"),
    ("yellow", "黄色"),
    ("red", "红色"),
    ("green", "绿色"),
]


def build_phrases() -> dict[str, str]:
    phrases: dict[str, str] = {}
    for key, cn in COLORS:
        phrases[f"like-{key}"] = f"我喜欢{cn}。"
        phrases[f"dislike-{key}"] = f"我不喜欢{cn}。"
    for key1, cn1 in COLORS:
        for key2, cn2 in COLORS:
            if key1 != key2:
                phrases[f"dislike-{key1}-and-{key2}"] = f"我不喜欢{cn1}和{cn2}。"
    phrases["forgot"] = "我忘了。"
    phrases["wrong"] = "不对哦。"
    return phrases


def ensure_edge_tts() -> None:
    try:
        import edge_tts  # noqa: F401

        return
    except ImportError:
        print("edge-tts not found, installing...")
        subprocess.check_call([sys.executable, "-m", "pip", "install", "edge-tts"])
        import edge_tts  # noqa: F401

        print("edge-tts installed.")


async def synthesize() -> None:
    import edge_tts

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    phrases = build_phrases()

    for index, (filename, text) in enumerate(phrases.items(), start=1):
        target = OUT_DIR / f"{filename}.mp3"
        communicate = edge_tts.Communicate(text, VOICE, rate=RATE)
        await communicate.save(str(target))
        size = target.stat().st_size
        print(f"[{index}/{len(phrases)}] {target.name}  {size} bytes  <-  {text}")

    print(f"Done: {len(phrases)} audio files in {OUT_DIR}")


def main() -> None:
    ensure_edge_tts()
    asyncio.run(synthesize())


if __name__ == "__main__":
    main()
