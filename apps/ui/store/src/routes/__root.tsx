import { createRootRoute, Outlet } from '@tanstack/react-router'
import { StaffSessionRoot } from '../features/staff-session/StaffSessionRoot'
import { ConsentBar } from '../tracking/ConsentBar'

const Root = () => (
  <>
    <StaffSessionRoot />
    <Outlet />
    <ConsentBar />
  </>
)

export const Route = createRootRoute({ component: Root })
