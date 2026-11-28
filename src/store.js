import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { normalizeCourse, summary } from './schema.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const SEED = join(HERE, '..', 'data', 'lead-smelting.json')

export function resolveDirectory(config = {}) {
  const configured = typeof config.directory === 'string' ? config.directory.trim() : ''
  return configured || join(homedir(), '.dsh', 'chem-viz')
}

export class CourseStore {
  constructor(directory) {
    this.directory = directory
    this.file = join(directory, 'courses.json')
    this.courses = []
    this.ready = null
  }

  ensure() {
    if (!this.ready) this.ready = this.load()
    return this.ready
  }

  async load() {
    await mkdir(this.directory, { recursive: true })
    let loaded = null
    try {
      loaded = JSON.parse(await readFile(this.file, 'utf8'))
    } catch (error) {
      if (error?.code !== 'ENOENT') this.logger?.warn?.('chem-viz: courses.json unreadable (%s)', error?.message ?? error)
    }
    const list = Array.isArray(loaded?.courses) ? loaded.courses : Array.isArray(loaded) ? loaded : []
    this.courses = list.map(item => normalizeCourse(item, { id: item?.id })).filter(Boolean)
    if (!this.courses.length) {
      const seed = await this.readSeed()
      if (seed) this.courses = [seed]
      await this.write()
    }
    return this.courses
  }

  async readSeed() {
    try {
      const raw = JSON.parse(await readFile(SEED, 'utf8'))
      return normalizeCourse(raw, { id: raw.id || 'lead-smelting' })
    } catch (error) {
      this.logger?.warn?.('chem-viz: seed course missing (%s)', error?.message ?? error)
      return null
    }
  }

  async write() {
    const body = JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), courses: this.courses }, null, 2)
    const temp = `${this.file}.${process.pid}.tmp`
    await writeFile(temp, body, 'utf8')
    await rename(temp, this.file)
  }

  list() {
    return this.courses.map(summary).sort((a, b) => (a.id === 'lead-smelting' ? -1 : b.id === 'lead-smelting' ? 1 : String(b.updatedAt).localeCompare(String(a.updatedAt))))
  }

  get(id) {
    return this.courses.find(course => course.id === id) || null
  }

  first() {
    return this.get('lead-smelting') || this.courses[0] || null
  }

  async save(course, { replace = true } = {}) {
    const next = normalizeCourse(course, { id: course.id })
    const index = this.courses.findIndex(item => item.id === next.id)
    if (index >= 0 && replace) this.courses[index] = next
    else if (index >= 0 && !replace) throw Object.assign(new Error('同名课程已存在'), { code: 'exists' })
    else this.courses.push(next)
    await this.write()
    return next
  }

  async remove(id) {
    const index = this.courses.findIndex(item => item.id === id)
    if (index < 0) return false
    this.courses.splice(index, 1)
    await this.write()
    return true
  }
}
