const sale = (name: string): string => name.replace(/^(\w+)$/, 'Now $499')

export const Bad = ({ name }: { name: string }) => <p>{sale(name)}</p>
