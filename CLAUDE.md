# 疫苗盤點管理系統 — 給 Claude Code 的專案說明

這份檔案放在專案根目錄。每次開始工作前先讀完，照裡面的規則做。

---

## 一、合作規則（最重要，一定要遵守）

使用者是藥師（台大雲林），用繁體中文溝通，時區 Asia/Taipei。

1. **先確認需求，再動手寫程式。** 新功能、改版面、改判斷邏輯之前，先用文字或示意圖說明要怎麼改，等使用者說「好／可以／試看看」才做。使用者原話：「都先問過可不可行或給我個示意圖讓我有個概念再來修改」。
2. **使用者一次問好幾件事時，全部確認完再一起做**，不要做一件問一件、重複一直問。
3. **不要亂改，用最單純的做法。** 只改被要求的地方，不要順手重構、不要猜。
4. **版面要整齊**（使用者原話：「你要幫我注意版面，我很龜毛」）。改到畫面的東西，要實際看過畫面再交。
5. **UI 不能出現「權限、管理者、藥庫人員」這類角色字樣**（使用者原話：「不要有什麼權限字樣，我不想讓人家知道」）。
6. **用詞要一致**，不要讓使用者誤會。提醒中心固定用這幾個詞：
   - **實品**＝盤點數量
   - **系統帳**＝月報表算出來的結存
   - **NIIS 帳**＝NIIS 結存
   - **院內庫存**＝上傳的院內庫存報表
   - **耗用**＝上傳的耗用報表
7. **回覆要短**：做完說明改了什麼、要注意什麼就好，不要長篇解釋過程。
8. **任何需要跑的 SQL**：
   - 回覆最上面寫「⚠️ 部署前先執行 SQL」
   - SQL 最後加 `NOTIFY pgrst, 'reload schema';`
   - 附一段確認用的查詢（例如「應該是 0」）
   - **新增資料表一定要加 RLS policy**（Supabase 預設開 RLS，沒加會出現 new row violates row-level security policy），照現有寫法：
     ```sql
     alter table xxx enable row level security;
     create policy "xxx_all" on xxx for all to anon, authenticated using (true) with check (true);
     ```
9. **說明「為什麼」時用白話比喻**，使用者不是工程師。
10. **自己的 bug 要直接承認**，不要讓使用者以為是他操作錯。

---

## 二、系統概要

- **單一檔案**：`index.html`（約 1MB），所有 HTML、CSS、JS 都在裡面。
- **部署**：GitHub Pages，https://gentle7171-lab.github.io/vaccine-inventory-system/ 。推上 main 後約 1～2 分鐘生效；手機可能有快取，要重新整理。
- **後端**：Supabase（PostgREST），前端直接用 `supabase-js@2` 讀寫。
- **外部函式庫**（CDN）：supabase-js v2、SheetJS（XLSX）、JSZip、qrcode-generator（嵌在檔案裡）。
- **登入**：自訂的 `users` 表（emp_id、name、role）。role：`admin`（使用者本人）、`warehouse`（藥庫）、其他為院區藥師。除了 `admin`，其他人 5 分鐘沒動作自動登出（最後 1 分鐘倒數提醒，`idleTick`）。
- **院區代碼**：`dl` 斗六、`hw` 虎尾、`wh` 藥庫。庫存報表站碼：6101 斗六、6201 虎尾、6000 藥庫。耗用報表「窗口」欄：A＝斗六、D＝虎尾，沒有窗口＝住院（存成 campus `none`）。

---

## 三、資料表（Supabase）

