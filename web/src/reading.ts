// Latin-script readings shown under a translation: pinyin for Chinese,
// romanization for Korean. The libraries are loaded on first use, so other
// target languages do not pay for the pinyin dictionary (~135 KB gzip).

export interface Reading {
  /** Label shown above the reading. */
  label: string
  /** BCP 47 tag for the reading text. */
  lang: string
}

const READINGS: Readonly<Record<string, Reading>> = {
  'zh-hans': { label: 'Pinyin', lang: 'zh-Latn-pinyin' },
  'zh-hant': { label: 'Pinyin', lang: 'zh-Latn-pinyin' },
  ko: { label: 'Romanization', lang: 'ko-Latn' },
}

export function readingFor(lang: string): Reading | undefined {
  return READINGS[lang]
}

// Full-width punctuation that pinyin-pro passes through (space-separated);
// pinyin is written with Western punctuation. Curly quotes keep their
// direction, and corner / title brackets become curly quotes.
const PUNCT: Readonly<Record<string, string>> = {
  '，': ',', '。': '.', '、': ',', '；': ';', '：': ':', '！': '!', '？': '?',
  '（': '(', '）': ')', '「': '“', '」': '”', '『': '‘', '』': '’', '《': '“', '》': '”',
}

function tidyPinyin(line: string): string {
  return line
    .replace(/[，。、；：！？（）「」『』《》]/g, (c) => PUNCT[c] ?? c)
    .replace(/\s+([,.;:!?)”’…])/g, '$1')
    .replace(/([(“‘])\s+/g, '$1')
    // A space after a mark when a word follows, but not inside numbers (1,000 / 3.5).
    .replace(/(?<!\d)([,.;:!?])(?=[^\s,.;:!?)”’…])/g, '$1 ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** Convert `text` in `lang` to its reading, line by line. */
export async function toReading(text: string, lang: string): Promise<string> {
  const lines = text.split('\n')
  if (lang === 'zh-hans' || lang === 'zh-hant') {
    const { pinyin } = await import('pinyin-pro')
    const traditional = lang === 'zh-hant'
    return lines
      .map((l) => (l.trim() ? tidyPinyin(pinyin(l, { nonZh: 'consecutive', traditional })) : ''))
      .join('\n')
  }
  if (lang === 'ko') {
    const { romanize } = await import('es-hangul')
    // romanize() applies sound changes across punctuation, e.g. "포함)를" ->
    // "poham)neul". Romanizing each Hangul run alone keeps "포함)를" ->
    // "poham)reul"; it already stops at spaces on its own.
    return lines.map((l) => l.replace(/[가-힣]+/g, (w) => romanize(w))).join('\n')
  }
  throw new Error(`No reading for ${lang}`)
}
