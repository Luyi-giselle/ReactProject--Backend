const express = require('express')
const router = express.Router()
const login_handler = require('../router_handler/login')
const expressJoi = require('@escook/express-joi')
const { login_schema } = require('../schema/user')

router.post('/login', expressJoi(login_schema), login_handler.login)    

module.exports = router;