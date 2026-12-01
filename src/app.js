import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireUser } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/errors.js';
import authRoutes from './routes/auth.js';
import jobsRoutes from './routes/jobs.js';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

export const app = express();
app.set('trust proxy', 1); // Render está detrás de un proxy HTTPS
app.disable('x-powered-by');
app.use(express.json({ limit: '50kb' }));

app.get('/favicon.ico', (_req, res) => res.status(204).end());
app.use(express.static(PUBLIC_DIR));

app.use('/api/auth', authRoutes);         // público: login
app.use('/api', requireUser, jobsRoutes); // todo lo demás exige sesión

app.use(notFound);
app.use(errorHandler);
