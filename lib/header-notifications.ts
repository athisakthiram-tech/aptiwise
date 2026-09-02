import { dateTimeFormatter } from '@/lib/formatters';
import type { Lead } from '@/lib/supabase/types';

export type HeaderNotification = {
  id: string;
  leadId: string;
  leadName: string;
  kind: 'overdue' | 'today' | 'upcoming';
  scheduledFor: string;
  timeLabel: string;
};

export type NotificationLead = Pick<
  Lead,
  'id' | 'name' | 'stage' | 'next_follow_up'
>;

export function buildHeaderNotifications(
  leads: NotificationLead[],
  now = new Date(),
): HeaderNotification[] {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  const upcomingEnd = new Date(now);
  upcomingEnd.setDate(now.getDate() + 7);

  return leads
    .filter(
      (lead) =>
        lead.next_follow_up &&
        !['CONVERTED', 'NOT_INTERESTED'].includes(lead.stage),
    )
    .map((lead) => {
      const scheduled = new Date(lead.next_follow_up!);
      const kind =
        scheduled < startOfToday
          ? 'overdue'
          : scheduled <= endOfToday
            ? 'today'
            : 'upcoming';
      return {
        id: `${kind}-${lead.id}`,
        leadId: lead.id,
        leadName: lead.name,
        kind,
        scheduledFor: lead.next_follow_up!,
        timeLabel: dateTimeFormatter.format(scheduled),
      } satisfies HeaderNotification;
    })
    .filter(
      (notification) =>
        notification.kind !== 'upcoming' ||
        new Date(notification.scheduledFor) <= upcomingEnd,
    )
    .sort(
      (a, b) =>
        new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime(),
    );
}
