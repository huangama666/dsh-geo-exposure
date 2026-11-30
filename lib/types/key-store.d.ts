/** Store GEO provider keys separately from exportable search history. */
import { type CredentialProvider as LegacyCredentials } from '@deepseek-ai/dsh-credentials';
import type { ProviderKeyStore } from './provider-access.ts';
import { type CredentialProvider } from './types.ts';
/** Open the GEO credentials database lazily and import saved Harness API keys once.
 * @param home - Harness home shared by its profiles.
 * @param legacy - Credential service that owns the legacy GEO records.
 * @param warn - Report a provider whose legacy record cleanup must be retried.
 * @returns Provider-specific storage and a disposer.
 */
export declare function createKeyStore(home: string, legacy: Pick<LegacyCredentials, 'readRecord' | 'deleteRecord'>, warn: (provider: CredentialProvider) => void): {
    forProvider(provider: CredentialProvider): ProviderKeyStore;
    dispose(): void;
};
