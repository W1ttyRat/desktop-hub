import { describe, expect, it } from 'vitest'
import { BOT, USER, botMove, emptyBoard, freeCells, isGoodMove, outcome, place, winningLine, type Board } from './tictactoe'

/** 'XO.' etc., row by row. */
const board = (s: string): Board => [...s.replace(/\s/g, '')].map((c) => (c === 'X' || c === 'O' ? c : null))

/** Every result the hard mascot allows, trying all of the user's moves. */
function userResults(b: Board, out = new Set<string>(), rand = (): number => 0): Set<string> {
  for (const i of freeCells(b)) {
    let next = place(b, i, USER)
    if (outcome(next) === null) next = place(next, botMove(next, 'hard', rand), BOT)
    const o = outcome(next)
    if (o === null) userResults(next, out, rand)
    else out.add(o)
  }
  return out
}

describe('tic-tac-toe', () => {
  it('finds wins, draws and games in progress', () => {
    expect(outcome(emptyBoard())).toBeNull()
    expect(outcome(board('XXX OO. ...'))).toBe('X')
    expect(winningLine(board('O.X .OX ..O'))).toEqual([0, 4, 8])
    expect(outcome(board('XOX XOO OXX'))).toBe('draw')
  })

  it('cannot be beaten on hard', () => {
    expect(userResults(emptyBoard())).toEqual(new Set(['O', 'draw']))
    expect(userResults(emptyBoard(), new Set(), () => 0.999)).toEqual(new Set(['O', 'draw']))
  })

  it('hard takes its win before blocking', () => {
    expect(botMove(board('XX. OO. X..'), 'hard')).toBe(5)
  })

  it('easy can miss a block, and only sometimes takes its win', () => {
    expect(botMove(board('XX. ... O..'), 'easy', () => 0.999)).toBe(8)
    expect(botMove(board('XX. OO. X..'), 'easy', () => 0)).toBe(5)
    expect(botMove(board('XX. OO. X..'), 'easy', () => 0.999)).toBe(8)
  })

  it('calls a block or a double threat a good move', () => {
    expect(isGoodMove(board('OO. .X. ...'), 2)).toBe(true) // block
    expect(isGoodMove(board('X.O .O. ..X'), 6)).toBe(true) // block of the diagonal
    expect(isGoodMove(board('XO. .O. ...'), 6)).toBe(false) // misses the column
    expect(isGoodMove(board('X.. .O. ..X'), 2)).toBe(true) // two threats
    expect(isGoodMove(emptyBoard(), 4)).toBe(false)
    expect(isGoodMove(board('XX. OO. ...'), 2)).toBe(false) // the win itself
  })
})
