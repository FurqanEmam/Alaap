# Fau Alaap / AnonChat - Complete Build Guide

## 🎯 Project Overview
Anonymous chat application with AI-powered reference sidebar, chatrooms, and private messaging.

---

## 📦 Recommended Tech Stack (100% Free Tier)

### **Backend & Database**

- **Next.js API Routes** (built-in, no separate backend needed) ✅ FREE
- **Supabase** (PostgreSQL database + real-time subscriptions + storage)
  - ✅ FREE tier: 500MB database, 2GB bandwidth, unlimited API requests
  - Real-time subscriptions included in free tier
  - Perfect for instant messaging needs

### **Authentication**

- **Supabase Auth** (recommended - simpler, free tier)
  - ✅ FREE: Unlimited MAU (Monthly Active Users)
  - Handles Gmail OAuth + email/password
  - Built-in session management
  - Alternative: **NextAuth.js v5** (also free, more control)

### **Real-time Communication**⚡ CRITICAL

- **Supabase Realtime** (recommended - free tier, built-in)

  - ✅ FREE: Real-time subscriptions included
  - WebSocket-based, instant updates
  - No additional setup needed
  - Alternative: **Socket.io** (also free, more flexible but requires custom server)

### **AI Reference Sidebar** (Free Options)

- **Hugging Face Inference API** (recommended - free tier)
  - ✅ FREE: 30,000 requests/month
  - Models: `mistralai/Mixtral-8x7B-Instruct-v0.1` or `meta-llama/Llama-2-7b-chat-hf`
  - Alternative: **Google Gemini API** (free tier: 15 RPM, 1,500 RPD)
  - Alternative: **Groq API** (free tier: 14,400 requests/day, very fast)

### **Additional Tools** (All Free)

- **Zustand** (state management) ✅ FREE
- **TanStack Query** (server state) ✅ FREE
- **Zod** (validation) ✅ FREE
- **shadcn/ui** (UI components) ✅ FREE

---

## 🗄️ Database Schema Design

### **Users Table**
```sql
- id (UUID, primary key)
- email (string, unique)
- password_hash (string, nullable for OAuth users)
- random_username (string, unique, auto-generated)
- created_at (timestamp)
- last_seen (timestamp)
```

### **Chatrooms Table**
```sql
- id (UUID, primary key)
- topic (string)
- description (text, nullable)
- created_by (UUID, foreign key → users)
- created_at (timestamp)
- is_active (boolean)
```

### **Messages Table**
```sql
- id (UUID, primary key)
- chatroom_id (UUID, foreign key → chatrooms, nullable)
- sender_id (UUID, foreign key → users)
- receiver_id (UUID, foreign key → users, nullable for private chats)
- content (text)
- message_type (enum: 'chatroom', 'private')
- created_at (timestamp)
```

### **Private Chat Sessions Table**
```sql
- id (UUID, primary key)
- user1_id (UUID, foreign key → users)
- user2_id (UUID, foreign key → users)
- created_at (timestamp)
- last_message_at (timestamp)
```

### **AI References Table** (optional, for caching)
```sql
- id (UUID, primary key)
- chatroom_id (UUID, foreign key → chatrooms, nullable)
- private_chat_id (UUID, foreign key → private_chat_sessions, nullable)
- context (text)
- references (JSONB) - stores news, stats, books
- created_at (timestamp)
- updated_at (timestamp)
```

---

## 📋 Step-by-Step Implementation

### **Phase 1: Project Setup & Authentication**

#### Step 1.1: Install Core Dependencies (Free Tier Stack)
```bash
# Supabase (database + auth + real-time)
npm install @supabase/supabase-js @supabase/ssr

# State management & data fetching
npm install zustand @tanstack/react-query

# Validation
npm install zod

# UI components (optional but recommended)
npx shadcn-ui@latest init

# Password hashing (for email/password auth)
npm install bcryptjs
npm install @types/bcryptjs --save-dev
```

