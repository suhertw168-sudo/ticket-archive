(() => {
  "use strict";

  const DRAFT_KEY = "concertTicketDrafts.v1";
  const GH_KEY = "ticketArchive.github.v1";
  const DATA_PATH = "data/concerts.js";
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const PLACEHOLDER =
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a1f45"/><stop offset="1" stop-color="#e8476d"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><text x="150" y="170" font-size="80" text-anchor="middle">🎫</text></svg>`
    );

  const $ = (sel) => document.querySelector(sel);
  const state = { year: "all", query: "", editing: null };

  // ---------- data ----------
  let base = Array.isArray(window.CONCERTS) ? window.CONCERTS : [];

  function loadDrafts() {
    try { return JSON.parse(localStorage.getItem(DRAFT_KEY)) || []; }
    catch { return []; }
  }
  function saveDrafts(drafts) {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(drafts));
  }
  const byDateDesc = (a, b) => (b.date + (b.time || "")).localeCompare(a.date + (a.time || ""));
  function allConcerts() {
    const drafts = loadDrafts().map((d) => ({ ...d, _draft: true }));
    return [...base, ...drafts].sort(byDateDesc);
  }

  // ---------- helpers ----------
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // 純數字自動加上單位：18 → 18 排；舊資料「12 排」、「站區」維持原樣
  function withUnit(v, unit) {
    const s = String(v ?? "").trim();
    return /^\d+$/.test(s) ? `${s} ${unit}` : s;
  }
  // 反過來：表單編輯時把「12 排」還原成「12」
  function stripUnit(v, unit) {
    const s = String(v ?? "").trim();
    const m = s.match(new RegExp(`^(\\d+)\\s*${unit}$`));
    return m ? m[1] : s;
  }
  function seatText(c) {
    return [c.area, withUnit(c.row, "排"), withUnit(c.seat, "號")].filter(Boolean).join(" · ");
  }
  function parseDate(d) {
    const [y, m, day] = (d || "").split("-").map(Number);
    return { y, m, day };
  }
  function weekday(d) {
    const dt = new Date(d + "T00:00:00");
    return isNaN(dt) ? "" : "日一二三四五六"[dt.getDay()];
  }

  let toastTimer;
  function toast(msg, ms = 4000) {
    const t = $("#toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    if (ms) toastTimer = setTimeout(() => (t.hidden = true), ms);
  }

  // ---------- GitHub ----------
  function ghDefaults() {
    const m = location.hostname.match(/^([^.]+)\.github\.io$/i);
    const first = location.pathname.split("/").filter(Boolean)[0];
    return {
      owner: m ? m[1] : "",
      repo: m && first && !first.includes(".") ? first : "ticket-archive",
      branch: "main",
      token: "",
    };
  }
  function ghConfig() {
    try {
      const c = JSON.parse(localStorage.getItem(GH_KEY));
      return c && c.token && c.owner && c.repo ? c : null;
    } catch { return null; }
  }
  const connected = () => !!ghConfig();

  async function gh(path, opts = {}, cfg = ghConfig()) {
    const res = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}${path}`, {
      cache: "no-store",
      ...opts,
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
      },
    });
    if (!res.ok) {
      let detail = "";
      try { detail = (await res.json()).message || ""; } catch {}
      const err = new Error(ghErrorText(res.status, detail));
      err.status = res.status;
      throw err;
    }
    return res.status === 204 ? null : res.json();
  }

  function ghErrorText(status, detail) {
    if (status === 401) return "權杖無效或已過期，請到 ⚙ 重新設定。";
    if (status === 403) return "權杖沒有寫入權限，請確認 Contents 設為 Read and write。";
    if (status === 404) return "找不到專案或分支，請確認帳號、專案名稱、分支，以及權杖有選到這個專案。";
    if (status === 409 || status === 422) return "GitHub 上的資料剛好被更新了，請再按一次。";
    return `GitHub 錯誤（${status}）${detail ? "：" + detail : ""}`;
  }

  function b64ToUtf8(b64) {
    const bin = atob(b64.replace(/\s/g, ""));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  }

  function parseConcertsJs(text) {
    const at = text.indexOf("window.CONCERTS");
    const start = text.indexOf("[", at);
    const end = text.lastIndexOf("]");
    if (at < 0 || start < 0 || end < start) throw new Error("data/concerts.js 格式無法辨識。");
    return JSON.parse(text.slice(start, end + 1));
  }

  function buildConcertsJs(list) {
    return (
      `/*\n * 演唱會票券資料（最後更新：${new Date().toLocaleString()}）\n` +
      ` * 圖片放在 images/covers 與 images/seatmaps。\n */\n` +
      `window.CONCERTS = ${JSON.stringify([...list].sort(byDateDesc), null, 2)};\n`
    );
  }

  async function readRemote(cfg = ghConfig()) {
    const ref = await gh(`/git/ref/heads/${encodeURIComponent(cfg.branch)}`, {}, cfg);
    const headSha = ref.object.sha;
    const file = await gh(`/contents/${DATA_PATH}?ref=${headSha}`, {}, cfg);
    return { headSha, list: parseConcertsJs(b64ToUtf8(file.content)) };
  }

  /**
   * 以「一個 commit」更新 GitHub：
   * mutate(list) 回傳 { list, add: [{path, base64}], remove: [path] }
   */
  async function commit(message, mutate) {
    const cfg = ghConfig();
    const { headSha, list } = await readRemote(cfg);
    const head = await gh(`/git/commits/${headSha}`);
    const { list: next, add = [], remove = [] } = await mutate(list);

    const tree = [];
    for (const f of add) {
      const blob = await gh(`/git/blobs`, { method: "POST", body: JSON.stringify({ content: f.base64, encoding: "base64" }) });
      tree.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
    }
    if (remove.length) {
      const existing = await gh(`/git/trees/${head.tree.sha}?recursive=1`);
      const paths = new Set(existing.tree.map((t) => t.path));
      remove.filter((p) => paths.has(p)).forEach((p) => tree.push({ path: p, mode: "100644", type: "blob", sha: null }));
    }
    tree.push({ path: DATA_PATH, mode: "100644", type: "blob", content: buildConcertsJs(next) });

    const newTree = await gh(`/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: head.tree.sha, tree }) });
    const newCommit = await gh(`/git/commits`, {
      method: "POST",
      body: JSON.stringify({ message, tree: newTree.sha, parents: [headSha] }),
    });
    await gh(`/git/refs/heads/${encodeURIComponent(cfg.branch)}`, {
      method: "PATCH",
      body: JSON.stringify({ sha: newCommit.sha }),
    });
    base = next;
    return next;
  }

  // 草稿（圖片為 data URL）→ 正式資料與要上傳的圖片
  function materialize(entry) {
    const out = { ...entry };
    delete out._draft;
    const add = [];
    for (const [key, folder] of [["cover", "covers"], ["seatmap", "seatmaps"]]) {
      const v = entry[key];
      if (v && v.startsWith("data:")) {
        const path = `images/${folder}/${entry.id}-${key}.jpg`;
        add.push({ path, base64: v.slice(v.indexOf(",") + 1) });
        out[key] = path;
      }
    }
    return { entry: out, add };
  }

  async function refreshFromGitHub() {
    if (!connected()) return;
    try {
      base = (await readRemote()).list;
      render();
    } catch (e) {
      if (e.status === 401 || e.status === 403 || e.status === 404) toast(e.message, 8000);
    }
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
    $("#years").innerHTML = ["all", ...years]
      .map(
        (y) =>
          `<button class="year-chip" role="tab" data-year="${y}" aria-selected="${String(state.year) === String(y)}">${
            y === "all" ? "全部" : y
          }</button>`
      )
      .join("");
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
          <img class="ticket-cover" src="${esc(c.cover || PLACEHOLDER)}" alt="" loading="lazy"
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
            ${seatText(c) ? `<span class="stub-seat">${esc(c.area || withUnit(c.row, "排") || withUnit(c.seat, "號"))}</span>` : ""}
          </div>
        </button>`;
      })
      .join("");

    $("#empty").hidden = shown.length > 0;
  }

  function renderDraftBar() {
    const n = loadDrafts().length;
    $("#draftBar").hidden = n === 0;
    $("#btnUploadDrafts").hidden = !connected();
    $("#draftText").textContent = connected()
      ? `有 ${n} 張票券是草稿，還沒上傳到 GitHub。`
      : `有 ${n} 張票券是草稿，只存在這個瀏覽器中。按 ⚙ 連線 GitHub 就能直接上傳，或用「匯出」手動上傳。`;
  }

  function renderConnection() {
    const on = connected();
    $("#btnSettings").classList.toggle("is-on", on);
    $("#btnSettings").title = on ? "已連線 GitHub（點擊修改）" : "GitHub 連線設定";
    $("#btnSubmit").textContent = on ? "上傳到 GitHub" : "儲存草稿";
    $("#addHint").innerHTML = on
      ? "按下後會直接存進你的 GitHub 專案，約 1～2 分鐘後所有裝置都看得到。"
      : "尚未連線 GitHub，會先以「草稿」存在這個瀏覽器。按右上角 ⚙ 連線後，就能直接從手機上傳。";
  }

  function render() {
    const list = allConcerts();
    renderStats(list);
    renderYears(list);
    renderTickets(list);
    renderDraftBar();
    renderConnection();
  }

  // ---------- detail ----------
  function openDetail(id) {
    const c = allConcerts().find((x) => x.id === id);
    if (!c) return;
    const { y, m, day } = parseDate(c.date);
    const canDelete = c._draft || connected();
    $("#detailBody").innerHTML = `
      <div class="detail-hero">
        <img src="${esc(c.cover || PLACEHOLDER)}" alt="${esc(c.title)} 封面"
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
        c.seatmap
          ? `<div class="detail-seatmap">
              <h3>座位圖</h3>
              <img src="${esc(c.seatmap)}" alt="${esc(c.title)} 座位圖" />
              <p><a href="${esc(c.seatmap)}" target="_blank" rel="noopener">在新分頁開啟原圖 ↗</a></p>
            </div>`
          : ""
      }
      ${
        canDelete
          ? `<div class="detail-actions">
              <button class="btn btn-edit" data-edit="${esc(c.id)}">✏️ 編輯</button>
              <button class="btn btn-danger" data-delete="${esc(c.id)}" data-draft="${c._draft ? 1 : ""}">${
                c._draft ? "刪除這張草稿" : "從 GitHub 刪除這場"
              }</button>
            </div>`
          : ""
      }`;
    $("#detail").showModal();
  }

  async function deleteEntry(id, isDraft, btn) {
    if (isDraft) {
      if (!confirm("確定刪除這張草稿？")) return false;
      saveDrafts(loadDrafts().filter((d) => d.id !== id));
      return true;
    }
    const c = base.find((x) => x.id === id);
    if (!c || !confirm(`確定要從 GitHub 刪除「${c.title}」？封面圖與座位圖也會一起刪除。`)) return false;
    btn.disabled = true;
    btn.textContent = "刪除中…";
    try {
      await commit(`刪除：${c.artist} ${c.title}`, (list) => {
        const target = list.find((x) => x.id === id);
        const remove = target ? [target.cover, target.seatmap].filter((p) => p && p.startsWith("images/")) : [];
        return { list: list.filter((x) => x.id !== id), remove };
      });
      toast("已刪除，約 1～2 分鐘後網站會更新。");
      return true;
    } catch (e) {
      alert(e.message);
      btn.disabled = false;
      btn.textContent = "從 GitHub 刪除這場";
      return false;
    }
  }

  // ---------- add form ----------
  async function resizeImage(file, maxSize) {
    if (!file || !file.size) return "";
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = () => rej(new Error("無法讀取這張圖片，請換一張（建議 JPG 或 PNG）。"));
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

  // 開啟表單：c 為 null 時是新增，否則是編輯
  function openForm(c) {
    const f = $("#addForm");
    f.reset();
    f.querySelectorAll(".preview").forEach((p) => (p.hidden = true));
    state.editing = c ? { id: c.id, draft: !!c._draft } : null;
    $("#addTitle").textContent = c ? "編輯票券" : "新增一張票券";
    renderConnection();
    if (c) {
      $("#btnSubmit").textContent = "儲存修改";
      f.title.value = c.title || "";
      f.artist.value = c.artist || "";
      f.date.value = c.date || "";
      const [h, m] = (c.time || "").split(":");
      if (h && m) {
        if (![...f.timeM.options].some((o) => o.value === m)) f.timeM.add(new Option(m, m));
        f.timeH.value = h;
        f.timeM.value = m;
      }
      f.venue.value = c.venue || "";
      f.city.value = c.city || "";
      f.area.value = c.area || "";
      f.row.value = stripUnit(c.row, "排");
      f.seat.value = stripUnit(c.seat, "號");
      f.price.value = c.price ?? "";
      f.notes.value = c.notes || "";
      for (const key of ["cover", "seatmap"]) {
        const p = document.querySelector(`[data-preview="${key}"]`);
        if (c[key]) { p.src = c[key]; p.hidden = false; }
      }
    }
    $("#addDialog").showModal();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const btn = $("#btnSubmit");
    const fd = new FormData(form);
    const editing = state.editing; // { id, draft } 或 null
    const old = editing ? allConcerts().find((x) => x.id === editing.id) : null;
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = "處理圖片中…";
    try {
      const newCover = await resizeImage(fd.get("cover"), 1200);
      const newSeatmap = await resizeImage(fd.get("seatmap"), 1800);
      const entry = {
        id: old ? old.id : makeId(fd.get("date")),
        title: fd.get("title").trim(),
        artist: fd.get("artist").trim(),
        date: fd.get("date"),
        time: fd.get("timeH") && fd.get("timeM") ? `${fd.get("timeH")}:${fd.get("timeM")}` : "",
        venue: fd.get("venue").trim(),
        city: fd.get("city").trim(),
        area: fd.get("area").trim(),
        row: fd.get("row").trim(),
        seat: fd.get("seat").trim(),
        price: fd.get("price") ? Number(fd.get("price")) : null,
        // 編輯時沒選新圖，就沿用原本的圖
        cover: newCover || (old ? old.cover || "" : ""),
        seatmap: newSeatmap || (old ? old.seatmap || "" : ""),
        notes: fd.get("notes").trim(),
      };

      if (old && editing.draft) {
        // 編輯草稿
        const drafts = loadDrafts().map((d) => (d.id === entry.id ? entry : d));
        try { saveDrafts(drafts); } catch { throw new Error("瀏覽器儲存空間不足，請先上傳或匯出草稿。"); }
      } else if (connected()) {
        btn.textContent = "上傳到 GitHub 中…";
        const { entry: final, add } = materialize(entry);
        if (old) {
          await commit(`修改：${final.artist} ${final.title}`, (list) => {
            const prev = list.find((x) => x.id === final.id);
            if (!prev) throw new Error("GitHub 上找不到這場，可能已經被刪除了。請重新整理網頁。");
            // 換了新圖、而且舊圖路徑不同時，把舊圖刪掉
            const remove = ["cover", "seatmap"]
              .filter((k) => final[k] !== prev[k] && prev[k] && prev[k].startsWith("images/"))
              .map((k) => prev[k])
              .filter((p) => !add.some((a) => a.path === p));
            // 沒換圖時，沿用 GitHub 上的路徑（避免本機暫存的圖被當成新圖）
            if (!newCover) final.cover = prev.cover || "";
            if (!newSeatmap) final.seatmap = prev.seatmap || "";
            return {
              list: list.map((x) => (x.id === final.id ? final : x)),
              add: add.filter((a) => (a.path.includes("-cover.") ? newCover : newSeatmap)),
              remove,
            };
          });
        } else {
          await commit(`新增：${final.artist} ${final.title}`, (list) => ({ list: [...list, final], add }));
        }
        // 圖片在 GitHub Pages 更新前先用本機版本顯示
        const local = base.find((x) => x.id === final.id);
        if (local) {
          if (newCover) local.cover = newCover;
          if (newSeatmap) local.seatmap = newSeatmap;
        }
        toast(`${old ? "修改" : "上傳"}成功！約 1～2 分鐘後所有裝置都看得到。`, 6000);
      } else {
        const drafts = loadDrafts();
        drafts.push(entry);
        try {
          saveDrafts(drafts);
        } catch {
          throw new Error("瀏覽器儲存空間不足，請先「匯出」並清除草稿，再繼續新增。");
        }
      }
      $("#addDialog").close();
      render();
    } catch (err) {
      alert(err.message || String(err));
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  async function uploadDrafts() {
    const drafts = loadDrafts();
    if (!drafts.length) return;
    const btn = $("#btnUploadDrafts");
    btn.disabled = true;
    btn.textContent = "上傳中…";
    try {
      const parts = drafts.map(materialize);
      await commit(`新增 ${parts.length} 場演唱會`, (list) => {
        const ids = new Set(list.map((x) => x.id));
        return {
          list: [...list, ...parts.map((p) => p.entry).filter((x) => !ids.has(x.id))],
          add: parts.flatMap((p) => p.add),
        };
      });
      localStorage.removeItem(DRAFT_KEY);
      toast(`已上傳 ${parts.length} 張草稿，約 1～2 分鐘後網站會更新。`, 6000);
      render();
    } catch (e) {
      alert(e.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "上傳草稿到 GitHub";
    }
  }

  // ---------- export (未連線時的備用方案) ----------
  function download(name, href) {
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function exportAll() {
    const parts = loadDrafts().map(materialize);
    const files = parts.flatMap((p) => p.add);
    const merged = [...base, ...parts.map((p) => p.entry)];
    const blobUrl = URL.createObjectURL(new Blob([buildConcertsJs(merged)], { type: "text/javascript" }));
    download("concerts.js", blobUrl);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

    files.forEach((f, i) =>
      setTimeout(() => download(f.path.split("/").pop(), "data:image/jpeg;base64," + f.base64), 400 * (i + 1))
    );
    const lines = files.map((f) => `• ${f.path.split("/").pop()} → ${f.path.slice(0, f.path.lastIndexOf("/"))}/`).join("\n");
    alert(
      `已下載：\n• concerts.js → data/（取代舊檔）\n${lines}\n\n` +
        `把檔案放到對應資料夾後上傳到 GitHub，再回來按「清除草稿」即可。\n` +
        `（若瀏覽器詢問是否允許下載多個檔案，請選允許）`
    );
  }

  // ---------- settings ----------
  function openSettings() {
    const cfg = ghConfig() || { ...ghDefaults(), ...(JSON.parse(localStorage.getItem(GH_KEY) || "null") || {}) };
    const f = $("#settingsForm");
    f.owner.value = cfg.owner || "";
    f.repo.value = cfg.repo || "";
    f.branch.value = cfg.branch || "main";
    f.token.value = cfg.token || "";
    $("#btnDisconnect").hidden = !connected();
    setStatus(connected() ? "✅ 目前已連線。" : "", "");
    $("#settingsDialog").showModal();
  }

  function setStatus(msg, kind) {
    const s = $("#settingsStatus");
    s.textContent = msg;
    s.dataset.kind = kind || "";
  }

  async function saveSettings(e) {
    e.preventDefault();
    const f = e.target;
    const cfg = {
      owner: f.owner.value.trim(),
      repo: f.repo.value.trim(),
      branch: f.branch.value.trim() || "main",
      token: f.token.value.trim(),
    };
    const btn = $("#btnSaveSettings");
    btn.disabled = true;
    setStatus("連線測試中…", "");
    try {
      const repo = await gh("", {}, cfg);
      if (!repo.permissions || !repo.permissions.push) {
        throw new Error("這個權杖只能讀取、不能寫入，請把 Contents 權限設為 Read and write。");
      }
      const { list } = await readRemote(cfg);
      localStorage.setItem(GH_KEY, JSON.stringify(cfg));
      base = list;
      setStatus(`✅ 連線成功！GitHub 上目前有 ${list.length} 場演唱會。`, "ok");
      render();
      setTimeout(() => $("#settingsDialog").close(), 1200);
    } catch (err) {
      setStatus("❌ " + (err.message || String(err)), "error");
    } finally {
      btn.disabled = false;
    }
  }

  function disconnect() {
    if (!confirm("確定要中斷連線？這台裝置上儲存的權杖會被清除。")) return;
    localStorage.removeItem(GH_KEY);
    $("#settingsForm").token.value = "";
    $("#btnDisconnect").hidden = true;
    setStatus("已中斷連線。", "");
    render();
  }

  // 時間下拉選單（固定 24 小時制，不受瀏覽器語言影響）
  (function fillTimeSelects() {
    const pad = (n) => String(n).padStart(2, "0");
    const opts = (vals) => `<option value="">--</option>` + vals.map((v) => `<option value="${v}">${v}</option>`).join("");
    const f = $("#addForm");
    f.timeH.innerHTML = opts(Array.from({ length: 24 }, (_, i) => pad(i)));
    f.timeM.innerHTML = opts(Array.from({ length: 12 }, (_, i) => pad(i * 5)));
    // 選了「時」但沒選「分」時，自動帶 00
    f.timeH.addEventListener("change", () => {
      if (f.timeH.value && !f.timeM.value) f.timeM.value = "00";
      if (!f.timeH.value) f.timeM.value = "";
    });
  })();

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

  $("#btnAdd").addEventListener("click", () => openForm(null));
  $("#btnSettings").addEventListener("click", openSettings);
  $("#addForm").addEventListener("submit", handleSubmit);
  $("#settingsForm").addEventListener("submit", saveSettings);
  $("#btnDisconnect").addEventListener("click", disconnect);
  $("#addForm").addEventListener("change", (e) => {
    if (e.target.type !== "file") return;
    const p = document.querySelector(`[data-preview="${e.target.name}"]`);
    const file = e.target.files[0];
    if (file) {
      p.src = URL.createObjectURL(file);
      p.hidden = false;
    } else p.hidden = true;
  });

  $("#btnExport").addEventListener("click", exportAll);
  $("#btnUploadDrafts").addEventListener("click", uploadDrafts);
  $("#btnClearDrafts").addEventListener("click", () => {
    if (confirm("確定要清除所有草稿嗎？請先確認已經上傳或匯出。")) {
      localStorage.removeItem(DRAFT_KEY);
      render();
    }
  });

  document.querySelectorAll("dialog").forEach((dlg) => {
    dlg.addEventListener("click", async (e) => {
      if (e.target === dlg || e.target.closest("[data-close]")) return dlg.close();
      const edit = e.target.closest("[data-edit]");
      if (edit) {
        const c = allConcerts().find((x) => x.id === edit.dataset.edit);
        dlg.close();
        if (c) openForm(c);
        return;
      }
      const del = e.target.closest("[data-delete]");
      if (del && (await deleteEntry(del.dataset.delete, !!del.dataset.draft, del))) {
        dlg.close();
        render();
      }
    });
  });

  render();
  refreshFromGitHub();
})();
