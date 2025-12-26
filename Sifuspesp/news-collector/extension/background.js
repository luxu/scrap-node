const INGEST_URL = "http://localhost:8787/ingest";

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message && message.type === "ingest" && Array.isArray(message.items)) {
    handleIngest(message.items)
      .then((results) => sendResponse({ ok: true, results }))
      .catch((err) => {
        console.error("Ingest failed", err);
        sendResponse({ ok: false, error: err?.message || "Unknown error" });
      });
    return true; // keep channel open for async response
  }
  return undefined;
});

async function handleIngest(items) {
  const results = [];
  for (const item of items) {
    try {
      const res = await fetch(INGEST_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(item),
      });
      const data = await res.json();
      results.push({ ok: res.ok, status: res.status, data });
    } catch (err) {
      results.push({ ok: false, error: err?.message || "fetch error" });
    }
  }
  return results;
}
