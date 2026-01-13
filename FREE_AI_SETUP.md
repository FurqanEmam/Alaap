# Free AI API Setup Guide

## 🎯 Quick Comparison

| Provider | Free Tier | Speed | Best For |
|----------|-----------|-------|----------|
| **Hugging Face** | 30k requests/month | Medium | Best overall value |
| **Groq** | 14,400 requests/day | ⚡ Fastest | Real-time responses |
| **Google Gemini** | 15 RPM, 1,500 RPD | Fast | Good balance |

---

## Option 1: Hugging Face (Recommended)

### Setup
1. Sign up at [huggingface.co](https://huggingface.co)
2. Go to Settings → Access Tokens → Create new token
3. Copy token to `.env.local`:
```env
HUGGINGFACE_API_KEY=hf_xxxxxxxxxxxxx
```

### Implementation
```typescript
// app/api/ai/context/route.ts
import { HfInference } from '@huggingface/inference';

const hf = new HfInference(process.env.HUGGINGFACE_API_KEY);

export async function POST(request: Request) {
  const { topic } = await request.json();
  
  const prompt = `Given the topic "${topic}", provide:
1. 3 recent news articles (with sources)
2. 3 relevant statistics
3. 3 book recommendations

Format as JSON: {news: [], statistics: [], books: []}`;

  const response = await hf.textGeneration({
    model: 'mistralai/Mixtral-8x7B-Instruct-v0.1',
    inputs: prompt,
    parameters: {
      max_new_tokens: 500,
      temperature: 0.7,
    },
  });

  // Parse and return structured data
  return Response.json({ references: parseResponse(response) });
}
```

### Install
```bash
npm install @huggingface/inference
```

---

## Option 2: Groq (Fastest - 14,400/day)

### Setup
1. Sign up at [console.groq.com](https://console.groq.com)
2. Create API key
3. Add to `.env.local`:
```env
GROQ_API_KEY=your_groq_key
```

### Implementation
```typescript
// app/api/ai/context/route.ts
import Groq from 'groq-sdk';

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

export async function POST(request: Request) {
  const { topic } = await request.json();
  
  const completion = await groq.chat.completions.create({
    messages: [{
      role: 'user',
      content: `Given topic "${topic}", provide news, statistics, and book recommendations as JSON.`
    }],
    model: 'mixtral-8x7b-32768',
    temperature: 0.7,
  });

  return Response.json({ references: JSON.parse(completion.choices[0].message.content) });
}
```

### Install
```bash
npm install groq-sdk
```

---

## Option 3: Google Gemini (1,500/day)

### Setup
1. Go to [Google AI Studio](https://makersuite.google.com/app/apikey)
2. Create API key
3. Add to `.env.local`:
```env
GOOGLE_GEMINI_API_KEY=your_gemini_key
```

### Implementation
```typescript
// app/api/ai/context/route.ts
import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY!);

export async function POST(request: Request) {
  const { topic } = await request.json();
  const model = genAI.getGenerativeModel({ model: 'gemini-pro' });
  
  const prompt = `Given topic "${topic}", provide news, statistics, and books as JSON.`;
  const result = await model.generateContent(prompt);
  const response = await result.response;
  
  return Response.json({ references: JSON.parse(response.text()) });
}
```

### Install
```bash
npm install @google/generative-ai
```

---

## 💡 Caching Strategy (Save API Calls)

Always cache AI responses in your database:

```typescript
// Before calling AI, check cache
const cached = await supabase
  .from('ai_references')
  .select('*')
  .eq('chatroom_id', chatroomId)
  .single();

if (cached && isRecent(cached.updated_at)) {
  return cached.references_data; // Return cached
}

// If not cached, call AI
const aiResponse = await fetchAI(topic);

// Save to database
await supabase.from('ai_references').upsert({
  chatroom_id: chatroomId,
  context: topic,
  references_data: aiResponse,
  updated_at: new Date(),
});
```

**Cache duration:** 10-15 minutes per chatroom/topic

---

## 🎯 Recommendation

**Start with Hugging Face** - best free tier (30k/month), reliable, good models.

**Switch to Groq** if you need faster responses (real-time feel).

**Use Gemini** as backup if you hit rate limits.
