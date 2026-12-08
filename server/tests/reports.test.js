import jwt from 'jsonwebtoken'
import request from 'supertest'
import { createApp } from '../src/app.js'

process.env.JWT_SECRET = 'test-jwt-secret-that-is-long-enough'

function dateKey(date) {
  return new Date(date).toISOString().slice(0, 10)
}

function createTestDatabase(readings) {
  return {
    reading: {
      async findMany({ where }) {
        return readings.filter((reading) => {
          if (reading.userId !== where.userId) return false
          const key = dateKey(reading.date)
          return key >= dateKey(where.date.gte) && key <= dateKey(where.date.lte)
        })
      },
    },
  }
}

function tokenFor(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '7d' })
}

function reportRequest(app, path, userId = 'user-1') {
  return request(app).get(path).set('Cookie', `token=${tokenFor(userId)}`)
}

function reading(id, userId, date, value, slot = 'MORNING_FASTING') {
  return {
    id,
    userId,
    date: new Date(`${date}T00:00:00.000Z`),
    value,
    slot,
    createdAt: new Date('2025-01-01T00:00:00.000Z'),
    updatedAt: new Date('2025-01-01T00:00:00.000Z'),
  }
}

describe('report routes', () => {
  it('calculates a daily report for the authenticated user', async () => {
    const app = createApp({
      prisma: createTestDatabase([
        reading('one', 'user-1', '2025-06-10', 100),
        reading('two', 'user-1', '2025-06-10', 140, 'AFTER_BREAKFAST'),
        reading('three', 'user-1', '2025-06-11', 180),
        reading('other-user', 'user-2', '2025-06-10', 250),
      ]),
    })

    const response = await reportRequest(app, '/api/reports/daily?date=2025-06-10')

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ highest: 140, lowest: 100, average: 120, count: 2 })
    expect(response.body.readings).toHaveLength(2)
    expect(response.body.readings[0]).toMatchObject({ date: '2025-06-10', slot: 'Morning fasting' })
  })

  it('uses inclusive month-to-date boundaries', async () => {
    const app = createApp({
      prisma: createTestDatabase([
        reading('start', 'user-1', '2025-06-01', 90),
        reading('end', 'user-1', '2025-06-15', 150),
        reading('after', 'user-1', '2025-06-16', 200),
        reading('before', 'user-1', '2025-05-31', 80),
      ]),
    })

    const response = await reportRequest(app, '/api/reports/month-to-date?date=2025-06-15')

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ highest: 150, lowest: 90, average: 120, count: 2 })
  })

  it('uses the previous calendar month across a January boundary', async () => {
    const app = createApp({
      prisma: createTestDatabase([
        reading('dec-start', 'user-1', '2024-12-01', 95),
        reading('dec-end', 'user-1', '2024-12-31', 125),
        reading('jan', 'user-1', '2025-01-01', 200),
      ]),
    })

    const response = await reportRequest(app, '/api/reports/previous-month?date=2025-01-10')

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ highest: 125, lowest: 95, average: 110, count: 2 })
  })

  it('returns the expected empty report shape', async () => {
    const app = createApp({ prisma: createTestDatabase([]) })

    const response = await reportRequest(app, '/api/reports/daily?date=2025-06-10')

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ highest: null, lowest: null, average: null, count: 0, readings: [] })
  })

  it.each(['2025-02-30', 'not-a-date'])('rejects an invalid report date', async (date) => {
    const app = createApp({ prisma: createTestDatabase([]) })

    const response = await reportRequest(app, `/api/reports/daily?date=${date}`)

    expect(response.status).toBe(400)
    expect(response.body.error).toContain('valid YYYY-MM-DD')
  })

  it('rejects a future report date', async () => {
    const app = createApp({ prisma: createTestDatabase([]) })

    const response = await reportRequest(app, '/api/reports/daily?date=2099-01-01')

    expect(response.status).toBe(400)
    expect(response.body.error).toBe('Future dates are not allowed.')
  })

  it('rejects unauthenticated report requests', async () => {
    const app = createApp({ prisma: createTestDatabase([]) })

    const response = await request(app).get('/api/reports/daily?date=2025-06-10')

    expect(response.status).toBe(401)
  })

  it('isolates report data between users', async () => {
    const app = createApp({
      prisma: createTestDatabase([
        reading('mine', 'user-1', '2025-06-10', 110),
        reading('theirs', 'user-2', '2025-06-10', 300),
      ]),
    })

    const response = await reportRequest(app, '/api/reports/daily?date=2025-06-10', 'user-2')

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ highest: 300, lowest: 300, average: 300, count: 1 })
    expect(response.body.readings[0].id).toBe('theirs')
  })
})
