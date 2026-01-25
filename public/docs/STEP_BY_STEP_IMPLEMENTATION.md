# Fau Alaap - Step-by-Step Implementation Guide

## 📋 Prerequisites

- Node.js 18+ installed
- Git installed
- Code editor (VS Code recommended)
- Google account (for OAuth)

---

## 🚀 Phase 1: Initial Setup

### Step 1.1: Install Dependencies

```bash
npm install @supabase/supabase-js @supabase/ssr
npm install zustand @tanstack/react-query
npm install zod
npm install bcryptjs
npm install @types/bcryptjs --save-dev
```

### Step 1.2: Setup Supabase Project

1. Go to [supabase.com](https://supabase.com)
2. Click "Start your project" → Sign up/Login
3. Click "New Project"
4. Fill in:
   - **Name**: `fau-alaap` (or any name)
   - **Database Password**: Save this password securely
   - **Region**: Choose closest to you
   - **Pricing Plan**: Free
5. Wait 2-3 minutes for project to initialize

### Step 1.3: Get Supabase Credentials

1. In Supabase Dashboard → Settings → API
2. Copy these values:
   - **Project URL** (e.g., `https://xxxxx.supabase.co`)
   - **anon/public key** (starts with `eyJ...`)
   - **service_role key** (starts with `eyJ...`) - Keep this secret!

### Step 1.4: Setup Google OAuth

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create new project or select existing
3. Enable **Google+ API**:
   - APIs & Services → Library → Search "Google+ API" → Enable
4. Create OAuth Credentials:
   - APIs & Services → Credentials → Create Credentials → OAuth client ID
   - Application type: **Web application**
   - Authorized redirect URIs: `https://your-project-ref.supabase.co/auth/v1/callback`
     - **How to get this URL**: Use the **Project URL** from Step 1.3 (e.g., `https://xxxxx.supabase.co`) and append `/auth/v1/callback` to it
     - Example: If your Project URL is `https://abcdefghijklmnop.supabase.co`, the redirect URI is `https://abcdefghijklmnop.supabase.co/auth/v1/callback`
   - Copy **Client ID** and **Client Secret**

### Step 1.5: Enable Google Auth in Supabase

1. Supabase Dashboard → Authentication → Providers
2. Find **Google** → Enable
3. Paste **Client ID** and **Client Secret**
4. Click **Save**

### Step 1.6: Create Environment File

Create `.env.local` in project root:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here

# Choose ONE AI provider (see FREE_AI_SETUP.md)
HUGGINGFACE_API_KEY=your_hf_token_here
# OR
# GOOGLE_GEMINI_API_KEY=your_gemini_key
# OR
# GROQ_API_KEY=your_groq_key
```

### Step 1.7: Setup Database Schema

1. Supabase Dashboard → SQL Editor → New Query
2. Copy entire content from `database-schema.sql`
3. Click **Run** (or press Ctrl+Enter)
4. Verify tables created: Database → Tables (should see: users, chatrooms, messages, private_chat_sessions, ai_references)

### Step 1.8: Enable Realtime

1. Supabase Dashboard → Database → Replication
2. Find **messages** table
3. Toggle **Enable Realtime** ON
4. Click **Save**

---

## 🔐 Phase 2: Authentication Setup

### Step 2.1: Create Supabase Client Utilities

Create `lib/supabase/client.ts`:

```typescript
import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}
```

Create `lib/supabase/server.ts`:

```typescript
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Handle error
          }
        },
      },
    }
  )
}
```

### Step 2.2: Create Auth Helper Functions

Create `lib/auth.ts`:

```typescript
import { createClient } from './supabase/server'
import bcrypt from 'bcryptjs'

export async function signUp(email: string, password: string) {
  const supabase = await createClient()
  
  // Hash password
  const passwordHash = await bcrypt.hash(password, 10)
  
  // Sign up with Supabase Auth
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
  })
  
  if (error) throw error
  
  // Generate random username
  const randomUsername = await generateUniqueUsername()
  
  // Create user record in users table
  const { error: dbError } = await supabase
    .from('users')
    .insert({
      id: data.user!.id,
      email,
      password_hash: passwordHash,
      random_username: randomUsername,
    })
  
  if (dbError) throw dbError
  
  return { user: data.user, username: randomUsername }
}