| 資料表 | 用途 / 重點欄位 |
|---|---|
| `vaccine_master` | 疫苗主檔。drug_code8（8碼）、stock_code4（庫存碼）、tally_name（盤點表名稱）、niis_code、niis_name、status、alias_of（別名併入正式品項）、doses_per_vial、whole_vial_deduct、skip_stock_compare、staff_item、special_report（例如 `hbig_vaccine`）、niis_declare_timing（`same_day`／`next_day`）、usage_per_row_one（每筆算 1 支，HBIG 用）、lot_append_expiry（進出貨匯入批號補效期，默德納用） |
| `lot_details` | 批號。**同一批號會有好幾筆（各院區一筆，藥庫那筆存 current_qty）**。used_dl / used_hw / used_wh（燈號＝目前有沒有在用）、status、expiry_date、lot_note、his_setup |
| `tally_records` | 盤點總數（campus, drug_code8, tally_date, tally_qty, saved_by） |
| `tally_lot_records` | 盤點分批號（campus, drug_code8, lot_no, tally_date, qty） |
| `tally_pages` / `vaccine_campus_items` | 盤點分頁、各院區盤點品項與排序 |
| `usage_uploads` | 耗用（upload_date＝施打日, drug_code8, lot_no, usage_qty） |
| `usage_campus` | 耗用分院區（依窗口） |
| `usage_lot_campus` | 耗用分批號×院區（campus 含 `none`＝沒有窗口） |
| `usage_dose_breakdown` | B 肝第一～四劑拆分（dose_no） |
| `usage_manual_edits` | 耗用明細手動修改紀錄 |
| `stock_uploads` / `stock_upload_backups` | 院內庫存報表（station_code, drug_code8, upload_date, stock_qty）／覆蓋前備份（保留 5 版） |
| `warehouse_transactions` | 藥庫進出（reason：receive_import 進貨、return_import 退衛生所、wholevial_pull 整瓶扣帳、correction 更正；niis_adjusted） |
| `niis_declare_log` | NIIS 結存紀錄，唯一鍵 (drug_code8, lot_no, declare_date)。declared_usage、closing_stock、applied_adjust、first_declare |
| `lot_monthly_closing` / `monthly_report_manual` | 月結、月報表手動值 |
| `change_logs` | 盤點修改歷程（record_id, action_type='edit', old_qty, new_qty, reason, operator, ts） |
| `app_settings` | key/value JSON（用 `frGet` / `frSet` 讀寫） |
| 其他 | users、overview_notes、usage_query_groups、lab_form_checks |

**app_settings 的 key**：fridge_config、fridge_month_YYYY-MM、fridge_map_&lt;fid&gt;、fridge_card_&lt;fid&gt;、fridge_calib_YYYY-MM（季溫度校正，MM＝03/06/09/12）、label_tool、recon_ok、tallychk_ok、usage_lot_ok、wv_override。

---

## 四、寫程式一定要注意的地方（以前出過的 bug）

1. **分頁讀取用 `fetchAllRows()`**。Supabase 一次最多 1000 筆。`fetchAllRows` 會依 `PAGE_TIEBREAK` 自動加上唯一欄位一起排序，不然同一天很多筆時分頁會漏或重複（曾經造成 NIIS 申報頁冒出已結存的 11/20）。**新增會分頁讀取的資料表時，記得把它加進 `PAGE_TIEBREAK`。**
2. **`lot_details` 的共用欄位**（燈號、狀態、效期、備註、his_setup）以「主要那筆」為準：藥庫 → 斗六 → 其他（`lotPrimary()`）。
   - 改燈號用 `lotUpdateById()`，新增批號用 `lotInsertMerged()`，其他直接改 lot_details 後要呼叫 `lotSync(code8, lotNo)`。
   - 讀取時也要用主要那筆，不要把各筆的燈號 OR 起來（曾經讓停用的 23 價顯示成使用中）。
3. **別名品項**：`alias_of` 有值的品項，耗用、批號都併到正式品項（canonical）。比對時先轉 canonical。
4. **停用品項**時會自動關掉該品項所有批號燈號（`toggleVaccStatus`）。
5. **提醒的快取**：寫入盤點、耗用、庫存、申報等資料表時，`sb.from` 被包過，會自動清快取並在幾秒後重算管理中心紅色數字（`REMIND_TABLES`、`remindRefreshSoon`）。
6. **Excel 匯出**：每個 `.tbl-wrap` 會自動加「📥 匯出 Excel」。格子裡疊好幾行時，用 `data-xl="欄位名稱"` 標每一行（欄名要跟疫苗主檔一致：盤點表名稱、批號、庫存碼、藥品8碼、效期）。兩層表頭會自動合成「斗六 盤點」。`data-noexport` 不匯出；`class="no-export"` 的文字匯出時略過。
7. **效期顯示民國年**的地方（標籤資訊卡、稀釋液卡）用 `lbRocDate()`。
8. **不要在 HTML 字串裡直接放使用者輸入**，用 `frEsc()` / `frEscU()` / `lbEsc()` 轉義。

---

## 五、主要功能地圖

- **盤點頁**（院區藥師用）：分頁盤點、分批號、存檔後可修改（改過的數字標紅並顯示原本數字、誰改的）。兩個以上批號存檔前會跳確認。
- **上傳耗用**：解析 NIIS 耗用明細報表（處方確認日期、藥品八碼、批號、給藥量、疫苗劑別代碼、窗口…）。上傳時會：
  - 檢查耗用批號是否在前一次盤點沒有（燈號有開或下一次盤點有就不跳）
  - 檢查 B 肝劑別沒填齊
  - HBIG 依主檔設定每筆算 1
