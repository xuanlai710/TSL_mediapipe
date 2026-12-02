#flask api
from flask import Flask, request, jsonify
from flask_cors import CORS
import tensorflow as tf
import numpy as np
import json
import logging

# 設定日誌等級
logging.basicConfig(level=logging.INFO)

try:
    with open("npy/label_map.json", "r", encoding="utf-8") as f:
        label_dict = json.load(f)
    # 反轉字典，模型輸出是數字要找回英文文字
    label_map = {v: k for k, v in label_dict.items()}
except Exception as e:
    logging.error(f"模型標籤檔 label_map.json 載入失敗: {e}")
    label_map = {}

try:
    # 從獨立的 JSON 檔案載入英文到中文的映射
    with open("npy/translation_map.json", "r", encoding="utf-8") as f:
       label_chinese_map = json.load(f)
    logging.info("中文翻譯檔 translation_map.json 載入成功。")
except Exception as e:
    logging.error(f"中文翻譯檔載入失敗，請確保 translation_map.json 存在: {e}")
    label_chinese_map = {} # 載入失敗時使用空字典作為備用
UNKNOWN_LABEL = "未知詞彙"

app = Flask(__name__)
CORS(app)#CORS(app, resources={r"/predict": {"origins": "*"}})

#模型啟用
try:
    model = tf.keras.models.load_model("model/1217/best_gru_model.keras")
    logging.info("TensorFlow 模型載入成功。")
except Exception as e:
    logging.error(f"模型載入失敗: {e}")
    model = None

FRAME_LEN = 30



#函式
def normalize_hand(hand_landmark):
    '''相對座標'''
    normalize = []
    for lm in hand_landmark:
        if np.sum(lm) != 0:
            wrist = lm[0]#該幀第0項[x,y,z]
            hand_H = lm[9]
            scale = np.linalg.norm(hand_H-wrist)#歐式距離
            if scale < 1e-6:#=0
                scale = 1
            rel = (lm - wrist)/scale#所有-0點數值
        else:
            rel = lm
        normalize.append(rel.flatten())#變回(63,) 加入幀列後方

    arr = np.array(normalize)#保證回傳為array格式
    return arr

def normalize_length(seq, target_len=30):
    '''調整序列固定長度'''
    n_frame = len(seq)
    if n_frame == 0:
        return np.zeros((target_len, seq.shape[1]))
    if n_frame == 30:
        return seq
     # 短,補零
    if n_frame < target_len:
        pad = np.zeros((target_len - n_frame, seq.shape[1]))
        return np.vstack([seq, pad])
    # 長,均勻取樣
    if n_frame > target_len:
        idx = np.round(np.linspace(0, n_frame-1, target_len)).astype(int)
        return seq[idx]

def calc_displacement(seq, mode):
    #找到第一個有效幀 (非全零)
    valid_mask = seq.sum(axis=1) != 0
    if not valid_mask.any():
        # 整段影片都沒抓到手 回傳全零
        return np.zeros_like(seq)
    
    first_valid_idx = np.where(valid_mask)[0][0]
    first_valid_frame = seq[first_valid_idx]
    
    if mode == "frame":
        disp = np.diff(seq, axis=0)#沿frame計算差值(這裡會沒有第一行)
        disp = np.vstack([np.zeros((1, seq.shape[1])), disp])#vstack縱向堆疊
        invalid_transition = ~(valid_mask & np.roll(valid_mask, 1)) # mask & mask往後平移一格
        disp[invalid_transition] = 0
    elif mode == "first":
        # disp = seq - seq[0]
        # 相對於第一個有效幀
        disp = seq - first_valid_frame
        disp[~valid_mask] = 0
    else:
        raise ValueError("mode must be 'frame' or 'first'")
    return disp

def select_keypoints_both_hands(seq, idx_list):
    """
    seq: (T, 126)  # left(63) + right(63)
    idx_list: list of landmark indices (0~20)

    return: (T, len(idx_list) * 3 * 2)
    """
    selected = []
    for i in idx_list:
        # left hand
        selected.append(seq[:, i*3:(i+1)*3])
        # right hand
        selected.append(seq[:, (21+i)*3:(21+i+1)*3])
    return np.concatenate(selected, axis=1)

@app.route('/predict',methods=["POST"])
def predict():
    if model is None:
        return jsonify({"error": "Model not loaded"}, 500)
    
    try:
        #前端回傳值
        data = request.get_json()
        #------------------
        #回傳分為左右手，len_frame幀* (21*3)
        #[[(第一幀)[x0 y0 z0],[x1 y1 z1], ... ,[x20 y20 z20]][...]...[len_frame幀...]]
        #json {名 : 值}
        #-------------------------------------
        lefthand = np.array(data['left'])  #要np格式
        righthand = np.array(data['right'])
        #絕對座標
        both_hand = np.concatenate([lefthand.reshape(-1, 63), righthand.reshape(-1, 63)], axis=1)
        both_hand_nlength = normalize_length(both_hand, FRAME_LEN)
        #相對座標
        left_rel = normalize_hand(both_hand_nlength[:, :63].reshape(-1, 21, 3))
        right_rel = normalize_hand(both_hand_nlength[:, 63:].reshape(-1, 21, 3))
        both_rel = np.concatenate([left_rel, right_rel], axis=1) # (30, 126)
        # 算位移
        #處理絕對位移
        KEYPOINT_IDX = [0, 9, 4, 8, 12, 16, 20]
        # 只取關鍵節點的絕對座標
        key_abs = select_keypoints_both_hands(
            both_hand_nlength,
            KEYPOINT_IDX
        )
        disp_frame = calc_displacement(key_abs, mode="frame")
        disp_first = calc_displacement(key_abs, mode="first")

        X_combined = np.concatenate([both_rel, disp_frame, disp_first], axis=1)
        X_combined = np.expand_dims(X_combined, axis=0)  # (1, frame_len, features)??

        # 模型預測
        pred = model.predict(X_combined)
        pred_label = int(np.argmax(pred))
        confidence = float(np.max(pred))

        english_label = label_map.get(pred_label, "unknown")

        # 閾值與平滑控制（可調整）
        CONF_THRESHOLD = 0.6
        # 判斷是否超過閾值
        if confidence > CONF_THRESHOLD :
            # 轉換為中文
            chinese_label = label_chinese_map.get(english_label, english_label)
        else:
            chinese_label = UNKNOWN_LABEL # "未知詞彙"
            english_label = "unknown"
        print(chinese_label)
        result = {
            "label": chinese_label,     #中文意思
            "english_label": english_label, #英文意思
            "confidence": confidence    #這個前端應該不會用到
        }
        return jsonify(result)
    except Exception as e:
        logging.error(f"預測過程中發生錯誤: {e}")
        return jsonify({"error": str(e)}, 500)

# === 主程式 ===
if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000)
 