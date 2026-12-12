# 自带 API 密钥 · Bring your own API key

默认使用本地推理。选用外部模型时，请先核对表中的接收方、账号区域和可用模型。测试连接会发送固定问候 `Reply only with OK.`，可能产生费用。测试不会附带对话记录或附件。

Local inference is the default. Before choosing an external model, check the recipient, account region and model access. The connection test sends only `Reply only with OK.` and may incur a charge. It omits chat history and attachments.

## 官方接口与推荐模型 · Official APIs and suggested models

| 服务 / Service | HTTPS 主机 / Host | 首选型号 / First suggestion | 官方文档 / Reference |
| --- | --- | --- | --- |
| OpenAI | `api.openai.com` | `gpt-5.4-mini` | [Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) · [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini) |
| Anthropic | `api.anthropic.com` | `claude-haiku-5-5` | [Messages](https://platform.claude.com/docs/en/api/messages/create) · [Streaming](https://platform.claude.com/docs/en/build-with-claude/streaming) · [Models](https://platform.claude.com/docs/en/about-claude/models/overview) |
| Google Gemini | `generativelanguage.googleapis.com` | `gemini-3.1-flash-lite` | [StreamGenerateContent](https://aistudio.google.com/api-reference/generate-content/stream-generate-content) · [Gemini 3.1 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite) |
| xAI | `api.x.ai` | `grok-4.3` | [Chat Completions](https://docs.grok.com/developers/model-capabilities/legacy/chat-completions.md) · [Grok 4.3](https://docs.grok.com/developers/models/grok-4.3) |
| DeepSeek | `api.deepseek.com` | `deepseek-flash` | [First API call](https://api-docs.deepseek.com/) · [Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/) |
| 阿里云百炼 Qwen · 北京 / Beijing | `dashscope.aliyuncs.com` | `qwen-plus` | [区域 / Regions](https://www.alibabacloud.com/help/en/model-studio/regions) · [文本生成](https://help.aliyun.com/zh/model-studio/model-list-text-generation) |
| 阿里云百炼 Qwen · 新加坡 / Singapore | `dashscope-intl.aliyuncs.com` | `qwen-plus` | [OpenAI compatibility](https://www.alibabacloud.com/help/en/model-studio/compatibility-of-openai-with-dashscope) · [Models](https://www.alibabacloud.com/help/en/model-studio/text-generation-model/) |
| 月之暗面 Moonshot Kimi | `api.moonshot.cn` | `kimi-k3.1-pro` | [Chat Completions](https://platform.kimi.com/docs/api/chat) · [模型列表](https://platform.kimi.com/docs/models) |
| 智谱 Zhipu GLM | `open.bigmodel.cn` | `glm-5.3-flash` | [对话补全](https://docs.bigmodel.cn/api-reference/模型-api/对话补全) · [GLM-5.3-Flash](https://docs.bigmodel.cn/cn/guide/models/vlm/glm-5.3-flash.md) |
| Mistral | `api.mistral.ai` | `mistral-small-latest` | [Chat completions](https://docs.mistral.ai/inference/conversations/chat-completion) |
| OpenRouter | `openrouter.ai` | `openai/gpt-5.4-mini` | [Chat completions](https://openrouter.ai/docs/api/api-reference/chat/send-chat-completion-request) · [Model providers](https://openrouter.ai/openai/gpt-5.4-mini) |
| Groq | `api.groq.com` | `openai/gpt-oss-20b` | [Chat completions](https://console.groq.com/docs/api-reference) · [GPT-OSS 20B](https://console.groq.com/docs/model/openai/gpt-oss-20b) |

## 使用范围 · Scope

- 自填模型 ID 只更换型号。应用限制目标域名并拒绝重定向。百炼使用两个固定的 DashScope 兼容域名，暂不支持工作区专属域名。[区域说明](https://www.alibabacloud.com/help/en/model-studio/regions)
- Entering a custom model ID changes only the model. The app restricts destinations and refuses redirects. Qwen uses the two fixed DashScope compatibility hosts. Workspace-specific hosts are unsupported. [Regions](https://www.alibabacloud.com/help/en/model-studio/regions)
- OpenRouter 会把请求转发给推理服务商。选择它之前，请查看该型号的[服务商列表](https://openrouter.ai/openai/gpt-5.4-mini)。
- OpenRouter forwards requests to inference providers. Check the selected model’s [provider list](https://openrouter.ai/openai/gpt-5.4-mini) before use.
- Kimi K3 要求原生多轮消息保留推理过程。groklocal 只保存可见回复。授权发送历史时，应用将先前对话作为引用文本附在本轮请求前，并使用低推理强度。[Kimi 思考模型](https://platform.kimi.com/docs/guide/use-thinking-models.md)
- Kimi K3 requires original reasoning for native multi-turn exchanges. groklocal stores visible replies only. When you include history, the app quotes earlier turns before the current request. It uses low reasoning effort. [Kimi thinking models](https://platform.kimi.com/docs/guide/use-thinking-models.md)

## 验证范围 · Verification

[协议测试](../tests/providers.test.mjs)注入模拟网络响应，覆盖 12 个入口、流式文本、错误分类、取消、超时与密钥保护。未使用真实账户或付费请求。厂商可能调整型号和可用区域，请以账号权限为准。

The [protocol tests](../tests/providers.test.mjs) use simulated responses for all 12 endpoints, covering streaming text, error mapping, cancellation, timeouts and credential handling. They use no live credentials or billable requests. Availability varies by provider, region and account.
