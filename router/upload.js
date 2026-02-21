const express = require('express')
const router = express.Router()

const upload_handler = require('../router_handler/upload')

// 文件上传接口
router.post('/upload', upload_handler.uploadFile)

// 删除提交接口
router.delete('/submission', upload_handler.deleteSubmission)

module.exports = router