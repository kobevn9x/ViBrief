// Cài đặt mặc định + đọc/ghi chrome.storage.local
export const DEFAULTS = {
  provider: "openrouter", // openrouter | openai | anthropic | gemini | compat
  apiKeys: { openrouter: "", openai: "", anthropic: "", gemini: "", compat: "" },
  models: {
    openrouter: "", // để trống = tự chọn model miễn phí lúc chạy
    openai: "gpt-6-luna",
    anthropic: "claude-haiku-5-5",
    gemini: "gemini-3.6-flash",
    compat: "llama3.1"
  },
  compatBaseUrl: "http://localhost:11434/v1",
  summaryLang: "bi", // bi (song ngữ Việt + Anh) | vi | en | auto (theo ngôn ngữ trang)
  summaryLength: "medium", // short | medium | long
  autoSummarize: false,
  translateEngine: "google", // google (miễn phí) | llm
  translateDirection: "auto", // auto | en2vi | vi2en
  theme: "default", // default | pink
  showFab: true, // hiện nút tóm tắt nổi trên trang
  replyStyle: "", // (không còn dùng từ v1.3.12: thẻ "Viết phản hồi" không nhớ nội dung lần trước; giữ để không vỡ cài đặt cũ)
  // cá nhân hoá AI (tab Cài đặt → Cá nhân hoá AI); gửi kèm mỗi lần tóm tắt / hỏi đáp (lib/personal.js)
  reasoningEffort: "medium", // none | low | medium | high – mức suy luận cho tóm tắt + hỏi đáp (dịch luôn "none")
  customPrompt: "", // hướng dẫn chung của người dùng (tóm tắt + hỏi đáp)
  emailRules: "", // quy tắc viết email / phản hồi
  memory: "", // thông tin về người dùng: tên, chức vụ, chữ ký, xưng hô…
  emailExamples: [] // email người dùng ưng ý (nút "Lưu làm mẫu" trong Hỏi đáp), tối đa 3
};

export async function getSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  const s = structuredClone(DEFAULTS);
  if (settings) {
    Object.assign(s, settings);
    s.apiKeys = { ...DEFAULTS.apiKeys, ...(settings.apiKeys || {}) };
    s.models = { ...DEFAULTS.models, ...(settings.models || {}) };
  }
  return s;
}

export async function saveSettings(patch) {
  const cur = await getSettings();
  const next = { ...cur, ...patch };
  if (patch.apiKeys) next.apiKeys = { ...cur.apiKeys, ...patch.apiKeys };
  if (patch.models) next.models = { ...cur.models, ...patch.models };
  await chrome.storage.local.set({ settings: next });
  return next;
}

export function hasLLMKey(s) {
  if (s.provider === "compat") return Boolean(s.compatBaseUrl);
  return Boolean(s.apiKeys[s.provider]);
}

export const PROVIDER_LABELS = {
  openrouter: "OpenRouter (model miễn phí)",
  openai: "OpenAI",
  anthropic: "Anthropic (Claude)",
  gemini: "Google Gemini",
  compat: "OpenAI-compatible (Ollama, LM Studio…)"
};
