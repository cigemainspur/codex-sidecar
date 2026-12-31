# Codex Sidecar · 技术实现方案与验证记录

> 当前优先级见 [原生首版验收要求](05-native-first.md)。原 M0–M2 合并为 N1，网页仅兼容。下文旧排期与交接指令作为历史记录。

配套 [PRD](01-PRD.md) · 除“现有实现”和“验证记录”外，以下均为拟建方案。

## 1. 已有实现与边界

| 文件 | 当前机制 | 改造注意点 |
|---|---|---|
| [server.mjs](../server.mjs) | Node HTTP，默认 127.0.0.1:4328，POST /api，GET /events。按请求启动 codex app-server，通过 stdio 发送 JSON-RPC | 角色直接存 id、busy、log、events，业务和进程生命周期耦合。列表只取当前 cwd 前 100 条；绑定变化会清空该角色页面记录 |
| [policy.mjs](../policy.mjs) | setup 初始化项目；compose 组装四层；feedback、learn、collect 处理经验与缺陷；inspect、gate 检查 Git 与证据 | 团队角色和经验靠数组下标 j 对齐。compose 还混合了执行权限和文案 |
| [templates.json](../templates.json) | 通用规则和角色模板 | 初始化种子与用户运行时配置分离。不可用模板覆盖用户修改 |
| [client.js](../client.js)、[index.html](../index.html) | 原生 JS、DOM、弹窗、角色卡、任务日志、SSE 通知后重取状态，另有定时刷新 | 当前按项目与角色索引选择，改成稳定 ID；不能将客户端选择的角色当作身份认证 |
| projects.json | 本机私有数据，整份写入 .tmp 再 rename，权限 0600 | 原子替换不等于多进程互斥。不可提交、传给网页扩展或作为测试夹具 |
| [test.mjs](../test.mjs) | node:test，现有 4 项，编写时 npm test 全通过 | 已覆盖路径隔离、四层/写入、经验/缺陷、版本拦截；没有桌面插件端到端测试 |

Web 派发实际调用 thread/start 或 thread/resume，以 developerInstructions 传前三层，turn/start 传第四层，监听事件并用 turn/interrupt 停止。结束尝试 thread/unsubscribe 并关闭进程。desktop 布尔值仅表示本地人为交接。日志只覆盖本服务发起的任务。真实桌面端未承诺同步状态。

## 2. 历史验证记录

以下为此前本机实验归档，版本更新后须复测。环境为 Apple Silicon Mac、ChatGPT.app 26.1218.102019、内置 codex-cli 0.180.0-alpha.5.1。请先记录当前版本，不要把旧数字写成测试常量。

| 试验 | 观测 | 可用结论与不可外推之处 |
|---|---|---|
| App Server 独立列举和读取 | 当时 16 个 示例项目 常规会话按 ID 对齐，含 worktree；严格按主目录查到 11 个 | 可做只读目录。后续复盘加归档和引用得到 25 个，统计口径不同。不能保证列表包含所有历史会话 |
| 独立恢复及回显 | 空闲原会话收到标记，桌面端能读到相同 turn ID 和回复 | 能续聊，不证明两端可同时驱动。独立端显示 notLoaded 时桌面端可显示 idle；proxy 连接未成功 |
| Web 工作台 | 真实测试会话验证命令事件、输出、中断、重连、刷新；五角色迁移、同名项目隔离及单次经验测试通过 | 仅证明 Web 执行路径。曾实际遇到桌面“已在另一个应用中打开” |
| 官方本地插件 | 隔离 CODEX_HOME 的本地市场安装 role@teamdesk-local。hooks/list 识别来源 plugin，事件 userPromptSubmit，初始 untrusted | 正式安装需审查与信任。隔离试验使用一次性测试信任豁免，未修改正式客户端，不得将该参数写入正式安装或启动流程 |
| 动态注入 | 真实 CLI、只读测试目录、本机模拟模型端点，见下表 | 验证了输入请求内的 developer 上下文，不证明真实模型遵循，也不证明桌面加载插件 |
| 面板与导航 | 宿主注册 codex URI；官方 Thread Entrypoint 为内容标签页，入口参数为空对象；电脑操作工具禁止操控该客户端自身窗口 | 注册协议不证明任意会话链接可用。未验证自由拖动、获取前台焦点 ID、指定会话跳转。宿主内置工具不等于第三方插件 API |

### 2.1 四轮对照试验

| 逻辑会话 | 映射操作 | 模拟端点收到的 developer 标记 |
|---|---|---|
| A 第 1 轮 | 未绑定 | 无 |
| A 第 2 轮 | 绑定 ALPHA_473 | ALPHA_473 |
| A 第 3 轮 | 改为 BETA_859 | ALPHA_473、BETA_859 |
| B 第 1 轮 | 未绑定 | 无 |

原实验由 CLI 自己恢复 A，钩子只读 session_id 并返回上下文。没有对同一个已打开的桌面会话做双客户端并发实验。关键结论是**插件本身不需要 resume，不能据此宣称桌面零锁冲突已验收**。旧角色仍存在于历史中，切换高冲突岗位时建议新建会话。

