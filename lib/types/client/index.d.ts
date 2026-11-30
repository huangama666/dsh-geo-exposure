/** Register the Yuanbao settings page and search workbench as reversible Client effects. */
import type { Context } from '@deepseek-ai/cordis';
import { type CopyKey } from './locales.ts';
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface LocaleNamespaceMap {
        /** Yuanbao search workbench and credential form. */
        'yuanbao-search': CopyKey;
    }
}
/** Services owning the Client contributions and interface copy. */
export declare const inject: string[];
/** Mount both plugin surfaces under their shell-owned slots.
 * @param ctx - Client context owning navigation and settings registrations.
 */
export declare function apply(ctx: Context): void;
