export const SEARCH_HINT = 'برای جستجو، حداقل دو حرف وارد کنید.'

/** Empty text browses everything; a single character waits for a second one (D209). */
export function searchReady(text: string): boolean {
  return text.trim().length !== 1
}
