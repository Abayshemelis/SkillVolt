"""Content-aware speech text preprocessing for SkillVolt TTS.

Cleans Markdown formatting, decorative emojis/icons, tables, links, code blocks,
and math expressions into natural spoken sentences without altering displayed text.
"""

import re
from typing import Dict, List
from urllib.parse import urlparse

_LANG_WORDS: Dict[str, Dict[str, str]] = {
    "en": {
        "code_intro": "Code example:",
        "code_intro_lang": "Code example in {lang}:",
        "plus": "plus",
        "minus": "minus",
        "times": "times",
        "divided_by": "divided by",
        "equals": "equals",
        "strict_equals": "strictly equals",
        "not_equals": "is not equal to",
        "gte": "is greater than or equal to",
        "lte": "is less than or equal to",
        "gt": "is greater than",
        "lt": "is less than",
        "power": "to the power of",
        "squared": "squared",
        "cubed": "cubed",
        "sqrt": "square root of",
        "approx": "approximately equals",
        "over": "over",
        "percent": "percent",
        "and_op": "and",
        "or_op": "or",
        "arrow": "arrow",
        "modulo": "modulo",
        "point": "point",
    },
    "am": {
        "code_intro": "የኮድ ምሳሌ:",
        "code_intro_lang": "የ{lang} ኮድ ምሳሌ:",
        "plus": "ሲደመር",
        "minus": "ሲቀነስ",
        "times": "ሲባዛ በ",
        "divided_by": "ሲካፈል ለ",
        "equals": "እኩል ይሆናል",
        "strict_equals": "እኩል ይሆናል",
        "not_equals": "እኩል አይደለም",
        "gte": "ይበልጣል ወይም እኩል ነው",
        "lte": "ያንሳል ወይም እኩል ነው",
        "gt": "ይበልጣል",
        "lt": "ያንሳል",
        "power": "በኃይል",
        "squared": "ስኩዌር",
        "cubed": "ኪዩብ",
        "sqrt": "ስኩዌር ሩት",
        "approx": "በግምት እኩል ነው",
        "over": "በ",
        "percent": "ፐርሰንት",
        "and_op": "እና",
        "or_op": "ወይም",
        "arrow": "ወደ",
        "modulo": "ቀሪ",
        "point": "ነጥብ",
    },
    "om": {
        "code_intro": "Fakkeenya koodii:",
        "code_intro_lang": "Fakkeenya koodii {lang}:",
        "plus": "ida'uu",
        "minus": "hir'isuu",
        "times": "baay'isuu",
        "divided_by": "hiruu",
        "equals": "walqixa",
        "strict_equals": "walqixa",
        "not_equals": "walqixa miti",
        "gte": "caala ykn walqixa",
        "lte": "xiqqaataa ykn walqixa",
        "gt": "irra caala",
        "lt": "irra xiqqaata",
        "power": "humna",
        "squared": "iskuweerii",
        "cubed": "kiyuubii",
        "sqrt": "hundee iskuweerii",
        "approx": "tilmaamaan walqixa",
        "over": "irratti",
        "percent": "dhibbeentaa",
        "and_op": "fi",
        "or_op": "ykn",
        "arrow": "gara",
        "modulo": "hambaa",
        "point": "tuqaa",
    },
    "ti": {
        "code_intro": "ኣብነት ኮድ:",
        "code_intro_lang": "ኣብነት ኮድ {lang}:",
        "plus": "ምውሳኽ",
        "minus": "ምጉዳል",
        "times": "ምርባሕ",
        "divided_by": "ምምቃል",
        "equals": "ማዕረ እዩ",
        "strict_equals": "ማዕረ እዩ",
        "not_equals": "ማዕረ ኣይኮነን",
        "gte": "ይዓቢ ወይ ማዕረ",
        "lte": "ይንእስ ወይ ማዕረ",
        "gt": "ይዓቢ",
        "lt": "ይንእስ",
        "power": "ብሓይሊ",
        "squared": "ስኩዌር",
        "cubed": "ኪዩብ",
        "sqrt": "ስኩዌር ሩት",
        "approx": "ብግምት ማዕረ",
        "over": "ኣብ ልዕሊ",
        "percent": "ሚኢታዊት",
        "and_op": "ከምኡውን",
        "or_op": "ወይ",
        "arrow": "ናብ",
        "modulo": "ተረፍ",
        "point": "ነጥቢ",
    },
    "sid": {
        "code_intro": "Koodete lawishsha:",
        "code_intro_lang": "Koodete lawishsha {lang}:",
        "plus": "ledote",
        "minus": "hune",
        "times": "batisa",
        "divided_by": "beekka",
        "equals": "taalote",
        "strict_equals": "taalote",
        "not_equals": "taalo di ikkino",
        "gte": "rooranno woy taalote",
        "lte": "ajanno woy taalote",
        "gt": "rooranno",
        "lt": "ajanno",
        "power": "wolqa",
        "squared": "iskuweere",
        "cubed": "kiyuube",
        "sqrt": "iskuweere rumu",
        "approx": "taalote gede",
        "over": "aana",
        "percent": "persentete",
        "and_op": "nna",
        "or_op": "woy",
        "arrow": "waa",
        "modulo": "gatte",
        "point": "bixxille",
    },
    "so": {
        "code_intro": "Tusaale koodh:",
        "code_intro_lang": "Tusaale koodh {lang}:",
        "plus": "lagu daray",
        "minus": "laga jaray",
        "times": "lagu dhuftay",
        "divided_by": "loo qaybiyay",
        "equals": "waxay la mid tahay",
        "strict_equals": "waxay la mid tahay",
        "not_equals": "ma la mid aha",
        "gte": "ka weyn ama la mid ah",
        "lte": "ka yar ama la mid ah",
        "gt": "ka weyn",
        "lt": "ka yar",
        "power": "awoodda",
        "squared": "labajibbaaran",
        "cubed": "saddexjibbaaran",
        "sqrt": "xididka labajibbaaran",
        "approx": "qiyaastii la mid ah",
        "over": "qayb",
        "percent": "boqolkiiba",
        "and_op": "iyo",
        "or_op": "ama",
        "arrow": "ilaa",
        "modulo": "haraaga",
        "point": "dhibic",
    },
}

