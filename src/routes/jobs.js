import { Router } from 'express';
import { FIELDS } from '../config/fields.js';
import { createJob, getOptions, listJobs } from '../notion/jobs.js';

const router = Router();

// Al navegador solo le llegan los datos del formulario, no los nombres internos de Notion
router.get('/config', (_req, res) => res.json(FIELDS.map(({ notion, type, ...f }) => f)));
router.get('/options', async (_req, res) => res.json(await getOptions()));
router.get('/jobs', async (_req, res) => res.json(await listJobs()));
router.post('/jobs', async (req, res) => res.json(await createJob(req.body ?? {}, req.user)));

export default router;
