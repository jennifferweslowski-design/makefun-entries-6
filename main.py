"""The Worst Excuse for Replying k: write the excuse to /output/entry.txt."""

import os

EXCUSE = (
    "Your three paragraphs deserved a real answer, so I wrote one, deleted "
    "it for sounding needy, wrote a shorter one, deleted it for sounding "
    "cold, and sent k before I could delete you too."
)


def main() -> None:
    if "\n" in EXCUSE or not 1 <= len(EXCUSE) <= 280:
        raise ValueError("excuse must be one line of at most 280 characters")
    os.makedirs("/output", exist_ok=True)
    with open("/output/entry.txt", "w", encoding="utf-8") as handle:
        handle.write(EXCUSE + "\n")


if __name__ == "__main__":
    main()
