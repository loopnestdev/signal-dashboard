import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import marketRouter from './routes/market.js';
import stockRouter from './routes/stock.js';
import moatRouter from './routes/moat.js';
import collectorRouter from './routes/collector.js';
import settingsRouter from './routes/settings.js';
import fundamentalsRouter from './routes/fundamentals.js';
import leapsRouter from './routes/leaps.js';
import rulesRouter from './routes/rules.js';
import secRouter from './routes/sec.js';
import swingRouter from './routes/swing.js';
import zonesRouter from './routes/zones.js';
import { startCollector } from './collector/index.js';
import { requireOriginAuth } from './lib/originAuth.js';

const app = express();
const PORT = process.env.PORT ?? 3001;

app.use(requireOriginAuth);

const allowedOrigins = new Set(
  (process.env.FRONTEND_URL ?? 'http://localhost:5173')
    .split(',').map(s => s.trim()).filter(Boolean)
);
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.has(origin)) cb(null, true);
    else cb(new Error(`CORS: origin not allowed — ${origin}`));
  },
}));
app.use(express.json());
app.use('/api', marketRouter);
app.use('/api', stockRouter);
app.use('/api', moatRouter);
app.use('/api', collectorRouter);
app.use('/api', settingsRouter);
app.use('/api', fundamentalsRouter);
app.use('/api', leapsRouter);
app.use('/api', rulesRouter);
app.use('/api', secRouter);
app.use('/api', swingRouter);
app.use('/api', zonesRouter);
app.get('/health', (_req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));

app.listen(PORT, () => {
  console.log(`[signal-dashboard backend] listening on :${PORT}`);
  startCollector();
});
