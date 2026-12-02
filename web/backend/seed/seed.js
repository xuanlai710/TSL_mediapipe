// 匯入測驗題庫到 MongoDB：npm run seed
// 只會清空並重建 questions 集合，不會動到使用者資料
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const Question = require('../models/Question');

const MONGODB_URL = process.env.MONGODB_URL || 'mongodb://127.0.0.1:27017/sign_language_db';

(async () => {
    try {
        await mongoose.connect(MONGODB_URL);
        const questions = JSON.parse(fs.readFileSync(path.join(__dirname, 'questions.json'), 'utf8'));
        await Question.deleteMany({});
        await Question.insertMany(questions);
        console.log(`已匯入 ${questions.length} 題到 ${MONGODB_URL}`);
    } catch (err) {
        console.error('匯入失敗:', err.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
})();
