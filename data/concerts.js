/*
 * 演唱會票券資料
 * ------------------------------------------------------------
 * 每一場演唱會是一筆 { ... }，照著範例的格式新增即可。
 * 圖片請放在 images/covers（封面）和 images/seatmaps（座位圖），
 * 這裡填寫相對路徑。
 *
 * 也可以在網站上按「＋ 新增票券」填表，再按「匯出」，
 * 網站會自動產生新的 concerts.js 和圖片檔讓你下載替換。
 */
window.CONCERTS = [
  {
    "id": "sample-2025-stardust",
    "title": "STARDUST 巡迴演唱會",
    "artist": "範例歌手 A",
    "date": "2025-08-16",
    "time": "19:30",
    "venue": "台北小巨蛋",
    "city": "台北",
    "area": "紅 2A 區",
    "row": "12 排",
    "seat": "8 號",
    "price": 3800,
    "cover": "images/covers/sample-2025-stardust.svg",
    "seatmap": "images/seatmaps/sample-2025-stardust.svg",
    "notes": "這是範例資料，可以刪掉換成你自己的回憶。安可唱了三首！"
  },
  {
    "id": "sample-2024-ocean",
    "title": "OCEAN LIVE 2024",
    "artist": "範例樂團 B",
    "date": "2024-11-02",
    "time": "18:00",
    "venue": "高雄國家體育場",
    "city": "高雄",
    "area": "搖滾 B 區",
    "row": "站區",
    "seat": "序號 1024",
    "price": 2800,
    "cover": "images/covers/sample-2024-ocean.svg",
    "seatmap": "images/seatmaps/sample-2024-ocean.svg",
    "notes": "第一次站搖滾區，腳很痠但超值得。"
  }
];
