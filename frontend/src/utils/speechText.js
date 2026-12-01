/**
 * Content-aware speech text preprocessor for SkillVolt TTS.
 * Converts Markdown, emojis, tables, code blocks, and math into natural spoken text
 * without modifying the displayed message content.
 */

const LANG_WORDS = {
  en: {
    codeIntro: (lang) => (lang ? `Code example in ${lang}:` : "Code example:"),
    plus: "plus",
    minus: "minus",
    times: "times",
    dividedBy: "divided by",
    equals: "equals",
    strictEquals: "strictly equals",
    notEquals: "is not equal to",
    gte: "is greater than or equal to",
    lte: "is less than or equal to",
    gt: "is greater than",
    lt: "is less than",
    power: "to the power of",
    squared: "squared",
    cubed: "cubed",
    sqrt: "square root of",
    approx: "approximately equals",
    over: "over",
    percent: "percent",
    andOp: "and",
    orOp: "or",
    arrow: "arrow",
    modulo: "modulo",
    point: "point",
  },
  am: {
    codeIntro: (lang) => (lang ? `የ${lang} ኮድ ምሳሌ:` : "የኮድ ምሳሌ:"),
    plus: "ሲደመር",
    minus: "ሲቀነስ",
    times: "ሲባዛ በ",
    dividedBy: "ሲካፈል ለ",
    equals: "እኩል ይሆናል",
    strictEquals: "እኩል ይሆናል",
    notEquals: "እኩል አይደለም",
    gte: "ይበልጣል ወይም እኩል ነው",
    lte: "ያንሳል ወይም እኩል ነው",
    gt: "ይበልጣል",
    lt: "ያንሳል",
    power: "በኃይል",
    squared: "ስኩዌር",
    cubed: "ኪዩብ",
    sqrt: "ስኩዌር ሩት",
    approx: "በግምት እኩል ነው",
    over: "በ",
    percent: "ፐርሰንት",
    andOp: "እና",
    orOp: "ወይም",
    arrow: "ወደ",
    modulo: "ቀሪ",
    point: "ነጥብ",
  },
  om: {
    codeIntro: (lang) => (lang ? `Fakkeenya koodii ${lang}:` : "Fakkeenya koodii:"),
    plus: "ida'uu",
    minus: "hir'isuu",
    times: "baay'isuu",
    dividedBy: "hiruu",
    equals: "walqixa",
    strictEquals: "walqixa",
    notEquals: "walqixa miti",
    gte: "caala ykn walqixa",
    lte: "xiqqaataa ykn walqixa",
    gt: "irra caala",
    lt: "irra xiqqaata",
    power: "humna",
    squared: "iskuweerii",
    cubed: "kiyuubii",
    sqrt: "hundee iskuweerii",
    approx: "tilmaamaan walqixa",
    over: "irratti",
    percent: "dhibbeentaa",
    andOp: "fi",
    orOp: "ykn",
    arrow: "gara",
    modulo: "hambaa",
    point: "tuqaa",
  },
  ti: {
    codeIntro: (lang) => (lang ? `ኣብነት ኮድ ${lang}:` : "ኣብነት ኮድ:"),
    plus: "ምውሳኽ",
    minus: "ምጉዳል",
    times: "ምርባሕ",
    dividedBy: "ምምቃል",
    equals: "ማዕረ እዩ",
    strictEquals: "ማዕረ እዩ",
    notEquals: "ማዕረ ኣይኮነን",
    gte: "ይዓቢ ወይ ማዕረ",
    lte: "ይንእስ ወይ ማዕረ",
    gt: "ይዓቢ",
    lt: "ይንእስ",
    power: "ብሓይሊ",
    squared: "ስኩዌር",
    cubed: "ኪዩብ",
    sqrt: "ስኩዌር ሩት",
    approx: "ብግምት ማዕረ",
    over: "ኣብ ልዕሊ",
    percent: "ሚኢታዊት",
    andOp: "ከምኡውን",
    orOp: "ወይ",
    arrow: "ናብ",
    modulo: "ተረፍ",
    point: "ነጥቢ",
  },
  sid: {
    codeIntro: (lang) => (lang ? `Koodete lawishsha ${lang}:` : "Koodete lawishsha:"),
    plus: "ledote",
    minus: "hune",
    times: "batisa",
    dividedBy: "beekka",
    equals: "taalote",
    strictEquals: "taalote",
    notEquals: "taalo di ikkino",
    gte: "rooranno woy taalote",
    lte: "ajanno woy taalote",
    gt: "rooranno",
    lt: "ajanno",
    power: "wolqa",
    squared: "iskuweere",
    cubed: "kiyuube",
    sqrt: "iskuweere rumu",
    approx: "taalote gede",
    over: "aana",
    percent: "persentete",
    andOp: "nna",
    orOp: "woy",
    arrow: "waa",
    modulo: "gatte",
    point: "bixxille",
  },
  so: {
    codeIntro: (lang) => (lang ? `Tusaale koodh ${lang}:` : "Tusaale koodh:"),
    plus: "lagu daray",
    minus: "laga jaray",
    times: "lagu dhuftay",
    dividedBy: "loo qaybiyay",
    equals: "waxay la mid tahay",
    strictEquals: "waxay la mid tahay",
    notEquals: "ma la mid aha",
    gte: "ka weyn ama la mid ah",
    lte: "ka yar ama la mid ah",
    gt: "ka weyn",
    lt: "ka yar",
    power: "awoodda",
    squared: "labajibbaaran",
    cubed: "saddexjibbaaran",
    sqrt: "xididka labajibbaaran",
    approx: "qiyaastii la mid ah",
    over: "qayb",
    percent: "boqolkiiba",
    andOp: "iyo",
    orOp: "ama",
    arrow: "ilaa",
    modulo: "haraaga",
    point: "dhibic",
  },
};

