'use client'

import { lazy, Suspense, useState } from 'react'
import { z } from 'zod'
import { useStorefront } from '../platform/store/context'
import { formatMoney, isZero } from '../pricing/money'
import { decodeQuestions, questionFields, questionsSchema, type Answer, type Question } from '../products/questions'
import { addCustomiseWords } from '../platform/i18n/customiseWords'
import { answerText } from './answers'
import type { CartLine } from './cart'

addCustomiseWords()

const CustomiseModal = lazy(() => import('../sealed/customise').then((m) => ({ default: m.CustomiseModal })))

/** The answers under a cart line, each extra's amount beside it (answers.tsx LineAnswers). */
const LineAnswersView = ({ line, className }: { line: CartLine; className?: string | undefined }) => {
  const { locale, t } = useStorefront()
  if (line.answers.length === 0) return null
  return (
    // Plain blocks, not a <dl>: a theme's class is on the whole list, and a <dd>'s default indent pushed each answer right (#1903).
    <div role="group" className={className} aria-label={t('customise.answers')} data-df-line-answers="">
      {line.answers.map((a) => (
        <div key={a.questionId}>
          <div>{a.question}</div>
          <div>
            {answerText(a, locale, t)}
            {a.amount && !isZero(a.amount) ? <span> {t('customise.extra', { price: formatMoney(a.amount, locale) })}</span> : null}
          </div>
        </div>
      ))}
    </div>
  )
}

const questionsQuery = `query Questions($slug: String!) { product(slug: $slug) { name ${questionFields} } }`
const questionsAnswer = z.object({ product: z.object({ name: z.string().nullable().optional(), questions: questionsSchema }).nullable() })

/** The line's answers as the modal starts from them. */
export const answersOfLine = (line: CartLine): Answer[] =>
  line.answers.map((a) => ({ questionId: a.questionId, ...(a.kind === 'CHOICE' ? { choices: a.choices.map((c) => ({ choiceId: c.choiceId, quantity: c.quantity })) } : a.kind === 'TEXT' ? { text: a.text ?? '' } : { uploadIds: a.uploads.map((u) => u.id) }) }))

/** Edit, or "Check your choices" (answers.tsx EditAnswers). */
const EditAnswersView = ({ line, className }: { line: CartLine; className?: string | undefined }) => {
  const { client, t } = useStorefront()
  const [product, setProduct] = useState<{ name: string; photo: string | null; questions: Question[] } | null>(null)
  const [opening, setOpening] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!line.lineId || !line.slug || (line.answers.length === 0 && line.problem !== 'check_answers')) return null
  const { lineId, slug } = line
  const open = () => {
    setOpening(true)
    setFailed(false)
    client.query(questionsQuery, questionsAnswer, { slug }).then(
      ({ product: p }) => {
        setOpening(false)
        const questions = decodeQuestions(p?.questions)
        // None to answer any more (the product changed or went): say so rather than open nothing.
        if (questions.length > 0) setProduct({ name: p?.name ?? line.name, photo: line.photo?.url ?? null, questions })
        else setFailed(true)
      },
      () => {
        setOpening(false)
        setFailed(true)
      },
    )
  }
  return (
    <>
      <button type="button" className={className} data-df-action="edit-answers" disabled={opening || line.pending} aria-label={t('customise.editNamed', { name: line.name })} onClick={open}>
        {t(line.problem === 'check_answers' ? 'customise.check' : 'customise.edit')}
      </button>
      {failed && <span role="alert">{t('customise.editFailed')}</span>}
      {product && (
        <Suspense fallback={null}>
          <CustomiseModal product={product} versionId={line.versionId} quantity={line.quantity} initial={answersOfLine(line)} intent={{ kind: 'edit', lineId }} onClose={() => setProduct(null)} />
        </Suspense>
      )}
    </>
  )
}

export const AnswersView = ({ kind, ...props }: { kind: 'line' | 'edit'; line: CartLine; className?: string | undefined }) => (kind === 'line' ? <LineAnswersView {...props} /> : <EditAnswersView {...props} />)
