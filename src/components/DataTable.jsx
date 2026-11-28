import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatNumber } from '../utils/formatters';

/**
 * Simple, reusable table with optional row selection and pagination.
 * columns: [{ key, header, className?, render?(row) }]
 */
export default function DataTable({
  columns,
  rows,
  rowKey = 'id',
  selectable = false,
  selectedIds,
  onToggleRow,
  onTogglePage,
  page = 1,
  pageSize = 10,
  pageSizes,
  onPageChange,
  onPageSizeChange,
  empty = null,
  caption,
}) {
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(page, 1), pages);
  const start = (safePage - 1) * pageSize;
  const pageRows = rows.slice(start, start + pageSize);

  const selectedOnPage = selectable ? pageRows.filter((r) => selectedIds?.has(r[rowKey])).length : 0;
  const allOnPage = pageRows.length > 0 && selectedOnPage === pageRows.length;

  if (total === 0) return empty;

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wide text-slate-500">
              {selectable ? (
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-400"
                    aria-label="Select all customers on this page"
                    checked={allOnPage}
                    ref={(el) => {
                      if (el) el.indeterminate = selectedOnPage > 0 && !allOnPage;
                    }}
                    onChange={(e) => onTogglePage?.(pageRows, e.target.checked)}
                  />
                </th>
              ) : null}
              {columns.map((c) => (
                <th key={c.key} scope="col" className={`px-4 py-3 ${c.className || ''}`}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pageRows.map((row) => {
              const checked = selectable && selectedIds?.has(row[rowKey]);
              return (
                <tr key={row[rowKey]} className={checked ? 'bg-brand-50/50' : 'hover:bg-slate-50/60'}>
                  {selectable ? (
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-400"
                        aria-label={`Select ${row.name || 'row'}`}
                        checked={Boolean(checked)}
                        onChange={() => onToggleRow?.(row)}
                      />
                    </td>
                  ) : null}
                  {columns.map((c) => (
                    <td key={c.key} className={`px-4 py-3 align-middle text-slate-700 ${c.className || ''}`}>
                      {c.render ? c.render(row) : row[c.key]}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {onPageChange ? (
        <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Showing {formatNumber(start + 1)}–{formatNumber(Math.min(start + pageSize, total))} of {formatNumber(total)}
          </p>
          <div className="flex items-center gap-3">
            {onPageSizeChange && pageSizes ? (
              <label className="flex items-center gap-2">
                <span className="hidden sm:inline">Rows per page</span>
                <select
                  className="rounded-lg border border-slate-300 bg-white py-1 pl-2 pr-7 text-sm"
                  value={pageSize}
                  onChange={(e) => onPageSizeChange(Number(e.target.value))}
                >
                  {pageSizes.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <div className="flex items-center gap-1">
              <button type="button" className="btn-ghost !p-2" disabled={safePage <= 1} onClick={() => onPageChange(safePage - 1)} aria-label="Previous page">
                <ChevronLeft size={18} />
              </button>
              <span className="min-w-[88px] text-center">
                Page {formatNumber(safePage)} of {formatNumber(pages)}
              </span>
              <button type="button" className="btn-ghost !p-2" disabled={safePage >= pages} onClick={() => onPageChange(safePage + 1)} aria-label="Next page">
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
