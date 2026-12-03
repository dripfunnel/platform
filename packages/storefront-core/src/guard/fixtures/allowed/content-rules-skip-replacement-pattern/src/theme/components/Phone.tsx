const shownPhone = (phone: string): string => phone.replace(/^\+?91\s?(\d{5})\s?(\d{5})$/, '+91 $1 $2')

export const Phone = ({ phone }: { phone: string }) => <p>{shownPhone(phone)}</p>
