-- Fau Alaap / AnonChat Database Schema
-- Run this in Supabase SQL Editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users Table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT, -- NULL for OAuth users
    random_username TEXT UNIQUE NOT NULL,
    is_admin BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Chatrooms Table
CREATE TABLE chatrooms (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    topic TEXT NOT NULL,
    description TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Private Chat Sessions Table
CREATE TABLE private_chat_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user1_id UUID REFERENCES users(id) ON DELETE CASCADE,
    user2_id UUID REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_message_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user1_id, user2_id)
);

-- Messages Table
CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    chatroom_id UUID REFERENCES chatrooms(id) ON DELETE CASCADE,
    private_chat_id UUID REFERENCES private_chat_sessions(id) ON DELETE CASCADE,
    sender_id UUID REFERENCES users(id) ON DELETE CASCADE,
    receiver_id UUID REFERENCES users(id) ON DELETE SET NULL, -- For private messages
    content TEXT NOT NULL,
    message_type TEXT NOT NULL CHECK (message_type IN ('chatroom', 'private')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- AI References Table (for caching AI-generated context)
CREATE TABLE ai_references (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    chatroom_id UUID REFERENCES chatrooms(id) ON DELETE CASCADE,
    private_chat_id UUID REFERENCES private_chat_sessions(id) ON DELETE CASCADE,
    context TEXT NOT NULL, -- Topic or chat context
    references_data JSONB NOT NULL, -- Stores news, stats, books as JSON
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_messages_chatroom ON messages(chatroom_id, created_at DESC);
CREATE INDEX idx_messages_private_chat ON messages(private_chat_id, created_at DESC);
CREATE INDEX idx_messages_sender ON messages(sender_id);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_username ON users(random_username);
CREATE INDEX idx_chatrooms_active ON chatrooms(is_active, created_at DESC);
CREATE INDEX idx_private_chat_users ON private_chat_sessions(user1_id, user2_id);

-- Row Level Security (RLS) Policies
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE chatrooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE private_chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_references ENABLE ROW LEVEL SECURITY;

-- Policy: Users can read their own data
CREATE POLICY "Users can read own data" ON users
    FOR SELECT USING (auth.uid() = id);

-- Policy: Users can update their own data
CREATE POLICY "Users can update own data" ON users
    FOR UPDATE USING (auth.uid() = id);

-- Policy: Anyone can read active chatrooms
CREATE POLICY "Anyone can read active chatrooms" ON chatrooms
    FOR SELECT USING (is_active = TRUE);

-- Policy: Authenticated users can create chatrooms
CREATE POLICY "Authenticated users can create chatrooms" ON chatrooms
    FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Policy: Users can read messages in chatrooms they're in
CREATE POLICY "Users can read chatroom messages" ON messages
    FOR SELECT USING (
        message_type = 'chatroom' AND chatroom_id IN (
            SELECT id FROM chatrooms WHERE is_active = TRUE
        )
    );

-- Policy: Users can read their private messages
CREATE POLICY "Users can read own private messages" ON messages
    FOR SELECT USING (
        message_type = 'private' AND (
            sender_id = auth.uid() OR receiver_id = auth.uid()
        )
    );

-- Policy: Authenticated users can send messages
CREATE POLICY "Authenticated users can send messages" ON messages
    FOR INSERT WITH CHECK (auth.role() = 'authenticated' AND sender_id = auth.uid());

-- Policy: Users can read their private chat sessions
CREATE POLICY "Users can read own private chats" ON private_chat_sessions
    FOR SELECT USING (user1_id = auth.uid() OR user2_id = auth.uid());

-- Policy: Users can create private chat sessions
CREATE POLICY "Users can create private chats" ON private_chat_sessions
    FOR INSERT WITH CHECK (
        auth.role() = 'authenticated' AND (
            user1_id = auth.uid() OR user2_id = auth.uid()
        )
    );

-- Policy: Anyone can read AI references for active chatrooms
CREATE POLICY "Anyone can read AI references" ON ai_references
    FOR SELECT USING (
        chatroom_id IN (SELECT id FROM chatrooms WHERE is_active = TRUE) OR
        private_chat_id IN (
            SELECT id FROM private_chat_sessions 
            WHERE user1_id = auth.uid() OR user2_id = auth.uid()
        )
    );

-- Function to generate random username
CREATE OR REPLACE FUNCTION generate_random_username()
RETURNS TEXT AS $$
DECLARE
    username TEXT;
    exists_check BOOLEAN;
BEGIN
    LOOP
        username := 'Anonymous_' || upper(substring(md5(random()::text) from 1 for 6));
        SELECT EXISTS(SELECT 1 FROM users WHERE random_username = username) INTO exists_check;
        EXIT WHEN NOT exists_check;
    END LOOP;
    RETURN username;
END;
$$ LANGUAGE plpgsql;
