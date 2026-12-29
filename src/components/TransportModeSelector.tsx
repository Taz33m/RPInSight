import { Car, Bike, Footprints } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Mode } from '@/lib/geo'

interface TransportModeSelectorProps {
  selectedMode: Mode
  onModeChange: (mode: Mode) => void
}

const options = [
  ['walking', 'Walk', Footprints],
  ['cycling', 'Bike', Bike],
  ['driving', 'Drive', Car],
] as const

export default function TransportModeSelector({ selectedMode, onModeChange }: TransportModeSelectorProps) {
  return (
    <div className="travel-modes flex gap-2" role="group" aria-label="Travel mode">
      {options.map(([mode, label, Icon]) => (
        <Button
          key={mode}
          size="sm"
          variant="outline"
          aria-pressed={selectedMode === mode}
          onClick={() => onModeChange(mode)}
        >
          <Icon className="mr-1 h-4 w-4" aria-hidden />
          {label}
        </Button>
      ))}
    </div>
  )
}
