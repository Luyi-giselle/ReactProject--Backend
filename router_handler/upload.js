const db = require("../db/index");
//文件上传处理中间件
const multer = require("multer");
//用于处理文件路径
const path = require("path");
//用于执行文件 / 目录的操作
const fs = require("fs");

// 确保uploads目录存在（递归创建多层目录）
const uploadsDir = "uploads";
if (!fs.existsSync(uploadsDir)) {
  //同步创建目录
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// 配置文件存储规则
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/"); // 存储目录
  },
  filename: (req, file, cb) => {
    // 处理中文字符，避免乱码
    const originalName = Buffer.from(file.originalname, "latin1").toString(
      "utf8"
    );
    // 过滤特殊字符，限制文件名长度
    const safeFileName = originalName.replace(
      /[^a-zA-Z0-9\u4e00-\u9fa5.-]/g,
      "_"
    );
    const ext = path.extname(safeFileName);
    const baseName = path.basename(safeFileName, ext).substring(0, 50); // 限制基础名长度50字符
    // 生成唯一文件名：时间戳+随机数+安全文件名+扩展名
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, `${uniqueSuffix}-${baseName}${ext}`);
  },
});

// 文件类型过滤器
const fileFilter = (req, file, cb) => {
  // 允许的文件类型（覆盖常用文档和图片格式）
  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/gif",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // Word格式
    "text/plain",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // Excel格式
  ];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("不支持的文件类型，仅允许图片、文档、文本类文件"), false);
  }
};

// 配置multer上传实例
const upload = multer({
  storage,
  limits: {
    fileSize: 1024 * 1024 * 10, // 10MB 文件大小限制
  },
  fileFilter,
});

// 文件上传核心接口
exports.uploadFile = (req, res) => {

  const userId = req.session.user.id;

  // 执行文件上传处理
  upload.single("file")(req, res, function (err) {
    // 1 处理multer相关错误
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.send({ code: 1, msg: "文件大小超过限制，最大支持10MB" });
      }
      return res.send({ code: 1, msg: `上传失败：${err.message}` });
    } else if (err) {
      // 2 处理其他错误（如文件类型不支持）
      return res.send({ code: 1, msg: err.message });
    }

    // 3 验证是否有文件上传
    if (!req.file) {
      return res.send({ code: 1, msg: "请选择要上传的文件" });
    }

    const homeworkId = req.body.homeworkId || req.query.homeworkId;
    const isResubmit = req.body.isResubmit || req.query.isResubmit;

    const file = req.file;
    // 4 有作业ID时，验证作业是否存在且属于当前用户
    if (homeworkId) {
      const checkSql =
        "SELECT * FROM homeworks WHERE id = ? AND student_id = ?";
      db.query(checkSql, [homeworkId, userId], (err, results) => {
        if (err) {
          console.error("查询作业失败：", err);
          return res.send({ code: 1, msg: "服务器查询失败，请重试" });
        }
        if (results.length === 0) {
          return res.send({ code: 1, msg: "该作业不存在" });
        }
        // 判断是否为重新提交
        if (isResubmit) {
          // 重新提交：替换旧文件
          resubmitFile(userId, file, homeworkId, res);
        } else {
          // 首次提交：保存文件信息并更新作业状态
          saveFileAndUpdateStatus(userId, file, homeworkId, res);
        }
      });
    }
  });
};

function saveFileAndUpdateStatus(userId, file, homeworkId, res) {
  // 先保存文件信息
  saveFileInfo(userId, file, homeworkId, res, (submissionId) => {
    // 再更新作业状态
    const updateSql = "UPDATE homeworks SET status = ? WHERE id = ?";
    db.query(updateSql, ["已提交", homeworkId], (err) => {
      if (err) {
        console.error("更新作业状态失败：", err);
        // 即使状态更新失败，也返回上传成功（避免文件已上传但提示失败）
        res.send({
          code: 0,
          msg: "文件上传成功，但作业状态更新失败，请联系管理员",
          data: { submissionId, homeworkId, fileName: file.originalname },
        });
      }
      // 状态更新成功
      res.send({
        code: 0,
        msg: "文件上传成功，作业已提交",
        data: {
          submissionId,
          homeworkId,
          filePath: file.path,
          uploadTime: new Date(),
        },
      });
    });
  });
}

function saveFileInfo(userId, file, homeworkId, res, callback) {
  const submitTime = new Date();
  // 适配homework_submission表结构存储文件信息
  const sql = `INSERT INTO homework_submission 
    (user_id, homework_id, file_path, submit_time) 
    VALUES (?, ?, ?, ?)`;

  const params = [userId, homeworkId, file.path, submitTime];

  db.query(sql, params, (err, results) => {
    if (err) {
      console.error("保存文件信息失败：", err);
      return res.send({ code: 1, msg: "文件信息保存失败，请重试" });
    }

    if (callback) {
      callback(results.insertId);
    } else {
      // 没有回调函数，直接返回响应
      res.send({
        code: 0,
        msg: homeworkId ? "文件上传成功，作业已提交" : "文件上传成功",
        data: {
          submissionId: results.insertId,
          homeworkId,
          filePath: file.path,
          submitTime,
        },
      });
    }
  });
}

