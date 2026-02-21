const express = require("express");
const session = require("express-session");
const app = express();

//配置session中间件
app.use(
  session({
    secret: "itheima No1.^_^",
    resave: false,
    saveUninitialized: true,
    cookie: {
      maxAge: 24 * 60 * 60 * 1000, // 24小时过期时间
    },
  })
);

// 配置解析表单数据的中间件
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

const cors = require("cors");
app.use(
  cors({
    origin: ["http://localhost:3000", "http://localhost:3001"],
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-requested-with"],
    credentials: true,
  })
);

// 正确导入登录路由模块
const loginRouter = require("./router/login");
app.use("/api", loginRouter);

// 正确导入修改密码路由模块
const changePasswordRouter = require("./router/changePassword");
app.use("/api", changePasswordRouter);

// 正确导入查询用户信息路由模块
const showUserRouter = require("./router/showUser");
app.use("/api", showUserRouter);

// 正确导入查询作业列表路由模块
const homeworksRouter = require("./router/homeworks");
app.use("/api", homeworksRouter);

// 导入文件上传路由模块
const uploadRouter = require("./router/upload");
app.use("/api", uploadRouter);

// 导入大文件上传路由模块（新增）
const largeUploadRouter = require("./router/largeUpload");
app.use("/api", largeUploadRouter);

// 导入文件下载路由模块
const downloadRouter = require("./router/download");
app.use("/api", downloadRouter);

app.listen(3000, () => {
  console.log("Server is running on port 3000");
});
