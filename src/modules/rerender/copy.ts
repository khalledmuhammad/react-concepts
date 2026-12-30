import type { Note } from '../../ui/Notes'

export const RERENDER_NOTES: Note[] = [
  {
    heading: 'Rendering flows down by default',
    body: 'When a component renders, it creates new elements for its children, and each element has a new props object. React sees different props and renders the child, even if every value inside is the same. Rendering is only a function call, though. The DOM changes only where the output differs.',
  },
  {
    heading: 'memo compares one level deep',
    body: 'memo runs Object.is on each prop. An object, array or function created during render is new every time, so it fails that check. That is why memo needs useMemo and useCallback to be useful, and why those two hooks save no child renders without memo.',
  },
  {
    heading: 'Context does not pass through props',
    body: 'A consumer subscribes to its provider directly. When the value changes by Object.is, React marks every consumer below as having work, whatever shields are in between. An inline value={{ theme }} counts as a change on every render of the provider\'s parent.',
  },
  {
    heading: 'Bailing out is not the same as being skipped',
    body: 'React reaches a component that bails out, checks it and does not call its function. If something below has pending work, React continues down. If not, the whole subtree is skipped and never even visited.',
  },
  {
    heading: 'What React Compiler changes',
    body: 'React Compiler adds this kind of memoization at build time, for values and for JSX. With it on, you rarely write these hooks by hand. The rules you see here still apply, and it is switched off in this app so you can watch them.',
  },
]