#### Step 1.2: Setup Supabase (Free Tier)
1. Go to [supabase.com](https://supabase.com) → Create account → New project
2. Copy your project URL and anon key from Settings → API
3. Enable Google OAuth: Authentication → Providers → Google → Enable
   - Get Google Client ID/Secret from [Google Cloud Console](https://console.cloud.google.com)
4. Create `.env.local`:
```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# For AI (choose one free option):
# Option 1: Hugging Face (30k requests/month free)
HUGGINGFACE_API_KEY=your_hf_token

# Option 2: Google Gemini (15 RPM, 1500 RPD free)
GOOGLE_GEMINI_API_KEY=your_gemini_key

# Option 3: Groq (14,400 requests/day free)
GROQ_API_KEY=your_groq_key
```

#### Step 1.3: Setup Supabase Auth
1. Supabase Auth handles both Google OAuth and email/password
2. No separate auth library needed
3. Create `lib/supabase.ts` for client/server utilities
4. Generate random username in database trigger (see database-schema.sql)

#### Step 1.4: Create Database Tables
1. Go to Supabase Dashboard → SQL Editor
2. Run SQL migrations to create all tables (Users, Chatrooms, Messages, etc.)
3. Set up Row Level Security (RLS) policies

---

### **Phase 2: User Authentication & Random Username**

#### Step 2.1: Sign Up Flow
- Create `app/(auth)/signup/page.tsx`
- Form: Email + Password
- On submit: Hash password → Create user → Generate random username
- Username format: `Anonymous_` + random 6-8 alphanumeric

#### Step 2.2: Sign In Flow
- Create `app/(auth)/signin/page.tsx`
- Support: Email/Password + Google OAuth
- Redirect to dashboard after login

#### Step 2.3: Random Username Generation
- Function: Generate unique username
- Check database for uniqueness
- Retry if duplicate (max 3 attempts)

---

### **Phase 3: Dashboard & Chat Interface**

#### Step 3.1: Main Dashboard Layout
- Create `app/(dashboard)/layout.tsx`
- Sidebar: Chatrooms list + Online users
- Main area: Active chat view
- Header: User info + logout

#### Step 3.2: Chatrooms List
- Fetch all active chatrooms from database
- Display: Topic, participant count, last message
- Click to join chatroom

#### Step 3.3: Chat Interface Component
- Message list (scrollable)
- Message input (textarea + send button)
- Real-time updates via Socket.io
- Show sender's random username only

---

### **Phase 4: Real-time Chat with Supabase Realtime** ⚡

#### Step 4.1: Enable Realtime on Messages Table
- Go to Supabase Dashboard → Database → Replication
- Enable replication for `messages` table
- This allows real-time subscriptions (FREE tier)

#### Step 4.2: Setup Realtime Client
- Create `lib/realtime.ts` for real-time subscriptions
- Subscribe to messages: `supabase.channel('messages').on('postgres_changes', ...)`
- Filter by `chatroom_id` or `private_chat_id`
- Handle: `INSERT` (new messages), `UPDATE`, `DELETE`

#### Step 4.3: Real-time Implementation
- On chatroom join: Subscribe to that chatroom's messages
- On private chat open: Subscribe to that private chat's messages
- Listen for new messages and update UI instantly
- Show typing indicators using presence (Supabase Realtime feature)

#### Step 4.4: Message Persistence
- Save messages via Supabase client directly (no API route needed)
- Load message history on chatroom join with `.from('messages').select()`
- Paginate for performance (load last 50 messages, then real-time updates)

---

### **Phase 5: AI Reference Sidebar (Free Tier)**

#### Step 5.1: Choose Free AI Provider
**Option A: Hugging Face (Recommended - 30k requests/month)**
- Sign up at [huggingface.co](https://huggingface.co) → Settings → Access Tokens
- Use model: `mistralai/Mixtral-8x7B-Instruct-v0.1` or `meta-llama/Llama-2-7b-chat-hf`
- Create `app/api/ai/context/route.ts`

**Option B: Google Gemini (15 RPM, 1500 RPD)**
- Get API key from [Google AI Studio](https://makersuite.google.com/app/apikey)
- Use `@google/generative-ai` package

**Option C: Groq (14,400 requests/day - fastest)**
- Sign up at [groq.com](https://groq.com)
- Use `groq-sdk` package

#### Step 5.2: AI Context Extraction
- Create `app/api/ai/context/route.ts`
- Input: Chatroom topic or private chat context
- Prompt: "Given topic X, provide recent news articles, statistics, and book recommendations. Format as JSON with keys: news, statistics, books"
- Parse response into structured format
- Cache results in database (AI References table) to save API calls

#### Step 5.3: Sidebar Component
- Create `components/AIReferenceSidebar.tsx`
- Fetch context on chatroom/private chat open
- Display: News cards, stats, book links
- Auto-refresh every 10-15 minutes (to stay within free tier limits)
- Show loading state while fetching

---

### **Phase 6: Private One-on-One Chat**

#### Step 6.1: User Discovery
- Create `components/OnlineUsers.tsx`
- Show list of online users (from Socket.io)
- Click user → Start private chat

#### Step 6.2: Private Chat Session
- Create `app/(dashboard)/chat/[userId]/page.tsx`
- Create/load private chat session
- Same message interface as chatrooms
- Same AI sidebar (context: both users' interests)

#### Step 6.3: Private Chat List
- Sidebar: Show active private chats
- Order by last message time
- Unread indicator

---

### **Phase 7: Master Dashboard / Control Room**

#### Step 7.1: Admin Check
- Add `is_admin` field to Users table
- Protect admin routes with middleware

#### Step 7.2: Admin Dashboard
- Create `app/(admin)/dashboard/page.tsx`
- Stats: Total users, active chatrooms, messages today
- Manage: Chatrooms (create/edit/delete), Users (ban/unban)
- Monitor: Real-time activity, error logs

#### Step 7.3: Analytics
- Track: Message count, user engagement, popular topics
- Display charts (use Recharts or Chart.js)

---

### **Phase 8: Polish & Additional Features**

#### Step 8.1: UI/UX Improvements
- Add loading states
- Error handling & toast notifications
- Responsive design (mobile-friendly)
- Dark mode toggle

#### Step 8.2: Additional Features (Optional)
- Message reactions/emojis
- File/image sharing (via Supabase Storage)
- Typing indicators
- Message search
- User blocking/reporting
- Chatroom categories/tags

---

## 🔧 Key Implementation Files Structure

```
app/
├── (auth)/
│   ├── signin/page.tsx
│   └── signup/page.tsx
├── (dashboard)/
│   ├── layout.tsx
│   ├── page.tsx (main dashboard)
│   ├── chatroom/[id]/page.tsx
│   └── chat/[userId]/page.tsx
├── (admin)/
│   └── dashboard/page.tsx
├── api/
│   ├── chatrooms/route.ts
│   ├── messages/route.ts
│   └── ai/context/route.ts
├── lib/
│   ├── supabase.ts (client & server utilities)
│   ├── realtime.ts (Supabase Realtime subscriptions)
│   ├── ai.ts (Hugging Face/Gemini/Groq client)
│   └── utils.ts
└── components/
    ├── ChatInterface.tsx
    ├── AIReferenceSidebar.tsx
    ├── OnlineUsers.tsx
    └── MessageList.tsx
```

---

## 🚀 Deployment Checklist (Free Tier)

1. **Deploy to Vercel** (FREE tier: unlimited projects)
   - Connect GitHub repo
   - Set all environment variables
   - Auto-deploy on push

2. **Database**: Use same Supabase project (free tier works for production)

3. **Real-time**: Supabase Realtime works out-of-the-box (no Redis needed for free tier)

4. **Domain**: Vercel provides free `.vercel.app` domain
   - Custom domain optional (not free)

5. **SSL**: Automatic with Vercel ✅

6. **Monitoring**: 
   - Use Vercel Analytics (free tier)
   - Supabase Dashboard for database monitoring
   - No need for Sentry (optional, has free tier)

---

## 📚 Resources & Documentation

- [Next.js Docs](https://nextjs.org/docs)
- [Supabase Docs](https://supabase.com/docs)
- [Supabase Realtime](https://supabase.com/docs/guides/realtime)
- [Supabase Auth](https://supabase.com/docs/guides/auth)
- [Hugging Face Inference API](https://huggingface.co/docs/api-inference/index)
- [Google Gemini API](https://ai.google.dev/docs)
- [Groq API](https://console.groq.com/docs)

---

## ⚠️ Free Tier Limitations & Solutions

1. **Supabase Free Tier Limits:**
   - 500MB database (enough for ~100k messages)
   - 2GB bandwidth/month
   - Solution: Archive old messages, optimize queries

2. **AI API Rate Limits:**
   - Hugging Face: 30k/month = ~1000/day
   - Gemini: 15 requests/minute
   - Groq: 14,400/day = ~600/hour
   - Solution: Cache AI responses aggressively (store in database)

3. **Real-time Connections:**
   - Supabase: Unlimited concurrent connections on free tier ✅
   - No limitations for your use case

4. **Vercel Free Tier:**
   - 100GB bandwidth/month
   - Unlimited requests
   - Perfect for pet projects ✅

---

## 🎯 Next Steps

1. Start with Phase 1 (Setup & Auth)
2. Test authentication flow thoroughly
3. Build Phase 2-3 (Dashboard + Chatrooms)
4. Add real-time (Phase 4)
5. Integrate AI sidebar (Phase 5)
6. Add private chats (Phase 6)
7. Build admin dashboard (Phase 7)
8. Polish & deploy (Phase 8)

**Start with Phase 1 and work through sequentially. Each phase builds on the previous one.**
