/** Phase 73: the Games page: pick a game, with the mascot as the opponent beside the board. */
import { Segmented, SubPage } from '../ui/controls'
import { Frame } from '../hud/common/Frame'
import { Mascot } from '../mascot/Mascot'
import { SpeechBubble } from '../mascot/SpeechBubble'
import { ChessView } from './ChessView'
import { TicTacToeView } from './TicTacToeView'
import { useSaved } from './saved'
import './games.css'

type GameId = 'tictactoe' | 'chess'

export function GamesPage(): React.JSX.Element {
  const [game, setGame] = useSaved<GameId>('games.selected', (raw) => (raw === 'chess' ? 'chess' : 'tictactoe'))
  return (
    <SubPage title="Games" testId="games-page">
      <div>
        <Segmented<GameId>
          label="Game"
          value={game}
          options={[
            { value: 'tictactoe', label: 'Tic-tac-toe', testId: 'game-tictactoe' },
            { value: 'chess', label: 'Chess', testId: 'game-chess' }
          ]}
          onChange={setGame}
        />
      </div>
      <div className="games-layout">
        {game === 'chess' ? <ChessView /> : <TicTacToeView />}
        <Frame className="games-mascot" flip>
          <div className="aside-stage">
            <Mascot />
          </div>
          <SpeechBubble />
        </Frame>
      </div>
    </SubPage>
  )
}
