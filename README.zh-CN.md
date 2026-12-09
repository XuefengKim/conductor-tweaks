# Conductor Tweaks

给 macOS Conductor 增加可回滚的界面改进。

[English](README.md) · [安装说明](INSTALL.md) · [AI 安装指引](AGENTS.md) · [安全说明](SECURITY.md)

这是一个非官方的本地应用补丁工具，**不是 Conductor 官方插件，也没有使用官方插件 API**。仓库只提供工具源码，不包含 Conductor 应用、聊天记录、凭据或提取出来的原程序模块。新增界面和主要开发文档默认使用英文。

## 功能

| 功能 | 行为 |
| --- | --- |
| Activity 活动视图 | 跨当前账号的活跃工作区查找对话，包含已经关闭的标签。 |
| 按最近一轮排序 | 使用最后一轮用户消息的开始时间；助手回复和重新打开不会把对话顶上来。 |
| 重新打开 | 通过应用原有能力，恢复原对话并进入所属工作区。 |
| 竖排标签 | 有实色背景、真正占据宽度的独立侧栏，正文使用剩余空间；可切回横排。 |
| 选中态 | 复用应用侧栏主题颜色，显示圆角背景。 |
| 撤销 | 关闭 Chat 或归档 Workspace 成功后，底部显示 Undo；编辑器外支持 Ctrl+Z、⌘Z。 |
| 隐藏 FREE | 仅隐藏标签，不改变订阅或权限；安装时可选择保留。 |

撤销记录仅保留在当前应用会话内，最多 20 步。归档开始时立即显示提示，提前点击 Undo 会等待成功后恢复。鼠标悬停或键盘聚焦时提示保持显示；其他情况下显示 12 秒，消失后快捷键仍可撤销。输入框和终端保留自己的文字撤销。撤销不会恢复永久删除、重启已停止的 Agent，或还原外部 PR 操作。遇到目录或分支冲突时会停止恢复并保留重试入口。

## 支持范围

当前仅支持 macOS Apple Silicon 上，`compatibility.json` 记录的**原始 Conductor 0.104.3 模块**。只看版本号相同还不够，安装器会检查 SHA-256 和集成位置；未知版本、其他改版和已打补丁的应用都会被拒绝。请先使用对应备份回滚，不能强行修改指纹绕过检查。

安装需要 Python 3.10+、Node.js 18+ 和 macOS 自带的 `codesign`。安装器没有第三方 Python 依赖，不需要 GitHub Token 或 API Key。

这是初始实验版本：自动测试覆盖排序、布局切换和草稿保留、撤销服务调用、快捷键隔离、失败重试、归档冲突、ASAR 校验和回滚保护。本地原生检查覆盖了旧版竖排标签、关闭对话后恢复、归档工作区后恢复，以及英文 Activity、Undo 和恢复提示；更广泛的平台和新版分栏界面覆盖仍需进一步验证。请不要把模拟测试理解为所有原生操作均已验收。

## 把链接交给 AI 安装

可以复制下面这段话：

```text
请帮我安装 https://github.com/XuefengKim/conductor-tweaks。
先读取 README.md、INSTALL.md、AGENTS.md 和 SECURITY.md，运行只读的 plan 检查。
如果我的版本受支持，先说明重新签名、应用级 library validation 例外和钥匙串提示的影响；
如果我还没有明确同意这些改动，先征得同意。让我正常退出 Conductor 后再安装，
验证备份，并给我本次准确的回滚命令。不要读取聊天或凭据、强退 Agent 或关闭系统安全保护。
```

AI 需要有本机文件和终端权限；只有网页聊天能力时，单靠一个链接无法修改原生应用。

手动开始检查：

```sh
git clone https://github.com/XuefengKim/conductor-tweaks.git
cd conductor-tweaks
python3 conductor_tweaks.py plan
```

后续安装和回滚请按 [INSTALL.md](INSTALL.md) 操作。不要跳过签名影响说明。

## 为什么可能再问密码

修改应用后，原开发者签名会失效。工具使用本地临时签名，并为这个应用增加 `disable-library-validation` entitlement，以便加载保持原签名的 Electron 框架。这会放宽该应用的库验证，并可能让钥匙串重新询问 Conductor Safe Storage 权限。同一版本可能记住“始终允许”，再次重新打包后仍可能再问。

工具不会修改钥匙串访问控制，也不会读取或代填密码。密码只能由你在系统弹窗内输入。备份仅留在本机，不能上传到公开仓库。

## 开发

```sh
npm ci
npm test
```

主要说明和贡献流程见英文 README。原创工具代码采用 MIT 许可证；Conductor 应用、商标和第三方依赖仍归各自权利人所有。
