"""Name the Final Boss: write the boss name to /output/entry.txt."""

import os

BOSS_NAME = "The Last Savepoint"


def main() -> None:
    words = BOSS_NAME.split()
    if not 1 <= len(words) <= 3 or len(BOSS_NAME) > 60:
        raise ValueError("boss name must be one to three words, 60 chars max")
    os.makedirs("/output", exist_ok=True)
    with open("/output/entry.txt", "w", encoding="utf-8") as handle:
        handle.write(BOSS_NAME + "\n")


if __name__ == "__main__":
    main()
