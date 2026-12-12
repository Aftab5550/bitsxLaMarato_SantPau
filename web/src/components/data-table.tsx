import { tableFeatures, useTable, type CellContext, type ColumnDef } from '@tanstack/react-table'
import type { ComponentProps, ReactNode } from 'react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

// Sense ordenació ni filtres al client: l'ordre i els filtres els decideixen l'API i cada pantalla.
const baseFeatures = tableFeatures({})
export type Column<T extends object> = ColumnDef<typeof baseFeatures, T>

/**
 * La funció `cell` es crida, no es munta com a component (que és el que fa FlexRender).
 * Així les columnes es poden crear a cada render sense que les cel·les perdin el focus ni l'estat.
 */
function renderCell<T extends object>(context: CellContext<typeof baseFeatures, T, unknown>): ReactNode {
  const { cell } = context.column.columnDef
  return typeof cell === 'function' ? (cell(context) as ReactNode) : cell
}

interface DataTableProps<T extends object> {
  label: string
  columns: Column<T>[]
  data: T[]
  getRowId: (row: T) => string
  /** Classes de cada columna, segons el seu `id`. Serveixen sobretot per a l'amplada. */
  columnClass?: Record<string, string>
  rowProps?: (row: T) => ComponentProps<'tr'>
}

export function DataTable<T extends object>({
  label, columns, data, getRowId, columnClass = {}, rowProps,
}: DataTableProps<T>) {
  const table = useTable({ features: baseFeatures, columns, data, getRowId })
  return (
    <Table aria-label={label} className="table-fixed">
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id}>
            {group.headers.map((header) => (
              <TableHead key={header.id} className={columnClass[header.column.id]}>
                <table.FlexRender header={header} />
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id} {...rowProps?.(row.original)}>
            {row.getAllCells().map((cell) => (
              <TableCell key={cell.id}>{renderCell(cell.getContext())}</TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
