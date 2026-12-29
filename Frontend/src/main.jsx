import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { applyTheme, THEME_C } from './utils/theme.js'
import { PRERENDERED } from './utils/hydration.js'

// E-25: Theme C is on only where the build sets VITE_THEME_C (QA). No-op otherwise.
applyTheme()

// #476: Firebase is no longer started on every page. The modules that need it
// (sign-in, sign-up, cart, checkout, profile, payment result) call
// getFirebaseApp() themselves, so a visitor reading a blog post downloads none
// of it.
//
// #213: on a phone, Google sign-in leaves the site and comes back. Finish it
// here, on whatever page that was — the Buy Now popup can be opened anywhere.
// googleSignIn.js marks the session just before leaving, so only a page load
// that is the return from Google pays for loading Firebase here.
try {
  if (window.sessionStorage.getItem('lt.googleSignInReturning') === '1') {
    import('./utils/googleSignIn.js').then((m) => m.finishGoogleRedirect(), () => {})
  }
} catch { /* storage blocked (private mode): there is no return to finish */ }

const app = (
  <StrictMode>
    <App />
  </StrictMode>
)

// #474: a prerendered page already holds the page's HTML. Hydrate it — React
// adopts the markup that is on screen — instead of throwing it away and
// building it again from lazy chunks (the 3-10 s paint delay and the footer
// jump). Any other load (login, cart, the 404 page, the dev server) renders
// from scratch, as before.
const start = () => {
  const container = document.getElementById('root')
  if (PRERENDERED) hydrateRoot(container, app)
  else createRoot(container).render(app)
}

// E-25: the Theme C stylesheet is large (it restyles every page) and is loaded
// ONLY where the switch is on. The live build never requests it — the branch
// below is removed at build time when VITE_THEME_C is not "true". Where it is
// on, the app waits for it so the old design never flashes first.
if (THEME_C) {
  import('./theme/index.css').then(start, start)
  // #209 (13/22 Oct): headlines fitted to one line, paragraphs justified.
  import('./theme/typography.js').then((m) => m.startTypography(), () => {})
} else start()
