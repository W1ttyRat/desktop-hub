/** Phase 67: the Mascot page design choice, shown on the page itself and in Appearance. */
import { Segmented } from '../../ui/controls'
import { PAGE_LAYOUTS, PAGE_LAYOUT_LABELS, type PageLayout } from './pageLayout'

export function LayoutPicker({ value, onChange }: { value: PageLayout; onChange(v: PageLayout): void }): React.JSX.Element {
  return (
    <Segmented
      label="Mascot page design"
      options={PAGE_LAYOUTS.map((l) => ({ value: l, label: PAGE_LAYOUT_LABELS[l], testId: `mascot-layout-${l}` }))}
      value={value}
      onChange={onChange}
    />
  )
}
