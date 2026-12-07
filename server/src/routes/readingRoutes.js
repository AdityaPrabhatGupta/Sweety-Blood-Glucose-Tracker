import { Router } from 'express'
import { requireAuth } from '../middleware/authMiddleware.js'

const SLOT_VALUES = {
  'Morning fasting': 'MORNING_FASTING',
  'After breakfast': 'AFTER_BREAKFAST',
  'After lunch': 'AFTER_LUNCH',
  'After dinner': 'AFTER_DINNER',
}

const SLOT_LABELS = Object.fromEntries(
  Object.entries(SLOT_VALUES).map(([label, value]) => [value, label]),
)

function createError(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

function parseDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw createError('INVALID_DATE', 'Date must be a valid YYYY-MM-DD calendar date.')
  }

  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw createError('INVALID_DATE', 'Date must be a valid YYYY-MM-DD calendar date.')
  }

  if (value > new Date().toISOString().slice(0, 10)) {
    throw createError('FUTURE_DATE', 'Future dates are not allowed.')
  }

  return date
}

function toDateKey(date) {
  return new Date(date).toISOString().slice(0, 10)
}

function parseSlot(value) {
  if (typeof value !== 'string' || !SLOT_VALUES[value]) {
    throw createError('INVALID_SLOT', 'Slot must be a valid reading time.')
  }

  return SLOT_VALUES[value]
}

function parseValue(value) {
  if (!Number.isInteger(value) || value < 40 || value > 600) {
    throw createError('INVALID_VALUE', 'Value must be an integer between 40 and 600 mg/dl.')
  }

  return value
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

async function lockDailyReadingRows(transaction, userId, dateKeys) {
  const uniqueDateKeys = [...new Set(dateKeys)].sort()

  for (const dateKey of uniqueDateKeys) {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${userId}:${dateKey}`}))`
  }
}

function sendExpectedError(res, error) {
  if (error.code === 'INVALID_DATE' || error.code === 'FUTURE_DATE' || error.code === 'INVALID_SLOT' || error.code === 'INVALID_VALUE') {
    res.status(400).json({ error: error.message })
    return true
  }

  if (error.code === 'MAX_DAILY_READINGS') {
    res.status(400).json({ error: 'A maximum of four readings per day is allowed.' })
    return true
  }

  if (error.code === 'P2002') {
    res.status(409).json({ error: 'A reading for this slot and date already exists.' })
    return true
  }

  return false
}

export function createReadingRouter({ prisma }) {
  const router = Router()

  router.use(requireAuth)

  router.post('/', async (req, res, next) => {
    try {
      const date = parseDateOnly(req.body?.date)
      const slot = parseSlot(req.body?.slot)
      const value = parseValue(req.body?.value)

      const reading = await prisma.$transaction(async (transaction) => {
        await lockDailyReadingRows(transaction, req.userId, [toDateKey(date)])

        const count = await transaction.reading.count({ where: { userId: req.userId, date } })
        if (count >= 4) {
          throw createError('MAX_DAILY_READINGS')
        }

        return transaction.reading.create({
          data: { userId: req.userId, date, slot, value },
        })
      })

      return res.status(201).json({ reading: toReadingResponse(reading) })
    } catch (error) {
      if (sendExpectedError(res, error)) return
      return next(error)
    }
  })

  router.get('/', async (req, res, next) => {
    try {
      const readings = await prisma.reading.findMany({
        where: { userId: req.userId },
        orderBy: [{ date: 'desc' }, { slot: 'asc' }],
      })

      return res.status(200).json({ readings: readings.map(toReadingResponse) })
    } catch (error) {
      return next(error)
    }
  })

  router.get('/:id', async (req, res, next) => {
    try {
      const reading = await prisma.reading.findFirst({
        where: { id: req.params.id, userId: req.userId },
      })

      if (!reading) {
        return res.status(404).json({ error: 'Reading not found.' })
      }

      return res.status(200).json({ reading: toReadingResponse(reading) })
    } catch (error) {
      return next(error)
    }
  })

  router.put('/:id', async (req, res, next) => {
    try {
      const existing = await prisma.reading.findFirst({
        where: { id: req.params.id, userId: req.userId },
      })

      if (!existing) {
        return res.status(404).json({ error: 'Reading not found.' })
      }

      const hasDate = Object.hasOwn(req.body || {}, 'date')
      const hasSlot = Object.hasOwn(req.body || {}, 'slot')
      const hasValue = Object.hasOwn(req.body || {}, 'value')

      if (!hasDate && !hasSlot && !hasValue) {
        return res.status(400).json({ error: 'Provide at least one of date, slot, or value.' })
      }

      const date = hasDate ? parseDateOnly(req.body.date) : existing.date
      const slot = hasSlot ? parseSlot(req.body.slot) : existing.slot
      const value = hasValue ? parseValue(req.body.value) : existing.value

      const reading = await prisma.$transaction(async (transaction) => {
        const current = await transaction.reading.findFirst({
          where: { id: req.params.id, userId: req.userId },
        })

        if (!current) {
          throw createError('READING_NOT_FOUND')
        }

        await lockDailyReadingRows(transaction, req.userId, [toDateKey(current.date), toDateKey(date)])

        const count = await transaction.reading.count({
          where: { userId: req.userId, date, NOT: { id: current.id } },
        })
        if (count >= 4) {
          throw createError('MAX_DAILY_READINGS')
        }

        return transaction.reading.update({
          where: { id: current.id },
          data: { date, slot, value },
        })
      })

      return res.status(200).json({ reading: toReadingResponse(reading) })
    } catch (error) {
      if (error.code === 'READING_NOT_FOUND') {
        return res.status(404).json({ error: 'Reading not found.' })
      }
      if (sendExpectedError(res, error)) return
      return next(error)
    }
  })

  router.delete('/:id', async (req, res, next) => {
    try {
      const result = await prisma.reading.deleteMany({
        where: { id: req.params.id, userId: req.userId },
      })

      if (result.count === 0) {
        return res.status(404).json({ error: 'Reading not found.' })
      }

      return res.status(204).send()
    } catch (error) {
      return next(error)
    }
  })

  return router
}
