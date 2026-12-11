import { useMemo, useState } from 'react'
import { BadgeCheck, ChevronsUpDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { researchOf } from '@/mocks/catalog'
import { PRODUCT_TYPE_LABEL, type Product, type ProductType } from '@/types/product'

const TYPE_ORDER: ProductType[] = ['mf', 'sif', 'pms', 'private', 'cat3']

/**
 * Search every product an RM can invest in: all mutual funds in the market
 * and Billions' SIFs, PMS and AIFs. Billions picks come first in each group.
 */
export function ProductPicker({
  products,
  value,
  onChange,
  placeholder = 'Search funds and strategies',
  className,
  ariaLabel = 'Product',
}: {
  products: Product[]
  value?: string
  onChange: (id: string) => void
  placeholder?: string
  className?: string
  ariaLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const picked = products.find((p) => p.id === value)
  const isPick = (p: Product) => !!researchOf(p.id)?.recommended

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const match = (p: Product) => !needle || `${p.name} ${p.house} ${p.category}`.toLowerCase().includes(needle)
    return TYPE_ORDER.map((t) => {
      const list = products.filter((p) => p.type === t && match(p))
      // Picks first, then by research rank, then name
      list.sort((a, b) => Number(isPick(b)) - Number(isPick(a)) || (researchOf(a.id)?.rank ?? 99) - (researchOf(b.id)?.rank ?? 99) || a.name.localeCompare(b.name))
      return { t, total: list.length, list: list.slice(0, needle ? 60 : 25) }
    }).filter((g) => g.total > 0)
  }, [products, q])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" role="combobox" aria-expanded={open} aria-label={ariaLabel} className={cn('w-full justify-between font-normal', className)}>
          <span className={cn('truncate', !picked && 'text-muted-foreground')}>{picked ? picked.name : placeholder}</span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-80 p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput value={q} onValueChange={setQ} placeholder="Name, fund house or category" />
          <CommandList className="max-h-80">
            <CommandEmpty>Nothing matches. Try a fund house or category.</CommandEmpty>
            {groups.map((g) => (
              <CommandGroup key={g.t} heading={`${PRODUCT_TYPE_LABEL[g.t].long}${g.total > g.list.length ? ` · showing ${g.list.length} of ${g.total}, search to narrow` : ''}`}>
                {g.list.map((p) => (
                  <CommandItem
                    key={p.id}
                    value={p.id}
                    onSelect={() => {
                      onChange(p.id)
                      setOpen(false)
                      setQ('')
                    }}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{p.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {p.category} · {p.house}
                      </span>
                    </span>
                    {isPick(p) && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-100 px-1.5 py-px text-xs text-brand-800">
                        <BadgeCheck className="size-3" />
                        Pick
                      </span>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
