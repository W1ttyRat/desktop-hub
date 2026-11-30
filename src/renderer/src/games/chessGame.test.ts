import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { canUndo, chessResult, isGoodChessMove, needsPromotion, newChess, playMove, replay, sanitizeChess, undoMove, type ChessSave } from './chessGame'

/** Play 'e2e4'-style moves from a save; every one must be legal. */
function play(moves: string, save: ChessSave = newChess()): ChessSave {
  for (const m of moves.split(' ')) {
    const next = playMove(save, m.slice(0, 2), m.slice(2, 4), m[4])
    if (!next) throw new Error(`illegal: ${m}`)
    save = next.save
  }
  return save
}

const fromFen = (fen: string): ChessSave => ({ ...newChess(), pgn: new Chess(fen).pgn() })

const good = (fen: string, from: string, to: string): boolean => {
  const c = new Chess(fen)
  const m = c.move({ from, to, promotion: 'q' })
  return isGoodChessMove(c, m)
}

describe('chess game', () => {
  it('rejects illegal moves', () => {
    expect(playMove(newChess(), 'e2', 'e5')).toBeNull()
  })

  it('is won, lost and drawn', () => {
    const won = play('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7')
    expect(chessResult(won)).toEqual({ result: 'won', reason: 'Checkmate' })
    expect(playMove(won, 'e8', 'f7')).toBeNull()
    expect(chessResult(play('f2f3 e7e5 g2g4 d8h4'))).toEqual({ result: 'lost', reason: 'Checkmate' })
    expect(chessResult({ ...play('e2e4'), resigned: true })).toEqual({ result: 'lost', reason: 'You resigned' })
    expect(chessResult(play('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8'))).toEqual({ result: 'draw', reason: 'The same position three times' })
    expect(chessResult(play('b6c7', fromFen('k7/8/1Q6/8/8/8/8/7K w - - 0 1')))?.reason).toBe('Stalemate')
    expect(chessResult(newChess())).toBeNull()
  })

  it('takes back the last full turn, or only the unanswered move', () => {
    expect(replay(undoMove(play('e2e4 e7e5 g1f3 b8c6')).pgn).history()).toEqual(['e4', 'e5'])
    expect(replay(undoMove(play('e2e4 e7e5 g1f3')).pgn).history()).toEqual(['e4', 'e5'])
    expect(canUndo(newChess())).toBe(false)
    expect(canUndo(play('f2f3 e7e5 g2g4 d8h4'))).toBe(false)
  })

  it('keeps a custom start position through moves and undo', () => {
    const start = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1'
    expect(needsPromotion(new Chess(start), 'a7', 'a8')).toBe(true)
    const moved = play('a7a8q', fromFen(start))
    expect(replay(moved.pgn).get('a8')?.type).toBe('q')
    expect(replay(undoMove(moved).pgn).fen()).toBe(start)
  })

  it('reads a stored game and starts over on a broken one', () => {
    const save = { ...play('e2e4'), level: 'hard' as const }
    expect(sanitizeChess(JSON.parse(JSON.stringify(save)))).toEqual(save)
    expect(sanitizeChess({ pgn: '1. nonsense', level: 'hard' })).toEqual(newChess('hard'))
    expect(sanitizeChess(null)).toEqual(newChess())
  })

  it('notices winning captures, forks and a new queen', () => {
    expect(good('4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1', 'e4', 'd5')).toBe(true) // pawn takes queen
    expect(good('4k3/8/4p3/3p4/8/2N5/8/4K3 w - - 0 1', 'c3', 'd5')).toBe(false) // gives a knight for a pawn
    expect(good('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5', 'c7')).toBe(true) // fork of king and rook
    expect(good('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'a7', 'a8')).toBe(true)
    expect(good('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'e2', 'e4')).toBe(false)
  })
})
