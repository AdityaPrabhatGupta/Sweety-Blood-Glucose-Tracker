import { Container, Typography } from '@mui/material'
import './App.css'

function App() {
  return (
    <Container maxWidth="sm" className="app-container">
      <Typography component="h1" variant="h3" gutterBottom>
        Sweety
      </Typography>
      <Typography color="text.secondary">Blood Glucose Tracker</Typography>
    </Container>
  )
}

export default App
