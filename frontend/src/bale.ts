import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'

export interface OutboxRow {
  id: string
  event_type: string
  text: string
  status: 'pending' | 'processing' | 'sent' | 'failed' | 'ignored'
  retry_count: number
  created_at: string
  updated_at: string
}

export const OUTBOX_KEY = ['bale-outbox'] as const

/** Admin only: the Bale notification queue (README §9), newest first. */
export function useOutbox() {
  return useQuery({
    queryKey: OUTBOX_KEY,
    queryFn: async () => (await api.get<OutboxRow[]>('/bale-outbox')).data,
  })
}

export function useRetryOutbox() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => (await api.post<OutboxRow>(`/bale-outbox/${id}/retry`)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: OUTBOX_KEY }),
  })
}

export function useDeleteOutbox() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/bale-outbox/${id}`)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: OUTBOX_KEY }),
  })
}
