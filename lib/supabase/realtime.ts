import { createClient } from './client'
import type { RealtimeChannel } from '@supabase/supabase-js'

export function subscribeToChatroom(
  chatroomId: string,
  onMessage: (message: any) => void
): () => void {
  const supabase = createClient()
  
  const channel = supabase
    .channel(`chatroom:${chatroomId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `chatroom_id=eq.${chatroomId}`,
      },
      (payload) => {
        onMessage(payload.new)
      }
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}

export function subscribeToPrivateChat(
  privateChatId: string,
  onMessage: (message: any) => void
): () => void {
  const supabase = createClient()
  
  const channel = supabase
    .channel(`private:${privateChatId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `private_chat_id=eq.${privateChatId}`,
      },
      (payload) => {
        onMessage(payload.new)
      }
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}