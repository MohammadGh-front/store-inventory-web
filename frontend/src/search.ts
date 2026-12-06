export const MIN_SEARCH_WORDS = 2
export const SEARCH_HINT = 'برای جستجو، حداقل دو کلمه وارد کنید.'

/** Match the API's word boundaries, ignoring invisible format marks. */
export function searchWordCount(text: string): number {
  const clean = text.replace(/\p{Cf}/gu, '').trim()
  return clean ? clean.split(/\s+/u).length : 0
}

export function searchAllowed(text: string): boolean {
  const count = searchWordCount(text)
  return count === 0 || count >= MIN_SEARCH_WORDS
}
