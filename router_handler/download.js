const db = require("../db/index");
const fs = require("fs");
const path = require("path");

exports.downloadFile = (req, res) => {
  const userId = req.session.user.id;
  const homeworkId = req.params.homeworkId || req.query.homeworkId;

  const submissionSql =
    "SELECT * FROM homework_submission WHERE homework_id = ? AND user_id = ?";
  db.query(submissionSql, [homeworkId, userId], (err, results) => {
    if (err) {
      console.error("查询提交记录失败:", err);
      return res.status(500).json({ message: "查询提交记录失败" });
    }
    if (results.length === 0) {
      return res.status(404).json({ message: "未找到该作业的提交记录" });
    }
    const submission = results[0];
    const filePath = submission.file_path;
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: "文件不存在" });
    }
    // 获取原始文件名（从存储的文件名中提取）
    const storedFileName = path.basename(filePath);
    // 提取原始文件名（去掉时间戳和随机数部分）
    const originalNameMatch = storedFileName.match(/^\d+-\d+-(.+)$/);
    let originalFileName = storedFileName;
    if (originalNameMatch && originalNameMatch[1]) {
      originalFileName = originalNameMatch[1];
    }
    // 5. 设置响应头，开始文件下载
    try {
      // 设置下载文件的响应头
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(originalFileName)}"`
      );
      res.setHeader("Content-Transfer-Encoding", "binary");

      // 创建文件读取流并传输到响应
      const fileStream = fs.createReadStream(filePath);

      fileStream.on("error", (error) => {
        console.error("文件读取失败：", error);
        res.send({ code: 1, msg: "文件读取失败，请重试" });
      });

      fileStream.pipe(res);

      // 监听传输完成
      fileStream.on("end", () => {
        console.log(`文件下载成功：${originalFileName}`);
      });
    } catch (error) {
      console.error("文件下载失败：", error);
      res.send({ code: 1, msg: "文件下载失败，请重试" });
    }
  });
};

