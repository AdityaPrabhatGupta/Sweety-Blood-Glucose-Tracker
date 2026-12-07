import 'dotenv/config'
import app from './app.js'

const port = process.env.PORT || 5000

app.listen(port, () => {
  console.log(`Sweety server is running on http://localhost:${port}`)
})
