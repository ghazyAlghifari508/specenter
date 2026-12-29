import type { AcceptanceCriterion } from '@/schemas/ac'
import { AcDocumentBlocks } from './ac-rich-content'

function Clause({ keyword, text }: { keyword: string; text: string }) {
  return (
    <p>
      <strong className="font-medium text-foreground">{keyword}</strong> {text}
    </p>
  )
}

/** Criterion content, identical in the generated draft and the saved document. */
export function AcCriterionBody({ criterion }: { criterion: AcceptanceCriterion }) {
  return (
    <>
      {criterion.criterionKind === 'rule' && criterion.statement ? (
        <p className="mt-2">{criterion.statement}</p>
      ) : (
        <div className="mt-2">
          <Clause keyword="Given" text={criterion.givenText} />
          <Clause keyword="When" text={criterion.whenText} />
          <Clause keyword="Then" text={criterion.thenText} />
          {criterion.additionalConditions.map((condition) => (
            <Clause key={condition.id} keyword="And" text={condition.text} />
          ))}
        </div>
      )}
      {criterion.details && criterion.details.length > 0 ? (
        <AcDocumentBlocks blocks={criterion.details} className="mt-3" />
      ) : null}
    </>
  )
}
