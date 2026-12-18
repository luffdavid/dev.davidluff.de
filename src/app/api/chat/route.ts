import { createOpenAI } from '@ai-sdk/openai';
import { streamText } from 'ai';
import { SYSTEM_PROMPT } from './prompt';
import { getContact } from './tools/getContact';
import { getJob } from './tools/getJob';
import { getPresentation } from './tools/getPresentation';
import { getProjects } from './tools/getProjects';
import { getResume } from './tools/getResume';
import { getSkills } from './tools/getSkills';
import { getSports } from './tools/getSport';
import { isOpenToWork } from '@/data/portfolio';

export const maxDuration = 30;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// AI SDK 4 sends temperature=0 unless it recognizes the model as reasoning-capable.
const openai = createOpenAI({
  fetch: async (input, init) => {
    if (typeof init?.body !== 'string') {
      return fetch(input, init);
    }

    const requestBody: unknown = JSON.parse(init.body);
    if (
      !isRecord(requestBody) ||
      requestBody.model !== 'gpt-6.2-sol' ||
      !('temperature' in requestBody)
    ) {
      return fetch(input, init);
    }

    const supportedBody = { ...requestBody };
    delete supportedBody.temperature;
    return fetch(input, {
      ...init,
      body: JSON.stringify(supportedBody),
    });
  },
});

function errorHandler(error: unknown) {
  if (error == null) {
    return 'Unknown error';
  }
  if (typeof error === 'string') {
    return error;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return JSON.stringify(error);
}

export async function POST(req: Request) {
  try {
    const { messages } = await req.json();
    console.log('[CHAT-API] Incoming messages:', messages);

    messages.unshift(SYSTEM_PROMPT);

    const tools = {
      getProjects,
      getPresentation,
      getResume,
      getContact,
      getSkills,
      getSports,
      ...(isOpenToWork ? { getJob } : {}),
    };

    const result = streamText({
      model: openai.responses('gpt-6.2-sol'),
      messages,
      toolCallStreaming: true,
      tools,
      maxSteps: 2,
    });

    return result.toDataStreamResponse({
      getErrorMessage: errorHandler,
    });
  } catch (err) {
    console.error('Global error:', err);
    const errorMessage = errorHandler(err);
    return new Response(errorMessage, { status: 500 });
  }
}
