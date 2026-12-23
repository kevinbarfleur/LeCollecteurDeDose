/**
 * How to reach the database of the season, for the site, the bot and the tools: one place that knows the
 * hosts (Supabase in production since December 2026, Neon for development).
 *
 * TLS is always checked, host name included. Neon's certificate is signed by a public authority;
 * Supabase signs with its own, given here (https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt,
 * read on December 23, 2026, SHA-256 80:70:25:AD:50:D4:ED:21..., valid until April 26, 2031).
 */
const SUPABASE_ROOT_CA = `-----BEGIN CERTIFICATE-----
MIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJKoZIhvcNAQEL
BQAwazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5l
dyBDYXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJh
c2UgUm9vdCAyMDIxIENBMB4XDTIxMDQyODEwNTY1M1oXDTMxMDQyNjEwNTY1M1ow
azELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5ldyBD
YXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJhc2Ug
Um9vdCAyMDIxIENBMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqQXW
QyHOB+qR2GJobCq/CBmQ40G0oDmCC3mzVnn8sv4XNeWtE5XcEL0uVih7Jo4Dkx1Q
DmGHBH1zDfgs2qXiLb6xpw/CKQPypZW1JssOTMIfQppNQ87K75Ya0p25Y3ePS2t2
GtvHxNjUV6kjOZjEn2yWEcBdpOVCUYBVFBNMB4YBHkNRDa/+S4uywAoaTWnCJLUi
cvTlHmMw6xSQQn1UfRQHk50DMCEJ7Cy1RxrZJrkXXRP3LqQL2ijJ6F4yMfh+Gyb4
O4XajoVj/+R4GwywKYrrS8PrSNtwxr5StlQO8zIQUSMiq26wM8mgELFlS/32Uclt
NaQ1xBRizkzpZct9DwIDAQABo2AwXjALBgNVHQ8EBAMCAQYwHQYDVR0OBBYEFKjX
uXY32CztkhImng4yJNUtaUYsMB8GA1UdIwQYMBaAFKjXuXY32CztkhImng4yJNUt
aUYsMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBAB8spzNn+4VU
tVxbdMaX+39Z50sc7uATmus16jmmHjhIHz+l/9GlJ5KqAMOx26mPZgfzG7oneL2b
VW+WgYUkTT3XEPFWnTp2RJwQao8/tYPXWEJDc0WVQHrpmnWOFKU/d3MqBgBm5y+6
jB81TU/RG2rVerPDWP+1MMcNNy0491CTL5XQZ7JfDJJ9CCmXSdtTl4uUQnSuv/Qx
Cea13BX2ZgJc7Au30vihLhub52De4P/4gonKsNHYdbWjg7OWKwNv/zitGDVDB9Y2
CMTyZKG3XEu5Ghl1LEnI3QmEKsqaCLv12BnVjbkSeZsMnevJPs1Ye6TjjJwdik5P
o/bKiIz+Fq8=
-----END CERTIFICATE-----`

/** The production of season 2 on Supabase: the tests and the scenarios refuse to run against it. */
export const PRODUCTION_PROJECT = 'tondtgrqilkvzsjfpbum'

const SUPABASE_HOST = /\.supabase\.(?:co|com)$/i
const SUPABASE_POOLER = /\.pooler\.supabase\.com$/i

/** What `pg` needs to open the address: `{ connectionString, ssl? }`. */
export function databaseConnection(connectionString) {
  const url = new URL(connectionString)
  if (SUPABASE_HOST.test(url.hostname)) {
    // pg lets the address's sslmode win over `ssl`: it goes, the certificate below decides.
    url.searchParams.delete('sslmode')
    return { connectionString: url.href, ssl: { ca: SUPABASE_ROOT_CA, rejectUnauthorized: true } }
  }
  // pg treats sslmode=require (and prefer, verify-ca) as verify-full, and writes a security warning of
  // six lines at each connection, which filled the console of the desktop app. Said plainly instead.
  if (['prefer', 'require', 'verify-ca'].includes(url.searchParams.get('sslmode') ?? '')) url.searchParams.set('sslmode', 'verify-full')
  return { connectionString: url.href }
}

/**
 * The same database with a session of one's own, for what lives in the session: the bot's lock, its
 * LISTEN. A pooler in transaction mode gives another session to each query.
 * - Neon: the address without `-pooler`.
 * - Supabase: port 5432 of the shared pooler (session mode) instead of 6543 (transaction mode). The
 *   direct address is IPv6 only on the Free plan, which many home networks do not have.
 */
export function sessionAddress(connectionString) {
  const url = new URL(connectionString)
  if (SUPABASE_POOLER.test(url.hostname)) {
    if (url.port === '6543') url.port = '5432'
    return url.href
  }
  if (/^ep-[a-z0-9-]+-pooler\..+\.neon\.tech$/i.test(url.hostname)) url.hostname = url.hostname.replace(/-pooler\./i, '.')
  if (/-pooler(?:\.|$)/i.test(url.hostname) || url.port === '6543') {
    throw Object.assign(new Error('A direct Postgres connection is required for the bot lock'), { code: 'BOT_LOCK_NEEDS_DIRECT' })
  }
  return url.href
}
