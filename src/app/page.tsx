import { connection } from 'next/server'
import Campus from '@/components/Campus'

export default async function Home() {
  if (process.env.NEXT_PUBLIC_RPINSIGHT_PAGES === '1') {
    return <Campus assistant={false} routing={false} />
  }

  // The full app must read optional provider settings at request time.
  await connection()
  return (
    <Campus
      assistant={Boolean(process.env.OPENAI_API_KEY)}
      routing={Boolean(process.env.MAPBOX_TOKEN || process.env.NEXT_PUBLIC_MAPBOX_TOKEN)}
    />
  )
}
