(() => {
  const ORIGIN = "https://www.sifuspesp.org.br";
  const SELECTOR_BLOCK = ".sprocket-features-content";
  const SELECTOR_TITLE = ".sprocket-features-title a";
  const SELECTOR_DESC = ".sprocket-features-desc";
  const seen = new Set();
  let collectTimer = null;

  const scheduleCollect = (delay = 800) => {
    clearTimeout(collectTimer);
    collectTimer = setTimeout(runCollect, delay);
  };

  const observer = new MutationObserver(() => {
    scheduleCollect();
  });

  function start() {
    observer.observe(document.documentElement || document.body, {
      childList: true,
      subtree: true,
    });
    runCollect(); // initial
    setTimeout(runCollect, 2000); // extra pass after 2s
  }

  function runCollect() {
    const items = collectItems();
    if (!items.length) return;
    chrome.runtime.sendMessage({ type: "ingest", items });
  }

  function collectItems() {
    const blocks = document.querySelectorAll(SELECTOR_BLOCK);
    const fresh = [];

    blocks.forEach((block) => {
      const titleLink = block.querySelector(SELECTOR_TITLE);
      const descEl = block.querySelector(SELECTOR_DESC);
      if (!titleLink || !descEl) return;

      const rawTitle = (titleLink.textContent || "").trim();
      const rawHref = titleLink.getAttribute("href") || "";
      const rawDesc = (descEl.textContent || descEl.innerText || "").trim();

      if (!rawTitle || !rawHref || !rawDesc) return;

      const url = toAbsoluteUrl(rawHref);
      const desc = cleanDesc(rawDesc);
      const key = `${url}__${desc.slice(0, 50)}`;

      if (!desc || seen.has(key)) return;

      seen.add(key);
      fresh.push({
        url,
        title: rawTitle,
        desc,
      });
    });

    return fresh;
  }

  function cleanDesc(text) {
    let cleaned = text.replace(/\u2026/g, "..."); // normalize ellipsis
    cleaned = cleaned.replace(/Read\s*More/gi, "");
    cleaned = cleaned.replace(/\s*\.\.\.\s*$/, "");
    return cleaned.trim();
  }

  function toAbsoluteUrl(href) {
    try {
      return new URL(href, ORIGIN).href;
    } catch (_e) {
      return href;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