const ONES = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
  "seventeen", "eighteen", "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function intToEnglishWords(n) {
  if (!Number.isFinite(n) || n < 0 || n > 999999999) return String(n);
  n = Math.trunc(n);
  if (n < 20) return ONES[n];
  if (n < 100) {
    const rem = n % 10;
    return rem ? `${TENS[Math.floor(n / 10)]} ${ONES[rem]}` : TENS[Math.floor(n / 10)];
  }
  if (n < 1000) {
    const rem = n % 100;
    const head = `${ONES[Math.floor(n / 100)]} hundred`;
    return rem ? `${head} ${intToEnglishWords(rem)}` : head;
  }
  if (n < 1000000) {
    const rem = n % 1000;
    const head = `${intToEnglishWords(Math.floor(n / 1000))} thousand`;
    return rem ? `${head} ${intToEnglishWords(rem)}` : head;
  }
  const rem = n % 1000000;
  const head = `${intToEnglishWords(Math.floor(n / 1000000))} million`;
  return rem ? `${head} ${intToEnglishWords(rem)}` : head;
}

function numberTokenToEnglish(token) {
  if (!/^-?\d+(?:\.\d+)?$/.test(token)) return token;
  if (token.startsWith("-")) {
    return `negative ${numberTokenToEnglish(token.slice(1))}`;
  }
  if (token.includes(".")) {
    const [intPart, decPart] = token.split(".");
    const intWords = intToEnglishWords(Number(intPart));
    const decWords = decPart.split("").map((d) => ONES[Number(d)] || d).join(" ");
    return `${intWords} point ${decWords}`;
  }
  return intToEnglishWords(Number(token));
}

function getTerms(language) {
  const norm = String(language || "en").toLowerCase().split("-")[0];
  return { norm, terms: LANG_WORDS[norm] || LANG_WORDS.en };
}

function stripDecorations(text) {
  // Remove emoji, pictographs, dingbats, box-drawing, variation selectors while preserving Ethiopic/Latin/ASCII
  return text
    .replace(/[’‘]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[\u200B-\u200F\uFE0E\uFE0F\uFEFF]/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, "")
    .replace(/[\u2500-\u257F\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF]/g, "")
    .replace(/[•▪▫▸▹◆◇★☆✓✔✕✖➜➔➤]/g, "");
}

function hasEthiopic(text) {
  return /[\u1200-\u137F]/.test(text);
}

function ensureSentenceEnd(text) {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (/[.!?።፧;:]$/.test(trimmed)) return trimmed;
  return hasEthiopic(trimmed) ? `${trimmed}።` : `${trimmed}.`;
}

