'use client'

import { useStorefront } from '../../platform/store/context'
import type { ProductPage } from '../../products/product'

// A product's options as buttons (storefront DESIGN §6, #1360): a value out of stock with the other choices made stays
// focusable and announced, but can't be chosen. Core draws the behaviour and words; the theme gives each part its class.

/** The class each part takes; a value out of stock also carries `aria-disabled` for a theme's styles to use. */
export type OptionPickerClasses = Partial<Record<'root' | 'option' | 'name' | 'values' | 'value' | 'valueOn' | 'valueName' | 'valueNote', string>>

export type OptionPickerProps = {
  /** `useProduct()`; draws nothing for a product without options. */
  page: Pick<ProductPage, 'options' | 'choose'>
  classes?: OptionPickerClasses
}

export const OptionPicker = ({ page, classes = {} }: OptionPickerProps) => {
  const { t } = useStorefront()
  if (!page.options.length) return null
  return (
    <div className={classes.root}>
      {page.options.map((option) => (
        <div key={option.id} role="group" aria-label={option.name} className={classes.option}>
          <p className={classes.name}>{option.name}</p>
          <div className={classes.values}>
            {option.values.map((value) => (
              <button
                key={value.id}
                type="button"
                aria-pressed={value.selected}
                aria-disabled={value.available ? undefined : true}
                aria-label={value.available ? value.name : t('options.unavailable', { value: value.name })}
                className={value.selected ? classes.valueOn : classes.value}
                onClick={() => {
                  if (value.available) page.choose(option.id, value.id)
                }}
              >
                <span className={classes.valueName}>{value.name}</span>
                {value.available ? null : (
                  <span className={classes.valueNote} aria-hidden="true">
                    {t('options.outOfStock')}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
