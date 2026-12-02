$(document).ready(function() {

    function updateMissionStatus() {
        // 1. 讀取使用者資料
        const currentUser = JSON.parse(localStorage.getItem('currentUser'));
        
        if (!currentUser) return;

        // --- 檢查任務 1：完成第一階段 ---
        if (currentUser.completedStages && currentUser.completedStages.includes("1")) {
            $('#mission-stage1-icon').removeClass('d-none'); // 顯示勾勾
        }

        // --- 檢查任務 2：每日打卡 ---
        if (currentUser.hasCheckedInToday) {
            $('#mission-checkin-icon').removeClass('d-none'); // 顯示勾勾
        }
    }

    updateMissionStatus();

    (function() {
        // 1. 檢查 localStorage 中是否有 token
        const token = localStorage.getItem('token');
        
        if (token) {
            // 2. 如果已登入，就去尋找所有會「打開登入彈窗」的「個人檔案」連結
            const $profileLinks = $('a[data-bs-target="#staticBackdrop"]');

            if ($profileLinks.length > 0) {
                // 3. 找到連結了！
                $profileLinks
                    .removeAttr('data-bs-toggle') 
                    .removeAttr('data-bs-target') 
                    .attr('href', '../個人檔案/person_web.html'); 
            }
        }
    })();
    let isLoginModal = true; 

    $('#staticBackdrop').on('show.bs.modal', function (event) {
        setupLoginModal(); 
    });
    
    function setupLoginModal() {
        isLoginModal = true;
        const $modal = $('#staticBackdrop');
        $modal.find('.modal-title').text('登入');
        $modal.find('.modal-footer button:eq(0)').text('註冊').removeClass('btn-primary').addClass('btn-secondary'); 
        $modal.find('.modal-footer button:eq(1)').text('確認').removeClass('btn-secondary').addClass('btn-primary'); 
        $modal.find('#account-input').val(''); 
        $modal.find('#password-input').val('');
    }

    function setupRegisterModal() {
        isLoginModal = false;
        const $modal = $('#staticBackdrop');
        $modal.find('.modal-title').text('註冊');
        $modal.find('.modal-footer button:eq(0)').text('登入').removeClass('btn-primary').addClass('btn-secondary');
        $modal.find('.modal-footer button:eq(1)').text('確認').removeClass('btn-secondary').addClass('btn-primary');
        $modal.find('#account-input').val(''); 
        $modal.find('#password-input').val('');
    }

    // 處理 Modal 腳部按鈕點擊
    $('#staticBackdrop').on('click', '.modal-footer button', function() {
        const $btn = $(this);
        
        if ($btn.text().trim() === '確認') {
            handleAuthAction();
            
        } else if ($btn.text().trim() === '註冊') {
            setupRegisterModal();
            
        } else if ($btn.text().trim() === '登入') {
            setupLoginModal();
        }
    });

async function handleAuthAction() {
    const $modal = $('#staticBackdrop');
    const account = $modal.find('#account-input').val().trim();
    const password = $modal.find('#password-input').val().trim();

    if (!account || !password) {
        alert('帳號和密碼都不能為空。');
        return;
    }

    const API_URL = 'http://localhost:3000/api/auth';

    if (isLoginModal) {
        // ** 登入邏輯 (呼叫後端 API) **
        try {
            // 1. 發送 POST 請求到 /login
            const response = await axios.post(`${API_URL}/login`, { 
                account: account, 
                password: password 
            });

            // 2. 登入成功！
            alert('登入成功！');

            // 3. (重要) 將「通行證 token」和「使用者資料」存到 localStorage
            localStorage.setItem('token', response.data.token);
            
            let user = response.data.user;
            if (user.avatar && !user.avatar.startsWith('http')) {
                user.avatar = 'http://localhost:3000' + user.avatar;
            }
            localStorage.setItem('currentUser', JSON.stringify(user));
            window.location.href = '../個人檔案/person_web.html';

        } catch (error) {
            // 5. 登入失敗 (顯示後端傳回的錯誤訊息)
            if (error.response) {
                alert('登入失敗：' + error.response.data.message);
            } else {
                alert('登入失敗：無法連接到伺服器。');
            }
        }

    } else {
        try {
            const response = await axios.post(`${API_URL}/register`, { 
                account: account, 
                password: password 
            });
            alert(response.data.message); // "註冊成功！"
            setupLoginModal();

        } catch (error) {
            if (error.response) {
                alert('註冊失敗：' + error.response.data.message);
            } else {
                alert('註冊失敗：無法連接到伺服器。');
            }
        }
    }
}
    // 僅在個人檔案頁面執行
    if ($('#persondata').length) { 
        const token = localStorage.getItem('token');
        const currentUserData = JSON.parse(localStorage.getItem('currentUser'));
        
        if (token && currentUserData) {
            // 載入個人資料到頁面
            loadProfile(currentUserData);
        } else {
            // 未登入，導向主頁
            alert('請先登入！');
            window.location.href = '../專題主頁/main_web.html'; 
            return;
        }

        //綁定到新的「編輯」按鈕
        $('#edit-profile-btn').on('click', function() {
            const $btn = $(this);
            const buttonText = $btn.text().trim(); 

            if (buttonText === '編輯') {
            enableEditing(); // 啟用編輯模式
            $btn.text('儲存');
            $btn.removeClass('btn-outline-secondary').addClass('btn-success');

        } else if (buttonText === '儲存') {

            // (呼叫 API)
            // 1. 讀取前端頁面上的新資料
            const newName = $('#edit-name').val().trim();
            const newHand = $('#persondata input[name="handOptions"]:checked').val();
            const newGender = $('#persondata input[name="genderOptions"]:checked').val();
            const token = localStorage.getItem('token');

            if (!token) {
                alert('登入已逾時，請重新登入');
                return;
            }

            // 2. 建立一個IIFE (立即執行函式) 來處理非同步
            (async () => {
                try {
                    // 3. 呼叫我們的新 API
                    const response = await axios.post(
                        'http://localhost:3000/api/users/update-profile',
                        { 
                            name: newName, 
                            hand: newHand, 
                            gender: newGender 
                        },
                        {
                            headers: { 'Authorization': `Bearer ${token}` }
                        }
                    );

                    // 4. 成功！更新 localStorage
                    let updatedUser = response.data.user;
                    
                    // 組合為絕對路徑
                    if (updatedUser.avatar && !updatedUser.avatar.startsWith('http')) {
                        updatedUser.avatar = 'http://localhost:3000' + updatedUser.avatar;
                    }
                    localStorage.setItem('currentUser', JSON.stringify(updatedUser));

                    // 5. 恢復按鈕狀態
                    $btn.text('編輯');
                    $btn.removeClass('btn-success').addClass('btn-outline-secondary');
                    disableEditing(); 

                    alert(response.data.message);

                } catch (error) {
                    alert('儲存失敗：' + error.response.data.message);
                }
            })();
        }
        });
        
        //處理檔案上傳的事件
        $('#avatar-upload-input').on('change', async function(e) {
            const file = e.target.files[0];
            if (!file) {
                return;
            }

            // 1. 建立 FormData
            const formData = new FormData();
            formData.append('avatar', file);

            // 2. 取得 token
            const token = localStorage.getItem('token');
            if (!token) {
                alert('登入已逾時，請重新登入');
                return;
            }

            try {
                // 3. 顯示載入中... (可選)
                $('#profile-avatar-img').css('opacity', 0.5);

                // 4. 呼叫後端 API
                const response = await axios.post(
                    'http://localhost:3000/api/users/upload-avatar',
                    formData,
                    {
                        headers: {
                            'Content-Type': 'multipart/form-data',
                            'Authorization': `Bearer ${token}` // 攜帶 token
                        }
                    }
                );

                // 5. 上傳成功
                const updatedUser = response.data.user;
                
                // 6. 更新畫面上的圖片
                const newAvatarUrl = 'http://localhost:3000' + updatedUser.avatar;
                $('#profile-avatar-img').attr('src', newAvatarUrl).css('opacity', 1);

                // 7. (重要!) 更新 localStorage
                let currentUser = JSON.parse(localStorage.getItem('currentUser'));
                currentUser.avatar = newAvatarUrl;
                localStorage.setItem('currentUser', JSON.stringify(currentUser));
                
                alert('頭像更新成功！');

            } catch (error) {
                $('#profile-avatar-img').css('opacity', 1);
                alert('上傳失敗：' + error.response.data.message);
            }
        });
        
        
        // 登出按鈕
        $('#logout-btn').on('click', function(e) {
            e.preventDefault();
            handleLogout();
        });
    }
    function loadProfile(user) {
        // 姓名
        $('#persondata li:eq(0)').html(`<strong>名稱：</strong><span id="profile-name">${user.name}</span>`);
        
        // 用戶編號 (使用 ID)
        $('#persondata li:eq(1)').html(`<strong>用戶編號：</strong><span class="badge bg-info">${user.id}</span>`); // (修改) 使用 user.id

        // 慣用手
        $(`#persondata input[name="handOptions"][value="${user.hand}"]`).prop('checked', true);
        
        // 性別
        $(`#persondata input[name="genderOptions"][value="${user.gender}"]`).prop('checked', true);
        
        // 頭像
        $('#persondata img').attr('src', user.avatar);

        // 讀取打卡狀態
        const loginDays = user.loginDays || 0;
        const hasCheckedInToday = user.hasCheckedInToday || false;

        // 更新天數
        $('.login-days-text').text(loginDays);

        // 更新按鈕
        const $checkinBtn = $('.check-in-btn');
        if (hasCheckedInToday) {
            $checkinBtn.text('今日已打卡').prop('disabled', true);
        } else {
            $checkinBtn.text('打卡').prop('disabled', false);
        }


        disableEditing();

        // 1. 讀取已學習CHECK的課程清單 (從 user 物件)
        const checkedLessons = user.checkedLessons || [];
        const checkedCount = checkedLessons.length;

        const collectedLessons = user.collectedLessons || [];
        const collectedCount = collectedLessons.length;

        // 2. 更新畫面上的數字
        $('#completed-count-display').text(checkedCount); 
        $('#collected-count-display').text(collectedCount);
        
        // 1. 讀取已完成的關卡
        const completedStages = user.completedStages || [];
        const completedStageCount = completedStages.length;

        // 同時更新「個人檔案頁面」與「側邊欄」的 ID
        $('#completed-stages-count').text(completedStages.length);
        $('#completed-lessons-count').text(checkedLessons.length);
        
        // 更新收藏數 (針對兩個可能的 ID 都做更新)
        $('#collected-count').text(collectedLessons.length);         
        $('#collected-count-display').text(collectedLessons.length);  

        // 2. 設定總關卡數
        const totalStages = 5; 

        // 3. 計算百分比 (基於關卡)
        let progressPercent = 0;
        if (totalStages > 0) {
            progressPercent = Math.round((completedStageCount / totalStages) * 100);
            if (progressPercent > 100) progressPercent = 100;
        }

        // 4. 更新進度條
        $('#overall-progress-bar')
            .css('width', progressPercent + '%') 
            .attr('aria-valuenow', progressPercent) 
            .text(progressPercent + '%'); 
            
        if (progressPercent === 100) {
            $('#overall-progress-bar').removeClass('bg-info').addClass('bg-success');
        }

        // 1. 準備數據
        const stageStats = user.stageStats || {}; 
        const labels = ["關卡1", "關卡2", "關卡3", "關卡4", "關卡5"];
        const accuracyData = [];

        for (let i = 1; i <= 5; i++) {
            const stat = stageStats[i.toString()];
            if (stat && stat.totalCount > 0) {
                const acc = Math.round((stat.correctCount / stat.totalCount) * 100);
                accuracyData.push(acc);
            } else {
                accuracyData.push(0); 
            }
        }

        // 2.監聽 Modal 的「顯示後 (shown)」事件
        $('#statsModal').off('shown.bs.modal').on('shown.bs.modal', function () {
            
            const ctx = document.getElementById('statsChart');
            
            if (ctx) {
                // 如果舊圖表存在，先銷毀
                if (window.myStatsChart) {
                    window.myStatsChart.destroy();
                }

                // 3. 繪製新圖表
                window.myStatsChart = new Chart(ctx, {
                    type: 'bar', 
                    data: {
                        labels: labels,
                        datasets: [{
                            label: '正確率 (%)',
                            data: accuracyData, // 使用上面計算好的數據
                            backgroundColor: 'rgba(54, 162, 235, 0.6)',
                            borderColor: 'rgba(54, 162, 235, 1)',
                            borderWidth: 1,
                            borderRadius: 5
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false, // 讓圖表填滿 Modal 高度
                        scales: {
                            y: {
                                beginAtZero: true,
                                max: 100, 
                                ticks: { stepSize: 20 }
                            }
                        },
                        plugins: {
                            legend: { display: false }
                        }
                    }
                });
            }
        });
    }

    function enableEditing() {
    const $nameSpan = $('#profile-name');
    const currentName = $nameSpan.text();

    $nameSpan.replaceWith(`<input type="text" class="form-control-sm" id="edit-name" value="${currentName}">`);
    $('#persondata input[name="handOptions"]').prop('disabled', false);
    $('#persondata input[name="genderOptions"]').prop('disabled', false);

    // 點擊圖片時，觸發隱藏的 file input
    $('#profile-avatar-img').css('cursor', 'pointer').on('click', () => {
        $('#avatar-upload-input').click(); 
    });
}
    
    function disableEditing() {
    const $nameInput = $('#edit-name');
    if ($nameInput.length) {
        const newName = $nameInput.val();
        $nameInput.replaceWith(`<span id="profile-name">${newName}</span>`);
    }

    $('#persondata input[name="handOptions"]').prop('disabled', true);
    $('#persondata input[name="genderOptions"]').prop('disabled', true);

    // 移除點擊事件
    $('#profile-avatar-img').css('cursor', 'default').off('click');
}


    //處理登出邏輯
    function handleLogout() {
        localStorage.removeItem('token');
        localStorage.removeItem('currentUser');
        alert('您已登出。');
        window.location.href = '../專題主頁/main_web.html';
    }
    
    // 檢查頁面上是否存在 .pdata 容器
    if ($('.pdata').length > 0) {
    
        const token = localStorage.getItem('token');
        const currentUserData = JSON.parse(localStorage.getItem('currentUser'));
        
        if (token && currentUserData) {
            // --- 使用者已登入 ---
            renderLoggedInSidebar(currentUserData); 
        } else {
            // --- 使用者未登入 ---
            renderLoggedOutSidebar();
        }
    }

    function renderLoggedOutSidebar() {
        const loggedOutHtml = `
            <p>個人檔案</p>
            <div class="preson_state">
                <p>請先點擊上方 "個人檔案" <br>做登入/註冊</p>
            </div>`;
        
        $('.pdata').html(loggedOutHtml);
    }

    // 渲染「登入」狀態的側邊欄
   function renderLoggedInSidebar(user) {

        // 1. 準備數據
        const checkedLessons = user.checkedLessons || []; 
        const collectedLessons = user.collectedLessons || [];
    
        const loginDays = user.loginDays || 0;
        const hasCheckedInToday = user.hasCheckedInToday || false;
        const checkinBtnText = hasCheckedInToday ? "今日已打卡" : "打卡";
        const checkinBtnDisabled = hasCheckedInToday ? "disabled" : "";

        // 修正頭像路徑
        let avatarUrl = user.avatar;
        if (avatarUrl && !avatarUrl.startsWith('http')) {
            avatarUrl = 'http://localhost:3000' + avatarUrl;
        }
        
        let statsTitle = "已完成課程"; 
        let statsNumber = checkedLessons.length; 

        const loggedInHtml = `
            <p>個人檔案</p>
            <div class="preson_state">
                <div class="text-center">
                    <img src="${avatarUrl}" class="img-fluid rounded-circle border p-1" style="width: 100px; height: 100px;" alt="用戶頭像">
                </div>
                <div class="p_name">
                    <p>${user.name}</p>
                    <span class="badge bg-info">${user.id}</span>
                </div>
                <div class="text-center"> 
                    <div class="col">
                        <div class="card bg-light p-3 h-100">
                            <p class="text-secondary mb-1 small">${statsTitle}</p>
                            <h3 class="text-primary fw-bold mb-0">${statsNumber}</h3> 
                        </div>
                    </div>
                    <div class="col">
                        <div class="card bg-light p-3 h-100">
                            <p class="text-secondary mb-1 small">登入天數</p>
                            <h3 class="text-dark fw-bold mb-1 login-days-text">${loginDays}</h3> 
                            <button class="btn btn-sm btn-outline-warning mt-1 check-in-btn" ${checkinBtnDisabled}>${checkinBtnText}</button>
                        </div>
                    </div>
                    <div class="col">
                        <div class="card bg-light p-3 h-100">
                            <p class="text-secondary mb-1 small">已收藏</p>
                            <h3 id="collected-count-display" class="text-danger fw-bold mb-1">${collectedLessons.length}</h3> 
                            <a href="#" class="small text-sm text-decoration-none" id="sidebar-view-collected" data-bs-toggle="offcanvas" data-bs-target="#offcanvasExample" role="button" aria-controls="offcanvasExample">查看</a>
                        </div>
                    </div>
                </div>
            </div>`;

        $('.pdata').html(loggedInHtml);

    }
    

// 打卡按鈕點擊

$('body').on('click', '.check-in-btn', async function() {
    const $btn = $(this); // 您點擊的按鈕

    // 取得 token
    const token = localStorage.getItem('token');
    if (!token) {
        alert('請先登入');
        return;
    }

    // 禁用按鈕，防止重複點擊
    $btn.prop('disabled', true).text('處理中...');

    try {
        // 1. 呼叫後端 API
        const response = await axios.post(
            'http://localhost:3000/api/users/check-in',
            {},
            {
                headers: { 'Authorization': `Bearer ${token}` }
            }
        );

        // 2. 成功！
        const newStatus = response.data;
        alert(newStatus.message); 

        // 3. 更新畫面上所有的「天數」和「按鈕」
        $('.login-days-text').text(newStatus.loginDays);
        $('.check-in-btn').text('今日已打卡').prop('disabled', true);

        // 4. (重要!) 更新 localStorage
        let currentUser = JSON.parse(localStorage.getItem('currentUser'));
        currentUser.loginDays = newStatus.loginDays;
        currentUser.hasCheckedInToday = true;
        localStorage.setItem('currentUser', JSON.stringify(currentUser));

        updateMissionStatus();

    } catch (error) {
        // 5. 失敗 (例如 409 "已打卡" 或 500 錯誤)
        if (error.response) {
            alert(error.response.data.message);
            // 如果是 409 (已打卡)，也把按鈕狀態更新
            if (error.response.status === 409) {
                 $('.check-in-btn').text('今日已打卡').prop('disabled', true);
            } else {
                // 其他錯誤，把按鈕恢復
                $btn.prop('disabled', false).text('打卡');
            }
        } else {
            alert('打卡失敗：無法連接到伺服器');
            $btn.prop('disabled', false).text('打卡');
        }
    }
});

});