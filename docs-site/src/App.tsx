import { GestureSheetDemo } from './components/GestureSheetDemo'
import { HeroSection } from './components/HeroSection'
import { RecipesSection } from './components/RecipesSection'
import { SpringVsCssDemo } from './components/SpringVsCssDemo'
import { ThemeToggle } from './components/ThemeToggle'

const CORE_GZIP_LABEL = '879 B'

export function App() {
  return (
    <div className="page">
      <header className="topbar">
        <a href="#top" id="top" className="brand">
          <span className="brand-mark" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M3 17c3.5-10 6.5-10 9.5 0s6-10 8.5-4" strokeLinecap="round" />
            </svg>
          </span>
          <span>tactile-spring</span>
        </a>

        <div className="topbar-actions">
          <ThemeToggle />
        </div>
      </header>

      <main>
        <HeroSection coreGzipLabel={CORE_GZIP_LABEL} />
        <GestureSheetDemo />
        <SpringVsCssDemo />
        <RecipesSection />
      </main>

      <footer className="footer">
        <span>MIT License · Zero runtime dependencies</span>
        <span className="mono-num">tactile-spring v0.1.0</span>
      </footer>
    </div>
  )
}
