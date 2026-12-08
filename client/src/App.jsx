import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, AppBar, Box, Button, Card, CardContent, CircularProgress, Container, Grid, IconButton, MenuItem, Paper, Snackbar, Stack, Tab, Tabs, TextField, Toolbar, Typography } from '@mui/material'
import { api, ApiError } from './api.js'
import './App.css'

const SLOTS = ['Morning fasting', 'After breakfast', 'After lunch', 'After dinner']
const REPORT_OPTIONS = [{ value: 'daily', label: 'Daily report' }, { value: 'month-to-date', label: 'Month to date' }, { value: 'previous-month', label: 'Previous month' }]
const emptyReport = { highest: null, lowest: null, average: null, count: 0, readings: [] }
const today = () => new Date().toISOString().slice(0, 10)
const formatDate = (value) => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))

function SummaryCards({ report }) {
  const cards = [['Average', report.average === null ? '—' : `${report.average} mg/dl`], ['Highest', report.highest === null ? '—' : `${report.highest} mg/dl`], ['Lowest', report.lowest === null ? '—' : `${report.lowest} mg/dl`], ['Readings', report.count]]
  return <Grid container spacing={2}>{cards.map(([label, value]) => <Grid size={{ xs: 6, md: 3 }} key={label}><Card className="summary-card" elevation={0}><CardContent><Typography className="summary-label">{label}</Typography><Typography className="summary-value">{value}</Typography></CardContent></Card></Grid>)}</Grid>
}

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  async function submit(event) {
    event.preventDefault(); setError('')
    if (mode === 'signup' && !form.name.trim()) return setError('Name is required.')
    if (!form.email.trim()) return setError('Email is required.')
    if (form.password.length < 8) return setError('Password must be at least 8 characters.')
    setLoading(true)
    try {
      const body = mode === 'signup' ? form : { email: form.email, password: form.password }
      const data = await api(`/auth/${mode === 'signup' ? 'signup' : 'login'}`, { method: 'POST', body: JSON.stringify(body) })
      onAuthenticated(data.user)
    } catch (requestError) { setError(requestError.message) } finally { setLoading(false) }
  }
  return <Box className="auth-page"><Paper component="main" className="auth-card" elevation={0}><Box className="brand-mark">S</Box><Typography variant="h3" component="h1" className="auth-title">Sweety</Typography><Typography color="text.secondary" className="auth-subtitle">A simpler way to understand your glucose.</Typography><Tabs value={mode} onChange={(_event, value) => { setMode(value); setError('') }} variant="fullWidth" sx={{ mt: 3 }}><Tab value="login" label="Log in" /><Tab value="signup" label="Create account" /></Tabs><Box component="form" onSubmit={submit} noValidate sx={{ mt: 3 }}><Stack spacing={2}>{mode === 'signup' && <TextField label="Name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} autoComplete="name" required fullWidth />}<TextField label="Email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} autoComplete="email" required fullWidth /><TextField label="Password" type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} helperText={mode === 'signup' ? 'At least 8 characters' : undefined} required fullWidth />{error && <Alert severity="error">{error}</Alert>}<Button type="submit" variant="contained" size="large" disabled={loading}>{loading ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}</Button></Stack></Box></Paper></Box>
}

function ReadingForm({ selectedDate, initialReading, onSaved, onCancel }) {
  const [form, setForm] = useState(initialReading || { value: '', date: selectedDate, slot: SLOTS[0] }); const [error, setError] = useState(''); const [saving, setSaving] = useState(false)
  async function submit(event) {
    event.preventDefault(); const value = Number(form.value)
    if (!Number.isInteger(value) || value < 40 || value > 600) return setError('Enter a whole number between 40 and 600 mg/dl.')
    if (!form.date || form.date > today()) return setError('Choose a valid date that is not in the future.')
    setSaving(true); setError('')
    try { const data = await api(initialReading ? `/readings/${initialReading.id}` : '/readings', { method: initialReading ? 'PUT' : 'POST', body: JSON.stringify({ ...form, value }) }); onSaved(data.reading, initialReading ? 'Reading updated.' : 'Reading added.') } catch (requestError) { setError(requestError.message) } finally { setSaving(false) }
  }
  return <Paper component="form" onSubmit={submit} className="panel" elevation={0}><Typography variant="h6">{initialReading ? 'Edit reading' : 'Add a reading'}</Typography><Stack spacing={2} sx={{ mt: 2 }}><TextField label="Glucose value" type="number" value={form.value} onChange={(event) => setForm({ ...form, value: event.target.value })} inputProps={{ min: 40, max: 600, step: 1 }} helperText="40–600 mg/dl" required fullWidth /><TextField label="Date" type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} inputProps={{ max: today() }} InputLabelProps={{ shrink: true }} required fullWidth /><TextField select label="Time of day" value={form.slot} onChange={(event) => setForm({ ...form, slot: event.target.value })} fullWidth>{SLOTS.map((slot) => <MenuItem key={slot} value={slot}>{slot}</MenuItem>)}</TextField>{error && <Alert severity="error">{error}</Alert>}<Stack direction="row" spacing={1}><Button type="submit" variant="contained" disabled={saving}>{saving ? 'Saving…' : initialReading ? 'Save changes' : 'Add reading'}</Button>{initialReading && <Button onClick={onCancel}>Cancel</Button>}</Stack></Stack></Paper>
}

