/** Runs async jobs at most `max` at a time, in the order they were queued (so many project cards do not spawn many git calls at once). */
export function createLimiter(max: number): <T>(job: () => Promise<T>) => Promise<T> {
  let active = 0
  const queue: Array<() => void> = []
  const next = (): void => {
    if (active >= max) return
    const start = queue.shift()
    if (start) start()
  }
  return <T>(job: () => Promise<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      queue.push(() => {
        active++
        job().then(resolve, reject).finally(() => {
          active--
          next()
        })
      })
      next()
    })
}
