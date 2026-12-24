# 踩地雷

繁體中文的靜態網頁遊戲，使用原生 HTML、CSS、ES modules 和 Web Worker。無需建置、安裝套件或載入外部字型。介面參考 Material 3 Expressive，配色與尺寸集中於 `css/tokens.css`，插圖放在 `assets/`。

## 功能

- 初級 9×9／10 顆地雷、中級 16×16／40 顆、高級 30×16／99 顆。小螢幕可左右滑動大棋盤。
- 點笑臉重新開始。可切換深色模式、開啟音效。遊戲說明裡可展開鍵盤操作及棋盤原理。
- 支援鍵盤移動、螢幕閱讀器標籤、狀態播報、減少動態效果和高對比模式。

## 本地執行

ES modules 與 Worker 需要 HTTP 同源，**無法**直接用 `file://` 雙擊開啟。

```bash
# 任選其一
python3 -m http.server 8080
# 或
npx --yes serve -l 8080
```

瀏覽器開啟 <http://localhost:8080>。

## 測試

使用 Node.js 22（22.7+）或最新 Node.js 24 LTS 執行 `node --test`，涵蓋首格安全、插旗、快開、勝負、求解器及開局失敗處理。遊戲本身不需要 Node.js。

業務邏輯測試採用固定的 [expected fixture](tests/fixtures/game.json)。預期結果由規則手寫，避免用受測程式產生答案。相同規則的邊界情境共用一個測試，總數維持在 10 個以內。

修改介面時，啟動本地服務，分別用滑鼠、鍵盤和觸控檢查三種難度。確認長按拔旗不會翻開格子、說明視窗開啟時快捷鍵不會重設棋盤，以及窄螢幕能滑到最右欄。

## Cloudflare Pages

1. 上傳本目錄，或連接 Git 倉庫  
2. **Build command**：留空  
3. **Build output directory**：`/`（專案根目錄）  
4. 部署完成即可遊玩  

`_headers` 已設定基本快取與安全標頭。

## 操作

| 輸入 | 動作 |
|------|------|
| 左鍵 / Enter / Space | 翻開 |
| 右鍵 / F / Shift+Space | 插旗 |
| 雙擊 / 中鍵 / C | 快開周圍格子 |
| 方向鍵 | 移動焦點 |
| Home / End | 列首／列尾（Ctrl：盤首／盤尾） |
| N | 新遊戲 |
| 1–3 | 初／中／高難度 |
| 長按（觸控） | 插旗 |

<details>
<summary>棋盤生成與推理原理</summary>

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

求解器只枚舉最多 22 格的連通分量。如有略過的分量，便停用跨區雷數篩選，避免誤判。每次開局最多嘗試 400 個盤面，找不到合適盤面時會提示玩家重試。

</details>

## 目錄

```
index.html
assets/       # SVG 插圖與圖示
tests/        # Node.js 測試
css/          # tokens, shell, board, a11y
js/
  board.js game.js ui.js a11y.js i18n.js generator.js main.js
  solver/     # single-point, subset, csp, index
workers/generate-worker.js
_headers
```

## 授權

MIT — 可自由使用與修改。
