import { isDeepStrictEqual } from 'node:util'
import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { promptFor, responders } from './work-prompt.mjs'
import { checkFolder, folderContext } from './work-folder.mjs'
import { nextOccurrence } from './work-schedule.mjs'

function check(ok, reason = 'INVALID') {
  if (!ok) throw new Error(reason)
}

function string(value, limit, optional = false) {
  check(typeof value === 'string')
  check(value.length <= limit, 'TOO_LARGE')
  check(optional || value.trim().length)
  return value.trim()
}

function bool(value) {
  check(typeof value === 'boolean')
  return value
}

function get(list, id) {
  const item = list.find((entry) => entry.id === id)
  check(item, 'NOT_FOUND')
  return item
}

function files(entries) {
  check(Array.isArray(entries))
  check(entries.length <= 5, 'TOO_LARGE')
  let total = 0
  return entries.map((entry) => {
    check(entry && typeof entry.text === 'string' && !entry.text.includes('\0'))
    total += entry.text.length
    check(entry.text.length <= 64000 && total <= 128000, 'TOO_LARGE')
    return { name: string(entry.name, 255), text: entry.text }
  })
}

function defaults() {
  return {
    settings: { language: 'zh', theme: 'system', model: '' },
    bots: ['Nova', 'Sage', 'Pixel', 'Atlas'].map((name, avatar) => ({
      id: name.toLowerCase(),
      name,
      avatar,
      instructions: '',
      memory: '',
      hidden: false
    })),
    chats: [],
    skills: [],
    routines: []
  }
}

function propose(chat, message) {
  check(message.role === 'assistant' && message.content.trim() && !message.error && !message.proposal)
  const title =
    Array.from(chat.title.replace(/[^\p{L}\p{N} -]/gu, '').trim())
      .slice(0, 32)
      .join('') || 'groklocal'
  message.proposal = {
    name: title + '-' + message.id.slice(0, 8) + '.md',
    content: message.content,
    status: 'pending'
  }
}

function approveFile(dir, { name, content }) {
  // The model supplies only the contents. The application picks the filename.
  check(name === basename(name) && /^[\p{L}\p{N} -]+-[a-f0-9]{8}\.md$/u.test(name))
  const folder = join(dir, 'outputs')
  try {
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    check(lstatSync(folder).isDirectory())
    writeFileSync(join(folder, name), content, { flag: 'wx', mode: 0o600, flush: true })
  } catch {
    throw new Error('IO_ERROR')
  }
}

