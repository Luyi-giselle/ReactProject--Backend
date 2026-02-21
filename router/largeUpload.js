const express = require('express');
const router = express.Router();
const multer = require('multer');
const largeUploadHandler = require('../router_handler/largeUpload');

// 配置multer用于分片上传（不限制文件大小）
const chunkUpload = multer({
  dest: 'uploads/temp/', // 临时存储目录
  limits: {
    fileSize: 10 * 1024 * 1024, // 每个分片最大10MB
  }
});

// 上传文件分片接口
router.post('/upload-chunk', chunkUpload.single('chunk'), largeUploadHandler.uploadChunk);

// 查询上传状态接口
router.get('/upload-status', largeUploadHandler.getUploadStatus);

// 合并分片接口
router.post('/merge-chunks', largeUploadHandler.mergeChunks);

module.exports = router;