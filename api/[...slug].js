import { createApiRequestHandler } from '../server/apiMiddleware.mjs';

// Vercel Function for every /api/* route except /api/blogs (its own edge
// function). This file must keep the .js extension: the previous
// api/[...slug].mjs was not deployed as a function, so /api/auth/* fell
// through to the SPA rewrite (GET returned HTML, POST returned HTTP 405).
// package.json has "type": "module", so ESM imports work in .js files.
const handler = createApiRequestHandler();

export default async function vercelApiHandler(req, res) {
  return handler(req, res, () => {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'API endpoint not found' }));
  });
}
