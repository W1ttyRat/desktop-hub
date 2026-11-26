/** Phase 60: one headed group of controls on the Mascot page (the visual design comes in phases 67-68). */
export function ControlGroup({ title, children }: { title: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="mascot-group">
      <h2>{title}</h2>
      {children}
    </div>
  )
}
