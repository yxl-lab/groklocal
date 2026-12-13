# groklocal

[English README](README.en.md) · [开始使用](#开始使用) · [功能图解](#功能图解) · [用法示例](#用法示例) · [从源码运行](#从源码运行) · [MIT 许可证](LICENSE)

**中英文双语的本地 AI 桌面应用。** 创建自己的 AI 助手，为每位助手设置独立记忆。你可以单独对话，也可以组建群聊，让几位助手一起完成任务。定时任务用本地模型执行，生成的 Markdown 文件由你审批后保存。

**用本地模型离线工作**，或 **用自己的 API 密钥连接云端**。桌面端和 localhost 浏览器版都支持自带密钥（BYOK）。

**[中文官网](https://yxl-lab.github.io/groklocal/)** · [English website](https://yxl-lab.github.io/groklocal/en.html) · **[下载 Mac 版 · Apple 芯片](https://github.com/yxl-lab/groklocal/releases/download/v0.3.0/groklocal-mac-arm64.zip)** · [v0.3.0 预发布说明](https://github.com/yxl-lab/groklocal/releases/tag/v0.3.0) · [SHA-256 校验值](https://github.com/yxl-lab/groklocal/releases/download/v0.3.0/SHA256SUMS)

![群聊示例。Pixel 根据会议纪要起草周报，审稿助手提醒还有一项安装测试无人认领。](website/assets/group-zh.png)

*群聊示例　Pixel 将会议记录整理成周报，审稿助手发现一项缺少负责人的测试。*

## 开始使用

1. **安装并选择助手**　解压 `groklocal-mac-arm64.zip`，将 groklocal 拖到「应用程序」并打开。先试试 Nova，或点「我的助手」旁的 **＋** 创建助手。左下角的 **EN** 和 **中文** 可切换界面语言。
2. **选择模型**　想离线使用，请在「设置模型」中[安装本地模型](#本地模型)。已有服务商密钥，可以直接[配置云端模型](#使用自己的-api-密钥)，跳过本地下载。
3. **发出第一条消息**　在当前对话输入“小林周四交初稿，小夏周五审稿。请整理成待办清单。”按 Enter 发送。云端请求需要先确认。

此版采用本机临时签名，尚未通过 Apple 公证。若 macOS 阻止打开，可[从源码运行](#从源码运行)。升级前请完全退出旧客户端和命令行服务，备份应用数据目录后再替换。原有工作区、文件和本地模型可以继续用。

也可以[下载双语离线官网](https://github.com/yxl-lab/groklocal/releases/download/v0.3.0/groklocal-website.zip)，完整解压后双击 `index.html`（中文）或 `en.html`（英文）。[官网源码](website/)包含全部图片和脚本。

## 功能图解

### 创建助手和设置记忆

点「我的助手」旁的 **＋**，给新助手取一个不重复的名字。以审稿助手为例，在「角色和指令」中写“先给出修改稿，再解释关键改动”，把“读者是新用户，尽量用短句”写进「长期记忆」。保存后就能单独对话。记忆可以自己编辑，也可以从回复中确认添加。

<p align="center"><a href="website/assets/create-zh.png"><img src="website/assets/create-zh.png" width="480" alt="创建审稿助手，分别填写角色和指令、长期记忆。"></a></p>

### 让多位助手在群聊中协作

在侧栏先选 Pixel，再点「我的助手」旁的双人图标。保留已选的 Pixel，勾选审稿助手，点「创建群聊」。点输入框旁的 **＋** 添加会议纪要，让 Pixel 起草周报，审稿助手负责检查遗漏。

每个群聊可选 **2–8 位助手**，按选择顺序回复。输入 `@审稿助手` 可指定回复者。没有匹配到成员时，全员依次回答。后面的成员能参考前面的回答，其中可能包含其他助手的记忆或资料。当前版本没有给助手总数设置固定上限。

![在项目周报群聊里添加会议纪要，让 Pixel 和审稿助手一起处理。](website/assets/desktop-zh.png)

### 文件审批

点回复下的「保存为文件」，核对内容后选「批准保存」或「拒绝」。批准后可在右上角的「本机文件」中查看 Markdown 文件。有内容待审批时，文件夹图标会出现蓝点。拒绝后不会写入文件，对话仍然保留。

<p align="center"><a href="website/assets/approval-zh.png"><img src="website/assets/approval-zh.png" width="605" alt="Nova 列出上线前的待办事项，等待你批准保存或拒绝写入 Markdown 文件。"></a></p>

### 技能和定时任务

点 Sage 旁的「…」，选择存放会议记录的专用只读文件夹。在「定时任务」里新建任务，选 Sage，设为每周五下午四点汇总进展。结果会出现在对话中，可展开来源文件名并自行核对原文。

在已发消息下点「另存为技能」，或点「设为定时任务」。任务只复制当时的指令，原消息附件和之后修改的技能不会自动带入。任务可运行一次、每天、每个工作日或每周，也可以立即执行、暂停或恢复。

<p align="center"><a href="website/assets/routine-zh.png"><img src="website/assets/routine-zh.png" width="480" alt="指定 Sage 每周五下午四点根据会议纪要整理项目周报。"></a></p>

任务只用本地模型，按电脑本地时间执行。关闭 Mac 窗口后服务继续运行。完全退出或电脑休眠期间无法执行，恢复时每个错过的任务补跑一次。模型不可用时会在对话中显示错误。

## 本地模型

在「设置模型」→「本地模型」点「下载并安装」，首次联网下载 [llama.cpp](https://github.com/ggml-org/llama.cpp/releases/tag/b13171) 和 [Qwen3-0.6B Q8](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF)，合计约 660 MB。安装前会核对大小和 SHA-256。可以取消，或关闭设置窗口让应用继续下载。完成后点「开始对话」，首次加载可能需要数十秒。装好后无需联网、注册或填写密钥。

也可在本机启动 Ollama 或 LM Studio，加载模型后回到设置里刷新并选择。自动选择优先使用已安装的内置模型。长文和复杂代码可选用适合本机内存的更大模型。

<p align="center"><a href="website/assets/local-zh.png"><img src="website/assets/local-zh.png" width="480" alt="本地模型设置。Qwen3-0.6B 已在本机可用，也可连接 Ollama 和 LM Studio。"></a></p>

## 使用自己的 API 密钥

有 API 密钥时，可以直接对话，无需下载本地模型。定时任务仍需要本地模型。

1. 先选好助手或群聊，再打开「设置模型」或左下角「设置」→「API 密钥 (BYOK)」。选择提供商，核对接收请求的主机名和账号区域。
2. 选择推荐型号或填写账号可用的模型 ID，粘贴密钥。每个服务入口可配置一组密钥和模型。可选的「测试连接」只发固定短消息，不带聊天资料，服务商可能计费。
3. 点「保存」，再点「在此对话使用」，也可以从输入框右下角选择已配置的模型。保存本身不会切换模型。切换或新建对话、重启应用都会回到本地模式。若要立即退出，打开输入框的模型菜单，选择「退出外部模式」。
4. 每次发送或重新发送前，核对接收方、使用的模型和资料范围。群聊会显示本轮回复者和最多调用次数。取消后草稿仍在。服务商可能按请求或用量计费。
5. 在同一设置页更新或删除密钥。修改模型 ID 时可将密钥栏留空，继续使用该入口的现有密钥。从 groklocal 删除不会撤销厂商后台的密钥。

<p align="center"><a href="website/assets/byok-zh.png"><img src="website/assets/byok-zh.png" width="480" alt="API 密钥设置。选择服务商、填写模型 ID 和密钥，按需启用系统加密保存。"></a></p>

**支持 11 家服务、12 个入口**　OpenAI、Anthropic Claude、Google Gemini、xAI Grok、DeepSeek、通义千问（中国大陆 / 新加坡）、月之暗面 Kimi、智谱 GLM、Mistral、OpenRouter 和 Groq。只向预设 HTTPS 接口发送请求。自定义模型 ID 不会改变服务地址。OpenRouter 会转交给推理服务商。可用型号和区域受账号权限影响，详见[接口表及官方文档](docs/provider-apis.md)。

### 外部请求会发送什么

| 内容 | 发送规则 |
| --- | --- |
| 本次消息、当前附件、角色指令、选用的技能和群聊本轮前序回复 | 每次确认后发送，长内容可能截取 |
| 近期对话与历史附件、助手记忆、已授权目录的文件名与摘录 | 默认关闭，三项可以分别为本次请求勾选 |
| 自动选模和定时任务 | 只用本地模型，不会自动调用付费接口 |

服务商对已发送内容的保留和处理适用其数据政策。停止生成无法撤回已发出的请求或费用。外部模型失败时不会把内容自动交给其他服务商。

<p align="center"><a href="website/assets/consent-zh.png"><img src="website/assets/consent-zh.png" width="480" alt="发送前核对服务商、两位回复者和本轮附件，助手记忆默认未勾选。"></a></p>

**密钥存储**　默认仅在本机服务运行期间保留。支持系统加密的 macOS 和 Windows 桌面版可勾选「在此电脑上加密记住密钥」。模型 ID 和加密后的密钥保存在应用数据目录的 `api-key-<provider>.json`，密钥不会写入工作区或返回已保存的值给界面。浏览器版没有永久保存选项，关闭网页不会终止服务，在终端按 Ctrl+C 才会停止。请勿在聊天框中粘贴密钥，也不要共享终端打印的私密链接。

## 用法示例

这四位是预置助手，你可以按需继续添加。选一条指令，和自己的资料一起发给对应的助手。

| 助手 | 用途 | 试试这条指令 |
| --- | --- | --- |
| Nova | 把待办排进一周 | 把这份清单排进下周的五个工作日。每天最多安排两项重点任务，周五下午留给回顾。排不下的单独列出来。 |
| Sage | 把会议记录变成周报 | 按项目整理本周进展、下一步、负责人和截止日期。每一条都标注来源文件。没有明确提及的信息，请写“待确认”。 |
| Pixel | 把更新日志写给用户看 | 把更新记录改成三条简短的发布说明。先写用户能做什么，再说在哪里找到入口。保留界面上的原始按钮名称。 |
| Atlas | 找到还没测过的情况 | 阅读这段代码和现有测试，找出三个尚未覆盖的边界情况。每个情况都给出最小输入、预期结果和判断依据。 |

### 资料和快捷键

- **资料**　单轮最多 5 个 UTF-8 文本附件，每份最多 64,000 个字符，合计 128,000 个字符。只读目录仅检查顶层的 TXT、MD、CSV、JSON，每份最多 64 KiB。最多提供 60 个候选文件名和最近 5 份文件的节选。跳过隐藏文件、符号链接和部分敏感文件名。请只选择专用目录，名称过滤无法识别所有敏感内容。长文本和历史会按上下文预算截取。
- **快捷键**　按 Enter 发送，Shift + Enter 换行，⌘/Ctrl + K 搜索，⌘/Ctrl + N 新建对话，⌘/Ctrl + B 收起侧栏，⌘/Ctrl + , 打开设置。未发送的草稿只保留在本次会话中。

## 数据和边界

应用仅监听 `127.0.0.1` 的随机端口。每次启动生成新的访问令牌。内置模型通过本机 Unix 套接字通信。可选的本机服务为 Ollama 11434 和 LM Studio 1234。请仅运行可信服务并关闭云端转发和 LM Link，程序无法核实第三方服务如何处理请求。

macOS 数据位于 `~/Library/Application Support/groklocal/`。对话、附件文本、设置、文件夹路径、记忆和任务以明文存于 `workspace.json`。备份前请退出。已批准的文件在 `outputs/` 中，删除对话不会删除它们。模型和运行时位于 `runtime/`。应用不会自动执行生成的代码，不会接管电脑或登录第三方账号。

这是受 Grok Bot 工作方式启发的独立实现，使用自有界面，支持本地模型和可选的外部 API。与官方产品没有隶属关系。语音会议、跨设备同步、云电脑、应用连接器和通用桌面自动操作未包含在本版。请核实模型生成的内容。

## 从源码运行

需要 Node.js 22.12+ 和 npm。已在 Apple Silicon macOS 上验证。Intel Mac 的内置引擎安装包已核对，未做实机测试。Windows 和 Linux 可从源码尝试，未做实机验收。可使用 Ollama、LM Studio 或 BYOK。

```sh
git clone https://github.com/yxl-lab/groklocal.git
cd groklocal
npm ci
npm start
```

| 命令 | 用途 |
| --- | --- |
| `npm test` | 测试推理适配、任务、权限、读写和流式通信 |
| `npm run smoke` | 在临时目录运行 Electron 桌面流程测试 |
| `npm run test:byok` | 使用临时密钥验证桌面保存和恢复，使用本地模拟响应验证浏览器外发确认，不调用付费服务 |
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

[上一版安装与体验报告](docs/ux-report-v0.2.0.md)

[产品调研与功能对照](docs/research.md) · [模型与接口](docs/provider-apis.md) · [本版验证报告](docs/ux-report-v0.3.0.md)

## 许可证

groklocal 的原创代码和文档采用 [MIT 许可证](LICENSE)，允许商用、修改和再分发。分发副本或软件的实质性部分时，请保留版权和许可声明。第三方依赖、[Lucide 图标](website/assets/LICENSE-lucide.txt)、单独下载的推理引擎和模型各自遵循原有许可证。
