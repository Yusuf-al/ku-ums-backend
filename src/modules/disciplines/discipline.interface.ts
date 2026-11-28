export interface IDiscipline {
  name: string;
  code: string;
  description?: string | null;
  email?: string | null;
  phone?: string | null;
  schoolId?: string;
  schoolName: string;
}

export interface IUpdateDiscipline {
  name?: string;
  code?: string;
  description?: string | null;
  email?: string | null;
  phone?: string | null;
  schoolId?: string;
  schoolName?: string;
}