async function generateUniqueUsername(): Promise<string> {
  const supabase = await createClient()
  let username: string
  let exists = true
  let attempts = 0
  
  while (exists && attempts < 10) {
    const random = Math.random().toString(36).substring(2, 8).toUpperCase()
    username = `Anonymous_${random}`
    
    const { data } = await supabase
      .from('users')
      .select('id')
      .eq('random_username', username)
      .single()
    
    exists = !!data
    attempts++
  }
  
  if (!username!) throw new Error('Failed to generate unique username')
  return username
}

export async function signIn(email: string, password: string) {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })
  
  if (error) throw error
  return data
}

export async function signOut() {
  const supabase = await createClient()
  return await supabase.auth.signOut()
}

export async function getCurrentUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user
}
```

### Step 2.3: Create Sign Up Page

Create `app/(auth)/signup/page.tsx`:

```typescript
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { signUp } from '@/lib/auth'

export default function SignUpPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      await signUp(email, password)
      router.push('/dashboard')
    } catch (err: any) {
      setError(err.message || 'Sign up failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full space-y-8 p-8 bg-white rounded-lg shadow">
        <h2 className="text-2xl font-bold text-center">Sign Up</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="mt-1 block w-full px-3 py-2 border rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="mt-1 block w-full px-3 py-2 border rounded-md"
            />
          </div>
          {error && <p className="text-red-500 text-sm">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 px-4 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Signing up...' : 'Sign Up'}
          </button>
        </form>
        <p className="text-center text-sm">
          Already have an account?{' '}
          <a href="/signin" className="text-blue-600">Sign In</a>
        </p>
      </div>
    </div>
  )
}
```

### Step 2.4: Create Sign In Page

Create `app/(auth)/signin/page.tsx`:

```typescript
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { signIn } from '@/lib/auth'
import { createClient } from '@/lib/supabase/client'

export default function SignInPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      await signIn(email, password)
      router.push('/dashboard')
    } catch (err: any) {
      setError(err.message || 'Sign in failed')
    } finally {
      setLoading(false)
    }
  }

  const handleGoogleSignIn = async () => {
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
      },
    })
    if (error) setError(error.message)
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full space-y-8 p-8 bg-white rounded-lg shadow">
        <h2 className="text-2xl font-bold text-center">Sign In</h2>
        <form onSubmit={handleEmailSignIn} className="space-y-4">
          <div>
            <label className="block text-sm font-medium">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="mt-1 block w-full px-3 py-2 border rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="mt-1 block w-full px-3 py-2 border rounded-md"
            />
          </div>
          {error && <p className="text-red-500 text-sm">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 px-4 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-300" />
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="px-2 bg-white text-gray-500">Or</span>
          </div>
        </div>
        <button
          onClick={handleGoogleSignIn}
          className="w-full py-2 px-4 border border-gray-300 rounded-md hover:bg-gray-50"
        >
          Sign in with Google
        </button>
        <p className="text-center text-sm">
          Don't have an account?{' '}
          <a href="/signup" className="text-blue-600">Sign Up</a>
        </p>
      </div>
    </div>
  )
}
```

### Step 2.5: Create Auth Middleware

Create `middleware.ts` in project root:

```typescript
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value))
          response = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // Protect dashboard routes
  if (request.nextUrl.pathname.startsWith('/dashboard') && !user) {
    return NextResponse.redirect(new URL('/signin', request.url))
  }

  // Redirect authenticated users away from auth pages
  if ((request.nextUrl.pathname === '/signin' || request.nextUrl.pathname === '/signup') && user) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
```

### Step 2.6: Update Root Layout

Update `app/layout.tsx`:

```typescript
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Fau Alaap - Anonymous Chat",
  description: "Anonymous chat with AI-powered references",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
```

### Step 2.7: Update Home Page

Update `app/page.tsx`:

```typescript
import Link from 'next/link'