// 重新提交文件接口
function resubmitFile(userId, file, homeworkId, res) {
  // 1. 查询该作业是否已有提交记录
  const findSubmissionSql =
    "SELECT * FROM homework_submission WHERE homework_id = ? AND user_id = ? ORDER BY submit_time DESC LIMIT 1";
  db.query(findSubmissionSql, [homeworkId, userId], (err, results) => {
    if (err) {
      console.error("查询提交记录失败：", err);
      return res.send({ code: 1, msg: "查询提交记录失败，请重试" });
    }

    let oldFilePath = null;
    if (results.length > 0) {
      oldFilePath = results[0].file_path;
    }

    // 2. 删除旧文件（如果存在）
    if (oldFilePath && fs.existsSync(oldFilePath)) {
      fs.unlink(oldFilePath, (unlinkErr) => {
        if (unlinkErr) {
          console.error("删除旧文件失败：", unlinkErr);
          // 继续执行，不中断流程（新文件已上传成功）
        } else {
          console.log("旧文件删除成功");
        }
      });
    }

    // 3. 更新提交记录（替换文件路径）
    const updateSql =
      "UPDATE homework_submission SET file_path = ?, submit_time = ? WHERE homework_id = ? AND user_id = ?";
    const uploadTime = new Date();

    db.query(
      updateSql,
      [file.path, uploadTime, homeworkId, userId],
      (updateErr, updateResults) => {
        if (updateErr) {
          console.error("更新提交记录失败：", updateErr);
          // 即使更新失败，也返回成功（文件已上传）
          return res.send({
            code: 0,
            msg: "文件重新上传成功，但更新记录失败，请联系管理员",
            data: {
              homeworkId,
              filePath: file.path,
              uploadTime,
              isResubmit: true,
            },
          });
        }

        // 4. 更新作业状态为"已提交"
        const updateStatusSql = "UPDATE homeworks SET status = ? WHERE id = ?";
        db.query(updateStatusSql, ["已提交", homeworkId], (statusErr) => {
          if (statusErr) {
            console.error("更新作业状态失败：", statusErr);
          }

          // 返回成功响应
          res.send({
            code: 0,
            msg: "文件重新提交成功",
            data: {
              homeworkId,
              filePath: file.path,
              uploadTime,
              isResubmit: true,
              oldFileDeleted: oldFilePath !== null,
            },
          });
        });
      }
    );
  });
}

//删除提交
exports.deleteSubmission = (req, res) => {
  try {
    const userId = req.session.user.id;
    const homeworkId = req.body.homeworkId || req.query.homeworkId;

    // 1. 先查询提交记录
    const submissionSql =
      "SELECT * FROM homework_submission WHERE homework_id = ? AND user_id = ?";
    db.query(
      submissionSql,
      [homeworkId, userId],
      (submissionErr, submissionResults) => {
        if (submissionErr) {
          console.error("查询提交记录失败：", submissionErr);
          return res.send({ code: 1, msg: "查询提交记录失败，请重试" });
        }
        if (submissionResults.length === 0) {
          return res.send({ code: 1, msg: "未找到该作业的提交记录" });
        }

        const submission = submissionResults[0];
        const filePath = submission.file_path;

        // 2. 删除文件（如果存在）
        if (filePath && fs.existsSync(filePath)) {
          fs.unlink(filePath, (unlinkErr) => {
            if (unlinkErr) {
              console.error("删除文件失败：", unlinkErr);
              return res.send({ code: 1, msg: "文件删除失败，请重试" });
            }
          });
        }

        // 3. 删除提交记录（而不是将字段设为NULL）
        const deleteSql =
          "DELETE FROM homework_submission WHERE homework_id = ? AND user_id = ?";
        db.query(
          deleteSql,
          [homeworkId, userId],
          (deleteErr, deleteResults) => {
            if (deleteErr) {
              console.error("删除提交记录失败：", deleteErr);
              return res.send({ code: 1, msg: "服务器删除失败，请重试" });
            }

            // 4. 更新作业状态为"未提交"
            const updateStatusSql =
              "UPDATE homeworks SET status = ? WHERE id = ?";
            db.query(updateStatusSql, ["未提交", homeworkId], (statusErr) => {
              if (statusErr) {
                console.error("更新作业状态失败：", statusErr);
                // 即使状态更新失败，也返回成功（文件已删除）
                return res.send({
                  code: 0,
                  msg: "提交删除成功，但作业状态更新失败，请联系管理员",
                  data: {
                    homeworkId,
                    fileDeleted: filePath !== null,
                  },
                });
              }
              res.send({
                code: 0,
                msg: "提交删除成功",
                data: {
                  homeworkId,
                  fileDeleted: filePath !== null,
                  statusUpdated: true,
                },
              });
            });
          }
        );
      }
    );
  } catch (err) {
    console.error("删除提交记录失败：", err);
    return res.send({ code: 1, msg: "删除提交记录失败，请重试" });
  }
};
