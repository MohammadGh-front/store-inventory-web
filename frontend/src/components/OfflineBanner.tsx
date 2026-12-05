import { useSyncExternalStore } from 'react'

function subscribe(notify: () => void) {
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
  return () => {
    window.removeEventListener('online', notify)
    window.removeEventListener('offline', notify)
  }
}

/** Status only: never queue writes or persist inventory in browser storage. */
export function OfflineBanner() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  )
  return online ? null : (
    <p
      role="status"
      className="border-b border-amber-400 bg-cream px-4 py-3 text-sm leading-6 text-charcoal"
    >
      اتصال اینترنت قطع است. اطلاعات ممکن است قدیمی باشد؛ پس از اتصال، دوباره دریافت می‌شود.
    </p>
  )
}
