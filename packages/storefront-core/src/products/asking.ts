import type { Answer, Question } from './questions'

// Which questions a version asks and what is sent, used only by the modal, so its lazy chunk carries them.

/** The questions this version asks, given the answers so far: its versions, and a condition's choice picked (fact 54). */
export const askedFor = (questions: readonly Question[], versionId: string, answers: readonly Answer[]): Question[] => {
  const picked = new Set(answers.flatMap((a) => (a.choices ?? []).filter((c) => c.quantity > 0).map((c) => c.choiceId)))
  return questions.filter((q) => (q.versionIds === null || q.versionIds.includes(versionId)) && (q.shownIf === null || picked.has(q.shownIf.choiceId)))
}

/** Only the answers to questions still asked, with nothing empty, as the engine reads them. */
export const answersToSend = (questions: readonly Question[], versionId: string, answers: readonly Answer[]): Answer[] => {
  const asked = new Set(askedFor(questions, versionId, answers).map((q) => q.id))
  return answers.flatMap((a): Answer[] => {
    if (!asked.has(a.questionId)) return []
    const choices = (a.choices ?? []).filter((c) => c.quantity > 0)
    if (choices.length > 0) return [{ questionId: a.questionId, choices }]
    if (a.text !== undefined && a.text.trim() !== '') return [{ questionId: a.questionId, text: a.text }]
    if (a.uploadIds && a.uploadIds.length > 0) return [{ questionId: a.questionId, uploadIds: a.uploadIds }]
    return []
  })
}

/**
 * Whether the questions are the store portal's Customisation (#1827): one optional list of options and a free note, at most.
 * Those are headed by the shop's own words; anything else (the mobile app's questions) keeps its own labels.
 */
export const isOptionsShape = (questions: readonly Question[]): boolean => {
  const lists = questions.filter((q) => q.kind === 'CHOICE')
  const notes = questions.filter((q) => q.kind === 'TEXT')
  const plain = (q: Question) => !q.required && q.minPicks === 0 && q.versionIds === null && q.shownIf === null
  return (
    lists.length + notes.length === questions.length &&
    lists.length <= 1 &&
    notes.length <= 1 &&
    lists.every((q) => plain(q) && q.maxPicks > 1 && q.freePicks === 0) &&
    notes.every((q) => plain(q) && q.price === null)
  )
}
