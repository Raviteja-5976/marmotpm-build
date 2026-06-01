import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";

// Define allowed providers
type AIProvider = "gemini" | "openai" | "claude" | "grok";

interface AIRequest {
  query: string;
  provider?: AIProvider;
  model?: string;
}

export async function POST(req: Request) {
  try {
    // Parse the JSON request body
    const body: AIRequest = await req.json();
    const { query, provider, model } = body;

    // Validate the query input
    if (!query || typeof query !== "string") {
      return NextResponse.json(
        { error: "Invalid request: 'query' is required and must be a string." },
        { status: 400 }
      );
    }

    // Determine the active provider (use request body override, or global .env config, defaulting to gemini)
    const activeProvider = (provider || process.env.ACTIVE_AI_PROVIDER || "gemini").toLowerCase() as AIProvider;

    // Handle provider operations
    switch (activeProvider) {
      case "gemini": {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
          return NextResponse.json(
            { error: "Configuration Error: GEMINI_API_KEY is not configured in the environment." },
            { status: 500 }
          );
        }

        const activeModel = model || process.env.GEMINI_MODEL || "gemini-2.5-flash";
        const ai = new GoogleGenAI({ apiKey });
        const response = await ai.models.generateContent({
          model: activeModel,
          contents: query,
        });

        return NextResponse.json({
          provider: "gemini",
          model: activeModel,
          response: response.text || "",
        });
      }

      case "openai": {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) {
          return NextResponse.json(
            { error: "Configuration Error: OPENAI_API_KEY is not configured in the environment." },
            { status: 500 }
          );
        }

        const activeModel = model || process.env.OPENAI_MODEL || "gpt-4o";
        const openai = new OpenAI({ apiKey });
        const response = await openai.chat.completions.create({
          model: activeModel,
          messages: [{ role: "user", content: query }],
        });

        return NextResponse.json({
          provider: "openai",
          model: activeModel,
          response: response.choices[0]?.message?.content || "",
        });
      }

      case "claude": {
        const apiKey = process.env.ANTHROPIC_API_KEY;
        if (!apiKey) {
          return NextResponse.json(
            { error: "Configuration Error: ANTHROPIC_API_KEY is not configured in the environment." },
            { status: 500 }
          );
        }

        const activeModel = model || process.env.CLAUDE_MODEL || "claude-3-5-sonnet-20241022";
        const anthropic = new Anthropic({ apiKey });
        const response = await anthropic.messages.create({
          model: activeModel,
          max_tokens: 1024,
          messages: [{ role: "user", content: query }],
        });

        const responseText = response.content[0]?.type === "text" ? response.content[0].text : "";

        return NextResponse.json({
          provider: "claude",
          model: activeModel,
          response: responseText,
        });
      }

      case "grok": {
        const apiKey = process.env.GROK_API_KEY;
        if (!apiKey) {
          return NextResponse.json(
            { error: "Configuration Error: GROK_API_KEY is not configured in the environment." },
            { status: 500 }
          );
        }

        const activeModel = model || process.env.GROK_MODEL || "grok-2-1212";
        // Grok has an OpenAI-compatible API, so we utilize the openai SDK pointing to x.ai's base URL.
        const grok = new OpenAI({
          apiKey,
          baseURL: "https://api.x.ai/v1",
        });

        const response = await grok.chat.completions.create({
          model: activeModel,
          messages: [{ role: "user", content: query }],
        });

        return NextResponse.json({
          provider: "grok",
          model: activeModel,
          response: response.choices[0]?.message?.content || "",
        });
      }

      default: {
        return NextResponse.json(
          { error: `Invalid provider: '${activeProvider}'. Must be one of: gemini, openai, claude, grok.` },
          { status: 400 }
        );
      }
    }
  } catch (error) {
    console.error("AI Provider Integration Error:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      {
        error: "An unexpected error occurred while processing the AI request.",
        details: errorMessage,
      },
      { status: 500 }
    );
  }
}
