var express = require('express');
var router = express.Router();
var User = require('../models/User'); // 載入 User 模型
var authMiddleware = require('../middleware/auth'); // 載入我們的「保全」
var multer = require('multer'); // 載入 multer
var fs = require('fs'); // 載入 Node.js 檔案系統 (用於刪除檔案)
var md5File = require('md5-file'); // 載入 MD5 工具
const { getCheckinStatus, getStartOfToday } = require('../helpers/checkinHelper');
const Checkin = require('../models/Checkin'); 

// --- 設定 Multer (保持不變) ---
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'public/uploads/'); 
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = req.user.id + '-' + Date.now();
        const extension = file.mimetype.split('/')[1];
        cb(null, uniqueSuffix + '.' + extension);
    }
});
const upload = multer({ storage: storage });

/* * POST /api/users/upload-avatar
 */
router.post('/upload-avatar', authMiddleware, upload.single('avatar'), async function(req, res) {

    // 檔案上傳失敗
    if (!req.file) {
        return res.status(400).json({ message: '沒有上傳檔案' });
    }

    // 檔案已上傳到 req.file.path，我們來檢查它
    const newFilePath = req.file.path;
    const userId = req.user.id;

    try {
        // 1. (新) 計算新檔案的「指紋」(MD5 Hash)
        const newHash = await md5File(newFilePath);

        // 2. (新) 取得使用者目前的「指紋」
        const user = await User.findById(userId);
        const currentHash = user.avatarHash;

        // 3. (新) 比對指紋！
        if (newHash === currentHash) {

            // (a) 刪除剛剛上傳的重複檔案
            fs.unlinkSync(newFilePath); 

            // (b) 回傳 409 Conflict 錯誤 (前端 alert 會顯示這個)
            return res.status(409).json({ message: '上傳失敗：您上傳了與目前頭像相同的圖片！' });
        }


        // 4. 將路徑轉換為「網址」
        const avatarUrl = '/' + newFilePath.replace(/\\/g, '/').replace('public/', ''); 

        // 5. 更新資料庫 (同時更新 avatar 和 avatarHash)
        const updatedUser = await User.findByIdAndUpdate(
            userId,
            { 
                avatar: avatarUrl,
                avatarHash: newHash 
            },
            { new: true } 
        );

        // 6. 回傳成功
        const checkinStatus = await getCheckinStatus(userId);

        res.status(200).json({
            message: '頭像上傳成功！',
            user: {
                id: updatedUser.id,
                name: updatedUser.name,
                avatar: updatedUser.avatar,
                hand: updatedUser.hand, 
                gender: updatedUser.gender,
                avatarHash: updatedUser.avatarHash,
                loginDays: checkinStatus.loginDays, 
                hasCheckedInToday: checkinStatus.hasCheckedInToday
            }
        });

    } catch (err) {
        // 發生錯誤時，也刪除已上傳的檔案
        fs.unlinkSync(newFilePath); 
        res.status(500).json({ message: '伺服器錯誤', error: err.message });
    }
});

/* * POST /api/users/update-profile
 * (更新文字資料的功能，保持不變)
 */
router.post('/update-profile', authMiddleware, async function(req, res) {
    const { name, hand, gender } = req.body;
    const userId = req.user.id;
    if (!name || !hand || !gender) {
        return res.status(400).json({ message: '所有欄位皆為必填' });
    }
    try {
        const updatedUser = await User.findByIdAndUpdate(
            userId,
            { name: name, hand: hand, gender: gender },
            { new: true } 
        );
        const checkinStatus = await getCheckinStatus(userId);

        res.status(200).json({
            message: '個人檔案更新成功！',
            user: {
                id: updatedUser.id,
                name: updatedUser.name,
                avatar: updatedUser.avatar,
                hand: updatedUser.hand,
                gender: updatedUser.gender,
                avatarHash: updatedUser.avatarHash,
                loginDays: checkinStatus.loginDays,
                hasCheckedInToday: checkinStatus.hasCheckedInToday,
                completedStages: updatedUser.completedStages, 
                checkedLessons: updatedUser.checkedLessons, 
                stageStats: updatedUser.stageStats
            }
        });
    } catch (err) {
        res.status(500).json({ message: '伺服器錯誤', error: err.message });
    }
});

router.post('/check-in', authMiddleware, async function(req, res) {

    const userId = req.user.id;
    const today = getStartOfToday(); // 獲取今天的 00:00:00

    try {
        // 1. 檢查今天是否已打卡
        const existingCheckin = await Checkin.findOne({ user: userId, date: today });

        if (existingCheckin) {
            // 如果已打卡，回傳 409 衝突
            return res.status(409).json({ message: '您今天已經打過卡了！' });
        }

        // 2. 建立新的打卡紀錄
        const newCheckin = new Checkin({
            user: userId,
            date: today
        });
        await newCheckin.save();

        // 3. 獲取最新的總天數
        const newStatus = await getCheckinStatus(userId);

        // 4. 回傳成功訊息和新的總天數
        res.status(200).json({
            message: '打卡成功！',
            loginDays: newStatus.loginDays,
            hasCheckedInToday: true
        });

    } catch (err) {
        res.status(500).json({ message: '伺服器錯誤', error: err.message });
    }
});

