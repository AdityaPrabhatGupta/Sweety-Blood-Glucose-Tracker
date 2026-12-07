import jwt from 'jsonwebtoken'
import request from 'supertest'
import { createApp } from '../src/app.js'

process.env.JWT_SECRET = 'test-jwt-secret-that-is-long-enough'

function createTestDatabase() {
  const users = []
  let nextId = 1

  return {
    user: {
      async create({ data }) {
        if (users.some((user) => user.email === data.email)) {
          const error = new Error('Unique constraint failed')
          error.code = 'P2002'
          throw error
        }

        const user = {
          id: `user-${nextId++}`,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        }
        users.push(user)
        return user
      },
      async findUnique({ where }) {
        if (where.email) {
          return users.find((user) => user.email === where.email) || null
        }

        return users.find((user) => user.id === where.id) || null
      },
    },
  }
}

describe('authentication routes', () => {
  let app

  beforeEach(() => {
    app = createApp({ prisma: createTestDatabase() })
  })

  it('signs up a user without exposing passwordHash', async () => {
    const response = await request(app).post('/api/auth/signup').send({
      name: 'Ada Lovelace',
      email: ' ADA@EXAMPLE.COM ',
      password: 'password123',
    })

    expect(response.status).toBe(201)
    expect(response.body.user).toMatchObject({ name: 'Ada Lovelace', email: 'ada@example.com' })
    expect(response.body.user.passwordHash).toBeUndefined()
    expect(response.headers['set-cookie'][0]).toContain('HttpOnly')
  })

  it('rejects duplicate email addresses', async () => {
    const payload = { name: 'Ada', email: 'ada@example.com', password: 'password123' }
    await request(app).post('/api/auth/signup').send(payload)
    const response = await request(app).post('/api/auth/signup').send(payload)

    expect(response.status).toBe(409)
    expect(response.body).toEqual({ error: 'An account with this email already exists.' })
  })

  it('logs in with valid credentials', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'Ada',
      email: 'ada@example.com',
      password: 'password123',
    })

    const response = await request(app).post('/api/auth/login').send({
      email: 'ADA@example.com',
      password: 'password123',
    })

    expect(response.status).toBe(200)
    expect(response.body.user.email).toBe('ada@example.com')
    expect(response.headers['set-cookie'][0]).toContain('HttpOnly')
  })

  it('rejects invalid credentials', async () => {
    const response = await request(app).post('/api/auth/login').send({
      email: 'missing@example.com',
      password: 'password123',
    })

    expect(response.status).toBe(401)
    expect(response.body).toEqual({ error: 'Invalid email or password.' })
  })

  it('rejects protected routes without a token', async () => {
    const response = await request(app).get('/api/auth/me')

    expect(response.status).toBe(401)
    expect(response.body).toEqual({ error: 'Authentication is required.' })
  })

  it('returns the current user for a valid token', async () => {
    const signup = await request(app).post('/api/auth/signup').send({
      name: 'Ada',
      email: 'ada@example.com',
      password: 'password123',
    })
    const token = jwt.sign({ userId: signup.body.user.id }, process.env.JWT_SECRET, { expiresIn: '7d' })

    const response = await request(app).get('/api/auth/me').set('Cookie', `token=${token}`)

    expect(response.status).toBe(200)
    expect(response.body.user.email).toBe('ada@example.com')
    expect(response.body.user.passwordHash).toBeUndefined()
  })

  it('clears the authentication cookie on logout', async () => {
    const response = await request(app).post('/api/auth/logout')

    expect(response.status).toBe(204)
    expect(response.headers['set-cookie'][0]).toContain('token=;')
  })
})
