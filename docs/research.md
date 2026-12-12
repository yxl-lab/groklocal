# Grok Bot 桌面端调研与 groklocal 的实现范围

[中文使用说明](../README.md) · [English guide](../README.en.md)

2026-12-13 · 依据公开产品页、官方帮助文档与公开界面资料整理。未登录官方客户端做逐项实测。

[官方下载页](https://grok.com/product/download)把 Grok Bot、Grok Build 和 Grok 分为不同产品。本项目选取 Grok Bot 的桌面协作场景作为参考。[官方部署说明](https://docs.grok.com/grok-bot/deployment)描述的桌面端承担对话、检查结果和审批，实际任务由用户专属的托管电脑执行。把执行位置移至个人电脑后，调度、算力、文件权限和可用性也随之改变。

| 参考流程 | groklocal v0.3.0 的实现 | 使用上的差异 |
| --- | --- | --- |
| [助手与记忆](https://docs.grok.com/grok-bot/bots) | 每个助手有独立图标、职责、指令、可编辑记忆和可选资料目录 | 记忆由用户维护。使用云端模型时，每次发送都可独立选择是否带上记忆 |
| [消息与协作](https://docs.grok.com/grok-bot/chat-and-collaboration) | 可折叠侧栏管理助手、历史和任务，右上角展示模型状态和待审批文件。输入框可切换当前对话的模型 | 群聊支持 @ 指定成员。助手按顺序回复，同一轮后续助手可以读到前面的回答。只支持文本附件 |
| [技能与自动化](https://docs.grok.com/grok-bot/skills-routines-and-automations) | 保存指令为技能，复制到定时任务，支持手动执行、暂停、恢复 | 采用本地日历时间，无第三方事件触发。错过多次只补跑一次 |
| [审批和隐私](https://docs.grok.com/grok-bot/approvals-security-and-privacy) | 向云端发送对话与导出 Markdown 各自需要用户确认。批准导出后，应用只在专用目录新建文件 | 不开放任意路径写入、命令执行或代用户登录第三方应用 |
| [托管电脑和应用](https://grok.com/product/bot) | 个人电脑运行服务、保存工作区并调度任务。可授权只读文件夹，也可按需调用云端模型 | 云端仅参与所选模型的推理。没有远程桌面、第三方应用市场、在线会议或跨设备控制。关机时工作暂停 |

## 模型选择与资料去向

v0.3.0 新增可选的自带 API 密钥功能（BYOK）。安装内置模型后仍可离线对话。自动选模和定时任务始终只用本地模型。配置密钥不会切换模型或把定时任务转到云端。用户可在输入框选择提供商，切换对话或新建对话时恢复本地模式。

| 操作 | 发送给提供商的内容 | 用户需要留意的事项 |
| --- | --- | --- |
| 保存配置 | 保存本身不请求云端模型 | 每个服务入口保存一组密钥和模型 ID。桌面端可选系统加密保存，未勾选或使用 localhost 浏览器版时，仅保留到本机服务停止 |
| 测试连接 | 用密钥向所选服务发出固定短消息 `Reply only with OK.`，不带聊天记录 | 测试是一笔真实的 API 请求，提供商可能计费 |
| 发送云端消息 | 每次确认后发送本条消息、本轮附件、角色指令、当前技能和群聊本轮消息 | 另有三个默认关闭的选项，分别允许附带历史及历史附件、助手记忆、授权目录的文件名和摘录。内容可能相互引用，发送前请检查。群聊可能产生多次计费请求 |

可选服务包括 OpenAI、Anthropic、Google Gemini、xAI、DeepSeek、Qwen（中国大陆和新加坡两个入口）、Moonshot Kimi、智谱 GLM、Mistral、OpenRouter 和 Groq。服务商决定模型可用性、价格和数据处理方式。从应用移除密钥不会撤销服务商侧的凭证。

## 技术路径

Electron 主进程启动本机 HTTP 服务，使用随机端口和按次生成的会话凭证。渲染进程没有 Node.js 权限。服务验证 Host、Origin 和凭证。新连接获取工作区快照，生成中按消息增量更新。工作区状态通过临时文件替换保存，意外退出后未结束的回复会标记为中断。

默认的小模型用于降低下载体积和起步门槛。安装器锁定运行时和模型版本并核对 SHA-256。托管的 llama.cpp 子进程仅通过本机 Unix 套接字通信。Ollama 和 LM Studio 接口固定指向回环地址，仅允许调用发现的模型并过滤显式云端标识。第三方本地服务仍需用户自行信任。可参看 [Ollama 云端说明](https://docs.ollama.com/cloud)和 [LM Link 说明](https://lmstudio.ai/docs/developer/core/lmlink)。

## English summary

The [official desktop deployment guide](https://docs.grok.com/grok-bot/deployment) separates the interaction client from a hosted computer. groklocal brings both roles onto one machine. Its scope covers bot profiles, explicit memory, sequential group replies, reusable instructions, scheduled work, read-only local sources, and approval before Markdown export. Model status and pending file reviews appear in the upper-right corner.

The computer hosts the workspace and scheduler. Work pauses when the machine sleeps or the app quits. The starter model prioritizes a small download. Output quality depends on the selected model. Voice, external app integrations, autonomous screen operation and multi-device accounts remain outside this version.

Version 0.3.0 adds optional cloud inference with your own API key (BYOK). Saving one key and model ID per provider endpoint leaves the model selection unchanged. Choose a provider for the current chat. Switching chats or starting a new one returns to local mode. Auto selection and scheduled routines only use local models.

Each cloud message requires confirmation. The request includes the current message and attachments, role instructions, the active skill and this round of group messages. Three separate options let you add chat history with past attachments, assistant memory, or filenames and excerpts from a connected folder. All three are off by default. Review the material you share, since replies can quote earlier sources. A group turn can involve multiple requests.

The desktop app can remember a key with system encryption. Otherwise, including in the localhost browser version, the key lasts until the local service stops. Removing a key from groklocal leaves it active at the provider. A connection test sends the fixed message `Reply only with OK.` without chat content. Providers may bill tests as well as chat requests.
