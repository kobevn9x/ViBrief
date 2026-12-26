// Đọc nội dung trang qua chrome.scripting (dùng chung cho side panel, popup và background)
import "./core.js"; // script cổ điển, gán globalThis.__tldrviCore

export const RESTRICTED = /^(chrome|edge|about|chrome-extension|devtools|view-source):|^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)/i;

export function canAccess(tab) {
  return tab?.url && !RESTRICTED.test(tab.url) && !/\.pdf($|[?#])/i.test(tab.url);
}

// Đoạn bôi đen dài hơn ngần này ký tự (đã gộp khoảng trắng) thì chỉ tóm tắt đoạn đó.
// Giá trị duy nhất nằm trong lib/core.js (content/fab.js đọc cùng nguồn).
export const MIN_SELECTION = globalThis.__tldrviCore.MIN_SELECTION;

/** Đoạn đang bôi đen trên trang; "" nếu không có. Nhanh: không đọc cả trang. */
export async function getSelectionText(tabId, { allFrames = false } = {}) {
  const results = await chrome.scripting.executeScript({
    target: { tabId, allFrames },
    func: () => String(getSelection() || "").trim()
  });
  // allFrames (Hỏi đáp): thư/ticket có thể nằm trong iframe → lấy đoạn chọn dài nhất của các khung
  return results.map((r) => r?.result || "").sort((a, b) => b.length - a.length)[0] || "";
}

/** Đoạn chọn đủ dài để tóm tắt riêng (đếm sau khi gộp khoảng trắng). */
export const isLongSelection = (text) => (text || "").replace(/\s+/g, " ").trim().length > MIN_SELECTION;

// Chạy trong trang (phải tự đủ, không dùng biến bên ngoài).
// Thứ tự: <article>/<main> duy nhất (bỏ qua Readability, nhanh) → Readability → body.innerText.
// Readability chưa được nạp thì trả { needReadability: true } để bên gọi nạp rồi chạy lại.
function pageExtractor() {
  const t0 = performance.now();
  const done = (text, method) => ({
    title: document.title,
    url: location.href,
    text,
    fromSelection: false,
    method,
    pageMs: Math.round(performance.now() - t0)
  });

  const only = (list) => (list.length === 1 ? list[0] : null);
  const main = only(document.querySelectorAll("article")) || only(document.querySelectorAll('main, [role="main"]'));
  if (main) {
    const text = main.innerText || "";
    if (text.length >= 1000) {
      let linkChars = 0;
      for (const a of main.querySelectorAll("a")) linkChars += (a.innerText || "").length;
      if (linkChars / text.length < 0.25) return done(text, "article");
    }
  }

  // eslint-disable-next-line no-undef
  if (typeof Readability === "undefined") return { needReadability: true };
  let text = "";
  try {
    // eslint-disable-next-line no-undef
    text = new Readability(document.cloneNode(true), { charThreshold: 300 }).parse()?.textContent || "";
  } catch { /* ignore */ }
  if (text.trim().length >= 400) return done(text, "readability");
  return done(document.body?.innerText || "", "body");
}

/** Đọc cả trang (đoạn bôi đen do getSelectionText xử lý riêng).
 * @returns {Promise<{title,url,text,fromSelection,method:"article"|"readability"|"body",pageMs}>} */
export async function extractPage(tabId) {
  const run = async () => (await chrome.scripting.executeScript({ target: { tabId }, func: pageExtractor }))[0].result;
  let res = await run();
  if (res?.needReadability) {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["lib/Readability.js"] });
    res = await run();
  }
  return res;
}

/** Toàn bộ chữ đang hiển thị của trang, kể cả iframe (Hỏi đáp: không lược như bản tóm tắt, giữ bình luận, sidebar, ticket trong khung). */
export async function readChatPage(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: () => ({ title: document.title, url: location.href, text: document.body?.innerText || "", shown: innerWidth > 50 && innerHeight > 50 })
  });
  const main = results.find((r) => r.frameId === 0)?.result;
  if (!main) return null;
  // khung ẩn / tí hon (theo dõi, quảng cáo) và khung gần như không có chữ thì bỏ
  const frames = results.filter((r) => r.frameId !== 0 && r.result?.shown && r.result.text.length >= 200).map((r) => `[embedded frame]\n${r.result.text}`);
  // không dùng normalizeText của bản tóm tắt: nó bỏ dòng ngắn lặp lại (vd. giá trị trong bảng)
  const text = [main.text, ...frames].join("\n\n").replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return { title: main.title, url: main.url, text };
}
