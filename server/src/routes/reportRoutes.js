import { Router } from 'express'
import { requireAuth } from '../middleware/authMiddleware.js'

const SLOT_LABELS = {
  MORNING_FASTING: 'Morning fasting',
  AFTER_BREAKFAST: 'After breakfast',
  AFTER_LUNCH: 'After lunch',
  AFTER_DINNER: 'After dinner',
}

function parseDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('Date must be a valid YYYY-MM-DD calendar date.')
  }

  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error('Date must be a valid YYYY-MM-DD calendar date.')
  }

  if (value > new Date().toISOString().slice(0, 10)) {
    throw new Error('Future dates are not allowed.')
  }

  return date
}

function toDateKey(date) {
  return new Date(date).toISOString().slice(0, 10)
}

function toReadingResponse(reading) {
  return {
    id: reading.id,
    date: toDateKey(reading.date),
    slot: SLOT_LABELS[reading.slot] || reading.slot,
    value: reading.value,
    createdAt: reading.createdAt,
    updatedAt: reading.updatedAt,
  }
}

function createReport(readings) {
  if (readings.length === 0) {
    return { highest: null, lowest: null, average: null, count: 0, readings: [] }
  }

  const values = readings.map((reading) => reading.value)
  const total = values.reduce((sum, value) => sum + value, 0)

  return {
    highest: Math.max(...values),
    lowest: Math.min(...values),
    average: Number((total / readings.length).toFixed(1)),
    count: readings.length,
    readings: readings.map(toReadingResponse),
  }
}

function getMonthToDateRange(date) {
  return {
    start: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)),
    end: date,
  }
}

function getPreviousMonthRange(date) {
  return {
    start: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1)),
    end: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 0)),
  }
}

export function createReportRouter({ prisma }) {
  const router = Router()

  router.use(requireAuth)

  async function sendReport(req, res, next, getRange) {
    try {
      const selectedDate = parseDateOnly(req.query.date)
      const { start, end } = getRange(selectedDate)
      const readings = await prisma.reading.findMany({
        where: {
          userId: req.userId,
          date: { gte: start, lte: end },
        },
        orderBy: [{ date: 'asc' }, { slot: 'asc' }],
      })

      return res.status(200).json(createReport(readings))
    } catch (error) {
      if (error.message === 'Date must be a valid YYYY-MM-DD calendar date.' || error.message === 'Future dates are not allowed.') {
        return res.status(400).json({ error: error.message })
      }

      return next(error)
    }
  }

  router.get('/daily', (req, res, next) => sendReport(req, res, next, (date) => ({ start: date, end: date })))
  router.get('/month-to-date', (req, res, next) => sendReport(req, res, next, getMonthToDateRange))
  router.get('/previous-month', (req, res, next) => sendReport(req, res, next, getPreviousMonthRange))

  return router
}
