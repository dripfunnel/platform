import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { isApiError } from '@dripfunnel/mobile-shared/graphql'
import { useTheme } from '@dripfunnel/mobile-shared/theme'
import type { Account } from '../../api/account'
import { setBusiness, setContact, type Cart, type CartChange } from '../../api/cart'
import { useShop } from '../../api/ShopContext'
import { fetchStoreCountry } from '../../api/store'
import { t } from '../../messages'
import { compact, emailPattern, isPhone, type Problem } from '../account/validation'
import { errorKey } from '../common/errors'
import { Field } from '../common/fields'
import { Button } from '../common/ui'
import { useAction } from '../common/useAction'

type Props = { cart: Cart; account: Account | null; apply: (change: CartChange) => Promise<void>; next: () => void }

const gstinPattern = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
const gstinOf = (value: string) => value.trim().toUpperCase().replaceAll(/\s/g, '')

const message = (problem: Problem | undefined, invalid: 'form.invalidEmail' | 'form.invalidPhone' | 'checkout.contact.business.invalidTaxId') => (problem === 'required' ? t('form.required') : problem === 'invalid' ? t(invalid) : null)

/**
 * Email for the receipt and, optionally, a number for the person delivering: the cart's own, else the signed-in account's.
 * A store in India also takes a business's GSTIN for its GST invoice.
 */
export function ContactStep({ cart, account, apply, next }: Props) {
  const { client } = useShop()
  const { colors } = useTheme()
  const action = useAction()
  const [email, setEmail] = useState(cart.email || account?.email || '')
  const [phone, setPhone] = useState(cart.phone || account?.phone || '')
  const [problems, setProblems] = useState<{ email?: Problem; phone?: Problem; businessName?: Problem; taxId?: Problem }>({})
  const [country, setCountry] = useState<string | null>(null)
  const [businessOpen, setBusinessOpen] = useState(cart.business !== null)
  const [businessName, setBusinessName] = useState(cart.business?.name ?? '')
  const [taxId, setTaxId] = useState(cart.business?.taxId ?? '')

  useEffect(() => {
    let live = true
    void fetchStoreCountry(client)
      .catch(() => null)
      .then((found) => live && setCountry(found))
    return () => {
      live = false
    }
  }, [client])

  const save = async () => {
    const found: typeof problems = {}
    if (!email.trim()) found.email = 'required'
    else if (!emailPattern.test(email.trim())) found.email = 'invalid'
    if (phone.trim() && !isPhone(phone)) found.phone = 'invalid'
    const name = businessName.trim()
    const gstin = gstinOf(taxId)
    if (businessOpen && (name || gstin)) {
      if (!name) found.businessName = 'required'
      if (!gstin) found.taxId = 'required'
      else if (!gstinPattern.test(gstin)) found.taxId = 'invalid'
    }
    setProblems(found)
    if (Object.keys(found).length > 0) return
    const done = await action.run(async () => {
      const contact = await setContact(client, { email: email.trim(), phone: compact(phone) || null })
      if (!businessOpen) return { change: contact, refused: false }
      try {
        return { change: await setBusiness(client, gstin ? { name, taxId: gstin } : { name: null, taxId: null }), refused: false }
      } catch (failure) {
        if (isApiError(failure, 'INVALID_INPUT')) return { change: contact, refused: true }
        throw failure
      }
    })
    if (!done) return
    await apply(done.value.change)
    if (done.value.refused) return setProblems({ taxId: 'invalid' })
    next()
  }

  return (
    <View style={styles.step}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.heading }]}>
        {t('checkout.contact.title')}
      </Text>
      <Field label={t('checkout.contact.email')} value={email} onChangeText={setEmail} error={message(problems.email, 'form.invalidEmail')} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <Text style={{ color: colors.muted, fontSize: 13 }}>{t('checkout.contact.emailHelp')}</Text>
      <Field label={t('checkout.contact.phone')} dialCountry={country} value={phone} onChangeText={setPhone} error={message(problems.phone, 'form.invalidPhone')} optional autoComplete="tel" keyboardType="phone-pad" textContentType="telephoneNumber" />
      <Text style={{ color: colors.muted, fontSize: 13 }}>{t('checkout.contact.phoneHelp')}</Text>
      {(country === 'IN' || cart.business) && !businessOpen ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: false }} onPress={() => setBusinessOpen(true)} style={styles.link}>
          <Text style={{ color: colors.link, fontWeight: '700' }}>{t('checkout.contact.business.open')}</Text>
        </Pressable>
      ) : null}
      {businessOpen ? (
        <>
          <Field label={t('checkout.contact.business.name')} value={businessName} onChangeText={setBusinessName} error={problems.businessName ? t('form.required') : null} autoComplete="organization" textContentType="organizationName" />
          <Field label={t('checkout.contact.business.taxId')} value={taxId} onChangeText={(value) => setTaxId(value.toUpperCase())} error={message(problems.taxId, 'checkout.contact.business.invalidTaxId')} autoCapitalize="characters" maxLength={15} />
        </>
      ) : null}
      {action.error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 14 }}>
          {t(errorKey(action.error))}
        </Text>
      ) : null}
      <Button saves label={t('checkout.continue')} busy={action.busy} onPress={() => void save()} />
    </View>
  )
}

const styles = StyleSheet.create({
  step: { gap: 12 },
  title: { fontSize: 20, fontWeight: '800' },
  link: { paddingVertical: 6 },
})
