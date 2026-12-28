import { ApiError, GoogleGenAI } from "@google/genai";
import { liveApiVersion, liveConfig, liveModel } from "../../../voice/config";
import { isAllowedLiveTokenOrigin } from "./origin";

export const runtime = "nodejs";

const minute = 60_000;

function reply(status: number, data: Record<string, unknown>, retryAfter?: number) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (retryAfter !== undefined) headers.set("Retry-After", String(retryAfter));
  return Response.json(data, { status, headers });
}

export async function POST(request: Request) {
  if (!isAllowedLiveTokenOrigin(request)) {
    return reply(403, { error: "This origin is not allowed to start a voice session." });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return reply(503, { error: "Set GEMINI_API_KEY in .env.local and restart the server." });
  }

  const now = Date.now();

  try {
    const client = new GoogleGenAI({
      apiKey,
      vertexai: false,
      httpOptions: { apiVersion: liveApiVersion, timeout: 12_000 },
    });
    const token = await client.authTokens.create({
      config: {
        uses: 1,
        newSessionExpireTime: new Date(now + minute).toISOString(),
        expireTime: new Date(now + 10 * minute).toISOString(),
        liveConnectConstraints: { model: liveModel, config: liveConfig },
      },
    });
    if (!token.name?.startsWith("auth_tokens/")) {
      return reply(502, { error: "Gemini did not return a usable session token." });
    }
    return reply(200, { token: token.name });
  } catch (error) {
    const status = error instanceof ApiError ? error.status : undefined;
    if (status === 429) {
      return reply(429, { error: "Gemini has reached its usage limit. Check the project quota or try again later." }, 60);
    }
    if (status === 401 || status === 403) {
      return reply(502, { error: "Gemini rejected the server credentials or project access." });
    }
    return reply(502, { error: "Could not create a Gemini Live session. Check the server connection and try again." });
  }
}
