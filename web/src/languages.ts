// Language codes accepted by the PLaMo 3 Translate chat template.
// Source: "Supported Languages" in the model card (models/.../README.md).
export const LANGUAGES: ReadonlyArray<{ code: string; name: string }> = [
  { code: 'ja', name: 'Japanese' },
  { code: 'ja-easy', name: 'Japanese (Easy)' },
  { code: 'en', name: 'English' },
  { code: 'zh-hans', name: 'Chinese (Simplified)' },
  { code: 'zh-hant', name: 'Chinese (Traditional)' },
  { code: 'ko', name: 'Korean' },
  { code: 'ar', name: 'Arabic' },
  { code: 'az', name: 'Azerbaijani' },
  { code: 'be', name: 'Belarusian' },
  { code: 'bg', name: 'Bulgarian' },
  { code: 'bn', name: 'Bengali' },
  { code: 'ca', name: 'Catalan' },
  { code: 'ceb', name: 'Cebuano' },
  { code: 'de', name: 'German' },
  { code: 'es', name: 'Spanish' },
  { code: 'et', name: 'Estonian' },
  { code: 'eu', name: 'Basque' },
  { code: 'fa', name: 'Persian' },
  { code: 'fr', name: 'French' },
  { code: 'gu', name: 'Gujarati' },
  { code: 'he', name: 'Hebrew' },
  { code: 'hi', name: 'Hindi' },
  { code: 'hr', name: 'Croatian' },
  { code: 'hu', name: 'Hungarian' },
  { code: 'hy', name: 'Armenian' },
  { code: 'id', name: 'Indonesian' },
  { code: 'it', name: 'Italian' },
  { code: 'jv', name: 'Javanese' },
  { code: 'ka', name: 'Georgian' },
  { code: 'kk', name: 'Kazakh' },
  { code: 'km', name: 'Khmer' },
  { code: 'lt', name: 'Lithuanian' },
  { code: 'lv', name: 'Latvian' },
  { code: 'ml', name: 'Malayalam' },
  { code: 'mr', name: 'Marathi' },
  { code: 'ms', name: 'Malay' },
  { code: 'my', name: 'Burmese' },
  { code: 'ne', name: 'Nepali' },
  { code: 'nl', name: 'Dutch' },
  { code: 'pa', name: 'Punjabi' },
  { code: 'pl', name: 'Polish' },
  { code: 'ru', name: 'Russian' },
  { code: 'si', name: 'Sinhala' },
  { code: 'sk', name: 'Slovak' },
  { code: 'sl', name: 'Slovenian' },
  { code: 'sr', name: 'Serbian' },
  { code: 'sw', name: 'Swahili' },
  { code: 'ta', name: 'Tamil' },
  { code: 'te', name: 'Telugu' },
  { code: 'th', name: 'Thai' },
  { code: 'tl', name: 'Tagalog' },
  { code: 'ur', name: 'Urdu' },
  { code: 'uz', name: 'Uzbek' },
  { code: 'vi', name: 'Vietnamese' },
]

const NAMES: ReadonlyMap<string, string> = new Map(LANGUAGES.map((l) => [l.code, l.name]))

export function languageName(code: string): string {
  return NAMES.get(code) ?? code
}

// One-click picks shown under the language selects; labels are endonyms.
export const QUICK_LANGUAGES: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'ja', label: '日本語' },
  { code: 'en', label: 'English' },
  { code: 'zh-hans', label: '简体中文' },
  { code: 'ko', label: '한국어' },
]

/**
 * BCP 47 tag for the `lang` attribute, so the browser picks the right CJK
 * glyphs and fonts (Han characters differ between ja, zh-Hans, zh-Hant).
 */
export function htmlLang(code: string): string {
  if (code === 'ja-easy') return 'ja'
  if (code === 'zh-hans') return 'zh-Hans'
  if (code === 'zh-hant') return 'zh-Hant'
  return code
}
