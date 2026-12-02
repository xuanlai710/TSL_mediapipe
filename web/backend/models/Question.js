const mongoose = require('mongoose');
const Schema = mongoose.Schema;

// 這是一個「子結構」，用來定義選項
const OptionSchema = new Schema({
    text: { type: String, required: true },
    image: { type: String },
    videoUrl: { type: String } 
}, { _id: false }); // 選項不需要自己的 _id

// 這是主要的「考題」結構
const QuestionSchema = new Schema({
    // 題型, 例如: 'imageSelect', 'videoSelect', 'gifSelect'
    type: { 
        type: String, 
        required: true 
    },

    // 隸屬的關卡 (例如 "1", "2", "final")
    stage: { 
        type: String, 
        required: true 
    },

    // 問題文字 (例如 "請問哪一個是 爸爸")
    questionText: { 
        type: String 
    },

    // 'videoSelect' 或 'gifSelect' 題型的主要影片/GIF 網址
    mediaUrl: { 
        type: String 
    },

    // 正確答案
    correctAnswer: { 
        type: String, 
        required: true 
    },

    options: [OptionSchema],

    targetWord: {
        type: String
    },
    // (AI 測驗的 HTML 檔案路徑)
    targetUrl: {
        type: String
    }

});

module.exports = mongoose.model('Question', QuestionSchema);