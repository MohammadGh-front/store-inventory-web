"""Text normalization shared by usernames, product names, and (later) search."""

import unicodedata

# Arabic letters that look identical to their Persian forms, and digit forms (D120).
_LOOKALIKES = str.maketrans(
    {
        "ي": "ی",
        "ى": "ی",
        "ك": "ک",
        **{chr(0x06F0 + i): str(i) for i in range(10)},  # Persian digits
        **{chr(0x0660 + i): str(i) for i in range(10)},  # Arabic-Indic digits
    }
)


def fold(raw: str) -> str:
    """Collapse look-alike spellings: letter forms, digit forms, case, and invisible marks."""
    text = unicodedata.normalize("NFKC", raw).translate(_LOOKALIKES).casefold()
    # Drop invisible format characters such as the zero-width non-joiner.
    return "".join(char for char in text if unicodedata.category(char) != "Cf")


def normalize_name(raw: str) -> str:
    """Comparison form of a product name: folded, with runs of whitespace as one space."""
    return " ".join(fold(raw).split())
