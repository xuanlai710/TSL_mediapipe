const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const CheckinSchema = new Schema({
    // 連結到 User 模型
    user: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User',
        required: true 
    },
    // 儲存打卡的日期 (我們會將時間設為 00:00:00)
    date: { 
        type: Date, 
        required: true 
    }
});

// 建立一個複合索引，確保一個用戶一天只能打卡一次
CheckinSchema.index({ user: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('Checkin', CheckinSchema);