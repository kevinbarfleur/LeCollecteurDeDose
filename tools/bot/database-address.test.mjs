import test from 'node:test'
import assert from 'node:assert/strict'
import { X509Certificate } from 'node:crypto'
import pg from 'pg'
import { databaseConnection, sessionAddress } from '../../twitch-bot/database-address.mjs'

// How the site, the bot and the tools reach the database (twitch-bot/database-address.mjs): Supabase in
// production since December 2026, Neon for development.

const SUPABASE = 'postgresql://postgres.abc:secret@aws-0-eu-central-1.pooler.supabase.com:6543/postgres'
const NEON = 'postgresql://owner:secret@ep-some-name-abc123-pooler.c-10.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require'

test('Supabase is checked against its own authority, whatever sslmode the address carries', () => {
  for (const address of [SUPABASE, `${SUPABASE}?sslmode=require`, `${SUPABASE}?sslmode=no-verify`]) {
    const options = databaseConnection(address)
    assert.equal(options.ssl.rejectUnauthorized, true)
    assert.doesNotMatch(options.connectionString, /sslmode/)
    // What pg keeps of it once the address and the options are put together
    const { ssl } = new pg.Client(options).connectionParameters
    assert.equal(ssl.rejectUnauthorized, true)
    assert.equal(ssl.ca, options.ssl.ca)
  }
})

test('the authority of Supabase is the one published, and is still valid', () => {
  const certificate = new X509Certificate(databaseConnection(SUPABASE).ssl.ca)
  assert.match(certificate.subject, /Supabase Root 2021 CA/)
  assert.ok(certificate.fingerprint256.startsWith('80:70:25:AD:50:D4:ED:21'))
  assert.ok(Date.parse(certificate.validTo) > Date.now(), 'expired: take the new one from the Supabase dashboard')
})

test('Neon is checked in full, without the warning of pg on sslmode=require', () => {
  const options = databaseConnection(NEON)
  assert.equal(options.ssl, undefined)
  assert.equal(new URL(options.connectionString).searchParams.get('sslmode'), 'verify-full')
})

test('the bot takes a session of its own on each host', () => {
  assert.equal(new URL(sessionAddress(SUPABASE)).port, '5432')
  assert.equal(new URL(sessionAddress(SUPABASE.replace('6543', '5432'))).port, '5432')
  assert.equal(new URL(sessionAddress(NEON)).hostname, 'ep-some-name-abc123.c-10.eu-central-1.aws.neon.tech')
})

test('a pooler that shares its sessions is refused for the lock', () => {
  for (const address of ['postgresql://u:p@db-pooler.example.com/db', 'postgresql://u:p@db.abc.supabase.co:6543/postgres']) {
    assert.throws(() => sessionAddress(address), { code: 'BOT_LOCK_NEEDS_DIRECT' })
  }
})
