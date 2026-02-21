const joi = require('joi')

// 定义用户登录校验规则
const login_schema = joi.object({
    studentid: joi.required().messages({
        'any.required': '学号是必填项'
    }),
    password: joi.string().pattern(/^\d{3}$/).required().messages({
        'string.pattern.base': '密码必须是三位数字',
        'any.required': '密码是必填项'
    })
})

// 导出校验规则
module.exports = {
    login_schema
}
