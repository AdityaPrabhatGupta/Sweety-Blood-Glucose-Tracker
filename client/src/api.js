const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

export async function api(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  })

  const data = response.status === 204 ? null : await response.json().catch(() => null)

  if (!response.ok) throw new ApiError(data?.error || 'Something went wrong. Please try again.', response.status)
  return data
}
