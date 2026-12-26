import express from 'express';
import { z } from 'zod';
import { compareMasterlist, type Catalog } from './competition-masterlist';
import { CosmicApiError, cosmicRequest } from './cosmic';

export const competitionMasterlistApi = express.Router();
const PREFIX = '/competition-masterlist';

function fail(res: express.Response, error: unknown) {
  if (error instanceof CosmicApiError && [400, 404, 409, 413, 422].includes(error.status)) {
    return res.status(error.status).json({ error: error.message });
  }
  console.error('Cosmic masterlist request failed:', error);
  return res.status(502).json({ error: 'Cosmic could not complete the request. Try again.' });
}

competitionMasterlistApi.get('/', async (_req, res) => {
  try {
    const catalog = await cosmicRequest<Catalog>(PREFIX);
    return res.json(compareMasterlist(catalog));
  } catch (error) {
    return fail(res, error);
  }
});

competitionMasterlistApi.get('/listings/:id', async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) return res.status(422).json({ error: 'Choose a valid competition listing.' });
  try {
    return res.json(await cosmicRequest(`${PREFIX}/listings/${id.data}`));
  } catch (error) {
    return fail(res, error);
  }
});

competitionMasterlistApi.patch('/listings/:id', async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) return res.status(422).json({ error: 'Choose a valid competition listing.' });
  try {
    return res.json(await cosmicRequest(`${PREFIX}/listings/${id.data}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req.body),
    }));
  } catch (error) {
    return fail(res, error);
  }
});

competitionMasterlistApi.get('/templates', async (_req, res) => {
  try {
    return res.json(await cosmicRequest(`${PREFIX}/templates`));
  } catch (error) {
    return fail(res, error);
  }
});

competitionMasterlistApi.get('/templates/:id', async (req, res) => {
  try {
    return res.json(await cosmicRequest(`${PREFIX}/templates/${encodeURIComponent(req.params.id)}`));
  } catch (error) {
    return fail(res, error);
  }
});

const templateUpdate = z.object({
  active: z.boolean().optional(),
  name: z.string().trim().min(1).optional(),
  description: z.string().trim().optional(),
  final_deadline: z.union([z.string().date(), z.literal('')]).optional(),
  compliance_warning: z.string().trim().optional(),
  comp_ai_slug: z.string().trim().optional(),
  downloads_enabled: z.boolean().optional(),
}).strict().refine((fields) => Object.keys(fields).length > 0, 'Change at least one field.');

const overviewUpdate = z.object({ overview: z.record(z.unknown()) }).strict();

competitionMasterlistApi.patch('/templates/:id', async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  const fields = templateUpdate.safeParse(req.body);
  if (!id.success || !fields.success) return res.status(422).json({ error: 'Enter valid competition details.' });
  try {
    const updated = await cosmicRequest<{ id: string; active: boolean }>(`/competition-setup/templates/${id.data}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(fields.data),
    });
    return res.json({ id: updated.id, active: updated.active });
  } catch (error) {
    return fail(res, error);
  }
});

competitionMasterlistApi.put('/templates/:id/overview', async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  const fields = overviewUpdate.safeParse(req.body);
  if (!id.success || !fields.success) return res.status(422).json({ error: 'Enter valid published details.' });
  try {
    return res.json(await cosmicRequest(`/competition-setup/templates/${id.data}/overview`, {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(fields.data),
    }));
  } catch (error) {
    return fail(res, error);
  }
});

for (const action of ['extract', 'save'] as const) {
  competitionMasterlistApi.post(`/${action}`,
    express.raw({ type: 'multipart/form-data', limit: '5mb' }),
    async (req, res) => {
      const type = req.get('content-type');
      if (!type || !Buffer.isBuffer(req.body)) {
        return res.status(415).json({ error: 'Send the competition form as multipart data.' });
      }
      try {
        const result = await cosmicRequest(`${PREFIX}/${action}`, {
          method: 'POST', headers: { 'content-type': type }, body: new Uint8Array(req.body),
        });
        return res.json(result);
      } catch (error) {
        return fail(res, error);
      }
    },
  );
}

competitionMasterlistApi.post('/index', async (req, res) => {
  try {
    const result = await cosmicRequest(`${PREFIX}/index`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req.body),
    });
    return res.json(result);
  } catch (error) {
    return fail(res, error);
  }
});
