import Campus from '@/components/Campus'

export const dynamic = 'force-dynamic'

export default function Home() {
  return (
    <Campus
      assistant={Boolean(process.env.OPENAI_API_KEY)}
      routing={Boolean(process.env.MAPBOX_TOKEN || process.env.NEXT_PUBLIC_MAPBOX_TOKEN)}
    />
  )
}
