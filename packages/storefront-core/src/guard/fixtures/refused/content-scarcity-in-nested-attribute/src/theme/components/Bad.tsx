export const Bad = ({ keys }: { keys: readonly string[] }) => (
  <ul className="absolute top-0 left-0">
    {keys.map((key) => (
      <li key={key} className="basis-1/2 sm:basis-1/3" title="Only 2 left" />
    ))}
  </ul>
)
