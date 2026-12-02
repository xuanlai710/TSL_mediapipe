import numpy as np
import tensorflow as tf
from tensorflow.keras.models import Sequential
from tensorflow.keras.layers import LSTM, Dense, Dropout, Masking, Conv1D, SimpleRNN, GRU
from tensorflow.keras.utils import to_categorical
from sklearn.metrics import confusion_matrix, ConfusionMatrixDisplay, classification_report
from sklearn.model_selection import train_test_split
import matplotlib.pyplot as plt
import json
from tensorflow.keras.callbacks import EarlyStopping, ModelCheckpoint
#from keras.layers import Conv1D

# --- 讀取資料 ---
X = np.load("npy/x.npy")  # (num_samples, 30, num_features)
y = np.load("npy/y.npy")  # (num_samples,)
with open("npy/label_map.json", "r", encoding="utf-8") as f:
    label_map = json.load(f)

num_classes = len(label_map)

# --- 先切 Test set (10%) ---
X_temp, X_test, y_temp, y_test = train_test_split(
    X, y, test_size=0.1, stratify=y, random_state=42
)

# --- 再切 Train/Val (從剩下的 90% 再切 20% 給 Val) ---
X_train, X_val, y_train, y_val = train_test_split(
    X_temp, y_temp, test_size=0.2, stratify=y_temp, random_state=42
)

y_train_cat = to_categorical(y_train, num_classes)
y_val_cat = to_categorical(y_val, num_classes)
y_test_cat = to_categorical(y_test, num_classes)

# 儲存輸入形狀
input_shape = (X.shape[1], X.shape[2])

# ----------------------------------------------------
#               模型定義 (共 4 個)
# ----------------------------------------------------

# --- 模型一：SimpleRNN ---
print("--- 建立 模型一：SimpleRNN 模型 ---")
def create_rnn_model(input_shape, num_classes):
    model = Sequential([
        Masking(mask_value=0., input_shape=input_shape),
        SimpleRNN(64, return_sequences=True), # 基礎 RNN 層
        Dropout(0.3),
        SimpleRNN(64),
        Dropout(0.3),
        Dense(32, activation='relu'),
        Dense(num_classes, activation='softmax')
        # Masking(mask_value=0., input_shape=input_shape),
        # GRU(32, return_sequences=True), # GRU 層
        # Dropout(0.5),
        # GRU(64),
        # Dropout(0.5),
        # Dense(64, activation='tanh'),
        # Dense(num_classes, activation='softmax')
    ])
    model.compile(optimizer='adam',
                  loss='categorical_crossentropy',
                  metrics=['accuracy'])
    return model

# --- 模型二：GRU ---
print("--- 建立 模型二：GRU 模型 ---")
def create_gru_model(input_shape, num_classes):
    model = Sequential([
        Masking(mask_value=0., input_shape=input_shape),
        GRU(64, return_sequences=True), # GRU 層
        Dropout(0.4),
        GRU(64),
        Dropout(0.4),
        Dense(64, activation='tanh'),
        Dense(num_classes, activation='softmax')
    ])
    model.compile(optimizer='adam',
                  loss='categorical_crossentropy',
                  metrics=['accuracy'])
    return model

# --- 模型三：LSTM (您原本的模型) ---
print("--- 建立 模型三：純 LSTM 模型 ---")
def create_lstm_model(input_shape, num_classes):
    model = Sequential([
        Masking(mask_value=0., input_shape=input_shape),
        LSTM(64, return_sequences=True), # LSTM 層
        Dropout(0.3),
        LSTM(64),
        Dropout(0.3),
        Dense(32, activation='tanh'),
        Dense(num_classes, activation='softmax')
    ])
    model.compile(optimizer='adam',
                  loss='categorical_crossentropy',
                  metrics=['accuracy'])
    return model

# --- 模型四：Conv1D + LSTM ---
print("--- 建立 模型四：Conv1D + LSTM 模型 ---")
def create_conv_lstm_model(input_shape, num_classes):
    model = Sequential([
        Masking(mask_value=0., input_shape=input_shape),
        Conv1D(64, kernel_size=5, activation='relu', padding='same'),
        Dropout(0.2),
        LSTM(64, return_sequences=True),
        Dropout(0.2),
        LSTM(32),
        Dense(32, activation='tanh'),
        Dense(num_classes, activation='softmax')
    ])
    model.compile(optimizer='adam',
                  loss='categorical_crossentropy',
                  metrics=['accuracy'])
    return model

# --- 建立所有模型 ---
model_rnn = create_rnn_model(input_shape, num_classes)
model_gru = create_gru_model(input_shape, num_classes)
model_lstm = create_lstm_model(input_shape, num_classes)
model_conv_lstm = create_conv_lstm_model(input_shape, num_classes)
EPOCHS = 50
BATCH_SIZE = 8
def get_callbacks(model_name):
    early_stop = EarlyStopping(
        monitor="val_loss",
        patience=5,
        restore_best_weights=True
    )
    checkpoint = ModelCheckpoint(
        f"best_{model_name}.keras",
        monitor="val_loss",
        save_best_only=True,
        verbose=0
    )
    return [early_stop,checkpoint]

# ----------------------------------------------------
#                     模型訓練
# ----------------------------------------------------