export default function Home() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold">Fau Alaap</h1>
        <p className="text-gray-600">Anonymous Chat Platform</p>
        <div className="space-x-4">
          <Link
            href="/signup"
            className="inline-block px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
          >
            Get Started
          </Link>
          <Link
            href="/signin"
            className="inline-block px-6 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
          >
            Sign In
          </Link>
        </div>
      </div>
    </div>
  )
}
```

**Test Phase 2:** Run `npm run dev` and test signup/signin flows.

---

## 🏠 Phase 3: Dashboard Layout

### Step 3.1: Create Dashboard Layout

Create `app/(dashboard)/layout.tsx`:

```typescript
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/signin')
  }

  // Get user's random username
  const { data: userData } = await supabase
    .from('users')
    .select('random_username')
    .eq('id', user.id)
    .single()

  const handleSignOut = async () => {
    'use server'
    const supabase = await createClient()
    await supabase.auth.signOut()
    redirect('/signin')
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <h1 className="text-xl font-bold">Fau Alaap</h1>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-600">
              {userData?.random_username || 'Anonymous'}
            </span>
            <form action={handleSignOut}>
              <button
                type="submit"
                className="px-4 py-2 text-sm text-red-600 hover:text-red-700"
              >
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>
      <div className="max-w-7xl mx-auto px-4 py-6">
        {children}
      </div>
    </div>
  )
}
```

### Step 3.2: Create Dashboard Home Page

Create `app/(dashboard)/page.tsx`:

```typescript
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'

export default async function DashboardPage() {
  const supabase = await createClient()
  
  // Fetch active chatrooms
  const { data: chatrooms } = await supabase
    .from('chatrooms')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(10)

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold">Chatrooms</h2>
        <Link
          href="/dashboard/chatrooms/new"
          className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
        >
          Create Chatroom
        </Link>
      </div>
      
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {chatrooms?.map((room) => (
          <Link
            key={room.id}
            href={`/dashboard/chatroom/${room.id}`}
            className="p-6 bg-white rounded-lg shadow hover:shadow-md transition"
          >
            <h3 className="font-semibold text-lg mb-2">{room.topic}</h3>
            {room.description && (
              <p className="text-sm text-gray-600 mb-4">{room.description}</p>
            )}
            <p className="text-xs text-gray-400">
              Created {new Date(room.created_at).toLocaleDateString()}
            </p>
          </Link>
        ))}
      </div>

      {chatrooms?.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          <p>No chatrooms yet. Create the first one!</p>
        </div>
      )}
    </div>
  )
}
```

**Test Phase 3:** Verify dashboard loads and shows chatrooms list.

---

## 💬 Phase 4: Real-time Chat Implementation

### Step 4.1: Create Realtime Utilities

Create `lib/realtime.ts`:

```typescript
import { createClient } from './supabase/client'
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
```

### Step 4.2: Create Chat Interface Component

Create `components/ChatInterface.tsx`:

```typescript
'use client'

import { useEffect, useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { subscribeToChatroom } from '@/lib/realtime'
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
```

### Step 4.3: Create Chatroom Page

Create `app/(dashboard)/chatroom/[id]/page.tsx`:

```typescript
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ChatInterface } from '@/components/ChatInterface'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const queryClient = new QueryClient()

export default async function ChatroomPage({
  params,
}: {
  params: { id: string }
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/signin')

  // Fetch chatroom details
  const { data: chatroom } = await supabase
    .from('chatrooms')
    .select('*')
    .eq('id', params.id)
    .single()

  if (!chatroom) {
    return <div>Chatroom not found</div>
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">{chatroom.topic}</h2>
        {chatroom.description && (
          <p className="text-gray-600 mt-2">{chatroom.description}</p>
        )}
      </div>

      <QueryClientProvider client={queryClient}>
        <ChatInterface chatroomId={params.id} userId={user.id} />
      </QueryClientProvider>
    </div>
  )
}
```

### Step 4.4: Setup React Query Provider

Create `app/providers.tsx`:

```typescript
'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient())

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  )
}
```

Update `app/layout.tsx`:

```typescript
import { Providers } from './providers'
// ... existing imports ...

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
```

**Test Phase 4:** Create a chatroom, join it, and test real-time messaging.

---

## 🤖 Phase 5: AI Reference Sidebar

### Step 5.1: Setup AI Provider (Choose One)

#### Option A: Hugging Face

```bash
npm install @huggingface/inference
```

Create `lib/ai/huggingface.ts`:

```typescript
import { HfInference } from '@huggingface/inference'

