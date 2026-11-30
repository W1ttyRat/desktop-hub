import { describe, expect, it, vi } from 'vitest'
import { ChessEngine, SEARCH_TIMEOUT_MS, parseBestMove, type EngineWorker } from './chessEngine'

function fake(): EngineWorker & { sent: string[]; dead: boolean; say(line: string): void } {
  return {
    sent: [],
    dead: false,
    onmessage: null,
    onerror: null,
    postMessage(line) {
      this.sent.push(line)
    },
    terminate() {
      this.dead = true
    },
    say(line) {
      this.onmessage?.({ data: line })
    }
  }
}

describe('chess engine client', () => {
  it('reads best moves', () => {
    expect(parseBestMove('bestmove e7e5 ponder g1f3')).toEqual({ from: 'e7', to: 'e5' })
    expect(parseBestMove('bestmove a2a1q')).toEqual({ from: 'a2', to: 'a1', promotion: 'q' })
    expect(parseBestMove('bestmove (none)')).toBeNull()
  })

  it('sends the level and position and reuses the worker', async () => {
    const w = fake()
    const make = vi.fn(() => w)
    const engine = new ChessEngine(make)
    const first = engine.bestMove('FEN', 'easy')
    expect(w.sent).toEqual(['uci', 'setoption name Skill Level value 0', 'position fen FEN', 'go depth 1'])
    w.say('info depth 1')
    w.say('bestmove e7e5')
    await expect(first).resolves.toEqual({ from: 'e7', to: 'e5' })
    const second = engine.bestMove('FEN2', 'hard')
    w.say('bestmove d7d5')
    await expect(second).resolves.toEqual({ from: 'd7', to: 'd5' })
    expect(make).toHaveBeenCalledTimes(1)
    expect(w.sent.at(-1)).toBe('go movetime 1000')
  })

  it('drops the worker when a search is cancelled, so the next one is clean', async () => {
    const workers: ReturnType<typeof fake>[] = []
    const engine = new ChessEngine(() => {
      workers.push(fake())
      return workers[workers.length - 1]
    })
    const first = engine.bestMove('FEN', 'medium')
    engine.stop()
    await expect(first).rejects.toThrow('cancelled')
    expect(workers[0].dead).toBe(true)
    const second = engine.bestMove('FEN', 'medium')
    workers[1].say('bestmove e7e5')
    await expect(second).resolves.toEqual({ from: 'e7', to: 'e5' })
  })

  it('reports an engine that cannot start or stays silent', async () => {
    const broken = new ChessEngine(() => {
      throw new Error('no worker')
    })
    await expect(broken.bestMove('FEN', 'easy')).rejects.toThrow('could not start')
    vi.useFakeTimers()
    const silent = new ChessEngine(fake).bestMove('FEN', 'easy')
    const check = expect(silent).rejects.toThrow('did not answer')
    await vi.advanceTimersByTimeAsync(SEARCH_TIMEOUT_MS)
    await check
    vi.useRealTimers()
  })
})
