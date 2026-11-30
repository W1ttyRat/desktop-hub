/** Phase 73: chess against the mascot; Stockfish picks its moves. */
import { useEffect, useRef, useState } from 'react'
import { SectionCard, Segmented } from '../ui/controls'
import { mascotDirector } from '../mascot/director'
import { ChessBoard, PIECE_NAME, pieceText } from './ChessBoard'
import { ChessEngine } from './chessEngine'
import { createStockfish } from './stockfishWorker'
import { useSaved } from './saved'
import { canUndo, chessResult, isGoodChessMove, needsPromotion, newChess, playMove, replay, sanitizeChess, undoMove, type ChessLevel, type ChessSave } from './chessGame'

/** The mascot never answers faster than this. */
const MIN_THINK_MS = 500

const END_TEXT = { won: 'You win', lost: 'The mascot wins', draw: 'A draw' } as const

export function ChessView(): React.JSX.Element {
  const [save, setSave] = useSaved('games.chess', sanitizeChess)
  const [error, setError] = useState<string | null>(null)
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null)
  const engineRef = useRef<ChessEngine | null>(null)
  const engine = (): ChessEngine => (engineRef.current ??= new ChessEngine(createStockfish))
  useEffect(() => () => engineRef.current?.stop(), [])

  const chess = replay(save.pgn)
  const result = chessResult(save, chess)
  const history = chess.history({ verbose: true })
  const botTurn = !result && chess.turn() === 'b'

  useEffect(() => {
    if (!botTurn || error) return
    let wanted = true
    const pause = new Promise((r) => window.setTimeout(r, MIN_THINK_MS))
    Promise.all([engine().bestMove(replay(save.pgn).fen(), save.level), pause]).then(
      ([m]) => {
        if (!wanted) return
        const next = playMove(save, m.from, m.to, m.promotion)
        if (!next) return setError('The chess engine sent a move that is not legal.')
        setSave(next.save)
        const end = chessResult(next.save)
        if (end) mascotDirector.game(end.result)
      },
      (e: unknown) => {
        if (wanted) setError(e instanceof Error ? e.message : String(e))
      }
    )
    return () => {
      wanted = false
      engineRef.current?.cancel()
    }
  }, [botTurn, save.pgn, save.level, error]) // eslint-disable-line react-hooks/exhaustive-deps

  const apply = (from: string, to: string, promoteTo?: string): void => {
    const next = playMove(save, from, to, promoteTo)
    if (!next) return
    setPromotion(null)
    setSave(next.save)
    const after = replay(next.save.pgn)
    const end = chessResult(next.save, after)
    mascotDirector.game(end ? end.result : isGoodChessMove(after, next.move) ? 'good' : 'move')
  }

  const reset = (next: ChessSave): void => {
    setError(null)
    setPromotion(null)
    setSave(next)
  }

  const resign = (): void => {
    reset({ ...save, resigned: true })
    mascotDirector.game('lost')
  }

  const last = history.at(-1)
  const moves = chess.history()
  const status = result
    ? `${END_TEXT[result.result]}. ${result.reason}.`
    : botTurn
      ? 'The mascot is thinking…'
      : chess.inCheck()
        ? 'Check. Your move.'
        : 'Your move.'

  return (
    <SectionCard title="Chess" sub="You are White. Drag a piece, or click it and then a square.">
      <div className="game-bar">
        <Segmented<ChessLevel>
          label="Chess level"
          value={save.level}
          options={[
            { value: 'easy', label: 'Easy', testId: 'chess-easy' },
            { value: 'medium', label: 'Medium', testId: 'chess-medium' },
            { value: 'hard', label: 'Hard', testId: 'chess-hard' }
          ]}
          onChange={(level) => setSave({ ...save, level })}
        />
        <button className="btn small" data-testid="chess-new" onClick={() => reset(newChess(save.level))}>
          New game
        </button>
        <button className="btn small" data-testid="chess-undo" disabled={!canUndo(save)} onClick={() => reset(undoMove(save))}>
          Undo
        </button>
        <button className="btn small danger" data-testid="chess-resign" disabled={result !== null || history.length === 0} onClick={resign}>
          Resign
        </button>
      </div>
      <p className="game-status" role="status" data-testid="chess-status">
        {status}
      </p>
      {error && (
        <p className="error" role="alert">
          {error}{' '}
          <button className="btn small" onClick={() => setError(null)}>
            Try again
          </button>
        </p>
      )}
      <ChessBoard
        chess={chess}
        active={!result && !botTurn && !promotion}
        lastMove={last ? { from: last.from, to: last.to } : null}
        onMove={(from, to) => (needsPromotion(chess, from, to) ? setPromotion({ from, to }) : apply(from, to))}
      />
      {promotion && (
        <div className="game-bar" role="group" aria-label="Promote the pawn to">
          <span>Promote to</span>
          {(['q', 'r', 'b', 'n'] as const).map((p) => (
            <button key={p} className="btn small chess-promote" data-testid={`promote-${p}`} aria-label={PIECE_NAME[p]} onClick={() => apply(promotion.from, promotion.to, p)}>
              {pieceText(p)}
            </button>
          ))}
          <button className="btn small" onClick={() => setPromotion(null)}>
            Cancel
          </button>
        </div>
      )}
      {moves.length > 0 && (
        <p className="chess-moves dim" data-testid="chess-moves">
          {moves.map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${m}` : m)).join(' ')}
        </p>
      )}
      <p className="ui-sub game-credit">Chess engine: Stockfish.js (GPL-3.0).</p>
    </SectionCard>
  )
}
