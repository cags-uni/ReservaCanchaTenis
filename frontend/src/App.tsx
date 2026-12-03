import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<div style={{ padding: '2rem', textAlign: 'center' }}>Tennis Court Reservation System</div>} />
      </Routes>
    </Router>
  )
}

export default App