"use client"

import { useState } from "react"
import useSWR from "swr"
import { NotebookPen, AlertCircle, Loader2 } from "lucide-react"
import {
  type Note,
  type PaginatedNotes,
  fetchNotes,
  createNote,
  updateNote,
  deleteNote,
} from "@/lib/notes-api"
import { NoteForm } from "@/components/note-form"
import { NoteCard } from "@/components/note-card"
import { NotesPagination } from "@/components/notes-pagination"

export function NotesView() {
  const [currentPage, setCurrentPage] = useState(1)

  const {
    data,
    error,
    isLoading,
    isValidating,
    mutate,
  } = useSWR<PaginatedNotes>(
    ["notes", currentPage],
    ([, page]) => fetchNotes(page as number),
    { keepPreviousData: true },
  )

  const notes = data?.notes ?? []
  const totalPages = data?.totalPages ?? 1
  // Show a loading indicator on the initial load or while fetching a new page.
  const isFetching = isLoading || isValidating

  function goToPage(page: number) {
    if (page < 1 || (totalPages && page > totalPages) || page === currentPage) return
    setCurrentPage(page)
  }

  // Create: optimistically prepend the new note, then revalidate so
  // pagination counts stay accurate.
  async function handleCreate(text: string) {
    const optimistic: Note = { id: `temp-${Date.now()}`, note: text }
    await mutate(
      async (current) => {
        const saved = await createNote(text)
        const base = current ?? { notes: [], totalPages: 1, currentPage, totalNotes: 0 }
        return {
          ...base,
          notes: [saved, ...base.notes],
          totalNotes: base.totalNotes + 1,
        }
      },
      {
        optimisticData: (current) => {
          const base = current ?? { notes: [], totalPages: 1, currentPage, totalNotes: 0 }
          return {
            ...base,
            notes: [optimistic, ...base.notes],
            totalNotes: base.totalNotes + 1,
          }
        },
        rollbackOnError: true,
        revalidate: true,
      },
    )
  }

  // Update: optimistically swap the edited note's text.
  async function handleUpdate(id: Note["id"], text: string) {
    await mutate(
      async (current) => {
        const saved = await updateNote(id, text)
        if (!current) return current
        return {
          ...current,
          notes: current.notes.map((n) =>
            n.id === id ? { ...n, ...saved, note: text } : n,
          ),
        }
      },
      {
        optimisticData: (current) => {
          if (!current) {
            return { notes: [], totalPages: 1, currentPage, totalNotes: 0 }
          }
          return {
            ...current,
            notes: current.notes.map((n) =>
              n.id === id ? { ...n, note: text } : n,
            ),
          }
        },
        rollbackOnError: true,
        revalidate: false,
      },
    )
  }

  // Delete: optimistically remove the note, then revalidate so counts and
  // pagination reflect the removal.
  async function handleDelete(id: Note["id"]) {
    await mutate(
      async (current) => {
        await deleteNote(id)
        if (!current) return current
        return {
          ...current,
          notes: current.notes.filter((n) => n.id !== id),
          totalNotes: Math.max(0, current.totalNotes - 1),
        }
      },
      {
        optimisticData: (current) => {
          if (!current) {
            return { notes: [], totalPages: 1, currentPage, totalNotes: 0 }
          }
          return {
            ...current,
            notes: current.notes.filter((n) => n.id !== id),
            totalNotes: Math.max(0, current.totalNotes - 1),
          }
        },
        rollbackOnError: true,
        revalidate: true,
      },
    )
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
      <header className="mb-8 flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <NotebookPen className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-balance">
            My Notes
          </h1>
          <p className="text-sm text-muted-foreground">
            Capture quick thoughts and keep them organized.
          </p>
        </div>
      </header>

      <section className="mb-10 rounded-xl border bg-card p-4 shadow-sm">
        <NoteForm onSave={handleCreate} />
      </section>

      {error ? (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>Could not load your notes. Please try again.</span>
        </div>
      ) : isLoading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          <span className="text-sm">Loading notes...</span>
        </div>
      ) : notes.length === 0 ? (
        <div className="rounded-xl border border-dashed p-12 text-center">
          <p className="text-sm text-muted-foreground text-pretty">
            No notes yet. Add your first one above to get started.
          </p>
        </div>
      ) : (
        <>
          <div className="relative">
            {/* Overlay spinner shown while fetching a different page */}
            {isValidating && !isLoading ? (
              <div className="absolute inset-0 z-10 flex items-start justify-center rounded-xl bg-background/60 pt-16 backdrop-blur-[1px]">
                <span className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Loading page {currentPage}...
                </span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {notes.map((note) => (
                <NoteCard
                  key={note.id}
                  note={note}
                  onUpdate={handleUpdate}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          </div>

          <NotesPagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={goToPage}
            disabled={isFetching}
          />
        </>
      )}
    </div>
  )
}