const hf = new HfInference(process.env.HUGGINGFACE_API_KEY)

export async function getAIReferences(topic: string) {
  const prompt = `Given the topic "${topic}", provide:
1. 3 recent news articles (with sources)
2. 3 relevant statistics
3. 3 book recommendations

Format as JSON: {"news": [{"title": "", "source": "", "url": ""}], "statistics": [{"description": "", "value": ""}], "books": [{"title": "", "author": ""}]}`

  try {
    const response = await hf.textGeneration({
      model: 'mistralai/Mixtral-8x7B-Instruct-v0.1',
      inputs: prompt,
      parameters: {
        max_new_tokens: 500,
        temperature: 0.7,
      },
    })

    // Parse JSON from response
    const jsonMatch = response.generated_text?.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0])
    }
    return { news: [], statistics: [], books: [] }
  } catch (error) {
    console.error('AI Error:', error)
    return { news: [], statistics: [], books: [] }
  }
}
```

#### Option B: Groq (Faster)

```bash
npm install groq-sdk
```

Create `lib/ai/groq.ts`:

```typescript
import Groq from 'groq-sdk'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

export async function getAIReferences(topic: string) {
  const completion = await groq.chat.completions.create({
    messages: [{
      role: 'user',
      content: `Given topic "${topic}", provide news, statistics, and book recommendations as JSON: {"news": [], "statistics": [], "books": []}`
    }],
    model: 'mixtral-8x7b-32768',
    temperature: 0.7,
  })

  const content = completion.choices[0].message.content
  const jsonMatch = content?.match(/\{[\s\S]*\}/)
  if (jsonMatch) {
    return JSON.parse(jsonMatch[0])
  }
  return { news: [], statistics: [], books: [] }
}
```

### Step 5.2: Create AI Context API Route

Create `app/api/ai/context/route.ts`:

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAIReferences } from '@/lib/ai/huggingface' // or groq

export async function POST(request: NextRequest) {
  try {
    const { chatroomId, topic } = await request.json()

    if (!chatroomId || !topic) {
      return NextResponse.json({ error: 'Missing parameters' }, { status: 400 })
    }

    const supabase = await createClient()

    // Check cache (last 15 minutes)
    const { data: cached } = await supabase
      .from('ai_references')
      .select('*')
      .eq('chatroom_id', chatroomId)
      .single()

    if (cached) {
      const cacheAge = Date.now() - new Date(cached.updated_at).getTime()
      if (cacheAge < 15 * 60 * 1000) {
        return NextResponse.json({ references: cached.references_data })
      }
    }

    // Fetch from AI
    const references = await getAIReferences(topic)

    // Save to cache
    await supabase.from('ai_references').upsert({
      chatroom_id: chatroomId,
      context: topic,
      references_data: references,
      updated_at: new Date().toISOString(),
    })

    return NextResponse.json({ references })
  } catch (error) {
    console.error('AI Context Error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch AI references' },
      { status: 500 }
    )
  }
}
```

### Step 5.3: Create AI Sidebar Component

Create `components/AIReferenceSidebar.tsx`:

