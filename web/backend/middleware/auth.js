const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'my-sign-language-project-secret-key'; 

module.exports = function(req, res, next) {
    // 1. 從請求的 header 中取得 token
    const authHeader = req.headers.authorization;
    //    (格式會是 "Bearer TOKEN_STRING")
    const token = authHeader && authHeader.split(' ')[1];

    // 2. 如果沒有 token，回傳 401 (未授權)
    if (!token) {
        return res.status(401).json({ message: '未提供 token，拒絕存取' });
    }

    try {
        // 3. 驗證 token
        const decoded = jwt.verify(token, JWT_SECRET);

        // 4. 將解碼後的使用者資料附加到 req 物件上，供後續路由使用
        req.user = decoded.user;

        // 5. 通過驗證，前往下一個步驟 (也就是我們的 API 路由)
        next();
    } catch (err) {
        res.status(401).json({ message: 'Token 無效' });
    }
};