export function createWorkspace(dataDir, engine) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 })
  const file = join(dataDir, 'workspace.json')
  const state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : defaults()
  const { settings, bots, chats, skills, routines } = state
  // Never adopt an external endpoint as the automatic or scheduled model.
  if (settings.model?.startsWith('byok/')) settings.model = ''
  const listeners = new Set()
  const jobs = new Map()
  let closed = false

  function notify(change) {
    for (const fn of listeners) fn(change)
  }

  function save() {
    const tmp = file + '.' + randomUUID() + '.tmp'
    try {
      writeFileSync(tmp, JSON.stringify(state), { mode: 0o600, flag: 'wx', flush: true })
      renameSync(tmp, file)
    } catch {
      rmSync(tmp, { force: true })
      throw new Error('IO_ERROR')
    }
    notify()
  }

  // A request active when the app crashed must not lock a chat on the next launch.
  for (const chat of chats) {
    if (!chat.busy) continue
    chat.busy = false
    const latest = chat.messages.at(-1)
    if (latest?.role === 'assistant') latest.error = 'INTERRUPTED'
  }

  function participants(ids) {
    check(Array.isArray(ids) && ids.length && ids.length <= 8 && new Set(ids).size === ids.length)
    return ids.map((id) => get(bots, id))
  }

  function newChat(botIds, title) {
    const group = participants(botIds)
    const chat = {
      id: randomUUID(),
      title:
        title ||
        group
          .map((bot) => bot.name)
          .join(', ')
          .slice(0, 120),
      botIds: [...botIds],
      updatedAt: Date.now(),
      pinned: false,
      messages: [],
      busy: false
    }
    chats.unshift(chat)
    return chat
  }

  function stop(chat, reason = 'INTERRUPTED') {
    const controller = jobs.get(chat.id)
    if (!controller) return
    controller.abort()
    chat.messages.at(-1).error = reason
    jobs.delete(chat.id)
    chat.busy = false
  }

  async function generate(chat, question, group, skill, requested, createFile, controller, consent) {
    const { signal } = controller
    const language = settings.language
    let model = requested
    let answer
    try {
      for (const bot of responders(group, question.content)) {
        if (signal.aborted) return
        answer = { id: randomUUID(), role: 'assistant', botId: bot.id, content: '', createdAt: Date.now() }
        if (consent) answer.externalModel = requested
        chat.messages.push(answer)
        save()
        let folder
        consent?.verify()
        if (bot.folder && (!consent || consent.folder)) {
          try {
            folder = await folderContext(bot.folder, signal)
            if (signal.aborted) return
          } catch {
            if (signal.aborted) return
            answer.error = 'FOLDER_UNAVAILABLE'
            continue
          }
        }
        const messages = promptFor({
          bot,
          bots: group,
          chat,
          question,
          skill,
          consent,
          language,
          createFile,
          folder
        })
        if (!model) model = (await engine.status()).models[0]
        if (signal.aborted) return
        check(model, 'NO_MODEL')
        if (folder) answer.sources = folder.files.map((file) => file.name)
        let last = 0
        for await (const text of engine.chat({ model, messages, signal, consent })) {
          if (signal.aborted) return
          answer.content += text
          if (Date.now() - last >= 40) {
            last = Date.now()
            notify({ id: chat.id, message: { ...answer } })
          }
        }
        if (signal.aborted) return
        check(answer.content.trim(), 'GENERATION_FAILED')
        if (createFile) propose(chat, answer)
      }
    } catch (error) {
      if (signal.aborted) return
      const unavailable = ['NO_MODEL', 'model_unavailable', 'invalid_model'].includes(error.message)
      if (answer) {
        if (unavailable) answer.error = 'NO_MODEL'
        else if (['context_too_long', 'IO_ERROR', 'GENERATION_LIMIT'].includes(error.message))
          answer.error = error.message
        else if (consent)
          answer.error = /^BYOK_[A-Z_]{1,20}$/.test(error.message) ? error.message : 'BYOK_FAILED'
        else answer.error = 'GENERATION_FAILED'
      }
    } finally {
      if (jobs.get(chat.id) === controller) {
        jobs.delete(chat.id)
        chat.busy = false
        chat.updatedAt = Date.now()
        try {
          save()
        } catch {
          if (answer) answer.error = 'IO_ERROR'
          notify()
        }
      }
    }
  }

  function send(body, routine) {
    const attachments = files(body.attachments ?? [])
    const content = string(body.content ?? '', 16000, !!attachments.length)
    const skill = body.skillId ? get(skills, body.skillId) : undefined
    const model = string(body.model || settings.model, 512, true)
    let consent
    if (model.startsWith('byok/')) {
      check(!routine && body.model === model && body.consent?.model === model, 'BYOK_CONSENT')
      check(engine.byok, 'BYOK_MISSING')
      consent = {
        verify: engine.byok.assertConfigured(model),
        model,
        history: body.consent.history === true,
        memory: body.consent.memory === true,
        folder: body.consent.folder === true
      }
    } else check(body.consent === undefined, 'BYOK_CONSENT')
    const createFile = bool(body.createFile ?? false)
    const title = routine?.name || (content || attachments[0].name).replace(/\s+/g, ' ').slice(0, 48)
    const chat = body.id ? get(chats, body.id) : newChat(body.botIds, title)
    check(!chat.busy, 'BUSY')
    const group = participants(chat.botIds)
    if (consent) {
      // A later group reply must not inherit edits or a newly connected folder
      // from another window while an earlier reply is still streaming.
      const approvedGroup = structuredClone(group)
      const approvedSkill = structuredClone(skill)
      const verifyProfile = consent.verify
      consent.verify = () => {
        verifyProfile()
        check(isDeepStrictEqual(group, approvedGroup), 'BYOK_CHANGED')
        if (skill)
          check(
            isDeepStrictEqual(
              skills.find((s) => s.id === skill.id),
              approvedSkill
            ),
            'BYOK_CHANGED'
          )
      }
    }
    const now = Date.now()
    const question = { id: randomUUID(), role: 'user', content, createdAt: now }
    if (attachments.length) question.attachments = attachments
    question.createFile = createFile
    if (skill) question.skillId = skill.id
    if (routine) {
      routine.lastRun = now
      routine.chatId = chat.id
    }
    chat.messages.push(question)
    chat.updatedAt = now
    chat.busy = true
    const controller = new AbortController()
    jobs.set(chat.id, controller)
    // Commit the input and pending reply before returning, stream separately.
    generate(chat, question, group, skill, model, createFile, controller, consent).catch(() =>
      console.error('Failed to persist a Groklocal response')
    )
    return { id: chat.id }
  }

  function run(routine, model) {
    return send({ id: routine.chatId, botIds: [routine.botId], content: routine.prompt, model }, routine)
  }

  function editRoutine(body) {
    const old = body.id ? get(routines, body.id) : undefined
    const fields = { enabled: true, ...old, ...body }
    const next = nextOccurrence(fields)
    const enabled = bool(fields.enabled)
    check(next || !enabled, 'START_IN_PAST')
    const update = {
      id: old?.id ?? randomUUID(),
      botId: get(bots, fields.botId).id,
      name: string(fields.name, 80),
      prompt: string(fields.prompt, 16000),
      frequency: fields.frequency,
      start: fields.start,
      enabled,
      nextRun: enabled ? next : null
    }
    if (old) {
      if (old.botId !== update.botId) delete old.chatId
      Object.assign(old, update)
    } else {
      routines.push(update)
    }
    return { id: update.id }
  }

  function tick() {
    const now = Date.now()
    for (const routine of routines) {
      if (!routine.enabled || routine.nextRun == null || routine.nextRun > now) continue
      if (routine.chatId && jobs.has(routine.chatId)) continue
      // Resume with one run after sleep, never replay the entire missed backlog.
      routine.nextRun = nextOccurrence(routine, now)
      routine.enabled = routine.nextRun != null
      run(routine, settings.model)
    }
  }

  function editBot(body) {
    const old = body.id ? get(bots, body.id) : undefined
    const fields = { avatar: 0, instructions: '', memory: '', hidden: false, ...old, ...body }
    check(Number.isInteger(fields.avatar) && fields.avatar >= 0 && fields.avatar <= 7)
    const update = {
      id: old?.id ?? randomUUID(),
      name: string(fields.name, 40),
      avatar: fields.avatar,
      instructions: string(fields.instructions, 4000, true),
      memory: string(fields.memory, 4000, true),
      hidden: bool(fields.hidden)
    }
    check(!update.hidden || bots.some((bot) => bot.id !== update.id && !bot.hidden), 'LAST_BOT')
    check(!bots.some((bot) => bot.id !== update.id && bot.name.toLowerCase() === update.name.toLowerCase()))
    if (old) Object.assign(old, update)
    else bots.push(update)
    return { id: update.id }
  }

  async function action(op, body = {}) {
    check(!closed, 'CLOSED')
    check(body && typeof body === 'object' && !Array.isArray(body))
    const { id } = body
    let result = {}
    switch (op) {
      case 'settings': {
        const { language, theme, model } = { ...settings, ...body }
        check(['zh', 'en'].includes(language) && ['light', 'dark', 'system'].includes(theme))
        const localModel = string(model, 512, true)
        check(!localModel.startsWith('byok/'), 'BYOK_CONSENT')
        Object.assign(settings, { language, theme, model: localModel })
        break
      }
      case 'bot':
        result = editBot(body)
        break
      case 'connectFolder': {
        const bot = get(bots, id)
        checkFolder(body.path)
        bot.folder = body.path
        break
      }
      case 'routine':
        result = editRoutine(body)
        break
      case 'skill': {
        const old = id ? get(skills, id) : undefined
        const fields = { ...old, ...body }
        const update = {
          id: old?.id ?? randomUUID(),
          name: string(fields.name, 80),
          prompt: string(fields.prompt, 4000)
        }
        if (old) Object.assign(old, update)
        else skills.push(update)
        result = { id: update.id }
        break
      }
      case 'chat': {
        const title = body.title === undefined ? undefined : string(body.title, 120)
        const pinned = body.pinned === undefined ? undefined : bool(body.pinned)
        const chat = id ? get(chats, id) : newChat(body.botIds, title)
        if (id && body.botIds !== undefined) {
          participants(body.botIds)
          check(!chat.busy, 'BUSY')
          if (routines.some((item) => item.chatId === chat.id)) {
            check(body.botIds.length === 1 && body.botIds[0] === chat.botIds[0], 'IN_USE')
          }
          chat.botIds = [...body.botIds]
        }
        if (title !== undefined) chat.title = title
        if (pinned !== undefined) chat.pinned = pinned
        result = { id: chat.id }
        break
      }
      case 'deleteBot':
        get(bots, id)
        check(
          bots.some((bot) => bot.id !== id && !bot.hidden),
          'LAST_BOT'
        )
        check(
          !chats.some((chat) => chat.botIds.includes(id) || chat.messages.some((m) => m.botId === id)) &&
            !routines.some((item) => item.botId === id),
          'IN_USE'
        )
        bots.splice(
          bots.findIndex((bot) => bot.id === id),
          1
        )
        break
      case 'deleteChat': {
        const chat = get(chats, id)
        stop(chat)
        for (const item of routines) if (item.chatId === id) delete item.chatId
        chats.splice(chats.indexOf(chat), 1)
        break
      }
      case 'deleteSkill':
        skills.splice(skills.indexOf(get(skills, id)), 1)
        break
      case 'deleteRoutine':
        routines.splice(routines.indexOf(get(routines, id)), 1)
        break
      case 'send':
        return send(body)
      case 'run':
        return run(get(routines, id), body.model)
      case 'stop':
        stop(get(chats, id), 'STOPPED')
        break
      case 'propose':
      case 'review': {
        const chat = get(chats, id)
        const message = get(chat.messages, body.messageId)
        if (op === 'propose') {
          check(!chat.busy || message !== chat.messages.at(-1), 'BUSY')
          propose(chat, message)
        } else {
          check(message.proposal?.status === 'pending')
          const approved = bool(body.approve)
          if (approved) approveFile(dataDir, message.proposal)
          message.proposal.status = approved ? 'approved' : 'rejected'
        }
        break
      }
      default:
        throw new Error('INVALID')
    }
    save()
    return result
  }

  const timer = setInterval(() => {
    try {
      tick()
    } catch {
      console.error('Could not run a Groklocal routine')
    }
  }, 5000)
  timer.unref()
  return {
    snapshot: () => structuredClone(state),
    action,
    subscribe(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    close() {
      if (closed) return
      closed = true
      clearInterval(timer)
      listeners.clear()
      for (const chat of chats) stop(chat)
      save()
    }
  }
}
