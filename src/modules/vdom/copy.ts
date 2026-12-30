import type { Note } from '../../ui/Notes'

export const VDOM_NOTES: Note[] = [
  {
    heading: 'Elements and fibers',
    body: 'JSX produces elements: small, immutable objects that say what you want. React keeps fibers: mutable, long-lived records that hold state, hooks and a link to the DOM node. Every render makes new elements. Whether a fiber survives is what reconciliation decides.',
  },
  {
    heading: 'Compared with the previous tree, not the DOM',
    body: "React never reads the DOM to find out what changed. It compares the new elements with the fibers from the last commit. If something else edits the DOM behind React's back, React doesn't notice.",
  },
  {
    heading: 'Two shortcuts keep it linear',
    body: 'A full tree diff is far too slow, so React assumes that a different type means a different subtree, and that keys identify siblings. It never looks for a match under another parent, so moving an element to a new parent always remounts it.',
  },
  {
    heading: 'Why one move can cost three',
    body: 'React walks the new list once and remembers lastPlacedIndex, the highest old index it has kept in place. Anything with a lower old index moves. That is simple and fast, but it is not the smallest possible number of moves.',
  },
  {
    heading: 'Render, then commit',
    body: 'The render phase only makes decisions, so it can be paused or thrown away. The commit phase applies them in one go and cannot be interrupted, so nobody sees a half-updated page.',
  },
]
