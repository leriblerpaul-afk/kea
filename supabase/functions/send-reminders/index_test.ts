// cd supabase/functions/send-reminders && deno test -A index_test.ts
import { assertEquals } from 'jsr:@std/assert@1';
import * as webpush from 'jsr:@negrel/webpush@0.5.0';
import httpEce from 'npm:http_ece@1.2.0';
import { createECDH, createPublicKey, randomBytes, verify } from 'node:crypto';

import type { EventRow } from './index.ts';

// index.ts démarre le serveur et crée le client Supabase à l'import : on neutralise les deux.
Deno.env.set('SUPABASE_URL', 'https://test.supabase.co');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test');
(Deno as unknown as { serve: unknown }).serve = () => {};
const { body, dueReminders, reminderBase, serviceAccount, fcmAccessToken, fcmMessage } = await import('./index.ts');

const ev = (p: Partial<EventRow>): EventRow => ({
  id: 'e1', couple_id: 'c', title: 'Dentiste', start_at: '2027-01-15T13:30:00Z', all_day: false,
  reminders: '60,1440', visibility: 'shared', owner_id: 'u', ...p,
});

Deno.test('rappel 1 h avant : dû à partir de 13:30 - 1 h, pendant 30 min', () => {
  const e = ev({});
  assertEquals(dueReminders([e], new Date('2027-01-15T12:29:00Z')).length, 0);
  assertEquals(dueReminders([e], new Date('2027-01-15T12:30:00Z')).map((d) => d.minutes), [60]);
  assertEquals(dueReminders([e], new Date('2027-01-15T13:05:00Z')).length, 0); // fenêtre dépassée
  assertEquals(dueReminders([e], new Date('2027-01-14T13:31:00Z')).map((d) => d.minutes), [1440]);
});

Deno.test('toute la journée : base 9 h heure de Paris, hiver comme été', () => {
  // 15 janvier 2027 minuit à Paris = 14 janvier 23:00 UTC
  assertEquals(reminderBase(ev({ all_day: true, start_at: '2027-01-14T23:00:00Z' })).toISOString(), '2027-01-15T08:00:00.000Z');
  // 15 juillet 2027 minuit à Paris = 14 juillet 22:00 UTC
  assertEquals(reminderBase(ev({ all_day: true, start_at: '2027-07-14T22:00:00Z' })).toISOString(), '2027-07-15T07:00:00.000Z');
  // jour du passage à l'heure d'été (28 mars 2027) : 9 h reste 9 h
  assertEquals(reminderBase(ev({ all_day: true, start_at: '2027-03-27T23:00:00Z' })).toISOString(), '2027-03-28T07:00:00.000Z');
});

Deno.test('texte des notifications', () => {
  assertEquals(body(ev({}), 60), 'Dans 1 h · 14:30');
  assertEquals(body(ev({}), 1440), 'Demain · 14:30');
  assertEquals(body(ev({ all_day: true }), 5 * 1440), 'Dans 5 jours · toute la journée');
});

