import { createHash, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify, errors } from 'jose';

const issuer = 'tebanco-api';
const audience = 'tebanco-panel';
const digest = value => createHash('sha256').update(value).digest();

export function createAuth({ password, jwtSecret }) {
  const expected = digest(password);
  const secret = new TextEncoder().encode(jwtSecret);

  // Single-user application. Bound password attempts without trusting proxy headers.
  let failures = 0;
  let windowEndsAt = 0;

  return {
    async login(req, res) {
      const now = Date.now();
      if (now >= windowEndsAt) {
        failures = 0;
        windowEndsAt = now + 60_000;
      }
      if (failures >= 15) {
        return res.set('Retry-After', String(Math.ceil((windowEndsAt - now) / 1000)))
          .status(429).json({ error: 'Demasiados intentos. Volvé a probar en un minuto.' });
      }

      const candidate = req.body?.password;
      if (typeof candidate !== 'string' || candidate.length > 256 || !timingSafeEqual(digest(candidate), expected)) {
        failures++;
        return res.status(401).json({ error: 'Contraseña incorrecta.' });
      }

      const token = await new SignJWT({})
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer(issuer)
        .setAudience(audience)
        .setSubject('owner')
        .setIssuedAt()
        .setExpirationTime('12h')
        .sign(secret);
      res.json({ token });
    },

    async requireSession(req, res, next) {
      const [scheme, token, extra] = (req.get('Authorization') ?? '').split(' ');
      if (scheme !== 'Bearer' || !token || extra !== undefined) {
        return res.status(401).json({ error: 'Ingresá para acceder a tu banca.' });
      }
      try {
        await jwtVerify(token, secret, { issuer, audience, subject: 'owner', algorithms: ['HS256'] });
      } catch (error) {
        if (!(error instanceof errors.JOSEError)) throw error;
        return res.status(401).json({ error: 'Tu acceso venció o es inválido. Volvé a ingresar.' });
      }
      next();
    }
  };
}
