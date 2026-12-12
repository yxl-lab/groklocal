# groklocal

[English](README.en.md) · [产品调研与功能对照](docs/research.md) · [体验报告](docs/ux-report-v0.2.0.md) · [下载 v0.2.0](https://github.com/yxl-lab/groklocal/releases/tag/v0.2.0)

groklocal 是一款中英文双语桌面 AI 助手。你的电脑运行服务、模型和定时任务。无需注册或提供 API 密钥。模型安装后，使用内置推理引擎即可离线工作。

![groklocal 中文桌面](docs/desktop-zh.png)

## 雾白桌面

v0.2.0 使用单色 G 标志、线条图标和可折叠侧栏。打开新对话时，直接在中央输入。点输入框旁的 **＋** 可添加文本资料、使用技能或要求生成 Markdown。右上角显示模型状态和本机文件，有待审批内容时文件夹会亮起蓝点。

**离线官网**　解压发布页里的 `groklocal-website.zip`，双击 `index.html`（中文）或 `en.html`（英文）。源码位于 [website/](website/)。图片和脚本都在本地，打开页面无需启动服务。下载应用需要有仓库访问权的 GitHub 账号。

## 开始使用

1. Apple Silicon Mac 可从预发布页下载并解压 `groklocal-mac-arm64.zip`，将 groklocal 拖入「应用程序」并打开。应用采用本机临时签名，未经过 Apple 公证。若系统阻止下载版本，可按下文从源码运行。
2. 在首页点「设置本地模型」→「下载并安装」，获取 [llama.cpp](https://github.com/ggml-org/llama.cpp/releases/tag/b13171) 和 [Qwen3-0.6B Q8](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF)，合计约 660 MB。文件大小和 SHA-256 校验通过后才能安装。安装时可以取消或关闭设置窗口，继续下载时请保持应用运行。完成后点「开始对话」。首次启动模型可能需要数十秒。
3. 也可启动本机 Ollama 或 LM Studio，在「设置」里刷新并选择模型。自动选择会优先使用已安装的内置模型。0.6B 模型便于入门，复杂写作、代码或长文档更适合能力较强的本地模型。
4. 用左下角的 **EN** 切换语言。按 Enter 发送，Shift + Enter 换行，⌘/Ctrl + K 搜索，⌘/Ctrl + N 新建对话，⌘/Ctrl + B 收起侧栏，⌘/Ctrl + , 打开设置。未发送的草稿只保留在本次会话中。

**从 0.1.0 升级**　完全退出旧客户端和本机命令行服务，备份应用数据目录后替换应用。原有文件、工作区和已安装的内置模型可继续使用。

## 试试用会议记录生成周报

1. 建一个只放本周资料的文件夹，放入几份 UTF-8 Markdown 文件。点击 Sage 旁的「…」，选「只读资料文件夹」并授权。
2. 发送「按项目列出本周进展、待办、负责人和截止日期。缺失的信息请写未提及，并对应到文件名。」展开回复中的来源核对原文。
3. 在消息下方把指令存为技能，或设为每周五的定时任务。也可在技能库中用时钟图标新建任务。任务复制指令，之后修改技能不会改变已有任务。附件不会自动跟随任务。
4. 在回复下方选择「保存为文件」，核对内容后批准。生成的 Markdown 会出现在右上角的「本机文件」中。拒绝不会写入文件。

## 工作方式

- **多助手**。Nova 负责日常规划，Sage 分析资料，Pixel 帮你写作，Atlas 协助编程。可创建、隐藏或编辑助手，设置独立指令和跨对话记忆。记忆由你编辑或从回复中确认添加。
- **群聊**。最多 8 位助手。默认按顺序作答，后续成员能参考前面的回复。输入 `@Sage` 指定回复人。群聊内容对成员可见，助手可能在回复中提及其记忆或资料。
- **资料**。单轮最多 5 个 UTF-8 文本附件，每份最多 64,000 个字符，合计 128,000 个字符。只读目录仅检查顶层的 TXT、MD、CSV、JSON，每份最多 64 KiB。最多提供 60 个候选文件名和最近 5 份文件的节选。跳过隐藏文件、符号链接和部分敏感文件名。请只选择专用目录，名称过滤无法识别所有敏感内容。长文本和历史会按上下文预算截取。
- **定时任务**。支持单次、每天、工作日和每周，可立即执行、暂停或恢复。按电脑本地时间运行。Mac 关闭窗口后服务继续运行，完全退出或电脑休眠时无法执行，恢复后合并补跑一次。模型不可用时会在对话中标记错误。

## 数据和边界

应用仅监听 `127.0.0.1` 的随机端口。每次启动生成新的访问令牌。内置模型通过本机 Unix 套接字通信。可选外部服务固定为 Ollama 11434 和 LM Studio 1234。请仅运行可信服务并关闭云端转发和 LM Link，程序无法核实第三方服务如何处理请求。

macOS 数据位于 `~/Library/Application Support/groklocal/`。对话、附件文本、设置、文件夹路径、记忆和任务以明文存于 `workspace.json`。备份前请退出。已批准的文件在 `outputs/` 中，删除对话不会删除它们。模型和运行时位于 `runtime/`。应用不会自动执行生成的代码，不会接管电脑或登录第三方账号。

这是受 Grok Bot 工作方式启发的独立实现，使用自有界面和本地模型。与官方产品没有隶属关系。语音会议、跨设备同步、云电脑、应用连接器和通用桌面自动操作未包含在本版。请核实模型生成的内容。

## 从源码运行

需要 Node.js 22.12+ 和 npm。已在 Apple Silicon macOS 上验证。Intel Mac 的内置引擎安装包已核对，未做实机测试。Windows 和 Linux 可从源码尝试，需使用外部本地模型，尚未验证。

```sh
npm ci
npm start
```

| 命令 | 用途 |
| --- | --- |
| `npm test` | 测试推理适配、任务、权限、读写和流式通信 |
| `npm run smoke` | 在临时目录运行 Electron 桌面流程测试 |
| `npm run test:website` | 使用本机 Chrome 验证双语静态官网 |
| `npm run test:installed` | 指定安装路径和模型来源后，在独立工作区验证安装版，见下文 |
| `npm run pack` | 构建当前平台应用到 release，macOS 同时生成 ZIP |
| `npm run serve` | 单独启动本机服务，使用终端显示的私密链接，默认数据在 ~/.groklocal，浏览器模式没有系统文件夹选择器 |

已有内置模型时，可在 macOS 额外运行真实推理检查。

```sh
export GROKLOCAL_TEST_DIR="$HOME/Library/Application Support/groklocal"
npm test
npm run smoke
```

要验证已安装的 Mac 应用，沿用上面的 `GROKLOCAL_TEST_DIR`。如果希望从零走完下载安装流程，设置 `GROKLOCAL_INSTALL_TEST=1`，测试会联网重新下载约 660 MB。测试仅操作临时工作区，退出后清理。

```sh
export GROKLOCAL_EXECUTABLE="$HOME/Applications/groklocal.app/Contents/MacOS/groklocal"
npm run test:installed
```

开发版和安装版都可通过 `GROKLOCAL_DATA` 指向其他目录。如果升级后看见空白工作区，检查是否设置过该变量。不要让多个服务同时写入同一工作区。
