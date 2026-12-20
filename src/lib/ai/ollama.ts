const OLLAMA_URL = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";
const TEXT_MODEL = process.env.OLLAMA_TEXT_MODEL || "ornaos-ai";
const VISION_MODEL = process.env.OLLAMA_VISION_MODEL || "moondream:latest";

export interface OllamaHealth {
  reachable: boolean;
  baseUrl: string;
  models: string[];
  textModel: string;
  textModelReady: boolean;
  visionModel: string;
  visionModelReady: boolean;
  error?: string;
}

export async function checkOllamaHealth(): Promise<OllamaHealth> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        reachable: false,
        baseUrl: OLLAMA_URL,
        models: [],
        textModel: TEXT_MODEL,
        textModelReady: false,
        visionModel: VISION_MODEL,
        visionModelReady: false,
        error: `HTTP ${res.status}`,
      };
    }
    const json = (await res.json()) as { models?: Array<{ name: string }> };
    const models = (json.models ?? []).map((m) => m.name);
    const textBase = TEXT_MODEL.split(":")[0];
    const visionBase = VISION_MODEL.split(":")[0];
    return {
      reachable: true,
      baseUrl: OLLAMA_URL,
      models,
      textModel: TEXT_MODEL,
      textModelReady: models.some((m) => m === TEXT_MODEL || m.startsWith(textBase)),
      visionModel: VISION_MODEL,
      visionModelReady: models.some((m) => m === VISION_MODEL || m.startsWith(visionBase)),
    };
  } catch (err) {
    return {
      reachable: false,
      baseUrl: OLLAMA_URL,
      models: [],
      textModel: TEXT_MODEL,
      textModelReady: false,
      visionModel: VISION_MODEL,
      visionModelReady: false,
      error: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

export async function ollamaChat(
  messages: Array<{ role: "system" | "user" | "assistant"; content: string; images?: string[] }>,
  options?: { model?: string; json?: boolean; timeoutMs?: number }
): Promise<{ ok: boolean; content: string; model: string; error?: string }> {
  const model = options?.model || TEXT_MODEL;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? 45000);
    const res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        ...(options?.json ? { format: "json" } : {}),
        options: { temperature: 0.1 },
      }),
    });
    clearTimeout(timer);
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, content: "", model, error: `Ollama error ${res.status}: ${txt}` };
    }
    const data = (await res.json()) as { message?: { content?: string } };
    return { ok: true, content: data.message?.content ?? "", model };
  } catch (err) {
    return {
      ok: false,
      content: "",
      model,
      error: err instanceof Error ? err.message : "Ollama request failed",
    };
  }
}

export async function ollamaVision(
  imageBase64: string,
  prompt: string,
  model = VISION_MODEL
): Promise<{ ok: boolean; content: string; model: string; error?: string }> {
  return ollamaChat(
    [{ role: "user", content: prompt, images: [imageBase64] }],
    { model, json: true, timeoutMs: 60000 }
  );
}
