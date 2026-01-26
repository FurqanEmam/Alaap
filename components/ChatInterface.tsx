'use client'

import { useEffect, useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { subscribeToChatroom } from '@/lib/supabase/realtime'
import { useQuery } from '@tanstack/react-query'

interface Message {
  id: string
  content: string
  sender_id: string
  created_at: string
}

interface ChatInterfaceProps {
  chatroomId: string
  userId: string
}

export function ChatInterface({ chatroomId, userId }: ChatInterfaceProps) {
  const [messages, setMessages] = useState<Message[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [sending, setSending] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const supabase = createClient()

  // Load initial messages
  const { data: initialMessages } = useQuery({
    queryKey: ['messages', chatroomId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('*, users:sender_id(random_username)')
        .eq('chatroom_id', chatroomId)
        .order('created_at', { ascending: true })
        .limit(50)

      if (error) throw error
      return data || []
    },
  })

  useEffect(() => {
    if (initialMessages) {
      setMessages(initialMessages as any)
    }
  }, [initialMessages])

  // Subscribe to real-time updates
  useEffect(() => {
    const unsubscribe = subscribeToChatroom(chatroomId, async (newMessage) => {
      // Fetch full message with user data
      const { data } = await supabase
        .from('messages')
        .select('*, users:sender_id(random_username)')
        .eq('id', newMessage.id)
        .single()

      if (data) {
        setMessages((prev) => [...prev, data as any])
      }
    })

    return unsubscribe
  }, [chatroomId])

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newMessage.trim() || sending) return

    setSending(true)
    try {
      const { error } = await supabase.from('messages').insert({
        chatroom_id: chatroomId,
        sender_id: userId,
        content: newMessage.trim(),
        message_type: 'chatroom',
      })

      if (error) throw error
      setNewMessage('')
    } catch (error) {
      console.error('Error sending message:', error)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex flex-col h-[600px] bg-white rounded-lg shadow">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((message: any) => (
          <div
            key={message.id}
            className={`flex ${message.sender_id === userId ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                message.sender_id === userId
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-200 text-gray-900'
              }`}
            >
              <p className="text-xs opacity-70 mb-1">
                {message.users?.random_username || 'Anonymous'}
              </p>
              <p>{message.content}</p>
              <p className="text-xs opacity-70 mt-1">
                {new Date(message.created_at).toLocaleTimeString()}
              </p>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={sendMessage} className="border-t p-4">
        <div className="flex gap-2">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 px-4 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            disabled={sending}
          />
          <button
            type="submit"
            disabled={sending || !newMessage.trim()}
            className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  )
}