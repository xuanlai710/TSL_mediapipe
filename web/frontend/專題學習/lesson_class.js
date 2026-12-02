// js/lesson_actions.js

$(document).ready(function() {
    
    // 1. 初始化同步：從後端獲取最新資料並更新畫面

    async function syncUserData() {
        const token = localStorage.getItem('token');
        if (!token) return; 

        try {
            const currentUser = JSON.parse(localStorage.getItem('currentUser'));
            
            if (currentUser) {
                // 更新側邊欄數字
                updateSidebarCounts(currentUser);
                // 更新按鈕狀態
                initLessonButtons(currentUser);
            }
            
        } catch (error) {
            console.error("同步失敗", error);
        }
    }

    // 更新側邊欄的數字 (已完成課程 & 已收藏)
    function updateSidebarCounts(user) {
        if ($('.pdata').length === 0) return;

        // 更新「已完成課程」
        if (user.checkedLessons) {
            const completedCount = user.checkedLessons.length;
            $('.pdata .card:eq(0) h3').text(completedCount);
        }
        
        // 更新「已收藏」
        if (user.collectedLessons) {
            const collectedCount = user.collectedLessons.length;
            $('.pdata .card:eq(2) h3').text(collectedCount);
        }
    }

    // 初始化按鈕狀態 (打勾 & 收藏)
    function initLessonButtons(user) {
        const currentUser = user || JSON.parse(localStorage.getItem('currentUser'));
        
        if (currentUser) {
            $('.card').each(function() {
                const $card = $(this);
                const title = $card.data('title'); 
                
                // --- 處理 學習CHECK 按鈕 ---
                const $checkBtn = $card.find('.check-btn');
                if (currentUser.checkedLessons && currentUser.checkedLessons.includes(title)) {
                    $checkBtn.removeClass('btn-primary').addClass('btn-success')
                        .html('<i class="bi bi-check-circle-fill"></i> 已完成');
                } else {
                    $checkBtn.removeClass('btn-success').addClass('btn-primary')
                        .html('學習CHECK');
                }

                // --- 處理 收藏 按鈕 ---
                const $collectBtn = $card.find('.collect-btn');
                if (currentUser.collectedLessons && currentUser.collectedLessons.includes(title)) {
                    $collectBtn.removeClass('btn-danger').addClass('btn-success')
                        .html('<i class="bi bi-bookmark-check-fill"></i> 已收藏');
                } else {
                    $collectBtn.removeClass('btn-success').addClass('btn-danger')
                        .html('收藏');
                }
            });
        }
    }

    // 頁面載入時執行同步
    syncUserData();


    // 2. 「學習CHECK」按鈕點擊事件 (保持不變)

    $('body').off('click', '.check-btn').on('click', '.check-btn', async function(e) {
        e.preventDefault();
        const $btn = $(this);
        const lessonTitle = $btn.closest('.card').data('title');
        
        handleToggleAction($btn, lessonTitle, 'toggle-lesson');
    });

    // 3. 「收藏」按鈕點擊事件 (升級為 API)
    $('body').off('click', '.collect-btn').on('click', '.collect-btn', async function(e) {
        e.preventDefault();
        const $btn = $(this);
        const lessonTitle = $btn.closest('.card').data('title');

        handleToggleAction($btn, lessonTitle, 'toggle-collection');
    });



    // 通用 API 處理函式 (處理 打勾 和 收藏)
    async function handleToggleAction($btn, lessonTitle, apiEndpoint) {
        const token = localStorage.getItem('token');
        if (!token) {
            alert('請先登入才能執行此操作！');
            return;
        }

        $btn.prop('disabled', true);

        try {
            // 呼叫後端 API
            const response = await axios.post(
                `http://localhost:3000/api/users/${apiEndpoint}`,
                { lessonTitle: lessonTitle },
                { headers: { 'Authorization': `Bearer ${token}` } }
            );

            // 更新成功
            const updatedUser = response.data.user;
            localStorage.setItem('currentUser', JSON.stringify(updatedUser));

            // 更新畫面 (按鈕 & 側邊欄)
            initLessonButtons(updatedUser);
            updateSidebarCounts(updatedUser);

        } catch (error) {
            console.error(error);
            if (error.response) {
                alert('操作失敗：' + error.response.data.message);
            } else {
                alert('操作失敗：無法連接伺服器');
            }
        } finally {
            $btn.prop('disabled', false);
        }
    }

});