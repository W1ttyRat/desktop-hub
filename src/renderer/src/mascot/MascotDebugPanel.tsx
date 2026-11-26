import { useState } from 'react'
import { useAnimationTest } from './useAnimationTest'
import { LayoutBento } from './page/LayoutBento'
import { LayoutDeck } from './page/LayoutDeck'
import { LayoutPicker } from './page/LayoutPicker'
import { LayoutScan } from './page/LayoutScan'
import { loadPageLayout, savePageLayout, type PageLayout } from './page/pageLayout'
import './page/mascotPage.css'

const LAYOUTS: Record<PageLayout, typeof LayoutDeck> = { deck: LayoutDeck, bento: LayoutBento, scan: LayoutScan }

/** The Mascot page: preview, settings in cards and test controls, in one of three designs. */
export function MascotDebugPanel(): React.JSX.Element {
  const test = useAnimationTest()
  const [layout, setLayout] = useState(loadPageLayout)
  const Layout = LAYOUTS[layout]
  return (
    <div className="mascot-page">
      <div className="mp-head">
        <h1 className="panel-title">Mascot</h1>
        <LayoutPicker
          value={layout}
          onChange={(next) => {
            savePageLayout(next)
            setLayout(next)
          }}
        />
      </div>
      <Layout test={test} />
    </div>
  )
}
