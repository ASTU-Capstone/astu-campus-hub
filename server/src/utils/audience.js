export function audienceFilter(user, alias = 'a') {
  if (user?.role !== 'student') return { sql: '', params: [] };

  return {
    sql: `(${alias}.audience_type = 'campus'
      OR (${alias}.audience_type = 'department' AND ${alias}.audience_department_id = ?)
      OR (${alias}.audience_type = 'college' AND ${alias}.audience_college_id =
        (SELECT college_id FROM departments WHERE id = ?)))`,
    params: [user.department_id, user.department_id],
  };
}
