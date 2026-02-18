import { NextResponse } from 'next/server';
import { generateGrokResponse, GrokMessage } from '@/lib/grok';

const BACKEND_URL = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:5001';

export async function POST(req: Request) {
  try {
    const { message, context, sessionId } = await req.json();

    if (!message || !String(message).trim()) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    const contextualMessage = context?.aqi
      ? `[Context: Location=${context.location || 'Delhi'}, AQI=${context.aqi}, Status=${context.status || 'Unknown'}] ${message}`
      : String(message);

    // 1. Primary: Use Lyzr Agent via Express backend (uses LYZR_API_KEY in backend/.env)
    try {
      const lyzrRes = await fetch(`${BACKEND_URL}/api/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: contextualMessage,
          sessionId: sessionId || `vayu-${Date.now()}`,
          context,
        }),
      });

      if (lyzrRes.ok) {
        const lyzrData = await lyzrRes.json();
        const text = lyzrData?.data?.response || lyzrData?.response;
        if (text) {
          return NextResponse.json({
            response: typeof text === 'string' ? text : JSON.stringify(text),
            provider: 'lyzr',
            sessionId: lyzrData?.data?.sessionId,
          });
        }
      }
    } catch (lyzrErr) {
      console.warn('Lyzr backend chat unavailable, falling back to Groq:', lyzrErr);
    }

    // 2. Fallback: Groq API (only if GROK_API_KEY is configured in frontend/.env)
    if (process.env.GROK_API_KEY) {
      const systemPrompt = `You are "Vayu Bot", an air quality assistant for Delhi citizens.
Context: AQI=${context?.aqi || 'Unknown'}, Location=${context?.location || 'Delhi'}, Status=${context?.status || 'Unknown'}.
Keep answers concise, plain text, bullet-pointed, and actionable.`;

      const messages: GrokMessage[] = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: String(message) },
      ];

      const response = await generateGrokResponse(messages);
      return NextResponse.json({ response, provider: 'groq' });
    }

    return NextResponse.json(
      {
        error: 'Vayu Bot backend is unreachable. Ensure the backend server is running with LYZR_API_KEY set in backend/.env.',
      },
      { status: 503 }
    );
  } catch (error) {
    console.error('Chat API Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
