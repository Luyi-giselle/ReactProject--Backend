const express = require('express')
const router = express.Router()
const homeworksHandler = require('../router_handler/homeworks')
router.get('/homeworks', homeworksHandler.getHomeworks)
module.exports = router