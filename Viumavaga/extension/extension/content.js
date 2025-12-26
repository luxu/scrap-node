(() => {
  // 1. Definições de Origem e Seletores para o viumavaga.tech
  const ORIGIN = "https://viumavaga.com.br/conecta/";
  
  // Seletores comuns para sites baseados em Webflow/Framer (como parece ser o caso)
  // Nota: Estes seletores podem precisar de ajuste fino se o site mudar as classes
  const SELECTOR_BLOCK = "article, .vaga-card, .post-card"; // Blocos principais
  const SELECTOR_TITLE = "h2, h3, .title"; // Onde geralmente está o cargo/título
  const SELECTOR_LINK  = "a"; // O link para a vaga
  const SELECTOR_DESC  = "p, .description"; // O resumo ou descrição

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
    runCollect();
    setTimeout(runCollect, 2000); 
  }

  function runCollect() {
    const items = collectItems();
    if (!items.length) return;
    
    console.log("Itens coletados:", items);
    // Se estiver em uma extensão:
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: "ingest", items });
    }
  }

  function collectItems() {
    const blocks = document.querySelectorAll(SELECTOR_BLOCK);
    const fresh = [];

    blocks.forEach((block) => {
      const titleEl = block.querySelector(SELECTOR_TITLE);
      const linkEl = block.querySelector(SELECTOR_LINK) || (block.tagName === 'A' ? block : null);
      const descEl = block.querySelector(SELECTOR_DESC);
      
      if (!titleEl || !linkEl) return;

      const rawTitle = (titleEl.textContent || "").trim();
      const rawHref = linkEl.getAttribute("href") || "";
      const rawDesc = descEl ? (descEl.textContent || "").trim() : "Sem descrição";

      if (!rawTitle || !rawHref) return;

      const url = toAbsoluteUrl(rawHref);
      const desc = cleanDesc(rawDesc);
      const key = `${url}__${rawTitle}`; // Chave única para evitar duplicados

      if (seen.has(key)) return;

      seen.add(key);
      fresh.push({ url, title: rawTitle, desc });
    });

    return fresh;
  }

  function cleanDesc(text) {
    return text.replace(/\s+/g, " ").trim();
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