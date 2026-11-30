/** Editable analysis fields shared by saved-keyword and direct-input authoring. */
import { Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { ReactNode } from 'react'
import { ANALYSIS_LIMITS, type KeywordAnalysis } from '../creation-options.ts'
import type { CopyKey } from './locales.ts'

const FIELDS = [
  ['audience', 'creationAudience'], ['intent', 'creationIntent'], ['question', 'creationCoreQuestion'],
  ['title', 'creationProposedTitle'], ['outline', 'creationOutline'],
  ['brandContent', 'creationBrandContent'], ['evidenceGaps', 'creationEvidenceGaps'],
] as const satisfies ReadonlyArray<readonly [keyof KeywordAnalysis, CopyKey]>

/** Render the plan produced by the model without replacing user edits.
 * @param props - Current plan, localization, field identity and edit callback.
 * @returns Bounded fields for the next drafting request.
 */
export function CreationPlan({ t, id, analysis, disabled, onChange }: PropsLocale<'yuanbao-search'> & {
  id: string
  analysis: KeywordAnalysis
  disabled: boolean
  onChange: (value: KeywordAnalysis) => void
}): ReactNode {
  return <div className="yb-creation-fields">
    {FIELDS.map(([field, label]) => <label key={field} htmlFor={`${id}-${field}`}>
      {t(label)}
      {field === 'title'
        ? <Input id={`${id}-${field}`} value={analysis[field]} maxLength={ANALYSIS_LIMITS[field]} disabled={disabled}
          onChange={(event) => { onChange({ ...analysis, [field]: event.target.value }) }} />
        : <textarea id={`${id}-${field}`} value={analysis[field]} maxLength={ANALYSIS_LIMITS[field]}
          rows={field === 'outline' ? 7 : 3} disabled={disabled}
          onChange={(event) => { onChange({ ...analysis, [field]: event.target.value }) }} />}
    </label>)}
  </div>
}