router.post('/complete-stage', authMiddleware, async function(req, res) {
    const { stage } = req.body;
    const userId = req.user.id;

    if (!stage) {
        return res.status(400).json({ message: '未提供關卡編號' });
    }

    try {
        // 使用 $addToSet 運算子：只有當陣列裡沒有這個關卡時才加入 (避免重複)
        const updatedUser = await User.findByIdAndUpdate(
            userId,
            { $addToSet: { completedStages: stage.toString() } },
            { new: true }
        );

        // 順便獲取打卡狀態 (保持資料完整性)
        const { getCheckinStatus } = require('../helpers/checkinHelper');
        const checkinStatus = await getCheckinStatus(userId);

        res.status(200).json({
            message: `關卡 ${stage} 完成紀錄成功！`,
            user: {
                id: updatedUser.id,
                name: updatedUser.name,
                avatar: updatedUser.avatar,
                hand: updatedUser.hand,
                gender: updatedUser.gender,
                loginDays: checkinStatus.loginDays,
                hasCheckedInToday: checkinStatus.hasCheckedInToday,
                completedStages: updatedUser.completedStages
            }
        });

    } catch (err) {
        res.status(500).json({ message: '伺服器錯誤', error: err.message });
    }
});

router.post('/toggle-lesson', authMiddleware, async function(req, res) {
    const { lessonTitle } = req.body;
    const userId = req.user.id;

    if (!lessonTitle) {
        return res.status(400).json({ message: '未提供課程標題' });
    }

    try {
        // 1. 先找使用者
        const user = await User.findById(userId);
        
        // 2. 判斷是要「新增」還是「移除」
        let updatedUser;
        if (user.checkedLessons.includes(lessonTitle)) {
            // 如果已經有了 -> 移除 (取消打勾)
            updatedUser = await User.findByIdAndUpdate(
                userId,
                { $pull: { checkedLessons: lessonTitle } },
                { new: true }
            );
        } else {
            // 如果沒有 -> 新增 (打勾)
            updatedUser = await User.findByIdAndUpdate(
                userId,
                { $addToSet: { checkedLessons: lessonTitle } },
                { new: true }
            );
        }

        // 3. 獲取打卡狀態 (保持資料完整性)
        const { getCheckinStatus } = require('../helpers/checkinHelper');
        const checkinStatus = await getCheckinStatus(userId);

        res.status(200).json({
            message: '狀態更新成功',
            user: {
                id: updatedUser.id,
                name: updatedUser.name,
                avatar: updatedUser.avatar,
                hand: updatedUser.hand,
                gender: updatedUser.gender,
                loginDays: checkinStatus.loginDays,
                hasCheckedInToday: checkinStatus.hasCheckedInToday,
                completedStages: updatedUser.completedStages,
                checkedLessons: updatedUser.checkedLessons,
                collectedLessons: updatedUser.collectedLessons
            }
        });

    } catch (err) {
        res.status(500).json({ message: '伺服器錯誤', error: err.message });
    }
});

router.post('/toggle-collection', authMiddleware, async function(req, res) {
    const { lessonTitle } = req.body;
    const userId = req.user.id;

    if (!lessonTitle) {
        return res.status(400).json({ message: '未提供課程標題' });
    }

    try {
        // 1. 先找使用者
        const user = await User.findById(userId);
        
        // 2. 判斷是要「新增」還是「移除」
        let updatedUser;
        
        if (user.collectedLessons.includes(lessonTitle)) {
            // 如果已經收藏 -> 移除收藏
            updatedUser = await User.findByIdAndUpdate(
                userId,
                { $pull: { collectedLessons: lessonTitle } }, 
                { new: true }
            );
        } else {
            // 如果沒收藏 -> 加入收藏
            updatedUser = await User.findByIdAndUpdate(
                userId,
                { $addToSet: { collectedLessons: lessonTitle } }, 
                { new: true }
            );
        }
        // 3. 獲取打卡狀態
        const { getCheckinStatus } = require('../helpers/checkinHelper');
        const checkinStatus = await getCheckinStatus(userId);

        res.status(200).json({
            message: '收藏狀態更新成功',
            user: {
                id: updatedUser.id,
                name: updatedUser.name,
                avatar: updatedUser.avatar,
                hand: updatedUser.hand,
                gender: updatedUser.gender,
                loginDays: checkinStatus.loginDays,
                hasCheckedInToday: checkinStatus.hasCheckedInToday,
                completedStages: updatedUser.completedStages,
                checkedLessons: updatedUser.checkedLessons,
                collectedLessons: updatedUser.collectedLessons 
            }
        });

    } catch (err) {
        res.status(500).json({ message: '伺服器錯誤', error: err.message });
    }
});

router.post('/record-quiz-result', authMiddleware, async function(req, res) {
    const { stage, isCorrect } = req.body;
    const userId = req.user.id;

    if (!stage) return res.status(400).json({ message: '未提供關卡' });

    try {
        const user = await User.findById(userId);
        
        // 取得該關卡的現有數據
        let stats = user.stageStats.get(stage.toString()) || { correctCount: 0, totalCount: 0 };
        
        // 更新數據
        stats.totalCount += 1;
        if (isCorrect) {
            stats.correctCount += 1;
        }
        
        // 存回 Map
        user.stageStats.set(stage.toString(), stats);
        
        // 儲存
        const updatedUser = await user.save();
        
        res.status(200).json({ message: '紀錄成功' });

    } catch (err) {
        res.status(500).json({ message: '伺服器錯誤', error: err.message });
    }
});
module.exports = router;