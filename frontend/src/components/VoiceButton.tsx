import { Mic } from 'lucide-react'
import { useEffect, useState } from 'react'

/** The part of the Web Speech API used here; it is declared locally because browsers prefix it. */
interface Recognizer {
  lang: string
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  abort(): void
}
type RecognizerClass = new () => Recognizer

export type VoiceProblem = 'denied' | 'network' | 'failed'

interface Props {
  onText: (text: string) => void
  /** Called with null when a new attempt starts. */
  onProblem: (problem: VoiceProblem | null) => void
  compact?: boolean
  /** Draw inside the Products search control, sharing its border. */
  attached?: boolean
}

/**
 * Microphone button for voice search (D22, D92). The browser turns speech into text;
 * this app never records or uploads audio. Renders nothing where the browser has no
 * speech recognition.
 */
export function VoiceButton({ onText, onProblem, compact = false, attached = false }: Props) {
  const [recognizer, setRecognizer] = useState<Recognizer | null>(null)
  // Stop listening when the recognizer is replaced or the page is left.
  useEffect(() => () => recognizer?.abort(), [recognizer])

  const scope = window as unknown as Record<string, RecognizerClass | undefined>
  const Recognition = scope.SpeechRecognition ?? scope.webkitSpeechRecognition
  if (!Recognition || !window.isSecureContext) return null

  const toggle = () => {
    if (recognizer) {
      recognizer.abort()
      return
    }
    const recognition = new Recognition()
    recognition.lang = 'fa-IR'
    recognition.onresult = (event) => onText(event.results[0]?.[0]?.transcript ?? '')
    recognition.onerror = ({ error }) => {
      if (error === 'not-allowed' || error === 'service-not-allowed') onProblem('denied')
      else if (error === 'network') onProblem('network')
      // Silence and a deliberate stop are not problems worth a message.
      else if (error !== 'no-speech' && error !== 'aborted') onProblem('failed')
    }
    recognition.onend = () => setRecognizer(null)
    onProblem(null)
    setRecognizer(recognition)
    try {
      recognition.start()
    } catch {
      setRecognizer(null)
      onProblem('failed')
    }
  }

  const listening = recognizer !== null
  const frame = attached
    ? "size-11 rounded-e-lg border-0 before:absolute before:inset-y-3 before:start-0 before:border-s before:border-slate-300 before:content-[''] dark:before:border-text-dark/25"
    : `${compact ? 'size-11 rounded-[10px]' : 'size-12 rounded-xl'} border`
  return (
    <button
      type="button"
      aria-label={listening ? 'توقف جستجوی صوتی' : 'جستجوی صوتی'}
      aria-pressed={listening}
      onClick={toggle}
      className={`focus-ring relative flex ${frame} shrink-0 items-center justify-center ${
        listening
          ? 'border-accent bg-accent text-on-accent'
          : 'border-slate-300 hover:bg-charcoal/10 dark:border-text-dark/25 dark:hover:bg-text-dark/10'
      }`}
    >
      <Mic
        size={20}
        aria-hidden="true"
        className={listening ? 'animate-pulse motion-reduce:animate-none' : undefined}
      />
    </button>
  )
}
