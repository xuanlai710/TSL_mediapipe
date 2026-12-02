import cv2
import mediapipe as mp
import numpy as np
import tensorflow as tf
from collections import deque
import json

# ----------------------
frame_len = 30  # 與模型訓練相同
smooth_window = 5  # 預測平滑窗口
threshold = 0.5  # 顯示信心值門檻
# 類別順序與訓練時相同（npy/label_map.json）
with open("npy/label_map.json", "r", encoding="utf-8") as f:
    label_dict = json.load(f)
classes = [name for name, idx in sorted(label_dict.items(), key=lambda kv: kv[1])]
# ----------------------

model = tf.keras.models.load_model("model/1217/best_gru_model.keras")

mp_hands = mp.solutions.hands
hands = mp_hands.Hands(
    static_image_mode=False,
    max_num_hands=2,
    min_detection_confidence=0.5
)
mp_drawing = mp.solutions.drawing_utils

# ----------------------
# 以下前處理函式與 server.py 相同，確保與網站端預測結果一致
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

KEYPOINT_IDX = [0, 9, 4, 8, 12, 16, 20]  # 與 server.py / test_mp4.py 相同

def process_frame(left_hand, right_hand, frame_len=30):
    """特徵處理與 server.py 的 /predict 相同"""
    both_hand = np.concatenate([left_hand.reshape(-1, 63), right_hand.reshape(-1, 63)], axis=1)
    both_hand_fix = normalize_length(both_hand, frame_len)

    left_rel = normalize_hand(both_hand_fix[:, :63].reshape(-1, 21, 3))
    right_rel = normalize_hand(both_hand_fix[:, 63:].reshape(-1, 21, 3))
    both_rel = np.concatenate([left_rel, right_rel], axis=1)

    key_abs = select_keypoints_both_hands(both_hand_fix, KEYPOINT_IDX)
    disp_frame = calc_displacement(key_abs, mode="frame")
    disp_first = calc_displacement(key_abs, mode="first")

    return np.concatenate([both_rel, disp_frame, disp_first], axis=1)
# ----------------------

frame_buffer = deque(maxlen=frame_len)
pred_buffer = deque(maxlen=smooth_window)

cap = cv2.VideoCapture(0)

while True:
    ret, frame = cap.read()
    if not ret:
        break

    frame = cv2.flip(frame, 1)#1 代表 左右翻轉。0 代表上下翻轉，-1 代表同時上下＋左右翻轉。
    image_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    results = hands.process(image_rgb)

    # 畫骨架
    if results.multi_hand_landmarks:
        for hand_landmarks in results.multi_hand_landmarks:
            mp_drawing.draw_landmarks(
                frame,
                hand_landmarks,
                mp_hands.HAND_CONNECTIONS,
                mp_drawing.DrawingSpec(color=(0,255,0), thickness=2, circle_radius=3),
                mp_drawing.DrawingSpec(color=(0,0,255), thickness=2)
            )

    lefthand = [[0,0,0]]*21
    righthand = [[0,0,0]]*21

    if results.multi_hand_landmarks and results.multi_handedness:
        for hand_landmarks, handedness in zip(results.multi_hand_landmarks, results.multi_handedness):
            coords = [[lm.x,lm.y,lm.z] for lm in hand_landmarks.landmark]
            if handedness.classification[0].label == "Left":
                lefthand = coords
            else:
                righthand = coords

    frame_buffer.append((lefthand, righthand))

    #if len(frame_buffer) == frame_len:
    lefts, rights = zip(*frame_buffer)
    X_input = process_frame(np.array(lefts), np.array(rights))
    X_input = np.expand_dims(X_input, axis=0)
    y_pred = model.predict(X_input, verbose=0)

    # 加入平滑信心值
    pred_buffer.append(y_pred[0])
    smooth_conf = np.mean(np.array(pred_buffer), axis=0)

    for i, conf in enumerate(smooth_conf):
        if conf > threshold:
            color = (0, 255, 255)  # 黃色，高信心
        #else:
        #    color = (150, 150, 150)  # 灰色，低信心
            text = f"{classes[i]} ({conf:.2f})"
            cv2.putText(frame, text, (30, 50 + i*30),
                        cv2.FONT_HERSHEY_SIMPLEX, 1, color, 2)
    # display_texts = []
    # for i, conf in enumerate(smooth_conf):
    #     if conf > threshold:
    #         display_texts.append(f"{classes[i]} ({conf:.2f})")

    # for idx, text in enumerate(display_texts):
    #     cv2.putText(frame, text, (30, 50 + idx*30),
    #                 cv2.FONT_HERSHEY_SIMPLEX, 1, (0,255,255), 2)

    cv2.imshow("Sign Recognition", frame)
    if cv2.waitKey(1) & 0xFF == ord('q'):
        break

cap.release()
cv2.destroyAllWindows()

#建議
# 前端按開始 → 錄影 2~3 秒 → 後端傳給模型一次性預測 → 回傳結果 → 顯示 ✅ 或 ❌
