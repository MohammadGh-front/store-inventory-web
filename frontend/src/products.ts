import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api } from './api'
import { todayJalali } from './jalali'

export { PRICES, priceLabels, priceShortLabels, type Price } from './prices'

export interface Product {
  id: number
  name: string
  /** Absent, not null, for accounts that may not see it. */
  code?: string | null
  supplier?: string | null
  purchase_price?: string | number | null
  purchase_price_date?: string | null
  dollar_price?: string | null
  retail_price: string | number | null
  wholesale_price: string | number | null
  image: string | null
  version: number
  created_at: string
  updated_at: string
}

export interface HistoryEntry {
  id: number
  action: 'created' | 'updated' | 'deleted' | 'restored'
  field: string | null
  old_value: string | null
  new_value: string | null
  /** Display name; null for the Developer CLI. */
  actor: string | null
  created_at: string
}

interface ProductPage {
  items: Product[]
  next_cursor: string | null
}

/** Fields of a create or edit request. Only what is present is applied by the API. */
export type ProductChanges = Partial<
  Pick<
    Product,
    | 'name'
    | 'code'
    | 'supplier'
    | 'purchase_price'
    | 'purchase_price_date'
    | 'dollar_price'
    | 'retail_price'
    | 'wholesale_price'
  >
> & { confirm_duplicate_name?: boolean }

/** Every product query starts with this key, so one invalidation refreshes them all. */
export const PRODUCTS_KEY = ['products'] as const

/** `search` is the text of the search box; empty lists every product. */
export function useProducts(search = '', sort: 'recent' | 'name' = 'recent') {
  return useInfiniteQuery({
    queryKey: [...PRODUCTS_KEY, 'list', search, sort],
    queryFn: async ({ pageParam }) =>
      (
        await api.get<ProductPage>('/products', {
          params: { q: search || undefined, sort, cursor: pageParam ?? undefined },
        })
      ).data,
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.next_cursor,
    // Keep the previous results on screen while the next search loads.
    placeholderData: keepPreviousData,
  })
}

interface IncompletePage extends ProductPage {
  /** How many products are incomplete in all, not only on this page. */
  total: number
}

export const INCOMPLETE_REASONS = ['price', 'code', 'supplier', 'image'] as const
export type IncompleteReason = (typeof INCOMPLETE_REASONS)[number]

export function incompleteReason(value: unknown): IncompleteReason {
  return value === 'code' || value === 'supplier' || value === 'image' ? value : 'price'
}

/** Privileged only: the selected reason owns its own count and pagination. */
export function useIncompleteProducts(reason: IncompleteReason = 'price') {
  return useInfiniteQuery({
    queryKey: [...PRODUCTS_KEY, 'incomplete', reason],
    queryFn: async ({ pageParam }) =>
      (
        await api.get<IncompletePage>('/products/incomplete', {
          params: { reason, cursor: pageParam ?? undefined },
        })
      ).data,
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.next_cursor,
  })
}

export function useProduct(id: number) {
  return useQuery({
    queryKey: [...PRODUCTS_KEY, 'detail', id],
    queryFn: async () => (await api.get<Product>(`/products/${id}`)).data,
  })
}

export function useProductHistory(id: number, enabled: boolean) {
  return useQuery({
    queryKey: [...PRODUCTS_KEY, 'history', id],
    queryFn: async () => (await api.get<HistoryEntry[]>(`/products/${id}/history`)).data,
    enabled,
  })
}

/** Create (`product` is null) or edit. An edit carries the version the form was opened with. */
export async function saveProduct(
  product: Product | null,
  changes: ProductChanges,
): Promise<Product> {
  const response = product
    ? await api.patch<Product>(`/products/${product.id}`, { ...changes, version: product.version })
    : await api.post<Product>('/products', changes)
  return response.data
}

export async function deleteProduct(id: number): Promise<void> {
  await api.delete(`/products/${id}`)
}

/** One server transaction/event for a form that changes fields and its image together. */
export async function saveProductWithImage(
  product: Product | null,
  changes: ProductChanges,
  file: File | null,
  remove: boolean,
): Promise<Product> {
  const form = new FormData()
  form.append(
    'payload',
    JSON.stringify({
      product_id: product?.id ?? null,
      fields: product ? { ...changes, version: product.version } : changes,
      remove_image: !file && remove,
    }),
  )
  if (file) form.append('image', file)
  return (await api.post<Product>('/products/save', form)).data
}

/** The image file is the request body itself. */
export async function uploadImage(id: number, file: File): Promise<void> {
  await api.put(`/products/${id}/image`, file, { headers: { 'Content-Type': file.type } })
}

export async function removeImage(id: number): Promise<void> {
  await api.delete(`/products/${id}/image`)
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Today's Jalali date with dashes, for a filename: `/` is not valid in one. */
function exportFilename(prefix: string): string {
  return `${prefix}-${todayJalali().replaceAll('/', '-')}.xlsx`
}

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** Every product matching `search`, not only the page loaded in the browser (D175). */
export async function exportProducts(search = ''): Promise<void> {
  const response = await api.get('/products/export', {
    params: { q: search || undefined },
    responseType: 'blob',
  })
  downloadBlob(new Blob([response.data], { type: XLSX_TYPE }), exportFilename('products'))
}

/** Admin only: every incomplete product (D175). */
export async function exportIncompleteProducts(reason: IncompleteReason = 'price'): Promise<void> {
  const response = await api.get('/products/incomplete/export', {
    params: { reason },
    responseType: 'blob',
  })
  downloadBlob(
    new Blob([response.data], { type: XLSX_TYPE }),
    exportFilename('incomplete-products'),
  )
}
