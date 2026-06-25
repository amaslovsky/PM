import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Card } from "@/lib/kanban";

type KanbanCardProps = {
  card: Card;
  onDelete: (cardId: string) => void;
  onUpdate: (cardId: string, title: string, details: string) => Promise<void>;
};

export const KanbanCard = ({ card, onDelete, onUpdate }: KanbanCardProps) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: card.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={clsx(
        "rounded-2xl border border-transparent bg-white shadow-[0_12px_24px_rgba(3,33,71,0.08)]",
        "transition-all duration-150",
        isDragging && "opacity-60 shadow-[0_18px_32px_rgba(3,33,71,0.16)]"
      )}
      {...attributes}
      {...listeners}
      data-testid={`card-${card.id}`}
    >
      <div className="px-4 pt-4">
        <EditableField
          ariaLabel={`Edit title of ${card.title}`}
          value={card.title}
          singleLine
          onCommit={(value) => onUpdate(card.id, value, card.details)}
        />
        <EditableField
          ariaLabel={`Edit details of ${card.title}`}
          value={card.details}
          onCommit={(value) => onUpdate(card.id, card.title, value)}
        />
      </div>
      <button
        type="button"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onDelete(card.id);
        }}
        className="w-full rounded-b-2xl border-t border-[var(--stroke)] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--gray-text)] transition hover:bg-[var(--surface)] hover:text-[var(--navy-dark)]"
        aria-label={`Delete ${card.title}`}
      >
        Remove
      </button>
    </article>
  );
};

type EditableFieldProps = {
  ariaLabel: string;
  value: string;
  singleLine?: boolean;
  onCommit: (value: string) => Promise<void>;
};

const EditableField = ({ ariaLabel, value, singleLine, onCommit }: EditableFieldProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isEditing) setDraft(value);
  }, [value, isEditing]);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

  const commit = async () => {
    const trimmed = draft.trim();
    setIsEditing(false);
    if (!trimmed || trimmed === value) {
      setDraft(value);
      return;
    }
    try {
      await onCommit(trimmed);
    } catch {
      setDraft(value);
    }
  };

  const cancel = () => {
    setDraft(value);
    setIsEditing(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (singleLine && event.key === "Enter") {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (!singleLine && event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === "Escape") {
      event.preventDefault();
      cancel();
    }
  };

  const stopDrag = (event: React.SyntheticEvent) => event.stopPropagation();

  if (isEditing) {
    const sharedClass = clsx(
      "w-full rounded-xl border border-[var(--primary-blue)] bg-white px-2 py-1 outline-none",
      singleLine
        ? "font-display text-base font-semibold text-[var(--navy-dark)]"
        : "mt-2 text-sm leading-6 text-[var(--navy-dark)]"
    );
    if (singleLine) {
      return (
        <input
          ref={inputRef as React.RefObject<HTMLInputElement>}
          aria-label={ariaLabel}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={handleKeyDown}
          onPointerDown={stopDrag}
          onClick={stopDrag}
          className={sharedClass}
        />
      );
    }
    return (
      <textarea
        ref={inputRef as React.RefObject<HTMLTextAreaElement>}
        aria-label={ariaLabel}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={handleKeyDown}
        onPointerDown={stopDrag}
        onClick={stopDrag}
        rows={2}
        className={clsx(sharedClass, "resize-none")}
      />
    );
  }

  const displayClass = clsx(
    "block w-full cursor-text rounded-xl px-2 py-1 -mx-2 -my-1 transition hover:bg-[var(--surface)]",
    singleLine
      ? "font-display text-base font-semibold text-[var(--navy-dark)]"
      : "mt-2 text-sm leading-6 text-[var(--gray-text)]"
  );

  return (
    // The wrapper is the click target; we forward drag listeners from the parent
    // via the article element. Stopping pointer down prevents drag initiation.
    <div
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      onClick={(event) => {
        event.stopPropagation();
        setIsEditing(true);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          setIsEditing(true);
        }
      }}
      onPointerDown={stopDrag}
      className={displayClass}
    >
      {value || (singleLine ? "Untitled" : "No details yet.")}
    </div>
  );
};