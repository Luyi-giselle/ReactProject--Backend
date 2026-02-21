const db = require('../db/index')

exports.showUser = (req, res) => {
    // 检查session是否存在
    if (!req.session) {
        return res.send({code: 1, msg: '系统错误，请重新登录'})
    }
    
    // 检查用户是否已登录
    if (!req.session.user) {
        return res.send({code: 1, msg: '用户未登录，请先登录'})
    }
    
    // 从session中获取当前登录用户的学号
    const studentid = req.session.user.studentid
    const username = req.session.user.username
    
    // 根据学号查询用户信息
    const sql = 'select id, username, studentid, class from users where studentid = ?'
    
    db.query(sql, [studentid], (err, results) => {
        if(err) {
            return res.send({code:1, msg:'查询用户信息失败'})
        }
        
        if(results.length !== 1) {
            return res.send({code:1, msg:'用户不存在'})
        }
        
        const userInfo = results[0]
        
        res.send({
            code: 0, 
            msg: '查询用户信息成功', 
            data: {
                id: userInfo.id,
                username: userInfo.username,
                studentid: userInfo.studentid,
                class: userInfo.class
            }
        })
    })
}