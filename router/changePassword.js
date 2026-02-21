const express = require('express')
const router = express.Router()
const changePasswordHandler = require('../router_handler/changePassword')

router.post('/changePassword', changePasswordHandler.changePassword)

module.exports = router