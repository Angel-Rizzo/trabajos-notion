import { Router } from 'express';
import { FIELDS } from '../config/fields.js';
import { createJob, getOptions, listJobs, updateJob } from '../notion/jobs.js';
import { getClients } from '../notion/clients.js';

const router = Router();

// Al navegador solo le llegan los datos del formulario, no los nombres internos de Notion
router.get('/config', (_req, res) => res.json(FIELDS.map(({ notion, type, ...f }) => f)));
router.get('/options', async (_req, res) => res.json(await getOptions()));
router.get('/clients', async (_req, res) => res.json(await getClients()));
router.get('/jobs', async (req, res) =>
  res.json(await listJobs(typeof req.query.cliente === 'string' ? req.query.cliente : undefined)));
router.post('/jobs', async (req, res) => res.json(await createJob(req.body ?? {}, req.user)));
router.patch('/jobs/:id', async (req, res) => res.json(await updateJob(req.params.id, req.body?.values)));

export default router;
