# groklocal

[简体中文](README.md) · [MIT license](LICENSE) · [Research notes](docs/research.md) · [Provider guide](docs/provider-apis.md) · [Release checks](docs/ux-report-v0.3.0.md) · [Get v0.3.0](https://github.com/yxl-lab/groklocal/releases/tag/v0.3.0)

Create AI assistants on your Mac and chat one-on-one or in groups. Start with the built-in assistants or click **+** next to **My bots** to create your own. Each assistant has its own instructions and editable memory. groklocal runs the local service and schedules routines on your computer. After the initial model download, you can work offline without an account. You can also bring your own API key (BYOK) for a cloud model in the desktop app or localhost browser version.

![A weekly update with Pixel and a custom editor](website/assets/desktop-en.png)

## Mist desktop

Mist uses a monochrome G, geometric bot icons and a collapsible sidebar. Start typing in the center of a new chat. Use **+** to attach text, apply a skill or request Markdown output. The top right shows model status and local files. A blue dot on the folder means a file is waiting for review.

**[Download the bilingual website](https://github.com/yxl-lab/groklocal/releases/download/v0.3.0/groklocal-website.zip)** — Extract the ZIP and open `en.html` for English or `index.html` for Chinese. All assets are local. [Website source](website/).

## Quick start

1. On Apple silicon, [download the Mac app](https://github.com/yxl-lab/groklocal/releases/download/v0.3.0/groklocal-mac-arm64.zip) and unzip `groklocal-mac-arm64.zip`. Move groklocal to Applications and open it. The Mac app is ad hoc signed and has no Apple notarization. If macOS blocks the download, build from source below.
2. Click **EN** in the bottom left. Choose **Set up model → Local models → Download and install**. This fetches [llama.cpp](https://github.com/ggml-org/llama.cpp/releases/tag/b13171) and [Qwen3-0.6B Q8](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF), about 660 MB combined. The installer verifies size and SHA-256. You can cancel or close the dialog while the app keeps running. Click **Start chatting** after installation. The first reply can take tens of seconds.
3. Alternatively, run Ollama or LM Studio locally. Refresh the model list in Settings and select a model. Automatic selection prefers the managed model when available. Consider a larger local model for demanding coding or writing.
4. Press Enter to send, Shift + Enter for a line break, Cmd/Ctrl + K to search, Cmd/Ctrl + N for a new chat, Cmd/Ctrl + B to toggle the sidebar and Cmd/Ctrl + comma for settings. Unsent drafts last until you quit.

**Upgrading from earlier releases** — Quit the old app and CLI, back up your app data and replace the application. You can reuse your workspace, saved files and installed model.

## Bring your own API key

You can chat without downloading a local model. Routines still require a local model.

1. Pick an assistant or group first. Open **Set up model** or **Settings → API keys (BYOK)**. Choose a provider and verify the destination and account region.
2. Pick a suggestion or enter a model ID available to your account. Paste your key. Each endpoint has one key and model. The optional **Test connection** sends a short fixed message without any chat data. It may incur a charge.
3. Click **Save**, then **Use in this chat**, or choose a saved model in the composer. Saving alone leaves the chat in its current mode. Switching chats, starting a chat or restarting the app restores local mode. To switch back immediately, choose **Exit external mode** from the model menu.
4. Review the provider, model and context each time you send or resend. For a group, check the responding bots and maximum number of calls. Canceling keeps the draft. The provider may charge per request or for usage.
5. To update the model ID without changing your key, leave the key field empty. Deleting a key here does not revoke it at the provider.

![BYOK setup in English](website/assets/byok-en.png)

**11 services, 12 endpoints** — OpenAI, Anthropic Claude, Google Gemini, xAI Grok, DeepSeek, Qwen (China or Singapore), Moonshot Kimi, Zhipu GLM, Mistral, OpenRouter and Groq. Custom model IDs use fixed HTTPS endpoints. OpenRouter forwards requests to an inference provider. Availability depends on your account and region. See the [endpoint table and official references](docs/provider-apis.md).

### What leaves the device

| Content | When it is shared |
| --- | --- |
| Your message, current attachments, bot instructions, selected skill and earlier bot replies in this round | After confirmation. Long inputs may be clipped |
| Recent history including earlier attachments, bot memory, connected folder names and excerpts | Three independent opt-ins, off by default for every request |
| Automatic selection and routines | Always local. No automatic paid calls |

The provider’s data policies apply to shared content. Stopping generation cannot undo a request or its costs. Failed requests are never automatically forwarded to another provider.

**Key storage** — By default, keys last until the local server stops. When system encryption is available, the macOS and Windows desktop apps offer **Remember encrypted key on this computer**. A separate `api-key-<provider>.json` contains the model ID and encrypted credential. Saved keys stay out of the workspace and are never returned to the UI. Browser mode offers session-only storage. Closing a tab leaves the local service running. Press Ctrl+C in its terminal to end it. Keep the private URL confidential and never paste keys into a chat.

## Turn notes into a weekly report

Create a folder containing only the UTF-8 Markdown notes you want Sage to read. Choose **Edit Sage → Read-only source folder**. Ask Sage to list progress, owners, deadlines, and missing details by filename. Expand the source list and check the notes against the answer.

Hover over your prompt to save it as a skill or schedule it every Friday. You can also schedule a skill from the library. Routines copy instructions at creation time. Edits to the original skill and one-off chat attachments do not carry over. The routine reads the current folder each time.

Choose **Save as file** under a reply. Review and approve the Markdown to save it in **Local files** at the top right. Declining leaves the output directory unchanged.

## Features and limits

- **Bots**. Plan with Nova, analyze sources with Sage, write with Pixel and code with Atlas. Create, edit or hide bots. Each bot has instructions and persistent memory you can edit or add to from a response.
- **Groups**. Select 2–8 assistants per group. This limit applies only to the group. They reply in order and can build on earlier answers. Mention `@Sage` to address one. Group messages are shared, so bots can reveal information from their memory or sources in their replies.
- **Sources**. Attach up to five UTF-8 text files per turn, up to 64,000 characters each and 128,000 combined. The desktop folder picker grants ongoing read access to top-level TXT, MD, CSV and JSON files up to 64 KiB each. A turn can use up to 60 filenames and excerpts from the five newest qualifying files. Hidden files, symlinks and some sensitive names are skipped. Choose a dedicated folder because name filters cannot detect every secret. Long inputs and history are clipped to fit model context.
- **Routines**. Schedule once, daily, on weekdays or weekly in local time. Run immediately, pause or resume. Closing the window on Mac keeps the service running. A sleeping computer or closed app catches up once on return. Model failures appear in chat.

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

## License

The original groklocal code and documentation are available under the [MIT license](LICENSE). You may use them commercially, modify them and redistribute them. Keep the copyright and permission notices in copies or substantial portions of the software. Third-party dependencies, [Lucide icons](website/assets/LICENSE-lucide.txt), separately downloaded inference engines and models retain their own licenses.
