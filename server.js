const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'scores.json');

// Load / init data
function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    }
  } catch { /* ignore corrupt file */ }
  return [];
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data), 'utf-8');
}

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// API: Submit score
app.post('/api/scores', (req, res) => {
  const { name, score, lines, level } = req.body;
  if (!name || !score || name.length > 30) {
    return res.status(400).json({ error: 'Invalid data' });
  }
  const data = loadData();
  data.push({
    name: name.trim(),
    score,
    lines: lines || 0,
    level: level || 1,
    date: new Date().toISOString(),
  });
  // Keep last 10000 entries
  if (data.length > 10000) {
    data.splice(0, data.length - 10000);
  }
  saveData(data);
  res.json({ ok: true });
});

// API: Get leaderboard (top 50 personal bests)
app.get('/api/scores', (req, res) => {
  const data = loadData();
  const bestMap = {};
  for (const entry of data) {
    if (!bestMap[entry.name] || entry.score > bestMap[entry.name].score) {
      bestMap[entry.name] = entry;
    }
  }
  const top = Object.values(bestMap)
    .sort((a, b) => b.score - a.score)
    .slice(0, 50);
  res.json(top);
});

// API: Stats
app.get('/api/stats', (req, res) => {
  const data = loadData();
  const players = new Set(data.map(e => e.name)).size;
  res.json({ players, games: data.length });
});

app.listen(PORT, () => {
  console.log(`Tetris server running at http://localhost:${PORT}`);
  console.log(`Share your IP address with friends to play together!`);
});
