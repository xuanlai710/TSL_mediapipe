// js/person_profile.js

$(document).ready(function() {
    
    // 負責渲染課程列表
    function renderCollectedLessons() {
        const $container = $('#lessons-container');
        $container.empty();
        
        // ↓↓↓ (關鍵修正) 改從 currentUser 讀取資料 ↓↓↓
        const currentUser = JSON.parse(localStorage.getItem('currentUser'));
        let collectedLessons = currentUser ? (currentUser.collectedLessons || []) : [];
        // ↑↑↑ (修正結束) ↑↑↑

        if (collectedLessons.length === 0) {
            $container.html('<p class="text-center text-muted mt-5">您尚未收藏任何課程。</p>');
            return;
        }

        // 建立列表結構
        const $listGroup = $('<ul class="list-group"></ul>');
        
        collectedLessons.forEach(title => {
            const $lessonItem = $(`
                <li class="list-group-item d-flex justify-content-between align-items-center p-3">
                    <div>
                        <h6 class="mb-0 fw-bold">${title}</h6>
                    </div>
                    <button type="button" class="btn btn-sm btn-outline-danger remove-btn" data-title="${title}">
                        <i class="bi bi-trash-fill"></i> 移除
                    </button>
                </li>
            `);
            $listGroup.append($lessonItem);
        });
        
        $container.append($listGroup);
        
        // 綁定移除按鈕事件
        $('.remove-btn').on('click', handleRemoveLesson);
    }
    
    // 處理課程移除邏輯
    async function handleRemoveLesson() {
        const title = $(this).data('title');
        
        if (!confirm(`確定要移除「${title}」嗎？`)) {
            return;
        }

        const token = localStorage.getItem('token');
        if (!token) return;

        try {
            // 呼叫後端 API 移除
            const response = await axios.post(
                'http://localhost:3000/api/users/toggle-collection',
                { lessonTitle: title },
                { headers: { 'Authorization': `Bearer ${token}` } }
            );

            // 更新本地資料
            const updatedUser = response.data.user;
            localStorage.setItem('currentUser', JSON.stringify(updatedUser));
            
            // 重新渲染列表
            renderCollectedLessons();
            
            // 更新外部計數 (如果在個人檔案頁面)
            if ($('#collected-count-display').length > 0) {
                $('#collected-count-display').text(updatedUser.collectedLessons.length);
            }
            
            alert('已移除收藏');

        } catch (error) {
            console.error("移除失敗", error);
            alert('移除失敗，請檢查網路連線');
        }
    }

    // Offcanvas 顯示事件：打開時載入
    $('#offcanvasExample').on('show.bs.offcanvas', function () {
        // 隱藏篩選器
        $('#dropdownMenuButton').parent().hide(); 
        
        renderCollectedLessons(); 
        
        // 更新計數
        // ↓↓↓ (關鍵修正) 改從 currentUser 讀取 ↓↓↓
        const currentUser = JSON.parse(localStorage.getItem('currentUser'));
        let collectedLessons = currentUser ? (currentUser.collectedLessons || []) : [];
        
        if ($('#collected-count-display').length > 0) {
            $('#collected-count-display').text(collectedLessons.length);
        }
    });

    // 初次載入時更新計數
    const currentUser = JSON.parse(localStorage.getItem('currentUser'));
    let initialCollected = currentUser ? (currentUser.collectedLessons || []) : [];
    if ($('#collected-count-display').length > 0) {
        $('#collected-count-display').text(initialCollected.length);
    }
});