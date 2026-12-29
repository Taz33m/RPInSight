import Image from 'next/image'
import { asset } from '@/lib/assets'

type PuckmanAvatarProps = {
  state: 'STANDARD' | 'HAPPY' | 'IDEA' | 'CONFUSED'
  onClick: () => void
}

export default function PuckmanAvatar({ state, onClick }: PuckmanAvatarProps) {
  return (
    <button
      className="puckman mb-4 transition-transform hover:scale-105"
      type="button"
      aria-label="Focus campus search"
      onClick={onClick}
    >
      <Image
        src={asset(`/${state}.png`)}
        alt="Campus search assistant"
        width={150}
        height={150}
        priority
        className="drop-shadow-lg"
      />
    </button>
  )
}
