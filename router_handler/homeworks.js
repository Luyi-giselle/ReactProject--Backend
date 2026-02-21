const db = require('../db/index')

exports.getHomeworks = (req, res) => {
    const student_id = req.session.user.id
    const sql = 'select id, student_id, status, startDate, endDate, title from homeworks where student_id = ?'
    db.query(sql, [student_id], (err, results) => {
        if (err) {
            return res.send({code: 1, msg: '获取作业列表失败'})
        }
        // 格式化时间显示
        const formattedResults = results.map(homework => ({
            id: homework.id,
            student_id: homework.student_id,
            status: homework.status,
            startDate: formatDate(homework.startDate),
            endDate: formatDate(homework.endDate),
            title: homework.title
        }))
        res.send({code: 0, msg: '获取作业列表成功', data: formattedResults})
    })
}

// 格式化日期函数
function formatDate(dateString) {
    if (!dateString) return ''
    const date = new Date(dateString)
    return date.toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    })
}