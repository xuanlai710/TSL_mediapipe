$(document).ready(function() {

    // --- 1. 題目資料庫 ---
    let quizData = [];

    // --- 2. 狀態變數 ---
    let currentQuestionIndex = 0;
    let totalQuestions = 0;
    let currentStage = "1"; 
    let selectedAnswer = null; 

    // --- 3. DOM 元素快取 ---
    const quizContent = $('#quiz-content');
    const progressBar = $('#progress-bar');
    const btnSkip = $('#btn-skip');
    const btnCheck = $('#btn-check');
    const feedbackSection = $('#feedback-section');
    const feedbackImg = $('#feedback-img');
    const feedbackText = $('#feedback-text');
    const correctAnswerText = $('#correct-answer-text');
    const btnBackToMenu = $('#btn-back-to-menu');
    const footerSection = $('#footer-section');

    // --- 抓取題目 API (保持不變) ---
    async function fetchQuizData(stage) {
        const API_URL = `http://localhost:3000/api/quiz/${stage}`;
        try {
            const response = await axios.get(API_URL);
            quizData = response.data;
            totalQuestions = quizData.length;
            return true; 
        } catch (error) {
            console.error('抓取題目失敗:', error);
            let errorMessage = '無法載入題目。';
            if (error.response && error.response.status === 404) {
                errorMessage = `找不到關卡 ${stage} 的題目。`;
            } else if (error.response) {
                errorMessage = '伺服器錯誤：' + (error.response.data.message || '請稍後再試');
            }
            quizContent.html(`<div class="faq"><p class="titlefaq text-danger">${errorMessage}</p><p>請確認後端伺服器是否已啟動，或此關卡是否已在 MongoDB 中新增題目。</p></div>`);
            footerSection.hide(); 
            return false;
        }
    }


    // --- 4. 核心功能 (已修改) ---

    /** 載入指定索引的題目 */
    function loadQuestion(index) {
        if (index >= totalQuestions) {
            showQuizComplete();
            return;
        }

        const question = quizData[index];
        let html = '';

        // (修改) 移除 'videoOptionSelect'
        if (question.type === 'imageSelect') {
            html = buildImageSelectLayout(question);
        } else if (question.type === 'gifSelect') {
            html = buildGifSelectLayout(question);
        } 
        // --- (新功能) 整合 AI 測驗 ---
        else if (question.type === 'signLanguageExam') {
            
            resetFooter();

            // 傳入 AI 測驗需要的 DOM 元素和回呼函式
            AIQuiz.init(
                question,
                quizContent, 
                btnCheck, 
                btnSkip, 
                progressBar,
                handleAIQuizComplete 
            );
            // 調整 UI 狀態
            updateProgress(); // 更新進度條
            btnSkip.show(); // 顯示跳過按鈕
            
            btnCheck.find('p').text('啟動鏡頭'); 
            btnCheck.removeClass('disabled').prop('disabled', false);
            return; 
        }
        // --- (新功能結束) ---
        else {
            console.error("未知的題目類型:", question.type);
            html = `<p class="text-danger">錯誤：未知的題目類型 ${question.type}</p>`;
        }

        quizContent.html(html);
        updateProgress();
        resetFooter(); // (非 AI 關卡在這裡呼叫)
    }
    
    // --- (新功能) AI 測驗完成時的回呼函式 ---
    function handleAIQuizComplete(isSuccess) {
        selectedAnswer = isSuccess ? quizData[currentQuestionIndex].correctAnswer : null;
        showFeedback(isSuccess, false);
    }
    
    // --- (Build 函式 保持不變) ---
    function buildImageSelectLayout(question) {
        const optionsHtml = question.options.map((option, index) => `
            <button class="ans answer-option" data-value="${option.text}">
                <div class="card" style="width: 15rem; height: 21rem;">
                    <img src="${option.image}" class="card-img-top" alt="${option.text}">
                    <div class="card-body">
                        <h5 class="card-title">答案</h5>
                        <p class="card-text">${index + 1}</p>
                    </div>
                </div>
            </button>
        `).join('');
        return `
            <div class="faq1">
                <div class="titlebal">
                    <p class="titlefaq">請問哪一個是</p>
                    <p id="titlechange">${question.questionText}</p>
                </div>
                <div class="selection">
                    ${optionsHtml}
                </div>
            </div>`;
    }

    function buildGifSelectLayout(question) {
        const optionsHtml = question.options.map((option, index) => `
            <a href="#" class="w-100 d-flex align-items-center p-3 border border-secondary rounded text-decoration-none answer-option" data-value="${option.text}">
                <span class="d-inline-block border border-secondary rounded px-2 py-1 me-3">
                    ${index + 1}
                </span>
                <span>${option.text}</span> 
            </a>
        `).join('');
        return `
            <div class="faq2" style="width: 25rem;"> 
                <p class="titlefaq">根據動圖選擇正確的答案</p> 
                <div style="width: 40rem;" id="titlechange">
                    <img src="${question.mediaUrl}" alt="Sign Language GIF" class="img-fluid rounded border"> 
                </div>
                <div class="d-flex flex-column gap-2 mt-3" style="width: 30rem;">
                    ${optionsHtml}
                </div>
            </div>`;
    }

    // --- (Footer/Feedback 函式 保持不變) ---
    
    function updateProgress() {
        if (totalQuestions === 0) return; 
        const progressPercent = ((currentQuestionIndex) / totalQuestions) * 100;
        progressBar.css('width', progressPercent + '%').attr('aria-valuenow', progressPercent);
    }

    function resetFooter() {
        footerSection.removeClass('bg-success-subtle bg-danger-subtle');
        selectedAnswer = null;
        feedbackSection.hide();
        correctAnswerText.hide();
        btnSkip.show();
        btnBackToMenu.hide(); 
        
        btnCheck.addClass('disabled btn-primary')
                .removeClass('btn-success btn-danger')
                .prop('disabled', true);
        
        btnCheck.find('p').text('繼續');
                
        $('.answer-option').removeClass('selected');
    }

    function showQuizComplete() {
        quizContent.html('<div class="faq"><p class="titlefaq">恭喜您！</p><p id="titlechange">已完成所有關卡</p></div>');
        progressBar.css('width', '100%').attr('aria-valuenow', 100).removeClass('bg-info').addClass('bg-success');
        btnSkip.hide();
        btnCheck.hide();
        feedbackSection.hide();
        btnBackToMenu.show();

        const token = localStorage.getItem('token');
        
        if (currentStage && token) {
            axios.post('http://localhost:3000/api/users/complete-stage', 
                { stage: currentStage },
                { headers: { 'Authorization': `Bearer ${token}` } }
            )
            .then(response => {
                console.log('關卡進度已儲存至資料庫');
                //更新本地的使用者資料，保持同步
                localStorage.setItem('currentUser', JSON.stringify(response.data.user));
            })
            .catch(err => {
                console.error('儲存進度失敗:', err);
            });
        }
    }

    function checkAnswer() {
        const currentQuestion = quizData[currentQuestionIndex];
        const isCorrect = (selectedAnswer === currentQuestion.correctAnswer);
        showFeedback(isCorrect, false);
    }

    function showFeedback(isCorrect, isSkipped) {
        btnSkip.hide(); 
        
        if (AIQuiz.isCameraRunning) {
            AIQuiz.destroy();
        }

        const footer = footerSection;
        footer.removeClass('bg-success-subtle bg-danger-subtle');
        
        btnCheck.removeClass('btn-success btn-danger').addClass('btn-primary');
        
        let correctAnswer = "N/A";
        let currentType = "unknown";
        if (quizData[currentQuestionIndex]) {
            correctAnswer = quizData[currentQuestionIndex].correctAnswer;
            currentType = quizData[currentQuestionIndex].type;
        }

        if (isSkipped) {
            // --- 跳過 (視為錯誤) ---
            feedbackImg.attr('src', '../img/wrong.png'); 
            feedbackText.text('錯誤');
            
            // 如果不是 AI 實作題，才顯示正確答案
            if (currentType !== 'signLanguageExam') {
                correctAnswerText.text('正確答案: ' + correctAnswer).show();
            } else {
                correctAnswerText.hide();
            }
            
            footer.addClass('bg-danger-subtle'); 
            btnCheck.removeClass('btn-primary').addClass('btn-danger');

        } else if (isCorrect) {
            // --- 答對 ---
            feedbackImg.attr('src', '../img/right.png'); 
            feedbackText.text('太棒了');
            correctAnswerText.hide();
            footer.addClass('bg-success-subtle'); 
            btnCheck.removeClass('btn-primary').addClass('btn-success');

        } else {
            // --- 答錯 ---
            feedbackImg.attr('src', '../img/wrong.png');
            feedbackText.text('錯誤');
            
            //如果不是 AI 實作題，才顯示正確答案
            if (currentType !== 'signLanguageExam') {
                correctAnswerText.text('正確答案: ' + correctAnswer).show();
            } else {
                correctAnswerText.hide();
            }

            footer.addClass('bg-danger-subtle'); 
            btnCheck.removeClass('btn-primary').addClass('btn-danger');
        }

        feedbackSection.css('display', 'flex');
        btnCheck.removeClass('disabled').prop('disabled', false).find('p').text('下一題');

        const token = localStorage.getItem('token');
        if (token && currentStage) {
             axios.post('http://localhost:3000/api/users/record-quiz-result', 
                { 
                    stage: currentStage, 
                    isCorrect: isCorrect 
                },
                { headers: { 'Authorization': `Bearer ${token}` } }
            ).catch(err => console.error("紀錄失敗", err));
        }
    }


    // --- 5. 事件監聽 (已修改) ---

    // (A) 監聽答案選擇 (保持不變)
    quizContent.on('click', '.answer-option', function(e) {
        e.preventDefault(); 
        $('.answer-option').removeClass('selected');
        $(this).addClass('selected');
        selectedAnswer = $(this).data('value');
        btnCheck.removeClass('disabled').prop('disabled', false);
    });

    // (B) 監聽「繼續 / 下一題」按鈕 (已修改)
    btnCheck.on('click', function() {
        if ($(this).prop('disabled')) return; 
        
        const buttonText = $(this).find('p').text();

        if (buttonText === '繼續') {
            checkAnswer();
        } else if (buttonText === '下一題') {
            if (AIQuiz.isCameraRunning) {
                AIQuiz.destroy();
            }
            currentQuestionIndex++;
            loadQuestion(currentQuestionIndex);
        } 
        // --- (新功能) 處理 AI 測驗按鈕 ---
        else if (buttonText === '啟動鏡頭') {
            AIQuiz.toggleCamera();
        } else if (buttonText === '停止鏡頭') {
            AIQuiz.toggleCamera();
        }
    });

    // (C) 監聽「跳過」按鈕 (保持不變)
    btnSkip.on('click', function() {
        if (AIQuiz.isCameraRunning) {
            AIQuiz.destroy();
        }
        showFeedback(false, true); 
    });


    // --- 6. 啟動測驗 (保持不變) ---
    async function initializeQuiz() {
        const urlParams = new URLSearchParams(window.location.search);
        currentStage = urlParams.get('stage');

        if (!currentStage) {
            quizContent.html(`<div class="faq"><p class="titlefaq text-danger">錯誤：未指定關卡。</p><p>請從「挑戰」頁面點擊關卡連結進入。</p></div>`);
            footerSection.hide();
            return;
        }
        
        const success = await fetchQuizData(currentStage);
        
        if (success && totalQuestions > 0) {
            loadQuestion(currentQuestionIndex);
        } else if (success && totalQuestions === 0) {
            quizContent.html(`<div class="faq"><p class="titlefaq text-info">此關卡 (Stage ${currentStage}) 目前沒有題目。</p></div>`);
            footerSection.hide();
        }
    }

    initializeQuiz();
});