'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireAdvisor } from '@/lib/auth';
import { getLeadEntitlement } from '@/lib/entitlements';
import { dateTimeFormatter, parseFollowUpInput } from '@/lib/formatters';
import { leadStages } from '@/lib/supabase/types';
import {
  optionalLeadSchema,
  optionalLeadFormValues,
  optionalLeadValues,
} from '@/lib/lead-details';
export type LeadActionState = { error?: string; code?: 'LEAD_QUOTA_REACHED' };
const leadSchema = optionalLeadSchema.extend({
  name: z.string().trim().min(2).max(120),
  phone: z
    .string()
    .trim()
    .min(7)
    .max(24)
    .regex(/^[+()\-\s\d]+$/),
  stage: z.enum(leadStages),
  nextFollowUp: z
    .string()
    .optional()
    .transform((value) => (value ? parseFollowUpInput(value) : null))
    .refine(
      (value) => value === null || !Number.isNaN(value.getTime()),
      'Invalid follow-up date',
    ),
  notes: z.string().trim().max(5000),
});
export async function createLead(
  _state: LeadActionState,
  formData: FormData,
): Promise<LeadActionState> {
  const parsed = leadSchema.safeParse({
    ...optionalLeadFormValues(formData),
    name: formData.get('name'),
    phone: formData.get('phone'),
    stage: formData.get('stage'),
    nextFollowUp: formData.get('nextFollowUp'),
    notes: formData.get('notes') ?? '',
  });
  if (!parsed.success)
    return {
      error:
        'Review the lead details, dates, and numeric values. Family size must be a positive whole number; income must be a nonnegative INR amount with at most two decimal places.',
    };
  const { supabase, user } = await requireAdvisor();
  const entitlement = await getLeadEntitlement(supabase, user.id);
  if (entitlement.quotaReached)
    return {
      code: 'LEAD_QUOTA_REACHED',
      error: "You've used all 10 free leads.",
    };
  const { data: lead, error } = await supabase
    .from('leads')
    .insert({
      advisor_id: user.id,
      name: parsed.data.name,
      phone: parsed.data.phone,
      stage: parsed.data.stage,
      next_follow_up: parsed.data.nextFollowUp?.toISOString() ?? null,
      notes: parsed.data.notes,
      ...optionalLeadValues(parsed.data),
    })
    .select('id')
    .single();
  if (error?.message.includes('APTIWISE_FREE_LEAD_LIMIT'))
    return {
      code: 'LEAD_QUOTA_REACHED',
      error: "You've used all 10 free leads.",
    };
  if (error || !lead)
    return {
      error:
        'The lead could not be saved. Confirm the Supabase migration has been applied.',
    };
  await supabase.from('activities').insert({
    lead_id: lead.id,
    advisor_id: user.id,
    activity_type: 'LEAD_CREATED',
    note: 'Lead created',
  });
  revalidatePath('/dashboard');
  revalidatePath('/leads');
  revalidatePath('/follow-ups');
  redirect(`/leads/${lead.id}`);
}
export async function deleteLead(formData: FormData) {
  const id = z.uuid().safeParse(formData.get('id'));
  if (!id.success) return;
  const { supabase, user } = await requireAdvisor();
  await supabase
    .from('leads')
    .delete()
    .eq('id', id.data)
    .eq('advisor_id', user.id);
  revalidatePath('/dashboard');
  revalidatePath('/leads');
  revalidatePath('/follow-ups');
  redirect('/leads');
}

const updateLeadSchema = leadSchema.extend({ id: z.uuid() });
export async function updateLead(
  _state: LeadActionState,
  formData: FormData,
): Promise<LeadActionState & { success?: string }> {
  const parsed = updateLeadSchema.safeParse({
    ...optionalLeadFormValues(formData),
    id: formData.get('id'),
    name: formData.get('name'),
    phone: formData.get('phone'),
    stage: formData.get('stage'),
    nextFollowUp: formData.get('nextFollowUp'),
    notes: formData.get('notes') ?? '',
  });
  if (!parsed.success)
    return { error: 'Review the lead details and try again.' };
  const { supabase, user } = await requireAdvisor();
  const { data: existing } = await supabase
    .from('leads')
    .select('*')
    .eq('id', parsed.data.id)
    .eq('advisor_id', user.id)
    .maybeSingle();
  if (!existing) return { error: 'Lead not found.' };
  const nextFollowUp = parsed.data.nextFollowUp?.toISOString() ?? null;
  const { error } = await supabase
    .from('leads')
    .update({
      advisor_id: user.id,
      name: parsed.data.name,
      phone: parsed.data.phone,
      stage: parsed.data.stage,
      next_follow_up: nextFollowUp,
      notes: parsed.data.notes,
      ...optionalLeadValues(parsed.data),
    })
    .eq('id', parsed.data.id)
    .eq('advisor_id', user.id);
  if (error) return { error: 'The lead could not be updated.' };
  const activities: Array<{
    lead_id: string;
    advisor_id: string;
    activity_type: string;
    note: string;
  }> = [];
  if (existing.stage !== parsed.data.stage)
    activities.push({
      lead_id: parsed.data.id,
      advisor_id: user.id,
      activity_type: 'STAGE_CHANGED',
      note: `Stage changed from ${existing.stage} to ${parsed.data.stage}`,
    });
  if (existing.next_follow_up !== nextFollowUp)
    activities.push({
      lead_id: parsed.data.id,
      advisor_id: user.id,
      activity_type: 'FOLLOW_UP_SCHEDULED',
      note: nextFollowUp
        ? `Follow-up scheduled for ${dateTimeFormatter.format(parsed.data.nextFollowUp!)}`
        : 'Follow-up removed',
    });
  if (existing.notes !== parsed.data.notes && parsed.data.notes)
    activities.push({
      lead_id: parsed.data.id,
      advisor_id: user.id,
      activity_type: 'NOTE_ADDED',
      note: 'Notes updated',
    });
  if (activities.length) await supabase.from('activities').insert(activities);
  revalidatePath('/dashboard');
  revalidatePath('/leads');
  revalidatePath('/follow-ups');
  revalidatePath(`/leads/${parsed.data.id}`);
  return { success: 'Lead updated.' };
}

export async function setLeadStage(formData: FormData) {
  const parsed = z
    .object({ id: z.uuid(), stage: z.enum(['CONVERTED', 'NOT_INTERESTED']) })
    .safeParse({ id: formData.get('id'), stage: formData.get('stage') });
  if (!parsed.success) return;
  const { supabase, user } = await requireAdvisor();
  const { data: existing } = await supabase
    .from('leads')
    .select('stage')
    .eq('id', parsed.data.id)
    .eq('advisor_id', user.id)
    .maybeSingle();
  if (!existing || existing.stage === parsed.data.stage) return;
  const { error } = await supabase
    .from('leads')
    .update({ advisor_id: user.id, stage: parsed.data.stage })
    .eq('id', parsed.data.id)
    .eq('advisor_id', user.id);
  if (!error)
    await supabase.from('activities').insert({
      lead_id: parsed.data.id,
      advisor_id: user.id,
      activity_type: 'STAGE_CHANGED',
      note: `Stage changed from ${existing.stage} to ${parsed.data.stage}`,
    });
  revalidatePath('/dashboard');
  revalidatePath('/leads');
  revalidatePath('/follow-ups');
  revalidatePath(`/leads/${parsed.data.id}`);
}