- **藥庫進出貨匯入**：自動建批號；默德納依主檔設定把效期補進批號（3061747-CDC → 3061747_1160119-CDC）。
- **NIIS 申報輔助**：每批號結存、補結存、全院庫存核對（院內庫存報表 前一天 − 耗用 ＝ 今天）。
- **管理中心 → 提醒中心**：分三組，有事的展開、沒事的收成一行。
  - A 帳對不上：
    - 🏥 **院區對帳**：各院區實品 vs（前次盤點 ± 藥庫撥補 − 院區耗用），最近 7 天每段各一筆。撥補沒有紀錄，用藥庫同日批號盤點推算。少的剛好等於住院耗用的自動當沒問題。
    - 🔍 **全院對帳**：全院實品 vs 系統帳，再對照院內庫存判斷是「耗用報表少了」還是「實品少了」。有算式和各地點攤開。院區對帳列過的批號不重複列。
    - 📊 **NIIS 對帳**：系統帳 vs NIIS 帳。
  - B 批號與登記：待設定批號、劑別沒填齊、批號用完待停用、員工院區、手動修改、檢驗單。
  - C 冰箱與撥補：冷凍片快到期、季溫度校正（3/6/9/12 月 20 號起）、同品項多批號、撥補建議。
  - 每筆都有「確認沒問題」，按了就不再列出，數字有變會再出現。
- **疫苗主檔**：依品項／依批號（批號、效期、剩幾天、目前數量、燈號）兩種看法，加上「批次設定」（全品項一張表改申報時效和是／否類設定，按儲存才寫入，只有 `admin` 看得到）。
- **冷運冷藏管理**：子分頁「每月紀錄」（選月份、變色情況、冷凍片總表、月報表）「冰箱配置」（固定這個月；每個月的疫苗清單存在 fridge_month_YYYY-MM.layout，過了那個月就固定，月報表照當月清單）「季溫度校正」（固定藥庫冰箱1～7，跟配置建了哪幾台無關）「溫流圖・設備資料卡」。內容：配置圖、溫流圖（匯出用院方範本，顏色要用原檔的佈景主題色）、監視卡（按月存）、冷凍片（每層填效期）、設備資料卡（Word 範本）、季溫度校正（M6／主體／第1層溫度計各記兩次，用差較多的那次算誤差、小數捨去，差超過 2 度調整設定＝是；匯出院方 Word）、🏷 標籤列印（上次列印後有變動的品項、補印資訊卡、稀釋液獨立一張卡）。
- **管理總覽 / 每日總表 / 耗用查詢 / 月報表**。

---

## 六、測試方式

改完至少要做：

1. **語法檢查**：把所有 `<script>` 抽出來跑 `node --check`。
   ```bash
   python3 -c "import re;s=open('index.html').read();open('/tmp/a.js','w').write('\n'.join(re.findall(r'<script>([\s\S]*?)</script>',s)))" && node --check /tmp/a.js
   ```
2. **邏輯測試**：用 `tests/harness.js`（jsdom ＋ 記憶體假的 supabase）載入整頁，餵假資料呼叫函式，例如 `fetchCampusRecon(true)`、`fetchTallyCheck()`、`fetchDoseGaps()`。
   - 頂層 `let` 變數要用 `window.__ev('變數')` 讀。
   - jsdom 需要 `npm i jsdom`。
3. **畫面檢查**：把要看的區塊 outerHTML 連同 `<style>` 存成 html，用 headless Chrome 截圖：
   ```bash
   google-chrome --headless --no-sandbox --screenshot=/tmp/x.png --window-size=1100,700 file:///tmp/x.html
   ```
4. 只做了語法檢查、沒有實際測試的，回覆時要老實說。

---

## 七、待辦與已知問題

**使用者決定先不做／觀察中**
- 撥補紀錄：先觀察兩週，「撥補換批」常要手動確認的話再考慮記錄撥補。
- 對帳紀錄（跳過的問題歷史）：先暫停。
- 冷凍片左右點選：先不用（設備卡規則：一層 2 片＝左右各 1；1 片看左邊有沒有放疫苗）。

**建議但還沒做**
1. **資料安全（最重要）**：目前 RLS policy 是 `for all to anon using (true)`，拿到網址和 anon key 的人不用登入就能讀寫刪除全部資料。建議改成真正的 Supabase Auth 登入，policy 只允許 authenticated。要分步驟做，先跟使用者確認。
2. **頁面顯示版本日期**：讓使用者一眼看出 GitHub 更新了沒、手機有沒有重新整理。
3. **備份**：提醒使用者每週用「📦 全部資料匯出」，並確認 app_settings 有包含在內。

**部署前要跑的 SQL（如果使用者還沒跑）**
- `vaccine_master` 新增 `usage_per_row_one`、`lot_append_expiry`（boolean default false）。
- `lot_details` 副本同步（一次性）。
- 已停用品項的批號關燈（一次性）。
