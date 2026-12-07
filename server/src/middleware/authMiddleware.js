import jwt from 'jsonwebtoken'

export function requireAuth(req, res, next) {
  const token = req.cookies?.token

  if (!token) {
    return res.status(401).json({ error: 'Authentication is required.' })
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET)

    if (typeof payload.userId !== 'string') {
      return res.status(401).json({ error: 'Invalid authentication token.' })
    }

    req.userId = payload.userId
    return next()
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' })
  }
}
