# 可推理踩地雷（No-Guess Minesweeper）

靜態網頁踩地雷：只產生 **可用純邏輯推完全盤** 的盤面、具備 **無障礙** 操作。視覺為 **Liquid Glass 單一遊戲控制台**（柔光背景 + 磨砂玻璃殼 + 鍵帽棋盤），並依 viewport／難度縮放。可直接用靜態伺服器開啟，或部署到 **Cloudflare Pages**（無需建置）。

## 功能

- **No-Guess 盤面**：首點安全（含 8 鄰格禁雷），隨機放雷後以邏輯求解器驗證；不可解則重試
- **三級難度**：初級 9×9／10、中級 16×16／40、高級 30×16／99
- **無障礙**：ARIA `grid`、roving tabindex、螢幕閱讀器標籤、`aria-live` 狀態、鍵盤完整可玩
- **高效能**：盤面生成在 Web Worker；純 ES modules，無框架
- **視覺**：Liquid Glass 控制台（earned blur）+ 克制光暈；棋盤鍵帽深度；格子隨 viewport 放大（含 4K）
- **字體**：Inter（OpenType cv01/ss03）+ JetBrains Mono（Google Fonts CDN，可改 self-host）
- **a11y 媒體**：`prefers-reduced-motion` 停光暈並降 blur；`prefers-contrast: more` 實心高對比

## 本地執行

ES modules 與 Worker 需要 HTTP 同源，**無法**直接用 `file://` 雙擊開啟。

```bash
# 任選其一
python3 -m http.server 8080
# 或
npx --yes serve -l 8080
```

瀏覽器開啟 <http://localhost:8080>。

## Cloudflare Pages

1. 上傳本目錄，或連接 Git 倉庫  
2. **Build command**：留空  
3. **Build output directory**：`/`（專案根目錄）  
4. 部署完成即可遊玩  

`_headers` 已設定基本快取與安全標頭。

## 操作

| 輸入 | 動作 |
|------|------|
| 左鍵 / Enter / Space | 開啟 |
| 右鍵 / F / Shift+Space | 插旗 |
| 雙擊 / 中鍵 / C | 和弦（快速開） |
| 方向鍵 | 移動焦點 |
| Home / End | 列首／列尾（Ctrl：盤首／盤尾） |
| N | 新遊戲 |
| 1–3 | 初／中／高難度 |
| 長按（觸控） | 插旗 |

## 演算法（文獻導向）

「可純推理完成」定義：從首點起，僅用邏輯（不機率猜測）即可標完地雷並翻完安全格。

求解層級（實作於 `js/solver/`）：

1. **L1 Single-point**：剩餘雷數 = 未知鄰格 → 全雷；剩餘 0 → 全安全  
2. **L2 Subset**：約束 A 的未知格 ⊆ B 時，對差集推導  
3. **L3 邊界 CSP**：連通分量枚舉合法配置，結合全域剩餘雷數；僅在所有合法配置中固定的格才標定  

生成流程（`workers/generate-worker.js`）：

```
首點 → 禁雷區外隨機放雷 → isFullySolvable() → 通過則採用，否則重試
```

相關文獻與實務：

- Kunz, B. (2024). *Approaches to creating solvable Minesweeper instances…*（CSP + 生成）  
- Becerra, D. (2015). *Algorithmic Approaches to Playing Minesweeper*  
- Kaye, R. (2000). Minesweeper Consistency 為 NP-complete  
- 社群慣例：solver 驗證 + 拒絕重試（如 JSMinesweeper 等）

## 目錄

```
index.html
css/          # tokens, shell, board, a11y
js/
  board.js game.js ui.js a11y.js i18n.js generator.js main.js
  solver/     # single-point, subset, csp, index
workers/generate-worker.js
_headers
```

## 授權

MIT — 可自由使用與修改。
