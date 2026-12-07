import jwt from 'jsonwebtoken'
import request from 'supertest'
import { createApp } from '../src/app.js'

process.env.JWT_SECRET = 'test-jwt-secret-that-is-long-enough'

function dateKey(date) {
  return new Date(date).toISOString().slice(0, 10)
}

function createTestDatabase() {
  const readings = []
  let nextId = 1

  function matchesWhere(reading, where = {}) {
    if (where.id && reading.id !== where.id) return false
    if (where.userId && reading.userId !== where.userId) return false
    if (where.date && dateKey(reading.date) !== dateKey(where.date)) return false
    if (where.NOT?.id && reading.id === where.NOT.id) return false
    return true
  }

  const database = {
    reading: {
      async create({ data }) {
        const duplicate = readings.some(
          (reading) =>
            reading.userId === data.userId &&
            dateKey(reading.date) === dateKey(data.date) &&
            reading.slot === data.slot,
        )
        if (duplicate) {
          const error = new Error('Unique constraint failed')
          error.code = 'P2002'
          throw error
        }

        const reading = {
          id: `reading-${nextId++}`,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        }
        readings.push(reading)
        return reading
      },
      async count({ where }) {
        return readings.filter((reading) => matchesWhere(reading, where)).length
      },
      async findMany({ where }) {
        return readings.filter((reading) => matchesWhere(reading, where))
      },
      async findFirst({ where }) {
        return readings.find((reading) => matchesWhere(reading, where)) || null
      },
      async update({ where, data }) {
        const reading = readings.find((item) => item.id === where.id)
        const duplicate = readings.some(
          (item) =>
            item.id !== reading.id &&
            item.userId === reading.userId &&
            dateKey(item.date) === dateKey(data.date) &&
            item.slot === data.slot,
        )
        if (duplicate) {
          const error = new Error('Unique constraint failed')
          error.code = 'P2002'
          throw error
        }

        Object.assign(reading, data, { updatedAt: new Date() })
        return reading
      },
      async deleteMany({ where }) {
        const index = readings.findIndex((reading) => matchesWhere(reading, where))
        if (index === -1) return { count: 0 }
        readings.splice(index, 1)
        return { count: 1 }
      },
    },
    async $executeRaw() {},
    async $transaction(callback) {
      return callback(database)
    },
  }

  return database
}

function tokenFor(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '7d' })
}

function readingRequest(app, method, path, userId = 'user-1') {
  return request(app)[method](path).set('Cookie', `token=${tokenFor(userId)}`)
}

const validReading = {
  date: '2025-06-01',
  slot: 'Morning fasting',
  value: 105,
}

describe('reading routes', () => {
  let app

  beforeEach(() => {
    app = createApp({ prisma: createTestDatabase() })
  })

  it('creates and lists the authenticated user’s readings', async () => {
    const created = await readingRequest(app, 'post', '/api/readings').send(validReading)
    const fetched = await readingRequest(app, 'get', `/api/readings/${created.body.reading.id}`)
    const listed = await readingRequest(app, 'get', '/api/readings')

    expect(created.status).toBe(201)
    expect(created.body.reading).toMatchObject(validReading)
    expect(fetched.status).toBe(200)
    expect(fetched.body.reading).toMatchObject(validReading)
    expect(listed.status).toBe(200)
    expect(listed.body.readings).toHaveLength(1)
    expect(listed.body.readings[0]).toMatchObject(validReading)
  })

  it('updates and deletes a reading', async () => {
    const created = await readingRequest(app, 'post', '/api/readings').send(validReading)
    const id = created.body.reading.id

    const updated = await readingRequest(app, 'put', `/api/readings/${id}`).send({ value: 120 })
    const deleted = await readingRequest(app, 'delete', `/api/readings/${id}`)
    const afterDelete = await readingRequest(app, 'get', `/api/readings/${id}`)

    expect(updated.status).toBe(200)
    expect(updated.body.reading.value).toBe(120)
    expect(deleted.status).toBe(204)
    expect(afterDelete.status).toBe(404)
  })

  it.each([39, 601, 100.5])('rejects an invalid glucose value of %s', async (value) => {
    const response = await readingRequest(app, 'post', '/api/readings').send({ ...validReading, value })

    expect(response.status).toBe(400)
    expect(response.body.error).toContain('integer between 40 and 600')
  })

  it.each(['2025-02-30', 'not-a-date'])('rejects invalid calendar dates', async (date) => {
    const response = await readingRequest(app, 'post', '/api/readings').send({ ...validReading, date })

    expect(response.status).toBe(400)
    expect(response.body.error).toContain('valid YYYY-MM-DD')
  })

  it('rejects future dates', async () => {
    const response = await readingRequest(app, 'post', '/api/readings').send({
      ...validReading,
      date: '2099-01-01',
    })

    expect(response.status).toBe(400)
    expect(response.body.error).toBe('Future dates are not allowed.')
  })

  it('rejects an invalid reading slot', async () => {
    const response = await readingRequest(app, 'post', '/api/readings').send({
      ...validReading,
      slot: 'Evening snack',
    })

    expect(response.status).toBe(400)
    expect(response.body.error).toContain('valid reading time')
  })

  it('rejects a duplicate slot and date for the same user', async () => {
    await readingRequest(app, 'post', '/api/readings').send(validReading)
    const response = await readingRequest(app, 'post', '/api/readings').send(validReading)

    expect(response.status).toBe(409)
    expect(response.body.error).toContain('already exists')
  })

  it('rejects a fifth daily reading', async () => {
    for (const slot of ['Morning fasting', 'After breakfast', 'After lunch', 'After dinner']) {
      const response = await readingRequest(app, 'post', '/api/readings').send({ ...validReading, slot })
      expect(response.status).toBe(201)
    }

    const response = await readingRequest(app, 'post', '/api/readings').send(validReading)

    expect(response.status).toBe(400)
    expect(response.body.error).toContain('maximum of four')
  })

  it('rejects unauthenticated requests', async () => {
    const response = await request(app).get('/api/readings')

    expect(response.status).toBe(401)
  })

  it('returns 404 for cross-user get, update, and delete attempts', async () => {
    const created = await readingRequest(app, 'post', '/api/readings', 'user-1').send(validReading)
    const id = created.body.reading.id

    const fetched = await readingRequest(app, 'get', `/api/readings/${id}`, 'user-2')
    const updated = await readingRequest(app, 'put', `/api/readings/${id}`, 'user-2').send({ value: 120 })
    const deleted = await readingRequest(app, 'delete', `/api/readings/${id}`, 'user-2')

    expect(fetched.status).toBe(404)
    expect(updated.status).toBe(404)
    expect(deleted.status).toBe(404)
  })

  it('returns 404 when updating or deleting a nonexistent reading', async () => {
    const updated = await readingRequest(app, 'put', '/api/readings/missing').send({ value: 120 })
    const deleted = await readingRequest(app, 'delete', '/api/readings/missing')

    expect(updated.status).toBe(404)
    expect(deleted.status).toBe(404)
  })
})
