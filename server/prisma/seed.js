import 'dotenv/config'
import bcrypt from 'bcrypt'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const demoUser = {
  name: 'Sweety Demo',
  email: 'demo@sweety.app',
  password: 'SweetyDemo123!',
}

function dateFromToday(daysAgo) {
  const date = new Date()
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - daysAgo))
}

const demoReadings = [
  { daysAgo: 0, slot: 'MORNING_FASTING', value: 102 },
  { daysAgo: 0, slot: 'AFTER_BREAKFAST', value: 138 },
  { daysAgo: 0, slot: 'AFTER_LUNCH', value: 126 },
  { daysAgo: 0, slot: 'AFTER_DINNER', value: 118 },
  { daysAgo: 2, slot: 'MORNING_FASTING', value: 98 },
  { daysAgo: 2, slot: 'AFTER_BREAKFAST', value: 132 },
  { daysAgo: 2, slot: 'AFTER_DINNER', value: 121 },
  { daysAgo: 5, slot: 'MORNING_FASTING', value: 105 },
  { daysAgo: 5, slot: 'AFTER_LUNCH', value: 129 },
  { daysAgo: 10, slot: 'MORNING_FASTING', value: 100 },
  { daysAgo: 10, slot: 'AFTER_DINNER', value: 124 },
  { daysAgo: 18, slot: 'MORNING_FASTING', value: 96 },
  { daysAgo: 18, slot: 'AFTER_BREAKFAST', value: 135 },
  { daysAgo: 27, slot: 'AFTER_LUNCH', value: 128 },
]

async function main() {
  const passwordHash = await bcrypt.hash(demoUser.password, 12)
  const user = await prisma.user.upsert({
    where: { email: demoUser.email },
    update: {},
    create: {
      name: demoUser.name,
      email: demoUser.email,
      passwordHash,
    },
  })

  for (const reading of demoReadings) {
    const date = dateFromToday(reading.daysAgo)

    await prisma.reading.upsert({
      where: {
        userId_date_slot: {
          userId: user.id,
          date,
          slot: reading.slot,
        },
      },
      update: { value: reading.value },
      create: {
        userId: user.id,
        date,
        slot: reading.slot,
        value: reading.value,
      },
    })
  }

  console.log(`Seeded ${demoReadings.length} demo readings for ${demoUser.email}.`)
}

main()
  .catch((error) => {
    console.error('Seeding failed:', error.message)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