_ONES = [
    "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
    "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
    "seventeen", "eighteen", "nineteen",
]
_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]

_DECORATION_RE = re.compile(
    r"[\u200B-\u200F\uFE0E\uFE0F\uFEFF"
    r"\U0001F300-\U0001FAFF"
    r"\u2500-\u257F\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF"
    r"•▪▫▸▹◆◇★☆✓✔✕✖➜➔➤]"
)
_TABLE_SEP_RE = re.compile(r"^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*(?::?-{2,}:?\s*\|?)?\s*$")


def _int_to_english_words(n: int) -> str:
    if n < 0 or n > 999999999:
        return str(n)
    if n < 20:
        return _ONES[n]
    if n < 100:
        rem = n % 10
        return f"{_TENS[n // 10]} {_ONES[rem]}" if rem else _TENS[n // 10]
    if n < 1000:
        rem = n % 100
        head = f"{_ONES[n // 100]} hundred"
        return f"{head} {_int_to_english_words(rem)}" if rem else head
    if n < 1000000:
        rem = n % 1000
        head = f"{_int_to_english_words(n // 1000)} thousand"
        return f"{head} {_int_to_english_words(rem)}" if rem else head
    rem = n % 1000000
    head = f"{_int_to_english_words(n // 1000000)} million"
    return f"{head} {_int_to_english_words(rem)}" if rem else head


def _number_token_to_english(token: str) -> str:
    if not re.fullmatch(r"-?\d+(?:\.\d+)?", token):
        return token
    if token.startswith("-"):
        return f"negative {_number_token_to_english(token[1:])}"
    if "." in token:
        int_part, dec_part = token.split(".", 1)
        dec_words = " ".join(_ONES[int(d)] for d in dec_part)
        return f"{_int_to_english_words(int(int_part))} point {dec_words}"
    return _int_to_english_words(int(token))


def _get_terms(language: str) -> tuple[str, Dict[str, str]]:
    norm = (language or "en").strip().lower().split("-")[0]
    return norm, _LANG_WORDS.get(norm, _LANG_WORDS["en"])


def _has_ethiopic(text: str) -> bool:
    return bool(re.search(r"[\u1200-\u137F]", text))


def _ensure_sentence_end(text: str) -> str:
    trimmed = text.strip()
    if not trimmed:
        return ""
    if re.search(r"[.!?።፧;:]$", trimmed):
        return trimmed
    return f"{trimmed}።" if _has_ethiopic(trimmed) else f"{trimmed}."


def _strip_decorations(text: str) -> str:
    cleaned = text.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"').replace("«", '"').replace("»", '"')
    return _DECORATION_RE.sub("", cleaned)


def _verbalize_code_line(line: str, terms: Dict[str, str]) -> str:
    out = line.strip()
    if not out:
        return ""
    out = re.sub(r"^\s*(?:#|//)\s*", "", out)
    replacements = [
        ("===", f" {terms['strict_equals']} "),
        ("!==", f" {terms['not_equals']} "),
        ("==", f" {terms['equals']} "),
        ("!=", f" {terms['not_equals']} "),
        (">=", f" {terms['gte']} "),
        ("<=", f" {terms['lte']} "),
        ("&&", f" {terms['and_op']} "),
        ("||", f" {terms['or_op']} "),
        ("**", f" {terms['power']} "),
    ]
    for op, word in replacements:
        out = out.replace(op, word)
    out = re.sub(r"=>|->", f" {terms['arrow']} ", out)
    out = re.sub(r"(?<=[\w)\]])\s*=\s*(?=[\w(\['\"-])", f" {terms['equals']} ", out)
    out = re.sub(r"(?<=[\w)\]])\s*\+\s*(?=[\w(\['\"-])", f" {terms['plus']} ", out)
    out = re.sub(r"(?<=[\w)\]])\s+-\s+(?=[\w(\['\"-])", f" {terms['minus']} ", out)
    out = re.sub(r"(?<=[\w)\]])\s*\*\s*(?=[\w(\['\"-])", f" {terms['times']} ", out)
    out = re.sub(r"(?<=[\w)\]])\s+/\s+(?=[\w(\['\"-])", f" {terms['divided_by']} ", out)
    out = re.sub(r"(?<=[\w)\]])\s*%\s*(?=[\w(\['\"-])", f" {terms['modulo']} ", out)
    out = re.sub(r"(?<=[\w)\]])\s*>\s*(?=[\w(\['\"-])", f" {terms['gt']} ", out)
    out = re.sub(r"(?<=[\w)\]])\s*<\s*(?=[\w(\['\"-])", f" {terms['lt']} ", out)
    out = re.sub(r"[{}\[\];`]", " ", out)
    out = re.sub(r"\s+", " ", out).strip()
    return _ensure_sentence_end(out)


def _format_code_block(lang_tag: str, code_body: str, language: str) -> str:
    _, terms = _get_terms(language)
    clean_tag = lang_tag.strip()
    intro = terms["code_intro_lang"].format(lang=clean_tag) if clean_tag else terms["code_intro"]
    lines = [_verbalize_code_line(line, terms) for line in code_body.split("\n")]
    lines = [line for line in lines if line]
    return f"{intro} {' '.join(lines)}" if lines else ""


def _format_inline_code(raw_code: str, language: str) -> str:
    clean = _strip_decorations(raw_code).strip()
    if not clean:
        return ""
    _, terms = _get_terms(language)
    if re.search(r"(===|!==|==|!=|>=|<=|=>|->|&&|\|\||\s[+\-*/%=<>]\s)", clean):
        return re.sub(r"[.።]$", "", _verbalize_code_line(clean, terms))
    return clean


def _format_math_segment(expr: str, language: str) -> str:
    norm, terms = _get_terms(language)
    s = (
        expr.replace("×", " * ")
        .replace("÷", " / ")
        .replace("−", " - ")
        .replace("≠", " != ")
        .replace("≥", " >= ")
        .replace("≤", " <= ")
        .replace("≈", f" {terms['approx']} ")
        .replace("π", " pi ")
    )
    s = re.sub(r"√\s*\(?([^)\s]+)\)?", rf"{terms['sqrt']} \1", s)
    s = s.replace("²", f" {terms['squared']}").replace("³", f" {terms['cubed']}")
    s = re.sub(r"\^2\b", f" {terms['squared']}", s)
    s = re.sub(r"\^3\b", f" {terms['cubed']}", s)
    s = s.replace("^", f" {terms['power']} ").replace("**", f" {terms['power']} ")
    s = (
        s.replace("!=", f" {terms['not_equals']} ")
        .replace(">=", f" {terms['gte']} ")
        .replace("<=", f" {terms['lte']} ")
        .replace("=", f" {terms['equals']} ")
        .replace("+", f" {terms['plus']} ")
        .replace("*", f" {terms['times']} ")
        .replace("/", f" {terms['divided_by']} ")
    )
    s = re.sub(r"(?<=\S)\s*-\s*(?=\S)", f" {terms['minus']} ", s)
    s = s.replace(">", f" {terms['gt']} ").replace("<", f" {terms['lt']} ")
    s = re.sub(r"\s+", " ", s).strip()

    if norm == "en":
        s = re.sub(r"\b\d+(?:\.\d+)?\b", lambda m: _number_token_to_english(m.group(0)), s)
    return s


def _convert_latex_math(text: str, language: str) -> str:
    _, terms = _get_terms(language)

    def _convert_inner(inner: str) -> str:
        cleaned = re.sub(r"\\frac\{([^}]+)\}\{([^}]+)\}", rf"\1 {terms['over']} \2", inner)
        cleaned = re.sub(r"\\sqrt\{([^}]+)\}", rf"{terms['sqrt']} \1", cleaned)
        cleaned = re.sub(r"\\times|\\cdot", " * ", cleaned)
        cleaned = cleaned.replace("\\div", " / ")
        cleaned = re.sub(r"\\neq?", " != ", cleaned)
        cleaned = re.sub(r"\\leq?", " <= ", cleaned)
        cleaned = re.sub(r"\\geq?", " >= ", cleaned)
        cleaned = cleaned.replace("\\approx", " ≈ ").replace("\\pi", " pi ")
        cleaned = re.sub(r"[{}]", " ", cleaned).strip()
        return _format_math_segment(cleaned, language)

    out = re.sub(r"\$\$([\s\S]+?)\$\$", lambda m: _convert_inner(m.group(1)), text)
    out = re.sub(r"\\\[([\s\S]+?)\\\]", lambda m: _convert_inner(m.group(1)), out)
    out = re.sub(r"\\\(([\s\S]+?)\\\)", lambda m: _convert_inner(m.group(1)), out)
    out = re.sub(
        r"\$(?!\d+(?:[.,]\d+)?(?:\s|$))([^$\n]{1,120})\$",
        lambda m: _convert_inner(m.group(1)),
        out,
    )
    out = re.sub(
        r"\\frac\{([^}]+)\}\{([^}]+)\}",
        lambda m: _format_math_segment(f"{m.group(1)} {terms['over']} {m.group(2)}", language),
        out,
    )
    out = re.sub(
        r"\\sqrt\{([^}]+)\}",
        lambda m: _format_math_segment(f"{terms['sqrt']} {m.group(1)}", language),
        out,
    )
    return out


def _format_math_in_prose(text: str, language: str) -> str:
    _, terms = _get_terms(language)
    out = _convert_latex_math(text, language)
    out = re.sub(r"(\d+(?:\.\d+)?)\s*%", rf"\1 {terms['percent']}", out)
    out = re.sub(r"([A-Za-z0-9)])²", rf"\1 {terms['squared']}", out)
    out = re.sub(r"([A-Za-z0-9)])³", rf"\1 {terms['cubed']}", out)
    out = re.sub(r"√\s*\(?([A-Za-z0-9.+*/-]+)\)?", rf"{terms['sqrt']} \1", out)
    out = (
        out.replace("≠", f" {terms['not_equals']} ")
        .replace("≥", f" {terms['gte']} ")
        .replace("≤", f" {terms['lte']} ")
        .replace("≈", f" {terms['approx']} ")
    )

    operand = r"(?:\(?-?\d+(?:\.\d+)?\)?|\(?[a-zA-Z]\)?)"
    op = r"(?:!=|>=|<=|[=+*×÷−<>]|\s-\s|\s/\s|(?<=\d)/(?=\d))"
    math_re = re.compile(rf"(?<![\w./-]){operand}(?:\s*{op}\s*{operand})+(?![\w/-]|\.\d)")

    def _replace_math(match: re.Match) -> str:
        val = match.group(0)
        if re.fullmatch(r"\d{2,4}[-/]\d{1,2}[-/]\d{1,4}", val.strip()):
            return val
        if not re.search(r"[=+*×÷−≠≤≥<>]|(?:\s[-/]\s)|(?:\d/\d)", val):
            return val
        return _format_math_segment(val, language)

    return math_re.sub(_replace_math, out)


def _readable_host(raw_url: str) -> str:
    try:
        host = urlparse(raw_url).hostname or ""
        if host.startswith("www."):
            host = host[4:]
        return host or raw_url
    except Exception:
        return raw_url


def _clean_inline_markdown(line: str, language: str) -> str:
    out = re.sub(r"!\[([^\]]*)\]\([^)]+\)", lambda m: m.group(1).strip(), line)
    out = re.sub(
        r"\[([^\]]+)\]\(([^)]+)\)",
        lambda m: _readable_host(m.group(1).strip())
        if re.match(r"^https?://", m.group(1).strip(), re.I)
        else m.group(1).strip(),
        out,
    )
    out = re.sub(r"<(https?://[^>\s]+)>", r"\1", out, flags=re.I)
    out = re.sub(r"https?://[^\s)>\]]+", lambda m: _readable_host(m.group(0)), out, flags=re.I)

    out = _strip_decorations(out)

    def _label_stop(label: str) -> str:
        clean = label.strip()
        return f"{clean}{'።' if _has_ethiopic(clean) else '.'}"

    out = re.sub(r"(\*\*|__)([^*\n_]+?):\1\s*(?=\S)", lambda m: f"{_label_stop(m.group(2))} ", out)
    out = re.sub(r"(\*\*|__)([^*\n_]+?)\1:\s*(?=\S)", lambda m: f"{_label_stop(m.group(2))} ", out)
    out = re.sub(r"(\*\*|__)([^*\n_]+?):\1\s*$", lambda m: _label_stop(m.group(2)), out)
    out = re.sub(r"(\*\*|__)([^*\n_]+?)\1:\s*$", lambda m: _label_stop(m.group(2)), out)

    out = re.sub(r"\*\*([^*\n]+?)\*\*", r"\1", out)
    out = re.sub(r"__([^_\n]+?)__", r"\1", out)
    out = re.sub(r"~~([^~\n]+?)~~", r"\1", out)
    out = re.sub(r"(^|[\s(])\*([^*\n]+?)\*(?=$|[\s.,!?;:)])", r"\1\2", out)
    out = re.sub(r"(^|[\s(])_([^_\n]+?)_(?=$|[\s.,!?;:)])", r"\1\2", out)

    out = _format_math_in_prose(out, language)
    out = re.sub(r"\s+/\s+", ", ", out)
    out = re.sub(r"([።፣፤])(?=\S)", r"\1 ", out)
    out = re.sub(r"[*`~|]", " ", out)
    return re.sub(r"\s+", " ", out).strip()


def _convert_table_block(rows: List[str], language: str) -> List[str]:
    def _split_cells(row: str) -> List[str]:
        trimmed = row.strip()
        if trimmed.startswith("|"):
            trimmed = trimmed[1:]
        if trimmed.endswith("|"):
            trimmed = trimmed[:-1]
        return [_clean_inline_markdown(c, language) for c in trimmed.split("|")]

    if len(rows) >= 2 and _TABLE_SEP_RE.match(rows[1]):
        headers = _split_cells(rows[0])
        spoken_rows: List[str] = []
        for row in rows[2:]:
            if _TABLE_SEP_RE.match(row):
                continue
            cells = _split_cells(row)
            pairs = [
                f"{headers[i]}: {val}" if i < len(headers) and headers[i] else val
                for i, val in enumerate(cells)
                if val
            ]
            if pairs:
                spoken_rows.append(_ensure_sentence_end(", ".join(pairs)))
        return spoken_rows or [_ensure_sentence_end(", ".join(h for h in headers if h))]

    spoken: List[str] = []
    for row in rows:
        if _TABLE_SEP_RE.match(row):
            continue
        cells = [c for c in _split_cells(row) if c]
        if cells:
            spoken.append(_ensure_sentence_end(", ".join(cells)))
    return spoken


def prepare_text_for_speech(text: str, language: str = "en") -> str:
    """Preprocess educational text into natural, TTS-friendly speech without altering UI text."""
    if not text or not isinstance(text, str):
        return ""

    working = text.replace("\r\n", "\n")
    working = re.sub(r"[\u200B-\u200F\uFE0E\uFE0F\uFEFF]", "", working)

    code_placeholders: List[str] = []

    def _hold_code(match: re.Match) -> str:
        spoken_code = _format_code_block(match.group(1), match.group(2), language)
        token = f"SVCODEBLOCK{len(code_placeholders)}END"
        code_placeholders.append(spoken_code)
        return f"\n{token}\n"

    working = re.sub(r"```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```", _hold_code, working)

    inline_placeholders: List[str] = []

    def _hold_inline(match: re.Match) -> str:
        spoken_inline = _format_inline_code(match.group(1), language)
        token = f"SVINLINECODE{len(inline_placeholders)}END"
        inline_placeholders.append(spoken_inline)
        return token

    working = re.sub(r"`([^`\n]+)`", _hold_inline, working)

    raw_lines = working.split("\n")
    out_segments: List[str] = []
    idx = 0

    while idx < len(raw_lines):
        line = raw_lines[idx]
        if "|" in line and idx + 1 < len(raw_lines) and "|" in raw_lines[idx + 1]:
            table_lines: List[str] = []
            while idx < len(raw_lines) and "|" in raw_lines[idx]:
                table_lines.append(raw_lines[idx])
                idx += 1
            out_segments.extend(_convert_table_block(table_lines, language))
            continue

        idx += 1
        trimmed = line.strip()
        if not trimmed:
            continue
        if re.fullmatch(r"([-*_=`~])\1{2,}", trimmed):
            continue
        if re.fullmatch(r"SVCODEBLOCK\d+END", trimmed):
            out_segments.append(trimmed)
            continue

        heading_match = re.match(r"^#{1,6}\s+(.+?)\s*#*$", trimmed)
        if heading_match:
            cleaned = _clean_inline_markdown(heading_match.group(1), language)
            if cleaned:
                out_segments.append(_ensure_sentence_end(cleaned))
            continue

        quote_free = re.sub(r"^>+\s*", "", trimmed)
        ordered_match = re.match(r"^(\d+)[.)]\s+(.+)$", quote_free)
        if ordered_match:
            cleaned_body = _clean_inline_markdown(ordered_match.group(2), language)
            if cleaned_body:
                out_segments.append(_ensure_sentence_end(f"{ordered_match.group(1)}. {cleaned_body}"))
            continue

        bullet_match = re.match(r"^(?:[-*+•▪◦▸▹◆◇★☆✓✔➜➔➤]+)\s+(.+)$", quote_free)
        if bullet_match:
            cleaned_body = _clean_inline_markdown(bullet_match.group(1), language)
            if cleaned_body:
                out_segments.append(_ensure_sentence_end(cleaned_body))
            continue

        cleaned_line = _clean_inline_markdown(quote_free, language)
        if cleaned_line:
            out_segments.append(_ensure_sentence_end(cleaned_line))

    result = " ".join(out_segments)
    for i, val in enumerate(inline_placeholders):
        result = result.replace(f"SVINLINECODE{i}END", val)
    for i, val in enumerate(code_placeholders):
        result = result.replace(f"SVCODEBLOCK{i}END", val)

    result = re.sub(r"\.{2,}", ".", result)
    result = re.sub(r"([!?።፧])\.", r"\1", result)
    result = re.sub(r"\s+([.,!?።፧;:])", r"\1", result)
    return re.sub(r"\s+", " ", result).strip()
