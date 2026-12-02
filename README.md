# 台灣手語辨識（畢業專題 — 機器學習部分）

以 MediaPipe Hands 擷取雙手 21×2 個關鍵點，經相對座標 / 位移特徵處理後，
使用 GRU（另比較 LSTM、SimpleRNN、Conv1D+LSTM）辨識 21 類手語詞彙，
並透過 Flask API 提供給網站前端（網站部分由同組同學負責，見 `../畢業專題資料/`）。

## 目錄結構

```
signlang_project/
├─ scripts/            模型訓練與資料處理
│   ├─ test_mp4.py         影片 → 關鍵點 CSV（data/）與 npy（data_npy/，含鏡射/時間拉伸/丟幀增強）
│   ├─ csv_to_npy.py       data_npy/ → npy/x.npy、y.npy、label_map.json
│   ├─ train_for_4type.py  訓練並比較 RNN / LSTM / GRU / Conv1D+LSTM
│   ├─ test_train.py       單一模型訓練
│   └─ test_use.py         本機鏡頭即時測試
├─ video/              原始手語影片（不上傳 git）
├─ data/               每幀關鍵點 CSV
├─ data_npy/           每支影片的 numpy 特徵（可重新產生，不上傳 git）
├─ npy/                最終訓練資料 x.npy / y.npy、label_map.json、translation_map.json（英→中）
├─ model/              各日期訓練結果與圖表；最終部署版本為 model/1217/best_gru_model.keras
├─ server.py           Flask API（POST /predict），供網站前端呼叫
├─ frontend_test/      鏡頭擷取測試頁
└─ docs/               專題報告、實驗紀錄（變化紀錄.txt、資料紀錄.txt）
```

## 執行

```bash
# 在 signlang_project/ 目錄下執行（程式使用相對路徑）
python scripts/test_mp4.py          # 1. 影片轉關鍵點
python scripts/csv_to_npy.py        # 2. 產生訓練資料
python scripts/train_for_4type.py   # 3. 訓練
python server.py                    # 4. 啟動 API（port 5000）
```

主要套件：tensorflow、mediapipe、opencv-python、numpy、pandas、scikit-learn、matplotlib、flask、flask-cors。
