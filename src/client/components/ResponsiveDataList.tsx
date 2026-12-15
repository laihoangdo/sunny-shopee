import React from 'react';

export interface ColumnDef<T> {
  key: string;
  header: string;
  className?: string;
  render: (item: T) => React.ReactNode;
}

export function ResponsiveDataList<T extends { id?: number | string }>({
  items,
  columns,
  renderMobileCard,
  emptyText = 'Chưa có dữ liệu.',
}: {
  items: T[];
  columns: ColumnDef<T>[];
  renderMobileCard: (item: T, index: number) => React.ReactNode;
  emptyText?: string;
}) {
  if (!items || items.length === 0) {
    return (
      <div className="bg-white rounded-lg p-8 text-center text-sm text-gray-500 shadow-xs">
        {emptyText}
      </div>
    );
  }

  return (
    <>
      {/* Mobile (< md): Stacked Thumb-Friendly Action Cards */}
      <div className="md:hidden space-y-3">
        {items.map((item, idx) => (
          <div key={item.id ?? idx}>{renderMobileCard(item, idx)}</div>
        ))}
      </div>

      {/* Tablet & Desktop (>= md): Full Clean Data Table */}
      <div className="hidden md:block bg-white rounded-lg shadow-xs overflow-x-auto border border-gray-100">
        <table className="w-full text-xs text-left">
          <thead className="bg-gray-50 border-b text-gray-600">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className={`p-3 font-semibold ${col.className || ''}`}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.map((item, idx) => (
              <tr key={item.id ?? idx} className="hover:bg-gray-50/70 transition">
                {columns.map((col) => (
                  <td key={col.key} className={`p-3 ${col.className || ''}`}>
                    {col.render(item)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
