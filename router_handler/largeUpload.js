const db = require("../db/index");
const fs = require("fs");
const path = require("path");

// 确保chunks目录存在
const chunksDir = "uploads/chunks";
if (!fs.existsSync(chunksDir)) {
  fs.mkdirSync(chunksDir, { recursive: true });
}

// 创建文件上传进度表（如果不存在）
const createUploadProgressTable = `
CREATE TABLE IF NOT EXISTS file_upload_progress (
  id INT AUTO_INCREMENT PRIMARY KEY,
  file_hash VARCHAR(64) NOT NULL UNIQUE,
  file_name VARCHAR(255) NOT NULL,
  file_size BIGINT NOT NULL,
  chunk_size INT NOT NULL DEFAULT 1048576,
  total_chunks INT NOT NULL,
  uploaded_chunks TEXT,
  upload_status ENUM('uploading', 'completed', 'failed') DEFAULT 'uploading',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  user_id INT,
  homework_id INT,
  final_file_path VARCHAR(500)
);
`;

// 初始化表
db.query(createUploadProgressTable, (err) => {
  if (err) {
    console.error("创建文件上传进度表失败:", err);
  } else {
    console.log("文件上传进度表已就绪");
  }
});

// 1. 上传文件分片接口
exports.uploadChunk = (req, res) => {
  try {
    const userId = req.session.user?.id;

    const {
      fileHash,
      chunkIndex,
      totalChunks,
      fileName,
      fileSize,
      homeworkId
    } = req.body;

    // 验证必要参数
    if (!fileHash || chunkIndex === undefined || !totalChunks || !fileName) {
      return res.status(400).json({ 
        code: 1, 
        msg: "缺少必要参数: fileHash, chunkIndex, totalChunks, fileName" 
      });
    }

    // 验证文件是否存在
    if (!req.file) {
      return res.status(400).json({ code: 1, msg: "未接收到文件分片" });
    }

    const chunkFile = req.file;
    const chunkFileName = `${fileHash}-${chunkIndex}`;
    const chunkFilePath = path.join(chunksDir, chunkFileName);

    // 保存分片文件
    fs.renameSync(chunkFile.path, chunkFilePath);

    // 更新上传进度
    updateUploadProgress(fileHash, fileName, fileSize, totalChunks, 
                        chunkIndex, userId, homeworkId, (err, progress) => {
      if (err) {
        console.error("更新上传进度失败:", err);
        return res.status(500).json({ code: 1, msg: "更新上传进度失败" });
      }

      res.json({
        code: 0,
        msg: `分片 ${chunkIndex + 1}/${totalChunks} 上传成功`,
        data: {
          fileHash,
          chunkIndex: parseInt(chunkIndex),
          uploadedChunks: progress.uploadedChunksArray.length,
          totalChunks: parseInt(totalChunks),
          progress: Math.round((progress.uploadedChunksArray.length / totalChunks) * 100)
        }
      });
    });

  } catch (error) {
    console.error("上传分片错误:", error);
    res.status(500).json({ code: 1, msg: "服务器内部错误" });
  }
};

// 2. 查询上传状态接口
exports.getUploadStatus = (req, res) => {
  try {
    const { fileHash, fileName } = req.query;
    
    if (!fileHash) {
      return res.status(400).json({ code: 1, msg: "缺少fileHash参数" });
    }

    const sql = `
      SELECT file_hash, file_name, file_size, total_chunks, uploaded_chunks, 
             upload_status, created_at, user_id, homework_id, final_file_path
      FROM file_upload_progress 
      WHERE file_hash = ?
    `;

    db.query(sql, [fileHash], (err, results) => {
      if (err) {
        console.error("查询上传状态失败:", err);
        return res.status(500).json({ code: 1, msg: "查询上传状态失败" });
      }

      if (results.length === 0) {
        return res.json({
          code: 0,
          msg: "未找到上传记录",
          data: {
            fileHash,
            uploadStatus: "not_started",
            uploadedChunks: 0,
            totalChunks: 0,
            progress: 0
          }
        });
      }

      const progress = results[0];
      const uploadedChunksArray = progress.uploaded_chunks ? 
        JSON.parse(progress.uploaded_chunks) : [];

      res.json({
        code: 0,
        msg: "获取上传状态成功",
        data: {
          fileHash: progress.file_hash,
          fileName: progress.file_name,
          fileSize: progress.file_size,
          uploadStatus: progress.upload_status,
          uploadedChunks: uploadedChunksArray.length,
          totalChunks: progress.total_chunks,
          progress: Math.round((uploadedChunksArray.length / progress.total_chunks) * 100),
          createdAt: progress.created_at,
          finalFilePath: progress.final_file_path,
          uploadedChunksList: uploadedChunksArray
        }
      });
    });

  } catch (error) {
    console.error("查询上传状态错误:", error);
    res.status(500).json({ code: 1, msg: "服务器内部错误" });
  }
};