```typescript
'use client'

import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'

interface AIReferenceSidebarProps {
  chatroomId: string
  topic: string
}

export function AIReferenceSidebar({ chatroomId, topic }: AIReferenceSidebarProps) {
  const { data, isLoading } = useQuery({
    queryKey: ['ai-references', chatroomId],
    queryFn: async () => {
      const res = await fetch('/api/ai/context', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatroomId, topic }),
      })
      if (!res.ok) throw new Error('Failed to fetch')
      return res.json()
    },
    staleTime: 15 * 60 * 1000, // 15 minutes
  })

  if (isLoading) {
    return (
      <div className="w-80 bg-white rounded-lg shadow p-4">
        <h3 className="font-semibold mb-4">AI References</h3>
        <p className="text-sm text-gray-500">Loading...</p>
      </div>
    )
  }

  const references = data?.references || { news: [], statistics: [], books: [] }

  return (
    <div className="w-80 bg-white rounded-lg shadow p-4 space-y-6 max-h-[600px] overflow-y-auto">
      <h3 className="font-semibold text-lg">AI References</h3>

      {/* News */}
      {references.news?.length > 0 && (
        <div>
          <h4 className="font-medium text-sm text-gray-700 mb-2">Recent News</h4>
          <div className="space-y-2">
            {references.news.map((item: any, idx: number) => (
              <div key={idx} className="text-sm border-l-2 border-blue-500 pl-2">
                <p className="font-medium">{item.title}</p>
                {item.source && (
                  <p className="text-xs text-gray-500">{item.source}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Statistics */}
      {references.statistics?.length > 0 && (
        <div>
          <h4 className="font-medium text-sm text-gray-700 mb-2">Statistics</h4>
          <div className="space-y-2">
            {references.statistics.map((stat: any, idx: number) => (
              <div key={idx} className="text-sm">
                <p className="font-medium">{stat.description}</p>
                <p className="text-blue-600">{stat.value}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Books */}
      {references.books?.length > 0 && (
        <div>
          <h4 className="font-medium text-sm text-gray-700 mb-2">Book Recommendations</h4>
          <div className="space-y-2">
            {references.books.map((book: any, idx: number) => (
              <div key={idx} className="text-sm">
                <p className="font-medium">{book.title}</p>
                {book.author && (
                  <p className="text-xs text-gray-500">by {book.author}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
```

### Step 5.4: Add Sidebar to Chatroom Page

Update `app/(dashboard)/chatroom/[id]/page.tsx`:

```typescript
// ... existing imports ...
import { AIReferenceSidebar } from '@/components/AIReferenceSidebar'

export default async function ChatroomPage({
  params,
}: {
  params: { id: string }
}) {
  // ... existing code ...

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">{chatroom.topic}</h2>
        {chatroom.description && (
          <p className="text-gray-600 mt-2">{chatroom.description}</p>
        )}
      </div>

      <div className="flex gap-6">
        <div className="flex-1">
          <QueryClientProvider client={queryClient}>
            <ChatInterface chatroomId={params.id} userId={user.id} />
          </QueryClientProvider>
        </div>
        <QueryClientProvider client={queryClient}>
          <AIReferenceSidebar chatroomId={params.id} topic={chatroom.topic} />
        </QueryClientProvider>
      </div>
    </div>
  )
}
```

**Test Phase 5:** Verify AI sidebar appears and shows references.

---

## 👥 Phase 6: Private One-on-One Chat

### Step 6.1: Create Online Users Component

Create `components/OnlineUsers.tsx`:

```typescript
'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'

export function OnlineUsers({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<any[]>([])
  const supabase = createClient()

  useEffect(() => {
    // Fetch active users (last seen in last 5 minutes)
    const fetchOnlineUsers = async () => {
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString()
      
      const { data } = await supabase
        .from('users')
        .select('id, random_username, last_seen')
        .neq('id', currentUserId)
        .gte('last_seen', fiveMinutesAgo)
        .order('last_seen', { ascending: false })
        .limit(20)

      if (data) setUsers(data)
    }

    fetchOnlineUsers()
    const interval = setInterval(fetchOnlineUsers, 30000) // Update every 30s

    return () => clearInterval(interval)
  }, [currentUserId])

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <h3 className="font-semibold mb-4">Online Users</h3>
      <div className="space-y-2">
        {users.map((user) => (
          <Link
            key={user.id}
            href={`/dashboard/chat/${user.id}`}
            className="block p-2 hover:bg-gray-50 rounded"
          >
            <p className="text-sm font-medium">{user.random_username}</p>
          </Link>
        ))}
        {users.length === 0 && (
          <p className="text-sm text-gray-500">No other users online</p>
        )}
      </div>
    </div>
  )
}
```

### Step 6.2: Create Private Chat Page

Create `app/(dashboard)/chat/[userId]/page.tsx`:

