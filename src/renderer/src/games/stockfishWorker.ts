// Phase 73: starts the bundled Stockfish build (lite, single-threaded; GPL-3.0) as a web worker.
import scriptUrl from 'stockfish/bin/stockfish-19-lite-single.js?url&no-inline'
import wasmUrl from 'stockfish/bin/stockfish-19-lite-single.wasm?url&no-inline'
import type { EngineWorker } from './chessEngine'

/** The engine script reads the address of its .wasm from the URL hash. */
export const createStockfish = (): EngineWorker => {
  const wasm = new URL(wasmUrl, window.location.href).href
  return new Worker(`${new URL(scriptUrl, window.location.href).href}#${encodeURIComponent(wasm)}`) as EngineWorker
}
