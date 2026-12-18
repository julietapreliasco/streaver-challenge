import type { Ref } from "react";

export type Author = { id: number; name: string };

type AuthorFilterProps = {
  authors: Author[];
  // null means every author.
  selectedId: number | null;
  disabled?: boolean;
  onChange?: (userId: number | null) => void;
  ref?: Ref<HTMLSelectElement>;
};

// A native select: keyboard, screen reader and mobile pickers work without extra code.
export function AuthorFilter({ authors, selectedId, disabled = false, onChange, ref }: AuthorFilterProps) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-bold">
      Author
      <select
        ref={ref}
        value={selectedId ?? ""}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.value === "" ? null : Number(event.target.value))}
        className="min-w-[220px] rounded-lg border-[1.5px] border-ink bg-surface px-3 py-2.5 text-sm font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-50"
      >
        <option value="">All authors</option>
        {authors.map((author) => (
          <option key={author.id} value={author.id}>
            {author.name}
          </option>
        ))}
      </select>
    </label>
  );
}
