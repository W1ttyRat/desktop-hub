/** Phase 73: tic-tac-toe against the mascot. */
import { useEffect } from 'react'
import { SectionCard, Segmented } from '../ui/controls'
import { mascotDirector, type GameEvent } from '../mascot/director'
import { useSaved } from './saved'
import { BOT, USER, botMove, emptyBoard, isGoodMove, outcome, place, winningLine, type Board, type Outcome, type TttLevel } from './tictactoe'

const BOT_DELAY_MS = 500

interface Save {
  board: Board
  level: TttLevel
}

function read(raw: unknown): Save {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const board = r.board
  const ok = Array.isArray(board) && board.length === 9 && board.every((c) => c === null || c === USER || c === BOT)
  return { board: ok ? (board as Board) : emptyBoard(), level: r.level === 'hard' ? 'hard' : 'easy' }
}

const endEvent = (o: Exclude<Outcome, null>): GameEvent => (o === 'draw' ? 'draw' : o === USER ? 'won' : 'lost')

const END_TEXT = { X: 'You win.', O: 'The mascot wins.', draw: 'A draw.' } as const

export function TicTacToeView(): React.JSX.Element {
  const [save, setSave] = useSaved('games.tictactoe', read)
  const { board, level } = save
  const over = outcome(board)
  const line = winningLine(board)
  const botTurn = over === null && board.filter((c) => c === USER).length > board.filter((c) => c === BOT).length

  useEffect(() => {
    if (!botTurn) return
    const id = window.setTimeout(() => {
      const next = place(board, botMove(board, level), BOT)
      setSave({ board: next, level })
      const end = outcome(next)
      if (end) mascotDirector.game(endEvent(end))
    }, BOT_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [botTurn, board, level]) // eslint-disable-line react-hooks/exhaustive-deps

  const move = (i: number): void => {
    if (over || botTurn || board[i] !== null) return
    const next = place(board, i, USER)
    setSave({ board: next, level })
    const end = outcome(next)
    mascotDirector.game(end ? endEvent(end) : isGoodMove(board, i) ? 'good' : 'move')
  }

  return (
    <SectionCard title="Tic-tac-toe" sub="You are X and move first.">
      <div className="game-bar">
        <Segmented<TttLevel>
          label="Tic-tac-toe level"
          value={level}
          options={[
            { value: 'easy', label: 'Easy', testId: 'ttt-easy' },
            { value: 'hard', label: 'Hard', testId: 'ttt-hard' }
          ]}
          onChange={(v) => setSave({ board, level: v })}
        />
        <button className="btn small" data-testid="ttt-new" onClick={() => setSave({ board: emptyBoard(), level })}>
          New game
        </button>
      </div>
      <p className="game-status" role="status" data-testid="ttt-status">
        {over ? END_TEXT[over] : botTurn ? 'The mascot is thinking…' : 'Your move.'}
      </p>
      <div className="ttt-board" role="group" aria-label="Tic-tac-toe board">
        {board.map((c, i) => (
          <button
            key={i}
            type="button"
            className={`ttt-cell${c ? ` ttt-${c.toLowerCase()}` : ''}${line?.includes(i) ? ' ttt-win' : ''}`}
            data-testid={`ttt-cell-${i}`}
            aria-label={`Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}: ${c ?? 'empty'}`}
            aria-disabled={over !== null || botTurn || c !== null}
            onClick={() => move(i)}
          >
            {c}
          </button>
        ))}
      </div>
    </SectionCard>
  )
}
