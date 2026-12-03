import { Footprints, Truck } from 'lucide-react'

const steps = [
  { key: 'fit', icon: Footprints, title: 'Measured for your feet' },
  { key: 'ship', icon: Truck, title: 'Delivered to your door' },
]

export const Steps = () => (
  <ol className="flex gap-6">
    {steps.map(({ key, icon: Icon, title }) => (
      <li key={key} className="flex items-center gap-2">
        <Icon aria-hidden className="size-5" strokeWidth={1.75} /> {title}
      </li>
    ))}
  </ol>
)
