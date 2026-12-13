# 🎫 Ticket Archive

一個收藏自己參加過的演唱會的靜態網站：封面圖、座位圖、日期與座位，一張張做成票根。
不需要後端，直接放到 **GitHub Pages** 就能上線。

## 資料夾結構

```
index.html              網站主頁
css/style.css           樣式
js/app.js               互動功能（搜尋、年份篩選、詳細資訊、新增與匯出）
data/concerts.js        ★ 所有演唱會資料都在這裡
images/covers/          ★ 封面圖
images/seatmaps/        ★ 座位圖
```

## 新增一場演唱會

### 方法 A：直接在網站上傳（手機、電腦都可以，推薦）

**第一次使用：每台裝置設定一次**
1. 到 GitHub 建立權杖：<https://github.com/settings/personal-access-tokens/new>
   - Token name：隨意，例如 `ticket-archive`
   - Expiration：建議 1 年，到期再重建
   - Repository access：選 **Only select repositories** → 勾 `ticket-archive`
   - Permissions → Repository permissions → **Contents** 設為 **Read and write**
   - 按 Generate token，複製 `github_pat_` 開頭的那串字
2. 打開網站，按右上角 **⚙**，貼上權杖，按「測試並儲存」。
   ⚙ 出現綠點就代表已連線。

**之後新增**
按「＋ 新增票券」→ 填資料、直接從手機相簿選封面圖與座位圖 → 按「上傳到 GitHub」。
約 1～2 分鐘後所有裝置都看得到。
圖片會自動縮小並命名（例如 `2026-12-13-wetyv-cover.jpg`），不用自己改檔名。

詳細頁最下面有「從 GitHub 刪除這場」，可以刪掉輸入錯的或範例資料。

> 🔐 權杖等同鑰匙：只存在你自己裝置的瀏覽器中，不會寫進網站檔案。
> 不要把權杖給別人，也不要貼到任何檔案裡。手機遺失或懷疑外流時，到 GitHub 的
> Settings → Developer settings → Personal access tokens 把它刪掉即可。

### 方法 B：用表單 + 匯出（沒有連線 GitHub 時）
沒有連線時，新增的票券會先存成「草稿」，只存在當下那個瀏覽器。
按黃色提示列的「匯出」，會下載 `concerts.js`（放進 `data/`）和圖片（放進 `images/covers/`、`images/seatmaps/`），再手動上傳到 GitHub。
之後若連線了 GitHub，也可以直接按「上傳草稿到 GitHub」。

### 方法 C：直接改檔案
把圖片放進 `images/covers/`、`images/seatmaps/`，然後在 `data/concerts.js` 依照範例新增一筆：

```js
{
  "id": "2025-08-16-stardust",      // 不重複即可
  "title": "演唱會名稱",
  "artist": "歌手",
  "date": "2025-08-16",
  "time": "19:30",
  "venue": "台北小巨蛋",
  "city": "台北",
  "area": "紅 2A 區",
  "row": "12 排",
  "seat": "8 號",
  "price": 3800,
  "cover": "images/covers/你的封面.jpg",
  "seatmap": "images/seatmaps/你的座位圖.jpg",
  "notes": "回憶筆記"
}
```

範例的兩筆（`sample-...`）和它們的 SVG 圖可以直接刪掉。

## 在電腦上預覽
直接雙擊 `index.html` 用瀏覽器打開即可。

## 連結 GitHub 並發布成網站

1. 在 GitHub 建立一個新的 repository（例如 `ticket-archive`），**不要**勾選新增 README。
2. 在這個資料夾開啟終端機執行：
   ```powershell
   git add .
   git commit -m "第一版演唱會票券回憶網站"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/ticket-archive.git
   git push -u origin main
   ```
3. 到 repository 的 **Settings → Pages**，Source 選 `Deploy from a branch`，Branch 選 `main` / `(root)`，儲存。
4. 約一分鐘後網址會是 `https://<你的帳號>.github.io/ticket-archive/`。

之後每次新增：
```powershell
git add .
git commit -m "新增：某某演唱會"
git push
```

> ⚠️ 注意：公開的 GitHub repository 任何人都看得到。請不要上傳含有 QR code、條碼或訂單編號的票券照片。
