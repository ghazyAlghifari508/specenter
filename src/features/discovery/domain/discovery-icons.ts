import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  ChartPie,
  ClipboardList,
  Clock,
  CreditCard,
  FileDown,
  FileUp,
  Files,
  Flag,
  Layers,
  MapPin,
  Package,
  Plug,
  Repeat,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Users,
  Wallet,
  Workflow,
  type LucideIcon,
} from 'lucide-react'
import type { DiscoveryQuestion } from '@/schemas/discovery'

/** Contextual, unframed icons for the approved Discovery review cards. */
export function getDiscoveryQuestionIcon(question: DiscoveryQuestion): LucideIcon {
  const topic = `${question.id} ${question.sectionTitle} ${question.prompt}`.toLowerCase()

  if (question.id === 'BL01' || /target users|staff selection|seller model/.test(topic)) {
    return Users
  }
  if (question.id === 'BL02' || /current workflow|existing problems|manual process/.test(topic)) {
    return Workflow
  }
  if (question.id === 'BL03' || /product goals|main outcome|primary focus/.test(topic)) {
    return Target
  }
  if (question.id === 'BL04' || /essential capabilities|core features|capabilities/.test(topic)) {
    return Layers
  }
  if (
    question.id === 'BL05' ||
    /first version priorities|release priorities|what matters most/.test(topic)
  ) {
    return Flag
  }
  if (question.id === 'BL06' || /constraints|exceptions|additional requirements/.test(topic)) {
    return SlidersHorizontal
  }
  if (/privacy|permission|access control|authentication|security|accounts? only/.test(topic)) {
    return ShieldCheck
  }
  if (/notification|reminder|alert/.test(topic)) {
    return Bell
  }
  if (/recurring|repeat/.test(topic)) {
    return Repeat
  }
  if (/payment|deposit|checkout/.test(topic)) {
    return CreditCard
  }
  if (/inventory|stock|warehouse/.test(topic)) {
    return Package
  }
  if (/integration|external services/.test(topic)) {
    return Plug
  }
  if (/data import|import|upload/.test(topic)) {
    return FileUp
  }
  if (/data export|export|download/.test(topic)) {
    return FileDown
  }
  if (/report|analytics|progress summary/.test(topic)) {
    return BarChart3
  }
  if (/budget|spending limit/.test(topic)) {
    return ChartPie
  }
  if (/financial records|transaction|income|expense/.test(topic)) {
    return Wallet
  }
  if (/lesson|course|learning|content management/.test(topic)) {
    return BookOpen
  }
  if (/content|document|file/.test(topic)) {
    return Files
  }
  if (/location|address|geographic/.test(topic)) {
    return MapPin
  }
  if (/duration|time zone|working hours|time slot/.test(topic)) {
    return Clock
  }
  if (/appointment|booking|reservation|schedule|availability|cancellation/.test(topic)) {
    return CalendarDays
  }
  if (/workflow|task|status|process|milestone/.test(topic)) {
    return Workflow
  }
  return ClipboardList
}
