import { useCallback, useEffect, useRef, useState } from 'react'

/** Flash a success message that auto-clears after a few seconds. */
export function useSuccessMessage(timeoutMs = 3500) {
  const [success, setSuccessState] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearSuccess = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setSuccessState(null)
  }, [])

  const setSuccess = useCallback(
    (message: string) => {
      if (timer.current) clearTimeout(timer.current)
      setSuccessState(message)
      timer.current = setTimeout(() => {
        setSuccessState(null)
        timer.current = null
      }, timeoutMs)
    },
    [timeoutMs],
  )

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  return { success, setSuccess, clearSuccess }
}
