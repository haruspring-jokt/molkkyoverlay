import express from 'express';
import { Firestore } from '@google-cloud/firestore';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { initialState, validState } from '../shared/state.js';
import { getPanelToken, matchesPanelToken } from './panel-access.js';

const app = express();
const panelToken = getPanelToken();
const memory = process.env.MEMORY_STORE === '1' ? new Map() : null;
const db = memory ? null : new Firestore();
const collection = db?.collection('overlayRooms');
const digest = value => createHash('sha256').update(value).digest('hex');
const idPattern = /^[a-f0-9]{32}$/;
const keyPattern = /^[a-f0-9]{64}$/;
const getRoom = async id => memory ? memory.get(id) : (await collection.doc(id).get()).data();
const saveRoom = async (id, value) => memory ? memory.set(id, value) : collection.doc(id).set(value);
const matches = (key, stored) => {
  if (!keyPattern.test(key ?? '') || !keyPattern.test(stored ?? '')) return false;
  return timingSafeEqual(Buffer.from(digest(key), 'hex'), Buffer.from(stored, 'hex'));
};

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set('Referrer-Policy', 'no-referrer');
  next();
});
app.use(express.json({ limit: '800kb' }));
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

app.post('/api/rooms', async (req, res, next) => {
  try {
    if (!matchesPanelToken(req.get('X-Panel-Token'), panelToken)) return res.sendStatus(403);
    const id = randomBytes(16).toString('hex');
    const key = randomBytes(32).toString('hex');
    await saveRoom(id, { keyHash: digest(key), state: initialState() });
    res.status(201).json({ id, key });
  } catch (error) { next(error); }
});

app.get('/api/rooms/:id', async (req, res, next) => {
  try {
    if (!idPattern.test(req.params.id)) return res.sendStatus(404);
    const room = await getRoom(req.params.id);
    if (!room) return res.sendStatus(404);
    res.json({ state: room.state });
  } catch (error) { next(error); }
});

app.put('/api/rooms/:id', async (req, res, next) => {
  try {
    if (!matchesPanelToken(req.get('X-Panel-Token'), panelToken)) return res.sendStatus(403);
    if (!idPattern.test(req.params.id)) return res.sendStatus(404);
    const room = await getRoom(req.params.id);
    if (!room) return res.sendStatus(404);
    if (!matches(req.get('X-Edit-Key'), room.keyHash)) return res.sendStatus(403);
    if (!validState(req.body)) return res.status(400).json({ error: 'Invalid scoreboard data' });
    await saveRoom(req.params.id, { ...room, state: req.body });
    res.sendStatus(204);
  } catch (error) { next(error); }
});

app.get(['/', '/index.html'], (req, res) => {
  if (!matchesPanelToken(req.query.token, panelToken)) return res.sendStatus(403);
  res.set('Cache-Control', 'no-store');
  res.sendFile('index.html', { root: 'dist' });
});
app.get('/output', (_req, res) => res.sendFile('index.html', { root: 'dist' }));
app.use(express.static('dist', { index: false }));
app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(error.status || 500).json({ error: error.status ? error.message : 'Server error' });
});

const port = Number(process.env.PORT || 8080);
const host = process.env.HOST || '0.0.0.0';
app.listen(port, host, () => console.log(`Listening on ${host}:${port}`));
