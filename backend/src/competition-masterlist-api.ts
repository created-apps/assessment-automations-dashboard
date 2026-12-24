import express from 'express';
import { compareMasterlist, type Catalog } from './competition-masterlist';
import { CosmicApiError, cosmicRequest } from './cosmic';

export const competitionMasterlistApi = express.Router();
const PREFIX = '/competition-masterlist';

function fail(res: express.Response, error: unknown) {
  if (error instanceof CosmicApiError && [404, 409, 413, 422].includes(error.status)) {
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

for (const action of ['current', 'index'] as const) {
  competitionMasterlistApi.post(`/${action}`, async (req, res) => {
    try {
      const result = await cosmicRequest(`${PREFIX}/${action}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req.body),
      });
      return res.json(result);
    } catch (error) {
      return fail(res, error);
    }
  });
}
