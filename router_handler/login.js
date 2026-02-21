const db = require('../db/index')

exports.login = (req, res) => {
    const { studentid, password } = req.body
    const sql = 'select * from users where studentid=?'
    db.query(sql, [studentid], (err, results) => {
        if(err) return res.send({code:1, msg:'登录失败'})
        if(results.length !== 1) return res.send({code:1, msg:'学号不存在'})
        
        const user = results[0]
        const isPasswordValid = (password === user.password)
        if(!isPasswordValid) return res.send({code:1, msg:'密码错误'})

        // 登录成功，保存用户信息到session（不包含密码）
        req.session.user = {
            id: user.id,
            username: user.username,
            studentid: user.studentid,
            class: user.class
        }       
        
        res.send({
            code: 0, 
            msg: '登录成功',
            data: {
                id: user.id,
                username: user.username,
                studentid: user.studentid,
                class: user.class
            }
        })
    })
}   