```typescript
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { PrivateChatInterface } from '@/components/PrivateChatInterface'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const queryClient = new QueryClient()

export default async function PrivateChatPage({
  params,
}: {
  params: { userId: string }
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/signin')

  // Get other user's info
  const { data: otherUser } = await supabase
    .from('users')
    .select('random_username')
    .eq('id', params.userId)
    .single()

  if (!otherUser) {
    return <div>User not found</div>
  }

  // Get or create private chat session
  let privateChatId: string
  const { data: existingChat } = await supabase
    .from('private_chat_sessions')
    .select('id')
    .or(`user1_id.eq.${user.id},user2_id.eq.${user.id}`)
    .or(`user1_id.eq.${params.userId},user2_id.eq.${params.userId}`)
    .single()

  if (existingChat) {
    privateChatId = existingChat.id
  } else {
    const { data: newChat, error } = await supabase
      .from('private_chat_sessions')
      .insert({
        user1_id: user.id,
        user2_id: params.userId,
      })
      .select()
      .single()

    if (error || !newChat) {
      return <div>Error creating chat session</div>
    }
    privateChatId = newChat.id
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Chat with {otherUser.random_username}</h2>
      </div>

      <QueryClientProvider client={queryClient}>
        <PrivateChatInterface
          privateChatId={privateChatId}
          userId={user.id}
          otherUserId={params.userId}
        />
      </QueryClientProvider>
    </div>
  )
}
```

### Step 6.3: Create Private Chat Interface

Create `components/PrivateChatInterface.tsx`:

```typescript
'use client'

import { useEffect, useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { subscribeToPrivateChat } from '@/lib/realtime'
import { useQuery } from '@tanstack/react-query'

interface PrivateChatInterfaceProps {
  privateChatId: string
  userId: string
  otherUserId: string
}

export function PrivateChatInterface({
  privateChatId,
  userId,
  otherUserId,
}: PrivateChatInterfaceProps) {
  const [messages, setMessages] = useState<any[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [sending, setSending] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const supabase = createClient()

  // Load initial messages
  const { data: initialMessages } = useQuery({
    queryKey: ['private-messages', privateChatId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('*, users:receiver_id(random_username), sender:users!sender_id(random_username)')
        .eq('private_chat_id', privateChatId)
        .order('created_at', { ascending: true })
        .limit(50)

      if (error) throw error
      return data || []
    },
  })

  useEffect(() => {
    if (initialMessages) {
      setMessages(initialMessages)
    }
  }, [initialMessages])

  // Subscribe to real-time updates
  useEffect(() => {
    const unsubscribe = subscribeToPrivateChat(privateChatId, async (newMessage) => {
      const { data } = await supabase
        .from('messages')
        .select('*, users:receiver_id(random_username), sender:users!sender_id(random_username)')
        .eq('id', newMessage.id)
        .single()

      if (data) {
        setMessages((prev) => [...prev, data])
      }
    })

    return unsubscribe
  }, [privateChatId])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newMessage.trim() || sending) return

    setSending(true)
    try {
      const { error } = await supabase.from('messages').insert({
        private_chat_id: privateChatId,
        sender_id: userId,
        receiver_id: otherUserId,
        content: newMessage.trim(),
        message_type: 'private',
      })

      if (error) throw error

      // Update last_message_at
      await supabase
        .from('private_chat_sessions')
        .update({ last_message_at: new Date().toISOString() })
        .eq('id', privateChatId)

      setNewMessage('')
    } catch (error) {
      console.error('Error sending message:', error)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex flex-col h-[600px] bg-white rounded-lg shadow">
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
                {message.sender_id === userId
                  ? 'You'
                  : message.sender?.random_username || 'Anonymous'}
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
```

### Step 6.4: Update Dashboard to Show Online Users

Update `app/(dashboard)/layout.tsx`:

```typescript
// ... existing imports ...
import { OnlineUsers } from '@/components/OnlineUsers'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // ... existing code ...

  return (
    <div className="min-h-screen bg-gray-50">
      {/* ... existing header ... */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="flex gap-6">
          <aside className="w-64">
            <OnlineUsers currentUserId={user.id} />
          </aside>
          <main className="flex-1">
            {children}
          </main>
        </div>
      </div>
    </div>
  )
}
```

**Test Phase 6:** Test private chat between two users.

---

