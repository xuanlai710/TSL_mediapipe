var express = require('express');
var router = express.Router();
var bcrypt = require('bcryptjs'); // 載入加密套件
var jwt = require('jsonwebtoken');
var User = require('../models/User'); // 載入 User 模型
const { getCheckinStatus } = require('../helpers/checkinHelper');

const JWT_SECRET = process.env.JWT_SECRET || 'my-sign-language-project-secret-key';

//「撰寫資料庫」的 API
router.post('/register', async function(req, res) {
    const { account, password } = req.body;

    if (!account || !password) {
        return res.status(400).json({ message: '帳號和密碼為必填' });
    }

    try {
        let user = await User.findOne({ account: account });
        if (user) {
            return res.status(400).json({ message: '此帳號已存在' });
        }

        user = new User({ account: account, password: password });
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(password, salt);
        await user.save();
        res.status(201).json({ message: '註冊成功！請重新登入' });

    } catch (err) {
        res.status(500).json({ message: '伺服器錯誤', error: err.message });
    }
});

//登入路由
router.post('/login', async function(req, res) {
    const { account, password } = req.body;

    if (!account || !password) {
        return res.status(400).json({ message: '帳號和密碼為必填' });
    }

    try {
        // 1. 檢查使用者是否存在
        const user = await User.findOne({ account: account });
        if (!user) {
            return res.status(400).json({ message: '查無此帳號' });
        }

        // 2. 驗證密碼
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ message: '密碼錯誤！' });
        }

        // 3. 密碼正確，獲取打卡狀態
        const checkinStatus = await getCheckinStatus(user.id);

        // 4. 發行「通行證」(JWT Token)
        const payload = {
            user: {
                id: user.id,
                name: user.name,
                avatar: user.avatar,
                hand: user.hand,       
                gender: user.gender,  
                loginDays: checkinStatus.loginDays,
                hasCheckedInToday: checkinStatus.hasCheckedInToday,
                completedStages: user.completedStages,
                checkedLessons: user.checkedLessons,
                stageStats: user.stageStats,
                collectedLessons: user.collectedLessons
            }
        };

        const token = jwt.sign(
            payload, 
            JWT_SECRET, 
            { expiresIn: '3h' }
        );

        // 4. 回傳 token 和使用者基本資料給前端
        res.status(200).json({
            token: token,
            user: payload.user 
        });

    } catch (err) {
        res.status(500).json({ message: '伺服器錯誤', error: err.message });
    }
});

module.exports = router;