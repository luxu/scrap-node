import express from "express";
import cors from "cors";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 8787;

const dbPath = path.join(__dirname, "news.sqlite");
const db = new Database(dbPath);

db.pragma("journal_mode = WAL");
db.prepare(
  `
  CREATE TABLE IF NOT EXISTS news (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    desc TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )
`
).run();

const insertStmt = db.prepare(
  "INSERT OR IGNORE INTO news (url, title, desc, created_at) VALUES (?, ?, ?, ?)"
);
const listStmt = db.prepare(
  "SELECT id, url, title, desc, created_at FROM news ORDER BY created_at DESC LIMIT 500"
);
const clearStmt = db.prepare("DELETE FROM news");

app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/ingest", (req, res) => {
  try {
    const { url, title, desc } = req.body || {};
    if (
      typeof url !== "string" ||
      typeof title !== "string" ||
      typeof desc !== "string"
    ) {
      return res.status(400).json({ ok: false, error: "Invalid payload" });
    }

    const cleaned = {
      url: url.trim(),
      title: title.trim(),
      desc: desc.trim(),
    };

    if (!cleaned.url || !cleaned.title || !cleaned.desc) {
      return res.status(400).json({ ok: false, error: "Missing fields" });
    }

    const now = Date.now();
    const result = insertStmt.run(cleaned.url, cleaned.title, cleaned.desc, now);
    res.json({ ok: true, inserted: result.changes > 0 });
  } catch (err) {
    console.error("Ingest error", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

app.get("/api/news", (_req, res) => {
  try {
    const rows = listStmt.all();
    res.json(rows);
  } catch (err) {
    console.error("List error", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

app.get("/", (_req, res) => {
  try {
    const rows = listStmt.all();
    const html = renderPage(rows);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(html);
  } catch (err) {
    console.error("Render error", err);
    res.status(500).send("Server error");
  }
});

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});

function renderPage(rows) {
  const items = rows
    .map((row) => {
      const date = new Date(row.created_at).toLocaleString();
      const desc = escapeHtml(row.desc);
      const title = escapeHtml(row.title);
      const url = escapeHtml(row.url);
      return `
        <tr>
          <td><a href="${url}" target="_blank" rel="noopener noreferrer">${title}</a></td>
          <td>${desc}</td>
          <td>${date}</td>
        </tr>
      `;
    })
    .join("");

  return `<!DOCTYPE html>
  <html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <title>Notícias capturadas</title>
    <style>
      body { font-family: Arial, sans-serif; margin: 20px; background: #f5f5f5; }
      h1 { margin-bottom: 0.2em; }
      table { width: 100%; border-collapse: collapse; background: white; }
      th, td { padding: 8px 10px; border-bottom: 1px solid #ddd; vertical-align: top; }
      th { text-align: left; background: #fafafa; }
      tr:hover { background: #f0f7ff; }
      .actions { margin: 12px 0; display: flex; gap: 10px; align-items: center; }
      button { padding: 8px 12px; cursor: pointer; }
      .meta { color: #666; font-size: 14px; }
    </style>
  </head>
  <body>
    <h1>Notícias capturadas</h1>
    <div class="actions">
      <button onclick="reload()">Atualizar</button>
      <a href="/api/news" target="_blank" rel="noopener noreferrer">Ver JSON</a>
      <span class="meta">Máx 500 itens</span>
      <button onclick="clearNews()" style="margin-left:auto;">Limpar notícias</button>
    </div>
    <table>
      <thead>
        <tr>
          <th>Título</th>
          <th>Descrição</th>
          <th>Data</th>
        </tr>
      </thead>
      <tbody id="body">${items || "<tr><td colspan='3'>Nenhum item</td></tr>"}</tbody>
    </table>
    <script>
      async function reload() {
        try {
          const res = await fetch('/api/news');
          const data = await res.json();
          const body = document.getElementById('body');
          body.innerHTML = data.map(row => {
            const date = new Date(row.created_at).toLocaleString();
            const safeTitle = escapeHtml(row.title);
            const safeDesc = escapeHtml(row.desc);
            const safeUrl = escapeHtml(row.url);
            return \`
              <tr>
                <td><a href="\${safeUrl}" target="_blank" rel="noopener noreferrer">\${safeTitle}</a></td>
                <td>\${safeDesc}</td>
                <td>\${date}</td>
              </tr>
            \`;
          }).join('') || "<tr><td colspan='3'>Nenhum item</td></tr>";
        } catch (err) {
          alert('Erro ao carregar');
        }
      }
      async function clearNews() {
        if (!confirm('Deseja limpar todas as notícias?')) return;
        try {
          const res = await fetch('/api/news', { method: 'DELETE' });
          const data = await res.json();
          if (data.ok) {
            await reload();
          } else {
            alert('Erro ao limpar: ' + (data.error || 'desconhecido'));
          }
        } catch (_err) {
          alert('Erro ao limpar');
        }
      }
      function escapeHtml(value) {
        return value.replace(/[&<>"']/g, ch => ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;'
        }[ch] || ch));
      }
    </script>
  </body>
  </html>`;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return ch;
    }
  });
}

app.delete("/api/news", (_req, res) => {
  try {
    const result = clearStmt.run();
    res.json({ ok: true, deleted: result.changes });
  } catch (err) {
    console.error("Clear error", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});
