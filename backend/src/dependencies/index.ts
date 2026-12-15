import type { Request, RequestHandler, Response } from 'express';
import type { z } from 'zod';
import { badRequest } from '../core/exceptions';

export const handle = (fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler => (req, res, next) => {
  fn(req, res).then((body) => { if (!res.headersSent) res.json(body); }).catch(next);
};

export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) throw badRequest('Invalid request', r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  return r.data;
}

export function idParam(value: unknown) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw badRequest('Invalid id');
  return n;
}
