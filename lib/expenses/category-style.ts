import type { Category } from './categories.ts';

/** An icon and soft colour for each category, so items can be recognised at a glance. */
export const CATEGORY_STYLE: Record<Category, { icon: string; bg: string; text: string; bar: string }> = {
  Food: { icon: '🍛', bg: 'bg-orange-100', text: 'text-orange-800', bar: 'bg-orange-400' },
  Groceries: { icon: '🛒', bg: 'bg-lime-100', text: 'text-lime-800', bar: 'bg-lime-500' },
  Transport: { icon: '⛽', bg: 'bg-sky-100', text: 'text-sky-800', bar: 'bg-sky-500' },
  Bills: { icon: '💡', bg: 'bg-amber-100', text: 'text-amber-800', bar: 'bg-amber-400' },
  Rent: { icon: '🏠', bg: 'bg-violet-100', text: 'text-violet-800', bar: 'bg-violet-500' },
  Shopping: { icon: '🛍️', bg: 'bg-pink-100', text: 'text-pink-800', bar: 'bg-pink-500' },
  Health: { icon: '💊', bg: 'bg-rose-100', text: 'text-rose-800', bar: 'bg-rose-500' },
  Education: { icon: '📚', bg: 'bg-indigo-100', text: 'text-indigo-800', bar: 'bg-indigo-500' },
  Entertainment: { icon: '🎬', bg: 'bg-fuchsia-100', text: 'text-fuchsia-800', bar: 'bg-fuchsia-500' },
  Home: { icon: '🔧', bg: 'bg-stone-200', text: 'text-stone-800', bar: 'bg-stone-500' },
  'Loan/EMI': { icon: '🏦', bg: 'bg-slate-200', text: 'text-slate-800', bar: 'bg-slate-500' },
  Gifts: { icon: '🎁', bg: 'bg-red-100', text: 'text-red-800', bar: 'bg-red-400' },
  Other: { icon: '🧾', bg: 'bg-gray-100', text: 'text-gray-700', bar: 'bg-gray-400' },
  Salary: { icon: '💼', bg: 'bg-emerald-100', text: 'text-emerald-800', bar: 'bg-emerald-500' },
  Refund: { icon: '↩️', bg: 'bg-teal-100', text: 'text-teal-800', bar: 'bg-teal-500' },
  'Gift received': { icon: '🎉', bg: 'bg-emerald-100', text: 'text-emerald-800', bar: 'bg-emerald-500' },
  'Other income': { icon: '💰', bg: 'bg-emerald-100', text: 'text-emerald-800', bar: 'bg-emerald-500' },
};
