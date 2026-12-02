var createError = require('http-errors');
var express = require('express');
var mongoose = require('mongoose');
var cors = require('cors'); // 載入 cors 套件
var path = require('path');
var cookieParser = require('cookie-parser');
var logger = require('morgan');

var indexRouter = require('./routes/index');
var usersRouter = require('./routes/users');
var authRouter = require('./routes/auth'); // 載入您的新路由
var quizRouter = require('./routes/quiz'); // 載入您的新路由

var app = express();
app.use(cors());
// --- 連接 MongoDB 資料庫 ---
// 'sign_language_db' 是您資料庫的名稱，您可以自己取名
var mongoDB_URL = process.env.MONGODB_URL || 'mongodb://127.0.0.1:27017/sign_language_db';
mongoose.connect(mongoDB_URL)
  .then(() => {
    console.log('MongoDB 已成功連接！'); // 在終端機顯示成功訊息
  })
  .catch((err) => {
    console.error('MongoDB 連接失敗:', err); // 顯示錯誤
  });
// --- 連接程式碼結束 ---

// view engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'jade');

app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// --- 前端網站：直接由此伺服器提供，開啟 http://localhost:3000 即可 ---
var frontendDir = path.join(__dirname, '../frontend');
app.get('/', function(req, res) {
  res.redirect('/' + encodeURIComponent('專題主頁') + '/main_web.html');
});
app.use(express.static(frontendDir));

app.use('/', indexRouter);
app.use('/api/users', usersRouter); // 告訴 Express 使用這個路由
app.use('/api/auth', authRouter); // 告訴 Express 使用這個路由
app.use('/api/quiz', quizRouter); // 告訴 Express 使用這個路由

// catch 404 and forward to error handler
app.use(function(req, res, next) {
  next(createError(404));
});

// error handler
app.use(function(err, req, res, next) {
  // set locals, only providing error in development
  res.locals.message = err.message;
  res.locals.error = req.app.get('env') === 'development' ? err : {};

  // render the error page
  res.status(err.status || 500);
  res.render('error');
});

module.exports = app;
