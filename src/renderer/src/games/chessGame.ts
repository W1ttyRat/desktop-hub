// Phase 73: the chess game against the mascot, as plain saved data on top of the chess.js rules. Pure and tested.
import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'

export const CHESS_LEVELS = ['easy', 'medium', 'hard'] as const
export type ChessLevel = (typeof CHESS_LEVELS)[number]

/** The user plays White, the mascot Black. */
export interface ChessSave {
  /** PGN of the game so far (it carries the start position, if that is not the normal one). */
  pgn: string
  level: ChessLevel
  resigned: boolean
}

export const newChess = (level: ChessLevel = 'easy'): ChessSave => ({ pgn: '', level, resigned: false })

export function replay(pgn: string): Chess {
  const c = new Chess()
  if (pgn) c.loadPgn(pgn)
  return c
}

/** Any stored value to a game; an unreadable one starts over. */
export function sanitizeChess(raw: unknown): ChessSave {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const level = CHESS_LEVELS.includes(r.level as ChessLevel) ? (r.level as ChessLevel) : 'easy'
  if (typeof r.pgn !== 'string') return newChess(level)
  try {
    replay(r.pgn)
  } catch {
    return newChess(level)
  }
  return { pgn: r.pgn, level, resigned: r.resigned === true }
}

/** From the user's side. */
export type GameResult = 'won' | 'lost' | 'draw'

export interface ChessResult {
  result: GameResult
  reason: string
}

/** How the game ended, or null while it goes on. */
export function chessResult(save: ChessSave, c: Chess = replay(save.pgn)): ChessResult | null {
  if (save.resigned) return { result: 'lost', reason: 'You resigned' }
  if (c.isCheckmate()) return { result: c.turn() === 'b' ? 'won' : 'lost', reason: 'Checkmate' }
  if (c.isStalemate()) return { result: 'draw', reason: 'Stalemate' }
  if (c.isInsufficientMaterial()) return { result: 'draw', reason: 'Not enough pieces to mate' }
  if (c.isThreefoldRepetition()) return { result: 'draw', reason: 'The same position three times' }
  if (c.isDraw()) return { result: 'draw', reason: 'Fifty moves without progress' }
  return null
}

/** The game after a move, or null when the move is illegal or the game is over. */
export function playMove(save: ChessSave, from: string, to: string, promotion?: string): { save: ChessSave; move: Move } | null {
  const c = replay(save.pgn)
  if (chessResult(save, c)) return null
  try {
    const move = c.move({ from, to, promotion })
    return { save: { ...save, pgn: c.pgn() }, move }
  } catch {
    return null
  }
}

export const canUndo = (save: ChessSave): boolean => {
  if (chessResult(save)) return false
  const c = replay(save.pgn)
  return c.history().length >= (c.turn() === 'w' ? 2 : 1)
}

/** Take back the user's last move, together with the mascot's answer if it has one. Not after the game has ended. */
export function undoMove(save: ChessSave): ChessSave {
  if (!canUndo(save)) return save
  const c = replay(save.pgn)
  if (c.turn() === 'w') c.undo()
  c.undo()
  return { ...save, pgn: c.pgn() }
}

export const needsPromotion = (c: Chess, from: string, to: string): boolean =>
  c.moves({ square: from as Square, verbose: true }).some((m) => m.to === to && m.promotion !== undefined)

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }

/**
 * Worth a comment, judged by material only (no engine search): a new queen, a capture that wins at least a minor piece's
 * worth, or a move to a safe square that attacks two bigger targets at once. `after` is the position with `m` played.
 */
export function isGoodChessMove(after: Chess, m: Move): boolean {
  const attacked = after.isAttacked(m.to, m.color === 'w' ? 'b' : 'w')
  if (m.promotion === 'q' && !attacked) return true
  const mover = VALUE[m.promotion ?? m.piece]
  if (m.captured && VALUE[m.captured] - (attacked ? mover : 0) >= 3) return true
  if (attacked) return false
  let targets = 0
  for (const piece of after.board().flat()) {
    if (piece && piece.color !== m.color && VALUE[piece.type] > mover && after.attackers(piece.square, m.color).includes(m.to)) targets++
  }
  return targets >= 2
}
