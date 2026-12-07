import { useState } from 'react'
import { Plus } from 'lucide-react'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { PRODUCT_TYPE_LABEL, type Product, type ProductType } from '@/types/product'

const TYPE_ORDER: ProductType[] = ['mf', 'sif', 'pms', 'cat3', 'private']

/** Search box for adding a product. Once one product is picked, only that type can be added. */
export function ProductPicker({
  products,
  lockedType,
  excludeIds,
  onPick,
  disabled,
}: {
  products: Product[]
  lockedType: ProductType | null
  excludeIds: string[]
  onPick: (p: Product) => void
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const pool = products.filter((p) => !excludeIds.includes(p.id) && (!lockedType || p.type === lockedType))
  const groups = lockedType
    ? [...new Set(pool.map((p) => p.category))].map((cat) => ({ key: cat, label: cat, items: pool.filter((p) => p.category === cat) }))
    : TYPE_ORDER.map((t) => ({
        key: t,
        label: PRODUCT_TYPE_LABEL[t].long,
        items: pool.filter((p) => p.type === t),
      })).filter((g) => g.items.length > 0)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className="flex min-h-36 w-full flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-card p-4 text-sm text-muted-foreground transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-800 disabled:pointer-events-none disabled:opacity-50"
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-brand-100 text-brand-800">
            <Plus className="size-4" />
          </span>
          <span className="font-medium">Add a product</span>
          <span className="text-xs">
            {lockedType ? `Only ${PRODUCT_TYPE_LABEL[lockedType].plural} can be added` : 'Search by name, fund house or category'}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-0" align="start">
        <Command>
          <CommandInput placeholder={lockedType ? `Search ${PRODUCT_TYPE_LABEL[lockedType].plural}` : 'Search products'} />
          <CommandList className="max-h-80">
            <CommandEmpty>No matching products.</CommandEmpty>
            {groups.map((g) => (
              <CommandGroup key={g.key} heading={g.label}>
                {g.items.map((p) => (
                  <CommandItem
                    key={p.id}
                    value={`${p.name} ${p.house} ${p.category}`}
                    onSelect={() => {
                      onPick(p)
                      setOpen(false)
                    }}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm">{p.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {p.house} · {p.category}
                      </p>
                    </div>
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
