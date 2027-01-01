# DSH Note

DeepSeek Harness 划词批注插件，支持原文高亮、批注管理、双向跳转与知识整理。Annotate, highlight and organize your AI conversations.

面向电脑浏览器中的 DSH Web。选中一段已完成的回答或自己的消息，点击引用旁的 **批注** 或 **高亮**。日常标记不调用模型。插件不修改对话，也不会主动上传笔记。

## 安装

已安装 DeepSeek Harness CLI 和 pnpm 时，在终端运行以下命令。若有正在运行的 Web 实例，安装完成后将它重启。

```sh
dsh plugin --profile web add github:gunmunailong/dsh-note
dsh --profile web
```

也可以从 GitHub 下载 ZIP，解压后在含 package.json 的目录打开 PowerShell，运行以下命令。DSH 可能链接到该目录，请保留它。

```powershell
dsh plugin --profile web add "$PWD"
dsh --profile web
```

使用内置的消息引用插件。建议固定浏览器、主机名和端口。若打开地址变化，先回原地址导出 JSON，再导入新地址。不要分享带登录凭据的 DSH 启动链接。

## 使用

| 操作 | 入口 |
| --- | --- |
| 写笔记、仅高亮 | 选区工具栏或 Alt+N、Alt+H |
| 编辑、换色、改样式 | 点击标记，选择高亮、下划线或仅角标，Ctrl+Enter 保存 |
| 删除 | 点击标记或在侧栏点编辑，选择删除并确认。仅留标记会清空文字 |
| 查找、收藏 | 会话标题栏的批注按钮或 Alt+B，可按当前、全部、收藏、颜色和关键词筛选 |
| 返回原文 | 点击摘录或回到原文。Alt+↑ 和 Alt+↓ 在当前已显示的标记间移动 |
| 备份 | 侧栏导出全部 JSON 或 Markdown。导入 JSON 按 ID 合并，保留本地同 ID 记录 |

## 数据与限制

- 笔记和原文摘录以明文保存在当前浏览器源的 localStorage 中，同源页面可访问。不同 DSH 用户共用同一浏览器配置和地址时也会共用笔记。清除站点数据、关闭无痕窗口可能丢失数据。重要笔记请定期备份。
- 0.1.0 支持单个正文块内的文字。跨块选区、流式输出、复杂公式与代码不保证还原。重叠处优先打开最近保存的一条，其他记录可从侧栏编辑。
- 通过会话、消息标识、摘录及上下文重新定位。删除消息后仍保留摘录。原文改变、重复内容无法区分或历史尚未加载时，可能需要手动展开或加载后再跳转。
- 目标环境为 DSH Web 0.4.0-rc.2 和新版 Chromium。依赖 DSH 前端的插槽和 DOM 属性，升级后可能需适配。无 CSS Highlight 支持时回退为角标。未适配 TUI、手机原生界面。
- 本地目录安装、Web 启动和 Alt+B 面板已在 DSH 实例验证。选区及会话交互使用模拟插槽测试，尚未用真实模型对话验证。GitHub 远程安装命令未实测。

## 开发

直接加载 client.js，无需打包。index.js 是空的主机入口。运行测试需要 Node、Python 3、Playwright 和 Chromium，必要时用 CHROMIUM 环境变量指定浏览器路径。

```sh
python -m pip install playwright
python -m playwright install chromium
npm test
```

卸载后重启 Web。卸载不会清空浏览器中的笔记。

```sh
dsh plugin --profile web remove dsh-note
```

MIT © 2027 gunmunailong
