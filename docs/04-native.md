# Codex Sidecar · 原生角色插件试验

正式库、全局插件和业务会话均不用于试验。先运行 `npm test`，再用 `node tests/cli-probe.mjs` 做独立负对照。后者创建临时 HOME、CODEX_HOME 和空目录，安装本地市场，向回环模拟模型提交一条合成消息，最后移除插件与市场。它不建立角色绑定。正向试验需操作者按 [官方 Hook 指南](https://developers.openai.com/codex/hooks/) 审查并信任本次安装。

## 独立 CLI 环境

在仓库根目录新开一个终端，以下环境变量只保留在该终端。不要在已运行正式服务的目录中生成测试数据。

```sh
LAB=$(mktemp -d)
LAB=$(cd "$LAB" && pwd -P)
export CODEX_HOME="$LAB/codex"
export CODEX_SIDECAR_DATA_DIR="$LAB/data"
mkdir -m 700 "$CODEX_HOME" "$CODEX_SIDECAR_DATA_DIR" "$LAB/project"
MARKET=$(node market.mjs "$CODEX_SIDECAR_DATA_DIR")
codex plugin marketplace add "$MARKET"
codex plugin add teamdesk-role@teamdesk-local --json
printf '%s\n' "$LAB/project"
PORT=0 node server.mjs &
DESK_PID=$!
```

- 打开终端打印的本机 URL，在 Web 打开上面输出的空目录。只给测试项目 QA 和开发分别设置随机标记。生成器将当前 Node 绝对路径及固定快照目录写入市场副本。不要从受测项目加载脚本。更新 Node、移动目录或修改插件后重新生成、安装并审查。
- 在同一终端用 `codex -C "$LAB/project" --sandbox read-only`。仅使用获准的独立测试账号或模型环境，不复制正式凭据。用 `/hooks` 审查 teamdesk-role@teamdesk-local 下唯一的 UserPromptSubmit，核对安装目录、hooks/hooks.json、hook.mjs、reader.mjs、location.json 和 Node 路径。只信任该项当前内容。不能精确审查就停止，保持手动复制。不改默认信任策略。
- 用 Web 的“原生角色管理”开启测试库全局开关和该测试项目开关。按 [验收卡](03-roadmap.md#原生桌面验收卡) 测试。每轮重新点“预览与复制”查看该会话最近一次回执和时间。Web 交给桌面后仍需显式确认绑定才注入，确认将归档 Web 槽。返回 Web 前先解绑，再确认桌面已释放，最后选择 Web 会话。旧规则可能留在历史中。
- 桌面端需要单独授权的隔离配置和两个空白会话。不能假定桌面共享上述 CODEX_HOME。只有桌面确认加载同一测试市场，且用户在设置的 Hooks 中审查并信任该项后才做桌面验收。没有独立配置时保持待验收，不全局安装。

## 诊断和撤销

- 通过 App Server 的 hooks/list 核对 source 为 plugin、eventName 为 userPromptSubmit、插件 ID、enabled 和 trustStatus。未发现、未信任、未知会话 ID、目录不匹配、过期或快照损坏均不得推断成功。仅支持本机 UUID 格式 ID 和已核准的规范路径。
- 快照在测试数据目录 .teamdesk-native/，目录 0700、文件 0600。每 10 秒续期，30 秒过期，校验主机和服务进程。规则最多 8000 UTF-8 字节，总快照最多 2 MiB。超限时不截断必要约束。回执按会话摘要覆盖，仅含摘要、全库版本与时间，表示处理器已生成返回值。插件无法证明宿主采纳、请求送达或模型遵循。无回执时仍需检查宿主、路径和权限。
- 可解绑、关闭项目或全局开关。关闭后新提交不应带新规则，已进入历史的上下文不会消失。发布失败时等待旧快照过期。退出测试 CLI 后在同一终端执行以下操作，再用全新会话检查。勿在默认环境运行卸载命令。

```sh
kill -TERM "$DESK_PID"
wait "$DESK_PID"
codex plugin remove teamdesk-role@teamdesk-local
codex plugin marketplace remove teamdesk-local
```

旧版恢复步骤见 [项目说明](../README.md#升级与恢复)。
