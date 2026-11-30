/** Phase 73: the chess board, seen from White. A piece is moved by dragging it, or by clicking it and then a square. */
import { useEffect, useState } from 'react'
import type { Chess, PieceSymbol, Square } from 'chess.js'

/** The filled shapes for both sides (the colour comes from CSS). U+FE0E keeps Windows from drawing the pawn as an emoji. */
const GLYPH: Record<PieceSymbol, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
export const PIECE_NAME: Record<PieceSymbol, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
export const pieceText = (type: PieceSymbol): string => `${GLYPH[type]}︎`

const FILES = 'abcdefgh'

interface Props {
  chess: Chess
  /** The user may move now. */
  active: boolean
  lastMove: { from: string; to: string } | null
  onMove(from: string, to: string): void
}

export function ChessBoard({ chess, active, lastMove, onMove }: Props): React.JSX.Element {
  const [selected, setSelected] = useState<Square | null>(null)
  const fen = chess.fen()
  useEffect(() => setSelected(null), [fen, active])

  const targets = new Set<string>(selected ? chess.moves({ square: selected, verbose: true }).map((m) => m.to) : [])
  const mine = (s: Square): boolean => active && chess.get(s)?.color === 'w'
  const checked = chess.inCheck() ? chess.turn() : null

  const click = (s: Square): void => {
    if (selected && targets.has(s)) {
      setSelected(null)
      onMove(selected, s)
    } else setSelected(mine(s) && s !== selected ? s : null)
  }

  return (
    <div className="chess-board" role="group" aria-label="Chess board">
      {chess.board().flatMap((row, y) =>
        row.map((piece, x) => {
          const s = `${FILES[x]}${8 - y}` as Square
          const cls = [
            'chess-square',
            (x + y) % 2 === 0 ? 'sq-light' : 'sq-dark',
            selected === s && 'is-selected',
            targets.has(s) && (piece ? 'is-capture' : 'is-target'),
            lastMove && (lastMove.from === s || lastMove.to === s) && 'is-last',
            piece?.type === 'k' && piece.color === checked && 'is-check'
          ]
          return (
            <button
              key={s}
              type="button"
              className={cls.filter(Boolean).join(' ')}
              data-testid={`square-${s}`}
              aria-label={`${s} ${piece ? `${piece.color === 'w' ? 'white' : 'black'} ${PIECE_NAME[piece.type]}` : 'empty'}`}
              aria-pressed={selected === s}
              onClick={() => click(s)}
              onDragOver={(e) => {
                if (targets.has(s)) e.preventDefault()
              }}
              onDrop={(e) => {
                e.preventDefault()
                if (selected && targets.has(s)) click(s)
              }}
            >
              {piece && (
                <span
                  className={`chess-piece ${piece.color === 'w' ? 'piece-white' : 'piece-black'}`}
                  draggable={mine(s)}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', s)
                    e.dataTransfer.effectAllowed = 'move'
                    setSelected(s)
                  }}
                  aria-hidden
                >
                  {pieceText(piece.type)}
                </span>
              )}
              {x === 0 && <span className="chess-rank" aria-hidden>{8 - y}</span>}
              {y === 7 && <span className="chess-file" aria-hidden>{FILES[x]}</span>}
            </button>
          )
        })
      )}
    </div>
  )
}
