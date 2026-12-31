# Codex Sidecar

[English](README.md) · **简体中文**

Codex Sidecar 是一个 macOS 菜单栏应用，按项目和角色整理本机 Codex 会话。你可以快速找到开发会话，完成修改后切到 QA 会话验收，之后再回到原对话。消息、执行和审批都在 Codex 中完成。

## 快速开始

需要 macOS 14 或更高版本、Swift 6 命令行工具、Node.js 22 或更高版本和 npm。请先打开已登录的 Codex 桌面客户端，并确保能使用 Codex CLI。

```sh
git clone https://github.com/cigemainspur/codex-sidecar.git
cd codex-sidecar
npm ci --ignore-scripts
zsh start.command
```

首次启动会构建 `Codex Sidecar.app`。应用依赖仓库内的本地服务，请把它保留在项目目录中。以后可以双击应用或运行 `zsh start.command`。

## 选择界面语言

点击悬浮面板的齿轮，或右键点击 macOS 菜单栏的 **Sidecar**，打开 **语言 / Language**，选择 **跟随系统**、**简体中文** 或 **English**。切换后立即生效，重启后保留。跟随系统时，中文系统使用简体中文，其他语言使用英文。

兼容 Web 页面有独立的语言选项，选择保存在浏览器中。切换界面语言不会改写项目名、会话标题、自定义角色、提示词、历史消息或模型输出。内置角色提示词为中文。

## 查找与管理会话

| 操作 | 方法 |
| --- | --- |
| 显示或隐藏面板 | 点击 **Sidecar** 或按 **⌥⌘T**。点 × 仅隐藏，右键点击 **Sidecar** 可退出。 |
| 添加项目 | 点击 **添加到 Codex**，选择或新建文件夹。已有项目会直接复用。 |
| 打开会话 | 选择项目，搜索并双击会话。蓝色箭头表示上次从面板请求打开的会话。 |
| 新建会话 | 点击 **新建会话**，在 Codex 发送第一条消息后，会话出现在 **未分配** 下。 |
| 分配角色 | 拖动会话到角色组，或使用行末菜单，确认后生效。也可以解除绑定。 |

面板展开时约每 5 秒通过本机 Codex app-server 同步一次。点击 **归档** 查看历史会话。从 Codex 移除项目后，面板会隐藏该项目，保留本地配置。可通过 **齿轮 → 从本地配置重新添加** 恢复。关联 Git 工区前请核对路径。

## 自定义和分享角色

默认的 **项目研发** 模板包含产品经理、开发、QA、运维和项目经理。打开任务类型菜单，新建模板或选择 **管理 · 项目研发 → 复制并自定义**。为每个角色填写名称和提示词，拖动角色调整顺序。提示词中的工具使用约定不会授予系统权限。

- 保存自定义模板时会生成新版本，你可以选择应用到哪个项目。其他项目保留原版本。
- 切换类型或删除角色可能解除部分会话绑定，确认前请核对数量。历史消息会保留，切回旧版本不会恢复已解除的绑定。
- 点击角色旁的调整按钮，可以补充仅对当前项目生效的指令。
- **导出模板** 保存为 JSON 文件。**导入模板** 后可以先检查再保存。导出内容不含会话绑定、项目补充、聊天记录或经验记录。分享前请检查自由文本里的凭据和隐私信息。

## 可选的角色注入

只使用会话导航时无需安装插件。如果希望发送消息时自动附加角色规则，在仓库目录中运行以下命令。

```sh
MARKET=$(node market.mjs .)
codex plugin marketplace add "$MARKET"
codex plugin add teamdesk-role@teamdesk-local
python3 mac/check-hook.py
```

在 Codex CLI 中输入 `/hooks`，审查该插件的 `UserPromptSubmit` 后决定是否信任。为项目开启 **角色注入**，绑定会话，然后在 Codex 发送消息。

| 状态 | 含义 |
| --- | --- |
| 等待首次使用 | 当前绑定尚未收到插件回执。 |
| 已注入 | 插件已返回当前版本规则，实际执行情况请在对话中核对。 |
| 规则待更新 | 上次返回的规则版本较旧，下次发送时会重新读取。 |
| 已停用 | 角色注入已关闭，历史消息仍保留在上下文中。 |

如果状态没有变化，请检查本地服务、会话目录、角色绑定和 Hook 信任状态。移动仓库或更改 Node 路径后需要重新核对信任。请保留正在使用的 `.teamdesk-market-*` 目录。卸载前先关闭角色注入，再依次运行 `codex plugin remove teamdesk-role@teamdesk-local` 和 `codex plugin marketplace remove teamdesk-local`。

## 本地数据和开发

服务监听 `127.0.0.1:4328`。请勿公开 `projects.json`、`actions.json` 和 `.teamdesk-*`。迁移旧版数据前先停止所有写入并备份，运行 `node migrate.mjs .` 检查报告，再运行 `node migrate.mjs . --apply`。

```sh
npm test
zsh mac/build.sh
# 启动 Sidecar 和 Codex 并选中项目后运行
zsh mac/tests/header.sh
```

[技术文档](docs/README.md) · [兼容 Web 工作台](docs/web-legacy.zh-CN.md)
