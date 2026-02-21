const mysql = require('mysql2')

const db = mysql.createPool({
    host:'127.0.0.1',
    user:'root',
    password:'123456',
    database:'react_project'
})

module.exports = db