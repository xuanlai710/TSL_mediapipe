const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const UserSchema = new Schema({
    account: { 
        type: String, 
        required: true, 
        unique: true 
    },
    password: { 
        type: String, 
        required: true 
    },
    name: { 
        type: String, 
        default: '新用戶' 
    },
    avatar: { 
        type: String, 
        default: 'https://i.imgur.com/FrDYNVm.jpg' 
    },
    avatarHash: {
        type: String,
        default: null
    },
    completedStages: {
        type: [String],
        default: []     
    },
    checkedLessons: {
        type: [String], // 存課程標題
        default: []
    },
    collectedLessons: { 
        type: [String], 
        default: [] 
    },

    hand: {
        type: String,
        default: '右手'
    },
    gender: {
        type: String,
        default: '男'
    },
    stageStats: {
        type: Map,
        of: new Schema({
            correctCount: { type: Number, default: 0 }, // 答對題數
            totalCount: { type: Number, default: 0 }    // 總題數
        }, { _id: false }),
        default: {}
    },
});

module.exports = mongoose.model('User', UserSchema);