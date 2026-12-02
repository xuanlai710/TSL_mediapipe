# 互動式手語學習平台 — 台灣手語辨識

畢業專題。網站提供手語教學與測驗，其中「實作題」由使用者對鏡頭比手語，
前端以 MediaPipe Hands 擷取雙手關鍵點，送到 Flask API，由 GRU 模型辨識 21 類手語詞彙。

- 機器學習（資料收集、特徵處理、模型訓練、Flask API）
- 網站（前端頁面、Node.js/Express 後端、MongoDB）

## 系統架構

```
瀏覽器 ── http://localhost:3000 ──► web/backend（Express，提供網頁 + 會員/題庫 API）──► MongoDB
   │
   └──── http://localhost:5000/predict ──► server.py（Flask + GRU 模型）
```

## 快速開始：開啟網站完整執行

需要：Python 3.10、Node.js 18+、MongoDB（本機 27017 port）、網路攝影機、Chrome/Edge。

```bash
# 1. 手語辨識 API（在專案根目錄）
pip install -r requirements.txt        # 建議先建立 conda/venv 虛擬環境
python server.py                       # 啟動於 http://localhost:5000

# 2. 網站後端（另開一個終端機）
cd web/backend
npm install
npm run seed                           # 第一次執行：匯入測驗題庫（45 題）
npm start                              # 啟動於 http://localhost:3000
```

3. 用瀏覽器開啟 **http://localhost:3000** ，註冊帳號後即可使用學習與測驗功能。
   實作題需允許瀏覽器使用攝影機。

> 環境變數（選用）：`MONGODB_URL`（預設 `mongodb://127.0.0.1:27017/sign_language_db`）、
> `JWT_SECRET`（預設為開發用金鑰，正式部署請自行設定）、`PORT`（預設 3000）。

## 重新訓練模型

GitHub 上保留了所有影片擷取後的關鍵點 CSV（`data/`），不需原始影片即可重現訓練：

```bash
python scripts/test_mp4.py          # data/*.csv → data_npy/（特徵 + 鏡射/時間拉伸/丟幀增強）
python scripts/csv_to_npy.py        # data_npy/ → npy/x.npy、y.npy、label_map.json
python scripts/train_for_4type.py   # 訓練並比較 SimpleRNN / GRU / LSTM / Conv1D+LSTM
```

- 若有 `video/` 原始影片資料夾，`test_mp4.py` 會改為從影片擷取關鍵點。
- 資料增強含隨機性，重新訓練結果會與 `model/1217/` 相近但不完全相同。
- 訓練完成後將 `best_gru_model.keras` 放到 `model/1217/`（或修改 `server.py` 的路徑）即可替換線上模型。
- `python scripts/test_use.py`：不經網站，直接用本機鏡頭即時辨識。

## 特徵設計

每支影片固定取 30 幀（不足補零、超過均勻取樣），每幀 210 維：

| 特徵 | 維度 | 說明 |
|---|---|---|
| 相對座標 | 126 | 雙手 21 點，以手腕為原點、手腕到中指根距離正規化（手型，不受位置/距離影響）|
| 逐幀位移 | 42 | 7 個關鍵點與前一幀的位移（局部運動方向與速度）|
| 相對首幀位移 | 42 | 7 個關鍵點與第 1 幀的位移（整體運動路徑）|

辨識類別（21 類）：after school、dad、getup、good morning、happy、like、mom、non（無動作）、
older brother、older sister、one、play、sorry、study、thanks、thumb up、together、two、work、
younger brother、younger sister。

## 目錄結構

```
├─ server.py           Flask 手語辨識 API（POST /predict）
├─ requirements.txt
├─ scripts/            資料處理與模型訓練
├─ data/               每支影片的關鍵點 CSV（訓練資料來源）
├─ npy/                label_map.json（類別編號）、translation_map.json（英→中）
├─ model/1217/         最終部署模型 best_gru_model.keras
├─ web/
│   ├─ frontend/       網站前端（主頁、學習、測驗、個人檔案）
│   └─ backend/        Express 後端；seed/ 為測驗題庫
├─ frontend_test/      鏡頭擷取測試頁
└─ docs/               實驗紀錄（變化紀錄.txt、資料紀錄.txt）
```

不上傳 GitHub：`video/`（原始影片）、`data_npy/`、`npy/*.npy`（皆可由程式重新產生）、其他實驗模型。

## 素材來源聲明

`web/frontend/img/stage1~5/` 中的手語示範 GIF 擷取自網路上公開的手語教學影片，
著作權屬原作者所有，本專案僅作為畢業專題之學術與教學展示用途，不作任何商業使用。
如有侵權疑慮請來信或開 issue 告知，將立即移除。