Deno.test('Web Push : message chiffré lisible par le navigateur, jeton VAPID valide', async () => {
  // « Navigateur » : clé ECDH P-256 + secret d'authentification
  const ua = createECDH('prime256v1');
  ua.generateKeys();
  const authSecret = randomBytes(16);
  const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const pair = await webpush.generateVapidKeys({ extractable: true });
  const exported = await webpush.exportVapidKeys(pair);
  const appKey = await webpush.exportApplicationServerKey(pair);
  const server = await webpush.ApplicationServer.new({ contactInformation: 'mailto:rappels@tandem.invalid', vapidKeys: await webpush.importVapidKeys(exported) });

  let captured: { headers: Headers; body: Uint8Array } | null = null;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    captured = { headers: new Headers(init.headers), body: new Uint8Array(init.body as ArrayBuffer) };
    return new Response(null, { status: 201 });
  }) as typeof fetch;
  try {
    await server
      .subscribe({ endpoint: 'https://web.push.apple.com/QGuQ', keys: { p256dh: b64u(ua.getPublicKey()), auth: b64u(authSecret) } })
      .pushTextMessage(JSON.stringify({ title: 'Dentiste', body: 'Dans 1 h · 14:30' }), { urgency: webpush.Urgency.High, ttl: 3600 });
  } finally {
    globalThis.fetch = realFetch;
  }

  const c = captured!;
  const plain = httpEce.decrypt(Buffer.from(c.body), { version: 'aes128gcm', privateKey: ua, authSecret });
  assertEquals(JSON.parse(plain.toString()), { title: 'Dentiste', body: 'Dans 1 h · 14:30' });

  // En-tête VAPID : k = clé publique annoncée au navigateur, t = JWT ES256 signé par cette clé
  const auth = c.headers.get('authorization')!;
  const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(auth)!;
  assertEquals(k, appKey);
  const [h, p, sig] = token.split('.');
  const claims = JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/')));
  assertEquals(claims.aud, 'https://web.push.apple.com');
  const key = createPublicKey({ key: exported.publicKey as never, format: 'jwk' });
  const ok = verify('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig.replace(/-/g, '+').replace(/_/g, '/'), 'base64'));
  assertEquals(ok, true);
});

Deno.test('FCM : compte de service lu depuis le secret, invalide = ignoré', () => {
  assertEquals(serviceAccount(undefined), null);
  assertEquals(serviceAccount('pas du json'), null);
  assertEquals(serviceAccount('{"project_id":"p"}'), null);
  assertEquals(serviceAccount('{"project_id":"p","client_email":"a@b","private_key":"k"}')?.project_id, 'p');
});

Deno.test('FCM : jeton Google obtenu avec un JWT RS256 valide, puis gardé en cache', async () => {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...pkcs8)).match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----\n`;
  const sa = { project_id: 'tandem-test', client_email: 'rappels@tandem-test.iam.gserviceaccount.com', private_key: pem };

  const calls: { url: string; body: string }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: String(init.body) });
    return new Response(JSON.stringify({ access_token: 'ya29.test', expires_in: 3600 }), { status: 200 });
  }) as typeof fetch;
  try {
    assertEquals(await fcmAccessToken(sa, 1_800_000_000_000), 'ya29.test');
    assertEquals(await fcmAccessToken(sa, 1_800_000_060_000), 'ya29.test');
  } finally {
    globalThis.fetch = realFetch;
  }
  assertEquals(calls.length, 1);
  assertEquals(calls[0].url, 'https://oauth2.googleapis.com/token');
  const jwt = new URLSearchParams(calls[0].body).get('assertion')!;
  const [h, c, s] = jwt.split('.');
  const dec = (x: string) => Uint8Array.from(atob(x.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0));
  const claims = JSON.parse(new TextDecoder().decode(dec(c)));
  assertEquals(claims.iss, sa.client_email);
  assertEquals(claims.scope, 'https://www.googleapis.com/auth/firebase.messaging');
  assertEquals(claims.exp - claims.iat, 3600);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pair.publicKey, dec(s), new TextEncoder().encode(`${h}.${c}`));
  assertEquals(ok, true);
});

Deno.test('FCM : message Android prioritaire sur le canal « rappels »', () => {
  const m = fcmMessage('tok', { title: 'Dentiste', body: 'Dans 1 h · 14:30', url: '/evenement?id=e1', tag: 'e1:60' });
  assertEquals(m.message.token, 'tok');
  assertEquals(m.message.notification, { title: 'Dentiste', body: 'Dans 1 h · 14:30' });
  assertEquals(m.message.data, { url: '/evenement?id=e1' });
  assertEquals(m.message.android.priority, 'HIGH');
  assertEquals(m.message.android.notification.channel_id, 'rappels');
  assertEquals(m.message.android.notification.tag, 'e1:60');
});
