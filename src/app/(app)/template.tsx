/** Re-mounts on every in-app navigation: a short, app-like fade between screens. */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="animate-page">{children}</div>
}
