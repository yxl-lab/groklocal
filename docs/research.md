# Grok Bot 桌面端调研与 groklocal 的实现范围

[中文使用说明](../README.md) · [English guide](../README.en.md)

2026-12-13 · 依据公开产品页、官方帮助文档与公开界面资料整理。未登录官方客户端做逐项实测。

[官方下载页](https://grok.com/product/download)把 Grok Bot、Grok Build 和 Grok 分为不同产品。本项目选取 Grok Bot 的桌面协作场景作为参考。[官方部署说明](https://docs.grok.com/grok-bot/deployment)描述的桌面端承担对话、检查结果和审批，实际任务由用户专属的托管电脑执行。把执行位置移至个人电脑后，调度、算力、文件权限和可用性也随之改变。

| 参考流程 | groklocal v0.1 的实现 | 使用上的差异 |
| --- | --- | --- |
| [助手与记忆](https://docs.grok.com/grok-bot/bots) | 每个助手有头像、职责、指令、可编辑记忆和可选资料目录 | 记忆由用户维护，避免静默写入推测性事实 |
| [消息与协作](https://docs.grok.com/grok-bot/chat-and-collaboration) | 左侧管理助手与历史，中间展示流式回复，右侧展示本机状态、待审批文件和任务。群聊支持 @ 指定成员 | 群聊按顺序调用模型，不会自行无限转派。仅支持文本附件 |
| [技能与自动化](https://docs.grok.com/grok-bot/skills-routines-and-automations) | 保存指令为技能，复制到定时任务，支持手动执行、暂停、恢复 | 采用本地日历时间，无第三方事件触发。错过多次只补跑一次 |
| [审批和隐私](https://docs.grok.com/grok-bot/approvals-security-and-privacy) | 模型只提出文件内容，用户批准后应用以新文件写入专用目录 | 不开放任意路径写入、命令执行、账号登录或外部消息发送 |
| [托管电脑和应用](https://grok.com/product/bot) | 真实本机文件夹的有限只读接入，使用本地模型处理资料 | 没有远程桌面、第三方应用市场、在线会议或跨设备控制。关机时工作暂停 |

## 技术路径

Electron 主进程启动本机 HTTP 服务，使用随机端口和按次生成的会话凭证。渲染进程没有 Node.js 权限。服务验证 Host、Origin 和凭证。新连接获取工作区快照，生成中按消息增量更新。工作区状态通过临时文件替换保存，意外退出后未结束的回复会标记为中断。

默认的小模型用于降低下载体积和起步门槛。安装器锁定运行时和模型版本并核对 SHA-256。托管的 llama.cpp 子进程仅通过本机 Unix 套接字通信。Ollama 和 LM Studio 接口固定指向回环地址，仅允许调用发现的模型并过滤显式云端标识。第三方本地服务仍需用户自行信任。可参看 [Ollama 云端说明](https://docs.ollama.com/cloud)和 [LM Link 说明](https://lmstudio.ai/docs/developer/core/lmlink)。

## English summary

The [official desktop deployment guide](https://docs.grok.com/grok-bot/deployment) separates the interaction client from a hosted computer. groklocal brings both roles onto one machine. Its scope covers bot profiles, explicit memory, sequential group replies, reusable instructions, scheduled work, read-only local sources, and approval before Markdown export. The right panel reports local state. It does not represent a remote desktop.

Local operation trades continuous cloud availability for control over inference and files. Work pauses when the machine sleeps or the app quits. The starter model prioritizes a small download. Output quality depends on the selected model. Voice, external app integrations, autonomous screen operation and multi-device accounts remain outside this version.
