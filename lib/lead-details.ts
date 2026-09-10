import { z } from 'zod';

// DOB is a calendar date, never an instant or a stored age.
export function todayInIndia(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function ageFromDob(
  dob: string | null | undefined,
  today = todayInIndia(),
): number | null {
  if (!dob || !z.iso.date().safeParse(dob).success || dob > today) return null;
  const age = Number(today.slice(0, 4)) - Number(dob.slice(0, 4));
  return age - (today.slice(5) < dob.slice(5) ? 1 : 0);
}

const emptyToNull = (value: unknown) =>
  value == null || (typeof value === 'string' && !value.trim()) ? null : value;
const optionalText = z.preprocess(
  emptyToNull,
  z.string().trim().max(5000).nullable(),
);
export const optionalLeadSchema = z.object({
  date_of_birth: z.preprocess(
    emptyToNull,
    z.iso
      .date()
      .refine(
        (value) => value <= todayInIndia(),
        'Date of birth cannot be in the future.',
      )
      .nullable(),
  ),
  address: optionalText,
  occupation: optionalText,
  family_size: z.preprocess(
    emptyToNull,
    z
      .union([z.string().trim().regex(/^\d+$/).transform(Number), z.number()])
      .pipe(z.number().int().positive().max(2147483647))
      .nullable(),
  ),
  monthly_income: z.preprocess(
    emptyToNull,
    z
      .union([
        z
          .string()
          .trim()
          .regex(/^\d+(\.\d{1,2})?$/)
          .transform(Number),
        z.number(),
      ])
      .pipe(
        z
          .number()
          .nonnegative()
          .max(999999999999.99)
          .refine(
            (value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.01,
            'Use at most two decimal places.',
          ),
      )
      .nullable(),
  ),
  previous_lic_policies: optionalText,
  other_policies: optionalText,
});

export function optionalLeadFormValues(form: FormData) {
  return Object.fromEntries(
    Object.keys(optionalLeadSchema.shape).map((key) => [key, form.get(key)]),
  );
}

export function optionalLeadValues(value: z.infer<typeof optionalLeadSchema>) {
  return {
    date_of_birth: value.date_of_birth,
    address: value.address,
    occupation: value.occupation,
    family_size: value.family_size,
    monthly_income: value.monthly_income,
    previous_lic_policies: value.previous_lic_policies,
    other_policies: value.other_policies,
  };
}