// 3. 合并分片接口
exports.mergeChunks = (req, res) => {
  try {
    const userId = req.session.user?.id;
    if (!userId) {
      return res.status(401).json({ code: 1, msg: "用户未登录" });
    }

    const { fileHash, fileName, fileSize, homeworkId } = req.body;

    if (!fileHash || !fileName) {
      return res.status(400).json({ code: 1, msg: "缺少fileHash或fileName参数" });
    }

    // 查询上传进度
    const checkSql = "SELECT * FROM file_upload_progress WHERE file_hash = ? AND user_id = ?";
    db.query(checkSql, [fileHash, userId], (err, results) => {
      if (err) {
        console.error("查询上传进度失败:", err);
        return res.status(500).json({ code: 1, msg: "查询上传进度失败" });
      }

      if (results.length === 0) {
        return res.status(404).json({ code: 1, msg: "未找到上传记录" });
      }

      const progress = results[0];
      const uploadedChunksArray = progress.uploaded_chunks ? 
        JSON.parse(progress.uploaded_chunks) : [];

      // 检查是否所有分片都已上传
      if (uploadedChunksArray.length !== progress.total_chunks) {
        return res.status(400).json({ 
          code: 1, 
          msg: `分片未完全上传 (${uploadedChunksArray.length}/${progress.total_chunks})` 
        });
      }

      // 合并分片
      mergeFileChunks(fileHash, fileName, progress.total_chunks, userId, homeworkId, (err, finalFilePath) => {
        if (err) {
          console.error("合并分片失败:", err);
          // 更新状态为失败
          updateUploadStatus(fileHash, 'failed');
          return res.status(500).json({ code: 1, msg: "合并分片失败" });
        }

        // 更新状态为完成
        updateUploadStatus(fileHash, 'completed', finalFilePath, (updateErr) => {
          if (updateErr) {
            console.error("更新上传状态失败:", updateErr);
          }

          res.json({
            code: 0,
            msg: "文件合并成功",
            data: {
              fileHash,
              fileName,
              filePath: finalFilePath,
              fileSize: progress.file_size,
              uploadStatus: 'completed'
            }
          });
        });
      });

    });

  } catch (error) {
    console.error("合并分片错误:", error);
    res.status(500).json({ code: 1, msg: "服务器内部错误" });
  }
};

// 辅助函数：更新上传进度
function updateUploadProgress(fileHash, fileName, fileSize, totalChunks, 
                            chunkIndex, userId, homeworkId, callback) {
  const sql = `
    INSERT INTO file_upload_progress 
    (file_hash, file_name, file_size, total_chunks, user_id, homework_id, uploaded_chunks) 
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE 
    uploaded_chunks = CASE 
      WHEN uploaded_chunks IS NULL THEN ?
      ELSE CONCAT(uploaded_chunks, ',', ?)
    END,
    updated_at = CURRENT_TIMESTAMP
  `;

  const chunkIndexStr = chunkIndex.toString();
  const uploadedChunksStr = `[${chunkIndexStr}]`;

  db.query(sql, [
    fileHash, fileName, fileSize, totalChunks, userId, homeworkId, uploadedChunksStr,
    uploadedChunksStr, chunkIndexStr
  ], (err, results) => {
    if (err) {
      return callback(err);
    }

    // 获取更新后的进度
    const getSql = "SELECT uploaded_chunks FROM file_upload_progress WHERE file_hash = ?";
    db.query(getSql, [fileHash], (getErr, getResults) => {
      if (getErr) {
        return callback(getErr);
      }

      const uploadedChunks = getResults[0]?.uploaded_chunks || '[]';
      const uploadedChunksArray = JSON.parse(uploadedChunks);

      callback(null, {
        uploadedChunksArray,
        totalChunks: parseInt(totalChunks)
      });
    });
  });
}

// 辅助函数：合并文件分片
function mergeFileChunks(fileHash, fileName, totalChunks, userId, homeworkId, callback) {
  const finalFileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}-${fileName}`;
  const finalFilePath = path.join('uploads', finalFileName);
  const writeStream = fs.createWriteStream(finalFilePath);

  let currentChunk = 0;

  function writeNextChunk() {
    if (currentChunk >= totalChunks) {
      writeStream.end();
      // 删除临时分片文件
      deleteChunkFiles(fileHash, totalChunks, (err) => {
        if (err) {
          console.error("删除分片文件失败:", err);
        }
        callback(null, finalFilePath);
      });
      return;
    }

    const chunkFilePath = path.join(chunksDir, `${fileHash}-${currentChunk}`);
    
    fs.readFile(chunkFilePath, (err, data) => {
      if (err) {
        writeStream.destroy();
        return callback(err);
      }

      writeStream.write(data, (writeErr) => {
        if (writeErr) {
          writeStream.destroy();
          return callback(writeErr);
        }

        currentChunk++;
        writeNextChunk();
      });
    });
  }

  writeStream.on('error', (err) => {
    callback(err);
  });

  writeNextChunk();
}

// 辅助函数：删除分片文件
function deleteChunkFiles(fileHash, totalChunks, callback) {
  let deletedCount = 0;
  let errorCount = 0;

  function deleteChunk(index) {
    if (index >= totalChunks) {
      if (errorCount > 0) {
        return callback(new Error(`删除 ${errorCount} 个分片文件失败`));
      }
      return callback(null);
    }

    const chunkFilePath = path.join(chunksDir, `${fileHash}-${index}`);
    
    fs.unlink(chunkFilePath, (err) => {
      if (err && err.code !== 'ENOENT') { // 忽略文件不存在的错误
        errorCount++;
        console.error(`删除分片文件失败: ${chunkFilePath}`, err);
      } else {
        deletedCount++;
      }

      deleteChunk(index + 1);
    });
  }

  deleteChunk(0);
}

// 辅助函数：更新上传状态
function updateUploadStatus(fileHash, status, finalFilePath = null, callback) {
  const sql = `
    UPDATE file_upload_progress 
    SET upload_status = ?, final_file_path = ?, updated_at = CURRENT_TIMESTAMP 
    WHERE file_hash = ?
  `;

  db.query(sql, [status, finalFilePath, fileHash], (err) => {
    if (callback) {
      callback(err);
    }
  });
}