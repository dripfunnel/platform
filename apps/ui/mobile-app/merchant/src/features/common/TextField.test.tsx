import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { Text, TextInput } from 'react-native'
import { TextField } from './TextField'

// The first render of a file pays for loading the native-component mocks (see controls.test.tsx).
jest.setTimeout(120_000)

const draw = async (value: string, onChangeText: (value: string) => void) => {
  let renderer: ReactTestRenderer | undefined
  await act(async () => {
    renderer = create(<TextField label="Mobile number" value={value} onChangeText={onChangeText} dialCountry="IN" />)
  })
  if (!renderer) throw new Error('not rendered')
  return renderer
}
const texts = (renderer: ReactTestRenderer) => renderer.root.findAllByType(Text).map((node) => node.props.children as unknown)

describe('a phone TextField with the store’s country', () => {
  it('shows the flag and code in front of the number, and gives back E.164', async () => {
    const onChange = jest.fn()
    const renderer = await draw('+919845011234', onChange)
    expect(texts(renderer)).toContain('🇮🇳 +91')
    const input = renderer.root.findByType(TextInput)
    expect(input.props.value).toBe('9845011234')
    act(() => input.props.onChangeText('98450 11235'))
    expect(onChange).toHaveBeenLastCalledWith('+919845011235')
  })

  it('shows a number with another code whole, without the box', async () => {
    const renderer = await draw('+447946095800', jest.fn())
    expect(texts(renderer)).not.toContain('🇮🇳 +91')
    expect(renderer.root.findByType(TextInput).props.value).toBe('+447946095800')
  })
})
