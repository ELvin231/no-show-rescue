const express = require('express');
const path = require('path');
const jsonServer = require('json-server');

const app = express();
const port = process.env.PORT || 3000;

const publicDir = path.join(__dirname, 'public');
const viewsDir = path.join(__dirname, 'views');
const dbFile = path.join(__dirname, 'db.json');

app.use(express.static(publicDir));
app.set('views', viewsDir);
app.set('view engine', 'html');

const router = jsonServer.router(dbFile);
const middlewares = jsonServer.defaults({ static: publicDir });

app.use('/api', middlewares);
app.use('/api', router);

app.get('/', (req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(publicDir, 'dashboard.html'));
});

app.listen(port, () => {
  console.log(`NoShow Rescue server running at http://localhost:${port}`);
  console.log('API available at http://localhost:' + port + '/api');
});
