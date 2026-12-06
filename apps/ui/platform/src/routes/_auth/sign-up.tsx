import { previewsState, redirectSignedIn } from '@dripfunnel/shared/ui'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { loadMe } from '../../api/me'
import { SignUp } from '../../features/auth/SignUp'
import { harnessEnabled } from '../../harness'

// Partner sign-up (SAAS.md §3.2); someone already signed in goes to their console instead.
export const Route = createFileRoute('/_auth/sign-up')({
  validateSearch: z.looseObject({ state: z.string().optional() }),
  beforeLoad: ({ location }) => redirectSignedIn({ loadMe, next: undefined, home: '/dashboard', skip: previewsState(harnessEnabled, location.searchStr) }),
  component: SignUp,
})
