# groklocal v0.3.0 · BYOK 验证报告

2026 年 12 月 13 日 · Apple M1 · macOS 15.7.3 · [English summary](#english-summary) · [使用说明](../README.md) · [服务商接口](provider-apis.md)

## 验收结论

桌面版和 localhost 浏览器版都能配置自带密钥。默认使用本地模型，定时任务不接入外部 API。外部聊天和测试连接可能收费。本次验证使用随机生成的测试密钥、本地模拟的供应商响应和真实的本地模型。没有用任何人的付费账号测试，不能据此保证特定账号的地区、额度或模型访问权。

## 用户走查

1. **首次设置**　从 ZIP 解压并安装到当前用户的「应用程序」，使用隔离工作区打开安装后的可执行文件。首页「设置模型」可直接进入 API 密钥管理，无需先下载本地模型。核对 12 个入口，切换到英文，保存一次性测试密钥。保存后仍处于本地模式。
2. **保护密钥**　桌面版主动勾选加密保存，检查磁盘上没有测试密钥明文。退出、重启后，输入框仍为空。修改模型 ID 并留空密钥，验证系统能解密旧值并更新，再确认删除和文件移除。临时密钥在服务停止后消失。
3. **控制外发**　在安装版中选择「在此对话使用」，写入草稿后按回车，核对接收方和模型，取消并确认没有创建消息。浏览器测试通过真实本机 HTTP 服务调用适配器，将网络传输替换为模拟响应。测试连接只发送固定短消息，取消对话不发请求。连续两轮分别关闭和勾选历史，检查请求正文是否包含第一轮内容。
4. **群聊**　两位成员时，输入 `@Sage` 列出一位回复者。输入拼错的 `@Saga` 时，沿用未指定成员的规则，确认框列出两位，明确最多调用两次。更改共享范围后，新的请求需要重新确认。
5. **回到本地**　切换或新建对话后，外部模式关闭。本机服务的自动选模列表不包含已配置的外部模型。另用已有的 Qwen3-0.6B Q8 执行本地中英文推理、群聊、技能、任务、文件审批和重启流程。

![本次外部请求的确认窗口](ux/byok-confirm.png)

## 发现与改进

| 场景 | 处理和复测 |
| --- | --- |
| 连接失败时服务商可能在错误正文中回显敏感信息 | 只向界面传递固定错误码，测试鉴权、余额、超时、服务异常和跨流片段的密钥回显 |
| 用户在第一位助手回答期间调整第二位助手的记忆、角色、文件夹或技能 | 在后续发送前检查配置变化。延迟第一轮回复并分别修改记忆、技能和密钥，确认没有第二次调用 |
| 系统密钥存储暂时不可用，已保存配置可能在之后重新出现 | 桌面端仍显示已加密配置并允许删除。模拟加密服务不可用、删除、恢复后，旧密钥未重新出现 |
| 新建群聊时偶尔丢失草稿 | 创建群聊时按已选对话 ID 读取草稿，桌面及浏览器流程均检查切换后的原文。安装版连续四次创建群聊，草稿均保留 |
| 云端界面沿用本地隐私提示可能造成误解 | 顶栏、输入框、等待文字与历史回复分别显示外部模式或来源。OpenRouter 另提示请求会转发给推理服务商 |

## 测试范围与复现

| 检查 | 结果 |
| --- | --- |
| `npm test` | 54 项常规测试。设置 `GROKLOCAL_TEST_DIR` 后共 55 项，通过 55 项，跳过 0 项 |
| `npm run test:byok` | 桌面系统加密、重启恢复、改配和删除，浏览器测试连接、流式回复、历史授权、取消、群聊人数和回到本地模式 |
| `npm run smoke`、`npm run test:installed` | 安装版使用临时工作区和已安装的本地模型。核对中英文界面、附件、停止、文件审批、任务与重启 |
| `npm run test:website` | 本地文件和本机 HTTP，320 / 390 / 768 / 1024 / 1440 像素，另测禁用脚本的中英文页面 |
| 官网用户案例 | 将两个页面的 `#assistants` 与 v0.2.0 对比，中文 2758 字节、英文 3117 字节，均逐字节一致 |
| 依赖和分发 | 测试时 `npm audit` 未报告已知漏洞。核对 ZIP、应用版本和 macOS 临时签名 |

复测命令与环境变量见[开发指南](../README.md#从源码运行)。浏览器端不提供永久保存，关闭标签页不会终止服务。离线使用请选内置模型。聊天记录和附件文本仍以明文保存在本机，密钥存储与工作区分离。

## English summary

The Apple silicon package was installed on macOS 15.7.3 and tested with an isolated profile. The system-encrypted test credential survived a restart and a model change, then was deleted. Browser tests exercised the actual local service with a simulated provider transport. Chat history, memory and folder excerpts were opt-in per request. Group previews showed the responding bots and maximum number of requests. Automatic selection and routines remained local.

All 55 checks passed with real local inference enabled. The 12 provider endpoints were covered by protocol fixtures. No paid requests or customer keys were used. The bilingual site retained both previous examples byte for byte. See the [English guide](../README.en.md) for reproduction steps.

This prerelease is ad hoc signed and lacks Apple notarization. Download quarantine behavior, Intel Macs, Windows and Linux were not tested on physical devices.
