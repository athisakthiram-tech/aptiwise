export type LeadStage = 'NEW_LEAD' | 'CONTACTED' | 'CALL_LATER' | 'QUOTATION_GIVEN' | 'DECISION_PENDING' | 'CONVERTED' | 'NOT_INTERESTED';
export type Profile = { id: string; full_name: string; created_at: string };
export type Lead = { id: string; advisor_id: string; name: string; phone: string; stage: LeadStage; next_follow_up: string | null; notes: string; created_at: string; updated_at: string };
export type Activity = { id: string; lead_id: string; advisor_id: string; activity_type: string; note: string; created_at: string };

export const leadStages: LeadStage[] = ['NEW_LEAD', 'CONTACTED', 'CALL_LATER', 'QUOTATION_GIVEN', 'DECISION_PENDING', 'CONVERTED', 'NOT_INTERESTED'];
export const stageLabels: Record<LeadStage, string> = {
  NEW_LEAD: 'New Lead', CONTACTED: 'Contacted', CALL_LATER: 'Call Later', QUOTATION_GIVEN: 'Quotation Given', DECISION_PENDING: 'Decision Pending', CONVERTED: 'Converted', NOT_INTERESTED: 'Not Interested',
};
