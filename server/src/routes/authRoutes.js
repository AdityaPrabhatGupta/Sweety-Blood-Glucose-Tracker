import bcrypt from 'bcrypt'
import { Router } from 'express'
import jwt from 'jsonwebtoken'
import { requireAuth } from '../middleware/authMiddleware.js'

const COOKIE_NAME = 'token'
const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: COOKIE_MAX_AGE,
  }
}

function safeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

function signToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  })
}

function getSignupInput(body = {}) {
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  return { name, email, password }
}

export function createAuthRouter({ prisma }) {
  const router = Router()

  router.post('/signup', async (req, res, next) => {
    const { name, email, password } = getSignupInput(req.body)

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' })
    }

    if (!EMAIL_PATTERN.test(email)) {
      return res.status(400).json({ error: 'A valid email address is required.' })
    }

    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' })
    }

    try {
      const passwordHash = await bcrypt.hash(password, 12)
      const user = await prisma.user.create({
        data: { name, email, passwordHash },
      })
      const token = signToken(user.id)

      return res.status(201).cookie(COOKIE_NAME, token, getCookieOptions()).json({ user: safeUser(user) })
    } catch (error) {
      if (error.code === 'P2002') {
        return res.status(409).json({ error: 'An account with this email already exists.' })
      }

      return next(error)
    }
  })

  router.post('/login', async (req, res, next) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    const password = typeof req.body?.password === 'string' ? req.body.password : ''

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' })
    }

    try {
      const user = await prisma.user.findUnique({ where: { email } })
      const passwordMatches = user && (await bcrypt.compare(password, user.passwordHash))

      if (!passwordMatches) {
        return res.status(401).json({ error: 'Invalid email or password.' })
      }

      const token = signToken(user.id)
      return res.status(200).cookie(COOKIE_NAME, token, getCookieOptions()).json({ user: safeUser(user) })
    } catch (error) {
      return next(error)
    }
  })

  router.post('/logout', (_req, res) => {
    const { maxAge: _maxAge, ...cookieOptions } = getCookieOptions()
    return res.clearCookie(COOKIE_NAME, cookieOptions).status(204).send()
  })

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const user = await prisma.user.findUnique({ where: { id: req.userId } })

      if (!user) {
        return res.status(401).json({ error: 'Authentication is required.' })
      }

      return res.status(200).json({ user: safeUser(user) })
    } catch (error) {
      return next(error)
    }
  })

  return router
}
