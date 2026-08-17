"use client"

import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type NotesPaginationProps = {
  currentPage: number
  totalPages: number
  onPageChange: (page: number) => void
  disabled?: boolean
}

// Build a compact page list with ellipses, e.g. [1, "…", 4, 5, 6, "…", 20].
function getPageItems(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }

  const items: (number | "ellipsis")[] = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)

  if (start > 2) items.push("ellipsis")
  for (let p = start; p <= end; p++) items.push(p)
  if (end < total - 1) items.push("ellipsis")

  items.push(total)
  return items
}

export function NotesPagination({
  currentPage,
  totalPages,
  onPageChange,
  disabled = false,
}: NotesPaginationProps) {
  if (totalPages <= 1) return null

  const items = getPageItems(currentPage, totalPages)
  const canPrev = currentPage > 1 && !disabled
  const canNext = currentPage < totalPages && !disabled

  return (
    <nav
      className="mt-10 flex items-center justify-center gap-1.5"
      aria-label="Notes pagination"
    >
      <Button
        variant="outline"
        size="sm"
        className="gap-1 pl-2"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={!canPrev}
        aria-label="Previous page"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Previous</span>
      </Button>

      <ul className="flex items-center gap-1.5">
        {items.map((item, index) =>
          item === "ellipsis" ? (
            <li key={`ellipsis-${index}`} className="px-1">
              <MoreHorizontal
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
              <span className="sr-only">More pages</span>
            </li>
          ) : (
            <li key={item}>
              <Button
                variant={item === currentPage ? "default" : "outline"}
                size="icon"
                className={cn(
                  "size-9",
                  item === currentPage && "pointer-events-none",
                )}
                onClick={() => onPageChange(item)}
                disabled={disabled}
                aria-label={`Go to page ${item}`}
                aria-current={item === currentPage ? "page" : undefined}
              >
                {item}
              </Button>
            </li>
          ),
        )}
      </ul>

      <Button
        variant="outline"
        size="sm"
        className="gap-1 pr-2"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={!canNext}
        aria-label="Next page"
      >
        <span className="hidden sm:inline">Next</span>
        <ChevronRight className="size-4" aria-hidden="true" />
      </Button>
    </nav>
  )
}
