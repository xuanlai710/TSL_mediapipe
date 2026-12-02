window.AIQuiz = {
    // --- 狀態變數 ---
    isCameraRunning: false,
    cameraStream: null,
    EXAM_DURATION_SECONDS: 8,
    targetSignWord: "未知", 
    onCompleteCallback: null, 

    // --- DOM 元素 ---
    videoElement: null, canvasElement: null, canvasCtx: null, titleChange: null, 
    statusMessage: null, predictionDisplayDebug: null, cameraToggleButton: null, 
    skipButton: null, resultFeedback: null, resultText: null, icon: null, 
    countdownTimer: null, timeRemainingDisplay: null, progressBar: null,

    // --- API 設定 ---
    FLASK_API_URL: 'http://localhost:5000/predict',
    MAX_FRAME_HISTORY: 30,
    API_SEND_INTERVAL: 5,
    frameCounter: 0,
    predictionData: [], 

    // --- 平滑邏輯 ---
    HISTORY_LENGTH: 15,
    MATCH_THRESHOLD: 3,
    CONFIDENCE_THRESHOLD: 0.6,
    matchHistory: [], 
    pendingJudge: false,
    timeoutHandle: null,
    judgeDelayHandle: null,
    countdownInterval: null,
    isFirstFrameProcessed: false,
    startTime: 0, 

    // --- MediaPipe 設定 ---
    hands: null, 

    //初始化函式
    init: function(question, quizContentEl, toggleButtonEl, skipButtonEl, progressBarEl, onComplete) {
        console.log("AIQuiz.init() 啟動");

        // 1. 注入 HTML 模板
        const template = $('#sign-language-exam-template').html();
        quizContentEl.html(template);

        // 2. 設定狀態
        this.targetSignWord = question.targetWord;
        this.onCompleteCallback = onComplete;
        
        // 3. (新) 抓取 DOM 元素 (從剛注入的 HTML 中)
        if (!this.initializeDOM(quizContentEl, toggleButtonEl, skipButtonEl, progressBarEl)) {
            console.error("AIQuiz DOM 初始化失敗");
            return;
        }

        // 4. (新) 初始化 MediaPipe
        if (!this.hands) { // 避免重複初始化
            this.hands = new Hands({
                locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
            });
            this.hands.setOptions({
                maxNumHands: 2,
                modelComplexity: 1,
                minDetectionConfidence: 0.5,
                minTrackingConfidence: 0.5
            });
            this.hands.onResults(this.onResults.bind(this));
        }
    },

    //銷毀函式
    destroy: function() {
        console.log("AIQuiz.destroy() 執行");
        this.stopCamera(); 
        
        clearTimeout(this.timeoutHandle);
        clearTimeout(this.judgeDelayHandle);
        this.stopCountdown();

        if (this.hands) {
             this.hands.onResults(() => {}); 
        }

        this.isCameraRunning = false;
        this.cameraStream = null;
        this.onCompleteCallback = null;
        this.pendingJudge = false;
        this.isFirstFrameProcessed = false;
        this.matchHistory = [];
        this.predictionData = [];
    },

    //抓取 DOM 元素
    initializeDOM: function(quizContentEl, toggleButtonEl, skipButtonEl, progressBarEl) {
        try {
            this.videoElement = quizContentEl.find('#camera-stream')[0];
            this.canvasElement = quizContentEl.find('#output-canvas')[0];
            this.canvasCtx = this.canvasElement.getContext('2d');
            this.titleChange = quizContentEl.find('#titlechange')[0];
            this.statusMessage = quizContentEl.find('#status-message')[0];
            this.predictionDisplayDebug = quizContentEl.find('#prediction-display-debug')[0];
            this.resultFeedback = quizContentEl.find('#result-feedback')[0];
            this.resultText = quizContentEl.find('#result-text')[0];
            this.icon = quizContentEl.find('#result-icon')[0];
            this.countdownTimer = quizContentEl.find('#countdown-timer')[0];
            this.timeRemainingDisplay = quizContentEl.find('#time-remaining')[0];
            
            this.cameraToggleButton = toggleButtonEl;
            this.skipButton = skipButtonEl;
            this.progressBar = progressBarEl;
            
            if (!this.videoElement || !this.canvasElement || !this.cameraToggleButton || !this.skipButton) {
                console.error("DOM 錯誤: 找不到所有必要的 HTML 元素。");
                return false;
            }

            this.titleChange.textContent = this.targetSignWord;
            this.resultFeedback.classList.add('d-none');
            this.countdownTimer.classList.add('d-none');
            this.timeRemainingDisplay.textContent = `${this.EXAM_DURATION_SECONDS}.00`;
            
            console.log("AIQuiz DOM 元素初始化成功。");
            return true;
        } catch (e) {
            console.error("初始化 AIQuiz DOM 時發生錯誤:", e);
            return false;
        }
    },

    // --- (計時器邏輯 保持不變) ---
    updateCountdown: function() {
        const elapsed = (Date.now() - this.startTime) / 1000;
        const remaining = Math.max(0, this.EXAM_DURATION_SECONDS - elapsed);
        if (remaining <= 0.01) {
            this.timeRemainingDisplay.textContent = "0.00";
            this.stopCountdown();
            return; 
        }
        this.timeRemainingDisplay.textContent = remaining.toFixed(2);
        if (remaining <= 3) {
            this.timeRemainingDisplay.classList.remove('text-primary');
            this.timeRemainingDisplay.classList.add('text-danger');
        } else {
            this.timeRemainingDisplay.classList.remove('text-danger');
            this.timeRemainingDisplay.classList.add('text-primary');
        }
    },
    startCountdown: function() {
        this.stopCountdown(); 
        this.countdownTimer.classList.remove('d-none'); 
        this.timeRemainingDisplay.textContent = `${this.EXAM_DURATION_SECONDS}.00秒`;
        this.timeRemainingDisplay.classList.remove('text-danger');
        this.timeRemainingDisplay.classList.add('text-primary');
        this.startTime = Date.now();
        this.countdownInterval = setInterval(this.updateCountdown.bind(this), 50);
    },
    stopCountdown: function() {
        if (this.countdownInterval !== null) {
            clearInterval(this.countdownInterval);
            this.countdownInterval = null;
        }
        if (this.countdownTimer) {
            this.countdownTimer.classList.add('d-none');
        }
        if (this.timeRemainingDisplay) {
            this.timeRemainingDisplay.textContent = `${this.EXAM_DURATION_SECONDS}.00`;
        }
    },
    
    // --- (抓取節點 保持不變) ---
    formatLandmarks: function(results) {
        const left_landmarks = [];
        const right_landmarks = [];
        if (results.multiHandLandmarks) {
            results.multiHandLandmarks.forEach((landmarks, index) => {
                const handType = results.multiHandedness[index].label;
                if (handType === 'Left') {
                    left_landmarks.push(landmarks.map(lm => [lm.x, lm.y, lm.z]));
                } else if (handType === 'Right') {
                    right_landmarks.push(landmarks.map(lm => [lm.x, lm.y, lm.z]));
                }
            });
        }
        const zeroHand = Array(21).fill([0, 0, 0]);
        const leftOutput = left_landmarks.length > 0 ? left_landmarks[0] : zeroHand;
        const rightOutput = right_landmarks.length > 0 ? right_landmarks[0] : zeroHand;
        return { left: leftOutput, right: rightOutput };
    },

    // --- (判斷邏輯 保持不變) ---
    showFeedback: function(isSuccess, message) {

        // 清理狀態 (保持不變)
        this.matchHistory = [];
        this.predictionData = [];
        this.frameCounter = 0;
        this.pendingJudge = false;
        clearTimeout(this.timeoutHandle);
        clearTimeout(this.judgeDelayHandle);
        this.stopCountdown();
        this.isFirstFrameProcessed = false;
        
        // 停止鏡頭 (保持不變)
        this.stopCamera();

        //呼叫 quiz.js 的回呼函式，告訴它結果
        if (this.onCompleteCallback) {
            this.onCompleteCallback(isSuccess);
        }
    },
    checkSmoothing: function(predictedLabel, confidence) {
        const currentTarget = this.targetSignWord; 
        const isMatch = predictedLabel === currentTarget && confidence > this.CONFIDENCE_THRESHOLD;
        this.matchHistory.push(isMatch);
        if (this.matchHistory.length > this.HISTORY_LENGTH) 
            this.matchHistory.shift();
        const successfulMatches = this.matchHistory.filter(Boolean).length;
        this.predictionDisplayDebug.textContent += `\n平滑狀態: ${successfulMatches} / ${this.HISTORY_LENGTH} 幀匹配，需達標: ${this.MATCH_THRESHOLD}`;
        if (!this.pendingJudge && successfulMatches >= this.MATCH_THRESHOLD) {
            this.pendingJudge = true;
            this.showFeedback(true, `正確！`);
        }
    },
    sendToAPI: async function(historyData) {
        try {
            const leftFrames = historyData.map(d => d.left);
            const rightFrames = historyData.map(d => d.right);
            const response = await axios.post(this.FLASK_API_URL, {
                left: leftFrames,
                right: rightFrames
            });
            const result = response.data;
            const confidencePercent = (result.confidence * 100).toFixed(2);
            this.predictionDisplayDebug.textContent = `狀態: 鏡頭運行中... (API 成功)\n` +
                                                 `預測結果 (中): ${result.label}\n` +
                                                 `信心度: ${confidencePercent}%\n`;
            if (!this.pendingJudge) this.checkSmoothing(result.label, result.confidence);
        } 
        catch (error) {
            if (error.code === 'ERR_NETWORK' || error.response?.status >= 500) {
                this.predictionDisplayDebug.textContent = `狀態: 鏡頭運行中... (API 錯誤)\n` +
                                                     `連線錯誤或後端模型未運行 (請檢查 Flask 伺服器狀態)`;
            } else {
                this.predictionDisplayDebug.textContent = `狀態: 鏡頭運行中... (API 錯誤)\n` +
                                                     `發生錯誤: ${error.message}`;
            }
            this.matchHistory = [];
        }
    },

    // --- (核心處理 保持不變) ---
    onResults: function(results) {
        if (!this.isCameraRunning) return;
        this.canvasElement.width = results.image.width; 
        this.canvasElement.height = results.image.height; 
        const canvasWidth = this.canvasElement.width;
        const canvasHeight = this.canvasElement.height;
        this.canvasCtx.save();
        this.canvasCtx.clearRect(0, 0, canvasWidth, canvasHeight);
        this.canvasCtx.drawImage(results.image, 0, 0, canvasWidth, canvasHeight);
        if (results.multiHandLandmarks && typeof HAND_CONNECTIONS !== 'undefined') {
            if (this.isCameraRunning && !this.isFirstFrameProcessed) {
                this.isFirstFrameProcessed = true;
                this.startCountdown(); 
                this.timeoutHandle = setTimeout(() => {
                    if (!this.pendingJudge) {
                        this.showFeedback(false, `判定失敗！`);
                    }
                }, this.EXAM_DURATION_SECONDS * 1000);
                this.statusMessage.textContent = `鏡頭已啟動。請做出 "${this.targetSignWord}" 的動作。`;
            }
            for (const landmarks of results.multiHandLandmarks) {
                //手部骨架描點
                // drawConnectors(this.canvasCtx, landmarks, HAND_CONNECTIONS, {color: '#00FF00', lineWidth: 4});
                // drawLandmarks(this.canvasCtx, landmarks, {color: '#FF0000', lineWidth: 2});
            }
            const currentLandmarks = this.formatLandmarks(results);
            this.predictionData.push(currentLandmarks);
            if (this.predictionData.length > this.MAX_FRAME_HISTORY) {
                this.predictionData.shift(); 
            }
            if (this.frameCounter % this.API_SEND_INTERVAL === 0 && this.predictionData.length === this.MAX_FRAME_HISTORY) {
                this.sendToAPI(this.predictionData);
            }
            this.frameCounter++;
        } 
        this.canvasCtx.restore();
    },

    // --- (攝影機控制 已修正) ---
    stopCamera: function() {
        console.log("嘗試停止鏡頭...");
        if (this.cameraStream) {
            this.cameraStream.stop();
            this.cameraStream = null;
        }
        this.isCameraRunning = false;
        
        if (this.cameraToggleButton) {
            this.cameraToggleButton.find('p').text('啟動鏡頭'); 
            this.cameraToggleButton.removeClass('btn-danger'); 
            this.cameraToggleButton.addClass('btn-primary'); 
            this.cameraToggleButton.prop('disabled', false); 
        }

        if (this.statusMessage) {
            this.statusMessage.textContent = "鏡頭已停止。";
        }
        if (this.predictionDisplayDebug) {
            this.predictionDisplayDebug.style.display = 'none'; 
        }
        this.predictionData = [];
        this.matchHistory = [];
        this.frameCounter = 0;
        this.isFirstFrameProcessed = false;
        clearTimeout(this.timeoutHandle);
        clearTimeout(this.judgeDelayHandle);
        this.stopCountdown();
    },
    toggleCamera: function() {
        if (this.isCameraRunning) {
            this.stopCamera();
            return;
        }

        // 啟動邏輯
        this.cameraToggleButton.find('p').text('載入中...'); 
        this.cameraToggleButton.prop('disabled', true); 
        this.statusMessage.textContent = "正在請求鏡頭權限...";
        
        try {
            if (typeof Camera === 'undefined') {
                throw new Error("Camera 函式未定義。請檢查 camera_utils.js 是否載入成功。");
            }
            
            this.cameraStream = new Camera(this.videoElement, {
                onFrame: async () => {
                    if (this.hands) { 
                        await this.hands.send({ image: this.videoElement });
                    }
                },
            });

            this.cameraStream.start()
                .then(() => {
                    this.isCameraRunning = true;
                    this.videoElement.play();
                    
                    this.cameraToggleButton.find('p').text('停止鏡頭');
                    this.cameraToggleButton.prop('disabled', false);
                    this.cameraToggleButton.removeClass('btn-primary');
                    this.cameraToggleButton.addClass('btn-danger'); 

                    this.statusMessage.textContent = `鏡頭已啟動。請做出 "${this.targetSignWord}" 的動作。(等待 MediaPipe 載入...)`;
                    this.predictionDisplayDebug.textContent = "狀態: 鏡頭運行中...";
                })
                .catch(error => {
                    console.error("無法啟動鏡頭 (Promise Catch):", error);
                    let errorName = error.name || error.message;
                    let displayMessage = `錯誤：無法存取鏡頭。請檢查權限及是否有其他程式佔用。錯誤類型: ${errorName}`;
                    
                    if (errorName === 'NotFoundError') {
                         displayMessage = "錯誤：找不到鏡頭設備。請確認鏡頭是否連接正確或內建鏡頭是否啟用。";
                    }

                    this.statusMessage.textContent = displayMessage;
                    
                    this.cameraToggleButton.find('p').text('啟動鏡頭');
                    this.cameraToggleButton.prop('disabled', false);
                    this.cameraToggleButton.removeClass('btn-danger').addClass('btn-primary');

                    this.cameraStream = null;
                    this.isCameraRunning = false;
                    this.stopCountdown();
                });
        } catch (error) {
            console.error("啟動鏡頭時發生同步錯誤:", error);
            this.statusMessage.textContent = `嚴重錯誤：程式碼執行失敗。請檢查控制台。`;
            
            this.cameraToggleButton.find('p').text('啟動鏡頭');
            this.cameraToggleButton.prop('disabled', false);
            this.cameraToggleButton.removeClass('btn-danger').addClass('btn-primary');
            
            this.stopCountdown();
        }
    }
};