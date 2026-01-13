# Real-time Chat Setup with Supabase Realtime

## ⚡ Why Supabase Realtime (Free Tier)

- ✅ **FREE**: Unlimited concurrent connections
- ✅ **Built-in**: No separate WebSocket server needed
- ✅ **Instant**: Sub-millisecond latency
- ✅ **Reliable**: Automatic reconnection

---

## Step 1: Enable Realtime on Messages Table

1. Go to Supabase Dashboard → Database → Replication
2. Find `messages` table
3. Toggle **Enable Realtime** ON
4. Save

This allows real-time subscriptions to message changes.

---

## Step 2: Client-Side Real-time Subscription

```typescript
// lib/realtime.ts
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export function subscribeToChatroom(
  chatroomId: string,
  onMessage: (message: any) => void
) {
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
        onMessage(payload.new);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export function subscribeToPrivateChat(
  privateChatId: string,
  onMessage: (message: any) => void
) {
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
        onMessage(payload.new);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
```

---

## Step 3: Use in React Component

```typescript
// components/ChatInterface.tsx
'use client';

import { useEffect, useState } from 'react';
import { subscribeToChatroom } from '@/lib/realtime';

export function ChatInterface({ chatroomId }: { chatroomId: string }) {
  const [messages, setMessages] = useState([]);

  useEffect(() => {
    // Subscribe to real-time updates
    const unsubscribe = subscribeToChatroom(chatroomId, (newMessage) => {
      setMessages((prev) => [...prev, newMessage]);
    });

    // Load initial messages
    loadInitialMessages(chatroomId).then(setMessages);

    // Cleanup on unmount
    return () => {
      unsubscribe();
    };
  }, [chatroomId]);

  const sendMessage = async (content: string) => {
    // Insert message directly to Supabase
    const { data, error } = await supabase
      .from('messages')
      .insert({
        chatroom_id: chatroomId,
        sender_id: userId,
        content,
        message_type: 'chatroom',
      });

    // Real-time subscription will automatically update UI
  };

  return (
    <div>
      {messages.map((msg) => (
        <div key={msg.id}>{msg.content}</div>
      ))}
    </div>
  );
}
```

---

## Step 4: Typing Indicators (Presence)

```typescript
// lib/realtime.ts - Add presence tracking
export function trackTyping(chatroomId: string, userId: string) {
  const channel = supabase.channel(`chatroom:${chatroomId}`);

  channel
    .on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState();
      // Update UI with who's typing
    })
    .on('presence', { event: 'join' }, ({ key, newPresences }) => {
      // User started typing
    })
    .on('presence', { event: 'leave' }, ({ key, leftPresences }) => {
      // User stopped typing
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({
          user_id: userId,
          typing: false,
        });
      }
    });

  return {
    setTyping: (isTyping: boolean) => {
      channel.track({
        user_id: userId,
        typing: isTyping,
      });
    },
    cleanup: () => {
      supabase.removeChannel(channel);
    },
  };
}
```

---

## Step 5: Online Users List

```typescript
// Track online users using presence
export function subscribeToOnlineUsers(onUsersChange: (users: any[]) => void) {
  const channel = supabase.channel('online-users');

  channel
    .on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState();
      const onlineUsers = Object.values(state).flat();
      onUsersChange(onlineUsers);
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({
          user_id: currentUserId,
          username: currentUsername,
          online_at: new Date().toISOString(),
        });
      }
    });

  return () => {
    supabase.removeChannel(channel);
  };
}
```

---

## 🎯 Key Points

1. **Enable Realtime** on tables you want to subscribe to
2. **Subscribe** to changes using `.on('postgres_changes', ...)`
3. **Filter** by `chatroom_id` or `private_chat_id` for specific chats
4. **Cleanup** subscriptions on component unmount
5. **Presence** for typing indicators and online users

---

## 📚 Documentation

- [Supabase Realtime Docs](https://supabase.com/docs/guides/realtime)
- [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes)
- [Presence](https://supabase.com/docs/guides/realtime/presence)
