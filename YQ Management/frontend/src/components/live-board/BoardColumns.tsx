import { useEffect, useRef } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui';
import type { VisitActionsController } from '@/components/visit-sheet/useVisitActions';
import { BoardCard } from './BoardCard';
import { openingColumnId } from './board-model';

export interface BoardColumn {
  id: string;
  label: string;
  items: AnyFixMe[];
  /** Shows a `+` quick-add in the header. */
  onAdd?: () => void;
}

const MAX_CARDS = 60;

/** Kanban columns, used by both the Flow view and the Stage view. Swipe sideways on phones. */
export function BoardColumns({
  columns,
  controller,
  onOpen,
  selectedId,
  onHeaderClick,
}: {
  columns: BoardColumn[];
  controller: VisitActionsController;
  onOpen: (visit: AnyFixMe) => void;
  selectedId?: string | null;
  /** Clicking a header opens that column as a list. */
  onHeaderClick?: (columnId: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  const openOn = openingColumnId(columns);

  // Phones show one column at a time: start where the people are, once.
  useEffect(() => {
    const box = scroller.current;
    if (opened.current || !openOn || !box) return;
    opened.current = true;
    if (!window.matchMedia('(max-width: 767px)').matches) return;
    const target = box.querySelector<HTMLElement>(`[data-column="${openOn}"]`);
    if (target) box.scrollLeft += target.getBoundingClientRect().left - box.getBoundingClientRect().left - 12;
  }, [openOn]);

  return (
    <div ref={scroller} className="flex min-h-0 flex-1 snap-x snap-mandatory gap-3 overflow-x-auto p-3 md:snap-none">
      {columns.map((col) => (
        <section
          key={col.id}
          data-column={col.id}
          aria-label={`${col.label}: ${col.items.length}`}
          className="flex w-[82vw] max-w-xs shrink-0 snap-start flex-col rounded-xl border border-border/80 bg-surface-container/65 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-border/60 dark:bg-surface-container-low dark:shadow-none md:w-auto md:min-w-60 md:max-w-none md:flex-1"
        >
          <header className="flex min-h-11 items-center justify-between gap-2 border-b border-border/60 px-3">
            <button
              type="button"
              onClick={() => onHeaderClick?.(col.id)}
              className="flex min-w-0 cursor-pointer items-center gap-2 text-sm font-semibold text-on-surface hover:text-primary"
              title="Show as a list"
            >
              <span className="truncate">{col.label}</span>
              <span className="rounded-full border border-border/70 bg-card px-2 py-0.5 font-mono text-[11px] tabular-nums text-on-surface-variant dark:border-transparent dark:bg-surface-container">
                {col.items.length}
              </span>
            </button>
            {col.onAdd && (
              <Button size="icon-xs" variant="ghost" aria-label={`Add to ${col.label}`} title={`Add to ${col.label}`} onClick={col.onAdd}>
                <Plus className="size-4" />
              </Button>
            )}
          </header>
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
            {col.items.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-on-surface-variant">Nobody here</p>
            ) : (
              col.items
                .slice(0, MAX_CARDS)
                .map((v) => (
                  <BoardCard
                    key={v.id}
                    visit={v}
                    controller={controller}
                    onOpen={onOpen}
                    selected={selectedId === v.id}
                  />
                ))
            )}
            {col.items.length > MAX_CARDS && (
              <button
                type="button"
                onClick={() => onHeaderClick?.(col.id)}
                className="min-h-11 cursor-pointer text-xs font-semibold text-primary hover:underline"
              >
                Show all {col.items.length} as a list
              </button>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
