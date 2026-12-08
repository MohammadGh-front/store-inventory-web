/** The text actually searched: fewer than two characters means no search, so the full list shows (D209). */
export function searchTerm(text: string): string {
  const trimmed = text.trim()
  return trimmed.length >= 2 ? trimmed : ''
}
