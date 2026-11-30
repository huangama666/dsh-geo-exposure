/** Store GEO provider keys separately from exportable search history. */
import { credentialKey, type CredentialProvider as LegacyCredentials } from '@deepseek-ai/dsh-credentials'
import { closeSync, mkdirSync, openSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { ProviderKeyStore } from './provider-access.ts'
import { PROVIDERS, type CredentialProvider } from './types.ts'

const SCHEMA_VERSION = 1
const providers = PROVIDERS.filter(provider => provider !== 'quark')

function openKeys(home: string): DatabaseSync {
  const directory = join(home, 'geo-exposure')
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const path = join(directory, 'credentials.sqlite')
  closeSync(openSync(path, 'a', 0o600))
  const database = new DatabaseSync(path)
  try {
    database.exec('PRAGMA busy_timeout = 1000; PRAGMA secure_delete = ON; BEGIN IMMEDIATE;')
    const version = database.prepare('PRAGMA user_version').get()?.user_version
    if (version === 0) {
      database.exec(`
        CREATE TABLE provider_keys (
          provider TEXT PRIMARY KEY NOT NULL,
          api_key TEXT,
          legacy_pending INTEGER NOT NULL CHECK (legacy_pending IN (0, 1))
        ) STRICT;
        PRAGMA user_version = ${SCHEMA_VERSION};
      `)
    } else if (version !== SCHEMA_VERSION) {
      throw new Error('Unsupported GEO credentials database version')
    }
    database.exec('COMMIT')
    return database
  } catch (error) {
    database.close()
    throw error
  }
}

/** Open the GEO credentials database lazily and import saved Harness API keys once.
 * @param home - Harness home shared by its profiles.
 * @param legacy - Credential service that owns the legacy GEO records.
 * @param warn - Report a provider whose legacy record cleanup must be retried.
 * @returns Provider-specific storage and a disposer.
 */
export function createKeyStore(home: string, legacy: Pick<LegacyCredentials, 'readRecord' | 'deleteRecord'>,
  warn: (provider: CredentialProvider) => void) {
  let database: DatabaseSync | undefined
  let closed = false
  let migrated = false
  let migration: Promise<void> | undefined
  const legacyKey = (provider: CredentialProvider) => credentialKey('yuanbao-search', provider)

  function db(): DatabaseSync {
    if (closed) throw new Error('GEO credentials database is closed')
    return database ??= openKeys(home)
  }

  async function migrate(): Promise<void> {
    const known = db().prepare('SELECT 1 FROM provider_keys WHERE provider = ?')
    const missing = providers.filter(provider => !known.get(provider))
    if (missing.length > 0) {
      const values = await Promise.all(missing.map(async provider => {
        const record = await legacy.readRecord(legacyKey(provider))
        return { provider, key: record?.kind === 'api-key' ? record.key || null : null }
      }))
      const connection = db()
      connection.exec('BEGIN IMMEDIATE')
      try {
        const insert = connection.prepare('INSERT OR IGNORE INTO provider_keys VALUES (?, ?, ?)')
        for (const { provider, key } of values) insert.run(provider, key, key === null ? 0 : 1)
        connection.exec('COMMIT')
      } catch (error) {
        connection.exec('ROLLBACK')
        throw error
      }
    }

    const needsCleanup = db().prepare('SELECT 1 FROM provider_keys WHERE provider = ? AND legacy_pending = 1')
    const pending = providers.filter(provider => needsCleanup.get(provider))
    migrated = (await Promise.all(pending.map(async provider => {
      try {
        await legacy.deleteRecord(legacyKey(provider))
        db().prepare('UPDATE provider_keys SET legacy_pending = 0 WHERE provider = ?').run(provider)
        return true
      } catch (_error) {
        if (!closed) warn(provider)
        return false
      }
    }))).every(Boolean)
  }

  async function ready(): Promise<DatabaseSync> {
    if (!migrated) {
      migration ??= migrate().finally(() => { migration = undefined })
      await migration
    }
    return db()
  }

  return {
    forProvider(provider: CredentialProvider): ProviderKeyStore {
      return {
        async read() {
          const connection = await ready()
          const key = connection.prepare('SELECT api_key FROM provider_keys WHERE provider = ?').get(provider)?.api_key
          return typeof key === 'string' ? key : undefined
        },
        async write(key) {
          const connection = await ready()
          connection.prepare('UPDATE provider_keys SET api_key = ? WHERE provider = ?').run(key, provider)
        },
      }
    },
    dispose(): void {
      closed = true
      database?.close()
      database = undefined
    },
  }
}
