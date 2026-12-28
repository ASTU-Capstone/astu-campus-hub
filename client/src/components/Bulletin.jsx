import React from 'react';
import { ArrowUpRight, GraduationCap, Award, ClipboardList, Clock3, Pin, CalendarDays, FileText } from 'lucide-react';
import { useLanguage } from '../Language';
import { formatDate, getAudienceLabel } from './NoticeCard';

export default function Bulletin({ notice, onSelect }) {
  const { t, language } = useLanguage();
  const icons = {
    Examinations: GraduationCap,
    Scholarships: Award,
    'Academic Deadlines': ClipboardList,
    'Campus Events': CalendarDays,
  };
  const Icon = Object.hasOwn(icons, notice.category_name) ? icons[notice.category_name] : (notice.event_date ? CalendarDays : FileText);
  const date = notice.deadline_date || notice.event_date || notice.publication_date;
  return (
    <button className="bulletin" onClick={() => onSelect(notice)}
      style={{ '--category': notice.category_color || '#2859a0' }}>
      <span className="bulletin-topic">
        <i><Icon size={20} /></i>{t(notice.category_name)}
        {Boolean(notice.is_important) && <Pin size={16} aria-label={t("Important")} />}
      </span>
      <strong>{t(notice.title)}</strong>
      <span className="bulletin-office">{t(notice.source_office || notice.department_name)}</span>
      <span className="bulletin-office">{t('Audience:')} {getAudienceLabel(notice, t)}</span>
      <span className="bulletin-date">
        <Clock3 size={15} />
        {notice.deadline_date ? t("Deadline:") : notice.event_date ? t("Event:") : t("Published")}
        {' '}{formatDate(language, date)}
        <ArrowUpRight size={19} />
      </span>
    </button>
  );
}
