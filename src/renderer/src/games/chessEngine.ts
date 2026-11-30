// Phase 73: talks UCI to Stockfish running in a web worker, so a search never blocks the UI.
import type { ChessLevel } from './chessGame'

/** Stockfish "Skill Level" (0-20) and search limits per level. */
export const ENGINE_LEVELS: Record<ChessLevel, { skill: number; go: string }> = {
  easy: { skill: 0, go: 'depth 1' },
  medium: { skill: 6, go: 'depth 6' },
  hard: { skill: 20, go: 'movetime 1000' }
}

/** A search that has not answered by now counts as broken (the first one also loads the engine). */
export const SEARCH_TIMEOUT_MS = 20_000

export interface EngineWorker {
  onmessage: ((e: { data: unknown }) => void) | null
  onerror: ((e: unknown) => void) | null
  postMessage(line: string): void
  terminate(): void
}

export interface EngineMove {
  from: string
  to: string
  promotion?: string
}

export function parseBestMove(line: string): EngineMove | null {
  const m = /^bestmove ([a-h][1-8])([a-h][1-8])([qrbn])?/.exec(line)
  return m ? { from: m[1], to: m[2], ...(m[3] ? { promotion: m[3] } : {}) } : null
}

/** One search at a time. Dropping a search also drops the worker, so a late answer can never reach a newer position. */
export class ChessEngine {
  private worker: EngineWorker | null = null
  private pending: { reject(e: Error): void; timer: ReturnType<typeof setTimeout> } | null = null

  constructor(private makeWorker: () => EngineWorker) {}

  bestMove(fen: string, level: ChessLevel): Promise<EngineMove> {
    this.cancel()
    return new Promise((resolve, reject) => {
      const fail = (message: string): void => {
        this.stop(message)
      }
      this.pending = { reject, timer: setTimeout(() => fail('The chess engine did not answer.'), SEARCH_TIMEOUT_MS) }
      try {
        const w = (this.worker ??= this.makeWorker())
        w.onerror = () => fail('The chess engine could not start.')
        w.onmessage = (e) => {
          if (typeof e.data !== 'string' || !e.data.startsWith('bestmove')) return
          const move = parseBestMove(e.data)
          if (!move) return fail('The chess engine found no move.')
          this.settle()
          resolve(move)
        }
        const l = ENGINE_LEVELS[level]
        for (const line of ['uci', `setoption name Skill Level value ${l.skill}`, `position fen ${fen}`, `go ${l.go}`]) w.postMessage(line)
      } catch {
        fail('The chess engine could not start.')
      }
    })
  }

  private settle(): void {
    if (this.pending) clearTimeout(this.pending.timer)
    this.pending = null
  }

  /** Drop a running search; an idle worker is kept for the next move. */
  cancel(): void {
    if (this.pending) this.stop()
  }

  stop(reason = 'Search cancelled.'): void {
    const p = this.pending
    this.settle()
    this.worker?.terminate()
    this.worker = null
    p?.reject(new Error(reason))
  }
}