## 🎛️ Phase 7: Create Chatroom Feature

### Step 7.1: Create Chatroom Form Page

Create `app/(dashboard)/chatrooms/new/page.tsx`:

```typescript
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function NewChatroomPage() {
  const router = useRouter()
  const [topic, setTopic] = useState('')
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const supabase = createClient()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      const { data, error: insertError } = await supabase
        .from('chatrooms')
        .insert({
          topic,
          description: description || null,
          created_by: user.id,
        })
        .select()
        .single()

      if (insertError) throw insertError

      router.push(`/dashboard/chatroom/${data.id}`)
    } catch (err: any) {
      setError(err.message || 'Failed to create chatroom')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <h2 className="text-2xl font-bold mb-6">Create New Chatroom</h2>
      <form onSubmit={handleSubmit} className="space-y-4 bg-white p-6 rounded-lg shadow">
        <div>
          <label className="block text-sm font-medium mb-2">Topic *</label>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            required
            className="w-full px-4 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g., Climate Change Discussion"
          />
        </div>
        <div>
          <label className="block text-sm font-medium mb-2">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            className="w-full px-4 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Optional description..."
          />
        </div>
        {error && <p className="text-red-500 text-sm">{error}</p>}
        <div className="flex gap-4">
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Creating...' : 'Create Chatroom'}
          </button>
          <button
            type="button"
            onClick={() => router.back()}
            className="px-6 py-2 border border-gray-300 rounded-md hover:bg-gray-50"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  )
}
```

**Test Phase 7:** Create a new chatroom and verify it appears in the list.

---

## 📊 Phase 8: Update Last Seen Timestamp

### Step 8.1: Create Last Seen Updater

Create `lib/last-seen.ts`:

```typescript
'use client'

import { createClient } from './supabase/client'
import { useEffect } from 'react'

export function useLastSeen() {
  const supabase = createClient()

  useEffect(() => {
    const updateLastSeen = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        await supabase
          .from('users')
          .update({ last_seen: new Date().toISOString() })
          .eq('id', user.id)
      }
    }

    // Update immediately
    updateLastSeen()

    // Update every 30 seconds
    const interval = setInterval(updateLastSeen, 30000)

    return () => clearInterval(interval)
  }, [])
}
```

### Step 8.2: Add to Dashboard Layout

Update `app/(dashboard)/layout.tsx`:

```typescript
'use client' // Add this at top

import { useLastSeen } from '@/lib/last-seen'
// ... other imports ...

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  useLastSeen() // Add this hook
  
  // ... rest of component ...
}
```

---

## 🚀 Phase 9: Deployment

### Step 9.1: Prepare for Deployment

1. Ensure all environment variables are set
2. Test locally: `npm run build`
3. Fix any build errors

### Step 9.2: Deploy to Vercel

1. Push code to GitHub
2. Go to [vercel.com](https://vercel.com)
3. Import your GitHub repository
4. Add environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `HUGGINGFACE_API_KEY` (or your chosen AI provider)
5. Deploy!

### Step 9.3: Update Supabase Redirect URLs

1. Supabase Dashboard → Authentication → URL Configuration
2. Add your Vercel URL to **Site URL** and **Redirect URLs**
3. Update Google OAuth redirect URI to match Vercel URL

---

## ✅ Testing Checklist

- [ ] Sign up with email/password works
- [ ] Sign in with Google works
- [ ] Random username is generated
- [ ] Dashboard shows chatrooms
- [ ] Can create new chatroom
- [ ] Real-time messaging works in chatrooms
- [ ] AI sidebar shows references
- [ ] Online users list works
- [ ] Private chat works
- [ ] Real-time messaging works in private chats
- [ ] Last seen updates correctly

---

## 🎉 You're Done

Your Fau Alaap anonymous chat application is now complete with:

- ✅ User authentication (email + Google)
- ✅ Random username generation
- ✅ Real-time chatrooms
- ✅ AI-powered reference sidebar
- ✅ Private one-on-one chats
- ✅ Online users tracking
- ✅ All on free tier!

**Next Steps:**

- Add more features (typing indicators, message reactions, etc.)
- Customize UI/UX
- Add error handling and loading states
- Deploy and share!
