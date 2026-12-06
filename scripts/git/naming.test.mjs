import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { branchProblem, firstLine, parseBranch, pullRequestProblems, subjectIssue, subjectProblem } from './naming.mjs'

describe('parseBranch', () => {
  it('reads #<issue>/<kind>/<short-name>', () => {
    assert.deepEqual(parseBranch('#12/feature/abandoned-carts'), { issue: 12, kind: 'feature', name: 'abandoned-carts' })
    assert.deepEqual(parseBranch('#7/task/db-foundation'), { issue: 7, kind: 'task', name: 'db-foundation' })
    assert.deepEqual(parseBranch('#300/bug/money-rounding'), { issue: 300, kind: 'bug', name: 'money-rounding' })
  })

  it('refuses anything else', () => {
    for (const name of ['feature/offers', '12/feature/offers', '#12-feature-offers', '#0/task/x', '#12/chore/x', '#12/feature/Offers', '#12/feature/a/b', '#12/feature/', '#12/bug/-x', 'main']) {
      assert.equal(parseBranch(name), undefined, name)
    }
  })
})

describe('branchProblem', () => {
  it('protects main and dev', () => {
    assert.match(branchProblem('main'), /protected/)
    assert.match(branchProblem('dev'), /protected/)
  })

  it('explains the format', () => {
    assert.match(branchProblem('fix-login'), /#<issue>\/<feature\|task\|bug>\/<short-name>/)
    assert.equal(branchProblem('#12/bug/login-loop'), undefined)
  })
})

describe('subjectProblem', () => {
  it('accepts #<issue> and a space, then the message', () => {
    assert.equal(subjectProblem('#12 add the abandoned carts list'), undefined)
    assert.equal(subjectIssue('#12 add the abandoned carts list'), 12)
  })

  it('accepts the subjects git writes itself', () => {
    for (const subject of ["Merge branch 'main' into #12/feature/offers", 'fixup! #12 add list', 'squash! #12 add list', 'Revert "#12 add list"']) {
      assert.equal(subjectProblem(subject), undefined, subject)
    }
  })

  it('refuses anything else', () => {
    for (const subject of ['add list', '#12add list', '#12', '# 12 add list', 'docs: #12 add list', '#0 add list']) {
      assert.ok(subjectProblem(subject), subject)
    }
  })
})

describe('firstLine', () => {
  it('skips comment lines when the comment character is not #', () => {
    assert.equal(firstLine('; Please enter a message\n\n#12 add list\n\nbody', ';'), '#12 add list')
  })

  it('keeps # lines when # is the comment character', () => {
    assert.equal(firstLine('#12 add list\n', '#'), '#12 add list')
  })
})

describe('pullRequestProblems', () => {
  const issues = { 12: { state: 'open' }, 13: { state: 'closed' }, 14: { state: 'open', pull_request: {} } }
  const fetchIssue = async (n) => issues[n]
  const noCommits = () => assert.fail('a fork\'s commits are not read')

  it('passes a fork whose title names an open issue, whatever its branch and commits', async () => {
    assert.deepEqual(await pullRequestProblems({ fork: true, headRef: 'my-fix', title: '#12 Fix the cart', commitSubjects: noCommits, fetchIssue }), [])
  })

  it('refuses a fork whose title has no issue', async () => {
    const problems = await pullRequestProblems({ fork: true, headRef: 'my-fix', title: 'Fix the cart', commitSubjects: noCommits, fetchIssue })
    assert.deepEqual(problems, ['Pull request title "Fix the cart" must start with #<issue> and a space.'])
  })

  it('refuses a fork whose title names a closed issue, or a pull request', async () => {
    assert.deepEqual(await pullRequestProblems({ fork: true, headRef: 'x', title: '#13 Fix', commitSubjects: noCommits, fetchIssue }), [
      'Issue #13 is closed; the pull request must belong to an open issue.',
    ])
    assert.deepEqual(await pullRequestProblems({ fork: true, headRef: 'x', title: '#14 Fix', commitSubjects: noCommits, fetchIssue }), [
      '#14 is not an issue in this repository.',
    ])
  })

  it('still checks a team branch, its title and its commits', async () => {
    const problems = await pullRequestProblems({ fork: false, headRef: 'my-fix', title: '#12 Fix', commitSubjects: () => ['wip'], fetchIssue })
    assert.equal(problems.length, 2)
    assert.match(problems[0], /^Branch "my-fix" must be/)
    assert.match(problems[1], /^Commit message "wip" must start with #<issue>/)
  })

  it('passes a team pull request named by the rules', async () => {
    const input = { fork: false, headRef: '#12/task/cart', title: '#12 Fix the cart', commitSubjects: () => ['#12 fix the total'], fetchIssue }
    assert.deepEqual(await pullRequestProblems(input), [])
  })

  it('refuses a team title whose number is not the branch\'s', async () => {
    const problems = await pullRequestProblems({ fork: false, headRef: '#12/task/cart', title: '#13 Fix', commitSubjects: () => [], fetchIssue })
    assert.deepEqual(problems, ["Pull request title must start with #12, the branch's issue (it becomes the squash commit)."])
  })
})
