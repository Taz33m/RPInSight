import { BookOpen, GraduationCap, ParkingCircle, Utensils } from 'lucide-react'
import type { Category } from '@/lib/campus'

const icons = { study: BookOpen, dining: Utensils, lecture: GraduationCap, parking: ParkingCircle }

export function PlaceIcon({ category, size = 19 }: { category: Category; size?: number }) {
  const Icon = icons[category]
  return <Icon size={size} aria-hidden strokeWidth={2.25} />
}
