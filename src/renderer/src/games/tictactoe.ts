// Phase 73: tic-tac-toe rules and the mascot's moves (easy: mostly random, hard: minimax). Pure and tested.

export type Mark = 'X' | 'O'
export type Cell = Mark | null
export type Board = readonly Cell[]
export type TttLevel = 'easy' | 'hard'
export type Outcome = Mark | 'draw' | null

/** The user plays X and moves first; the mascot plays O. */
export const USER: Mark = 'X'
export const BOT: Mark = 'O'

export const emptyBoard = (): Board => Array<Cell>(9).fill(null)

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
] as const

export function winningLine(b: Board): readonly number[] | null {
  return LINES.find(([x, y, z]) => b[x] !== null && b[x] === b[y] && b[x] === b[z]) ?? null
}

/** The winner, 'draw' for a full board without one, or null while the game goes on. */
export function outcome(b: Board): Outcome {
  const line = winningLine(b)
  if (line) return b[line[0]]
  return b.every((c) => c !== null) ? 'draw' : null
}

export const freeCells = (b: Board): number[] => b.flatMap((c, i) => (c === null ? [i] : []))

export const place = (b: Board, i: number, m: Mark): Board => b.map((c, j) => (j === i ? m : c))

const other = (m: Mark): Mark => (m === 'X' ? 'O' : 'X')

/** The cells where `m` would win right now. */
export const winningMoves = (b: Board, m: Mark): number[] => freeCells(b).filter((i) => winningLine(place(b, i, m)) !== null)

/** Score for `m`, who is to move: positive wins, sooner is better. */
function minimax(b: Board, m: Mark): number {
  const o = outcome(b)
  if (o === 'draw') return 0
  if (o !== null) return -(freeCells(b).length + 1) // the previous move won
  return Math.max(...freeCells(b).map((i) => -minimax(place(b, i, m), other(m))))
}

/** All moves that are as good as the best one. */
export function bestMoves(b: Board, m: Mark): number[] {
  const scored = freeCells(b).map((i) => ({ i, score: -minimax(place(b, i, m), other(m)) }))
  const top = Math.max(...scored.map((s) => s.score))
  return scored.filter((s) => s.score === top).map((s) => s.i)
}

/** Easy takes its own win now and then, and otherwise plays anywhere. */
export const EASY_WIN_CHANCE = 0.5

export function botMove(b: Board, level: TttLevel, rand: () => number = Math.random): number {
  const pick = (cells: number[]): number => cells[Math.min(cells.length - 1, Math.floor(rand() * cells.length))]
  if (level === 'hard') return pick(bestMoves(b, BOT))
  const wins = winningMoves(b, BOT)
  if (wins.length && rand() < EASY_WIN_CHANCE) return pick(wins)
  return pick(freeCells(b))
}

/** Worth a comment: the user's move at `i` stops the mascot's three in a row, or opens two threats at once. */
export function isGoodMove(before: Board, i: number): boolean {
  const after = place(before, i, USER)
  if (outcome(after) !== null) return false // a win or a draw gets its own comment
  return winningMoves(before, BOT).includes(i) || winningMoves(after, USER).length >= 2
}
