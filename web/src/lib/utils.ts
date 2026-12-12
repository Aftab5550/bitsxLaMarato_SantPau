import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Sense això, tailwind-merge confon els estils de text propis (text-small) amb colors.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['screen', 'section', 'item', 'body', 'small', 'mini', 'figure'] }],
      rounded: [{ rounded: ['block', 'control', 'panel'] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
