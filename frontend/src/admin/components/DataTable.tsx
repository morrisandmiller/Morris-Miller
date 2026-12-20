import { useEffect, useMemo, useState, type ReactNode } from "react";

export interface DataColumn<T> {
  key: string;
  header: string;
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
  className?: string;
}

interface DataTableProps<T> {
  rows: T[];
  columns: DataColumn<T>[];
  getRowId: (row: T) => string;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  selectable?: boolean;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  toolbarExtra?: ReactNode;
  defaultSortKey?: string;
  defaultSortDir?: "asc" | "desc";
}

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  searchQuery,
  onSearchChange,
  searchPlaceholder = "Search...",
  selectable = false,
  selectedIds = [],
  onSelectionChange,
  emptyTitle = "No records found",
  emptyDescription = "Try adjusting your search or filters.",
  toolbarExtra,
  defaultSortKey,
  defaultSortDir = "desc"
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(defaultSortKey || null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">(defaultSortDir);
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState<number>(1);

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    const getter = col.sortValue;
    return [...rows].sort((a, b) => {
      const av = getter(a);
      const bv = getter(b);
      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "asc" ? av - bv : bv - av;
      }
      return sortDir === "asc"
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [rows, columns, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [rows.length, pageSize]);

  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, safePage, pageSize]);

  const selectedSet = new Set(selectedIds);
  const pageIds = pagedRows.map(getRowId);
  const allPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedSet.has(id));

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const toggleSelectAll = () => {
    if (!onSelectionChange) return;
    if (allPageSelected) {
      onSelectionChange(selectedIds.filter((id) => !pageIds.includes(id)));
    } else {
      const merged = new Set([...selectedIds, ...pageIds]);
      onSelectionChange(Array.from(merged));
    }
  };

  const toggleSelectRow = (id: string) => {
    if (!onSelectionChange) return;
    if (selectedSet.has(id)) {
      onSelectionChange(selectedIds.filter((i) => i !== id));
    } else {
      onSelectionChange([...selectedIds, id]);
    }
  };

  return (
    <div className="bg-newsprint border border-ruleLine rounded overflow-hidden">
      {(onSearchChange || toolbarExtra) && (
        <div className="p-4 border-b border-ruleLine flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {onSearchChange && (
            <input
              type="text"
              aria-label={searchPlaceholder}
              value={searchQuery || ""}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full sm:w-72 px-3.5 py-2 rounded bg-newsprintWarm/60 border border-ruleLine text-xs text-ink placeholder:text-inkMuted focus:outline-none focus:border-ink"
            />
          )}
          {toolbarExtra && <div className="flex flex-wrap items-center gap-2">{toolbarExtra}</div>}
        </div>
      )}

      {pagedRows.length === 0 ? (
        <div className="py-12 px-6 text-center space-y-1.5">
          <p className="font-serif text-xl text-ink">{emptyTitle}</p>
          <p className="text-xs text-inkMuted">{emptyDescription}</p>
        </div>
      ) : (
        <div className="overflow-x-auto max-w-full">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-ruleLine bg-newsprintWarm/70 text-[11px] uppercase tracking-wider text-inkMuted">
                {selectable && (
                  <th className="py-3 px-3.5 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all on page"
                      checked={allPageSelected}
                      onChange={toggleSelectAll}
                      className="w-4 h-4 accent-[#B54A1C] rounded cursor-pointer"
                    />
                  </th>
                )}
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`py-3 px-3.5 font-semibold whitespace-nowrap ${col.className || ""}`}
                  >
                    {col.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                      >
                        <span>{col.header}</span>
                        {sortKey === col.key && (
                          <span>{sortDir === "asc" ? "↑" : "↓"}</span>
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ruleLine">
              {pagedRows.map((row) => {
                const rowId = getRowId(row);
                return (
                  <tr
                    key={rowId}
                    className="hover:bg-newsprintWarm/40 transition-colors"
                  >
                    {selectable && (
                      <td className="py-3 px-3.5">
                        <input
                          type="checkbox"
                          aria-label={`Select row ${rowId}`}
                          checked={selectedSet.has(rowId)}
                          onChange={() => toggleSelectRow(rowId)}
                          className="w-4 h-4 accent-[#B54A1C] rounded cursor-pointer"
                        />
                      </td>
                    )}
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`py-3 px-3.5 align-middle ${col.className || ""}`}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Footer */}
      <div className="px-4 py-3 border-t border-ruleLine bg-newsprintWarm/50 flex flex-wrap items-center justify-between gap-3 text-xs text-inkMuted">
        <div className="flex items-center gap-2">
          <span>Rows per page:</span>
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className="px-2 py-1 rounded bg-newsprint border border-ruleLine text-xs text-ink cursor-pointer"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
          <span>
            &bull; {sortedRows.length} total
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="min-h-[34px] px-2.5 py-1 rounded border border-ruleLine bg-newsprint text-ink disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            Prev
          </button>
          <span>
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="min-h-[34px] px-2.5 py-1 rounded border border-ruleLine bg-newsprint text-ink disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
