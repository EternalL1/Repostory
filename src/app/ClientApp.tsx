'use client'

import dynamic from 'next/dynamic'

// The app reads localStorage, window size and the clipboard from its first render, so it runs in the browser only.
// Until it loads, the server-rendered HTML carries a hidden heading so crawlers that don't run JavaScript see what the page is.
const App = dynamic(() => import('../components/App'), {
  ssr: false,
  loading: () => (
    <div className="sr-only">
      <h1>Repostory: the story behind your Git history</h1>
      <p>Paste your git log and see its history as a graph, team insights and a tap-through Story you can share.</p>
    </div>
  ),
})

export default function ClientApp() {
  return <App />
}
