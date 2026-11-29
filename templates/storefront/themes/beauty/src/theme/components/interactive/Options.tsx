'use client'

import { OptionPicker, type ProductPage } from '@dripfunnel/storefront-core/theme'
import { product as styles } from '../styles/product'

// Core's picker (#1360): a value out of stock with the other choices made carries `aria-disabled`, which the classes style.
export const Options = ({ page }: { page: ProductPage }) => (
  <OptionPicker
    page={page}
    classes={{ root: styles.options, option: styles.option, name: styles.optionName, values: styles.values, value: styles.value, valueOn: styles.valueOn, valueName: styles.valueName, valueNote: styles.valueNote }}
  />
)
