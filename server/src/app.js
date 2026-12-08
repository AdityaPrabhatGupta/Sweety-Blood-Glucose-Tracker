import 'dotenv/config'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import { prisma } from './lib/prisma.js'
import { createAuthRouter } from './routes/authRoutes.js'
import { createReadingRouter } from './routes/readingRoutes.js'
import { createReportRouter } from './routes/reportRoutes.js'

export function createApp({ prisma: database = prisma } = {}) {
  const app = express()

  app.use(
    cors({
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      credentials: true,
    }),
  )
  app.use(express.json())
  app.use(cookieParser())

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' })
  })

  app.use('/api/auth', createAuthRouter({ prisma: database }))
  app.use('/api/readings', createReadingRouter({ prisma: database }))
  app.use('/api/reports', createReportRouter({ prisma: database }))

  app.use((_err, _req, res, _next) => {
    res.status(500).json({ error: 'Internal server error.' })
  })

  return app
}

export default createApp()
