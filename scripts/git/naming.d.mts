export type Branch = { issue: number; kind: 'feature' | 'task' | 'bug'; name: string }

export declare const protectedBranches: readonly string[]
export declare const parseBranch: (name: string) => Branch | undefined
export declare const branchProblem: (name: string) => string | undefined
export declare const subjectIssue: (subject: string) => number | undefined
export declare const subjectProblem: (subject: string) => string | undefined
export declare const firstLine: (message: string, commentChar: string) => string

export type FoundIssue = { state: string; pull_request?: unknown } | undefined
export declare const pullRequestProblems: (input: {
  fork: boolean
  headRef: string
  title: string
  commitSubjects: () => string[]
  fetchIssue: (issue: number) => Promise<FoundIssue>
}) => Promise<string[]>
