const express = require("express");
const router = express.Router();
const downloadHandler = require("../router_handler/download");
router.get("/download/:homeworkId", downloadHandler.downloadFile);
router.get("/download", downloadHandler.downloadFile);

module.exports = router;
