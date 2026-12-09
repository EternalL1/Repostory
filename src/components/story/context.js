import { createContext } from 'react'

/** True while the player is paused or held; slides freeze their JS-driven motion with it. */
export const StoryPaused = createContext(false)

/** Call with true while the viewer explores something on a slide (scrolling the calendar), false when they stop. */
export const StoryHold = createContext(() => {})

/** The tag a slide's title renders as: a heading in the player, plain text where a slide is only a preview (the
 *  landing's card fan) so it doesn't join the page's outline. */
export const SlideHeading = createContext('h2')
