import { Injectable, Logger } from '@nestjs/common';
import { GoogleGenAI } from '@google/genai';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private client: GoogleGenAI;

  constructor() {
    this.client = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || 'dummy_key',
    });
  }

  private get geminiModel(): string {
    return process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  }

  private async tryOpenAiCompatibleFallback(
    provider: 'groq' | 'openrouter',
    message: string,
    systemInstruction: string,
  ): Promise<string | null> {
    const apiKey =
      provider === 'groq'
        ? process.env.GROQ_API_KEY
        : process.env.OPENROUTER_API_KEY;
    if (!apiKey) return null;
    const url =
      provider === 'groq'
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://openrouter.ai/api/v1/chat/completions';
    const model =
      provider === 'groq'
        ? process.env.GROQ_MODEL || 'llama-3.3-70b-versatile'
        : process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash-lite';
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: [
            ...(systemInstruction
              ? [{ role: 'system', content: systemInstruction }]
              : []),
            { role: 'user', content: message },
          ],
          temperature: 0.3,
          max_tokens: 450,
        }),
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));
      if (!res.ok) return null;
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = json.choices?.[0]?.message?.content?.trim();
      return text || null;
    } catch (e) {
      this.logger.warn(
        `${provider} fallback failed: ${e instanceof Error ? e.message : String(e)}`,
      );
      return null;
    }
  }

  async getAiResponse(
    _tenantId: string,
    _customerPhone: string,
    message: string,
    tools: any[] = [],
    systemInstruction: string = '',
    previousInteractionId?: string,
  ): Promise<{
    responseText: string | null;
    interactionId: string;
    toolCalls: any[];
    error?: boolean;
  }> {
    if (process.env.GEMINI_API_KEY) {
      try {
        const interaction = await this.client.interactions.create({
          model: this.geminiModel,
          input: message,
          tools: tools.length > 0 ? tools : undefined,
          system_instruction: systemInstruction,
          previous_interaction_id: previousInteractionId || undefined,
          store: true,
        });

        const toolCalls: any[] = [];
        const steps = (interaction as any).steps || [];
        for (const step of steps) {
          if (step.type === 'function_call') {
            toolCalls.push(step);
          }
        }

        return {
          responseText: interaction.output_text || null,
          interactionId: interaction.id,
          toolCalls,
        };
      } catch (err) {
        this.logger.error(
          `AI interaction failed (${this.geminiModel}): ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // Multi-provider fallback chain: Groq -> OpenRouter (text-only safe fallback)
    const fallbackText =
      (await this.tryOpenAiCompatibleFallback(
        'groq',
        message,
        systemInstruction,
      )) ||
      (await this.tryOpenAiCompatibleFallback(
        'openrouter',
        message,
        systemInstruction,
      ));

    if (fallbackText) {
      return {
        responseText: fallbackText,
        interactionId: '',
        toolCalls: [],
      };
    }

    return {
      responseText: null,
      interactionId: '',
      toolCalls: [],
      error: true,
    };
  }

  async returnToolResults(
    interactionId: string,
    results: { toolCallId: string; toolName: string; result: any }[],
  ): Promise<{
    responseText: string | null;
    toolCalls: any[];
    error?: boolean;
  }> {
    try {
      const input = results.map((r) => ({
        type: 'function_result',
        name: r.toolName,
        call_id: r.toolCallId,
        result: r.result,
      }));

      const interaction = await this.client.interactions.create({
        model: this.geminiModel,
        previous_interaction_id: interactionId,
        input: input as any,
        store: true,
      });

      const toolCalls: any[] = [];
      const steps = (interaction as any).steps || [];
      for (const step of steps) {
        if (step.type === 'function_call') {
          toolCalls.push(step);
        }
      }

      return {
        responseText: interaction.output_text || null,
        toolCalls,
      };
    } catch (err) {
      this.logger.error(
        `AI tool result failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return {
        responseText: null,
        toolCalls: [],
        error: true,
      };
    }
  }
}
