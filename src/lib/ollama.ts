const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "qwen2.5:7b";

// Web版(Vercel等)にはローカルのOllamaが存在しないため、AI機能はWeb環境でのみ無効化する。
// 未設定(ローカル開発環境)の場合は常にfalse=有効のまま動作し、ローカル版の挙動は変更しない。
// Vercel側の環境変数でのみ"true"を設定する想定(.envには追加しない)。
export function isAiDisabled(): boolean {
  return process.env.AI_FEATURES_DISABLED === "true";
}

export interface OllamaChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function chatWithOllama(messages: OllamaChatMessage[]): Promise<string> {
  const res = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: OLLAMA_MODEL, messages, stream: false }),
  });

  if (!res.ok) {
    throw new Error(`Ollama request failed: ${res.status} ${await res.text()}`);
  }

  const data = await res.json();
  return data.message?.content ?? "";
}
