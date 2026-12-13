# groklocal

[中文 README](README.md) · [Quick start](#quick-start) · [Product tour](#product-tour) · [Examples](#examples) · [From source](#from-source) · [MIT license](LICENSE)

**Local AI for Mac in English and Chinese.** Create your own assistants with individual memories. Chat one-on-one or bring them together in a group chat. Schedule routines on your computer and approve Markdown files before saving them.

**Work offline with a local model** or **use your own API key for cloud models**. Both the desktop app and the localhost browser version support bring your own key (BYOK).

**[English website](https://yxl-lab.github.io/groklocal/en.html)** · [中文官网](https://yxl-lab.github.io/groklocal/) · **[Download for Mac · Apple silicon](https://github.com/yxl-lab/groklocal/releases/download/v0.3.0/groklocal-mac-arm64.zip)** · [v0.3.0 prerelease](https://github.com/yxl-lab/groklocal/releases/tag/v0.3.0) · [SHA-256 checksums](https://github.com/yxl-lab/groklocal/releases/download/v0.3.0/SHA256SUMS)

![Example group chat. Pixel drafts a weekly update and Editor flags an installation test that still needs an owner.](website/assets/group-en.png)

*Example group chat · Pixel turns meeting notes into a weekly update. Editor spots an installation test that still needs an owner.*

## Quick start

1. **Install and choose an assistant.** Unzip `groklocal-mac-arm64.zip`, drag groklocal to Applications and open it. Click **EN** at the bottom left for English or **中文** for Chinese. Start with Nova or click **+** next to **My bots** to create your own assistant.
2. **Choose a model.** [Install a local model](#local-models) for offline use or [add your API key](#bring-your-own-api-key) to use a cloud provider without the local download.
3. **Send a message.** In the same chat, try “Sam will send the draft on Thursday and Jo will review it on Friday. Make a checklist.” Press Enter. Cloud requests need your confirmation.

This prerelease is ad hoc signed and has not been notarized by Apple. If macOS blocks it, [build from source](#from-source). When upgrading, quit the old app and CLI, back up your app data and replace the app. Your workspace, files and installed model can be reused.

You can also [download the bilingual offline website](https://github.com/yxl-lab/groklocal/releases/download/v0.3.0/groklocal-website.zip). Extract the ZIP and open `en.html` for English or `index.html` for Chinese. The [website source](website/) includes every image and script.

## Product tour

### Create an assistant with its own memory

Click **+** next to **My bots** and give the assistant a unique name. For an editor, try “Show the revised text first, then explain the changes” under **Role and instructions**. In **Memory**, add “My readers are new to the product. Keep sentences short.” Click **Save** to start chatting. You can edit memory directly or add a response to it after review.

<p align="center"><a href="website/assets/create-en.png"><img src="website/assets/create-en.png" width="480" alt="Creating an editor with instructions and a memory of the intended audience."></a></p>

### Bring assistants together in a group chat

Select Pixel in the sidebar. Click the group icon next to **My bots**, keep Pixel selected, add Editor and click **Start chat**. Click **+** by the message box to attach meeting notes. Ask Pixel to draft an update and Editor to check for omissions.

Select **2–8 assistants per group**. They reply in order. Type `@Editor` to address just your editor. If no name matches, everyone replies. Later assistants can refer to earlier replies, which may reveal information from another assistant’s memory or sources. This version has no fixed cap on your total number of assistants.

![Attaching meeting notes in a group chat with Pixel and a custom editor.](website/assets/desktop-en.png)

### Review and approve files

Click **Save as file** under a reply. Check the contents before choosing **Approve save** or **Decline**. Find approved Markdown files under **Local files** at the top right. A blue dot on the folder indicates a pending review. Declining keeps your chat intact without writing the file.

<p align="center"><a href="website/assets/approval-en.png"><img src="website/assets/approval-en.png" width="605" alt="Nova’s launch checklist with options to approve or decline saving a Markdown file."></a></p>

### Reuse prompts and schedule routines

Click **…** beside Sage and connect a dedicated read-only folder of meeting notes. In **Routines**, create a weekly task for Sage to summarize progress every Friday at 4 PM. The update appears in your chats. Expand the source list to check the original notes by filename.

Choose **Save as skill** or **Schedule prompt** under a message you sent. Routines copy the instructions at the time you schedule them. Attachments and later changes to the skill do not carry over. Run a task once, daily, on weekdays or weekly. You can also run it immediately, pause it or resume it.

<p align="center"><a href="website/assets/routine-en.png"><img src="website/assets/routine-en.png" width="480" alt="A weekly routine for Sage to summarize meeting notes every Friday at 4 PM."></a></p>

Routines use local models and local time. Closing the window keeps the service running on Mac. Routines pause while the computer sleeps or the app is closed. Each missed routine runs once when you return. Model errors appear in chat.

## Local models

Choose **Set up model → Local models → Download and install** to get [llama.cpp](https://github.com/ggml-org/llama.cpp/releases/tag/b13171) and [Qwen3-0.6B Q8](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF), about 660 MB combined. The installer verifies the size and SHA-256. You can cancel or close the dialog while the app continues downloading. Click **Start chatting** when ready. The first load can take tens of seconds. After installation you can work offline without an account or API key.

You can also load a model in Ollama or LM Studio and refresh the model list in groklocal Settings. Automatic selection prefers the built-in model when installed. For longer documents or complex code, consider a larger model that fits your Mac’s memory.

<p align="center"><a href="website/assets/local-en.png"><img src="website/assets/local-en.png" width="480" alt="Local model settings with Qwen3-0.6B ready and instructions for Ollama and LM Studio."></a></p>

## Bring your own API key

You can chat without downloading a local model. Routines still require a local model.

1. Pick an assistant or group first. Open **Set up model** or **Settings → API keys (BYOK)**. Choose a provider and verify the destination and account region.
2. Pick a suggestion or enter a model ID available to your account. Paste your key. Each endpoint has one key and model. The optional **Test connection** sends a short fixed message without any chat data. It may incur a charge.
3. Click **Save**, then **Use in this chat**, or choose a saved model in the composer. Saving alone leaves the chat in its current mode. Switching chats, starting a chat or restarting the app restores local mode. To switch back immediately, choose **Exit external mode** from the model menu.
4. Review the provider, model and context each time you send or resend. For a group, check the responding bots and maximum number of calls. Canceling keeps the draft. The provider may charge per request or for usage.
5. To update the model ID without changing your key, leave the key field empty. Deleting a key here does not revoke it at the provider.

<p align="center"><a href="website/assets/byok-en.png"><img src="website/assets/byok-en.png" width="480" alt="API key settings with the provider, model ID and optional encrypted key storage."></a></p>

**11 services, 12 endpoints** — OpenAI, Anthropic Claude, Google Gemini, xAI Grok, DeepSeek, Qwen (China or Singapore), Moonshot Kimi, Zhipu GLM, Mistral, OpenRouter and Groq. Custom model IDs use fixed HTTPS endpoints. OpenRouter forwards requests to an inference provider. Availability depends on your account and region. See the [endpoint table and official references](docs/provider-apis.md).

### What leaves the device

| Content | When it is shared |
| --- | --- |
| Your message, current attachments, bot instructions, selected skill and earlier bot replies in this round | After confirmation. Long inputs may be clipped |
| Recent history including earlier attachments, bot memory, connected folder names and excerpts | Three independent opt-ins, off by default for every request |
| Automatic selection and routines | Always local. No automatic paid calls |

The provider’s data policies apply to shared content. Stopping generation cannot undo a request or its costs. Failed requests are never automatically forwarded to another provider.

<p align="center"><a href="website/assets/consent-en.png"><img src="website/assets/consent-en.png" width="480" alt="Reviewing the provider, two responding assistants and the attachment before sending. Memory is unchecked."></a></p>

**Key storage** — By default, keys last until the local server stops. When system encryption is available, the macOS and Windows desktop apps offer **Remember encrypted key on this computer**. A separate `api-key-<provider>.json` contains the model ID and encrypted credential. Saved keys stay out of the workspace and are never returned to the UI. Browser mode offers session-only storage. Closing a tab leaves the local service running. Press Ctrl+C in its terminal to end it. Keep the private URL confidential and never paste keys into a chat.

## Examples

These four assistants are included to get you started. You can add more at any time. Send a prompt with your own material.

| Assistant | Task | Sample prompt |
| --- | --- | --- |
| Nova | Plan the week ahead | Fit my list into five workdays next week. Give me up to two priorities per day, leave Friday afternoon for a review, and flag anything that won’t fit. |
| Sage | Turn notes into a weekly report | For each project, summarize progress, next steps, owners and deadlines. Cite a filename for every item and mark any missing details as “to confirm.” |
| Pixel | Write release notes for your users | Turn this changelog into three short release notes. Start with what people can do, then explain where to find the feature. Keep the original button labels. |
| Atlas | Spot gaps in your tests | Read this code and its tests. Identify three edge cases the tests miss. For each one, give a minimal input, the expected result and your reasoning. |

### Files and shortcuts

- **Sources** — Attach up to five UTF-8 text files per turn, up to 64,000 characters each and 128,000 combined. The desktop folder picker grants ongoing read access to top-level TXT, MD, CSV and JSON files up to 64 KiB each. A turn can use up to 60 filenames and excerpts from the five newest qualifying files. Hidden files, symlinks and some sensitive names are skipped. Choose a dedicated folder because name filters cannot detect every secret. Long inputs and history are clipped to fit model context.
- **Shortcuts** — Press Enter to send, Shift + Enter for a line break, Cmd/Ctrl + K to search, Cmd/Ctrl + N for a new chat, Cmd/Ctrl + B to toggle the sidebar and Cmd/Ctrl + comma for settings. Unsent drafts last until you quit.

## Local data

The app binds a random port on `127.0.0.1` and generates a fresh access token per launch. The managed engine uses a private Unix socket. Optional local inference targets Ollama on port 11434 or LM Studio on port 1234. Only use trusted services and disable cloud forwarding and LM Link. The app cannot verify the behavior of another local service.

On macOS, quit before backing up `~/Library/Application Support/groklocal/`. The unencrypted `workspace.json` stores chats, attachment text, folder paths, settings, memory, skills and routines. Approved files in `outputs/` survive chat deletion. Downloaded components are in `runtime/`. The app never runs generated code or signs in to other services for you.

groklocal is an independent implementation inspired by Grok Bot workflows. It has its own interface, supports local and optional external models, and has no official affiliation. Cloud computers, general desktop control, voice meetings, hosted connectors and cross-device sync are outside this release. Verify model output before relying on it.

## From source

Use Node.js 22.12+ and npm. Tested on Apple silicon macOS. The Intel Mac archive was checked without a hardware test. Windows and Linux builds are unverified. They can use Ollama, LM Studio or BYOK.

```sh
git clone https://github.com/yxl-lab/groklocal.git
cd groklocal
npm ci
npm start
```

| Command | Purpose |
| --- | --- |
| `npm test` | Inference adapters, schedules, permissions, storage and streaming |
| `npm run smoke` | Electron integration test in a temporary workspace |
| `npm run test:byok` | Test storage on desktop and confirmation in Chrome with a simulated provider and disposable keys |
| `npm run test:website` | Test both static pages with local Chrome |
| `npm run test:installed` | Test a packaged app in an isolated workspace using the options below |
| `npm run pack` | Build for the host platform in release, including a ZIP on macOS |
| `npm run serve` | Start a browser-only local server using the private URL printed to the terminal and ~/.groklocal for data. Native folder selection is unavailable. |

To exercise real inference on macOS with an existing managed installation, set the model path before testing.

```sh
export GROKLOCAL_TEST_DIR="$HOME/Library/Application Support/groklocal"
npm test
npm run smoke
```

To test an installed Mac app, keep the `GROKLOCAL_TEST_DIR` export above. Set `GROKLOCAL_INSTALL_TEST=1` to test a fresh download of about 660 MB instead. The test removes its temporary workspace when finished.

```sh
export GROKLOCAL_EXECUTABLE="$HOME/Applications/groklocal.app/Contents/MacOS/groklocal"
npm run test:installed
```

Both packaged and development builds accept an alternate `GROKLOCAL_DATA` path. Check this variable if your workspace looks empty after upgrading. Never point two running servers at the same data directory.

[Previous UX report (Chinese)](docs/ux-report-v0.2.0.md)

[Research notes](docs/research.md) · [Provider guide](docs/provider-apis.md) · [Release checks](docs/ux-report-v0.3.0.md)

## License

The original groklocal code and documentation are available under the [MIT license](LICENSE). You may use them commercially, modify them and redistribute them. Keep the copyright and permission notices in copies or substantial portions of the software. Third-party dependencies, [Lucide icons](website/assets/LICENSE-lucide.txt), separately downloaded inference engines and models retain their own licenses.
