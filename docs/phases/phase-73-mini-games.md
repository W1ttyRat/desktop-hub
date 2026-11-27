# Phase 73: Mini-games with the mascot

Goal: play tic-tac-toe and chess against the mascot, for example during a break.

## Tasks
- [ ] Games page (and "Play" in the break countdown) in the shared card design, all 3 themes
- [ ] Tic-tac-toe: easy / hard (minimax)
- [ ] Chess: rules with `chess.js`, opponent with a small engine (Stockfish WASM in a worker), 3 levels; board with
      drag and click moves, undo, resign
- [ ] Mascot reacts: comments on good moves, mood on win / loss; wins add to the bond (phase 72)

## Files
new `src/renderer/src/games/`, `src/renderer/src/mascot/director.ts`, break UI from phase 62, `HomeNav.tsx`

## Done check
- [ ] Full game of each won, lost and drawn; engine does not block the UI
- [ ] typecheck and tests green; docs updated
