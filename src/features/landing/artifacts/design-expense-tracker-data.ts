import {
  Briefcase,
  Bus,
  Home,
  LayoutDashboard,
  MoreHorizontal,
  Music2,
  PieChart,
  Receipt,
  Settings,
  ShoppingBasket,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export interface DesignNavItem {
  readonly label: string
  readonly icon: LucideIcon
}

export const DESIGN_NAV_ITEMS: readonly DesignNavItem[] = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Transactions', icon: Receipt },
  { label: 'Insights', icon: PieChart },
  { label: 'Budgets', icon: Wallet },
  { label: 'Settings', icon: Settings },
]

export interface SpendingMonth {
  readonly label: string
  readonly amount: number
}

export const SPENDING_MONTHS: readonly SpendingMonth[] = [
  { label: 'Jan', amount: 1880 },
  { label: 'Feb', amount: 2140 },
  { label: 'Mar', amount: 1960 },
  { label: 'Apr', amount: 2310 },
  { label: 'May', amount: 2190 },
  { label: 'Jun', amount: 2540 },
  { label: 'Jul', amount: 2420 },
  { label: 'Aug', amount: 2685 },
]

export interface TransactionCategory {
  readonly id: string
  readonly label: string
  readonly icon: LucideIcon
  /** Monochromatic hex — distinct enough to read on both light and dark surfaces. */
  readonly color: string
  readonly share: number
  readonly amount: string
}

export const CATEGORY_HOUSING: TransactionCategory = {
  id: 'housing',
  label: 'Housing',
  icon: Home,
  color: '#4a4a4a',
  share: 38,
  amount: '$1,020.30',
}

export const CATEGORY_GROCERIES: TransactionCategory = {
  id: 'groceries',
  label: 'Groceries',
  icon: ShoppingBasket,
  color: '#6b6b6b',
  share: 19,
  amount: '$510.15',
}

export const CATEGORY_DINING: TransactionCategory = {
  id: 'dining',
  label: 'Dining',
  icon: Utensils,
  color: '#808080',
  share: 14,
  amount: '$375.90',
}

export const CATEGORY_TRANSPORT: TransactionCategory = {
  id: 'transport',
  label: 'Transport',
  icon: Bus,
  color: '#959595',
  share: 11,
  amount: '$295.35',
}

export const CATEGORY_SUBSCRIPTIONS: TransactionCategory = {
  id: 'subscriptions',
  label: 'Subscriptions',
  icon: Music2,
  color: '#a8a8a8',
  share: 9,
  amount: '$241.65',
}

export const CATEGORY_OTHER: TransactionCategory = {
  id: 'other',
  label: 'Other',
  icon: MoreHorizontal,
  color: '#b5b5b5',
  share: 9,
  amount: '$241.65',
}

export const CATEGORY_INCOME: TransactionCategory = {
  id: 'income',
  label: 'Income',
  icon: Briefcase,
  color: '#3a7a5e',
  share: 0,
  amount: '$0.00',
}

export const CATEGORY_BREAKDOWN: readonly TransactionCategory[] = [
  CATEGORY_HOUSING,
  CATEGORY_GROCERIES,
  CATEGORY_DINING,
  CATEGORY_TRANSPORT,
  CATEGORY_SUBSCRIPTIONS,
  CATEGORY_OTHER,
]

export interface FinancialRow {
  readonly id: string
  readonly merchant: string
  readonly meta: string
  readonly category: TransactionCategory
  readonly amount: string
  readonly positive?: boolean
}

export const RECENT_ACTIVITY: readonly FinancialRow[] = [
  {
    id: 'activity-rent',
    merchant: 'Maple Heights Rent',
    meta: 'Aug 1 · Housing',
    category: CATEGORY_HOUSING,
    amount: '-$1,020.00',
  },
  {
    id: 'activity-wholefoods',
    merchant: 'Whole Foods Market',
    meta: 'Aug 3 · Groceries',
    category: CATEGORY_GROCERIES,
    amount: '-$86.40',
  },
  {
    id: 'activity-freelance',
    merchant: 'Northline Studio',
    meta: 'Aug 5 · Income',
    category: CATEGORY_INCOME,
    amount: '+$2,400.00',
    positive: true,
  },
  {
    id: 'activity-coffee',
    merchant: 'Cedar & Stone Coffee',
    meta: 'Aug 5 · Dining',
    category: CATEGORY_DINING,
    amount: '-$12.80',
  },
]

export const TRANSACTION_ENTRIES: readonly FinancialRow[] = [
  {
    id: 'txn-freelance',
    merchant: 'Northline Studio',
    meta: 'Aug 5 · This week',
    category: CATEGORY_INCOME,
    amount: '+$2,400.00',
    positive: true,
  },
  {
    id: 'txn-coffee',
    merchant: 'Cedar & Stone Coffee',
    meta: 'Aug 5 · This week',
    category: CATEGORY_DINING,
    amount: '-$12.80',
  },
  {
    id: 'txn-wholefoods',
    merchant: 'Whole Foods Market',
    meta: 'Aug 3 · This week',
    category: CATEGORY_GROCERIES,
    amount: '-$86.40',
  },
  {
    id: 'txn-transit',
    merchant: 'City Transit Pass',
    meta: 'Aug 2 · This week',
    category: CATEGORY_TRANSPORT,
    amount: '-$74.00',
  },
  {
    id: 'txn-rent',
    merchant: 'Maple Heights Rent',
    meta: 'Aug 1 · This week',
    category: CATEGORY_HOUSING,
    amount: '-$1,020.00',
  },
  {
    id: 'txn-spotify',
    merchant: 'Spotify Premium',
    meta: 'Aug 1 · This week',
    category: CATEGORY_SUBSCRIPTIONS,
    amount: '-$11.99',
  },
]