# --- 訓練 模型一：SimpleRNN ---
print("\n--- 開始訓練 模型一：SimpleRNN (50 epochs max) ---")
history_rnn = model_rnn.fit(
    X_train, y_train_cat,
    validation_data=(X_val, y_val_cat),
    epochs=EPOCHS,
    batch_size=BATCH_SIZE,
    callbacks=get_callbacks("rnn_model"),
    verbose=2
)

# --- 訓練 模型二：GRU ---
print("\n--- 開始訓練 模型二：GRU (50 epochs max) ---")
history_gru = model_gru.fit(
    X_train, y_train_cat,
    validation_data=(X_val, y_val_cat),
    epochs=EPOCHS,
    batch_size=BATCH_SIZE,
    callbacks=get_callbacks("gru_model"),
    verbose=2
)

# --- 訓練 模型三：LSTM ---
print("\n--- 開始訓練 模型三：LSTM (50 epochs max) ---")
history_lstm = model_lstm.fit(
    X_train, y_train_cat,
    validation_data=(X_val, y_val_cat),
    epochs=EPOCHS,
    batch_size=BATCH_SIZE,
    callbacks=get_callbacks("lstm_model"),
    verbose=2
)

# --- 訓練 模型四：Conv1D + LSTM ---
print("\n--- 開始訓練 模型四：Conv1D + LSTM (50 epochs max) ---")
history_conv_lstm = model_conv_lstm.fit(
    X_train, y_train_cat,
    validation_data=(X_val, y_val_cat),
    epochs=EPOCHS,
    batch_size=BATCH_SIZE,
    callbacks=get_callbacks("conv_lstm_model"),
    verbose=2
)
print("\n--- 所有模型訓練完成！ ---")
# ----------------------------------------------------
#                       評估函數
# ----------------------------------------------------

# --- 混淆矩陣 ---
def plot_cm(y_true, y_pred, title):
    cm = confusion_matrix(y_true, y_pred)
    # 1. 一次建立 Figure 和 Axes
    # 設置大一點的圖，避免標籤重疊
    fig, ax = plt.subplots(figsize=(max(8, num_classes // 2), max(6, num_classes // 3)))
    # 2. 建立 Display 物件
    disp = ConfusionMatrixDisplay(cm, display_labels=list(label_map.keys()))
    # 3. 透過傳入 ax=ax，告訴 disp.plot() 要畫在我們指定的 Axes 上
    disp.plot(ax=ax, cmap="Blues", xticks_rotation=45)
    # 4. 
    ax.set_title(title)

# --- 分類報告及混淆矩陣 ---
def evaluate_model(model, X_data, y_true, data_name, model_name):
    print(f"\n--- {model_name} 在 {data_name} 資料集的評估 ---")
    y_pred_cat = model.predict(X_data, verbose=0)
    y_pred = np.argmax(y_pred_cat, axis=1)

    # 分類報告
    report = classification_report(y_true, y_pred, target_names=list(label_map.keys()))
    print(f"{data_name} Report:\n", report)

    # 混淆矩陣
    plot_cm(y_true, y_pred, f"{model_name} - {data_name} Confusion Matrix")


# ----------------------------------------------------
#                    模型評估與比較
# ----------------------------------------------------

print("\n--- 開始在 Test Set 上評估所有模型 ---")


# --- 模型一：SimpleRNN Test Set 評估 ---
evaluate_model(model_rnn, X_test, y_test, "Test", "Model 1: SimpleRNN")

# --- 模型二：GRU Test Set 評估 ---
evaluate_model(model_gru, X_test, y_test, "Test", "Model 2: GRU")

# --- 模型三：LSTM Test Set 評估 ---
evaluate_model(model_lstm, X_test, y_test, "Test", "Model 3: LSTM")

# --- 模型四：Conv1D+LSTM Test Set 評估 ---
evaluate_model(model_conv_lstm, X_test, y_test, "Test", "Model 4: Conv1D+LSTM")


# ----------------------------------------------------
#                      訓練曲線比較
# ----------------------------------------------------

# 將所有 history 放入一個字典，方便繪圖
histories = {
    "SimpleRNN": history_rnn,
    "GRU": history_gru,
    "LSTM": history_lstm,
    "Conv1D+LSTM": history_conv_lstm
}

# --- 準確率曲線比較 ---
fig_acc, ax_acc = plt.subplots(figsize=(12, 7))
for name, history in histories.items():
    ax_acc.plot(history.history['val_accuracy'], label=f'{name} Val Acc', linestyle='--')
    ax_acc.plot(history.history['accuracy'], label=f'{name} Train Acc', linestyle='-')

ax_acc.set_xlabel('Epoch')
ax_acc.set_ylabel('Accuracy')
ax_acc.set_title('Accuracy Curve Comparison')
ax_acc.legend()
plt.grid(True, linestyle=':', alpha=0.6)


# --- 損失曲線比較 ---
fig_loss, ax_loss = plt.subplots(figsize=(12, 7))
for name, history in histories.items():
    ax_loss.plot(history.history['val_loss'], label=f'{name} Val Loss', linestyle='--')
    ax_loss.plot(history.history['loss'], label=f'{name} Train Loss', linestyle='-')

ax_loss.set_xlabel('Epoch')
ax_loss.set_ylabel('Loss')
ax_loss.set_title('Loss Curve Comparison')
ax_loss.legend()
plt.grid(True, linestyle=':', alpha=0.6)

# --- 一次顯示所有圖 ---
print("\n正在顯示所有評估圖表...")
plt.tight_layout() # 自動調整佈局
plt.show()

