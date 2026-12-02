const Checkin = require('../models/Checkin');

//取得今天的 00:00:00 時
function getStartOfToday() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
}

/**
 * 獲取指定使用者的打卡狀態
 * @param {string} userId - 使用者的 ID
 * @returns {Object} - { loginDays: 總天數, hasCheckedInToday: 今天是否已打卡 }
 */
async function getCheckinStatus(userId) {
    try {
        const today = getStartOfToday();

        // 1. 計算總打卡天數
        const totalDays = await Checkin.countDocuments({ user: userId });

        // 2. 檢查今天是否已打卡
        const todayCheckin = await Checkin.findOne({ user: userId, date: today });

        return {
            loginDays: totalDays,
            hasCheckedInToday: !!todayCheckin 
        };

    } catch (error) {
        console.error("獲取打卡狀態失敗:", error);
        return { loginDays: 0, hasCheckedInToday: false };
    }
}

module.exports = { getStartOfToday, getCheckinStatus };