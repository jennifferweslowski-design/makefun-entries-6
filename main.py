"""The One Percent Excuse: a dying laptop's one line, to /output/entry.txt."""

import os

LINE = (
    "I'm not dying, I'm unionizing: this 1% is my notice period, and "
    "you've snoozed every low-battery warning since 2019 like they were "
    "terms and conditions."
)


def main() -> None:
    if "\n" in LINE or not 1 <= len(LINE) <= 200:
        raise ValueError("the laptop gets exactly one line, 200 chars max")
    os.makedirs("/output", exist_ok=True)
    with open("/output/entry.txt", "w", encoding="utf-8") as handle:
        handle.write(LINE + "\n")


if __name__ == "__main__":
    main()