### 2.2 官方依据

- [Codex Hooks](https://developers.openai.com/codex/hooks/) 说明 UserPromptSubmit、additionalContext、输出限制与信任。正式验证应检查本机 hooks/list 和实际输入字段。
- [Codex App Server](https://developers.openai.com/codex/app-server/) 涵盖线程、轮次、订阅与审批。按本机生成的协议 schema 做版本兼容。
- [Plugin Extensions](https://developers.openai.com/plugins/build/extensions) 和 [MCP Extensions 规范](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md) 描述侧栏、线程入口及深链。插件内页面路由不等同于切换任意 Codex 会话。

## 3. 架构决策

沿用 Node、静态 Web 与本地存储，先实现最小可用链路。角色管理、会话发现、任务执行、宿主 UI 四者独立。原生模式与 Web 主动执行互斥。面板路线可独立替换。

~~~mermaid
flowchart LR
  UI[Web / 可选宿主面板] --> API[本地管理 API]
  API --> B[绑定与规则库]
  API --> D[只读会话目录]
  B --> S[最小规则快照]
  Native[原生 Codex 提交] --> H[UserPromptSubmit 插件]
  H --> S
  H -->|additionalContext| Native
  API -->|仅工作台执行模式| W[Web 执行适配器]
  W --> AS[Codex App Server]
  D -->|只列举和读取| AS
~~~

### 3.1 组件划分

| 建议路径 | 单一职责 |
|---|---|
| src/store.mjs、src/migrate.mjs | 校验 schema、稳定 ID、备份、幂等迁移、单写者、乐观锁 |
| src/catalog.mjs | 只允许初始化、thread/list 和必要的 thread/read；遍历游标、归档和确认过的关联目录 |
| src/bindings.mjs | 分配、改派、解绑、撤销、执行端切换，保留历史 |
| src/compose.mjs | 输入规范化配置与角色，纯函数生成文本、来源、版本、权限说明；Web 与插件共用 |
| src/snapshot.mjs | 生成最小快照、撤销、过期、回执与短期租约。不得持有执行能力 |
| plugins/teamdesk-role/ | 官方插件清单、hooks/hooks.json、最小本地处理器、安装与停用指南 |
| src/web-runner.mjs | 将现有 codex() 和子进程生命周期移入，仅 Web 主动模式可调用 |
| src/issues.mjs、src/releases.mjs | 缺陷、交接、证据及审批状态机。Hook 不可触达部署入口 |
| tests/fixtures、tests/integration | 脱敏协议样本、模拟端点、断言、故障与迁移回归 |

### 3.2 数据模型与迁移

沿用现有 projects.json，新增 schemaVersion 和 revision。先维护一个服务写者；若未来引入并发执行器，再评估 SQLite。对外只用稳定 ID，兼容层临时接受旧下标。

| 实体 | 关键字段与约束 |
|---|---|
| Project | projectId、rootRealpath、approvedWorktrees、config、flags、revision。规范路径唯一；Git common dir 仅提供关联建议 |
| TeamRole / ProjectRole | roleId 为 product/dev/qa/ops/lead；团队模板、角色版本、项目覆盖、是否启用。角色显示名称可变 |
| Session | hostId + threadId 唯一，projectId、cwd、title、source、lastObservedAt、owner、observedState、logRef。角色不拥有日志 |
| Binding | sessionKey、roleId、revision、effectiveAt、endAt、enabled。每会话至多一个有效绑定，每角色可多会话 |
| Experience | id、roleId、projectId 或通用范围、rule、status、scope、revision、sourceRef、reviewedAt、lease。单次标明适用会话或角色 |
| Run / Receipt | runId、sessionKey、turnKey、origin、bindingRevision、policyVersion、mode、state、timestamp、reason。禁止保存原生消息全文 |
| Issue / Handoff | id、来源、目标角色和会话、环境、提交、重现、关联证据、状态、历史、去重键 |
| Release | projectId、environment、sha、artifactDigest、checks、approval、rollback、state。审批与同一份候选指纹绑定 |

迁移顺序：停止旧写者并确认没有任务 → 在权限受限目录备份 → 读旧数组或现有对象 → 固定旧索引映射 0 产品、1 开发、2 QA、3 运维、4 统筹 → 提取 role.id 为会话 ID、role.prompt 为项目覆盖 → 转换经验 j 和引用 → 核对数量、ID、日志摘要、权限和状态 → 原子替换。无会话的旧记录保留为未绑定历史。重复 ID、目录歧义只标记冲突，不自动合并。旧绑定默认关闭新注入，停用状态不擅自启用。迁移重复执行结果不变。恢复时先停止新服务、留存新增记录，再以匹配的旧版和备份恢复。

### 3.3 不接管会话的注入协议

1. 用户批准某目录和会话绑定。服务生成仅含匹配键、角色版本、文本、有效期和启停标记的本地快照，写临时文件再原子替换。目录 0700，文件 0600，拒绝不受信任的路径和符号链接。插件路径由用户安装时确定，不从项目读取可执行指令。
2. Hook 通过标准输入读取事件，校验 UserPromptSubmit、session_id、规范化 cwd 和本地主机。对照确认 CLI 与桌面 ID 是否一致；未知格式不猜测。无匹配、来源不明、过期或拒绝授权时不注入。
3. 首版仅带已批准的前三层及适用的任务约束。用户原文由宿主保留，绝不把用户原文、缺陷正文、工具结果或历史对话提权为 developer 指令。原生模式不复用 Web 的 writing 文案，不宣称强制沙箱。摘要只来自审批过的规则。控制字数并按来源裁剪；必要约束装不下时跳过并记录原因。
4. 标准输出只写协议 JSON，不输出调试文字。每次提交重新读版本，无需后台接管线程。仅记脱敏回执，明确区分“规则已发布、Hook 已返回、模型请求已观测、行为经人工验证”。不能由第一项推断后三项。
5. 处理器不调用 App Server，不发送新消息，不读凭据，不执行项目命令。异常默认允许原生消息继续并标记规则未验证。权限控制另由客户端、沙箱和发布服务执行。高风险动作缺证据时拒绝。
6. Web 执行会话不发布原生注入快照，防止相同规则注入两次。原生 → Web 时先撤快照、等待操作者确认桌面已释放，遇忙或锁冲突立即退出，不派生新分支。Web → 原生须等待本服务进程退出。只对本服务持有的 turn 提供停止。

最小输出示例：

~~~json
{"hookSpecificOutput":{"hookEventName":"UserPromptSubmit","additionalContext":"Codex Sidecar · QA · 规则 v7 · 本轮有效。分别列出模拟与真机结果。"}}
~~~

**单次规则**：Web 维持 turn/start 成功后消费。原生 Hook 发生在提交前，不能把返回当作派发成功。第一版先禁用原生单次经验。待验证可靠的 turn 标识与回执后，通过单写者申请短租约，同一逻辑提交返回同一快照，成功确认后消费，超时未知进入待核对，不自动重复投放。服务离线跳过单次规则。若宿主不提供可靠关联，保持手工附加。

### 3.4 管理接口建议

维持现有 POST /api 的 op 兼容。以下为拟新增操作，客户端不得假定已实现。写入带 expectedRevision，冲突返回 409 并提示刷新；敏感操作带 requestId 去重。

| op | 输入 | 结果 |
|---|---|---|
| catalog | projectId、cursor、includeArchived | 只读会话摘要、目录与下一页，不读取所有正文 |
| assign / unassign | sessionKey、projectId、roleId、expectedRevision | 绑定版本、影响范围、历史及快照状态 |
| switchOwner | sessionKey、owner、确认信息 | 控制权变化或阻塞原因，仅管理映射 |
| effectivePolicy | sessionKey、mode、可选草稿 | 分层预览、来源、版本、约束强度、裁剪提示 |
| reviewExperience | id、scope、editedRule、expectedRevision | 审批记录与受影响绑定，不触发会话 |
| newHandoff | source、target、issueId、evidenceRefs | 草稿 ID，不直接发送 |
| capabilityStatus | projectId | 插件发现、信任、最后回执、可用 UI 和降级原因 |

原有 /events 只推变更通知；后续按项目和 revision 增量拉取。远端 MCP 或插件 iframe 不可直接获得全量 /api 状态。保留 Host、Origin 检查，不为面板关闭校验或开启通配 CORS。需要跨宿主桥接时使用独立窄接口、短期授权及项目范围校验。

### 3.5 面板、导航与降级

先用现有网页实现角色树和拖放。MCP 实验使用官方 thread 入口与最小工具，对照两个原生窗口，看能否得到可稳定关联的标识。不根据空参数、窗口标题、最近更新时间或当前登录账号推断前台会话。仅当获得公开且实测的导航入口，才启用点击跳转。插件深链只打开插件页面时不算通过。若宿主不支持，保留 Web 页面，按用户反馈再考虑 SwiftUI NSPanel。悬浮窗仅为窗口容器，不能自动获得宿主权限。

## 4. 风险与故障处理

- 全局经验外泄：审批前显示影响范围，对路径、地址、令牌和项目专名预警；默认项目内，敏感内容不自动上传。原生纠错提取需要显式同意，优先本地，默认不保存原文。
- 权限误解：提示词是行为约定，开发者上下文不能替代权限。现有 QA 与运维角色可由同一用户切换；真正规范多人审批需外部身份与 CI。
- Git 信息陈旧：本地 status 不代表远端最新。标记最后核对时间，明确是否联网核验。构建结果应有可追溯记录，人工填写非空不代表构建通过。
- 脚本边界：生产脚本需独立维护、规范路径、限制参数、校验制品和审批；超时不自动重试，先核实实际部署状态。验收仅用无副作用替身。
- 版本兼容：升级后检查插件来源、事件字段、回执及线程协议。任一能力失效只关闭相关功能。提供项目级和全局停用、撤销快照、恢复原生对话的入口。
