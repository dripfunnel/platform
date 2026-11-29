import type { ReactNode } from 'react'
import { Link } from '../../platform/browser/link'

// Text a theme keeps in its content (a policy, an FAQ), drawn from plain lines so the merchant's words need no markup
// (storefront ARCHITECTURE §2.1 `ui/headless`): core draws the structure, the theme gives each part its class.

const numbered = /^\d+\.\s/
const linkLine = /^\[(.+)\]\((\/[^)]*)\)$/

/** The class each part of `TextBlocks` takes. */
export type TextBlocksClasses = Partial<Record<'root' | 'heading' | 'list' | 'paragraph', string>>

/** Blocks split by a blank line: `## ` starts a heading, lines all `- ` or `1. ` a list, anything else a paragraph. */
export const TextBlocks = ({ text, classes = {} }: { text: string; classes?: TextBlocksClasses }) => (
  <div className={classes.root}>
    {text.split('\n\n').map((block, i) => {
      const lines = block.split('\n')
      if (block.startsWith('## ')) return <h2 key={i} className={classes.heading}>{block.slice(3)}</h2>
      if (lines.every((l) => l.startsWith('- '))) return <ul key={i} className={classes.list}>{lines.map((l, j) => <li key={j}>{l.slice(2)}</li>)}</ul>
      if (lines.every((l) => numbered.test(l))) return <ol key={i} className={classes.list}>{lines.map((l, j) => <li key={j}>{l.replace(numbered, '')}</li>)}</ol>
      return <p key={i} className={classes.paragraph}>{block}</p>
    })}
  </div>
)

export type FaqGroup = { title: string; items: { question: string; answer: string[]; link: { label: string; href: string } | null }[] }

/** An FAQ's text: `## ` starts a group; a question is `Q: …`, its answer lines, then an optional `[label](/address)` line. */
export const faqGroups = (text: string): FaqGroup[] =>
  text.split('\n\n').reduce<FaqGroup[]>((groups, block) => {
    if (block.startsWith('## ')) return [...groups, { title: block.slice(3), items: [] }]
    const [first = '', ...rest] = block.split('\n')
    const match = linkLine.exec(rest.at(-1) ?? '')
    const item = { question: first.replace(/^Q:\s*/, ''), answer: match ? rest.slice(0, -1) : rest, link: match ? { label: match[1] ?? '', href: match[2] ?? '/' } : null }
    const last = groups.at(-1)
    return last ? [...groups.slice(0, -1), { ...last, items: [...last.items, item] }] : groups
  }, [])

/** The class each part of `FaqList` takes. */
export type FaqListClasses = Partial<Record<'root' | 'group' | 'groupTitle' | 'items' | 'item' | 'question' | 'answer' | 'line' | 'link', string>>

/** Each group's questions as disclosures (`<details>`, open and close with no script); `marker` is drawn after each question. */
export const FaqList = ({ text, marker, classes = {} }: { text: string; marker?: ReactNode; classes?: FaqListClasses }) => (
  <div className={classes.root}>
    {faqGroups(text).map((group) => (
      <section key={group.title} className={classes.group}>
        <h2 className={classes.groupTitle}>{group.title}</h2>
        <div className={classes.items}>
          {group.items.map((item) => (
            <details key={item.question} className={classes.item}>
              <summary className={classes.question}>
                {item.question}
                {marker}
              </summary>
              <div className={classes.answer}>
                {item.answer.map((line) => (
                  <p key={line} className={classes.line}>
                    {line}
                  </p>
                ))}
                {item.link ? (
                  <Link href={item.link.href} {...(classes.link ? { className: classes.link } : {})}>
                    {item.link.label}
                  </Link>
                ) : null}
              </div>
            </details>
          ))}
        </div>
      </section>
    ))}
  </div>
)
