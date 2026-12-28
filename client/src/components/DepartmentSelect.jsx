import { useLanguage } from '../Language';
import React from 'react';

export default function DepartmentSelect({
  departments = [],
  value,
  onChange,
  placeholder = 'Select Department',
  required = false,
  id,
}) {
  const { t } = useLanguage();
  const colleges = new Map();
  const offices = [];

  for (const department of departments) {
    if (!department.college_id || !department.college_name) {
      offices.push(department);
      continue;
    }
    if (!colleges.has(department.college_id)) {
      colleges.set(department.college_id, { name: department.college_name, departments: [] });
    }
    colleges.get(department.college_id).departments.push(department);
  }

  const renderDepartment = (department) => (
    <option key={department.id} value={department.id}>
      {department.parent_department_name
        ? `${t(department.parent_department_name)} / ${t(department.name)}`
        : t(department.name)}
    </option>
  );

  return (
    <select id={id} className="select" value={value} onChange={onChange} required={required}>
      <option value="">{t(placeholder)}</option>
      {[...colleges.entries()].map(([collegeId, college]) => (
        <optgroup key={collegeId} label={t(college.name)}>
          {college.departments.map(renderDepartment)}
        </optgroup>
      ))}
      {offices.length > 0 && (
        <optgroup label={t("University Offices")}>
          {offices.map(renderDepartment)}
        </optgroup>
      )}
    </select>
  );
}
