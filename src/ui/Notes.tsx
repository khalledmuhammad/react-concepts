export interface Note {
  heading: string
  body: string
}

export function Notes({ notes }: { notes: Note[] }) {
  return notes.map((note) => (
    <section key={note.heading}>
      <h3 className="font-medium text-fg">{note.heading}</h3>
      <p>{note.body}</p>
    </section>
  ))
}