function ReadingsList({ readings, onEdit, onDelete, deletingId }) {
  if (!readings.length) return <Box className="empty-state"><Typography variant="h6">No readings yet</Typography><Typography color="text.secondary">Add your first reading to see it here.</Typography></Box>
  return <Stack spacing={1.25}>{readings.map((reading) => <Paper key={reading.id} className="reading-row" elevation={0}><Box><Typography fontWeight={700}>{reading.slot}</Typography><Typography variant="body2" color="text.secondary">{formatDate(reading.date)}</Typography></Box><Box className="reading-actions"><Typography className="reading-value">{reading.value} <span>mg/dl</span></Typography><IconButton aria-label={`Edit ${reading.slot} reading`} onClick={() => onEdit(reading)} size="small">✎</IconButton><IconButton aria-label={`Delete ${reading.slot} reading`} onClick={() => onDelete(reading.id)} disabled={deletingId === reading.id} size="small">×</IconButton></Box></Paper>)}</Stack>
}

function Dashboard({ user, onLogout }) {
  const [date, setDate] = useState(today()); const [reportType, setReportType] = useState('daily'); const [report, setReport] = useState(emptyReport); const [allReadings, setAllReadings] = useState([]); const [editing, setEditing] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [deletingId, setDeletingId] = useState(null)
  const reportLabel = useMemo(() => REPORT_OPTIONS.find((item) => item.value === reportType)?.label, [reportType])
  const loadData = useCallback(async () => { setLoading(true); setError(''); try { const [reportData, readingsData] = await Promise.all([api(`/reports/${reportType}?date=${date}`), api('/readings')]); setReport(reportData); setAllReadings(readingsData.readings) } catch (requestError) { if (requestError instanceof ApiError && requestError.status === 401) return onLogout(true); setError(requestError.message) } finally { setLoading(false) } }, [date, onLogout, reportType])
  useEffect(() => { const request = setTimeout(() => { void loadData() }, 0); return () => clearTimeout(request) }, [loadData])
  async function deleteReading(id) { if (!window.confirm('Delete this reading?')) return; setDeletingId(id); try { await api(`/readings/${id}`, { method: 'DELETE' }); setNotice('Reading deleted.'); await loadData() } catch (requestError) { setError(requestError.message) } finally { setDeletingId(null) } }
  async function logout() { try { await api('/auth/logout', { method: 'POST' }) } finally { onLogout() } }
  return <Box className="dashboard-page"><AppBar position="static" color="transparent" elevation={0} className="app-header"><Container maxWidth="lg"><Toolbar disableGutters><Box className="header-brand"><Box className="header-mark">S</Box><Typography variant="h6">Sweety</Typography></Box><Box sx={{ flexGrow: 1 }} /><Typography className="welcome-text">Hi, {user.name}</Typography><Button onClick={logout} color="inherit">Log out</Button></Toolbar></Container></AppBar><Container component="main" maxWidth="lg" sx={{ py: { xs: 3, md: 5 } }}><Box className="page-heading"><Box><Typography variant="h4" component="h1">Your glucose overview</Typography><Typography color="text.secondary">Stay informed, one reading at a time.</Typography></Box></Box><Paper className="report-controls" elevation={0}><TextField label="Selected date" type="date" value={date} onChange={(event) => setDate(event.target.value)} inputProps={{ max: today() }} InputLabelProps={{ shrink: true }} /><TextField select label="Report period" value={reportType} onChange={(event) => setReportType(event.target.value)}>{REPORT_OPTIONS.map((option) => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}</TextField></Paper>{error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}{loading ? <Box className="loading-box"><CircularProgress /><Typography>Loading your readings…</Typography></Box> : <><Box sx={{ mt: 3 }}><SummaryCards report={report} /></Box><Grid container spacing={3} sx={{ mt: 1 }}><Grid size={{ xs: 12, md: 4 }}><ReadingForm key={editing?.id || date} selectedDate={date} initialReading={editing} onCancel={() => setEditing(null)} onSaved={(_reading, message) => { setEditing(null); setNotice(message); loadData() }} /></Grid><Grid size={{ xs: 12, md: 8 }}><Paper className="panel" elevation={0}><Typography variant="h6">{reportLabel}</Typography><Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{report.count} reading{report.count === 1 ? '' : 's'} in this period</Typography><ReadingsList readings={report.readings} onEdit={setEditing} onDelete={deleteReading} deletingId={deletingId} /></Paper></Grid></Grid><Paper className="panel all-readings" elevation={0}><Typography variant="h6">All readings</Typography><Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Your complete history</Typography><ReadingsList readings={allReadings} onEdit={setEditing} onDelete={deleteReading} deletingId={deletingId} /></Paper></>}</Container><Snackbar open={Boolean(notice)} autoHideDuration={3000} onClose={() => setNotice('')}><Alert severity="success" onClose={() => setNotice('')}>{notice}</Alert></Snackbar></Box>
}

function App() {
  const [user, setUser] = useState(null); const [checkingSession, setCheckingSession] = useState(true); const [sessionMessage, setSessionMessage] = useState('')
  useEffect(() => { api('/auth/me').then((data) => setUser(data.user)).catch((error) => { if (!(error instanceof ApiError && error.status === 401)) setSessionMessage(error.message) }).finally(() => setCheckingSession(false)) }, [])
  if (checkingSession) return <Box className="session-loader"><CircularProgress /><Typography>Preparing Sweety…</Typography></Box>
  if (!user) return <><AuthScreen onAuthenticated={setUser} />{sessionMessage && <Snackbar open><Alert severity="error">{sessionMessage}</Alert></Snackbar>}</>
  return <Dashboard user={user} onLogout={(expired) => { setUser(null); setSessionMessage(expired ? 'Your session has expired. Please log in again.' : '') }} />
}
export default App
