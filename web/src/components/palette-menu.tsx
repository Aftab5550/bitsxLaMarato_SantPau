import { Check } from 'lucide-react'
import { DropdownMenu as Menu } from 'radix-ui'
import type { ReactNode } from 'react'
import { PALETTES, setPalette, usePalette, type PaletteId } from '@/lib/palette'
import { cn } from '@/lib/utils'

/**
 * Colors de l'aplicació, per a persones amb daltonisme. `children` és el botó que obre el menú.
 * No es tanca en triar: així es comparen les paletes veient la pantalla al darrere.
 */
export function PaletteMenu({ large = false, side, children }: {
  /** Lletra i files grosses, per a l'app del pacient. */
  large?: boolean
  side?: 'top' | 'bottom'
  children: ReactNode
}) {
  const palette = usePalette()
  return (
    <Menu.Root>
      <Menu.Trigger asChild>{children}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align={large ? 'end' : 'start'}
          side={side}
          sideOffset={6}
          collisionPadding={16}
          className={cn(
            'z-50 max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto rounded-panel border border-line-strong bg-surface p-2 shadow-lg',
            large ? 'w-88 max-w-[calc(100vw-2rem)] text-portal' : 'w-80 text-body',
          )}
        >
          <Menu.Label className={cn('px-3 py-1 font-semibold', !large && 'text-item')}>Colors per a daltonisme</Menu.Label>
          <Menu.RadioGroup value={palette} onValueChange={(value) => setPalette(value as PaletteId)}>
            {PALETTES.map(({ id, name, detail }) => (
              <Menu.RadioItem
                key={id}
                value={id}
                onSelect={(event) => event.preventDefault()}
                className={cn(
                  'relative cursor-pointer rounded-control pr-3 outline-none select-none data-highlighted:bg-page data-highlighted:ring-2 data-highlighted:ring-brand-action data-highlighted:ring-inset data-[state=checked]:bg-brand-soft',
                  large ? 'min-h-14 py-2.5 pl-12' : 'py-1.5 pl-9',
                )}
              >
                <Menu.ItemIndicator className={cn('absolute', large ? 'top-3 left-3' : 'top-2 left-2.5')}>
                  <Check className={large ? 'size-6' : 'size-4'} strokeWidth={3} aria-hidden />
                </Menu.ItemIndicator>
                <span className="block font-semibold">{name}</span>
                <span className={cn('block leading-snug text-ink-soft', large ? 'text-base' : 'text-small')}>{detail}</span>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}
