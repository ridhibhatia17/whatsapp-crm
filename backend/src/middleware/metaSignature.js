import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyMetaBody(req, res, bytes) {
  const secret = process.env.META_APP_SECRET;
  const signature = req.get('x-hub-signature-256') || '';
  if (!secret || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return;
  const expected = createHmac('sha256', secret).update(bytes).digest();
  req.metaVerified = timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'));
}

export function requireMetaSignature(req, res, next) {
  if (!process.env.META_APP_SECRET) return res.sendStatus(503);
  if (req.metaVerified !== true) return res.sendStatus(403);
  next();
}