function verbalizeCodeLine(line, terms) {
  let out = line.trim();
  if (!out) return "";
  // Comments inside code (# or //)
  out = out.replace(/^\s*(?:#|\/\/)\s*/, "");
  out = out
    .replace(/===/g, ` ${terms.strictEquals} `)
    .replace(/!==/g, ` ${terms.notEquals} `)
    .replace(/==/g, ` ${terms.equals} `)
    .replace(/!=/g, ` ${terms.notEquals} `)
    .replace(/>=/g, ` ${terms.gte} `)
    .replace(/<=/g, ` ${terms.lte} `)
    .replace(/=>|->/g, ` ${terms.arrow} `)
    .replace(/&&/g, ` ${terms.andOp} `)
    .replace(/\|\|/g, ` ${terms.orOp} `)
    .replace(/\*\*/g, ` ${terms.power} `)
    .replace(/(?<=[\w)\]])\s*=\s*(?=[\w(\['"-])/g, ` ${terms.equals} `)
    .replace(/(?<=[\w)\]])\s*\+\s*(?=[\w(\['"-])/g, ` ${terms.plus} `)
    .replace(/(?<=[\w)\]])\s+-\s+(?=[\w(\['"-])/g, ` ${terms.minus} `)
    .replace(/(?<=[\w)\]])\s*\*\s*(?=[\w(\['"-])/g, ` ${terms.times} `)
    .replace(/(?<=[\w)\]])\s+\/\s+(?=[\w(\['"-])/g, ` ${terms.dividedBy} `)
    .replace(/(?<=[\w)\]])\s*%\s*(?=[\w(\['"-])/g, ` ${terms.modulo} `)
    .replace(/(?<=[\w)\]])\s*>\s*(?=[\w(\['"-])/g, ` ${terms.gt} `)
    .replace(/(?<=[\w)\]])\s*<\s*(?=[\w(\['"-])/g, ` ${terms.lt} `)
    .replace(/[{}[\];`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return ensureSentenceEnd(out);
}

function formatCodeBlock(langTag, codeBody, language) {
  const { terms } = getTerms(language);
  const intro = terms.codeIntro((langTag || "").trim());
  const lines = codeBody
    .split("\n")
    .map((line) => verbalizeCodeLine(line, terms))
    .filter(Boolean);
  if (!lines.length) return "";
  return `${intro} ${lines.join(" ")}`;
}

function formatInlineCode(rawCode, language) {
  const clean = stripDecorations(rawCode).trim();
  if (!clean) return "";
  const { terms } = getTerms(language);
  // If inline code contains meaningful operators, speak them clearly
  if (/(===|!==|==|!=|>=|<=|=>|->|&&|\|\||\s[+\-*/%=<>]\s)/.test(clean)) {
    return verbalizeCodeLine(clean, terms).replace(/[.።]$/, "");
  }
  return clean;
}

function formatMathSegment(expr, language) {
  const { norm, terms } = getTerms(language);
  let s = expr
    .replace(/×/g, " * ")
    .replace(/÷/g, " / ")
    .replace(/−/g, " - ")
    .replace(/≠/g, " != ")
    .replace(/≥/g, " >= ")
    .replace(/≤/g, " <= ")
    .replace(/≈/g, ` ${terms.approx} `)
    .replace(/π/g, " pi ")
    .replace(/√\s*\(?([^)\s]+)\)?/g, `${terms.sqrt} $1`)
    .replace(/²/g, ` ${terms.squared}`)
    .replace(/³/g, ` ${terms.cubed}`)
    .replace(/\^2\b/g, ` ${terms.squared}`)
    .replace(/\^3\b/g, ` ${terms.cubed}`)
    .replace(/\^/g, ` ${terms.power} `)
    .replace(/\*\*/g, ` ${terms.power} `)
    .replace(/!=/g, ` ${terms.notEquals} `)
    .replace(/>=/g, ` ${terms.gte} `)
    .replace(/<=/g, ` ${terms.lte} `)
    .replace(/=/g, ` ${terms.equals} `)
    .replace(/\+/g, ` ${terms.plus} `)
    .replace(/\*/g, ` ${terms.times} `)
    .replace(/\//g, ` ${terms.dividedBy} `)
    .replace(/(?<=\S)\s*-\s*(?=\S)/g, ` ${terms.minus} `)
    .replace(/>/g, ` ${terms.gt} `)
    .replace(/</g, ` ${terms.lt} `)
    .replace(/\s+/g, " ")
    .trim();

  if (norm === "en") {
    s = s.replace(/\b\d+(?:\.\d+)?\b/g, (num) => numberTokenToEnglish(num));
  }
  return s;
}

function convertLatexMath(text, language) {
  const { terms } = getTerms(language);
  const convertInner = (inner) => {
    const cleaned = inner
      .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, `$1 ${terms.over} $2`)
      .replace(/\\sqrt\{([^}]+)\}/g, `${terms.sqrt} $1`)
      .replace(/\\times|\\cdot/g, " * ")
      .replace(/\\div/g, " / ")
      .replace(/\\neq?/g, " != ")
      .replace(/\\leq?/g, " <= ")
      .replace(/\\geq?/g, " >= ")
      .replace(/\\approx/g, " ≈ ")
      .replace(/\\pi/g, " pi ")
      .replace(/[{}]/g, " ")
      .trim();
    return formatMathSegment(cleaned, language);
  };

  let out = text
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, inner) => convertInner(inner))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, inner) => convertInner(inner))
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, inner) => convertInner(inner));

  // Only treat $...$ as LaTeX math if it does not look like currency ($50)
  out = out.replace(/\$(?!\d+(?:[.,]\d+)?(?:\s|$))([^$\n]{1,120})\$/g, (_, inner) =>
    convertInner(inner)
  );
  // Also handle bare \frac{a}{b} and \sqrt{x} outside $...$ delimiters
  out = out.replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, (_, a, b) =>
    formatMathSegment(`${a} ${terms.over} ${b}`, language)
  );
  out = out.replace(/\\sqrt\{([^}]+)\}/g, (_, x) =>
    formatMathSegment(`${terms.sqrt} ${x}`, language)
  );
  return out;
}

function formatMathInProse(text, language) {
  const { terms } = getTerms(language);
  let out = convertLatexMath(text, language);

  // Convert standalone unicode math notations and percentages
  out = out
    .replace(/(\d+(?:\.\d+)?)\s*%/g, `$1 ${terms.percent}`)
    .replace(/([A-Za-z0-9)])²/g, `$1 ${terms.squared}`)
    .replace(/([A-Za-z0-9)])³/g, `$1 ${terms.cubed}`)
    .replace(/√\s*\(?([A-Za-z0-9.+*/-]+)\)?/g, `${terms.sqrt} $1`)
    .replace(/≠/g, ` ${terms.notEquals} `)
    .replace(/≥/g, ` ${terms.gte} `)
    .replace(/≤/g, ` ${terms.lte} `)
    .replace(/≈/g, ` ${terms.approx} `);

  // Match arithmetic/algebraic expressions like `5 * 4 = 20`, `10 / 2`, `x + y = z`
  // Guard against hyphenated words (step-by-step), dates (2026-11-30), IPs (192.168.1.1), URLs
  const operand = "(?:\\(?-?\\d+(?:\\.\\d+)?\\)?|\\(?[a-zA-Z]\\)?)";
  const op = "(?:!=|>=|<=|[=+*×÷−<>]|\\s-\\s|\\s/\\s|(?<=\\d)\\/(?=\\d))";
  const mathExprRe = new RegExp(
    `(?<![\\w./-])${operand}(?:\\s*${op}\\s*${operand})+(?![\\w/-]|\\.\\d)`,
    "g"
  );

  out = out.replace(mathExprRe, (match) => {
    // Skip date-like strings or multi-slash paths if any
    if (/^\d{2,4}[-/]\d{1,2}[-/]\d{1,4}$/.test(match.trim())) return match;
    if (!/[=+*×÷−≠≤≥<>]|(?:\s[-/]\s)|(?:\d\/\d)/.test(match)) return match;
    return formatMathSegment(match, language);
  });

  return out;
}

function cleanInlineMarkdown(line, language) {
  let out = line;

  // Links and images
  out = out.replace(/!\[([^\]]*)\]\([^)]+\)/g, (_, alt) => (alt.trim() ? alt.trim() : ""));
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
    const cleanLabel = label.trim();
    if (/^https?:\/\//i.test(cleanLabel)) {
      try {
        return new URL(cleanLabel).hostname;
      } catch {
        return cleanLabel;
      }
    }
    return cleanLabel;
  });

  // Bare URLs -> readable hostname
  out = out.replace(/<((?:https?:\/\/)[^>\s]+)>/gi, "$1");
  out = out.replace(/https?:\/\/[^\s)>\]]+/gi, (rawUrl) => {
    try {
      const host = new URL(rawUrl).hostname.replace(/^www\./i, "");
      return host || "link";
    } catch {
      return rawUrl;
    }
  });

  // Strip decorative symbols before handling emphasized labels like **Important:** ⭐ Practice
  out = stripDecorations(out);

  // Bold/italic label followed by colon: "**Important:** Practice" or "**Important**: Practice" -> "Important. Practice"
  const labelStop = (label) => {
    const clean = label.trim();
    return `${clean}${hasEthiopic(clean) ? "።" : "."}`;
  };
  out = out.replace(/(\*\*|__)([^*\n_]+?):\1\s*(?=\S)/g, (_, __, label) => `${labelStop(label)} `);
  out = out.replace(/(\*\*|__)([^*\n_]+?)\1:\s*(?=\S)/g, (_, __, label) => `${labelStop(label)} `);
  out = out.replace(/(\*\*|__)([^*\n_]+?):\1\s*$/g, (_, __, label) => labelStop(label));
  out = out.replace(/(\*\*|__)([^*\n_]+?)\1:\s*$/g, (_, __, label) => labelStop(label));

  // Strip remaining bold/italic/strikethrough markers cleanly
  out = out.replace(/\*\*([^*\n]+?)\*\*/g, "$1");
  out = out.replace(/__([^_\n]+?)__/g, "$1");
  out = out.replace(/~~([^~\n]+?)~~/g, "$1");
  out = out.replace(/(^|[\s(])\*([^*\n]+?)\*(?=$|[\s.,!?;:)])/g, "$1$2");
  out = out.replace(/(^|[\s(])_([^_\n]+?)_(?=$|[\s.,!?;:)])/g, "$1$2");

  // Math formatting after markdown emphasis is stripped
  out = formatMathInProse(out, language);

  // Clean spaced slashes between bilingual/paired choices ("Sign in / Register" -> "Sign in, Register")
  out = out.replace(/\s+\/\s+/g, ", ");
  // Ensure clean pause spacing after Ethiopic punctuation (።፣፤)
  out = out.replace(/([።፣፤])(?=\S)/g, "$1 ");

  // Strip leftover stray formatting chars
  out = out.replace(/[*`~|]/g, " ");
  return out.replace(/\s+/g, " ").trim();
}

function convertTableBlock(rows, language) {
  const isSeparator = (row) =>
    /^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*(?::?-{2,}:?\s*\|?)?\s*$/.test(row);

  const splitCells = (row) => {
    let trimmed = row.trim();
    if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
    if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
    return trimmed.split("|").map((c) => cleanInlineMarkdown(c, language));
  };

  if (rows.length >= 2 && isSeparator(rows[1])) {
    const headers = splitCells(rows[0]);
    const spokenRows = [];
    for (let i = 2; i < rows.length; i += 1) {
      if (isSeparator(rows[i])) continue;
      const cells = splitCells(rows[i]);
      const pairs = cells
        .map((val, idx) => {
          if (!val) return "";
          const head = headers[idx];
          return head ? `${head}: ${val}` : val;
        })
        .filter(Boolean);
      if (pairs.length) {
        spokenRows.push(ensureSentenceEnd(pairs.join(", ")));
      }
    }
    return spokenRows.length ? spokenRows : [ensureSentenceEnd(headers.filter(Boolean).join(", "))];
  }

  return rows
    .filter((r) => !isSeparator(r))
    .map((r) => {
      const cells = splitCells(r).filter(Boolean);
      return cells.length ? ensureSentenceEnd(cells.join(", ")) : "";
    })
    .filter(Boolean);
}

/**
 * Transform rich educational text (Markdown, emojis, tables, code, math) into
 * clean, natural, punctuation-spaced speech text for TTS synthesis.
 */
export function prepareTextForSpeech(text, language = "en") {
  if (!text || typeof text !== "string") return "";

  let working = text.replace(/\r\n/g, "\n").replace(/[\u200B-\u200F\uFE0E\uFE0F\uFEFF]/g, "");

  // 1. Hold fenced code blocks safely
  const codePlaceholders = [];
  working = working.replace(/```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g, (_, langTag, body) => {
    const spokenCode = formatCodeBlock(langTag, body, language);
    const token = `SVCODEBLOCK${codePlaceholders.length}END`;
    codePlaceholders.push(spokenCode);
    return `\n${token}\n`;
  });

  // 2. Hold inline backtick spans safely
  const inlineCodePlaceholders = [];
  working = working.replace(/`([^`\n]+)`/g, (_, code) => {
    const spokenInline = formatInlineCode(code, language);
    const token = `SVINLINECODE${inlineCodePlaceholders.length}END`;
    inlineCodePlaceholders.push(spokenInline);
    return token;
  });

  // 3. Process line-by-line (tables, headings, horizontal rules, lists, blockquotes)
  const rawLines = working.split("\n");
  const outSegments = [];
  let idx = 0;

  while (idx < rawLines.length) {
    const line = rawLines[idx];

    // Table detection: contiguous lines with pipes
    if (line.includes("|") && idx + 1 < rawLines.length && rawLines[idx + 1].includes("|")) {
      const tableLines = [];
      while (idx < rawLines.length && rawLines[idx].includes("|")) {
        tableLines.push(rawLines[idx]);
        idx += 1;
      }
      outSegments.push(...convertTableBlock(tableLines, language));
      continue;
    }

    idx += 1;
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Horizontal rules (---, ***, ___, ===)
    if (/^([-*_=`~])\1{2,}$/.test(trimmed)) continue;

    // Placeholder line from fenced code block
    if (/^SVCODEBLOCK\d+END$/.test(trimmed)) {
      outSegments.push(trimmed);
      continue;
    }

    // Markdown headings (# Heading)
    const headingMatch = trimmed.match(/^#{1,6}\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const cleaned = cleanInlineMarkdown(headingMatch[1], language);
      if (cleaned) outSegments.push(ensureSentenceEnd(cleaned));
      continue;
    }

    // Blockquotes (> quote)
    const quoteFree = trimmed.replace(/^>+\s*/, "");

    // Ordered list item (1. step / 1) step)
    const orderedMatch = quoteFree.match(/^(\d+)[.)]\s+(.+)$/);
    if (orderedMatch) {
      const cleanedBody = cleanInlineMarkdown(orderedMatch[2], language);
      if (cleanedBody) {
        outSegments.push(ensureSentenceEnd(`${orderedMatch[1]}. ${cleanedBody}`));
      }
      continue;
    }

    // Unordered bullet list (- point, * point, + point, • point)
    const bulletMatch = quoteFree.match(/^(?:[-*+•▪◦▸▹◆◇★☆✓✔➜➔➤]+)\s+(.+)$/);
    if (bulletMatch) {
      const cleanedBody = cleanInlineMarkdown(bulletMatch[1], language);
      if (cleanedBody) outSegments.push(ensureSentenceEnd(cleanedBody));
      continue;
    }

    const cleanedLine = cleanInlineMarkdown(quoteFree, language);
    if (cleanedLine) {
      outSegments.push(ensureSentenceEnd(cleanedLine));
    }
  }

  let result = outSegments.join(" ");

  // Restore inline and block code placeholders
  inlineCodePlaceholders.forEach((val, i) => {
    result = result.replace(new RegExp(`SVINLINECODE${i}END`, "g"), val);
  });
  codePlaceholders.forEach((val, i) => {
    result = result.replace(new RegExp(`SVCODEBLOCK${i}END`, "g"), val);
  });

  // Final cleanup of repeated punctuation and whitespace
  result = result
    .replace(/\.{2,}/g, ".")
    .replace(/([!?።፧])\./g, "$1")
    .replace(/\s+([.,!?።፧;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

  return result;
}
