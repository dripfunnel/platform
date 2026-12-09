import { StyleSheet, Text } from 'react-native'
import { useTheme } from '../theme'

/** The fixed country code in front of a phone number (🇮🇳 +91). */
export function DialCode({ code }: { code: string }) {
  const { colors } = useTheme()
  return (
    <Text style={[styles.code, { color: colors.text }]}>
      {code}
    </Text>
  )
}

const styles = StyleSheet.create({ code: { fontSize: 16, fontWeight: '600', paddingRight: 8 } })
