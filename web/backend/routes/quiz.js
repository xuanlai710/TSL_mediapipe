var express = require('express');
var router = express.Router();
var Question = require('../models/Question'); // 載入 Question 模型

/* * GET /api/quiz/:stage
 * 抓取題目 API
 * 1. 如果 stage === 'final' -> 執行隨機抽題模式
 * 2. 如果 stage === '1', '2'... -> 執行一般模式
 */
router.get('/:stage', async function(req, res) {
    try {
        const stage = req.params.stage;

        // 最終關卡：隨機抽題邏輯
        if (stage === 'final') {
            
            // 定義抽取的範圍
            const targetStages = ["1", "2", "3", "4", "5"];

            // 1. 隨機抽取 5 題 圖片題 (imageSelect)
            const imageQuestions = await Question.aggregate([
                { $match: { type: 'imageSelect', stage: { $in: targetStages } } },
                { $sample: { size: 5 } }
            ]);

            // 2. 隨機抽取 5 題 GIF 題 (gifSelect)
            const gifQuestions = await Question.aggregate([
                { $match: { type: 'gifSelect', stage: { $in: targetStages } } },
                { $sample: { size: 5 } }
            ]);

            // 3. 隨機抽取 5 題 實作題 (signLanguageExam)
            const practicalQuestions = await Question.aggregate([
                { $match: { type: 'signLanguageExam', stage: { $in: targetStages } } },
                { $sample: { size: 5 } }
            ]);

            // 4. 合併所有題目
            let allQuestions = [
                ...imageQuestions, 
                ...gifQuestions, 
                ...practicalQuestions
            ];

            // 5.將題目順序再次打亂
            allQuestions = allQuestions.sort(() => Math.random() - 0.5);

            if (allQuestions.length === 0) {
                return res.status(404).json({ message: '資料庫中題目不足，無法產生最終關卡。' });
            }

            return res.status(200).json(allQuestions);
        }

        // 一般關卡邏輯 (保持不變)
        const questions = await Question.find({ stage: stage });

        if (!questions || questions.length === 0) {
            return res.status(404).json({ message: '找不到此關卡的題目' });
        }
        
        res.status(200).json(questions);

    } catch (err) {
        res.status(500).json({ message: '伺服器錯誤', error: err.message });
    }
});

module.exports = router;