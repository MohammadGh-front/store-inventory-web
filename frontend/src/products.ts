import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api } from './api'
import { todayJalali } from './jalali'

export const PRICES = ['purchase', 'retail', 'wholesale'] as const
export type Price = (typeof PRICES)[number]

export const priceLabels: Record<Price, string> = {
  purchase: 'قیمت خرید',
  retail: 'قیمت خرده‌فروشی',
  wholesale: 'قیمت عمده‌فروشی',
}

/** Short forms for the list, where three prices share a phone's width. */
export const priceShortLabels: Record<Price, string> = {
  purchase: 'خرید',
  retail: 'خرده‌فروشی',
  wholesale: 'عمده‌فروشی',
}

export interface Product {
  id: number
  name: string
  /** Absent, not null, for accounts that may not see it. */
  code?: number | null
  supplier?: string | null
  purchase_price: number | null
  purchase_price_date: string | null
  retail_price: number
  retail_price_date: string
  wholesale_price: number | null
  wholesale_price_date: string | null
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
    | 'retail_price'
    | 'retail_price_date'
    | 'wholesale_price'
    | 'wholesale_price_date'
  >
> & { confirm_duplicate_name?: boolean }

/** Every product query starts with this key, so one invalidation refreshes them all. */
export const PRODUCTS_KEY = ['products'] as const

/** `search` is the text of the search box; empty lists every product. */
export function useProducts(search = '') {
  return useInfiniteQuery({
    queryKey: [...PRODUCTS_KEY, 'list', search],
    queryFn: async ({ pageParam }) =>
      (
        await api.get<ProductPage>('/products', {
          params: { q: search || undefined, cursor: pageParam ?? undefined },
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

/** Admin only: products that have no Code or no Supplier. */
export function useIncompleteProducts() {
  return useInfiniteQuery({
    queryKey: [...PRODUCTS_KEY, 'incomplete'],
    queryFn: async ({ pageParam }) =>
      (
        await api.get<IncompletePage>('/products/incomplete', {
          params: { cursor: pageParam ?? undefined },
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
export async function exportIncompleteProducts(): Promise<void> {
  const response = await api.get('/products/incomplete/export', { responseType: 'blob' })
  downloadBlob(
    new Blob([response.data], { type: XLSX_TYPE }),
    exportFilename('incomplete-products'),
  )
}
