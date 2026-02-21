const db = require("../db/index");

exports.changePassword = (req, res) => {
  const { studentid, oldPassword, newPassword } = req.body;

  // 验证必填参数
  if (!studentid || !oldPassword || !newPassword) {
    return res.send({ code: 1, msg: "学号、原密码和新密码不能为空" });
  }

  // 验证新密码不能与原密码相同
  if (newPassword === oldPassword) {
    return res.send({ code: 1, msg: "新密码不能与原密码相同" });
  }

  // 查询用户信息
  const sql = "SELECT * FROM users WHERE studentid = ?";
  db.query(sql, [studentid], (err, results) => {
    if (err) {
      console.error("数据库查询错误:", err);
      return res.send({ code: 1, msg: "修改密码失败" });
    }

    // 检查用户是否存在
    if (results.length !== 1) {
      return res.send({ code: 1, msg: "用户不存在" });
    }

    const user = results[0];

    // 验证原密码是否正确
    if (oldPassword !== user.password) {
      return res.send({ code: 1, msg: "原密码错误" });
    }

    // 更新密码
    const sqlUpdate = "UPDATE users SET password = ? WHERE studentid = ?";
    db.query(
      sqlUpdate,
      [newPassword, studentid],
      (updateErr, updateResults) => {
        if (updateErr) {
          console.error("密码更新错误:", updateErr);
          return res.send({ code: 1, msg: "密码更新失败" });
        }

        if (updateResults.affectedRows === 1) {
          res.send({ code: 0, msg: "密码修改成功" });
        } else {
          res.send({ code: 1, msg: "密码修改失败" });
        }
      }
    );
  });
};
