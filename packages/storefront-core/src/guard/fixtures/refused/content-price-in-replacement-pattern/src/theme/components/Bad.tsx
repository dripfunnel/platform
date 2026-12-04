const sale = (name: string): string => name.replace(/^(.*)$/, '$1 now ₹999')

export const Bad = ({ name }: { name: string }) => <p>{sale(name)}</p>
