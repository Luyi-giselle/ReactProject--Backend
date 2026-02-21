const express = require('express')
const router = express.Router()
const showUserHandler = require('../router_handler/showUser')

router.get('/showUser', showUserHandler.showUser)

module.exports = router