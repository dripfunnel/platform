import { optionalParam } from '@dripfunnel/shared/search'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { BillingPage } from '../../features/billing/BillingPage'

// `stripe_session` is the Checkout session Stripe comes back with (#1943), confirmed once and then dropped from the address.
export const Route = createFileRoute('/_app/billing')({ validateSearch: z.looseObject({ stripe_session: optionalParam(z.string().regex(/^cs_(live|test)_[A-Za-z0-9]+$/)) }), component: BillingPage })
