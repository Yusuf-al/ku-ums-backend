/** Stored on the user account; every other field is on the role's own profile */
export const USER_FIELDS = ["name", "email", "phone"] as const;

/**
 * What a change request may contain. Everything the university decides (IDs,
 * discipline, admission, designation, employment, results) is left out on purpose.
 */
export const STUDENT_FIELDS = [
  ...USER_FIELDS,
  "fatherName",
  "motherName",
  "dateOfBirth",
  "district",
  "upazilla",
  "address",
] as const;

export const TEACHER_FIELDS = [...STUDENT_FIELDS, "officeLocation"] as const;

/** Staff edit these on their own profile */
export const STAFF_FIELDS = STUDENT_FIELDS;

/** A discipline decides whose data staff can open, so only the super admin sets it */
export const STAFF_ADMIN_FIELDS = [
  ...STAFF_FIELDS,
  "jobTitle",
  "employmentStatus",
  "disciplineId",
] as const;

export type ProfileField =
  (typeof TEACHER_FIELDS)[number] | (typeof STAFF_ADMIN_FIELDS)[number];
