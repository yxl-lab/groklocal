# groklocal

[简体中文](README.md) · [Research notes](docs/research.md) · [Prereleases](https://github.com/yxl-lab/groklocal/releases)

A bilingual desktop workspace for AI teammates. Your computer hosts the server, runs inference, and schedules tasks. No account or API key is required. After the first download, the managed model works offline.

![groklocal desktop in English](docs/desktop-en.png)

## Quick start

1. On Apple silicon, download and unzip `groklocal-mac-arm64.zip` from Releases. The Mac app is ad hoc signed and has no Apple notarization. If macOS blocks the download, build from source below.
2. Click **EN** in the bottom left. In **Settings → Local inference**, use **Download and install** on macOS. This fetches [llama.cpp](https://github.com/ggml-org/llama.cpp/releases/tag/b13171) and [Qwen3-0.6B Q8](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF), about 660 MB combined. The installer verifies size and SHA-256. The first response can take several seconds.
3. Alternatively, run Ollama or LM Studio locally. Refresh the model list in Settings and select a model. Automatic selection prefers the managed model when available. Consider a larger local model for demanding coding or writing.
4. Press Enter to send, Shift + Enter for a line break, Cmd/Ctrl + K to search, or Cmd/Ctrl + N for a new chat.

## Turn notes into a weekly report

Create a folder containing only the UTF-8 Markdown notes you want Sage to read. Choose **Edit Sage → Read-only source folder**. Ask Sage to list progress, owners, deadlines, and missing details by filename. Expand the source list and check the notes against the answer.

Hover over your prompt to save it as a skill or schedule it every Friday. You can also schedule a skill from the library. Routines copy instructions at creation time. Edits to the original skill and one-off chat attachments do not carry over. The routine reads the current folder each time.

Choose **Save as file** under a reply. Review and approve the Markdown to save it in **Local files**. Declining leaves the output directory unchanged.

## Features and limits

- **Bots**. Plan with Nova, analyze sources with Sage, write with Pixel and code with Atlas. Create, edit or hide bots. Each bot has instructions and persistent memory you can edit or add to from a response.
- **Groups**. Up to eight bots respond in sequence, building on earlier answers. Mention `@Sage` to address one. Group messages are shared, so bots can reveal information from their memory or sources in their replies.
- **Sources**. Attach up to five UTF-8 text files per turn, up to 64,000 characters each and 128,000 combined. The desktop folder picker grants ongoing read access to top-level TXT, MD, CSV and JSON files up to 64 KiB each. A turn can use up to 60 filenames and excerpts from the five newest qualifying files. Hidden files, symlinks and some sensitive names are skipped. Choose a dedicated folder because name filters cannot detect every secret. Long inputs and history are clipped to fit model context.
- **Routines**. Schedule once, daily, on weekdays or weekly in local time. Run immediately, pause or resume. Closing the window on Mac keeps the service running. A sleeping computer or closed app catches up once on return. Model failures appear in chat.

## Local data

The app binds a random port on `127.0.0.1` and generates a fresh access token per launch. The managed engine uses a private Unix socket. External inference targets local Ollama on port 11434 or LM Studio on port 1234. Only use trusted services and disable cloud forwarding and LM Link. The app cannot verify the behavior of another local service.

On macOS, quit before backing up `~/Library/Application Support/groklocal/`. The unencrypted `workspace.json` stores chats, attachment text, folder paths, settings, memory, skills and routines. Approved files in `outputs/` survive chat deletion. Downloaded components are in `runtime/`. The app never runs generated code or signs in to other services for you.

groklocal is an independent implementation inspired by Grok Bot workflows. It uses its own interface and local models, with no official affiliation. Cloud computers, general desktop control, voice meetings, hosted connectors and cross-device sync are outside this release. Verify model output before relying on it.

## From source

Use Node.js 22.12+ and npm. Tested on Apple silicon macOS. The Intel Mac archive was checked without a hardware test. Windows and Linux builds are unverified and require an external local model.

```sh
npm ci
npm start
```

| Command | Purpose |
| --- | --- |
| `npm test` | Inference adapters, schedules, permissions, storage and streaming |
| `npm run smoke` | Electron integration test in a temporary workspace |
| `npm run pack` | Build for the host platform in release, including a ZIP on macOS |
| `npm run serve` | Start a browser-only local server using the private URL printed to the terminal and ~/.groklocal for data. Native folder selection is unavailable. |

To exercise real inference on macOS with an existing managed installation, set the model path before testing.

```sh
export GROKLOCAL_TEST_DIR="$HOME/Library/Application Support/groklocal"
npm test
npm run smoke
```

Development builds accept a separate `GROKLOCAL_DATA` path. Never point two running servers at the same data directory.
