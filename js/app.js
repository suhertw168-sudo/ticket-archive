(() => {
  "use strict";

  const DRAFT_KEY = "concertTicketDrafts.v1";
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const PLACEHOLDER =
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a1f45"/><stop offset="1" stop-color="#e8476d"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><text x="150" y="170" font-size="80" text-anchor="middle">🎫</text></svg>`
    );

  const $ = (sel) => document.querySelector(sel);
  const state = { year: "all", query: "" };

  // ---------- data ----------
  const base = Array.isArray(window.CONCERTS) ? window.CONCERTS : [];

  function loadDrafts() {
    try { return JSON.parse(localStorage.getItem(DRAFT_KEY)) || []; }
    catch { return []; }
  }
  function saveDrafts(drafts) {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(drafts));
  }
  function allConcerts() {
    const drafts = loadDrafts().map((d) => ({ ...d, _draft: true }));
    return [...base, ...drafts].sort((a, b) =>
      (b.date + (b.time || "")).localeCompare(a.date + (a.time || ""))
    );
  }

  // ---------- helpers ----------
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function seatText(c) {
    return [c.area, c.row, c.seat].filter(Boolean).join(" · ");
  }
  function parseDate(d) {
    const [y, m, day] = (d || "").split("-").map(Number);
    return { y, m, day };
  }
  function weekday(d) {
    const dt = new Date(d + "T00:00:00");
    return isNaN(dt) ? "" : "日一二三四五六"[dt.getDay()];
  }
  function imgSrc(c, key) {
    return c[key] || "";
  }

  // ---------- render ----------
  function renderStats(list) {
    const artists = new Set(list.map((c) => c.artist)).size;
    const years = new Set(list.map((c) => parseDate(c.date).y)).size;
    const venues = new Set(list.map((c) => c.venue).filter(Boolean)).size;
    $("#stats").innerHTML = `
      <span class="stat"><b>${list.length}</b>場演唱會</span>
      <span class="stat"><b>${artists}</b>位歌手</span>
      <span class="stat"><b>${venues}</b>個場館</span>
      <span class="stat"><b>${years}</b>個年份</span>`;
  }

  function renderYears(list) {
    const years = [...new Set(list.map((c) => parseDate(c.date).y).filter(Boolean))].sort((a, b) => b - a);
    const chips = ["all", ...years]
      .map(
        (y) =>
          `<button class="year-chip" role="tab" data-year="${y}" aria-selected="${String(state.year) === String(y)}">${
            y === "all" ? "全部" : y
          }</button>`
      )
      .join("");
    $("#years").innerHTML = chips;
  }

  function renderTickets(list) {
    const q = state.query.trim().toLowerCase();
    const shown = list.filter((c) => {
      if (state.year !== "all" && String(parseDate(c.date).y) !== String(state.year)) return false;
      if (!q) return true;
      return [c.title, c.artist, c.venue, c.city, c.notes].some((v) => (v || "").toLowerCase().includes(q));
    });

    $("#tickets").innerHTML = shown
      .map((c) => {
        const { y, m, day } = parseDate(c.date);
        return `
        <button class="ticket" data-id="${esc(c.id)}" aria-label="${esc(c.artist)} ${esc(c.title)}，${esc(c.date)}">
          ${c._draft ? '<span class="badge-draft">草稿</span>' : ""}
          <img class="ticket-cover" src="${esc(imgSrc(c, "cover") || PLACEHOLDER)}" alt="" loading="lazy"
               onerror="this.onerror=null;this.src='${PLACEHOLDER}'" />
          <div class="ticket-main">
            <p class="ticket-artist">${esc(c.artist)}</p>
            <h3 class="ticket-title">${esc(c.title)}</h3>
            <p class="ticket-venue">📍 ${esc(c.venue || "—")}${c.city ? "・" + esc(c.city) : ""}</p>
            ${c.time ? `<p class="ticket-venue">🕖 ${esc(c.time)}</p>` : ""}
          </div>
          <div class="ticket-stub">
            <span class="stub-month">${MONTHS[(m || 1) - 1]} ${y || ""}</span>
            <span class="stub-date">${String(day || "").padStart(2, "0")}</span>
            ${seatText(c) ? `<span class="stub-seat">${esc(c.area || c.seat || c.row)}</span>` : ""}
          </div>
        </button>`;
      })
      .join("");

    $("#empty").hidden = shown.length > 0;
  }

  function renderDraftBar() {
    const n = loadDrafts().length;
    $("#draftBar").hidden = n === 0;
    $("#draftText").textContent = `有 ${n} 張票券是草稿，只存在這個瀏覽器中。匯出後放進專案資料夾並推上 GitHub 才會永久保存。`;
  }

  function render() {
    const list = allConcerts();
    renderStats(list);
    renderYears(list);
    renderTickets(list);
    renderDraftBar();
  }

  // ---------- detail ----------
  function openDetail(id) {
    const c = allConcerts().find((x) => x.id === id);
    if (!c) return;
    const { y, m, day } = parseDate(c.date);
    const seatmap = imgSrc(c, "seatmap");
    $("#detailBody").innerHTML = `
      <div class="detail-hero">
        <img src="${esc(imgSrc(c, "cover") || PLACEHOLDER)}" alt="${esc(c.title)} 封面"
             onerror="this.onerror=null;this.src='${PLACEHOLDER}'" />
        <div class="detail-info">
          <p class="ticket-artist">${esc(c.artist)}</p>
          <h2>${esc(c.title)}</h2>
          <dl class="detail-list">
            <dt>日期</dt><dd>${y} 年 ${m} 月 ${day} 日（${weekday(c.date)}）${c.time ? " " + esc(c.time) : ""}</dd>
            <dt>場館</dt><dd>${esc(c.venue || "—")}${c.city ? "・" + esc(c.city) : ""}</dd>
            <dt>座位</dt><dd><span class="seat-big">${esc(seatText(c) || "未填寫")}</span></dd>
            ${c.price ? `<dt>票價</dt><dd>NT$ ${Number(c.price).toLocaleString()}</dd>` : ""}
          </dl>
          ${c.notes ? `<p class="detail-notes">${esc(c.notes)}</p>` : ""}
        </div>
      </div>
      ${
        seatmap
          ? `<div class="detail-seatmap">
              <h3>座位圖</h3>
              <img src="${esc(seatmap)}" alt="${esc(c.title)} 座位圖" />
              <p><a href="${esc(seatmap)}" target="_blank" rel="noopener">在新分頁開啟原圖 ↗</a></p>
            </div>`
          : ""
      }
      ${c._draft ? `<div class="detail-actions"><button class="btn btn-ghost" style="color:var(--ink)" data-delete="${esc(c.id)}">刪除這張草稿</button></div>` : ""}`;
    $("#detail").showModal();
  }

  // ---------- add form ----------
  async function resizeImage(file, maxSize) {
    if (!file || !file.size) return "";
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = url;
      });
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.85);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function makeId(date) {
    return `${date}-${Math.random().toString(36).slice(2, 7)}`;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const fd = new FormData(form);
    const entry = {
      id: makeId(fd.get("date")),
      title: fd.get("title").trim(),
      artist: fd.get("artist").trim(),
      date: fd.get("date"),
      time: fd.get("time") || "",
      venue: fd.get("venue").trim(),
      city: fd.get("city").trim(),
      area: fd.get("area").trim(),
      row: fd.get("row").trim(),
      seat: fd.get("seat").trim(),
      price: fd.get("price") ? Number(fd.get("price")) : null,
      cover: await resizeImage(fd.get("cover"), 1200),
      seatmap: await resizeImage(fd.get("seatmap"), 1800),
      notes: fd.get("notes").trim(),
    };
    const drafts = loadDrafts();
    drafts.push(entry);
    try {
      saveDrafts(drafts);
    } catch {
      alert("瀏覽器儲存空間不足，請先「匯出」並清除草稿，再繼續新增。");
      return;
    }
    form.reset();
    form.querySelectorAll(".preview").forEach((p) => (p.hidden = true));
    $("#addDialog").close();
    render();
  }

  // ---------- export ----------
  function download(name, href) {
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function exportAll() {
    const drafts = loadDrafts();
    const files = [];
    const converted = drafts.map((d) => {
      const out = { ...d };
      if (d.cover && d.cover.startsWith("data:")) {
        const name = `${d.id}-cover.jpg`;
        files.push({ name, data: d.cover, folder: "images/covers" });
        out.cover = `images/covers/${name}`;
      }
      if (d.seatmap && d.seatmap.startsWith("data:")) {
        const name = `${d.id}-seatmap.jpg`;
        files.push({ name, data: d.seatmap, folder: "images/seatmaps" });
        out.seatmap = `images/seatmaps/${name}`;
      }
      return out;
    });

    const merged = [...base, ...converted].sort((a, b) => b.date.localeCompare(a.date));
    const js =
      `/*\n * 演唱會票券資料（由網站「匯出」自動產生於 ${new Date().toLocaleString()}）\n` +
      ` * 圖片放在 images/covers 與 images/seatmaps。\n */\n` +
      `window.CONCERTS = ${JSON.stringify(merged, null, 2)};\n`;
    const blobUrl = URL.createObjectURL(new Blob([js], { type: "text/javascript" }));
    download("concerts.js", blobUrl);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

    files.forEach((f, i) => setTimeout(() => download(f.name, f.data), 400 * (i + 1)));

    const lines = files.map((f) => `• ${f.name} → ${f.folder}/`).join("\n");
    alert(
      `已下載：\n• concerts.js → data/（取代舊檔）\n${lines}\n\n` +
        `把檔案放到對應資料夾後，推上 GitHub，再回來按「清除草稿」即可。\n` +
        `（若瀏覽器詢問是否允許下載多個檔案，請選允許）`
    );
  }

  // ---------- events ----------
  $("#search").addEventListener("input", (e) => {
    state.query = e.target.value;
    renderTickets(allConcerts());
  });

  $("#years").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-year]");
    if (!chip) return;
    state.year = chip.dataset.year;
    render();
  });

  $("#tickets").addEventListener("click", (e) => {
    const t = e.target.closest(".ticket");
    if (t) openDetail(t.dataset.id);
  });

  $("#btnAdd").addEventListener("click", () => $("#addDialog").showModal());
  $("#addForm").addEventListener("submit", handleSubmit);
  $("#addForm").addEventListener("change", async (e) => {
    if (e.target.type !== "file") return;
    const p = document.querySelector(`[data-preview="${e.target.name}"]`);
    const file = e.target.files[0];
    if (file) {
      p.src = URL.createObjectURL(file);
      p.hidden = false;
    } else p.hidden = true;
  });

  $("#btnExport").addEventListener("click", exportAll);
  $("#btnClearDrafts").addEventListener("click", () => {
    if (confirm("確定要清除所有草稿嗎？請先確認已經匯出並放進專案資料夾。")) {
      localStorage.removeItem(DRAFT_KEY);
      render();
    }
  });

  document.querySelectorAll("dialog").forEach((dlg) => {
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg || e.target.closest("[data-close]")) dlg.close();
      const del = e.target.closest("[data-delete]");
      if (del && confirm("確定刪除這張草稿？")) {
        saveDrafts(loadDrafts().filter((d) => d.id !== del.dataset.delete));
        dlg.close();
        render();
      }
    });
  });

  render();
})();
