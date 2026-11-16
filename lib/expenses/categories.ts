/** Expense and income categories, and the words that point to each one (English, Tanglish, Tamil). */

export const EXPENSE_CATEGORIES = [
  'Food',
  'Groceries',
  'Transport',
  'Bills',
  'Rent',
  'Shopping',
  'Health',
  'Education',
  'Entertainment',
  'Home',
  'Loan/EMI',
  'Gifts',
  'Other',
] as const;
export const INCOME_CATEGORIES = ['Salary', 'Refund', 'Gift received', 'Other income'] as const;
export const CATEGORIES = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type IncomeCategory = (typeof INCOME_CATEGORIES)[number];
export type Category = (typeof CATEGORIES)[number];
export type EntryKind = 'expense' | 'income';

const EXPENSE_WORDS: Record<Exclude<ExpenseCategory, 'Other'>, string[]> = {
  Food: ['tea', 'chai', 'coffee', 'snack', 'snacks', 'lunch', 'dinner', 'breakfast', 'tiffin', 'meal', 'meals', 'hotel', 'restaurant', 'biryani', 'parotta', 'porotta', 'dosa', 'idli', 'vada', 'pongal', 'juice', 'swiggy', 'zomato', 'pizza', 'burger', 'bakery', 'cake', 'sweets', 'ice cream', 'icecream', 'shawarma', 'chicken', 'mutton', 'fish fry', 'food', 'canteen', 'mess', 'டீ', 'காபி', 'சாப்பாடு', 'உணவு', 'பிரியாணி'],
  Groceries: ['rice', 'dal', 'oil', 'milk', 'curd', 'ghee', 'butter', 'vegetable', 'vegetables', 'veg', 'veggies', 'onion', 'tomato', 'potato', 'sugar', 'atta', 'maida', 'rava', 'salt', 'masala', 'egg', 'eggs', 'bread', 'fruit', 'fruits', 'banana', 'grocery', 'groceries', 'provision', 'provisions', 'supermarket', 'super market', 'stores', 'departmental', 'mart', 'dmart', 'd-mart', 'bigbasket', 'blinkit', 'zepto', 'instamart', 'more store', 'reliance fresh', 'kirana', 'soap', 'shampoo', 'detergent', 'toothpaste', 'paal', 'arisi', 'paruppu', 'ennai', 'kaikari', 'காய்கறி', 'பால்', 'அரிசி', 'மளிகை'],
  Transport: ['petrol', 'diesel', 'fuel', 'cng', 'bus', 'auto', 'cab', 'taxi', 'uber', 'ola', 'rapido', 'metro', 'train', 'railway', 'irctc', 'flight', 'ticket', 'toll', 'fastag', 'parking', 'bike service', 'car service', 'puncture', 'பெட்ரோல்', 'பஸ்', 'ஆட்டோ'],
  Bills: ['electricity', 'eb bill', 'eb', 'current bill', 'power bill', 'water bill', 'gas', 'cylinder', 'lpg', 'recharge', 'mobile', 'postpaid', 'prepaid', 'wifi', 'wi-fi', 'internet', 'broadband', 'dth', 'jio', 'airtel', 'bsnl', 'vi recharge', 'bill payment', 'கரண்ட்', 'ரீசார்ஜ்'],
  Rent: ['rent', 'house rent', 'room rent', 'pg', 'hostel', 'advance', 'வாடகை'],
  Shopping: ['amazon', 'flipkart', 'myntra', 'meesho', 'ajio', 'clothes', 'dress', 'shirt', 'pant', 'pants', 'saree', 'chudi', 'shoes', 'slippers', 'chappal', 'bag', 'watch', 'phone case', 'shopping', 'mall', 'jewel', 'jewellery', 'gold', 'ஆடை', 'துணி'],
  Health: ['medicine', 'medicines', 'tablet', 'tablets', 'doctor', 'hospital', 'clinic', 'pharmacy', 'medical', 'apollo', 'lab', 'scan', 'test', 'dentist', 'checkup', 'gym', 'மருந்து', 'மருத்துவம்', 'டாக்டர்'],
  Education: ['school', 'fees', 'fee', 'college', 'tuition', 'books', 'book', 'notebook', 'stationery', 'course', 'exam', 'uniform', 'பள்ளி', 'கல்லூரி', 'கட்டணம்'],
  Entertainment: ['movie', 'cinema', 'theatre', 'theater', 'netflix', 'prime', 'hotstar', 'spotify', 'youtube premium', 'game', 'games', 'outing', 'trip', 'tour', 'park', 'சினிமா', 'படம்'],
  Home: ['repair', 'plumber', 'electrician', 'carpenter', 'furniture', 'maid', 'servant', 'cleaning', 'paint', 'hardware', 'bulb', 'fan', 'mixie', 'appliance', 'பழுது'],
  'Loan/EMI': ['emi', 'loan', 'interest paid', 'credit card bill', 'card bill', 'premium', 'insurance', 'lic', 'chit', 'சீட்டு', 'கடன்'],
  Gifts: ['gift', 'moi', 'donation', 'temple', 'church', 'mosque', 'offering', 'hundi', 'birthday', 'function', 'wedding gift', 'மொய்', 'கோயில்', 'பரிசு'],
};

/** Words that mean money came in (a credit) */
export const INCOME_WORDS = ['credit', 'credited', 'cr', 'received', 'recieved', 'got', 'salary', 'sal', 'refund', 'refunded', 'cashback', 'income', 'bonus', 'incentive', 'interest received', 'returned', 'paid me', 'gave me', 'sent me', 'deposit', 'deposited', 'commission', 'வரவு', 'சம்பளம்', 'கிடைத்தது'];

const INCOME_CATEGORY_WORDS: Record<Exclude<IncomeCategory, 'Other income'>, string[]> = {
  Salary: ['salary', 'sal', 'wages', 'stipend', 'incentive', 'bonus', 'சம்பளம்'],
  Refund: ['refund', 'refunded', 'cashback', 'returned', 'reversal'],
  'Gift received': ['gift', 'moi', 'birthday', 'பரிசு', 'மொய்'],
};

function hasWord(text: string, word: string) {
  // Tamil script has no \b word boundaries in JS regex, so match it as a plain substring.
  if (/[஀-௿]/.test(word)) return text.includes(word);
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`).test(text);
}

export function guessCategory(text: string, kind: EntryKind): Category {
  const t = text.toLowerCase();
  if (kind === 'income') {
    for (const [cat, words] of Object.entries(INCOME_CATEGORY_WORDS)) if (words.some((w) => hasWord(t, w))) return cat as Category;
    return 'Other income';
  }
  // Longer phrases first, so "credit card bill" wins over "bill"
  let best: { cat: Category; len: number } | null = null;
  for (const [cat, words] of Object.entries(EXPENSE_WORDS)) {
    for (const w of words) if (hasWord(t, w) && (!best || w.length > best.len)) best = { cat: cat as Category, len: w.length };
  }
  return best ? best.cat : 'Other';
}

export function isIncomeText(text: string) {
  const t = text.toLowerCase();
  if (/^\s*\+/.test(t)) return true;
  // "credit card" is spending, not money received
  const cleaned = t.replace(/credit\s*card/g, ' ');
  return INCOME_WORDS.some((w) => hasWord(cleaned, w));
}

export function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value);
}
export function kindOfCategory(category: Category): EntryKind {
  return (INCOME_CATEGORIES as readonly string[]).includes(category) ? 'income' : 'expense';
}
